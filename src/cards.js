// Card utilities — pure, dependency-free, runs in browser and node.

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Full 52-card deck: [{rank, suit}] — no jokers. */
export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  return deck;
}

/** Fisher–Yates shuffle; returns a new array. `rng` is () => [0,1). */
export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Return only the card occurrences added to a private hand snapshot. */
export function addedCards(before = [], after = []) {
  const remaining = new Map();
  for (const card of before) {
    const key = `${card.rank}|${card.suit}`;
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  const added = [];
  for (const card of after) {
    const key = `${card.rank}|${card.suit}`;
    const count = remaining.get(key) ?? 0;
    if (count > 0) remaining.set(key, count - 1);
    else added.push(card);
  }
  return added;
}

/** Deterministic PRNG (mulberry32) for tests. */
export function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cryptographic RNG for production deals. */
export function cryptoRng() {
  const buf = new Uint32Array(1);
  return () => {
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  };
}