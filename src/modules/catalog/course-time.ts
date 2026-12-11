export interface CourseTimeDay {
  day: string;
  activeMs: number;
  visits: number;
}

export interface CourseTimeDoc {
  userId?: string;
  subCategoryId?: string;
  courseStartedAt?: Date | string;
  courseFinishedAt?: Date | string | null;
  openSince?: Date | string | null;
  lastBeatAt?: Date | string | null;
  openDay?: string | null;
  closedActiveMs?: number;
  days?: CourseTimeDay[];
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function courseTimeView(doc: CourseTimeDoc, now = new Date(), dayKey = '') {
  const started = asDate(doc.courseStartedAt) ?? now;
  const finished = asDate(doc.courseFinishedAt);
  const openSince = asDate(doc.openSince);
  const lastBeat = asDate(doc.lastBeatAt) ?? openSince;
  const beatFresh = Boolean(lastBeat && now.getTime() - lastBeat.getTime() < 45_000);
  const liveOpenMs =
    openSince && !finished && beatFresh ? Math.max(0, now.getTime() - openSince.getTime()) : 0;
  const days = Array.isArray(doc.days) ? doc.days : [];
  const today = days.find((row) => row.day === dayKey);
  const todayOpen = openSince && doc.openDay === dayKey ? liveOpenMs : 0;
  const spanEnd = finished ?? now;
  return {
    subCategoryId: String(doc.subCategoryId ?? ''),
    courseStartedAt: started.toISOString(),
    courseFinishedAt: finished ? finished.toISOString() : null,
    courseSpanMs: Math.max(0, spanEnd.getTime() - started.getTime()),
    activeMs: Math.max(0, Number(doc.closedActiveMs ?? 0)) + liveOpenMs,
    todayMs: Math.max(0, Number(today?.activeMs ?? 0)) + todayOpen,
    todayVisits: Number(today?.visits ?? 0),
    running: Boolean(openSince && beatFresh && !finished),
    days: days.map((row) => ({
      day: row.day,
      activeMs: Number(row.activeMs ?? 0),
      visits: Number(row.visits ?? 0),
    })),
  };
}
