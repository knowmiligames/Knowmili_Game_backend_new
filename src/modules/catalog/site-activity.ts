export interface SiteActivityPage {
  path: string;
  title: string;
  section: string;
  activeMs: number;
  visits: number;
  lastSeenAt?: string;
}

export interface SiteActivitySection {
  section: string;
  activeMs: number;
  visits: number;
}

export interface SiteActivityQuestion {
  questionId: string;
  prompt: string;
  subCategoryId?: string;
  levelNumber?: number;
  timeMs: number;
  answeredAt: string;
  correct?: boolean;
  source?: string;
}

export interface SiteActivityView {
  path: string;
  title: string;
  section: string;
  at: string;
}

export interface SiteActivityDay {
  day: string;
  activeMs: number;
  visits: number;
  loggedIn: boolean;
  loginCount: number;
  firstLoginAt?: string;
  pages: SiteActivityPage[];
  sections: SiteActivitySection[];
  questions: SiteActivityQuestion[];
  pageViews: SiteActivityView[];
}

export interface SiteActivityDoc {
  userId?: string;
  firstSeenAt?: Date | string;
  lastSeenAt?: Date | string;
  openSince?: Date | string | null;
  lastBeatAt?: Date | string | null;
  openDay?: string | null;
  openPath?: string | null;
  openTitle?: string | null;
  openSection?: string | null;
  closedActiveMs?: number;
  days?: SiteActivityDay[];
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function siteActivityView(doc: SiteActivityDoc, now = new Date(), dayKey = '') {
  const firstSeen = asDate(doc.firstSeenAt);
  const lastSeen = asDate(doc.lastSeenAt) ?? firstSeen;
  const openSince = asDate(doc.openSince);
  const lastBeat = asDate(doc.lastBeatAt) ?? openSince;
  const beatFresh = Boolean(lastBeat && now.getTime() - lastBeat.getTime() < 45_000);
  const liveOpenMs = openSince && beatFresh ? Math.max(0, now.getTime() - openSince.getTime()) : 0;
  const days = Array.isArray(doc.days) ? doc.days : [];
  const today = days.find((row) => row.day === dayKey);
  const todayOpen = openSince && doc.openDay === dayKey ? liveOpenMs : 0;
  return {
    firstSeenAt: firstSeen ? firstSeen.toISOString() : '',
    lastSeenAt: lastSeen ? lastSeen.toISOString() : '',
    totalActiveMs: Math.max(0, Number(doc.closedActiveMs ?? 0)) + liveOpenMs,
    todayMs: Math.max(0, Number(today?.activeMs ?? 0)) + todayOpen,
    running: Boolean(openSince && beatFresh),
    currentPath: doc.openPath ? String(doc.openPath) : '',
    currentSection: doc.openSection ? String(doc.openSection) : '',
    days: days
      .map((row) => ({
        ...row,
        activeMs: Number(row.activeMs ?? 0) + (row.day === dayKey ? todayOpen : 0),
        visits: Number(row.visits ?? 0),
        loggedIn: Boolean(row.loggedIn),
        loginCount: Number(row.loginCount ?? 0),
        pages: Array.isArray(row.pages) ? row.pages : [],
        sections: Array.isArray(row.sections) ? row.sections : [],
        questions: Array.isArray(row.questions) ? row.questions : [],
        pageViews: Array.isArray(row.pageViews) ? row.pageViews : [],
      }))
      .sort((a, b) => b.day.localeCompare(a.day)),
  };
}
