// The host key is what lets someone edit a session's beer list. It lives on the
// host's device; the in-memory copy covers browsers where storage is blocked.
import { safeLocalStorage } from './safeStorage';

const memory = new Map<string, string>();
const storageKey = (sessionId: string) => `beer-host-key:${sessionId.toUpperCase()}`;

export function saveHostKey(sessionId: string, key: string) {
  memory.set(storageKey(sessionId), key);
  try {
    safeLocalStorage()?.setItem(storageKey(sessionId), key);
  } catch {
    // keep the in-memory copy
  }
}

export function loadHostKey(sessionId: string): string | null {
  try {
    return safeLocalStorage()?.getItem(storageKey(sessionId)) ?? memory.get(storageKey(sessionId)) ?? null;
  } catch {
    return memory.get(storageKey(sessionId)) ?? null;
  }
}

export function hostLink(origin: string, sessionId: string, key: string) {
  // A URL fragment is never sent to the server, so the key stays out of logs.
  return `${origin}/admin/manage/${sessionId}#key=${key}`;
}
