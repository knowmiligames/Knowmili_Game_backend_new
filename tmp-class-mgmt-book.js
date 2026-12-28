import dns from 'node:dns';
import { MongoClient, ObjectId } from 'mongodb';
import fs from 'node:fs';

dns.setServers(['8.8.8.8', '1.1.1.1']);

function readMongoUri() {
  const env = fs.readFileSync('.env', 'utf8');
  const line = env.split(/\r?\n/).find((item) => item.startsWith('MONGODB_URI='));
  if (!line) throw new Error('missing mongo uri');
  return line.slice('MONGODB_URI='.length).trim().replace(/^"|"$/g, '');
}

async function login(email) {
  const res = await fetch('http://localhost:3002/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!' }),
  });
  const body = await res.json();
  return body.accessToken || body.tokens?.accessToken || body.data?.accessToken;
}

const teacherToken = await login('teacher@knowmili.local');
const studentToken = await login('student@knowmili.local');
const teacherHeaders = { Authorization: `Bearer ${teacherToken}`, 'Content-Type': 'application/json' };
const studentHeaders = { Authorization: `Bearer ${studentToken}`, 'Content-Type': 'application/json' };

const noteRes = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/teacher/class-management/documents', {
  method: 'PUT',
  headers: teacherHeaders,
  body: JSON.stringify({
    title: 'VERIFY Paid Student Note',
    driveUrl: 'https://drive.google.com/file/d/verify-paid-note/view',
    kind: 'NOTE',
    audience: 'PAID',
    classDate: '2026-12-29',
    sectionTitle: 'N5 Grammar',
  }),
});
const freeNoteRes = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/teacher/class-management/documents', {
  method: 'PUT',
  headers: teacherHeaders,
  body: JSON.stringify({
    title: 'VERIFY Free Student Note',
    driveUrl: 'https://drive.google.com/file/d/verify-free-note/view',
    kind: 'NOTE',
    audience: 'FREE',
    classDate: '2026-12-29',
    sectionTitle: 'N5 Grammar',
  }),
});

const client = new MongoClient(readMongoUri());
await client.connect();
const db = client.db();
const contract = await db.collection('teachingContracts').insertOne({
  contractNumber: 'VERIFY-CLASS-MGMT',
  studentId: '6b26f294bbfda9e8af7ab8a2',
  teacherId: '6b1675c761774806082175e1',
  courseId: 'sub-1796667497466',
  courseTitle: 'ජපන් භාෂාව N5',
  hireRequestId: 'verify-class-mgmt',
  status: 'ACTIVE',
  startDate: new Date(),
  endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  createdAt: new Date(),
  updatedAt: new Date(),
  verifyClassManagement: true,
});
const contractId = contract.insertedId.toHexString();

const bookRes = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/student/class-bookings', {
  method: 'POST',
  headers: studentHeaders,
  body: JSON.stringify({
    contractId,
    classDate: '2026-12-29',
    startTime: '18:00',
    endTime: '19:00',
    sectionTitle: 'N5 Grammar',
    title: 'VERIFY Booked Class',
  }),
});
const booked = await bookRes.json();
const bookings = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/student/class-bookings', {
  headers: studentHeaders,
}).then((r) => r.json());
const teacherClasses = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/teacher/live-classes?view=upcoming', {
  headers: teacherHeaders,
}).then((r) => r.json());
const calendar = await fetch(
  'http://localhost:3002/api/v1/teacher-ecosystem/teacher/calendar?from=2026-12-28T00:00:00.000Z&to=2026-12-31T00:00:00.000Z',
  { headers: teacherHeaders },
).then((r) => r.json());

console.log(JSON.stringify({
  noteStatus: noteRes.status,
  freeNoteStatus: freeNoteRes.status,
  bookStatus: bookRes.status,
  booked,
  studentClasses: (bookings.classes || []).filter((item) => String(item.title).includes('VERIFY')),
  studentDocs: (bookings.documents || []).filter((item) => String(item.title).includes('VERIFY')),
  teacherClasses: (teacherClasses.classes || [])
    .filter((item) => String(item.title).includes('VERIFY'))
    .map((item) => ({
      title: item.title,
      meetingLink: item.meetingLink,
      presentationDriveUrl: item.presentationDriveUrl,
      sentDocuments: item.sentDocuments,
    })),
  calendarEvents: (calendar.events || [])
    .filter((item) => String(item.title).includes('VERIFY'))
    .map((item) => ({
      title: item.title,
      meetingLink: item.meetingLink,
      presentationDriveUrl: item.presentationDriveUrl,
    })),
  contractId,
}, null, 2));

await client.close();
