// Commit-reveal verification: rebuild the deal from a revealed seed and check
// it against what this device was actually dealt.
//
// The host deals from `seededRng(h32(seed))`; the seed is a hash of every
// player's private join nonce plus the round, committed as a hash at the deal
// and revealed when the round ends. Re-running the engine's own planDeal with
// that seed must reproduce each hand exactly — a host that stacked or swapped
// cards after the deal fails this check.

import * as gulamchor from './gulamchor.js';
import * as badamsaat from './badamsaat.js';
import * as mendikot from './mendikot.js';
import * as mongoose from './mongoose.js';
import * as challenge from './challenge.js';
import * as rummy from './rummy.js';
import {seededRng} from './cards.js';

const ENGINES = {
  [gulamchor.GAME_ID]: gulamchor,
  [badamsaat.GAME_ID]: badamsaat,
  [mendikot.GAME_ID]: mendikot,
  [mongoose.GAME_ID]: mongoose,
  [challenge.GAME_ID]: challenge,
  [rummy.GAME_ID]: rummy,
};

const sameHand = (a, b) =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  a.length === b.length &&
  a.every((c, i) => {
    const other = b[i];
    return c.rank === other.rank && c.suit === other.suit &&
      (c.deck ?? 1) === (other.deck ?? 1);
  });

/**
 * @param {object} p view fields + the private bits this device holds
 * @param {string} p.gameId view.activeGameId
 * @param {string} p.seedHex revealed deal seed
 * @param {number} p.round view.round
 * @param {number} p.dealerIdx view.dealerIdx
 * @param {string[]} p.players view.players (seat order)
 * @param {object} p.options view.options
 * @param {string} p.playerId this device's seat
 * @param {Array} p.hand this device's last hand
 * @param {object|null} [p.hiddenCard] revealed hidden card (Gulam Chor)
 * @returns {boolean|null} null when the game cannot be verified
 */
export function verifyDeal(p) {
  const eng = ENGINES[p.gameId];
  if (!eng?.planDeal || !p.seedHex) return null;
  let rng = seededRng(parseInt(p.seedHex.slice(0, 8), 16));
  if (p.gameId === rummy.GAME_ID && p.options?.seating === 'cards' &&
      p.seatingDraw?.length === p.players.length && (p.round === 1 || p.seatingContext)) {
    const originalPlayers = p.seatingDraw.map((c) => c.pid);
    const state = rummy.setup(originalPlayers, p.options);
    if (p.seatingContext) {
      state.round = p.round - 1;
      state.dealerIdx = p.seatingContext.dealerIdx;
      state.dealsSinceReseat = p.seatingContext.dealsSinceReseat ?? 0;
    }
    rummy.startRound(state, {rng});
    return sameHand(state.hands[p.playerId] ?? [], p.hand);
  }
  if (p.gameId === mendikot.GAME_ID && p.round === 1 && p.options?.seating?.startsWith('cards')) {
    // The card draw determines both the original seat order and the new
    // partnership order. The public draw records the original player IDs.
    const originalPlayers = p.seatingDraw?.length === p.players.length
      ? p.seatingDraw.map((c) => c.pid)
      : p.players;
    const state = mendikot.setup(originalPlayers, p.options);
    mendikot.startRound(state, {rng});
    return sameHand(state.hands[p.playerId] ?? [], p.hand);
  }
  if (p.round === 1) {
    // Round 1 burns an rng draw on the dealer lot before the deal proper.
    if (Math.floor(rng() * p.players.length) !== p.dealerIdx) return false;
  }
  const plan = eng.planDeal(p.players, p.dealerIdx, p.options, rng);
  if (p.hiddenCard && plan.hiddenCard) {
    if (p.hiddenCard.rank !== plan.hiddenCard.rank || p.hiddenCard.suit !== plan.hiddenCard.suit) {
      return false;
    }
  }
  // The first wire hand is already post-lay: Gulam Chor puts every pair down
  // inside startRound, so compare against the kept leftovers, not the raw deal.
  // Under the J♠ opening the spade jack is discarded from the hand too.
  // Every other game wires the raw plan hands straight through, so they
  // compare as-is (Mongoose's "hand" is its closed pile).
  let expect = plan.hands[p.playerId];
  if (p.gameId === mendikot.GAME_ID && plan.bandCard?.pid === p.playerId) {
    const band = plan.bandCard.card;
    const at = expect.findIndex((c) => c.rank === band.rank && c.suit === band.suit);
    if (at >= 0) expect = expect.filter((_, i) => i !== at);
  }
  if (p.gameId === gulamchor.GAME_ID) {
    if (p.options?.opening === 'jsade') {
      expect = expect.filter((c) => c.rank !== 'J' || c.suit !== '♠');
    }
    expect = gulamchor.splitPairs(expect).kept;
  }
  return sameHand(expect, p.hand);
}