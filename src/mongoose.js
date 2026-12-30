// Mongoose (Mungus) — the fast shedding game from GameYantra: work through
// your closed pile, flip the top card, and find it a home on the centre stack
// or an opponent's open pile (exactly one rank above or below their top).
// Nowhere to go? Dump it on your own pile — but if a legal play existed, the
// table shouts Mongoose and every opponent feeds you a card. First closed
// pile empty wins the deal; rules after the GameYantra Mongoose page, with
// the centre-stack extension (same suit or rank) formalized here.
//
// Pure rules module: no DOM, no network.

import {RANKS, createDeck, shuffle} from './cards.js';

export const GAME_ID = 'mongoose';
export const GAME_NAME = 'Mungus';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SCORE_BEST = 'high'; // deals won: more is better

export const OPTIONS_SCHEMA = [
  {
    key: 'cardsEach',
    label: 'Cards each',
    type: 'select',
    default: '7',
    choices: [
      {value: '5', label: '5 cards'},
      {value: '7', label: '7 cards'},
      {value: '10', label: '10 cards'},
    ],
  },
  {
    key: 'deals',
    label: 'Deals',
    type: 'select',
    default: '1',
    choices: [
      {value: '1', label: 'Single deal'},
      {value: '3', label: 'Best of 3'},
      {value: '5', label: 'Best of 5'},
    ],
  },
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

const MAX_EVENTS = 16;
const DECK_SIZE = 52;

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

function rankOf(card) {
  return RANKS.indexOf(card.rank) + 1; // 1..13, ace low
}

/** Adjacent ranks, no wrap: A meets 2, K meets Q. */
function adjacent(a, b) {
  return Math.abs(rankOf(a) - rankOf(b)) === 1;
}

export function setup(players, options = {}) {
  const pids = [...players];
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids,
    options: {...defaultOptions(), ...options},
    round: 0,
    dealerIdx: 0,
    closed: {}, // each player's face-down pile
    open: Object.fromEntries(pids.map((p) => [p, []])), // own face-up dump pile
    center: [], // shared face-up stack
    turnPlayerId: null,
    scores: Object.fromEntries(pids.map((p) => [p, 0])),
    lastDeal: null,
    winnerId: null,
    events: [],
  };
}

/** Return a user-facing error when the requested deal cannot fit one deck. */
export function validateDeal(players, options = {}) {
  const each = Number(options?.cardsEach ?? 7);
  if (!Number.isInteger(each) || each < 1) return 'Mungus cards-each must be a positive whole number';
  if (players.length * each > DECK_SIZE) {
    return `Mungus needs ${players.length * each} cards, but one deck has ${DECK_SIZE}`;
  }
  return null;
}

/** The deterministic part of a deal: closed piles, drawn from the rng stream
 *  in a fixed order. Exported so clients can re-verify their pile against a
 *  revealed commit-reveal seed (verify.js); `hands` is the closed pile. */
export function planDeal(players, dealerIdx, options, rng) {
  const error = validateDeal(players, options);
  if (error) throw new Error(error);
  const n = players.length;
  const each = Number(options?.cardsEach ?? 7);
  const deck = shuffle(createDeck(), rng);
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  for (let i = 0; i < each * n; i++) hands[players[(dealerIdx + 1 + i) % n]].push(deck[i]);
  return {hands};
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  if (n < MIN_PLAYERS) throw new Error(`need at least ${MIN_PLAYERS} players`);
  const error = validateDeal(state.players, state.options);
  if (error) throw new Error(error);
  state.round += 1;
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;
  state.closed = planDeal(state.players, state.dealerIdx, state.options, rng).hands;
  state.open = Object.fromEntries(state.players.map((p) => [p, []]));
  state.center = [];
  state.lastDeal = null;
  state.winnerId = null;
  state.reconstructedPublic = null;
  state.phase = 'playing';
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  pushEvent(state, {t: 'deal', round: state.round});
  return state;
}

/** Centre stack: an empty stack takes anything; otherwise suit or rank. */
export function canCenter(top, card) {
  return !top || top.suit === card.suit || top.rank === card.rank;
}

/** Opponent pile: empty takes anything, otherwise exactly one rank away. */
export function canOpposite(top, card) {
  return !top || adjacent(top, card);
}

/** Where the flipped card may go: centre, each opponent's pile, or self. */
export function legalTargets(state, playerId) {
  const card = (state.closed[playerId] ?? [])[0];
  if (!card) return {card: null, center: false, opponents: [], self: false, penalty: false};
  const center = canCenter(state.center[state.center.length - 1], card);
  const opponents = state.players
    .filter((p) => p !== playerId && (state.closed[p] ?? []).length > 0)
    .filter((p) => canOpposite(state.open[p][state.open[p].length - 1], card));
  return {
    card,
    center,
    opponents,
    self: true,
    penalty: center || opponents.length > 0,
  };
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const t = legalTargets(state, playerId);
  if (!t.card) return [];
  const acts = [];
  if (t.center) acts.push({type: 'PLAY', playerId, target: 'center'});
  for (const p of t.opponents) acts.push({type: 'PLAY', playerId, target: p});
  acts.push({type: 'PLAY', playerId, target: 'self'});
  return acts;
}

/** Close the deal for `pid`: score it, crown the fullest pile, advance the match. */
function finishDeal(state, pid) {
  let mongoosePid = pid;
  for (const p of state.players) {
    if ((state.closed[p] ?? []).length > (state.closed[mongoosePid] ?? []).length) mongoosePid = p;
  }
  state.scores[pid] += 1;
  state.lastDeal = {winnerPid: pid, mongoosePid};
  pushEvent(state, {t: 'out', pid, mongoosePid});
  const total = Number(state.options.deals);
  if (state.round >= total) {
    let best = state.players[0];
    for (const p of state.players) if (state.scores[p] > state.scores[best]) best = p;
    const tied = state.players.filter((p) => state.scores[p] === state.scores[best]);
    state.phase = 'matchOver';
    state.winnerId = tied.length === 1 ? best : null;
    pushEvent(state, {t: 'end'});
  } else {
    state.phase = 'roundOver';
    state.winnerId = pid;
  }
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  if (action.type !== 'PLAY') return {ok: false, reason: 'unknown-action'};
  const pid = action.playerId;
  const targets = legalTargets(state, pid);
  if (!targets.card) return {ok: false, reason: 'round-not-active'};
  const card = targets.card;

  const toCenter = action.target === 'center';
  const toSelf = action.target === 'self';
  const toOpp = !toCenter && !toSelf ? action.target : null;
  if (!toCenter && !toSelf && !targets.opponents.includes(toOpp)) {
    return {ok: false, reason: 'illegal-play'};
  }
  if (toCenter && !targets.center) return {ok: false, reason: 'illegal-play'};

  state.closed[pid].shift(); // the flip leaves the closed pile
  if (toCenter) state.center.push(card);
  else if (toSelf) state.open[pid].push(card);
  else state.open[toOpp].push(card);
  pushEvent(state, {t: 'play', pid, target: toCenter ? 'center' : toSelf ? 'self' : toOpp, card});

  if (toSelf && targets.penalty) {
    // Mongoose! — every opponent with cards left feeds the dump a card.
    let fed = 0;
    for (const p of state.players) {
      if (p === pid) continue;
      const taken = state.closed[p].shift();
      if (taken) {
        state.closed[pid].push(taken);
        fed += 1;
      }
    }
    pushEvent(state, {t: 'mongoose', pid, fed});
  }

  // First empty pile ends the deal — the mover's, or one fed by the penalty.
  const gone = state.players.find((p) => (state.closed[p] ?? []).length === 0);
  if (gone) {
    finishDeal(state, gone);
    return {ok: true};
  }

  // Next seat still holding a closed pile.
  let next = state.turnPlayerId;
  for (let i = 1; i <= state.players.length; i++) {
    const cand = state.players[(state.players.indexOf(pid) + i) % state.players.length];
    if ((state.closed[cand] ?? []).length > 0) {
      next = cand;
      break;
    }
  }
  state.turnPlayerId = next;
  return {ok: true};
}

/** What everyone sees: piles are face-up by design; closed counts only. */
export function publicView(state) {
  if ((state.phase === 'roundOver' || state.phase === 'matchOver') && state.reconstructedPublic) {
    return {...state.reconstructedPublic};
  }
  const flipped = state.phase === 'playing' ? (state.closed[state.turnPlayerId] ?? [])[0] ?? null : null;
  return {
    activeGameId: GAME_ID,
    phase: state.phase,
    players: [...state.players],
    round: state.round,
    totalRounds: Number(state.options.deals),
    dealerIdx: state.dealerIdx,
    options: {...state.options},
    scores: {...state.scores},
    closedCounts: Object.fromEntries(state.players.map((p) => [p, (state.closed[p] ?? []).length])),
    openCounts: Object.fromEntries(state.players.map((p) => [p, state.open[p].length])),
    openTops: Object.fromEntries(state.players.map((p) => [p, state.open[p][state.open[p].length - 1] ?? null])),
    centerTop: state.center[state.center.length - 1] ?? null,
    centerCount: state.center.length,
    flipped,
    turnPlayerId: state.turnPlayerId,
    lastDeal: state.lastDeal ? {...state.lastDeal} : null,
    winnerId: state.winnerId,
    events: state.events.slice(-8),
  };
}

/** Private: the closed pile is the hand — it never rides the wire. */
export function handOf(state, playerId) {
  return state.closed[playerId] ?? [];
}