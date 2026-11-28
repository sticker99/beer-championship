import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { activeBeers, isNewBeerId, normalizeBeers, parseBeerList, type Beer, type SessionData } from '@/lib/beers';

type Params = { params: Promise<{ id: string }> };

async function isHost(request: Request, sessionId: string) {
  const provided = request.headers.get('x-host-key');
  if (!provided) return false;
  // Sessions created before host keys existed have none, so stay read-only.
  const stored = await db.get(`session:${sessionId}:host`);
  return typeof stored === 'string' && stored === provided;
}

const unauthorized = () =>
  NextResponse.json({ error: 'Only the host can change the beer list' }, { status: 401 });

// Lets the manage page check its host key before showing the editor.
export async function GET(request: Request, { params }: Params) {
  try {
    const sessionId = (await params).id.toUpperCase();
    if (!(await isHost(request, sessionId))) return unauthorized();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to check host access' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const sessionId = (await params).id.toUpperCase();
    if (!(await isHost(request, sessionId))) return unauthorized();

    const { beers, version } = await request.json();
    const incoming = parseBeerList(beers);
    if (!incoming || typeof version !== 'number') {
      return NextResponse.json({ error: 'Every beer needs a name' }, { status: 400 });
    }

    const key = `session:${sessionId}`;
    const session = await db.get(key) as SessionData | null;
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

    const existing = normalizeBeers(session.beers);
    const existingIds = new Set(existing.map(b => b.id));
    if (incoming.some(b => !existingIds.has(b.id) && !isNewBeerId(b.id))) {
      return NextResponse.json({ error: 'Invalid beer list' }, { status: 400 });
    }

    // A beer is never deleted outright: one left out of the request is kept as
    // removed, so the scores already given to it can be restored.
    const incomingIds = new Set(incoming.map(b => b.id));
    const missing: Beer[] = existing.filter(b => !incomingIds.has(b.id)).map(b => ({ ...b, removed: true }));
    const nextBeers = [...incoming, ...missing];

    if (activeBeers(nextBeers).length === 0) {
      return NextResponse.json({ error: 'Keep at least one beer in the lineup' }, { status: 400 });
    }

    const next = { ...session, beers: nextBeers, version: version + 1 };
    if (!(await db.setIfVersion(key, version, next))) {
      return NextResponse.json(
        { error: 'The lineup was changed somewhere else. Reload to get the latest list.' },
        { status: 409 }
      );
    }

    return NextResponse.json(next);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to save the beer list' }, { status: 500 });
  }
}
