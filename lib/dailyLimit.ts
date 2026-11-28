// Photo upload and label reading are public endpoints that cost money or
// storage quota, so each has a shared per-day ceiling.
import { db } from './db';

export async function withinDailyLimit(name: string, limit: number): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const count = await db.incrementWithExpiry(`limit:${name}:${day}`, 2 * 24 * 60 * 60);
  return count <= limit;
}
