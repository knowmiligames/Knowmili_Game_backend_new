import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException } from '@nestjs/common';

export interface ExamJsonDriveSaveResult {
  drivePath: string;
  fileName: string;
  savedTo: string;
  storage: 'local' | 'google-drive';
}

function sanitizeJsonFileName(fileName: string): string {
  const base = path.basename(fileName.trim()).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-');
  const cleaned = base.replace(/^\.+/, '').trim();
  if (!cleaned) {
    throw new BadRequestException('JSON file name is required.');
  }
  return cleaned.toLowerCase().endsWith('.json') ? cleaned : `${cleaned}.json`;
}

function extractDriveFolderId(drivePath: string): string | null {
  const trimmed = drivePath.trim();
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed) && !trimmed.includes('\\') && !trimmed.includes('/')) {
    return trimmed;
  }
  return null;
}

function isDriveLink(drivePath: string): boolean {
  return /^https?:\/\//i.test(drivePath.trim()) || Boolean(extractDriveFolderId(drivePath));
}

async function saveToLocalFolder(drivePath: string, fileName: string, jsonText: string) {
  const folder = path.resolve(drivePath.trim());
  await mkdir(folder, { recursive: true });
  const savedTo = path.join(folder, fileName);
  await writeFile(savedTo, jsonText, 'utf8');
  return savedTo;
}

async function findExistingDriveFile(folderId: string, fileName: string, token: string) {
  const query = encodeURIComponent(
    `name='${fileName.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed=false`,
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

async function saveToGoogleDrive(folderId: string, fileName: string, jsonText: string) {
  const token = process.env.GOOGLE_DRIVE_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new BadRequestException(
      'This Google Drive folder link needs Drive access. Paste the Google Drive folder path from this computer, or connect Google Drive.',
    );
  }

  const existingId = await findExistingDriveFile(folderId, fileName, token);
  const metadata = existingId ? { name: fileName } : { name: fileName, parents: [folderId] };
  const boundary = 'knowmili_exam_json';
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json\r\n\r\n' +
    `${jsonText}\r\n` +
    `--${boundary}--`;

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&supportsAllDrives=true`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true';
  const res = await fetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new BadRequestException(detail || 'Could not save the JSON file to Google Drive.');
  }
  const saved = (await res.json()) as { id?: string };
  return saved.id
    ? `https://drive.google.com/file/d/${saved.id}/view`
    : `https://drive.google.com/drive/folders/${folderId}`;
}

export async function saveExamJsonToDrivePath(
  drivePath: string,
  fileName: string,
  jsonText: string,
): Promise<ExamJsonDriveSaveResult> {
  const cleanedPath = drivePath.trim();
  if (cleanedPath.length < 3) {
    throw new BadRequestException('Google Drive path is required.');
  }
  if (!jsonText.trim()) {
    throw new BadRequestException('JSON content is required.');
  }
  try {
    JSON.parse(jsonText);
  } catch {
    throw new BadRequestException('JSON content is not valid.');
  }

  const safeName = sanitizeJsonFileName(fileName);
  if (isDriveLink(cleanedPath)) {
    const folderId = extractDriveFolderId(cleanedPath);
    if (!folderId) {
      throw new BadRequestException('Google Drive folder link is not valid.');
    }
    const savedTo = await saveToGoogleDrive(folderId, safeName, jsonText);
    return { drivePath: cleanedPath, fileName: safeName, savedTo, storage: 'google-drive' };
  }

  const savedTo = await saveToLocalFolder(cleanedPath, safeName, jsonText);
  return { drivePath: cleanedPath, fileName: safeName, savedTo, storage: 'local' };
}
