// Mendikot (Mendhicoat / Mindi Coat / Dehla Pakad family) — the four-player
// partnership trick-taking game from Maharashtra and Gujarat: thirteen cards
// each, follow suit, and the team that captures the tens wins the deal.
// Rules after Pagat (McLeod): https://www.pagat.com/pointtrk/mendikot.html
//
// Pure rules module: no DOM, no network. The host drives it through the same
// engine surface every game provides (see src/games/index.js).

import {RANKS, createDeck, shuffle} from './cards.js';

export const GAME_ID = 'mendikot';
export const GAME_NAME = 'Mendhicoat';
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
export const SCORE_BEST = 'high'; // deal wins: more is better

export const OPTIONS_SCHEMA = [
  {
    key: 'ruleset',
    label: 'Rules profile',
    type: 'select',
    default: 'house',
    choices: [
      {value: 'pagat', label: 'Pagat — Mendikot'},
      {value: 'house', label: 'Four-player house'},
    ],
  },
  {
    key: 'hukum',
    label: 'Trump (hukum)',
    type: 'select',
    default: 'cut',
    choices: [
      {value: 'cut', label: 'Cut — first slack card sets trump'},
      {value: 'drawn', label: 'Drawn card before the deal'},
      {value: 'band-a', label: 'Band — automatic reveal on first slack (a)'},
      {value: 'band-b', label: 'Band — optional immediate reveal (b)'},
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
    key: 'scoring',
    label: 'Match result',
    type: 'select',
    default: 'house',
    choices: [
      {value: 'pagat', label: 'Wins; mendikot breaks ties (Pagat)'},
      {value: 'house', label: 'House deal wins'},
    ],
  },
  {
    key: 'seating',
    label: 'First dealer and teams',
    type: 'select',
    default: 'random',
    choices: [
      {value: 'random', label: 'Draw lots for dealer'},
      {value: 'cards-highest', label: 'Draw cards — highest deals, high cards vs low cards'},
      {value: 'cards-lowest', label: 'Draw cards — lowest deals, low cards vs high cards'},
    ],
  },
  {
    key: 'gathering',
    label: 'Trick gathering',
    type: 'select',
    default: 'each-trick',
    choices: [
      {value: 'each-trick', label: 'Mendikot — gather every trick'},
      {value: 'consecutive', label: 'Dehla Pakad — gather after two consecutive tricks'},
    ],
  },
];

export function defaultOptions() {
  return Object.fromEntries(OPTIONS_SCHEMA.map((o) => [o.key, o.default]));
}

export function pagatOptions() {
  return {...defaultOptions(), ruleset: 'pagat', hukum: 'cut', deals: '1', scoring: 'pagat', gathering: 'each-trick', seating: 'cards-highest'};
}

export function minPlayers() {
  return MIN_PLAYERS;
}

export function maxPlayers(options = {}) {
  return options.gathering === 'consecutive' ? 4 : options.ruleset === 'pagat' ? 8 : 4;
}

export function scoreUnit(options = {}) {
  return options.gathering === 'consecutive' ? 'Kots' : 'deals won';
}

export function validateDeal(players, options = {}) {
  const n = players.length;
  if (n < MIN_PLAYERS) return null;
  if (options.gathering === 'consecutive' && n !== 4) return 'Dehla Pakad needs exactly 4 players';
  if (options.ruleset === 'pagat') {
    return [4, 6, 8].includes(n) ? null : 'Pagat Mendikot needs 4, 6, or 8 players';
  }
  return n === 4 ? null : 'House Mendikot needs exactly 4 players';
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
  const base = options.ruleset === 'pagat' ? pagatOptions() : defaultOptions();
  return {
    activeGameId: GAME_ID,
    phase: 'lobby', // lobby | playing | roundOver | matchOver
    players: pids,
    options: {...base, ...options},
    round: 0,
    dealerIdx: 0,
    seatingDraw: [],
    hands: {},
    turnPlayerId: null,
    leadSuit: null,
    trump: null, // suit once set; null until cut (or never, if nobody slacks)
    drawnTrumpCard: null, // deliberately public when hukum is drawn
    trick: [], // {pid, card} in play order, at most four
    centre: [], // Dehla Pakad cards waiting for a consecutive-trick gather
    lastTrickWinner: null,
    tens: [0, 0], // ten-cards captured by each team this deal
    tricksWon: [0, 0],
    scores: Object.fromEntries(pids.map((p) => [p, 0])), // deal wins, per player
    lastDeal: null, // result of the finished deal, for the over panel
    winnerId: null,
    matchWinnerTeam: null,
    bandCard: null, // {pid, card}; identity is private until revealed
    bandRevealed: false,
    bandRequest: null, // {pid} for band-hukum version (b)
    totalTricks: 13,
    mendikotWins: [0, 0],
    kots: [0, 0],
    handWins: [0, 0],
    handStreakTeam: null,
    handStreak: 0,
    events: [],
  };
}

/** The deterministic part of a deal: hands (and the drawn trump, if any),
 *  drawn from the rng stream in a fixed order. Exported so clients can
 *  re-verify their hand against a revealed commit-reveal seed (verify.js). */
export function planDeal(players, dealerIdx, options, rng) {
  const n = players.length;
  const pagat = options?.ruleset === 'pagat';
  const shortDeck = pagat && (n === 6 || n === 8);
  const shuffled = shuffle(shortDeck ? createDeck().filter((c) => c.rank !== '2') : createDeck(), rng);
  let drawnCard = null;
  if (options?.hukum === 'drawn') drawnCard = shuffled.shift() ?? null;
  // Show the drawn card, return it to the pack, then deal. Shuffling the
  // returned pack keeps the procedure deterministic for verifyDeal().
  const deck = drawnCard ? shuffle([...shuffled, drawnCard], rng) : shuffled;
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  // Four players use batches 5/4/4. The 6/8-player variant has 48 cards:
  // after the first batch of five, deal the remainder equally.
  const sizes = n === 4 ? [5, 4, 4] : [5, (deck.length - 5 * n) / n];
  let ptr = 0;
  for (const size of sizes) {
    for (let offset = 1; offset <= n; offset++) {
      const pid = players[(dealerIdx + offset) % n];
      hands[pid].push(...deck.slice(ptr, ptr + size));
      ptr += size;
    }
  }
  let bandCard = null;
  if (options?.hukum === 'band-a' || options?.hukum === 'band-b') {
    const pid = players[(dealerIdx + 1) % n];
    const hand = hands[pid];
    const index = Math.floor(rng() * hand.length);
    const [card] = hand.splice(index, 1);
    bandCard = {pid, card};
  }
  return {
    hands,
    trump: drawnCard?.suit ?? null,
    drawnCard: drawnCard ? {rank: drawnCard.rank, suit: drawnCard.suit} : null,
    bandCard,
  };
}

function chooseFirstDeal(state, rng) {
  const n = state.players.length;
  const mode = state.options.seating;
  if (!mode?.startsWith('cards')) {
    state.dealerIdx = Math.floor(rng() * n);
    return;
  }
  const drawn = shuffle(createDeck(), rng).slice(0, n).map((card, i) => ({pid: state.players[i], card}));
  const lowest = mode === 'cards-lowest';
  const sorted = [...drawn].sort((a, b) => lowest ? cardRank(a.card) - cardRank(b.card) : cardRank(b.card) - cardRank(a.card));
  const first = sorted.slice(0, n / 2);
  const second = sorted.slice(n / 2);
  const ordered = [];
  for (let i = 0; i < n / 2; i++) ordered.push(first[i].pid, second[i].pid);
  state.players = ordered;
  state.dealerIdx = 0;
  state.seatingDraw = drawn.map(({pid, card}) => ({pid, rank: card.rank, suit: card.suit}));
  pushEvent(state, {t: 'seating', dealer: ordered[0], cards: state.seatingDraw});
}

export function startRound(state, {rng = Math.random} = {}) {
  const n = state.players.length;
  const dealError = validateDeal(state.players, state.options);
  if (dealError || n < MIN_PLAYERS) throw new Error(dealError ?? `Mendhicoat needs at least ${MIN_PLAYERS} players`);
  state.round += 1;

  // The first deal may use drawn cards for both dealer and partnerships.
  state.seatingDraw = [];
  if (state.round === 1) {
    chooseFirstDeal(state, rng);
  } else {
    const prev = state.lastDeal;
    if (state.options.gathering === 'consecutive' && prev?.dealerNext != null) {
      state.dealerIdx = prev.dealerNext;
    } else {
      const dealerTeam = state.dealerIdx % 2;
      if (prev && prev.winnerTeam === dealerTeam) state.dealerIdx = (state.dealerIdx + 1) % n;
      else if (prev && prev.whitewash) state.dealerIdx = (state.dealerIdx + n / 2) % n;
    }
  }

  const plan = planDeal(state.players, state.dealerIdx, state.options, rng);
  state.hands = plan.hands;
  state.trump = plan.trump;
  state.drawnTrumpCard = plan.drawnCard ? {...plan.drawnCard} : null;
  state.bandCard = plan.bandCard ? {pid: plan.bandCard.pid, card: {...plan.bandCard.card}} : null;
  state.bandRevealed = false;
  state.bandRequest = null;
  state.totalTricks = (Object.values(plan.hands).reduce((sum, hand) => sum + hand.length, 0) + (state.bandCard ? 1 : 0)) / n;
  state.leadSuit = null;
  state.trick = [];
  state.centre = [];
  state.lastTrickWinner = null;
  state.tens = [0, 0];
  state.tricksWon = [0, 0];
  state.lastDeal = null;
  state.winnerId = null;
  state.matchWinnerTeam = null;
  state.reconstructedPublic = null;
  state.phase = 'playing';
  state.turnPlayerId = state.players[(state.dealerIdx + 1) % n];
  if (state.options.gathering === 'consecutive') {
    for (const pid of state.players) state.scores[pid] = state.kots[teamOf(state, pid)];
  }
  pushEvent(state, {
    t: 'deal',
    round: state.round,
    trump: state.trump,
    drawnCard: state.drawnTrumpCard,
    band: state.bandCard ? {pid: state.bandCard.pid, faceDown: true} : null,
  });
  return state;
}

/** The set-aside band card is returned only to its owner, never broadcast. */
export function windowOf(state, playerId) {
  if (!state.bandCard || state.bandRevealed || state.bandCard.pid !== playerId) return null;
  return {bandCard: {rank: state.bandCard.card.rank, suit: state.bandCard.card.suit}};
}

/** Cards the player may legally play: the led suit if held, else anything.
 *  A required trump overrides follow-suit for a band-hukum (b) request. */
export function legalCards(hand, leadSuit, requiredTrump = null) {
  if (requiredTrump) {
    const trumps = hand.filter((c) => c.suit === requiredTrump);
    return trumps.length ? trumps : [...hand];
  }
  if (!leadSuit) return [...hand];
  const follows = hand.filter((c) => c.suit === leadSuit);
  return follows.length ? follows : [...hand];
}

function legalForState(state, playerId) {
  const required = state.bandRequest?.pid === playerId ? state.trump : null;
  return legalCards(state.hands[playerId] ?? [], state.leadSuit, required);
}

export function getValidActions(state, playerId) {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return [];
  const actions = legalForState(state, playerId).map((card) => ({type: 'PLAY', playerId, card}));
  const hand = state.hands[playerId] ?? [];
  const canAsk = state.options.hukum === 'band-b' && state.bandCard && !state.bandRevealed &&
    state.leadSuit && !hand.some((c) => c.suit === state.leadSuit);
  if (canAsk) actions.unshift({type: 'REVEAL', playerId});
  return actions;
}

function trickWinner(state) {
  // `trumpEligible` is false for cards played before a band reveal. Older
  // crafted states without the flag retain the original trump behavior.
  const trumps = state.trick.filter((p) => p.card.suit === state.trump && p.trumpEligible !== false);
  const pool = trumps.length ? trumps : state.trick.filter((p) => p.card.suit === state.leadSuit);
  return pool.reduce((best, p) => (cardRank(p.card) > cardRank(best.card) ? p : best), pool[0]);
}

function revealBand(state) {
  if (!state.bandCard || state.bandRevealed) return;
  const {pid, card} = state.bandCard;
  state.hands[pid].push(card);
  state.bandRevealed = true;
  state.trump = card.suit;
  pushEvent(state, {t: 'trump', pid, suit: card.suit, mode: state.options.hukum});
}

function endDeal(state) {
  const [ta, tb] = state.tens;
  const dehla = state.options.gathering === 'consecutive';
  const totalTricks = state.totalTricks ?? 13;
  const winningTricks = Math.floor(totalTricks / 2) + 1;
  let winnerTeam = -1;
  let whitewash = false;
  let mendikot = false;
  let kotTeam = -1;
  let kotReason = null;
  let dealerNext = state.dealerIdx;

  if (dehla) {
    // Dehla Pakad is decided by tens, not by the Mendikot trick tie-break.
    // A two-and-two split has no hand winner and keeps the same dealer.
    if (ta === 4 || tb === 4) {
      winnerTeam = ta === 4 ? 0 : 1;
      kotTeam = winnerTeam;
      kotReason = 'tens';
    } else if (ta > tb) winnerTeam = 0;
    else if (tb > ta) winnerTeam = 1;

    if (winnerTeam >= 0) {
      state.handWins[winnerTeam] += 1;
      if (state.handStreakTeam === winnerTeam) state.handStreak += 1;
      else {
        state.handStreakTeam = winnerTeam;
        state.handStreak = 1;
      }
    } else {
      state.handStreakTeam = null;
      state.handStreak = 0;
    }

    if (kotTeam >= 0) {
      state.kots[kotTeam] += 1;
      state.handStreakTeam = null;
      state.handStreak = 0;
    } else if (winnerTeam >= 0 && state.handStreak >= 7) {
      kotTeam = winnerTeam;
      kotReason = 'streak';
      state.kots[kotTeam] += 1;
      state.handStreakTeam = null;
      state.handStreak = 0;
    }

    const dealerTeam = state.dealerIdx % 2;
    if (winnerTeam === dealerTeam) {
      dealerNext = (state.dealerIdx + 1) % state.players.length;
    } else if (winnerTeam >= 0 && kotReason === 'tens') {
      // An all-four-tens Kot by the non-dealing team passes to the partner.
      dealerNext = (state.dealerIdx + state.players.length / 2) % state.players.length;
    }
    // An ordinary non-dealing-team win and a tied hand keep the dealer.
    for (const pid of state.players) state.scores[pid] = state.kots[teamOf(state, pid)];
  } else {
    if (ta >= 3 || tb >= 3) winnerTeam = ta >= 3 ? 0 : 1;
    else if (ta === 2 && tb === 2) {
      winnerTeam = state.tricksWon[0] >= winningTricks
        ? 0
        : state.tricksWon[1] >= winningTricks ? 1 : -1;
    }

    whitewash = winnerTeam >= 0 && state.tricksWon[winnerTeam] === totalTricks;
    mendikot = winnerTeam >= 0 && state.tens[winnerTeam] === 4;
    for (const pid of winnerTeam >= 0 ? teamPids(state, winnerTeam) : []) state.scores[pid] += 1;
    if (state.options.scoring === 'pagat' && mendikot) state.mendikotWins[winnerTeam] += 1;
  }

  state.lastDeal = {
    winnerTeam,
    tens: [...state.tens],
    tricksWon: [...state.tricksWon],
    whitewash,
    mendikot,
    ...(dehla ? {
      kot: kotTeam >= 0 ? kotTeam : null,
      kotReason,
      kots: [...state.kots],
      handWins: [...state.handWins],
      handStreak: state.handStreak,
      dealerNext,
    } : {}),
  };
  pushEvent(state, {
    t: 'dealEnd',
    winnerTeam,
    tens: [...state.tens],
    mendikot,
    whitewash,
    ...(dehla ? {kot: kotTeam >= 0 ? kotTeam : null, kotReason, kots: [...state.kots]} : {}),
  });

  const total = Number(state.options.deals);
  if (state.round >= total) {
    let s0;
    let s1;
    if (dehla) {
      // The app's fixed-deal wrapper ends the same way as Pagat's fixed-time
      // match: more Kots wins, and equal Kots is a tie.
      s0 = state.kots[0];
      s1 = state.kots[1];
    } else {
      const teamScore = (team) => teamPids(state, team).reduce((sum, pid) => sum + (state.scores[pid] ?? 0), 0);
      s0 = teamScore(0);
      s1 = teamScore(1);
      if (state.options.scoring === 'pagat' && s0 === s1) {
        // Pagat regards a mendikot as better than an ordinary win.
        if (state.mendikotWins[0] !== state.mendikotWins[1]) {
          s0 = state.mendikotWins[0];
          s1 = state.mendikotWins[1];
        }
      }
    }
    state.phase = 'matchOver';
    state.winnerId = s0 === s1 ? null : teamPids(state, s0 > s1 ? 0 : 1)[0];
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
  if (action.type !== 'PLAY' && action.type !== 'REVEAL') return {ok: false, reason: 'unknown-action'};

  const pid = action.playerId;
  const hand = state.hands[pid];
  if (action.type === 'REVEAL') {
    if (state.options.hukum !== 'band-b' || !state.bandCard || state.bandRevealed || !state.leadSuit) {
      return {ok: false, reason: 'not-available'};
    }
    if (hand.some((c) => c.suit === state.leadSuit)) return {ok: false, reason: 'must-follow'};
    revealBand(state);
    state.bandRequest = {pid};
    pushEvent(state, {t: 'bandRequest', pid});
    return {ok: true};
  }

  const card = action.card;
  const at = card ? hand.findIndex((c) => c.rank === card.rank && c.suit === card.suit) : -1;
  if (at < 0) return {ok: false, reason: 'bad-card'};
  const wasSlack = Boolean(state.leadSuit) && !hand.some((c) => c.suit === state.leadSuit);
  if (!legalForState(state, pid).some((c) => c.rank === card.rank && c.suit === card.suit)) {
    return {ok: false, reason: 'bad-card'};
  }

  hand.splice(at, 1);
  if (!state.leadSuit) state.leadSuit = card.suit;
  if (state.options.hukum === 'band-a' && wasSlack && !state.bandRevealed) {
    // Version (a): the first slack reveals and returns the set-aside card.
    revealBand(state);
  }
  if (state.options.hukum === 'cut' && state.trump === null && state.trick.length > 0 && card.suit !== state.leadSuit) {
    // Cut hukum: the first card played when suit cannot be followed sets trump.
    state.trump = card.suit;
    pushEvent(state, {t: 'trump', suit: card.suit, pid});
  }
  state.trick.push({pid, card, trumpEligible: state.trump != null && card.suit === state.trump});
  pushEvent(state, {t: 'play', pid, card});

  if (state.trick.length < state.players.length) {
    state.turnPlayerId = state.players[(state.players.indexOf(pid) + 1) % state.players.length];
    return {ok: true};
  }

  const won = trickWinner(state);
  const team = teamOf(state, won.pid);
  let gathered = true;
  if (state.options.gathering === 'consecutive') {
    state.centre.push(...state.trick);
    const samePlayer = state.lastTrickWinner === won.pid;
    const finalTrick = Object.values(state.hands).every((h) => h.length === 0);
    gathered = samePlayer || finalTrick;
    if (gathered) {
      state.tricksWon[team] += state.centre.length / state.players.length;
      state.tens[team] += state.centre.filter((p) => p.card.rank === '10').length;
      state.centre = [];
      state.lastTrickWinner = null;
    } else {
      state.lastTrickWinner = won.pid;
    }
  } else {
    state.tricksWon[team] += 1;
    state.tens[team] += state.trick.filter((p) => p.card.rank === '10').length;
    state.centre = [];
    state.lastTrickWinner = won.pid;
  }
  pushEvent(state, {t: 'trick', pid: won.pid, team, gathered});
  state.trick = [];
  state.leadSuit = null;
  state.bandRequest = null;
  state.turnPlayerId = won.pid;

  // A band card is still part of its owner's hand. If everybody else has
  // emptied their hand, reveal/return it before deciding whether play is over.
  if (state.bandCard && !state.bandRevealed && Object.values(state.hands).every((h) => h.length === 0)) {
    revealBand(state);
  }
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
    seatingDraw: (state.seatingDraw ?? []).map((c) => ({...c})),
    handCounts: Object.fromEntries(state.players.map((p) => [p, (state.hands[p] ?? []).length])),
    turnPlayerId: state.turnPlayerId,
    leadSuit: state.leadSuit,
    trump: state.trump,
    drawnTrumpCard: state.drawnTrumpCard ? {...state.drawnTrumpCard} : null,
    bandCard: state.bandCard
      ? state.bandRevealed
        ? {pid: state.bandCard.pid, card: {rank: state.bandCard.card.rank, suit: state.bandCard.card.suit}}
        : {pid: state.bandCard.pid, faceDown: true}
      : null,
    bandRevealed: state.bandRevealed,
    bandRequest: state.bandRequest ? {...state.bandRequest} : null,
    totalTricks: state.totalTricks,
    mendikotWins: [...state.mendikotWins],
    kots: [...state.kots],
    handWins: [...state.handWins],
    handStreakTeam: state.handStreakTeam,
    handStreak: state.handStreak,
    trick: state.trick.map((p) => ({pid: p.pid, card: p.card})),
    centre: (state.centre ?? []).map((p) => ({pid: p.pid, card: p.card})),
    lastTrickWinner: state.lastTrickWinner ?? null,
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

/** Preserve card-draw seating and partnership parity on subsequent deals. */
export function participants(state, seats) {
  const eligible = new Set(seats);
  const ordered = (state.players ?? []).filter((pid) => eligible.has(pid));
  for (const pid of seats) if (!ordered.includes(pid)) ordered.push(pid);
  return ordered;
}