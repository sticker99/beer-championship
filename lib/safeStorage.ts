// localStorage can be missing (server render) or throw (private browsing,
// blocked storage), so every caller goes through this guard.
export function safeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const testKey = '__ls_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return null;
  }
}
