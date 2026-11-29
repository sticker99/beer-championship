import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { newBeerId, parseBeerList, type SessionData } from '@/lib/beers';
import { isOwnPhotoUrl } from '@/lib/photos';

const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const makeCode = () =>
  Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');

export async function POST(request: Request) {
  try {
    const { name, beers } = await request.json();

    // IDs are always assigned here for a new session.
    const parsed = Array.isArray(beers)
      ? parseBeerList(beers.map(beer => ({ ...beer, id: newBeerId(), removed: false })))
      : null;
    if (parsed?.some(beer => beer.photoUrl && !isOwnPhotoUrl(beer.photoUrl))) {
      console.error('[session/create] rejected a photo URL that is not from this deployment’s photo store');
      return NextResponse.json({ error: 'Invalid beer photo' }, { status: 400 });
    }
    if (typeof name !== 'string' || !name.trim() || !parsed) {
      return NextResponse.json({ error: 'A session needs a name and at least one named beer' }, { status: 400 });
    }

    // Only claim a code that isn't in use, so a new session can't overwrite an old one.
    for (let attempt = 0; attempt < 5; attempt++) {
      const sessionId = makeCode();
      const sessionData: SessionData = {
        id: sessionId,
        name: name.trim().slice(0, 120),
        beers: parsed,
        createdAt: Date.now(),
        status: 'active', // active | showdown
        version: 0,
      };

      if (!(await db.setIfAbsent(`session:${sessionId}`, sessionData))) continue;

      // Stored apart from the session, which is returned to every participant.
      const hostKey = crypto.randomUUID();
      await db.set(`session:${sessionId}:host`, hostKey);

      return NextResponse.json({ success: true, sessionId, hostKey });
    }

    return NextResponse.json({ error: 'Could not reserve a session code. Please try again.' }, { status: 503 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }
}
