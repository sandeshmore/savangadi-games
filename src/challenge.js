// Challenge — the two-to-six-player, two-deck bluffing shedding game (a Cheat
// variant): lay cards face down claiming the current rank, truthful or not;
// the next player may add, pass or call the bluff, and the loser of a call
// picks up the whole pile. Rules after GameYantra's Challenge page.
//
// Pure rules module: no DOM, no network.

import {createDeck, shuffle} from './cards.js';

export const GAME_ID = 'challenge';
export const GAME_NAME = 'Challenge';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SCORE_BEST = 'high'; // deals won: more is better

export const OPTIONS_SCHEMA = [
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

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const MAX_EVENTS = 16;

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

/** Two standard decks; deck 2 carries a marker so cards stay distinguishable. */
function twoDecks() {
  const a = createDeck();
  const b = createDeck().map((c) => ({...c, deck: 2}));
  return [...a.map((c) => ({...c, deck: 1})), ...b];
}

function nextRank(rank) {
  return RANKS[(RANKS.indexOf(rank) + 1) % RANKS.length];
}

function sameCard(a, b) {
  return a && b && a.rank === b.rank && a.suit === b.suit && (a.deck ?? 1) === (b.deck ?? 1);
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
    hands: {},
    turnPlayerId: null,
    currentRank: RANKS[0],
    pile: [], // face-down cards in the middle: {pid, card}
    lastPlay: null, // {pid, count, rank} — the claim on the table
    lastChallenge: null, // public outcome of the previous call
    scores: Object.fromEntries(pids.map((p) => [p, 0])),
    lastDeal: null,
    winnerId: null,
    events: [],
  };
}

/** The deterministic part of a deal: hands from the two-deck pack, drawn from
 *  the rng stream in a fixed order. Exported so clients can re-verify their
 *  hand against a revealed commit-reveal seed (verify.js). */
export function planDeal(players, dealerIdx, options, rng) {
  const n = players.length;
  const deck = shuffle(twoDecks(), rng);
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  for (let i = 0; i < deck.length; i++) hands[players[(dealerIdx + 1 + i) % n]].push(deck[i]);
  return {hands};
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  if (n < MIN_PLAYERS) throw new Error(`need at least ${MIN_PLAYERS} players`);
  state.round += 1;
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;
  state.hands = planDeal(state.players, state.dealerIdx, state.options, rng).hands;
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  state.currentRank = RANKS[0];
  state.pile = [];
  state.lastPlay = null;
  state.lastChallenge = null;
  state.lastDeal = null;
  state.winnerId = null;
  state.reconstructedPublic = null;
  state.phase = 'playing';
  pushEvent(state, {t: 'deal', round: state.round});
  return state;
}

/** Legal actions for a seat: a concrete lay (truthful when possible, else a
 *  bluff), a pass, and a challenge when the claim before them is not theirs.
 *  The host's autopilot picks from exactly this list. */
export function getValidActions(state, playerId, {rng = Math.random} = {}) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const hand = state.hands[playerId] ?? [];
  const truthful = hand.filter((c) => c.rank === state.currentRank);
  const lay = truthful.length
    ? [truthful[0]]
    : hand.length
      ? [hand[Math.floor(rng() * hand.length)]]
      : [];
  const acts = lay.length ? [{type: 'PLAY', cards: lay}] : [];
  acts.push({type: 'PASS'});
  // Only the player after a claim may call it — the claimant is off the hook.
  if (state.lastPlay && state.lastPlay.pid !== playerId) acts.push({type: 'CHALLENGE'});
  return acts;
}

/** Cards the player may lay now: any of theirs — the claim may be a bluff. */
export function legalCards(hand) {
  return [...hand];
}

function endDeal(state, winnerPid) {
  state.scores[winnerPid] += 1;
  state.lastDeal = {winnerPid};
  pushEvent(state, {t: 'out', pid: winnerPid});
  const total = Number(state.options.deals);
  if (state.round >= total) {
    let best = state.players[0];
    for (const p of state.players) if (state.scores[p] > state.scores[best]) best = p;
    const top = state.scores[best];
    const tied = state.players.filter((p) => state.scores[p] === top);
    state.phase = 'matchOver';
    state.winnerId = tied.length === 1 ? best : null;
    pushEvent(state, {t: 'end'});
  } else {
    state.phase = 'roundOver';
    state.winnerId = winnerPid;
  }
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  const pid = action.playerId;
  const hand = state.hands[pid];

  if (action.type === 'CHALLENGE') {
    if (!state.lastPlay) return {ok: false, reason: 'no-claim'};
    if (state.lastPlay.pid === pid) return {ok: false, reason: 'no-claim'};
    const play = state.lastPlay;
    const honest = play.cards.every((c) => c.rank === play.rank);
    const taker = honest ? pid : play.pid;
    // The claim's cards already sit in the pile; it all travels together.
    const take = [...state.pile];
    const count = take.length;
    state.pile = [];
    // pile entries are {pid, card} wrappers; hands hold bare cards
    state.hands[taker].push(...take.map((e) => e.card));
    state.lastChallenge = {honest, taker, pid: play.pid, count};
    pushEvent(state, {t: 'challenge', honest, taker, pid: play.pid, count});
    state.lastPlay = null;
    // The winner of the call leads the fresh pile.
    state.turnPlayerId = honest ? pid : play.pid;
    return {ok: true};
  }

  if (action.type === 'PASS') {
    state.currentRank = nextRank(state.currentRank);
    // A pass closes the previous claim; only the immediate next player may
    // challenge the claim before choosing to pass.
    state.lastPlay = null;
    pushEvent(state, {t: 'pass', pid});
    state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
    return {ok: true};
  }

  if (action.type !== 'PLAY') return {ok: false, reason: 'unknown-action'};
  const wanted = Array.isArray(action.cards) ? action.cards : [];
  if (!wanted.length) return {ok: false, reason: 'bad-cards'};
  // Validate every wanted card before touching the hand: a rejected PLAY
  // must leave state untouched, not drop a card from play.
  const idxs = [];
  for (const want of wanted) {
    const at = hand.findIndex((c, i) => !idxs.includes(i) && sameCard(c, want));
    if (at < 0) return {ok: false, reason: 'bad-cards'};
    idxs.push(at);
  }
  const claimed = action.rank ?? state.currentRank;
  if (!RANKS.includes(claimed)) return {ok: false, reason: 'bad-rank'};
  const laid = idxs.map((i) => hand[i]);
  for (const i of [...idxs].sort((a, b) => b - a)) hand.splice(i, 1);
  // The claim is the player's choice; the current rank is only the default.
  state.pile.push(...laid.map((card) => ({pid, card})));
  state.lastPlay = {pid, count: laid.length, rank: claimed, cards: laid};
  pushEvent(state, {t: 'play', pid, count: laid.length, rank: claimed});
  state.currentRank = nextRank(claimed);

  if (hand.length === 0) {
    endDeal(state, pid);
    return {ok: true};
  }
  state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
  return {ok: true};
}

/** What everyone sees: claims are counts and ranks; the cards stay face down. */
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
    currentRank: state.currentRank,
    // The pile already contains the open claim's cards.
    pileCount: state.pile.length,
    lastPlay: state.lastPlay
      ? {pid: state.lastPlay.pid, count: state.lastPlay.count, rank: state.lastPlay.rank}
      : null,
    lastChallenge: state.lastChallenge ? {...state.lastChallenge} : null,
    turnPlayerId: state.turnPlayerId,
    lastDeal: state.lastDeal ? {...state.lastDeal} : null,
    winnerId: state.winnerId,
    events: state.events.slice(-8),
  };
}

/** Private: only ever sent to that one player, never broadcast. */
export function handOf(state, playerId) {
  return state.hands[playerId] ?? [];
}