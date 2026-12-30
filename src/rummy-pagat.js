// Pagat Indian Rummy (Paplu): concealed hands, two-run declarations,
// packing/dropping, Hand-Rummy, and Pagat's unmatched-card payoffs.
// Pure rules only: no DOM, network, timers, or unseeded rule-path randomness.

import {RANKS, SUITS, createDeck, shuffle} from './cards.js';

export const GAME_ID = 'rummy';
export const GAME_NAME = 'Rummy';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const SCORE_BEST = 'low';

const EXTENDED_RANKS = [...RANKS, 'A']; // A-2-...-K-A; no K-A-2 wrap
const JOKER = Object.freeze({rank: 'JOKER', suit: '★'});
const MAX_EVENTS = 16;

export const OPTIONS_SCHEMA = [
  {key: 'rounds', label: 'Deals', default: '1', choices: [
    {value: '1', label: 'Single deal'},
    {value: '3', label: 'Best of 3'},
    {value: '5', label: 'Best of 5'},
  ]},
  {key: 'handSize', label: 'Hand size', default: '13', choices: [
    {value: '13', label: '13 cards (Pagat)'},
    {value: '21', label: '21 cards (variation)'},
  ]},
  {key: 'seating', label: 'First seating', default: 'cards', choices: [
    {value: 'cards', label: 'Draw cards — highest chooses, lowest deals'},
    {value: 'random', label: 'Draw lots for dealer'},
  ]},
  {key: 'reseat', label: 'Reseating', default: 'one-round', choices: [
    {value: 'one-round', label: 'After one complete dealing round (Pagat)'},
    {value: 'two-rounds', label: 'After two complete dealing rounds (Pagat variation)'},
    {value: 'never', label: 'Keep the initial seating (variation)'},
  ]},
  {key: 'handRummy', label: 'Hand-Rummy stakes', default: 'double', choices: [
    {value: 'double', label: 'Double for players already playing (Pagat)'},
    {value: 'single', label: 'No double score (variation)'},
  ]},
  {key: 'printedJoker', label: 'Turned-up printed joker', default: 'normal', choices: [
    {value: 'normal', label: 'Normal stakes'},
    {value: 'double', label: 'Double stakes (variation)'},
    {value: 'aces', label: 'Aces also wild; normal stakes (variation)'},
  ]},
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

export function pagatOptions() {
  return {...defaultOptions(), ruleset: 'pagat', seating: 'cards', reseat: 'one-round'};
}

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

function deckCount(players) {
  return players.length <= 6 ? 2 : 3;
}

function makeDeck(number) {
  return [
    ...createDeck().map((c) => ({...c, deck: number})),
    {...JOKER, deck: number},
  ];
}

function publicCard(card) {
  return card ? {rank: card.rank, suit: card.suit} : null;
}

function sameCard(a, b) {
  return a && b && a.rank === b.rank && a.suit === b.suit && (a.deck ?? 1) === (b.deck ?? 1);
}

function cmpCard(a, b) {
  const ar = a.rank === 'JOKER' ? 99 : RANKS.indexOf(a.rank);
  const br = b.rank === 'JOKER' ? 99 : RANKS.indexOf(b.rank);
  return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || ar - br;
}

export function validateDeal(players, options = {}) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) return `Pagat Indian Rummy needs 2–${MAX_PLAYERS} players`;
  const handSize = Number(options.handSize ?? 13);
  const cards = deckCount(players) * 53;
  if (n * handSize + 2 > cards) {
    return `${handSize}-card hands need more cards at ${n} players`;
  }
  return null;
}

function contextFor(jokerCard, options = {}, players = null) {
  const decks = options.decks ?? (players ? deckCount(players) : 2);
  return {
    jokerRank: jokerCard && jokerCard.rank !== 'JOKER' ? jokerCard.rank : null,
    acesAsJokers: options.printedJoker === 'aces' && jokerCard?.rank === 'JOKER',
    decks: Number(decks) || 2,
  };
}

function isWild(card, ctx) {
  if (!card) return false;
  if (card.rank === 'JOKER') return true;
  if (ctx.acesAsJokers && card.rank === 'A') return true;
  return ctx.jokerRank != null && card.rank === ctx.jokerRank;
}

export function isJoker(card, jokerCard, options = {}) {
  return isWild(card, contextFor(jokerCard, options));
}

export function cardPoints(card, jokerCard, options = {}) {
  const ctx = contextFor(jokerCard, options);
  if (isWild(card, ctx)) return 0;
  if (['A', 'K', 'Q', 'J', '10'].includes(card.rank)) return 10;
  return Number(card.rank) || 0;
}

function pointsOf(cards, ctx) {
  return cards.reduce((sum, card) => sum + (isWild(card, ctx) ? 0 : ['A', 'K', 'Q', 'J', '10'].includes(card.rank) ? 10 : Number(card.rank) || 0), 0);
}

export function planDeal(players, dealerIdx, options = {}, rng) {
  const n = players.length;
  const handSize = Number(options.handSize ?? 13);
  const decks = deckCount(players);
  const deck = shuffle(Array.from({length: decks}, (_, i) => makeDeck(i + 1)).flat(), rng);
  let ptr = 0;
  // The player to the dealer's left first turns up the wild-card reference.
  const jokerCard = deck[ptr++];
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  // Dealing starts at the dealer's right and continues anti-clockwise.
  for (let i = 0; i < handSize * n; i++) {
    hands[players[(dealerIdx + 1 + i) % n]].push(deck[ptr++]);
  }
  // A separate card starts the discard pile; it is not the wild reference.
  const discardCard = deck[ptr++];
  for (const pid of players) hands[pid].sort(cmpCard);
  return {hands, jokerCard, discardCard, stock: deck.slice(ptr), decks, handSize};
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
    seatingDraw: [],
    seatingContext: null,
    dealsSinceReseat: 0,
    scores: Object.fromEntries(pids.map((p) => [p, 0])),
    hands: Object.fromEntries(pids.map((p) => [p, []])),
    stock: [],
    jokerCard: null,
    openCard: null, // compatibility alias for the public wild reference
    openPile: [],
    lastOpenDraw: null,
    turnPlayerId: null,
    turnPhase: 'draw',
    hasDrawn: Object.fromEntries(pids.map((p) => [p, false])),
    currentFirstTurnDraw: false,
    packed: {},
    packedHands: {},
    packPayments: {},
    roundWinnerId: null,
    roundPoints: {},
    winnerIds: [],
    winnerId: null,
    lastDeal: null,
    declaration: null,
    handRummy: false,
    firstTurnDeclaration: false,
    stakeMultiplier: 1,
    voided: false,
    events: [],
  };
}

function chooseFirstDeal(state, rng) {
  const n = state.players.length;
  if (state.options.seating !== 'cards') {
    state.dealerIdx = Math.floor(rng() * n);
    return;
  }
  // This is public information and lets a client replay a later reseat from
  // the revealed seed without knowing any earlier private hand.
  state.seatingContext = {
    dealerIdx: state.dealerIdx,
    dealsSinceReseat: state.dealsSinceReseat ?? 0,
  };
  const seatValue = (rank) => rank === 'A' ? 14 : RANKS.indexOf(rank) + 1;
  const drawn = shuffle(createDeck(), rng).slice(0, n).map((card, i) => ({pid: state.players[i], card}));
  const sorted = [...drawn].sort((a, b) => seatValue(b.card.rank) - seatValue(a.card.rank));
  // Highest chooses the first seat; each next highest sits to its right.
  // The lowest therefore sits left of the highest and deals first.
  state.players = sorted.map((entry) => entry.pid);
  state.dealerIdx = n - 1;
  state.seatingDraw = drawn.map(({pid, card}) => ({pid, rank: card.rank, suit: card.suit}));
  pushEvent(state, {t: 'seating', dealer: state.players[state.dealerIdx], cards: state.seatingDraw});
}

function reseatAfter(state) {
  const completeRounds = state.options.reseat === 'two-rounds' ? 2 : 1;
  return state.players.length * completeRounds;
}

export function startRound(state, {rng = Math.random} = {}) {
  const error = validateDeal(state.players, state.options);
  if (error) throw new Error(error);
  const n = state.players.length;
  state.round += 1;
  state.seatingDraw = [];
  state.seatingContext = null;
  const dueForReseat = state.options.seating === 'cards' && state.options.reseat !== 'never' &&
    state.dealsSinceReseat >= reseatAfter(state);
  if (state.round === 1 || dueForReseat) {
    chooseFirstDeal(state, rng);
    state.dealsSinceReseat = 1;
  } else {
    state.dealerIdx = (state.dealerIdx + 1) % n;
    state.dealsSinceReseat += 1;
  }
  const plan = planDeal(state.players, state.dealerIdx, state.options, rng);
  state.hands = plan.hands;
  state.stock = plan.stock;
  state.jokerCard = plan.jokerCard;
  state.openCard = plan.jokerCard;
  state.openPile = [plan.discardCard];
  state.lastOpenDraw = null;
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  state.turnPhase = 'draw';
  state.hasDrawn = Object.fromEntries(state.players.map((p) => [p, false]));
  state.currentFirstTurnDraw = false;
  state.packed = {};
  state.packedHands = {};
  state.packPayments = {};
  state.roundWinnerId = null;
  state.roundPoints = {};
  state.winnerIds = [];
  state.winnerId = null;
  state.lastDeal = null;
  state.declaration = null;
  state.handRummy = false;
  state.firstTurnDeclaration = false;
  state.stakeMultiplier = state.options.printedJoker === 'double' && plan.jokerCard.rank === 'JOKER' ? 2 : 1;
  state.voided = false;
  state.reconstructedPublic = null;
  state.phase = 'playing';
  pushEvent(state, {t: 'deal', round: state.round, jokerCard: publicCard(plan.jokerCard)});
  return state;
}

// ---------- Pagat combinations ----------

function naturalRunPosition(card, suit, position) {
  if (!card || card.rank === 'JOKER' || card.suit !== suit) return false;
  if (card.rank === 'A') return position === 0 || position === EXTENDED_RANKS.length - 1;
  return RANKS.indexOf(card.rank) === position;
}

function classifyRun(cards, ctx) {
  if (cards.length < 3 || cards.length > 13) return null;
  for (const suit of SUITS) {
    for (let start = 0; start + cards.length <= EXTENDED_RANKS.length; start++) {
      const positions = Array.from({length: cards.length}, (_, i) => start + i);
      const find = (straightOnly) => {
        const used = new Set();
        const order = cards.map((card, index) => ({card, index})).sort((a, b) => {
          const options = (entry) => positions.filter((pos) => {
            if (used.has(pos)) return false;
            const natural = naturalRunPosition(entry.card, suit, pos);
            return natural || (!straightOnly && isWild(entry.card, ctx));
          }).length;
          return options(a) - options(b);
        });
        const visit = (at, naturalCount, wildCount) => {
          if (at === order.length) return naturalCount > 0 && (!straightOnly || wildCount === 0);
          const {card} = order[at];
          for (const pos of positions) {
            if (used.has(pos)) continue;
            const natural = naturalRunPosition(card, suit, pos);
            if (!natural && (straightOnly || !isWild(card, ctx))) continue;
            used.add(pos);
            if (visit(at + 1, naturalCount + (natural ? 1 : 0), wildCount + (natural ? 0 : 1))) return true;
            used.delete(pos);
          }
          return false;
        };
        return visit(0, 0, 0);
      };
      if (find(true)) return {kind: 'run', straight: true, runLike: true};
      if (find(false)) return {kind: 'run', straight: false, runLike: true};
    }
  }
  return null;
}

/** Pagat's set (trail, trio) is exactly three cards of one rank in different
 *  suits — a fourth card of that rank is deadwood, not a wider set. */
function classifySet(cards, ctx) {
  if (cards.length < 3 || cards.length > 3) return null;
  const ranks = [...new Set(cards.filter((c) => c.rank !== 'JOKER').map((c) => c.rank))];
  for (const rank of ranks) {
    const used = new Set();
    const order = [...cards].sort((a, b) => Number(isWild(b, ctx)) - Number(isWild(a, ctx)));
    const visit = (at, naturalCount) => {
      if (at === order.length) return naturalCount > 0;
      const card = order[at];
      for (const suit of SUITS) {
        if (used.has(suit)) continue;
        const natural = card.rank === rank && card.suit === suit;
        if (!natural && !isWild(card, ctx)) continue;
        used.add(suit);
        if (visit(at + 1, naturalCount + (natural ? 1 : 0))) return true;
        used.delete(suit);
      }
      return false;
    };
    if (visit(0, 0)) return {kind: 'set', straight: false, runLike: false};
  }
  return null;
}

function classifyTanala(cards, ctx) {
  if (cards.length !== 3 || ctx.decks < 3) return null;
  const first = cards[0];
  if (first.rank === 'JOKER' || !cards.every((c) => c.rank === first.rank && c.suit === first.suit)) return null;
  if (new Set(cards.map((c) => c.deck ?? 1)).size !== 3) return null;
  return {kind: 'tanala', straight: true, runLike: true};
}

export function classifyCombination(cards, jokerCard, options = {}, players = null) {
  if (!Array.isArray(cards)) return null;
  const ctx = contextFor(jokerCard, options, players);
  return classifyTanala(cards, ctx) ?? classifyRun(cards, ctx) ?? classifySet(cards, ctx);
}

/** Generate valid combinations directly from run windows and small set
 *  subsets. This avoids exponential subset enumeration for 21-card hands. */
function allCombinations(hand, ctx) {
  const found = new Map();
  const add = (idxs, kind, straight, runLike) => {
    const key = `${kind}|${[...idxs].sort((a, b) => a - b).join(',')}`;
    const prior = found.get(key);
    if (prior) prior.straight = prior.straight || straight;
    else found.set(key, {idxs: [...idxs], kind, straight, runLike});
  };

  // Runs: assign natural cards and wild substitutions to each possible window.
  for (const suit of SUITS) {
    for (let length = 3; length <= Math.min(13, hand.length); length++) {
      for (let start = 0; start + length <= EXTENDED_RANKS.length; start++) {
        const positions = Array.from({length}, (_, i) => start + i);
        const options = positions.map((pos) => {
          const natural = [];
          const wild = [];
          hand.forEach((card, index) => {
            if (naturalRunPosition(card, suit, pos)) natural.push(index);
            if (isWild(card, ctx)) wild.push(index);
          });
          return [...new Set([...natural, ...wild])];
        });
        const order = positions.map((_, i) => i).sort((a, b) => options[a].length - options[b].length);
        const used = new Set();
        const chosen = [];
        const visit = (at, naturalCount, wildCount) => {
          if (at === order.length) {
            if (naturalCount > 0) add(chosen, 'run', wildCount === 0, true);
            return;
          }
          const posIndex = order[at];
          for (const index of options[posIndex]) {
            if (used.has(index)) continue;
            const natural = naturalRunPosition(hand[index], suit, positions[posIndex]);
            used.add(index);
            chosen.push(index);
            visit(at + 1, naturalCount + (natural ? 1 : 0), wildCount + (natural ? 0 : 1));
            chosen.pop();
            used.delete(index);
          }
        };
        visit(0, 0, 0);
      }
    }
  }

  // Sets and tanala are three cards, so they are small enough to enumerate.
  const choose = (from, size, chosen, visit) => {
    if (chosen.length === size) {
      visit(chosen);
      return;
    }
    for (let i = from; i <= hand.length - (size - chosen.length); i++) {
      chosen.push(i);
      choose(i + 1, size, chosen, visit);
      chosen.pop();
    }
  };
  if (hand.length >= 3) {
    choose(0, 3, [], (idxs) => {
      const cards = idxs.map((i) => hand[i]);
      const set = classifySet(cards, ctx);
      if (set) add(idxs, 'set', false, false);
      const tanala = classifyTanala(cards, ctx);
      if (tanala) add(idxs, 'tanala', true, true);
    });
  }
  return [...found.values()];
}

function partitionDeclare(hand, ctx) {
  const candidates = allCombinations(hand, ctx);
  const byCard = Array.from({length: hand.length}, () => []);
  for (const candidate of candidates) {
    candidate.mask = candidate.idxs.reduce((mask, i) => mask | (1 << i), 0);
    for (const i of candidate.idxs) byCard[i].push(candidate);
  }
  const cache = new Map();
  const search = (mask, runs, straight) => {
    const key = `${mask}|${Math.min(2, runs)}|${straight ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    if (!mask) {
      const result = runs >= 2 && straight ? [] : null;
      cache.set(key, result);
      return result;
    }
    const first = Math.log2(mask & -mask);
    for (const candidate of byCard[first]) {
      if ((candidate.mask & mask) !== candidate.mask) continue;
      const suffix = search(
        mask ^ candidate.mask,
        Math.min(2, runs + (candidate.runLike ? 1 : 0)),
        straight || candidate.straight
      );
      if (suffix) {
        const result = [candidate, ...suffix];
        cache.set(key, result);
        return result;
      }
    }
    cache.set(key, null);
    return null;
  };
  return search((1 << hand.length) - 1, 0, false);
}

export function canDeclare(hand, jokerCard, options = {}, players = null) {
  return partitionDeclare(hand, contextFor(jokerCard, options, players)) !== null;
}

/** Pagat payoff: exclude the original straight run; when a second run exists,
 *  exclude all non-overlapping runs/sets in the best scoring partition. */
export function unmatchedPoints(hand, jokerCard, options = {}, players = null) {
  const ctx = contextFor(jokerCard, options, players);
  const candidates = allCombinations(hand, ctx);
  for (const candidate of candidates) {
    candidate.mask = candidate.idxs.reduce((mask, i) => mask | (1 << i), 0);
    candidate.points = pointsOf(candidate.idxs.map((i) => hand[i]), ctx);
  }
  const total = pointsOf(hand, ctx);
  let single = 0;
  for (const candidate of candidates) {
    if (candidate.runLike && candidate.straight) single = Math.max(single, candidate.points);
  }
  const cache = new Map();
  const bestMulti = (available, runs, straight) => {
    const key = `${available}|${Math.min(2, runs)}|${straight ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    let best = runs >= 2 && straight ? 0 : -Infinity;
    for (const candidate of candidates) {
      if ((candidate.mask & available) !== candidate.mask) continue;
      const suffix = bestMulti(
        available ^ candidate.mask,
        Math.min(2, runs + (candidate.runLike ? 1 : 0)),
        straight || candidate.straight
      );
      if (suffix !== -Infinity) best = Math.max(best, candidate.points + suffix);
    }
    cache.set(key, best);
    return best;
  };
  const multi = bestMulti((1 << hand.length) - 1, 0, false);
  return Math.max(0, total - Math.max(single, multi === -Infinity ? 0 : multi));
}

// ---------- turn flow and payoffs ----------

function activePlayers(state) {
  return state.players.filter((pid) => !state.packed[pid]);
}

function nextActiveTurn(state, fromIdx) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = (fromIdx + k) % n;
    if (!state.packed[state.players[idx]]) return idx;
  }
  return -1;
}

function advanceTurn(state) {
  const active = activePlayers(state);
  if (active.length <= 1) return finishRound(state, active[0] ?? null, 'pack');
  if (!state.stock.length) return finishRound(state, null, 'void');
  const current = state.players.indexOf(state.turnPlayerId);
  const next = nextActiveTurn(state, current);
  if (next < 0) return finishRound(state, null, 'void');
  state.turnPlayerId = state.players[next];
  state.turnPhase = 'draw';
  state.currentFirstTurnDraw = false;
  state.lastOpenDraw = null;
  return {ok: true};
}

function declarationView(state) {
  if (!state.declaration) return null;
  return {
    pid: state.declaration.pid,
    cards: state.declaration.cards.map(publicCard),
    combinations: state.declaration.combinations.map((c) => ({
      kind: c.kind,
      straight: c.straight,
      cards: c.idxs.map((i) => publicCard(state.declaration.cards[i])),
    })),
  };
}

function declareWinner(state, pid, {handRummy = false, firstTurn = false, combinations, discard = null, discarded = false}) {
  if (discard && !discarded) {
    const index = state.hands[pid].findIndex((c) => c === discard || sameCard(c, discard));
    if (index < 0) return {ok: false, reason: 'bad-card'};
    const [card] = state.hands[pid].splice(index, 1);
    state.openPile.push(card);
    pushEvent(state, {t: 'discard', pid, card: publicCard(card)});
  }
  state.declaration = {
    pid,
    cards: state.hands[pid].map((c) => ({...c})),
    combinations: combinations.map((c) => ({...c, idxs: [...c.idxs]})),
  };
  state.hands[pid] = [];
  state.handRummy = handRummy;
  state.firstTurnDeclaration = firstTurn;
  return finishRound(state, pid, 'declare');
}

function finishRound(state, winnerPid, reason) {
  state.turnPlayerId = null;
  state.turnPhase = 'draw';
  state.lastOpenDraw = null;
  state.roundWinnerId = winnerPid;
  state.roundPoints = Object.fromEntries(state.players.map((p) => [p, 0]));
  state.voided = reason === 'void';
  const ctx = contextFor(state.jokerCard, state.options, state.players);
  if (reason === 'void') {
    state.lastDeal = {winnerPid: null, reason, payments: {...state.roundPoints}};
    pushEvent(state, {t: 'void', reason});
  } else {
    const unmatched = {};
    const payments = {};
    let received = 0;
    for (const pid of state.players) {
      if (pid === winnerPid) continue;
      let payment = 0;
      if (state.packed[pid]) {
        payment = (state.handRummy ? 10 : state.packPayments[pid] ?? 10) * state.stakeMultiplier;
        unmatched[pid] = 0;
      } else {
        const base = unmatchedPoints(state.hands[pid], state.jokerCard, state.options, state.players);
        unmatched[pid] = base;
        let rate = 1;
        if (state.handRummy) {
          rate = state.options.handRummy === 'single' ? 1 : state.hasDrawn[pid] ? 2 : 1;
        } else if (state.firstTurnDeclaration && !state.hasDrawn[pid]) {
          rate = 0.5;
        }
        payment = base * rate * state.stakeMultiplier;
      }
      payments[pid] = payment;
      state.roundPoints[pid] = payment;
      state.scores[pid] += payment;
      received += payment;
    }
    state.roundPoints[winnerPid] = -received;
    state.scores[winnerPid] -= received;
    payments[winnerPid] = -received;
    state.lastDeal = {
      winnerPid,
      reason,
      handRummy: state.handRummy,
      firstTurnDeclaration: state.firstTurnDeclaration,
      unmatched,
      payments,
      stakeMultiplier: state.stakeMultiplier,
    };
    pushEvent(state, {t: reason === 'pack' ? 'packWin' : 'declare', pid: winnerPid, handRummy: state.handRummy});
  }
  const total = Number(state.options.rounds) || 1;
  if (state.round >= total) {
    state.phase = 'matchOver';
    const best = Math.min(...state.players.map((p) => state.scores[p]));
    state.winnerIds = state.players.filter((p) => state.scores[p] === best);
    state.winnerId = state.winnerIds[0] ?? null;
    pushEvent(state, {t: 'end'});
  } else {
    state.phase = 'roundOver';
    state.winnerId = winnerPid;
  }
  return {ok: true};
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId || state.packed[playerId]) return [];
  const hand = state.hands[playerId] ?? [];
  if (state.turnPhase === 'draw') {
    const actions = [{type: 'PACK', playerId}];
    if (Number(state.options.handSize) === 13 && !state.hasDrawn[playerId] && canDeclare(hand, state.jokerCard, state.options, state.players)) {
      actions.unshift({type: 'HAND_DECLARE', playerId});
    }
    if (state.stock.length) actions.push({type: 'DRAW', playerId, from: 'stock'});
    if (state.openPile.length) actions.push({type: 'DRAW', playerId, from: 'open'});
    return actions;
  }
  const actions = [];
  for (let index = 0; index < hand.length; index++) {
    const card = hand[index];
    if (state.lastOpenDraw?.card === card || hand.length <= 1) continue;
    actions.push({type: 'DISCARD', playerId, card, index});
    const remaining = hand.filter((_, i) => i !== index);
    if (remaining.length === Number(state.options.handSize) && canDeclare(remaining, state.jokerCard, state.options, state.players)) {
      actions.push({type: 'DECLARE', playerId, card, index, discard: card});
    }
  }
  if (hand.length === Number(state.options.handSize) && canDeclare(hand, state.jokerCard, state.options, state.players)) {
    actions.push({type: 'DECLARE', playerId});
  }
  return actions;
}

export function applyAction(state, action, {rng = Math.random} = {}) {
  if (!action || !action.type) return {ok: false, reason: 'unknown-action'};
  if (state.phase !== 'playing') return {ok: false, reason: 'round-not-active'};
  if (action.playerId !== state.turnPlayerId) return {ok: false, reason: 'not-your-turn'};
  const pid = action.playerId;
  const hand = state.hands[pid];
  if (!hand) return {ok: false, reason: 'not-your-turn'};

  if (action.type === 'DRAW') {
    if (state.turnPhase !== 'draw') return {ok: false, reason: 'not-draw-phase'};
    let drawn;
    if (action.from === 'stock') {
      if (!state.stock.length) return finishRound(state, null, 'void');
      drawn = state.stock.shift();
    } else if (action.from === 'open') {
      if (!state.openPile.length) return {ok: false, reason: 'empty-open'};
      drawn = state.openPile.pop();
    } else return {ok: false, reason: 'bad-source'};
    const first = !state.hasDrawn[pid];
    state.hasDrawn[pid] = true;
    state.currentFirstTurnDraw = first;
    hand.push(drawn);
    hand.sort(cmpCard);
    state.lastOpenDraw = action.from === 'open' ? {card: drawn} : null;
    state.turnPhase = 'play';
    pushEvent(state, {t: 'draw', pid, from: action.from});
    return {ok: true};
  }

  if (action.type === 'PACK') {
    if (state.turnPhase !== 'draw') return {ok: false, reason: 'not-draw-phase'};
    const first = !state.hasDrawn[pid];
    const payment = first ? 10 : 40;
    state.packed[pid] = first ? 'first' : 'later';
    state.packPayments[pid] = payment;
    if (first) state.stock.push(...shuffle(hand, rng));
    else state.packedHands[pid] = hand;
    state.hands[pid] = [];
    pushEvent(state, {t: 'pack', pid, first, points: payment});
    return advanceTurn(state);
  }

  if (action.type === 'HAND_DECLARE') {
    if (state.turnPhase !== 'draw' || state.hasDrawn[pid] || Number(state.options.handSize) !== 13) {
      return {ok: false, reason: 'not-available'};
    }
    const partition = partitionDeclare(hand, contextFor(state.jokerCard, state.options, state.players));
    if (!partition) return {ok: false, reason: 'no-declare'};
    return declareWinner(state, pid, {handRummy: true, combinations: partition});
  }

  if (state.turnPhase !== 'play') return {ok: false, reason: 'not-play-phase'};

  if (action.type === 'DISCARD') {
    let index = action.index;
    if (index === undefined) index = hand.findIndex((c) => sameCard(c, action.card));
    if (!Number.isInteger(index) || index < 0 || index >= hand.length || !sameCard(hand[index], action.card)) {
      return {ok: false, reason: 'bad-card'};
    }
    if (hand.length <= 1) return {ok: false, reason: 'last-card'};
    if (state.lastOpenDraw?.card === hand[index]) return {ok: false, reason: 'same-card'};
    const [card] = hand.splice(index, 1);
    state.openPile.push(card);
    pushEvent(state, {t: 'discard', pid, card: publicCard(card)});
    state.lastOpenDraw = null;
    const partition = partitionDeclare(hand, contextFor(state.jokerCard, state.options, state.players));
    if (partition && hand.length === Number(state.options.handSize)) {
      return declareWinner(state, pid, {
        combinations: partition,
        firstTurn: state.currentFirstTurnDraw,
        discarded: true,
      });
    }
    return advanceTurn(state);
  }

  if (action.type === 'DECLARE') {
    const hasDiscard = action.discard !== undefined || action.index !== undefined;
    const probe = [...hand];
    let discard = action.discard ?? null;
    if (hasDiscard) {
      const index = action.index ?? probe.findIndex((c) => sameCard(c, discard));
      if (!Number.isInteger(index) || index < 0 || index >= probe.length || !sameCard(probe[index], discard)) {
        return {ok: false, reason: 'bad-card'};
      }
      discard = probe[index];
      probe.splice(index, 1);
    }
    if (probe.length !== Number(state.options.handSize)) return {ok: false, reason: 'bad-count'};
    const partition = partitionDeclare(probe, contextFor(state.jokerCard, state.options, state.players));
    if (!partition) return {ok: false, reason: 'no-declare'};
    return declareWinner(state, pid, {
      combinations: partition,
      firstTurn: state.currentFirstTurnDraw,
      discard,
      discarded: false,
    });
  }

  return {ok: false, reason: 'unknown-action'};
}

export function publicView(state) {
  if ((state.phase === 'roundOver' || state.phase === 'matchOver') && state.reconstructedPublic) {
    return {...state.reconstructedPublic};
  }
  const ended = state.phase === 'roundOver' || state.phase === 'matchOver';
  return {
    activeGameId: GAME_ID,
    phase: state.phase,
    players: [...state.players],
    round: state.round,
    dealerIdx: state.dealerIdx,
    totalRounds: Number(state.options.rounds) || 1,
    options: {...state.options},
    scores: {...state.scores},
    seatingDraw: (state.seatingDraw ?? []).map((c) => ({...c})),
    seatingContext: state.seatingContext ? {...state.seatingContext} : null,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    stockCount: state.stock.length,
    jokerCard: publicCard(state.jokerCard),
    openCard: publicCard(state.openCard),
    openTop: state.openPile.length ? publicCard(state.openPile[state.openPile.length - 1]) : null,
    turnPlayerId: state.turnPlayerId,
    turnPhase: state.turnPhase,
    packed: {...state.packed},
    packPayments: {...state.packPayments},
    hasDrawn: {...state.hasDrawn},
    roundWinnerId: state.roundWinnerId,
    roundPoints: {...state.roundPoints},
    winnerIds: [...state.winnerIds],
    winnerId: state.winnerId,
    lastDeal: state.lastDeal ? {...state.lastDeal} : null,
    declaration: ended ? declarationView(state) : null,
    handRummy: state.handRummy,
    firstTurnDeclaration: state.firstTurnDeclaration,
    stakeMultiplier: state.stakeMultiplier,
    voided: state.voided,
    events: state.events.slice(-8),
  };
}

export function handOf(state, playerId) {
  return [...(state.hands[playerId] ?? [])];
}

/** Keep the current seat order when the host rebuilds the next deal's seats. */
export function participants(state, seats) {
  const eligible = new Set(seats);
  const ordered = (state.players ?? []).filter((pid) => eligible.has(pid));
  for (const pid of seats) if (!ordered.includes(pid)) ordered.push(pid);
  return ordered;
}
