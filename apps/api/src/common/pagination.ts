export type PaginationInput = {
  limit?: string | number;
  offset?: string | number;
};

export function parsePagination(input: PaginationInput | undefined, defaults: { limit?: number; max?: number } = {}) {
  const max = defaults.max ?? 100;
  const fallbackLimit = Math.min(defaults.limit ?? 50, max);
  const limit = clamp(readInteger(input?.limit, fallbackLimit), 1, max);
  const offset = Math.max(readInteger(input?.offset, 0), 0);
  return { take: limit, skip: offset, limit, offset };
}

function readInteger(value: string | number | undefined, fallback: number) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.floor(value) : fallback;
  }
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
