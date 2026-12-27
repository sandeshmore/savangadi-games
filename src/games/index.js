// Game registry — the seam for adding new card games.
//
// A game contributes two modules:
//
//   engine  pure rules (no DOM, no network): GAME_ID, GAME_NAME, MIN_PLAYERS,
//           MAX_PLAYERS, OPTIONS_SCHEMA, setup(players, options), startRound,
//           applyAction, getValidActions, publicView(state), handOf(state, pid).
//           Host and client only ever call through this surface, so a new
//           game's rules never touch the protocol layer.
//
//   ui      render hooks over a shell-provided ctx bundle {h, cardEl, nameOf,
//           optionRow, v, myHand, lobby, me, isHost, drawAt(index), submit(action)}:
//           id, name, tagline, rules ({h, p} how-to-play sections), eventText(ev, ctx),
//           lobbyControls(ctx), playPanels(ctx), overPanels(ctx). Optional audioCue(ev, {me})
//           returns a cue name or null. Gulam Chor picks go through ctx.drawAt(index);
//           any other action shape through ctx.submit(action).
//           ctx.window carries the engine's private per-player decision payload
//           (Gulam Chor's slap decision), null for everyone else.
//           Optional shell-panel wording: roundNoun, scoreUnit.
//
// Adding a game: write both modules, then list it below. Nothing else changes.
// games/gulamchor-ui.js is the reference implementation.

import { gulamChorGame } from './gulamchor-ui.js';
import { badamSaatGame } from './badamSaat-ui.js';
import { mendikotGame } from './mendikot-ui.js';
import { challengeGame } from './challenge-ui.js';
import { mongooseGame } from './mongoose-ui.js';
import { rummyGame } from './rummy-ui.js';

export const GAMES = [gulamChorGame, badamSaatGame, mendikotGame, challengeGame, mongooseGame, rummyGame];
export const DEFAULT_GAME = GAMES[0];