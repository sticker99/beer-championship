'use client';

// Local draft persistence for in-progress tasting ratings, so a closed tab,
// refresh, or crash mid-tasting doesn't force someone to re-rate everything.
// Keyed per session + user so drafts never cross-contaminate between people
// sharing a device or reusing a URL. `ratings` holds only scores that have not
// been submitted yet, so an old draft can't override newer saved scores.

import type { Ratings } from './beers';
import { safeLocalStorage } from './safeStorage';

type TastingView = 'rating' | 'confirmation';

interface Draft {
  ratings: Ratings;
  currentBeerId: string | null;
  view: TastingView;
}

const DRAFT_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days — stale drafts self-expire on read

function draftKey(sessionId: string, userName: string) {
  return `beer-tasting-draft:${sessionId}:${userName}`;
}

export function loadDraft(sessionId: string, userName: string): Draft | null {
  const ls = safeLocalStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(draftKey(sessionId, userName));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.savedAt || Date.now() - parsed.savedAt > DRAFT_MAX_AGE_MS) {
      ls.removeItem(draftKey(sessionId, userName));
      return null;
    }
    // Older drafts stored a list position, which matches the ID given to
    // beers in sessions from that time.
    const legacyId = typeof parsed.currentBeerIndex === 'number' ? String(parsed.currentBeerIndex) : null;
    return {
      ratings: parsed.ratings ?? {},
      currentBeerId: parsed.currentBeerId ?? legacyId,
      view: parsed.view === 'confirmation' ? 'confirmation' : 'rating',
    };
  } catch {
    return null;
  }
}

export function saveDraft(sessionId: string, userName: string, draft: Draft) {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(draftKey(sessionId, userName), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // quota exceeded or blocked — silently no-op, don't break the UI
  }
}

export function clearDraft(sessionId: string, userName: string) {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.removeItem(draftKey(sessionId, userName));
  } catch {
    // noop
  }
}
