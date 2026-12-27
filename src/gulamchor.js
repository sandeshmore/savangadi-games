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

import { createDeck, shuffle } from './cards.js';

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

export const OPTIONS_SCHEMA = [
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
      { value: 'jack', label: 'A jack (classic)' },
      { value: 'random', label: 'Random card (Julaamchor)' },
    ],
  },
  {
    key: 'opening',
    label: 'Opening',
    type: 'select',
    default: 'removed',
    choices: [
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
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

export function setup(players, options = {}) {
  const pids = [...players];
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids, // seat order (circular); "right" = +1 index
    options: { ...defaultOptions(), ...options },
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
  const deck = createDeck();
  let hiddenCard = null;
  if (options.opening !== 'jsade') {
    // Take one card out face down, unseen (classic: a jack). The J♠ opening
    // instead deals all 52 and discards the spade jack from play face up.
    let hideIdx;
    if (options.hidden === 'jack') {
      const jackIdxs = [];
      deck.forEach((c, i) => {
        if (c.rank === 'J') jackIdxs.push(i);
      });
      hideIdx = jackIdxs[Math.floor(rng() * jackIdxs.length)];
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
  let openIdx = state.dealerIdx;
  if (state.options.opening === 'jsade') {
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

  // First to draw: the J♠ holder's right under the J♠ opening (their discard
  // was their opening move), otherwise the dealer's right — skipping anyone
  // already out.
  const startIdx = nextActiveIndex(state, openIdx);
  if (startIdx === -1) {
    endRound(state); // pathological; cannot happen with 51 cards in play
    return;
  }
  setTurn(state, startIdx);
}

function setTurn(state, idx) {
  state.turnPlayerId = state.players[idx];
  const drawIdx = nextActiveIndex(state, idx);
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
  const tIdx = nextActiveIndex(state, idx);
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
  for (const [a, b] of laid) state.piles.push({ rank: action.rank, cards: [a, b] });
  if (rest.length === 0) eliminate(state, action.playerId);
  state.transferStreak = 0;
  if (activePlayers(state).length <= 1) {
    endRound(state);
    return { ok: true };
  }
  const nxt = nextActiveIndex(state, state.players.indexOf(action.playerId));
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
  const targetIdx = nextActiveIndex(state, drawerIdx);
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
  if (state.chorPlayerId) {
    state.scores[state.chorPlayerId] = (state.scores[state.chorPlayerId] ?? 0) + 1;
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

function finishRound(state) {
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
    totalRounds: Number(state.options.rounds) || 1,
    dealerIdx: state.dealerIdx,
    scores: { ...state.scores },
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

export function isOver(state) {
  return state.phase === 'matchOver';
}

export function getWinner(state) {
  return state.winnerId;
}