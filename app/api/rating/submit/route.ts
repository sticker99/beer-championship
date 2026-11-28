import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userName, ratings } = body;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.toUpperCase() : '';

    if (!sessionId || !userName || !ratings || typeof ratings !== 'object') {
      return NextResponse.json({ error: 'Missing sessionId, userName, or ratings' }, { status: 400 });
    }

    if (!(await db.get(`session:${sessionId}`))) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    // Save ratings under a key unique to the session and user, and add the
    // user to the session's participant set, in a single atomic-ish write.
    // `ratings` is an object: { [beerId]: { aroma, appearance, taste, overall } }
    const ratingKey = `session:${sessionId}:ratings:${userName}`;
    const participantsKey = `session:${sessionId}:participants`;

    // Merge over what's already saved: a later visit only sends the scores that
    // changed. If this read fails, nothing is written.
    const existing = await db.get(ratingKey) as { ratings?: Record<string, unknown> } | null;

    await db.submitRating(ratingKey, {
      userName,
      ratings: { ...existing?.ratings, ...ratings },
      submittedAt: Date.now()
    }, participantsKey, userName);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[rating/submit] failed', error);
    return NextResponse.json({ error: 'Failed to submit ratings. Please try again.' }, { status: 500 });
  }
}
