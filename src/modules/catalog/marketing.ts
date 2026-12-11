export const AD_PLACEMENTS = ['exam', 'home', 'courses', 'dashboard', 'learning-guide'] as const;
export const AD_AUDIENCES = ['free', 'all'] as const;

export interface MarketingAd {
  id: string;
  name: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  clickUrl: string;
  placement: (typeof AD_PLACEMENTS)[number];
  audience: (typeof AD_AUDIENCES)[number];
  active: boolean;
  durationSeconds: number;
  everyNQuestions: number;
  sortOrder: number;
}

export interface SocialProfile {
  id: string;
  platform: string;
  name: string;
  url: string;
  active: boolean;
}

export interface SocialPost {
  id: string;
  caption: string;
  mediaUrl: string;
  status: 'draft' | 'published';
  createdAt: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function normalizeMarketingAds(input: unknown): MarketingAd[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 40)
    .map((raw, index) => {
      const row = asRecord(raw);
      const placement = AD_PLACEMENTS.includes(row.placement as MarketingAd['placement'])
        ? (row.placement as MarketingAd['placement'])
        : 'home';
      return {
        id: String(row.id || `ad-${index + 1}`).slice(0, 48),
        name: String(row.name || 'Ad').trim().slice(0, 80) || 'Ad',
        mediaType: row.mediaType === 'video' ? 'video' : 'image',
        mediaUrl: String(row.mediaUrl || '').trim().slice(0, 600),
        clickUrl: String(row.clickUrl || '').trim().slice(0, 600),
        placement,
        audience: row.audience === 'all' ? 'all' : 'free',
        active: row.active !== false,
        durationSeconds: Math.min(90, Math.max(3, Number(row.durationSeconds ?? 8) || 8)),
        everyNQuestions: Math.min(30, Math.max(0, Number(row.everyNQuestions ?? 0) || 0)),
        sortOrder: Number(row.sortOrder ?? index) || index,
      } satisfies MarketingAd;
    })
    .filter((ad) => ad.mediaUrl.length > 0);
}

export function normalizeSocialProfiles(input: unknown): SocialProfile[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 12)
    .map((raw, index) => {
      const row = asRecord(raw);
      return {
        id: String(row.id || `social-${index + 1}`).slice(0, 48),
        platform: String(row.platform || 'other').trim().slice(0, 24) || 'other',
        name: String(row.name || 'Knowmili').trim().slice(0, 80) || 'Knowmili',
        url: String(row.url || '').trim().slice(0, 400),
        active: row.active !== false,
      };
    })
    .filter((profile) => profile.url.length > 0);
}

export function normalizeSocialPosts(input: unknown): SocialPost[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 30).map((raw, index) => {
    const row = asRecord(raw);
    return {
      id: String(row.id || `post-${index + 1}`).slice(0, 48),
      caption: String(row.caption || '').trim().slice(0, 500),
      mediaUrl: String(row.mediaUrl || '').trim().slice(0, 600),
      status: row.status === 'published' ? 'published' : 'draft',
      createdAt: String(row.createdAt || new Date().toISOString()),
    };
  });
}
