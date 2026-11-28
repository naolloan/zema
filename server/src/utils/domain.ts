export const ALLOWED_RATING_VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as const;

export function parseRatingValue(value: unknown): number | null {
  const parsedValue =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseFloat(value)
        : Number.NaN;

  if (!Number.isFinite(parsedValue)) {
    return null;
  }

  const normalizedValue = Math.round(parsedValue * 2) / 2;
  if (!(ALLOWED_RATING_VALUES as readonly number[]).includes(normalizedValue)) {
    return null;
  }

  return normalizedValue;
}

export function normalizeTags(input: unknown): string[] {
  const rawItems = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(',')
      : [];

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of rawItems) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .slice(0, 40);

    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    normalized.push(cleaned);
    if (normalized.length >= 20) break;
  }

  return normalized;
}
