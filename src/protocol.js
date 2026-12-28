// Wire protocol — message types and constants.
//
// Modelled on delcard_games' docs/protocol.md, adapted to Trystero's mesh
// transport. Mapping (see PLAN.md):
//   PeerJS DataConnection  → Trystero room + single 'net' action channel
//   PING/PONG heartbeat    → Trystero room.ping() (RTT over the data channel)
//   migration peer-ID race → deterministic election (lowest playerId wins);
//                            Trystero userIds are self-certifying and cannot
//                            be "claimed", so the race is replaced by a
//                            sorted-candidate election + HOST_CLAIM broadcast.
//
// Topology stays star-logical like delcard: clients send JOIN/ACTION/RESYNC to
// the host; the host broadcasts STATE and sends targeted HAND messages. The
// Trystero mesh underneath means every pair of peers is also directly
// connected, which makes elections and old-host demotion cheap. Resume uses
// a random private token in targeted WELCOME messages; LOBBY and transferred
// rosters carry only its one-way hash. Host-originated messages are checked
// against the current host peer after WELCOME.

export const MSG = {
  // client → host
  JOIN: 'JOIN', // {playerName, resumePlayerId?, resumeToken?}
  ACTION: 'ACTION', // {action}
  RESYNC: 'RESYNC',
  LEAVE: 'LEAVE',
  NONCE: 'NONCE', // {nonce} - private deal randomness, fed to the seed hash
  CHAT: 'CHAT', // {text} - table chat; host relays {pid, text} to everyone

  // host → client
  WELCOME: 'WELCOME', // {playerId, gameId, hostPlayerId, resumeToken} — targeted only
  LOBBY: 'LOBBY', // {players, options, hostPlayerId, roomId, phase}; players include resumeHash
  STATE: 'STATE', // {state: publicView, seq}
  HAND: 'HAND', // {cards, seq} — targeted, never broadcast
  REJECTED: 'REJECTED', // {message, code}
  MIGRATE_HOST: 'MIGRATE_HOST', // {successorPlayerId, migrationIndex}
  HOST_CLAIM: 'HOST_CLAIM', // {hostPlayerId, electionSeq}
  HOST_GONE: 'HOST_GONE', // {message}
  FULL_STATE: 'FULL_STATE', // {state, roster, electionSeq}; roster has resumeHash, never resumeToken
};

export const CONSTANTS = {
  // delcard constants kept where they still apply
  RETRY_BACKOFF_MS: [1000, 2000, 4000, 8000, 12000, 20000],
  MAX_RETRIES: 6,
  RECONNECT_WINDOW_MS: 60_000, // seat-hold grace after a disconnect
  MIGRATION_RACE_TIMEOUT_MS: 5_000, // fallback if a announced successor never claims
  // Trystero-native replacements
  PING_INTERVAL_MS: 5_000, // was: client PING every 5s, PONG timeout 12s
  IDLE_PING_INTERVAL_MS: 20_000, // lobby / round-over: let the phone radio sleep
  PING_FAILURES_BEFORE_DEAD: 2, // 2 missed pings (~10s) ≈ delcard's 12s PONG timeout
  // delcard's scheduleAction pattern, applied to absent players
  AUTOPILOT_DELAY_MS: 5_000, // auto-draw for a disconnected player on their turn
};

// Room codes: delcard's charset (A–Z minus I,O plus 2–9 — unambiguous aloud).
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Canonical room-code input shared by manual joins and invite links. */
export function normalizeRoomCode(value) {
  const code = String(value ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{4}$/.test(code) ? code : null;
}

function randomFrom(charset, len) {
  const buf = new Uint8Array(len);
  globalThis.crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < len; i++) out += charset[buf[i] % charset.length];
  return out;
}

export const genCode = (len = 4) => randomFrom(CODE_CHARS, len);
export const genPassword = (len = 8) => randomFrom(CODE_CHARS, len);

/** RTT → connection-dot class (0 no ping, 1 good, 2 mid, 3 bad). Quantising
 *  here keeps LOBBY payloads byte-stable, so an unchanged lobby is never
 *  re-broadcast — every re-send costs a mobile radio wake-up. */
export const rttClass = (ms) => (ms == null ? 0 : ms < 100 ? 1 : ms < 250 ? 2 : 3);

/** Sequential, zero-padded seat IDs so lexicographic order == numeric order
 *  (deterministic host election). Host is always p000. */
export function newPlayerId(n) {
  return `p${String(n).padStart(3, '0')}`;
}

export const REASON_TEXT = {
  'not-your-turn': 'Not your turn',
  'bad-target': 'Draw from the player on your right',
  'bad-index': 'Invalid pick',
  'unknown-action': 'Unknown action',
  'round-not-active': 'Round is not in progress',
  'no-active-target': 'No one left to draw from',
  'must-play': 'You have a card that fits — you must play it',
  'bad-card': 'That card does not fit the table',
  'last-card': 'A discard must leave a card — declare or choose another meld',
  'window-open': 'Resolve the drawn card first — slap or keep',
  'no-window': 'Nothing to keep',
  'no-pair': 'No pair of that rank in your hand',
  'auto-pairing': 'This table pairs automatically',
  'bad-cards': 'Those cards are not in your hand',
  'no-claim': 'Nothing to challenge — no claim on the table',
  'final-pending': 'Resolve the final claim — challenge or accept',
  'same-card': 'You cannot discard the card just drawn from the open pile',
  'bad-rank': 'Choose a valid claim rank',
  'illegal-play': 'That card cannot go there',
};