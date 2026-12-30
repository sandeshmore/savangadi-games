// Indian 13-card Rummy — pure rules engine, same contract as badamsaat.js.
//
// House ruleset: two decks (106 cards); thirteen each; the dealer flips one
// open card — the 2 of spades is the printed joker and the opening card's rank
// is the wild joker for the whole deal. Each turn: draw from the stock or the open pile, lay
// any complete melds, then discard one card (never the last card) or declare instead. Melds are
// sequences of 2+ in suit (Ace low or high, never wrapping) or sets of 2–4
// of a rank; jokers fill gaps. A declare still needs a pure, joker-free
// sequence of at least 3 cards. Melds are laid complete — no extensions, a
// house simplification. Scoring: Ace, faces and jokers are 10, numbers face
// value; the declarer takes a −52 bonus and everyone else pays the points
// left in hand; lowest total after the chosen deals wins.

import {RANKS, SUITS, createDeck, shuffle} from './cards.js';
import * as PAGAT from './rummy-pagat.js';

export const GAME_ID = 'rummy';
export const GAME_NAME = 'Rummy';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SCORE_BEST = 'low'; // penalty points: fewer is better

const isPagatOptions = (options) => options?.ruleset === 'pagat';
const isPagatState = (state) => isPagatOptions(state?.options);

const RANK_IDX = Object.fromEntries(RANKS.map((r, i) => [r, i]));
const MAX_EVENTS = 16;
const CARDS_EACH = 13;
const DECLARE_BONUS = 52;

const HOUSE_OPTIONS_SCHEMA = [
  {key: 'rounds', label: 'Deals', default: '3', choices: [
    {value: '1', label: 'Single deal'},
    {value: '3', label: 'Best of 3'},
    {value: '5', label: 'Best of 5'},
  ]},
];

export const OPTIONS_SCHEMA = [
  {key: 'ruleset', label: 'Rules', default: 'house', choices: [
    {value: 'house', label: 'House: laid melds and −52 bonus'},
    {value: 'pagat', label: 'Pagat Indian Rummy'},
  ]},
  ...HOUSE_OPTIONS_SCHEMA,
  ...PAGAT.OPTIONS_SCHEMA.filter((o) => o.key !== 'rounds'),
];

export function defaultOptions() {
  return {ruleset: 'house', rounds: '3'};
}

export function pagatOptions() {
  return PAGAT.pagatOptions();
}

export function minPlayers(options = {}) {
  return isPagatOptions(options) ? PAGAT.MIN_PLAYERS : MIN_PLAYERS;
}

export function maxPlayers(options = {}) {
  return isPagatOptions(options) ? PAGAT.MAX_PLAYERS : MAX_PLAYERS;
}

export function scoreBest(options = {}) {
  return 'low';
}

export function validateDeal(players, options = {}) {
  return isPagatOptions(options) ? PAGAT.validateDeal(players, options) : null;
}

/** The two extra joker cards added to the two decks (106 cards total). */
export const JOKER_CARD = Object.freeze({ rank: 'JOKER', suit: '★' });
const isPrintedJoker = (card) => card.rank === '2' && card.suit === '♠';

/** A card is a joker when it is an extra joker, the printed 2♠, or matches
 *  the open card's rank (wild joker). */
export function isJoker(card, openCard) {
  return card.rank === 'JOKER' || isPrintedJoker(card) || (openCard != null && card.rank === openCard.rank);
}

export function cardPoints(card, openCard) {
  if (isJoker(card, openCard)) return 10;
  const i = RANK_IDX[card.rank];
  return i >= 10 || card.rank === 'A' ? 10 : i + 1;
}

export function handPoints(hand, openCard) {
  return hand.reduce((s, c) => s + cardPoints(c, openCard), 0);
}

const rankOrder = (c) => (c.rank === 'JOKER' ? 13 : RANK_IDX[c.rank]);
function cmpCard(a, b) {
  return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || rankOrder(a) - rankOrder(b);
}

/** The deterministic deal: two decks shuffled, thirteen each from the
 *  dealer's left, then open card(s) flipped (jokers flipped through). */
export function planDeal(players, dealerIdx, options, rng) {
  if (isPagatOptions(options)) return PAGAT.planDeal(players, dealerIdx, options, rng);
  const n = players.length;
  const deck = shuffle(
    [...createDeck(), ...createDeck(), {...JOKER_CARD}, {...JOKER_CARD}],
    rng
  );
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  let ptr = 0;
  for (let i = 0; i < CARDS_EACH * n; i++) {
    hands[players[(dealerIdx + 1 + i) % n]].push(deck[ptr++]);
  }
  // Flip through printed jokers — they go back on the bottom of the stock,
  // so the stock always holds 106 − 13n − 1 cards.
  const flippedJokers = [];
  let openCard = deck[ptr++];
  while (isJoker(openCard, null)) {
    flippedJokers.push(openCard);
    openCard = deck[ptr++];
  }
  for (const pid of players) hands[pid].sort(cmpCard);
  return {hands, openCard, stock: [...deck.slice(ptr), ...flippedJokers]};
}

export function setup(players, options = {}) {
  if (isPagatOptions(options)) return PAGAT.setup(players, options);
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
    stock: [],
    openCard: null, // fixed opening card; openPile is the discard pile
    openPile: [],
    // Private object reference: distinguishes identical cards from two decks.
    lastOpenDraw: null,
    melds: Object.fromEntries(pids.map((p) => [p, []])),
    turnPlayerId: null,
    turnPhase: 'draw',
    roundWinnerId: null,
    roundPoints: {},
    winnerIds: [],
    events: [],
  };
}

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

export function startRound(state, {rng = Math.random} = {}) {
  if (isPagatState(state)) return PAGAT.startRound(state, {rng});
  const n = state.players.length;
  if (n < MIN_PLAYERS) throw new Error(`need at least ${MIN_PLAYERS} players`);
  state.round += 1;
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;
  const plan = planDeal(state.players, state.dealerIdx, state.options, rng);
  state.hands = plan.hands;
  state.stock = plan.stock;
  state.openCard = plan.openCard;
  state.openPile = [plan.openCard];
  state.lastOpenDraw = null;
  state.melds = Object.fromEntries(state.players.map((p) => [p, []]));
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  state.turnPhase = 'draw';
  state.roundWinnerId = null;
  state.roundPoints = {};
  state.winnerIds = [];
  state.reconstructedPublic = null;
  state.phase = 'playing';
  pushEvent(state, {t: 'deal', round: state.round});
  return state;
}

// ---------- melds ----------

/** Classify a candidate meld: {kind: 'sequence' | 'set', pure} or null.
 *  `pure` means joker-free; declare eligibility is checked separately by
 *  isPureSequence, which requires a sequence of at least three cards.
 *  Sequences may contain 2–13 cards; sets are capped at four. */
export function classifyMeld(cards, openCard) {
  if (!Array.isArray(cards) || cards.length < 2 || cards.length > RANKS.length) return null;
  const natural = cards.filter((c) => !isJoker(c, openCard));
  const jokers = cards.length - natural.length;
  if (!natural.length || jokers >= cards.length) return null;

  // Set: same rank, distinct suits, with at most four cards.
  const sameRank = natural.every((c) => c.rank === natural[0].rank);
  const distinctSuits = new Set(natural.map((c) => c.suit)).size === natural.length;
  if (sameRank && distinctSuits) {
    if (cards.length > 4) return null;
    return {kind: 'set', pure: jokers === 0};
  }

  // Sequence: same suit, placeable into a consecutive window of length
  // cards.length on the extended rank line (Ace at both 0 and 13).
  if (!natural.every((c) => c.suit === natural[0].suit)) return null;
  const optionsFor = (c) => (c.rank === 'A' ? [0, RANKS.length] : [RANK_IDX[c.rank]]);
  for (let start = 0; start + cards.length - 1 <= RANKS.length; start++) {
    const used = new Set();
    const fits = natural.every((c) => {
      const v = optionsFor(c).find((x) => x >= start && x < start + cards.length && !used.has(x));
      if (v === undefined) return false;
      used.add(v);
      return true;
    });
    if (fits) return {kind: 'sequence', pure: jokers === 0};
  }
  return null;
}

export function isValidMeld(cards, openCard) {
  return classifyMeld(cards, openCard) !== null;
}

/** Every valid meld contained in `hand` (by index, duplicates kept). */
export function allMelds(hand, openCard) {
  const out = [];
  const maxSize = Math.min(hand.length, RANKS.length);
  for (let size = 2; size <= maxSize; size++) {
    const pick = (from, chosen) => {
      if (chosen.length === size) {
        const cards = chosen.map((i) => hand[i]);
        if (classifyMeld(cards, openCard)) out.push(chosen.slice());
        return;
      }
      for (let i = from; i <= hand.length - (size - chosen.length); i++) {
        chosen.push(i);
        pick(i + 1, chosen);
        chosen.pop();
      }
    };
    pick(0, []);
  }
  return out;
}

/** Backtracking partition of the whole hand into melds, with a pure sequence
 *  either in the remaining hand or already laid on any earlier turn. Returns
 *  index lists or null. */
function partitionDeclare(hand, openCard, pureSequenceDown = false) {
  const melds = allMelds(hand, openCard).map((idxs) => ({
    idxs,
    mask: idxs.reduce((mask, i) => mask | (1 << i), 0),
    pure: isPureSequence(idxs.map((i) => hand[i]), openCard),
  }));
  const byCard = Array.from({length: hand.length}, () => []);
  for (const m of melds) for (const i of m.idxs) byCard[i].push(m);
  const cache = new Map();
  const search = (mask, seqSeen) => {
    const key = `${mask}|${seqSeen ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    if (!mask) {
      const result = seqSeen ? [] : null;
      cache.set(key, result);
      return result;
    }
    const first = Math.log2(mask & -mask);
    for (const m of byCard[first]) {
      if ((m.mask & mask) !== m.mask) continue;
      const suffix = search(mask ^ m.mask, seqSeen || m.pure);
      if (suffix) {
        const result = [m.idxs, ...suffix];
        cache.set(key, result);
        return result;
      }
    }
    cache.set(key, null);
    return null;
  };
  return search((1 << hand.length) - 1, pureSequenceDown);
}

/** Pure sequence for a declare = a joker-free sequence of at least 3 cards.
 *  Two-card melds are legal, but cannot satisfy the declare requirement. */
export function isPureSequence(cards, openCard) {
  if (!Array.isArray(cards) || cards.length < 3) return false;
  const cls = classifyMeld(cards, openCard);
  return cls !== null && cls.kind === 'sequence' && cls.pure;
}

/** True when the remaining hand partitions into melds with a pure sequence,
 *  optionally counting any pure sequence already laid by this player. */
export function canDeclare(hand, openCard, pureSequenceDown = false) {
  return partitionDeclare(hand, openCard, pureSequenceDown) !== null;
}

function hasPureSequenceDown(state, playerId, openCard) {
  return (state.melds[playerId] ?? []).some((m) => isPureSequence(m.cards, openCard));
}

function sameCard(a, b) {
  return a && b && a.rank === b.rank && a.suit === b.suit;
}

function removeCards(hand, cards) {
  for (const want of cards) {
    const at = hand.findIndex((c) => c.rank === want.rank && c.suit === want.suit);
    if (at < 0) return false;
    hand.splice(at, 1);
  }
  return true;
}

function nextTurn(state) {
  // Stock exhausted: the deal ends before the next draw (no bonus).
  if (!state.stock.length) return endRound(state, null);
  const i = state.players.indexOf(state.turnPlayerId);
  state.turnPlayerId = state.players[(i + 1) % state.players.length];
  state.turnPhase = 'draw';
}

function endRound(state, winnerPid) {
  state.lastOpenDraw = null;
  state.phase = 'roundOver';
  state.roundWinnerId = winnerPid;
  state.turnPlayerId = null;
  state.turnPhase = 'draw';
  const openCard = state.openCard;
  state.roundPoints = {};
  for (const p of state.players) {
    if (p === winnerPid) {
      state.roundPoints[p] = -DECLARE_BONUS;
      state.scores[p] -= DECLARE_BONUS;
    } else {
      state.roundPoints[p] = handPoints(state.hands[p], openCard);
      state.scores[p] += state.roundPoints[p];
    }
  }
  if (winnerPid) pushEvent(state, {t: 'declare', pid: winnerPid});
  if (state.round >= Number(state.options.rounds)) {
    state.phase = 'matchOver';
    const best = Math.min(...state.players.map((p) => state.scores[p]));
    state.winnerIds = state.players.filter((p) => state.scores[p] === best);
    pushEvent(state, {t: 'end'});
  }
  return {ok: true};
}

export function getValidActions(state, playerId) {
  if (isPagatState(state)) return PAGAT.getValidActions(state, playerId);
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const hand = state.hands[playerId];
  const openCard = state.openCard;
  if (state.turnPhase === 'draw') {
    const acts = [];
    if (state.stock.length) acts.push({type: 'DRAW', playerId, from: 'stock'});
    if (state.openPile.length) acts.push({type: 'DRAW', playerId, from: 'open'});
    return acts;
  }
  const acts = allMelds(hand, openCard)
    .filter((idxs) => {
      const remaining = hand.length - idxs.length;
      // Leaving one card strands the turn: the last card cannot be discarded.
      if (remaining === 1) return false;
      // A meld that empties the hand needs a pure sequence down (it is a
      // declare); applyAction rejects the rest, so never offer it.
      if (remaining !== 0) return true;
      return isPureSequence(idxs.map((i) => hand[i]), openCard) ||
        hasPureSequenceDown(state, playerId, openCard);
    })
    .map((idxs) => ({
      type: 'MELD',
      playerId,
      cards: idxs.map((i) => hand[i]),
    }));
  if (hand.length > 1) {
    for (let index = 0; index < hand.length; index++) {
      const card = hand[index];
      // Keep identical copies distinguishable in autopilot actions too.
      if (state.lastOpenDraw?.card === card) continue;
      acts.push({type: 'DISCARD', playerId, card, index});
    }
  }
  const pureDown = hasPureSequenceDown(state, playerId, openCard);
  if (canDeclare(hand, openCard, pureDown)) acts.push({type: 'DECLARE', playerId});
  // The ordinary finish: the fourteenth card goes to the discard pile and what
  // is left lies entirely in melds.
  for (let index = 0; index < hand.length; index++) {
    const card = hand[index];
    if (state.lastOpenDraw?.card === card) continue;
    const rest = hand.filter((_, i) => i !== index);
    if (canDeclare(rest, openCard, pureDown)) {
      acts.push({type: 'DECLARE', playerId, card, index, discard: card});
    }
  }
  return acts;
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (isPagatState(state)) return PAGAT.applyAction(state, action, {rng});
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  const pid = action.playerId;
  const hand = state.hands[pid];
  const openCard = state.openCard;

  if (action.type === 'DRAW') {
    if (state.turnPhase !== 'draw') return {ok: false, reason: 'not-draw-phase'};
    let drawn;
    if (action.from === 'stock') {
      if (!state.stock.length) return endRound(state, null);
      drawn = state.stock.shift();
    } else if (action.from === 'open') {
      if (!state.openPile.length) return {ok: false, reason: 'empty-open'};
      drawn = state.openPile.pop();
    } else {
      return {ok: false, reason: 'bad-source'};
    }
    hand.push(drawn);
    state.lastOpenDraw = action.from === 'open' ? {card: drawn} : null;
    hand.sort(cmpCard);
    state.turnPhase = 'play';
    pushEvent(state, {t: 'draw', pid, from: action.from});
    return {ok: true};
  }

  if (state.turnPhase !== 'play') return {ok: false, reason: 'not-play-phase'};

  if (action.type === 'MELD') {
    const cards = Array.isArray(action.cards) ? [...action.cards] : action.cards;
    if (!Array.isArray(cards) || !classifyMeld(cards, openCard)) {
      return {ok: false, reason: 'bad-meld'};
    }
    const probe = [...hand];
    if (!removeCards(probe, cards)) return {ok: false, reason: 'bad-card'};
    const pure = classifyMeld(cards, openCard).pure;
    const remaining = hand.length - cards.length;
    // A one-card remainder has no legal discard. Emptying the hand is only
    // legal as a declare with a pure sequence already down.
    if (remaining === 1) return {ok: false, reason: 'last-card'};
    if (
      remaining === 0 &&
      !isPureSequence(cards, openCard) &&
      !hasPureSequenceDown(state, pid, openCard)
    ) {
      return {ok: false, reason: 'no-pure'};
    }
    removeCards(hand, cards);
    state.melds[pid].push({cards: [...cards], pure});
    // Public meld.pure stays joker-free; event pure labels only a pure sequence.
    pushEvent(state, {t: 'meld', pid, cards: [...cards], pure: isPureSequence(cards, openCard)});
    // Melded to zero with a pure sequence down: a declare in all but name.
    if (!hand.length) return endRound(state, pid);
    return {ok: true};
  }

  if (action.type === 'DISCARD') {
    let at;
    if (action.index !== undefined) {
      if (!Number.isInteger(action.index)) return {ok: false, reason: 'bad-card'};
      at = action.index;
      if (!hand[at] || !sameCard(hand[at], action.card)) return {ok: false, reason: 'bad-card'};
    } else {
      // Compatibility for older callers: without an index, conservatively
      // reject a matching open-draw value rather than risking that card.
      at = hand.findIndex((c) => sameCard(c, action.card));
    }
    if (at < 0) return {ok: false, reason: 'bad-card'};
    if (hand.length <= 1) return {ok: false, reason: 'last-card'};
    const drawn = state.lastOpenDraw?.card;
    if (
      drawn &&
      (hand[at] === drawn || (action.index === undefined && sameCard(hand[at], drawn)))
    ) {
      return {ok: false, reason: 'same-card'};
    }
    const [card] = hand.splice(at, 1);
    state.openPile.push(card);
    pushEvent(state, {t: 'discard', pid, card});
    state.lastOpenDraw = null;
    nextTurn(state);
    return {ok: true};
  }

  if (action.type === 'DECLARE') {
    // A declare may carry its finish discard (the standard Indian Rummy end:
    // fourteen cards in hand, one to the pile, thirteen lying in melds) or,
    // as the house variant always did, meld the whole hand at once.
    const named = action.discard ?? action.card;
    let at = -1;
    if (action.index !== undefined || named !== undefined) {
      if (action.index !== undefined) {
        if (!Number.isInteger(action.index)) return {ok: false, reason: 'bad-card'};
        at = action.index;
        if (!hand[at] || (named !== undefined && !sameCard(hand[at], named))) {
          return {ok: false, reason: 'bad-card'};
        }
      } else {
        at = hand.findIndex((c) => sameCard(c, named));
      }
      if (at < 0 || at >= hand.length) return {ok: false, reason: 'bad-card'};
      if (hand.length <= 1) return {ok: false, reason: 'last-card'};
      const drawn = state.lastOpenDraw?.card;
      if (drawn && (hand[at] === drawn || (action.index === undefined && sameCard(hand[at], drawn)))) {
        return {ok: false, reason: 'same-card'};
      }
    }
    const rest = at < 0 ? hand : hand.filter((_, i) => i !== at);
    const partition = partitionDeclare(rest, openCard, hasPureSequenceDown(state, pid, openCard));
    if (!partition) return {ok: false, reason: 'no-declare'};
    // Melds are read out of `rest` before the discard leaves the real hand.
    state.melds[pid].push(
      ...partition.map((idxs) => {
        const cards = idxs.map((i) => rest[i]);
        return {cards, pure: classifyMeld(cards, openCard).pure};
      })
    );
    if (at >= 0) {
      const [card] = hand.splice(at, 1);
      state.openPile.push(card);
      pushEvent(state, {t: 'discard', pid, card});
    }
    state.hands[pid] = [];
    return endRound(state, pid);
  }

  return {ok: false, reason: 'unknown-action'};
}

/** What everyone sees. Hands and stock order never leave a device. */
export function publicView(state) {
  if (isPagatState(state)) return PAGAT.publicView(state);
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
    stockCount: state.stock.length,
    // The opening card was public at the deal and fixes the wild rank.
    openCard: state.openCard ? {...state.openCard} : null,
    openTop: state.openPile.length ? {...state.openPile[state.openPile.length - 1]} : null,
    melds: Object.fromEntries(
      state.players.map((p) => [p, state.melds[p].map((m) => ({cards: m.cards.map((c) => ({...c})), pure: m.pure}))])
    ),
    turnPlayerId: state.turnPlayerId,
    turnPhase: state.turnPhase,
    roundWinnerId: state.roundWinnerId,
    roundPoints: {...state.roundPoints},
    winnerIds: [...state.winnerIds],
    events: state.events.slice(-8),
  };
}

/** Private: only ever sent to that one player, never broadcast. */
export function handOf(state, playerId) {
  if (isPagatState(state)) return PAGAT.handOf(state, playerId);
  return [...(state.hands[playerId] ?? [])];
}

export function participants(state, seats) {
  return isPagatState(state) ? PAGAT.participants(state, seats) : seats;
}
