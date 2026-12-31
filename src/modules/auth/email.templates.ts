export interface EmailDetailRow {
  label: string;
  value: string;
}

export interface KnowmiliEmailTemplateInput {
  badge: string;
  accentColor?: string;
  greeting?: string;
  title: string;
  paragraphs: string[];
  highlightBox?: {
    label: string;
    value: string;
    subtext?: string;
    monospace?: boolean;
  };
  details?: EmailDetailRow[];
  cta?: {
    label: string;
    url: string;
  };
  footnote?: string;
}

export function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolvePublicAppUrl(path = ''): string {
  const base =
    (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '') ||
    'https://www.knowmili.com';
  if (!path) return base;
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function renderKnowmiliEmail(input: KnowmiliEmailTemplateInput): {
  html: string;
  text: string;
} {
  const accent = input.accentColor || '#111111';
  const year = new Date().getFullYear();

  const greetingHtml = input.greeting
    ? `<p style="margin: 0 0 8px; color: #525252; font-size: 14px; font-weight: 600;">${escapeEmailHtml(input.greeting)}</p>`
    : '';

  const paragraphsHtml = input.paragraphs
    .filter((p) => p.trim().length > 0)
    .map(
      (p) =>
        `<p style="margin: 0 0 14px; color: #404040; font-size: 14px; line-height: 1.68;">${escapeEmailHtml(p)}</p>`,
    )
    .join('');

  const highlightHtml = input.highlightBox
    ? `
      <div style="background-color: #111111; border-radius: 20px; padding: 22px 18px; text-align: center; margin: 22px 0;">
        <div style="color: #A3A3A3; font-size: 10px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; margin-bottom: 8px;">
          ${escapeEmailHtml(input.highlightBox.label)}
        </div>
        <div style="color: #FFFFFF; font-size: ${input.highlightBox.monospace ? '34px' : '24px'}; font-weight: 900; letter-spacing: ${input.highlightBox.monospace ? '9px' : '-0.01em'}; font-family: ${input.highlightBox.monospace ? "'Courier New', Courier, monospace" : 'inherit'};">
          ${escapeEmailHtml(input.highlightBox.value)}
        </div>
        ${
          input.highlightBox.subtext
            ? `<div style="color: #D4D4D4; font-size: 12px; margin-top: 8px;">${escapeEmailHtml(input.highlightBox.subtext)}</div>`
            : ''
        }
      </div>
    `
    : '';

  const validDetails = (input.details ?? []).filter((d) => d.label && d.value);
  const detailsHtml =
    validDetails.length > 0
      ? `
      <div style="background-color: #FAF9F5; border: 1px solid #ECEAE2; border-radius: 18px; padding: 16px 18px; margin: 20px 0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
          ${validDetails
            .map(
              (row, index) => `
            <tr>
              <td style="padding: ${index === 0 ? '0 0 8px' : '8px 0'}; ${index > 0 ? 'border-top: 1px solid #ECEAE2;' : ''} color: #737373; font-size: 12px; font-weight: 700; width: 40%; vertical-align: top;">
                ${escapeEmailHtml(row.label)}
              </td>
              <td style="padding: ${index === 0 ? '0 0 8px' : '8px 0'}; ${index > 0 ? 'border-top: 1px solid #ECEAE2;' : ''} color: #111111; font-size: 13px; font-weight: 700; text-align: right; vertical-align: top; word-break: break-word;">
                ${escapeEmailHtml(row.value)}
              </td>
            </tr>
          `,
            )
            .join('')}
        </table>
      </div>
    `
      : '';

  const ctaHtml = input.cta?.url
    ? `
      <div style="margin: 26px 0 18px; text-align: center;">
        <a href="${escapeEmailHtml(resolvePublicAppUrl(input.cta.url))}" style="display: inline-block; background-color: #111111; color: #FFFFFF; text-decoration: none; font-size: 13px; font-weight: 800; padding: 13px 28px; border-radius: 999px; letter-spacing: 0.01em;">
          ${escapeEmailHtml(input.cta.label)} →
        </a>
      </div>
    `
    : '';

  const footnoteHtml = input.footnote
    ? `
      <div style="background-color: #F4F1E8; border-radius: 14px; padding: 12px 16px; margin-top: 18px;">
        <p style="margin: 0; color: #262626; font-size: 12px; line-height: 1.55;">
          ${escapeEmailHtml(input.footnote)}
        </p>
      </div>
    `
    : '';

  const html = `
    <div style="margin: 0; padding: 36px 16px; background-color: #FAF9F5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5E5E0; border-radius: 28px; overflow: hidden; box-shadow: 0 12px 32px rgba(17,17,17,0.06);">
        <div style="height: 6px; background-color: ${escapeEmailHtml(accent)};"></div>
        <div style="padding: 34px 30px;">
          <div style="display: inline-block; background-color: #F4F1E8; color: #111111; font-weight: 800; font-size: 10px; letter-spacing: 0.13em; text-transform: uppercase; padding: 6px 14px; border-radius: 999px; margin-bottom: 18px;">
            ${escapeEmailHtml(input.badge)}
          </div>
          ${greetingHtml}
          <h1 style="margin: 0 0 14px; color: #111111; font-size: 24px; font-weight: 900; letter-spacing: -0.02em; line-height: 1.25;">
            ${escapeEmailHtml(input.title)}
          </h1>
          ${paragraphsHtml}
          ${highlightHtml}
          ${detailsHtml}
          ${ctaHtml}
          ${footnoteHtml}
          <p style="margin: 24px 0 0; color: #737373; font-size: 11px; text-align: center; border-top: 1px solid #F0EFEA; padding-top: 16px;">
            © ${year} KNOWMILI • Global Interactive Learning Platform
          </p>
        </div>
      </div>
    </div>
  `;

  const textLines: string[] = [
    `[${input.badge}]`,
    input.greeting ?? '',
    input.title,
    '',
    ...input.paragraphs,
  ];
  if (input.highlightBox) {
    textLines.push('', `${input.highlightBox.label}: ${input.highlightBox.value}`);
    if (input.highlightBox.subtext) textLines.push(input.highlightBox.subtext);
  }
  if (validDetails.length > 0) {
    textLines.push('');
    for (const row of validDetails) {
      textLines.push(`${row.label}: ${row.value}`);
    }
  }
  if (input.cta?.url) {
    textLines.push('', `${input.cta.label}: ${resolvePublicAppUrl(input.cta.url)}`);
  }
  if (input.footnote) {
    textLines.push('', input.footnote);
  }

  return {
    html,
    text: textLines.filter((line) => line !== undefined).join('\n'),
  };
}
