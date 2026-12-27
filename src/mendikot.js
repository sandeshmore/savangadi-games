// Mendikot (Mendhicoat / Mindi Coat / Dehla Pakad family) — the four-player
// partnership trick-taking game from Maharashtra and Gujarat: thirteen cards
// each, follow suit, and the team that captures the tens wins the deal.
// Rules after Pagat (McLeod): https://www.pagat.com/pointtrk/mendikot.html
//
// Pure rules module: no DOM, no network. The host drives it through the same
// engine surface every game provides (see src/games/index.js).

import {SUITS, RANKS, createDeck, shuffle} from './cards.js';

export const GAME_ID = 'mendikot';
export const GAME_NAME = 'Mendhicoat';
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 4;
export const SCORE_BEST = 'high'; // deal points: more is better

export const OPTIONS_SCHEMA = [
  {
    key: 'hukum',
    label: 'Trump (hukum)',
    type: 'select',
    default: 'cut',
    choices: [
      {value: 'cut', label: 'Cut — first slack card sets trump'},
      {value: 'drawn', label: 'Drawn card before the deal'},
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

// Ace-high, per Pagat: A-K-Q-J-10-9-…-2. (cards.js RANK_IDX is ace-low,
// which fits Badam Saat runs but not this game.)
const RANK_IDX = Object.fromEntries(
  RANKS.map((r) => [r, r === 'A' ? 14 : 'JQK'.includes(r) ? 'JQK'.indexOf(r) + 11 : Number(r)])
);
const MAX_EVENTS = 16;

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

/** Seat 0 and 2 form one team against 1 and 3 — partners sit opposite. */
export function teamOf(state, pid) {
  const i = state.players.indexOf(pid);
  return i < 0 ? -1 : i % 2;
}

function teamPids(state, team) {
  return state.players.filter((_, i) => i % 2 === team);
}

/** Rank of a card within a trick: tens count as tens for capture, never high. */
function cardRank(card) {
  return RANK_IDX[card.rank];
}

export function setup(players, options = {}) {
  // The lobby holds one seat before friends arrive: team parity is only
  // meaningful once four are seated, which startRound enforces.
  const pids = [...players];
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids,
    options: {...defaultOptions(), ...options},
    round: 0,
    dealerIdx: 0,
    hands: {},
    turnPlayerId: null,
    leadSuit: null,
    trump: null, // suit once set; null until cut (or never, if nobody slacks)
    trick: [], // {pid, card} in play order, at most four
    tens: [0, 0], // ten-cards captured by each team this deal
    tricksWon: [0, 0],
    scores: Object.fromEntries(pids.map((p) => [p, 0])), // deals won, per player
    lastDeal: null, // result of the finished deal, for the over panel
    winnerId: null,
    matchWinnerTeam: null,
    events: [],
  };
}

/** The deterministic part of a deal: hands (and the drawn trump, if any),
 *  drawn from the rng stream in a fixed order. Exported so clients can
 *  re-verify their hand against a revealed commit-reveal seed (verify.js). */
export function planDeal(players, dealerIdx, options, rng) {
  const n = players.length;
  const deck = shuffle(createDeck(), rng);
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  // Pagat: first a batch of five to each seat, then batches of four.
  let ptr = 0;
  for (const size of [5, 4, 4]) {
    for (let offset = 1; offset <= n; offset++) {
      const pid = players[(dealerIdx + offset) % n];
      hands[pid].push(...deck.slice(ptr, ptr + size));
      ptr += size;
    }
  }
  // Drawn hukum: the first card of the shuffled pack sets trump, then goes
  // out in the deal like any other — all 52 still go out.
  return {
    hands,
    trump: options?.hukum === 'drawn' ? (deck[0]?.suit ?? SUITS[0]) : null,
  };
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  if (n !== MIN_PLAYERS) throw new Error(`Mendhicoat needs exactly ${MIN_PLAYERS} players`);
  state.round += 1;

  // Pagat's deal rule: a winning dealer keeps dealing (to the right on a win),
  // a losing dealer repeats unless the loss was a whitewash — then the partner.
  if (state.round === 1) {
    state.dealerIdx = Math.floor(rng() * n);
  } else {
    const prev = state.lastDeal;
    const dealerTeam = state.dealerIdx % 2;
    if (prev && prev.winnerTeam === dealerTeam) state.dealerIdx = (state.dealerIdx + 1) % n;
    else if (prev && prev.whitewash) state.dealerIdx = (state.dealerIdx + 2) % n;
  }

  const plan = planDeal(state.players, state.dealerIdx, state.options, rng);
  state.hands = plan.hands;
  state.trump = plan.trump;
  state.leadSuit = null;
  state.trick = [];
  state.tens = [0, 0];
  state.tricksWon = [0, 0];
  state.lastDeal = null;
  state.winnerId = null;
  state.matchWinnerTeam = null;
  state.reconstructedPublic = null;
  state.phase = 'playing';
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  pushEvent(state, {t: 'deal', round: state.round, trump: state.trump});
  return state;
}

/** Cards the player may legally play: the led suit if held, else anything.
 *  A slack card under cut-hukum is what reveals trump, so it is always legal. */
export function legalCards(hand, leadSuit) {
  if (!leadSuit) return [...hand];
  const follows = hand.filter((c) => c.suit === leadSuit);
  return follows.length ? follows : [...hand];
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  return legalCards(state.hands[playerId] ?? [], state.leadSuit).map((card) => ({
    type: 'PLAY',
    card,
  }));
}

function trickWinner(state) {
  const trumps = state.trick.filter((p) => p.card.suit === state.trump);
  const pool = trumps.length ? trumps : state.trick.filter((p) => p.card.suit === state.leadSuit);
  return pool.reduce((best, p) => (cardRank(p.card) > cardRank(best.card) ? p : best), pool[0]);
}

function endDeal(state) {
  const [ta, tb] = state.tens;
  let winnerTeam = -1;
  if (ta >= 3 || tb >= 3) winnerTeam = ta >= 3 ? 0 : 1;
  else if (ta === 2 && tb === 2) winnerTeam = state.tricksWon[0] >= 7 ? 0 : state.tricksWon[1] >= 7 ? 1 : -1;

  const whitewash = winnerTeam >= 0 && state.tricksWon[winnerTeam] === 13;
  const mendikot = winnerTeam >= 0 && state.tens[winnerTeam] === 4;
  for (const pid of winnerTeam >= 0 ? teamPids(state, winnerTeam) : []) state.scores[pid] += 1;

  state.lastDeal = {
    winnerTeam,
    tens: [...state.tens],
    tricksWon: [...state.tricksWon],
    whitewash,
    mendikot,
  };
  pushEvent(state, {t: 'dealEnd', winnerTeam, tens: [...state.tens], mendikot, whitewash});

  const total = Number(state.options.deals);
  if (state.round >= total) {
    const s0 = state.scores[state.players[0]] + state.scores[state.players[2]];
    const s1 = state.scores[state.players[1]] + state.scores[state.players[3]];
    state.phase = 'matchOver';
    state.winnerId = s0 === s1 ? null : state.players[s0 > s1 ? 0 : 1];
    state.matchWinnerTeam = s0 === s1 ? -1 : s0 > s1 ? 0 : 1;
    pushEvent(state, {t: 'end', winnerTeam: state.matchWinnerTeam});
  } else {
    state.phase = 'roundOver';
    state.winnerId = winnerTeam >= 0 ? teamPids(state, winnerTeam)[0] : null;
  }
  return {ok: true};
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  if (action.type !== 'PLAY') return {ok: false, reason: 'unknown-action'};

  const pid = action.playerId;
  const hand = state.hands[pid];
  const card = action.card;
  const at = card ? hand.findIndex((c) => c.rank === card.rank && c.suit === card.suit) : -1;
  if (at < 0) return {ok: false, reason: 'bad-card'};
  if (!legalCards(hand, state.leadSuit).some((c) => c.rank === card.rank && c.suit === card.suit)) {
    return {ok: false, reason: 'bad-card'};
  }

  hand.splice(at, 1);
  if (!state.leadSuit) state.leadSuit = card.suit;
  if (state.trump === null && state.trick.length > 0 && card.suit !== state.leadSuit) {
    // Cut hukum: the first card played when suit cannot be followed sets trump.
    state.trump = card.suit;
    pushEvent(state, {t: 'trump', suit: card.suit, pid});
  }
  state.trick.push({pid, card});
  pushEvent(state, {t: 'play', pid, card});

  if (state.trick.length < state.players.length) {
    state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
    return {ok: true};
  }

  const won = trickWinner(state);
  const team = teamOf(state, won.pid);
  state.tricksWon[team] += 1;
  state.tens[team] += state.trick.filter((p) => p.card.rank === '10').length;
  pushEvent(state, {t: 'trick', pid: won.pid, team});
  state.trick = [];
  state.leadSuit = null;
  state.turnPlayerId = won.pid;

  if (Object.values(state.hands).every((h) => h.length === 0)) return endDeal(state);
  return {ok: true};
}

/** What everyone sees. Hands never leave a device — only counts do. */
export function publicView(state) {
  if ((state.phase === 'roundOver' || state.phase === 'matchOver') && state.reconstructedPublic) {
    return {...state.reconstructedPublic};
  }
  return {
    activeGameId: GAME_ID,
    phase: state.phase,
    players: [...state.players],
    round: state.round,
    totalRounds: Number(state.options.deals),
    dealerIdx: state.dealerIdx,
    options: {...state.options},
    scores: {...state.scores},
    handCounts: Object.fromEntries(state.players.map((p) => [p, (state.hands[p] ?? []).length])),
    turnPlayerId: state.turnPlayerId,
    leadSuit: state.leadSuit,
    trump: state.trump,
    trick: state.trick.map((p) => ({pid: p.pid, card: p.card})),
    tens: [...state.tens],
    tricksWon: [...state.tricksWon],
    lastDeal: state.lastDeal ? {...state.lastDeal} : null,
    matchWinnerTeam: state.matchWinnerTeam ?? null,
    winnerId: state.winnerId,
    events: state.events.slice(-8),
  };
}

/** Private: only ever sent to that one player, never broadcast. */
export function handOf(state, playerId) {
  return state.hands[playerId] ?? [];
}