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

/** Prepend one match result, keeping the newest CAP entries. */
export function recordMatch(entry) {
  try {
    const list = loadHistory();
    list.unshift(entry);
    globalThis.localStorage.setItem(KEY, JSON.stringify(list.slice(0, CAP)));
  } catch {
    /* storage full or unavailable — history is optional */
  }
}