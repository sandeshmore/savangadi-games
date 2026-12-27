// Badam Saat (Satti / Sevens) — pure rules engine, same contract as gulamchor.js.
//
// House ruleset (the popular Indian-app set): all 52 cards dealt; whoever
// holds the 7 of hearts opens with it; each suit builds outward from its
// seven one rank at a time; play if you can (choice of which), pass only if
// you cannot; first to empty their hand wins the deal at zero, everyone else
// adds up the cards left in hand; lowest total after the chosen deals wins.

import {RANKS, SUITS, createDeck, shuffle} from './cards.js';

export const GAME_ID = 'badam-saat';
export const GAME_NAME = 'Badam Saat';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const SCORE_BEST = 'low'; // penalty points: fewer is better

const HEARTS = '♥';
const SEVEN_RANK = '7';
const RANK_IDX = Object.fromEntries(RANKS.map((r, i) => [r, i]));
const MAX_EVENTS = 16;

export const OPTIONS_SCHEMA = [
  {key: 'rounds', label: 'Deals', default: '3', choices: [
    {value: '1', label: 'Single deal'},
    {value: '3', label: 'Best of 3'},
    {value: '5', label: 'Best of 5'},
  ]},
  {key: 'court', label: 'Picture cards', default: 'ten', choices: [
    {value: 'ten', label: '10 points each'},
    {value: 'rank', label: '11 / 12 / 13 each'},
  ]},
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

/** Penalty of one card left in hand. Ace 1 … ten 10; picture cards 10 each,
 *  or 11/12/13 when the table chose strict ranks. */
export function cardPoints(card, court) {
  const i = RANK_IDX[card.rank];
  if (i <= 9) return i + 1;
  return court === 'rank' ? i + 1 : 10;
}

export function handPoints(hand, court) {
  return hand.reduce((s, c) => s + cardPoints(c, court), 0);
}

/** The deterministic deal: shuffled deck handed out seat by seat from the
 *  dealer's left, hands sorted. Exported for commit-reveal verification. */
export function planDeal(players, dealerIdx, options, rng) {
  const n = players.length;
  const deck = shuffle(createDeck(), rng);
  // Uneven deals: the seats nearest the dealer's left take the extra cards.
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  deck.forEach((card, i) => {
    hands[players[(dealerIdx + 1 + i) % n]].push(card);
  });
  for (const pid of players) hands[pid].sort(cmpCard);
  return { hands };
}

/** Cards from `hand` that may go down now. Pure — the engine builds legal
 *  actions from it, the UI lights up playable cards with it. */
export function legalCards(hand, layout, firstPlay) {
  if (firstPlay) {
    // The opening move: the 7 of hearts, nothing else.
    return hand.filter((c) => c.rank === SEVEN_RANK && c.suit === HEARTS);
  }
  return hand.filter((c) => {
    if (c.rank === SEVEN_RANK) return !layout[c.suit]; // only a fresh suit
    const row = layout[c.suit];
    if (!row) return false; // suit not opened yet
    const i = RANK_IDX[c.rank];
    return i === row[0] - 1 || i === row[1] + 1; // next rank at either end
  });
}

export function setup(players, options = {}) {
  const pids = [...players];
  return {
    activeGameId: GAME_ID,
    phase: 'lobby',
    players: pids,
    options: {...defaultOptions(), ...options},
    round: 0,
    dealerIdx: 0,
    scores: Object.fromEntries(pids.map((p) => [p, 0])),
    hands: Object.fromEntries(pids.map((p) => [p, []])),
    // Per suit: null while locked, else [lowRankIdx, highRankIdx] on the table.
    layout: Object.fromEntries(SUITS.map((s) => [s, null])),
    turnPlayerId: null,
    firstPlay: false,
    passes: 0, // consecutive passes since the last card went down
    roundWinnerId: null,
    roundPoints: {},
    voided: false,
    winnerIds: [],
    events: [],
  };
}

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

function cmpCard(a, b) {
  return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || RANK_IDX[a.rank] - RANK_IDX[b.rank];
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  if (n < MIN_PLAYERS) throw new Error(`need at least ${MIN_PLAYERS} players`);
  state.round += 1;
  // The deal moves one seat along each round.
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;
  state.phase = 'playing';
  state.layout = Object.fromEntries(SUITS.map((s) => [s, null]));
  state.roundWinnerId = null;
  state.roundPoints = {};
  state.voided = false;
  state.winnerIds = [];
  state.reconstructedPublic = null;
  state.passes = 0;

  state.hands = planDeal(state.players, state.dealerIdx, state.options, rng).hands;

  pushEvent(state, {t: 'deal', round: state.round});

  // Whoever holds the 7 of hearts opens the deal, and must open with it.
  state.firstPlay = true;
  state.turnPlayerId =
    state.players.find((p) => state.hands[p].some((c) => c.rank === SEVEN_RANK && c.suit === HEARTS)) ??
    state.players[(state.dealerIdx + 1) % n];
  return state;
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const legal = legalCards(state.hands[playerId], state.layout, state.firstPlay);
  if (legal.length) return legal.map((card) => ({type: 'PLAY', playerId, card}));
  return [{type: 'PASS', playerId}];
}

function nextTurn(state) {
  const i = state.players.indexOf(state.turnPlayerId);
  state.turnPlayerId = state.players[(i + 1) % state.players.length];
}

function endRound(state, winnerPid, voided) {
  state.phase = 'roundOver';
  state.voided = voided;
  state.roundWinnerId = voided ? null : winnerPid;
  state.roundPoints = {};
  state.turnPlayerId = null;
  if (!voided) {
    for (const p of state.players) {
      if (p === winnerPid) {
        state.roundPoints[p] = 0;
      } else {
        state.roundPoints[p] = handPoints(state.hands[p], state.options.court);
        state.scores[p] += state.roundPoints[p];
      }
    }
    pushEvent(state, {t: 'out', pid: winnerPid});
    if (state.round >= Number(state.options.rounds)) {
      state.phase = 'matchOver';
      const best = Math.min(...state.players.map((p) => state.scores[p]));
      state.winnerIds = state.players.filter((p) => state.scores[p] === best);
      pushEvent(state, {t: 'end'});
    }
  } else {
    pushEvent(state, {t: 'void'});
  }
  return {ok: true};
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  const pid = action.playerId;
  const hand = state.hands[pid];

  if (action.type === 'PASS') {
    if (legalCards(hand, state.layout, state.firstPlay).length) return {ok: false, reason: 'must-play'};
    state.passes += 1;
    pushEvent(state, {t: 'pass', pid});
    // Deadlock — nobody left to move and nobody out: void the deal, redealt.
    if (state.passes >= state.players.length) return endRound(state, null, true);
    nextTurn(state);
    return {ok: true};
  }

  if (action.type !== 'PLAY') return {ok: false, reason: 'unknown-action'};
  const card = action.card;
  const at = card ? hand.findIndex((c) => c.rank === card.rank && c.suit === card.suit) : -1;
  if (at < 0) return {ok: false, reason: 'bad-card'};
  if (!legalCards(hand, state.layout, state.firstPlay).some((c) => c.rank === card.rank && c.suit === card.suit)) {
    return {ok: false, reason: 'bad-card'};
  }

  hand.splice(at, 1);
  state.passes = 0;
  state.firstPlay = false;
  if (card.rank === SEVEN_RANK) {
    const i = RANK_IDX[card.rank];
    state.layout[card.suit] = [i, i];
  } else {
    const row = state.layout[card.suit];
    const i = RANK_IDX[card.rank];
    state.layout[card.suit] = i === row[0] - 1 ? [i, row[1]] : [row[0], i];
  }
  pushEvent(state, {t: 'play', pid, card});
  if (!hand.length) return endRound(state, pid, false);
  nextTurn(state);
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
    dealerIdx: state.dealerIdx,
    totalRounds: Number(state.options.rounds),
    options: {...state.options},
    scores: {...state.scores},
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    layout: Object.fromEntries(SUITS.map((s) => [s, state.layout[s]])),
    turnPlayerId: state.turnPlayerId,
    firstPlay: state.firstPlay,
    roundWinnerId: state.roundWinnerId,
    roundPoints: {...state.roundPoints},
    voided: state.voided,
    winnerIds: [...state.winnerIds],
    events: state.events.slice(-8),
  };
}

/** Private: only ever sent to that one player, never broadcast. */
export function handOf(state, playerId) {
  return state.hands[playerId] ?? [];
}