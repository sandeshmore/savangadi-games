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
export const MAX_PLAYERS = 10;
export const SCORE_BEST = 'high'; // deals won: more is better

export const OPTIONS_SCHEMA = [
  {
    key: 'ruleset',
    label: 'Rules profile',
    type: 'select',
    default: 'house',
    choices: [
      {value: 'pagat', label: 'Pagat — Cheat'},
      {value: 'house', label: 'GameYantra Challenge'},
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
  {
    key: 'decks',
    label: 'Packs',
    type: 'select',
    default: '2',
    choices: [
      {value: '1', label: 'One 52-card pack (Pagat)'},
      {value: '2', label: 'Two packs (house / variation)'},
      {value: '3', label: 'Three packs (variation)'},
    ],
  },
  {
    key: 'claimRank',
    label: 'Claim rank',
    type: 'select',
    default: 'any',
    choices: [
      {value: 'current', label: 'Next rank only (Pagat)'},
      {value: 'above-below', label: 'Above or below (Pagat variation)'},
      {value: 'same-next', label: 'Same, above, or below (variation)'},
      {value: 'any', label: 'Any rank (house)'},
    ],
  },
  {
    key: 'direction',
    label: 'Rank sequence',
    type: 'select',
    default: 'up',
    choices: [
      {value: 'up', label: 'Upward A → K (Pagat)'},
      {value: 'down', label: 'Downward A → 2 (variation)'},
    ],
  },
  {
    key: 'underclaim',
    label: 'Underclaiming',
    type: 'select',
    default: 'no',
    choices: [
      {value: 'no', label: 'Claim every laid card'},
      {value: 'yes', label: 'May claim fewer cards (variation)'},
    ],
  },
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

export function pagatOptions() {
  return {
    ...defaultOptions(),
    ruleset: 'pagat',
    deals: '1',
    decks: '1',
    claimRank: 'current',
    direction: 'up',
    underclaim: 'no',
  };
}

export function maxPlayers(options = {}) {
  return options.ruleset === 'pagat' ? 10 : 6;
}

export function validateDeal(players, options = {}) {
  const n = players.length;
  const maximum = maxPlayers(options);
  return n > maximum ? `This rules profile needs at most ${maximum} players` : null;
}

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const MAX_EVENTS = 16;

function pushEvent(state, ev) {
  state.events.push(ev);
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

/** Standard packs; deck markers keep copies distinguishable in private hands. */
function makeDecks(count = 2) {
  return Array.from({length: count}, (_, i) =>
    createDeck().map((c) => ({...c, deck: i + 1}))
  ).flat();
}

function nextRank(rank, direction = 'up') {
  const i = RANKS.indexOf(rank);
  return RANKS[(i + (direction === 'down' ? -1 : 1) + RANKS.length) % RANKS.length];
}

export function claimRanks(options = {}, currentRank = RANKS[0], lastClaimedRank = null) {
  const mode = options.claimRank ?? 'any';
  const previous = lastClaimedRank;
  if (mode === 'current') return [currentRank];
  if (mode === 'above-below') {
    return previous ? [nextRank(previous, 'up'), nextRank(previous, 'down')] : [RANKS[0]];
  }
  if (mode === 'same-next') {
    return previous ? [previous, nextRank(previous, 'up'), nextRank(previous, 'down')] : [RANKS[0]];
  }
  return RANKS;
}

function sameCard(a, b) {
  return a && b && a.rank === b.rank && a.suit === b.suit && (a.deck ?? 1) === (b.deck ?? 1);
}

export function setup(players, options = {}) {
  const pids = [...players];
  const base = options.ruleset === 'pagat' ? pagatOptions() : defaultOptions();
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids,
    options: {...base, ...options},
    round: 0,
    dealerIdx: 0,
    hands: {},
    turnPlayerId: null,
    currentRank: RANKS[0],
    pile: [], // face-down cards in the middle: {pid, card}
    lastPlay: null, // {pid, count, rank, cards, claimedCount} — open claim
    lastClaimedRank: null, // last public rank, retained across passes/challenges
    pendingFinal: null, // {pid} while players may challenge/accept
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
  const count = Number(options?.decks ?? (options?.ruleset === 'pagat' ? 1 : 2));
  const deck = shuffle(makeDecks(count), rng);
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  for (let i = 0; i < deck.length; i++) hands[players[(dealerIdx + 1 + i) % n]].push(deck[i]);
  return {hands};
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  const dealError = validateDeal(state.players, state.options);
  if (dealError || n < MIN_PLAYERS) throw new Error(dealError ?? `need at least ${MIN_PLAYERS} players`);
  state.round += 1;
  state.dealerIdx = state.round === 1 ? Math.floor(rng() * n) : (state.dealerIdx + 1) % n;
  state.hands = planDeal(state.players, state.dealerIdx, state.options, rng).hands;
  state.turnPlayerId = state.options.ruleset === 'pagat'
    ? state.players[Math.floor(rng() * n)]
    : state.players[(state.dealerIdx + 1) % n];
  state.currentRank = RANKS[0];
  state.pile = [];
  state.lastPlay = null;
  state.lastClaimedRank = null;
  state.pendingFinal = null;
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
  if (state.phase !== 'playing') return [];
  const pagat = state.options.ruleset === 'pagat';
  const myTurn = state.turnPlayerId === playerId;
  if (state.pendingFinal) {
    if (!state.lastPlay || state.lastPlay.pid === playerId) return [];
    if (pagat) {
      const remaining = state.pendingFinal.remaining ?? state.players.filter((p) => p !== state.pendingFinal.pid);
      return remaining.includes(playerId)
        ? [{type: 'CHALLENGE', playerId}, {type: 'PASS', playerId}]
        : [];
    }
    if (!myTurn) return [];
    return [{type: 'CHALLENGE', playerId}, {type: 'PASS', playerId}];
  }
  if (!myTurn) {
    return pagat && state.lastPlay && state.lastPlay.pid !== playerId
      ? [{type: 'CHALLENGE', playerId}]
      : [];
  }
  const hand = state.hands[playerId] ?? [];
  const truthful = hand.filter((c) => c.rank === state.currentRank);
  const ranks = claimRanks(state.options, state.currentRank, state.lastClaimedRank);
  let acts = [];
  if (pagat && hand.length) {
    const sample = truthful.length ? truthful[0] : hand[Math.floor(rng() * hand.length)];
    const lays = truthful.length > 1 || (!truthful.length && hand.length > 1)
      ? [[sample], truthful.length ? [...truthful] : [...hand]]
      : [[sample]];
    for (const lay of lays) {
      const counts = state.options.underclaim === 'yes'
        ? Array.from({length: lay.length}, (_, i) => i + 1)
        : [lay.length];
      for (const rank of ranks) {
        for (const claimedCount of counts) {
          acts.push({type: 'PLAY', playerId, cards: lay, rank, claimedCount});
        }
      }
    }
  } else {
    const lay = truthful.length
      ? [truthful[0]]
      : hand.length
        ? [hand[Math.floor(rng() * hand.length)]]
        : [];
    acts = lay.length ? ranks.map((rank) => ({type: 'PLAY', playerId, cards: lay, rank})) : [];
  }
  acts.push({type: 'PASS', playerId});
  // Only the player after a claim may call it — the claimant is off the hook.
  if (state.lastPlay && state.lastPlay.pid !== playerId) acts.push({type: 'CHALLENGE', playerId});
  return acts;
}

/** Cards the player may lay now: any of theirs — the claim may be a bluff. */
export function legalCards(hand) {
  return [...hand];
}

function endDeal(state, winnerPid) {
  state.pendingFinal = null;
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
  const pagat = state.options.ruleset === 'pagat';
  const finalPid = state.pendingFinal?.pid ?? null;
  const finalRemaining = state.pendingFinal?.remaining ?? [];
  const outOfTurnChallenge = pagat && action.type === 'CHALLENGE' && action.playerId !== state.turnPlayerId &&
    (!state.pendingFinal || finalRemaining.includes(action.playerId));
  const outOfTurnFinalPass = pagat && action.type === 'PASS' && state.pendingFinal &&
    action.playerId !== state.turnPlayerId && action.playerId !== finalPid && finalRemaining.includes(action.playerId);
  if (action.playerId !== state.turnPlayerId && !outOfTurnChallenge && !outOfTurnFinalPass) {
    return {ok: false, reason: 'not-your-turn'};
  }
  const pid = action.playerId;
  const hand = state.hands[pid];
  if (!hand) return {ok: false, reason: 'not-your-turn'};

  // A final claim gets one challenge/accept window. Adding another lay would
  // bypass the challenge instead of resolving it.
  if (state.pendingFinal && action.type === 'PLAY') {
    return {ok: false, reason: 'final-pending'};
  }

  if (action.type === 'CHALLENGE') {
    if (!state.lastPlay) return {ok: false, reason: 'no-claim'};
    if (state.lastPlay.pid === pid) return {ok: false, reason: 'no-claim'};
    const play = state.lastPlay;
    if (!pagat) state.currentRank = nextRank(state.currentRank, state.options.direction);
    const honest = state.options.underclaim === 'yes'
      ? play.cards.length === (play.claimedCount ?? play.count) && play.cards.every((c) => c.rank === play.rank)
      : play.cards.every((c) => c.rank === play.rank);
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
    state.pendingFinal = null;
    // Pagat continues with the player to the left of the challenged player;
    // the rank is already the next rank after that claim. House retains its
    // additional challenge-step behavior above.
    state.turnPlayerId = state.players[(state.players.indexOf(play.pid) + 1) % state.players.length];
    if (finalPid && honest) endDeal(state, finalPid);
    return {ok: true};
  }

  if (action.type === 'PASS') {
    const finalPid = state.pendingFinal?.pid ?? null;
    if (!pagat) state.currentRank = nextRank(state.currentRank, state.options.direction);
    if (pagat && finalPid) {
      const remaining = (state.pendingFinal.remaining ?? []).filter((p) => p !== pid);
      pushEvent(state, {t: 'pass', pid});
      if (!remaining.length) {
        state.lastPlay = null;
        state.pendingFinal = null;
        endDeal(state, finalPid);
        return {ok: true};
      }
      state.pendingFinal = {...state.pendingFinal, remaining};
      for (let k = 1; k <= state.players.length; k++) {
        const candidate = state.players[(state.players.indexOf(pid) + k) % state.players.length];
        if (remaining.includes(candidate)) {
          state.turnPlayerId = candidate;
          break;
        }
      }
      return {ok: true};
    }
    // A pass closes the previous claim; only the immediate next player may
    // challenge the claim before choosing to pass.
    state.lastPlay = null;
    state.pendingFinal = null;
    pushEvent(state, {t: 'pass', pid});
    state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
    // Accepting a final claim completes the deal; the claimant did not get
    // another opportunity to lay or challenge their own cards.
    if (finalPid) endDeal(state, finalPid);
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
  const allowed = claimRanks(state.options, state.currentRank, state.lastClaimedRank);
  if (!RANKS.includes(claimed) || !allowed.includes(claimed)) return {ok: false, reason: 'bad-rank'};
  const claimedCount = action.claimedCount ?? wanted.length;
  if (!Number.isInteger(claimedCount) || claimedCount < 1 || claimedCount > wanted.length ||
      (state.options.underclaim !== 'yes' && claimedCount !== wanted.length)) {
    return {ok: false, reason: 'bad-count'};
  }
  const laid = idxs.map((i) => hand[i]);
  for (const i of [...idxs].sort((a, b) => b - a)) hand.splice(i, 1);
  // Any-rank claiming remains an explicit house option; current-rank-only is
  // validated by the same engine path used by the host and autopilot.
  state.pile.push(...laid.map((card) => ({pid, card})));
  state.lastPlay = {pid, count: laid.length, rank: claimed, cards: laid, claimedCount};
  state.lastClaimedRank = claimed;
  pushEvent(state, {t: 'play', pid, count: laid.length, rank: claimed, claimedCount});
  state.currentRank = nextRank(claimed, state.options.direction);

  if (hand.length === 0) {
    // Do not end immediately: the next seat may still challenge this final
    // claim. PASS accepts it; CHALLENGE resolves it before scoring.
    state.pendingFinal = pagat
      ? {pid, remaining: state.players.filter((p) => p !== pid)}
      : {pid};
    state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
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
      ? {
          pid: state.lastPlay.pid,
          count: state.lastPlay.count,
          rank: state.lastPlay.rank,
          ...(state.options.underclaim === 'yes'
            ? {claimedCount: state.lastPlay.claimedCount ?? state.lastPlay.count}
            : {}),
        }
      : null,
    pendingFinal: state.pendingFinal ? {...state.pendingFinal} : null,
    lastClaimedRank: state.lastClaimedRank,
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