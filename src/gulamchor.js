// Gulam Chor (गुलाम चोर, "jack thief") — pure rules engine.
//
// Rules (amarnepal.com/games/gulam-chor, cross-checked against gameyantra.com
// and the WonderHowTo "Jack Thief" guide):
//  - 2–8 players, one 52-card pack, no jokers.
//  - One jack is taken out face down before the deal, unseen by everyone, so
//    51 cards are dealt. Variant `hidden: 'random'` (Julaamchor): any random
//    card is hidden instead; its rank becomes the odd one, revealed at round end.
//  - Variant `opening: 'jsade'`: nothing is removed — all 52 cards are dealt,
//    the J♠ holder discards it face up and opens, and play starts at the seat
//    to their right. The odd card emerges on its own (three jacks left in play:
//    two pair, one never does).
//  - Cards are dealt one at a time starting with the dealer's right; the first
//    (51 mod n) recipients get one extra card. "Right" = +1 seat index; play
//    passes to the right (anticlockwise).
//  - A pair = two cards of the same rank, any suits. Deal pairs go down at
//    once; in play a pair is YOUR move: tap two of a kind to slap them down
//    (option `pairing: 'auto'` restores the old instant pair-on-draw).
//    Four of a kind = two pairs; three of a kind = a pair plus one leftover.
//  - On your turn you pick one face-down card from the next active player on
//    your right. Match → pair down. No match → it is mixed into your hand at a
//    random position so its trail cannot be followed. Then the player you took
//    from has their turn.
//  - A player whose hand empties is out ("safe"); play skips them as a turn and
//    as a draw source. When one player holds all remaining cards the round ends:
//    they hold the odd card — the gulam chor — and lose the round.
//  - Scoring: the chor takes 1 point per round; over N rounds the fewest points
//    win (ties → earliest seat). The dealer advances one seat each round; the
//    first dealer is drawn by lot.
//
// Engine functions mutate `state` in place (prototype choice — smaller code;
// the host structuredClones public views for broadcast). Deterministic given an
// injected `rng`.

import { RANKS, SUITS, createDeck, shuffle } from './cards.js';

export const GAME_ID = 'gulam-chor';
export const GAME_NAME = 'Gulam Chor';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const SCORE_BEST = 'low'; // chor points: fewer is better
export const DECK_IN_PLAY = 51; // 52 minus the hidden card

const MAX_EVENTS = 16;
/** Safety valve: a full cycle of passes with no pair laid means the round can
 *  not progress (theoretically possible, practically never) — void it. */
const MAX_TRANSFER_STREAK = 150;
/** Papaz Kaçtı penalty matches end on this odd-card tally, not on a deal count. */
const PAPAZ_TARGET = 5;

export const OPTIONS_SCHEMA = [
  {
    key: 'ruleset',
    label: 'Rules profile',
    type: 'select',
    default: 'house',
    choices: [
      { value: 'pagat', label: 'Pagat — Old Maid' },
      { value: 'house', label: 'Gulam Chor house' },
    ],
  },
  {
    key: 'rounds',
    label: 'Rounds',
    type: 'select',
    default: '1',
    choices: [
      { value: '1', label: 'Single round' },
      { value: '3', label: 'Best of 3' },
      { value: '5', label: 'Best of 5' },
    ],
  },
  {
    key: 'hidden',
    label: 'Hidden card',
    type: 'select',
    default: 'jack',
    choices: [
      { value: 'queen', label: 'A queen (Pagat Old Maid)' },
      { value: 'jack', label: 'A jack (classic / Black Peter)' },
      { value: 'random', label: 'Random card (Julaamchor)' },
    ],
  },
  {
    key: 'opening',
    label: 'Opening',
    type: 'select',
    default: 'removed',
    choices: [
      { value: 'dealer', label: 'Dealer begins (Pagat Old Maid)' },
      { value: 'removed', label: 'Hidden card removed (classic)' },
      { value: 'jsade', label: 'J♠ dealt — holder discards & opens' },
    ],
  },
  {
    key: 'pairing',
    label: 'Pairing',
    type: 'select',
    default: 'manual',
    choices: [
      { value: 'manual', label: 'Manual — you slap pairs' },
      { value: 'auto', label: 'Automatic — pairs form on draw' },
    ],
  },
  {
    key: 'outcome',
    label: 'Odd-card result',
    type: 'select',
    default: 'loss',
    choices: [
      { value: 'loss', label: 'Holder loses (Pagat)' },
      { value: 'win', label: 'Holder wins (reversed)' },
    ],
  },
  {
    key: 'variant',
    label: 'Old Maid variant',
    type: 'select',
    default: 'standard',
    choices: [
      { value: 'standard', label: 'Standard Old Maid / Black Peter' },
      { value: 'special', label: 'Special paired pack + Old Maid card' },
      { value: 'schwarzer', label: 'Schwarzer Peter — 32-card black jack' },
      { value: 'schwarzer-special', label: 'Schwarzer Peter — special paired pack' },
      { value: 'papaz', label: 'Papaz Kaçtı — 49 cards, three Kings removed' },
    ],
  },
  {
    key: 'papazMode',
    label: 'Papaz ending',
    type: 'select',
    default: 'penalty',
    choices: [
      { value: 'penalty', label: 'Penalty points; fewest below 5 wins' },
      { value: 'eliminate', label: 'Eliminate odd-King holder; last survivor wins' },
    ],
  },
  {
    key: 'specialPairs',
    label: 'Special-pack pairs',
    type: 'select',
    default: '15',
    choices: [
      { value: '15', label: '15 pairs + odd card (31 cards)' },
      { value: '18', label: '18 pairs + odd card (37 cards)' },
    ],
  },
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

/** User-facing Pagat Old Maid defaults. Direct legacy callers keep the house
 *  defaults unless they explicitly request the Pagat profile. */
export function pagatOptions() {
  return {
    ...defaultOptions(),
    ruleset: 'pagat',
    hidden: 'queen',
    opening: 'dealer',
    pairing: 'auto',
    outcome: 'loss',
    variant: 'standard',
    papazMode: 'penalty',
    specialPairs: '15',
  };
}

function pagatRules(options) {
  return options.ruleset === 'pagat' || Boolean(options.variant && options.variant !== 'standard');
}

export function setup(players, options = {}) {
  const pids = [...players];
  const base = options.ruleset === 'pagat' ? pagatOptions() : defaultOptions();
  const merged = { ...base, ...options };
  if (merged.ruleset === 'pagat') merged.pairing = 'auto';
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids, // seat order (circular); "right" = +1 index
    options: merged,
    round: 0,
    dealerIdx: 0,
    scores: Object.fromEntries(pids.map((p) => [p, 0])),
    hiddenCard: null, // secret until hiddenRevealed
    openingCard: null, // J♠ opening: {card, pid} — public from the deal
    hiddenRevealed: false,
    hands: Object.fromEntries(pids.map((p) => [p, []])),
    piles: [], // [{rank, cards:[card, card]}] — public
    turnPlayerId: null,
    drawableFrom: null, // who the current player must draw from
    pairWindow: null, // {pid, rank, card} — drawn match awaiting the slap decision
    outOrder: [], // eliminated this round, in order
    eliminated: [], // Papaz Kaçtı survivors are tracked across deals
    chorPlayerId: null,
    transferStreak: 0,
    events: [],
    winnerId: null,
  };
}

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) {
    state.events.splice(0, state.events.length - MAX_EVENTS);
  }
}

function activePlayers(state) {
  return state.players.filter((p) => state.hands[p].length > 0);
}

/** First active seat strictly after `fromIdx` (circular), or -1 if none. */
export function nextActiveIndex(state, fromIdx) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = (fromIdx + k) % n;
    if (state.hands[state.players[idx]].length > 0) return idx;
  }
  return -1;
}

/** Active seat before `fromIdx`; Pagat Old Maid offers to the left, so the
 *  drawer's source is the previous active seat in table order. */
export function previousActiveIndex(state, fromIdx) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = ((fromIdx - k) % n + n) % n;
    if (state.hands[state.players[idx]].length > 0) return idx;
  }
  return -1;
}

function drawerDirection(state) {
  return state.options.variant === 'papaz' ? -1 : 1;
}

function activeStep(state, fromIdx, direction) {
  return direction < 0 ? previousActiveIndex(state, fromIdx) : nextActiveIndex(state, fromIdx);
}

function sourceIndex(state, idx) {
  return activeStep(state, idx, -drawerDirection(state));
}

/** Deal `shuffled` (51 cards, or all 52 under the J♠ opening) one at a time
 *  from the dealer's right. Exported for tests; used by startRound.
 *  Returns hands keyed by playerId. */
export function dealHands(players, dealerIdx, shuffled) {
  const n = players.length;
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  // One at a time from the dealer's right: card i goes to seat
  // (dealerIdx + 1 + i) % n, so the first (length % n) recipients in deal
  // order get the extra card.
  shuffled.forEach((c, i) => {
    hands[players[(dealerIdx + 1 + i) % n]].push({
      rank: c.rank,
      suit: c.suit,
      id: `c${i + 1}`,
    });
  });
  return hands;
}

/** The deterministic part of a deal: hidden card + hands, drawn from the rng
 *  stream in a fixed order. Exported so clients can re-verify their hand
 *  against a revealed commit-reveal seed (verify.js). */
export function planDeal(players, dealerIdx, options, rng) {
  const variant = options.variant ?? 'standard';
  if (variant === 'special' || variant === 'schwarzer-special') {
    const pairCount = Number(options.specialPairs ?? (variant === 'schwarzer-special' ? 18 : 15));
    const deck = [];
    for (let i = 0; i < pairCount; i++) {
      const rank = RANKS[i % RANKS.length];
      deck.push(
        {rank, suit: SUITS[i % SUITS.length]},
        {rank, suit: SUITS[(i + 1) % SUITS.length]}
      );
    }
    const odd = {rank: variant === 'schwarzer-special' ? 'PETER' : 'OLD', suit: '★'};
    deck.push(odd);
    return {hiddenCard: odd, hands: dealHands(players, dealerIdx, shuffle(deck, rng))};
  }
  if (variant === 'papaz') {
    const deck = createDeck();
    const kingIndices = deck.map((c, i) => c.rank === 'K' ? i : -1).filter((i) => i >= 0);
    const chosen = [];
    while (chosen.length < 3) {
      const at = Math.floor(rng() * kingIndices.length);
      if (!chosen.includes(kingIndices[at])) chosen.push(kingIndices[at]);
    }
    const remainingKing = deck[kingIndices.find((i) => !chosen.includes(i))];
    const filtered = deck.filter((c, i) => c.rank !== 'K' || !chosen.includes(i));
    return {hiddenCard: remainingKing, hands: dealHands(players, dealerIdx, shuffle(filtered, rng))};
  }
  if (variant === 'schwarzer') {
    const deck = createDeck().filter((c) => ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'].includes(c.rank));
    const hideIdx = deck.findIndex((c) => c.rank === 'J' && c.suit === '♠');
    const [hiddenCard] = deck.splice(hideIdx, 1);
    return {hiddenCard, hands: dealHands(players, dealerIdx, shuffle(deck, rng))};
  }
  const deck = createDeck();
  let hiddenCard = null;
  if (options.opening !== 'jsade') {
    // Pagat Old Maid removes a queen; Black Peter a jack; Julaamchor any card.
    // The rank follows the option alone — the ruleset only picks the defaults,
    // so a house table that asks for a queen really does lose a queen. The J♠
    // opening instead deals all 52 and discards that card face up.
    const wantedRank = options.hidden === 'random'
      ? null
      : options.hidden === 'queen'
        ? 'Q'
        : 'J';
    let hideIdx;
    if (wantedRank) {
      const idxs = [];
      deck.forEach((c, i) => {
        if (c.rank === wantedRank) idxs.push(i);
      });
      hideIdx = idxs[Math.floor(rng() * idxs.length)];
    } else {
      hideIdx = Math.floor(rng() * deck.length);
    }
    hiddenCard = deck[hideIdx];
    deck.splice(hideIdx, 1); // 51 cards remain
  }
  return { hiddenCard, hands: dealHands(players, dealerIdx, shuffle(deck, rng)) };
}

/** Pure: split `hand` into same-rank pairs and the kept leftovers. Deal
 * verification mirrors this to compare planDeal output against the wire hand
 * (the first HAND a player sees is already post-lay). */
export function splitPairs(hand) {
  const byRank = new Map();
  for (const c of hand) {
    if (!byRank.has(c.rank)) byRank.set(c.rank, []);
    byRank.get(c.rank).push(c);
  }
  const piles = [];
  const kept = [];
  for (const [, cards] of byRank) {
    while (cards.length >= 2) {
      const b = cards.pop();
      const a = cards.pop();
      piles.push({ rank: a.rank, cards: [a, b] });
    }
    kept.push(...cards);
  }
  return { piles, kept };
}

/** Lay down every pair in a hand (same rank, any suits). Mutates state. */
function layPairs(state, pid) {
  const { piles, kept } = splitPairs(state.hands[pid]);
  state.piles.push(...piles);
  state.hands[pid] = kept;
}

export function startRound(state, { rng = Math.random } = {}) {
  const n = state.players.length;
  if (n < MIN_PLAYERS) throw new Error(`need at least ${MIN_PLAYERS} players`);
  state.eliminated ??= [];
  if (state.options.variant === 'papaz' && state.options.papazMode === 'eliminate') {
    const survivors = state.players.filter((p) => !state.eliminated.includes(p));
    if (survivors.length <= 1) {
      state.phase = 'matchOver';
      state.winnerId = survivors[0] ?? null;
      return state;
    }
  }

  state.round += 1;
  // First dealer drawn by lot; afterwards the deal moves one seat to the right.
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;

  state.phase = 'playing';
  state.hiddenRevealed = false;
  state.chorPlayerId = null;
  state.pairWindow = null;
  state.outOrder = [];
  state.piles = [];
  state.openingCard = null;
  state.winnerId = null;
  state.reconstructedPublic = null;
  state.transferStreak = 0;

  const plan = planDeal(state.players, state.dealerIdx, state.options, rng);
  state.hiddenCard = plan.hiddenCard;
  state.hands = plan.hands;

  // J♠ opening comes before the opening pairs: the holder discards J♠ face
  // up and opens; only then does everybody lay the pairs already in hand.
  const pagat = pagatRules(state.options);
  let openIdx = state.dealerIdx;
  if (!pagat && state.options.opening === 'jsade') {
    const idx = state.players.findIndex((p) =>
      state.hands[p].some((c) => c.rank === 'J' && c.suit === '♠')
    );
    if (idx >= 0) {
      const pid = state.players[idx];
      const [js] = state.hands[pid].splice(
        state.hands[pid].findIndex((c) => c.rank === 'J' && c.suit === '♠'),
        1
      );
      state.openingCard = { card: js, pid };
      pushEvent(state, { t: 'open', pid });
      openIdx = idx;
    }
  }

  // Everybody puts their pairs down straight away, after the opening card.
  for (const pid of state.players) layPairs(state, pid);

  // Empty hands are safe from the start.
  state.outOrder = state.players.filter((p) => state.hands[p].length === 0);

  pushEvent(state, { t: 'deal', round: state.round });

  // A deal where laying pairs emptied every hand but one is already decided:
  // end the round now instead of running a self-draw loop to the streak void.
  if (activePlayers(state).length <= 1) {
    endRound(state);
    return;
  }

  // Pagat Old Maid: the dealer offers to the next active seat (their left),
  // so the first drawer is that next seat and the dealer is the source. If
  // the dealer is already empty, the next active player offers instead.
  let startIdx;
  if (pagat) {
    const direction = drawerDirection(state);
    const offererIdx = state.hands[state.players[state.dealerIdx]].length > 0
      ? state.dealerIdx
      : activeStep(state, state.dealerIdx, direction);
    startIdx = offererIdx < 0 ? -1 : activeStep(state, offererIdx, direction);
  } else {
    startIdx = nextActiveIndex(state, openIdx);
  }
  if (startIdx === -1) {
    endRound(state); // pathological; cannot happen with 51 cards in play
    return;
  }
  setTurn(state, startIdx);
}

function setTurn(state, idx) {
  state.turnPlayerId = state.players[idx];
  const drawIdx = pagatRules(state.options)
    ? sourceIndex(state, idx)
    : nextActiveIndex(state, idx);
  state.drawableFrom = drawIdx >= 0 ? state.players[drawIdx] : null;
}

function eliminate(state, pid) {
  if (!state.outOrder.includes(pid)) {
    state.outOrder.push(pid);
    pushEvent(state, { t: 'out', pid });
  }
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const w = state.pairWindow;
  if (w) {
    // Mid-decision: slap the drawn match or keep it and move on.
    if (w.pid !== playerId) return [];
    return [
      { type: 'PAIR', playerId, rank: w.rank },
      { type: 'KEEP', playerId },
    ];
  }
  const acts = [];
  if (state.options.pairing !== 'auto') {
    const counts = new Map();
    for (const c of state.hands[playerId]) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    for (const [rank, n] of counts) {
      if (n >= 2) acts.push({ type: 'PAIR', playerId, rank });
    }
  }
  const idx = state.players.indexOf(playerId);
  const tIdx = pagatRules(state.options)
    ? sourceIndex(state, idx)
    : nextActiveIndex(state, idx);
  if (tIdx < 0) return acts;
  const target = state.players[tIdx];
  return acts.concat(state.hands[target].map((_, i) => ({ type: 'DRAW', playerId, target, index: i })));
}

/** Mix a card into a hand at a random position — nobody can follow its trail. */
function mixIn(state, pid, card, rng) {
  const hand = state.hands[pid];
  hand.splice(Math.floor(rng() * (hand.length + 1)), 0, card);
}

/** The private slap decision, for the drawer's HAND message only. */
export function windowOf(state, playerId) {
  const w = state.pairWindow;
  return w && w.pid === playerId ? { rank: w.rank, card: publicCard(w.card) } : null;
}

/** Shared draw tail: out/safe checks, streak void, turn to the player drawn
 *  from. Used by DRAW and by both pair-window resolutions. */
function drawTail(state) {
  if (activePlayers(state).length <= 1) {
    endRound(state);
    return { ok: true };
  }
  if (pagatRules(state.options)) {
    // The drawer moves clockwise for Old Maid and anti-clockwise for Papaz;
    // the source is always the opposite neighbour. If the drawer emptied,
    // the next active offerer supplies the following drawer.
    const direction = drawerDirection(state);
    const currentIdx = state.players.indexOf(state.turnPlayerId);
    let nextDrawerIdx;
    if (currentIdx >= 0 && state.hands[state.turnPlayerId].length > 0) {
      nextDrawerIdx = activeStep(state, currentIdx, direction);
    } else {
      const offererIdx = activeStep(state, currentIdx, direction);
      nextDrawerIdx = offererIdx < 0 ? -1 : activeStep(state, offererIdx, direction);
    }
    if (nextDrawerIdx < 0) endRound(state);
    else setTurn(state, nextDrawerIdx);
    return { ok: true };
  }
  if (state.transferStreak > MAX_TRANSFER_STREAK) {
    voidRound(state, 'transfer-streak');
    return { ok: true };
  }
  const target = state.drawableFrom;
  if (!target) {
    endRound(state);
    return { ok: true };
  }
  let nextIdx = state.players.indexOf(target);
  if (nextIdx < 0 || state.hands[target].length === 0) {
    nextIdx = nextActiveIndex(state, Math.max(0, nextIdx));
  }
  if (nextIdx < 0) {
    endRound(state);
    return { ok: true };
  }
  setTurn(state, nextIdx);
  return { ok: true };
}

/** Slap a pair the player already holds — a move of its own, not a draw. */
function slapPair(state, action) {
  if (state.options.pairing === 'auto') return { ok: false, reason: 'auto-pairing' };
  const myHand = state.hands[action.playerId];
  let rest = myHand.slice();
  const laid = [];
  for (;;) {
    const idxs = [];
    for (let k = 0; k < rest.length && idxs.length < 2; k++) {
      if (rest[k].rank === action.rank) idxs.push(k);
    }
    if (idxs.length < 2) break;
    laid.push([rest[idxs[0]], rest[idxs[1]]]);
    rest = rest.filter((_, k) => k !== idxs[0] && k !== idxs[1]);
  }
  if (!laid.length) return { ok: false, reason: 'no-pair' };
  state.hands[action.playerId] = rest;
  for (const [a, b] of laid) {
    state.piles.push({ rank: action.rank, cards: [a, b] });
    pushEvent(state, { t: 'pair', pid: action.playerId, rank: action.rank });
  }
  if (rest.length === 0) eliminate(state, action.playerId);
  state.transferStreak = 0;
  if (activePlayers(state).length <= 1) {
    endRound(state);
    return { ok: true };
  }
  const nxt = pagatRules(state.options)
    ? activeStep(state, state.players.indexOf(action.playerId), drawerDirection(state))
    : nextActiveIndex(state, state.players.indexOf(action.playerId));
  if (nxt < 0) {
    endRound(state);
    return { ok: true };
  }
  setTurn(state, nxt);
  return { ok: true };
}

/**
 * Apply a validated-or-not action. Returns {ok:true} or {ok:false, reason}.
 * Invalid actions leave state untouched.
 */
export function applyAction(state, action, { rng = Math.random } = {}) {
  if (!action || !action.type) return { ok: false, reason: 'unknown-action' };
  if (state.phase !== 'playing') return { ok: false, reason: 'round-not-active' };
  const known = action.type === 'DRAW' || action.type === 'PAIR' || action.type === 'KEEP';
  if (!known) return { ok: false, reason: 'unknown-action' };
  if (action.playerId !== state.turnPlayerId) return { ok: false, reason: 'not-your-turn' };

  const w = state.pairWindow;
  if (w && w.pid === action.playerId) {
    if (action.type === 'PAIR') return resolvePair(state, action);
    if (action.type === 'KEEP') return resolveKeep(state, action, rng);
    return { ok: false, reason: 'window-open' };
  }
  if (action.type === 'KEEP') return { ok: false, reason: 'no-window' };
  if (action.type === 'PAIR') return slapPair(state, action);

  const drawerIdx = state.players.indexOf(action.playerId);
  const targetIdx = pagatRules(state.options)
    ? sourceIndex(state, drawerIdx)
    : nextActiveIndex(state, drawerIdx);
  if (targetIdx < 0) return { ok: false, reason: 'no-active-target' };
  const target = state.players[targetIdx];
  if (action.target !== target) return { ok: false, reason: 'bad-target' };

  const hand = state.hands[target];
  const index = action.index;
  if (!Number.isInteger(index) || index < 0 || index >= hand.length) {
    return { ok: false, reason: 'bad-index' };
  }

  const [card] = hand.splice(index, 1);
  const myHand = state.hands[action.playerId];
  const matchIdx = myHand.findIndex((c) => c.rank === card.rank);

  if (matchIdx >= 0 && state.options.pairing === 'auto') {
    const [match] = myHand.splice(matchIdx, 1);
    state.piles.push({ rank: card.rank, cards: [card, match] });
    pushEvent(state, { t: 'pair', pid: action.playerId, rank: card.rank });
    if (myHand.length === 0) eliminate(state, action.playerId);
    state.transferStreak = 0;
  } else if (matchIdx >= 0) {
    // Manual table: the drawn card waits face-up for the slap decision.
    state.pairWindow = { pid: action.playerId, rank: card.rank, card };
    pushEvent(state, { t: 'draw', pid: action.playerId, from: target });
  } else {
    // Mix the drawn card in at a random position — nobody can follow its trail.
    mixIn(state, action.playerId, card, rng);
    pushEvent(state, { t: 'draw', pid: action.playerId, from: target });
    state.transferStreak += 1;
  }

  // "When your last card is taken … you are out and safe."
  if (hand.length === 0) eliminate(state, target);

  if (activePlayers(state).length <= 1) {
    // A round can end while a slap decision is open (the draw emptied the
    // source). Fold the limbo card into the drawer's hand so nothing is lost.
    if (state.pairWindow) {
      mixIn(state, state.pairWindow.pid, state.pairWindow.card, rng);
      state.pairWindow = null;
    }
    endRound(state);
    return { ok: true };
  }

  if (state.pairWindow) return { ok: true }; // the decision ends the draw, not the turn

  return drawTail(state);
}

/** Slap: the drawn card plus one from hand leave together. */
function resolvePair(state, action) {
  const w = state.pairWindow;
  if (action.rank !== w.rank) return { ok: false, reason: 'bad-pair' };
  const myHand = state.hands[action.playerId];
  const matchIdx = myHand.findIndex((c) => c.rank === w.rank);
  if (matchIdx < 0) return { ok: false, reason: 'no-pair' };
  const [match] = myHand.splice(matchIdx, 1);
  state.piles.push({ rank: w.rank, cards: [w.card, match] });
  state.pairWindow = null;
  pushEvent(state, { t: 'pair', pid: action.playerId, rank: w.rank });
  if (myHand.length === 0) eliminate(state, action.playerId);
  state.transferStreak = 0;
  return drawTail(state);
}

/** Keep: the drawn card mixes into the hand, the pair stays buried. */
function resolveKeep(state, action, rng) {
  const w = state.pairWindow;
  state.pairWindow = null;
  mixIn(state, action.playerId, w.card, rng);
  pushEvent(state, { t: 'keep', pid: action.playerId });
  state.transferStreak += 1;
  return drawTail(state);
}

function endRound(state) {
  const active = activePlayers(state);
  state.chorPlayerId = active.length === 1 ? active[0] : null;
  state.hiddenRevealed = true;
  state.eliminated ??= [];
  if (state.options.variant === 'papaz' && state.chorPlayerId) {
    if (state.options.papazMode === 'eliminate') {
      if (!state.eliminated.includes(state.chorPlayerId)) state.eliminated.push(state.chorPlayerId);
      pushEvent(state, {t: 'eliminated', pid: state.chorPlayerId});
      const survivors = state.players.filter((p) => !state.eliminated.includes(p));
      if (survivors.length <= 1) {
        state.phase = 'matchOver';
        state.winnerId = survivors[0] ?? null;
        pushEvent(state, {t: 'end', reason: 'survivor'});
      } else {
        state.phase = 'roundOver';
        state.winnerId = null;
      }
      return;
    }
    state.scores[state.chorPlayerId] = (state.scores[state.chorPlayerId] ?? 0) + 1;
    pushEvent(state, {t: 'chor', pid: state.chorPlayerId});
    finishRound(state);
    return;
  }
  if (state.chorPlayerId) {
    const reversed = pagatRules(state.options) && state.options.outcome === 'win';
    state.scores[state.chorPlayerId] = (state.scores[state.chorPlayerId] ?? 0) + (reversed ? -1 : 1);
    pushEvent(state, { t: 'chor', pid: state.chorPlayerId });
  }
  finishRound(state);
}

function voidRound(state, reason) {
  state.chorPlayerId = null;
  state.hiddenRevealed = true;
  pushEvent(state, { t: 'void', reason });
  finishRound(state);
}

/** Papaz penalty mode runs to PAPAZ_TARGET points, so no deal count applies. */
function isPapazPenalty(state) {
  return state.options.variant === 'papaz' && state.options.papazMode === 'penalty';
}

function finishRound(state) {
  if (isPapazPenalty(state)) {
    if (state.players.some((p) => (state.scores[p] ?? 0) >= PAPAZ_TARGET)) {
      state.phase = 'matchOver';
      state.winnerId = pickWinner(state);
      pushEvent(state, {t: 'end', reason: 'penalty-limit'});
    } else {
      state.phase = 'roundOver';
    }
    return;
  }
  const total = Number(state.options.rounds) || 1;
  if (state.round >= total) {
    state.phase = 'matchOver';
    state.winnerId = pickWinner(state);
    pushEvent(state, { t: 'end', reason: 'match' });
  } else {
    state.phase = 'roundOver';
  }
}

/** Fewest chor points wins; ties → earliest seat. */
function pickWinner(state) {
  let best = null;
  for (const p of state.players) {
    if (best === null || (state.scores[p] ?? 0) < (state.scores[best] ?? 0)) best = p;
  }
  return best;
}

function publicCard(c) {
  return { rank: c.rank, suit: c.suit };
}

/** Everything safe to broadcast. Never contains hands, deck order, or the
 *  hidden card before reveal. */
export function publicView(state) {
  if ((state.phase === 'roundOver' || state.phase === 'matchOver') && state.reconstructedPublic) {
    return {...state.reconstructedPublic};
  }
  const ended = state.phase === 'roundOver' || state.phase === 'matchOver';
  const playing = state.phase === 'playing';
  return {
    activeGameId: GAME_ID,
    phase: state.phase,
    players: [...state.players],
    options: { ...state.options },
    round: state.round,
    // null: a Papaz penalty match has no deal count — the target is below.
    totalRounds: isPapazPenalty(state) ? null : Number(state.options.rounds) || 1,
    dealerIdx: state.dealerIdx,
    scores: { ...state.scores },
    eliminated: [...(state.eliminated ?? [])],
    variant: state.options.variant ?? 'standard',
    papazMode: state.options.papazMode ?? 'penalty',
    matchTarget: isPapazPenalty(state) ? PAPAZ_TARGET : null,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    // Compact wire form: [rank, suit, suit]. A pair is two cards of one rank,
    // so the suits are the only per-card datum worth sending — ~16B/pile here
    // vs ~75B as card objects, on the message sent after every single move.
    piles: state.piles.map((pr) => [pr.rank, pr.cards[0].suit, pr.cards[1].suit]),
    outOrder: [...state.outOrder],
    events: state.events.slice(-8),
    turnPlayerId: playing ? state.turnPlayerId : null,
    drawableFrom: playing ? state.drawableFrom : null,
    chorPlayerId: ended ? state.chorPlayerId : null,
    hiddenRevealed: state.hiddenRevealed,
    hiddenCard: ended && state.hiddenCard ? publicCard(state.hiddenCard) : null,
    opening: state.openingCard ? { ...state.openingCard, card: publicCard(state.openingCard.card) } : null,
    chorHand:
      ended && state.chorPlayerId ? state.hands[state.chorPlayerId].map(publicCard) : null,
    winnerId: state.phase === 'matchOver' ? state.winnerId : null,
  };
}

/** Private: one player's actual hand (host sends targeted, never broadcast). */
export function handOf(state, playerId) {
  return state.hands[playerId] ?? [];
}

/** Seats still eligible for a Papaz elimination redeal. */
export function participants(state, seats) {
  if (state.options.variant === 'papaz' && state.options.papazMode === 'eliminate') {
    return seats.filter((p) => !(state.eliminated ?? []).includes(p));
  }
  return seats;
}

