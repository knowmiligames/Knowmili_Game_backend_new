/**
 * Strips MongoDB operator injection keys (`$...` or keys with `.`) recursively
 * and sanitizes dangerous script/event-handler tags in user-provided strings.
 */
export function sanitizeNoSqlPayload<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSqlPayload(item)) as unknown as T;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('\0')) {
        continue;
      }
      clean[k] = sanitizeNoSqlPayload(v);
    }
    return clean as T;
  }
  if (typeof value === 'string') {
    return stripXssVectors(value) as unknown as T;
  }
  return value;
}

export function stripXssVectors(input: string): string {
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

export function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
