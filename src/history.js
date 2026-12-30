// Local match history: standings kept per browser profile across matches.
// Purely a nicety — the table never depends on it, and private-mode storage
// failures are swallowed.

const KEY = 'savangadi-history';
const CAP = 20;

/** Newest-first list of recorded matches ([] when none or unreadable). */
export function loadHistory() {
  try {
    const list = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Prepend one match result, keeping the newest CAP entries. `sig` identifies
 * the match: reloading the finished screen, or a second tab in the same browser
 * profile, must not add the result a second time. Unsigned entries are kept
 * every time they are written. Returns whether the entry landed.
 */
export function recordMatch(entry, sig = null) {
  try {
    const list = loadHistory();
    if (sig && list.some((e) => e && e.sig === sig)) return false;
    if (sig) entry.sig = sig;
    list.unshift(entry);
    globalThis.localStorage.setItem(KEY, JSON.stringify(list.slice(0, CAP)));
    return true;
  } catch {
    /* storage full or unavailable — history is optional */
    return false;
  }
}