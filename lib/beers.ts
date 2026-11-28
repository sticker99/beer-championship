// Shared beer/session types. Ratings are keyed by a beer's stable `id`, so the
// host can reorder, add or remove beers without scores moving between them.

export interface Beer {
  id: string;
  name: string;
  brewery: string;
  type: string;
  photoUrl?: string;
  removed?: boolean;
}

export interface SessionData {
  id: string;
  name: string;
  beers: Beer[];
  createdAt: number;
  status: string;
  version?: number;
}

export interface Rating {
  aroma: number;
  appearance: number;
  taste: number;
  overall: number;
}

export type Ratings = Record<string, Rating>;

export const DEFAULT_RATING: Rating = { aroma: 3, appearance: 3, taste: 3, overall: 3 };

export const MAX_BEERS = 100;
const MAX_TEXT = 120;
const NEW_ID_PATTERN = /^b_[a-z0-9]{6,32}$/;

// Not crypto.randomUUID(): that is unavailable in the browser over plain http,
// e.g. when testing from a phone on the local network.
export function newBeerId(): string {
  return `b_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
}

export function isNewBeerId(id: string): boolean {
  return NEW_ID_PATTERN.test(id);
}

// Sessions created before beers had IDs saved ratings by list position, so the
// position becomes the ID. Those ratings keep matching with no data migration.
export function normalizeBeers(beers: Array<Partial<Beer>>): Beer[] {
  return beers.map((beer, index) => ({
    ...beer,
    id: beer.id ?? String(index),
    name: beer.name ?? '',
    brewery: beer.brewery ?? '',
    type: beer.type ?? '',
  }));
}

export function activeBeers(beers: Beer[]): Beer[] {
  return beers.filter(beer => !beer.removed);
}

const cleanText = (value: unknown) =>
  typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : '';

// Validates a beer list sent by a browser, keeping only known fields.
// Returns null if the list is unusable.
export function parseBeerList(input: unknown): Beer[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_BEERS) return null;

  const seen = new Set<string>();
  const beers: Beer[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id : '';
    const name = cleanText(item.name);
    if (!id || !name || seen.has(id)) return null;
    seen.add(id);
    beers.push({
      id,
      name,
      brewery: cleanText(item.brewery),
      type: cleanText(item.type),
      ...(typeof item.photoUrl === 'string' && item.photoUrl ? { photoUrl: item.photoUrl } : {}),
      ...(item.removed === true ? { removed: true } : {}),
    });
  }
  return beers;
}
