import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Returns the scores a taster has already submitted, so they can come back to
// rate beers added later without losing earlier scores.
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId')?.toUpperCase();
    const userName = searchParams.get('userName');
    if (!sessionId || !userName) {
      return NextResponse.json({ error: 'Missing sessionId or userName' }, { status: 400 });
    }

    const saved = await db.get(`session:${sessionId}:ratings:${userName}`) as { ratings?: unknown } | null;
    return NextResponse.json({ ratings: saved?.ratings ?? null });
  } catch (error) {
    console.error('[rating] lookup failed', error);
    return NextResponse.json({ error: 'Failed to load saved ratings' }, { status: 500 });
  }
}
