// GameHost — the authoritative referee, modelled on delcard_games' GameHost.
//
// Transport-agnostic: anything implementing the Transport interface works
// (see test/fakebus.js for tests, src/net/trystero.js for the browser).
//
//   interface Transport {
//     send(msg, to?)            // to: peerId | peerId[] | omitted = broadcast
//     onMessage(cb) → unsub     // cb(msg, {peerId, userId})
//     onPeerJoin(cb) → unsub    // cb(peerId)
//     onPeerLeave(cb) → unsub   // cb(peerId)
//     ping(peerId) → Promise<ms>
//     close() → Promise
//   }
//
// Responsibilities (delcard protocol doc §Connection Lifecycle):
//  - JOIN → WELCOME (assign/restore playerId), LOBBY, STATE, HAND
//  - ACTION → validate via engine → REJECTED or broadcast STATE + HAND
//  - RESYNC → fresh STATE + HAND on sequence gaps
//  - heartbeat (room.ping) → connection dots, dead-peer detection
//  - disconnect → 60s seat grace → removal (lobby) or autopilot (in play)
//  - min-players check at grace expiry → early match end
//  - graceful migration: FULL_STATE to successor + MIGRATE_HOST broadcast
//  - demotion: hearing a newer HOST_CLAIM → hand over to GameClient

import * as GC from './gulamchor.js';
import { MSG, CONSTANTS, REASON_TEXT, newPlayerId, rttClass } from './protocol.js';
import { tVar } from './i18n.js';
import { cryptoRng, seededRng } from './cards.js';

/** SHA-256 hex — the commitment hash. WebCrypto is everywhere we run. */
async function sha256hex(s) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Private reconnect credential; only its one-way hash is put on the wire. */
function randomResumeToken() {
  const buf = new Uint8Array(24);
  globalThis.crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class GameHost {
  constructor({
    transport,
    roomId,
    hostName = 'Host',
    hostPlayerId = 'p000',
    engine = GC,
    state = null, // resume: full engine state (graceful migration / redeal)
    roster = null, // resume: plain object playerId → entry
    timings = {},
    handlers = {}, // {state, hand, lobby, toast, quality} — this host's own UI
    rng = null,
    resumeToken = null,
    initialElectionSeq = 0,
    initialSeq = 0,
  }) {
    this.transport = transport;
    this.engine = engine;
    this.roomId = roomId;
    this.hostPlayerId = hostPlayerId;
    this.handlers = handlers;
    this.rng = rng ?? cryptoRng();
    this.hostResumeToken = resumeToken;
    this.timings = {
      graceMs: CONSTANTS.RECONNECT_WINDOW_MS,
      pingMs: CONSTANTS.PING_INTERVAL_MS,
      idlePingMs: CONSTANTS.IDLE_PING_INTERVAL_MS,
      autopilotMs: CONSTANTS.AUTOPILOT_DELAY_MS,
      pingFailures: CONSTANTS.PING_FAILURES_BEFORE_DEAD,
      ...timings,
    };

    this.state = state ?? this.engine.setup([], this.engine.pagatOptions?.() ?? {});
    this.roster = new Map();
    this.nonces = new Map(); // playerId → private deal nonce (commit-reveal)
    // Promotion continues the predecessor's seq — clients drop STATE below
    // their lastSeq as stale, so a host starting at 0 would freeze them out.
    this.seq = initialSeq;
    this.electionSeq = initialElectionSeq;
    this.migrationIndex = 0;
    this.destroyed = false;
    this._joinQueue = Promise.resolve();
    this._credentialReady = Promise.resolve();
    /** set by app.js when this host must demote (heard a newer HOST_CLAIM) */
    this.onDemoted = null;

    if (roster) {
      for (const [pid, e] of Object.entries(roster)) {
        this.roster.set(pid, {
          playerId: pid,
          name: `Player ${pid.slice(1)}`,
          peerId: null,
          userId: null,
          connected: true,
          rtt: null,
          waiting: false,
          isHost: false,
          failCount: 0,
          graceTimer: null,
          joinOrder: 0,
          ...e,
          playerId: pid,
        });
      }
    } else {
      this.roster.set(hostPlayerId, this._mkEntry(hostPlayerId, hostName, {isHost: true}));
    }

    // Exactly one host marker — a transferred roster may still flag the
    // departed host, and the lobby renders a star per flagged entry.
    for (const [pid, e] of this.roster) e.isHost = pid === hostPlayerId;

    const me = this.roster.get(hostPlayerId);
    if (me) {
      if (!this.hostResumeToken) {
        this.hostResumeToken = randomResumeToken();
        me.resumeHash = null;
      }
      // The token stays in memory; only resumeHash is serialized or broadcast.
      me.resumeToken = this.hostResumeToken;
    }

    let maxN = 0;
    for (const pid of this.roster.keys()) {
      maxN = Math.max(maxN, Number(pid.slice(1)) || 0);
    }
    this._pidCounter = maxN;

    this._timers = new Set();
    this._unsubs = [];
    this._unsubs.push(
      transport.onMessage((msg, meta) => this._onMessage(msg, meta)),
      transport.onPeerJoin((peerId) => this._onPeerJoin(peerId)),
      transport.onPeerLeave((peerId) => this._onPeerLeave(peerId))
    );

    this._lastPhase = this.state.phase;
    this._lastLobbyJson = null;
    this._credentialReady = this._initResumeCredentials();
    this._scheduleHeartbeat();
    this._emitAll();
  }

  // ---------- roster plumbing ----------

  _mkEntry(playerId, name, extra = {}) {
    return {
      playerId,
      name: (name || '').toString().slice(0, 24) || `Player ${playerId.slice(1)}`,
      peerId: null,
      userId: null,
      connected: true,
      rtt: null,
      waiting: false,
      isHost: false,
      failCount: 0,
      graceTimer: null,
      joinOrder: this.roster.size,
      ...extra,
    };
  }

  async _initResumeCredentials() {
    const jobs = [];
    for (const e of this.roster.values()) {
      if (e.resumeToken && !e.resumeHash) {
        jobs.push(sha256hex(e.resumeToken).then((hash) => { e.resumeHash = hash; }));
      }
    }
    await Promise.all(jobs);
    if (!this.destroyed) this.broadcastLobby();
  }

  async _ensureResumeToken(entry, presented = null) {
    if (presented) entry.resumeToken = presented;
    if (!entry.resumeToken) {
      entry.resumeToken = randomResumeToken();
      entry.resumeHash = null;
    }
    if (!entry.resumeHash) entry.resumeHash = await sha256hex(entry.resumeToken);
    return entry.resumeToken;
  }

  async _resumeAllowed(entry, token) {
    if (!entry || typeof token !== 'string' || !token) return false;
    const expected = entry.resumeHash ??
      (entry.resumeToken ? await sha256hex(entry.resumeToken) : null);
    if (!expected) return false;
    entry.resumeHash = expected;
    return (await sha256hex(token)) === expected;
  }

  _newPlayerId() {
    this._pidCounter += 1;
    return newPlayerId(this._pidCounter);
  }

  _findByPeer(peerId) {
    for (const e of this.roster.values()) {
      if (e.peerId === peerId) return e;
    }
    return null;
  }

  _setTimeout(fn, ms) {
    const t = setTimeout(() => {
      this._timers.delete(t);
      fn();
    }, ms);
    this._timers.add(t);
    return t;
  }

  _clearGrace(entry) {
    if (entry.graceTimer) {
      clearTimeout(entry.graceTimer);
      this._timers.delete(entry.graceTimer);
      entry.graceTimer = null;
    }
  }

  _sendTo(peerId, msg) {
    if (!peerId) return;
    try {
      const p = this.transport.send(msg, peerId);
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* peer gone — heartbeat/grace will handle */
    }
  }

  _broadcast(msg) {
    try {
      const p = this.transport.send(msg);
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* transport gone */
    }
  }

  // ---------- inbound messages ----------

  _onMessage(msg, meta) {
    if (this.destroyed || !msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case MSG.JOIN:
        return this._onJoin(msg, meta).catch(() => {});
      case MSG.ACTION:
        return this._onAction(msg, meta);
      case MSG.RESYNC:
        return this._onResync(meta);
      case MSG.NONCE: {
        const entry = this._findByPeer(meta.peerId);
        if (entry && typeof msg.nonce === 'string' && msg.nonce) {
          this.nonces.set(entry.playerId, msg.nonce);
        }
        return undefined;
      }
      case MSG.CHAT: {
        const entry = this._findByPeer(meta.peerId);
        if (!entry) return undefined;
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 200) : '';
        if (!text) return undefined;
        this._broadcast({type: MSG.CHAT, pid: entry.playerId, text});
        this.handlers.chat?.({pid: entry.playerId, text});
        return undefined;
      }
      case MSG.LEAVE:
        return this._onLeave(meta);
      case MSG.HOST_CLAIM:
        return this._onHostClaim(msg, meta);
      default:
        return undefined;
    }
  }

  _onJoin(msg, meta) {
    // Serialize credential checks so two JOINs cannot bind one peer twice.
    const run = this._joinQueue.then(() => this._join(msg, meta));
    this._joinQueue = run.catch(() => {});
    return run;
  }

  async _join({playerName, resumePlayerId, resumeToken, spectator}, meta) {
    await this._credentialReady;
    if (this.destroyed) return;
    const {peerId, userId} = meta;
    const bound = this._findByPeer(peerId);
    let entry = null;

    if (resumePlayerId) {
      entry = this.roster.get(resumePlayerId) ?? null;
      if (
        !entry ||
        (bound && bound.playerId !== entry.playerId) ||
        !(await this._resumeAllowed(entry, resumeToken))
      ) {
        this._sendTo(peerId, {
          type: MSG.REJECTED,
          message: 'Resume credential rejected',
          code: 'resume',
        });
        return;
      }
      entry.resumeToken = resumeToken;
    } else if (bound) {
      // A repeated JOIN on the same transport is a retry, not a new seat.
      entry = bound;
    }

    if (entry) {
      await this._ensureResumeToken(entry, resumePlayerId ? resumeToken : null);
      entry.peerId = peerId;
      entry.userId = userId ?? null;
      if (playerName) entry.name = playerName.toString().slice(0, 24);
      entry.connected = true;
      entry.failCount = 0;
      this._clearGrace(entry);
      this._welcome(entry, peerId);
      this._sendTo(peerId, {type: MSG.STATE, state: this._view(), seq: this.seq});
      this._sendHand(peerId, entry.playerId);
      this.broadcastLobby();
      this._scheduleAutopilot();
      return;
    }

    // Spectators watch without consuming one of the finite seated slots.
    const isSpectator = spectator === true;
    const seatedCount = [...this.roster.values()].filter((e) => !e.spectator).length;
    const maxPlayers = this._maxPlayers();
    if (!isSpectator && seatedCount >= maxPlayers) {
      this._sendTo(peerId, {
        type: MSG.REJECTED,
        message: 'Table is full ({n} players)',
        code: 'full',
        params: {n: maxPlayers},
      });
      return;
    }
    const playerId = this._newPlayerId();
    entry = this._mkEntry(playerId, playerName);
    entry.peerId = peerId;
    entry.userId = userId ?? null;
    entry.spectator = isSpectator;
    entry.waiting = entry.spectator || this.state.phase === 'playing';
    this.roster.set(playerId, entry);
    await this._ensureResumeToken(entry);

    this._welcome(entry, peerId);
    this._sendTo(peerId, {type: MSG.STATE, state: this._view(), seq: this.seq});
    this.broadcastLobby();
    this.handlers.toast?.(tVar('{name} joined', {name: entry.name}));
    this._emitState();
  }

  _welcome(entry, peerId) {
    this._sendTo(peerId, {
      type: MSG.WELCOME,
      playerId: entry.playerId,
      gameId: this.engine.GAME_ID,
      hostPlayerId: this.hostPlayerId,
      resumeToken: entry.resumeToken,
    });
  }

  /** The host's own move (host UI calls this instead of sending itself ACTION). */
  hostApply(action) {
    if (this.destroyed) return {ok: false, reason: 'destroyed'};
    action = {...action, playerId: this.hostPlayerId};
    const res = this.engine.applyAction(this.state, action, {rng: this.rng});
    if (!res.ok) {
      this.handlers.toast?.(REASON_TEXT[res.reason] ?? `Action rejected (${res.reason})`);
      this.handlers.rejected?.(res);
      return res;
    }
    this._afterStateChange();
    return res;
  }

  _onAction({action}, meta) {
    const entry = this._findByPeer(meta.peerId);
    if (!entry) return;
    // Session identity wins over anything the client claims.
    action = {...action, playerId: entry.playerId};
    const res = this.engine.applyAction(this.state, action, {rng: this.rng});
    if (!res.ok) {
      this._sendTo(meta.peerId, {
        type: MSG.REJECTED,
        message: REASON_TEXT[res.reason] ?? `Action rejected (${res.reason})`,
        code: res.reason,
      });
      return;
    }
    this._afterStateChange();
  }

  _onResync(meta) {
    const entry = this._findByPeer(meta.peerId);
    if (!entry) return;
    // Resend at the current seq — incrementing here would make clients see a
    // phantom gap on the next broadcast and RESYNC forever.
    this._sendTo(meta.peerId, {type: MSG.STATE, state: this._view(), seq: this.seq});
    this._sendHand(meta.peerId, entry.playerId);
  }

  _onLeave(meta) {
    const entry = this._findByPeer(meta.peerId);
    if (!entry || entry.isHost) return;
    this._handlePeerLost(entry);
  }

  _onPeerJoin(peerId) {
    // Nothing to do until the peer sends JOIN (we bind on JOIN).
  }

  _onPeerLeave(peerId) {
    const entry = this._findByPeer(peerId);
    if (!entry || entry.isHost || !entry.connected) return;
    this._handlePeerLost(entry);
  }

  _handlePeerLost(entry) {
    entry.connected = false;
    entry.rtt = null;
    this._clearGrace(entry);
    entry.graceTimer = this._setTimeout(() => this._onGraceExpired(entry), this.timings.graceMs);
    this.broadcastLobby();
    this._scheduleAutopilot();
  }

  _onGraceExpired(entry) {
    entry.graceTimer = null;
    const inProgress = ['playing', 'roundOver', 'matchOver'].includes(this.state.phase);
    if (!inProgress || entry.waiting) {
      // Lobby or never seated: drop the seat entirely.
      this.roster.delete(entry.playerId);
      this.handlers.toast?.(tVar('{name} left', {name: entry.name}));
    }
    // In play: keep the seat — autopilot covers their turns and they can
    // resume with the same playerId if they come back.
    this.broadcastLobby();
    this._checkMinPlayers();
  }

  _pushEvent(ev) {
    this.state.events.push(ev);
    if (this.state.events.length > 16) this.state.events.splice(0, this.state.events.length - 16);
  }

  _checkMinPlayers() {
    if (this.state.phase !== 'playing') return;
    // A player inside their grace window may still return — only count a
    // seat as lost once its grace timer has actually expired (cleared
    // before this check runs), or one drop ends the match for everyone.
    const present = [...this.roster.values()].filter(
      (e) => (e.connected || e.graceTimer) && !e.waiting
    ).length;
    if (present < this._minPlayers()) {
      this.state.phase = 'matchOver';
      this.state.hiddenRevealed = true;
      this.state.winnerId = this._pickWinner();
      this._pushEvent({t: 'end', reason: 'players'});
      this.handlers.toast?.('Not enough connected players — match ended');
      this._afterStateChange();
    }
  }

  _pickWinner() {
    const high = (this.engine.scoreBest?.(this.state.options) ?? this.engine.SCORE_BEST) === 'high';
    let best = null;
    for (const p of this.state.players) {
      const s = this.state.scores[p] ?? 0;
      const b = best === null ? null : this.state.scores[best] ?? 0;
      if (b === null || (high ? s > b : s < b)) best = p;
    }
    return best;
  }

  // ---------- autopilot (delcard's scheduleAction pattern) ----------

  _scheduleAutopilot() {
    if (this._autopilotTimer) {
      clearTimeout(this._autopilotTimer);
      this._timers.delete(this._autopilotTimer);
      this._autopilotTimer = null;
    }
    if (this.state.phase !== 'playing') return;
    const entry = this.roster.get(this.state.turnPlayerId);
    if (!entry || entry.connected) return;
    this._autopilotTimer = this._setTimeout(() => this._runAutopilot(), this.timings.autopilotMs);
  }

  _runAutopilot() {
    this._autopilotTimer = null;
    if (this.state.phase !== 'playing') return;
    const pid = this.state.turnPlayerId;
    const entry = this.roster.get(pid);
    if (!entry || entry.connected) return;
    const actions = this.engine.getValidActions(this.state, pid, {rng: this.rng});
    if (!actions.length) return;
    const selected = actions[Math.floor(this.rng() * actions.length)];
    const a = {...selected, playerId: pid};
    const res = this.engine.applyAction(this.state, a, {rng: this.rng});
    if (res.ok) {
      const key =
        a.type === 'PASS'
          ? '{name} is away — auto-passed'
          : a.type === 'DRAW'
            ? '{name} is away — auto-drew'
            : a.type === 'CHALLENGE'
              ? '{name} is away — auto-called'
              : '{name} is away — auto-moved';
      this.handlers.toast?.(tVar(key, {name: entry.name}));
      this._afterStateChange();
    }
  }

  // ---------- heartbeat (PING/PONG replaced by room.ping) ----------

  /** Self-rescheduling probe: fast while a round runs, slow while the table
   *  idles, so an idle phone is not woken by the radio every 5s. */
  _scheduleHeartbeat() {
    if (this.destroyed || this._hbTimer != null) return;
    const delay =
      this.state.phase === 'playing' ? this.timings.pingMs : this.timings.idlePingMs;
    this._hbTimer = this._setTimeout(() => {
      this._hbTimer = null;
      this._heartbeat();
    }, delay);
  }

  /** Re-time the probe after a phase flip (lobby → play wants fast liveness). */
  _resetHeartbeat() {
    if (this._hbTimer != null) {
      clearTimeout(this._hbTimer);
      this._timers.delete(this._hbTimer);
      this._hbTimer = null;
    }
    this._scheduleHeartbeat();
  }

  async _heartbeat() {
    if (this.destroyed) return;
    for (const entry of this.roster.values()) {
      if (entry.isHost || !entry.connected || !entry.peerId) continue;
      try {
        entry.rtt = await this.transport.ping(entry.peerId);
        entry.failCount = 0;
      } catch {
        entry.rtt = null;
        entry.failCount += 1;
        if (entry.failCount >= this.timings.pingFailures) this._handlePeerLost(entry);
      }
    }
    if (!this.destroyed) {
      this.broadcastLobby();
      this._scheduleHeartbeat();
    }
  }

  // ---------- outbound state ----------

  _afterStateChange() {
    if (this.destroyed) return;
    if (this.state.phase !== this._lastPhase) {
      this._lastPhase = this.state.phase;
      this._resetHeartbeat();
    }
    this.seq += 1;
    const view = this._view();
    this._broadcast({type: MSG.STATE, state: view, seq: this.seq});
    this._sendHandsToAll();
    this.handlers.state?.(view, this.seq);
    this.handlers.hand?.(
      this.engine.handOf(this.state, this.hostPlayerId),
      this.engine.windowOf?.(this.state, this.hostPlayerId) ?? null,
      this.seq
    );
    this._scheduleAutopilot();
  }

  _sendHandsToAll() {
    for (const e of this.roster.values()) {
      if (e.peerId && e.connected && this.state.players.includes(e.playerId)) {
        this._sendHand(e.peerId, e.playerId);
      }
    }
  }

  _sendHand(peerId, playerId) {
    const entry = this.roster.get(playerId);
    if (
      !entry ||
      entry.spectator ||
      !entry.connected ||
      entry.peerId !== peerId ||
      !this.state.players.includes(playerId)
    ) return;
    this._sendTo(peerId, {
      type: MSG.HAND,
      cards: this.engine.handOf(this.state, playerId),
      // Private slap decision (Gulam Chor); undefined for games without one.
      window: this.engine.windowOf?.(this.state, playerId) ?? null,
      seq: this.seq,
    });
  }

  broadcastLobby() {
    if (this.destroyed) return;
    const players = [...this.roster.values()]
      .sort((a, b) => a.joinOrder - b.joinOrder)
      .map((e) => ({
        playerId: e.playerId,
        name: e.name,
        peerId: e.peerId,
        connected: e.connected,
        rttClass: rttClass(e.rtt),
        waiting: e.waiting,
        spectator: e.spectator === true,
        isHost: e.isHost,
        resumeHash: e.resumeHash ?? null,
        score: this.state.scores[e.playerId] ?? 0,
      }));
    const payload = {
      type: MSG.LOBBY,
      players,
      options: {...this.state.options},
      hostPlayerId: this.hostPlayerId,
      roomId: this.roomId,
      phase: this.state.phase,
    };
    // Byte-stable payloads skip the wire: an unchanged lobby costs nothing.
    const json = JSON.stringify(payload);
    if (json === this._lastLobbyJson) return;
    this._lastLobbyJson = json;
    this._broadcast(payload);
    this.handlers.lobby?.(payload);
  }

  _emitState() {
    this.handlers.state?.(this._view(), this.seq);
    this.handlers.hand?.(
      this.engine.handOf(this.state, this.hostPlayerId),
      this.engine.windowOf?.(this.state, this.hostPlayerId) ?? null,
      this.seq
    );
  }

  _emitAll() {
    this.broadcastLobby();
    this._emitState();
  }

  // ---------- host UI controls ----------

  /** Seats = everyone connected or holding a grace-window seat (they may
   *  return); includes players who joined mid-round and were waiting. */
  _seats(reset = false) {
    const seats = [...this.roster.values()]
      .filter((e) => (e.connected || e.graceTimer) && !e.spectator)
      .map((e) => e.playerId);
    return !reset && this.engine.participants
      ? this.engine.participants(this.state, seats)
      : seats;
  }

  /** publicView plus the commit-reveal fields: the commitment hash rides
   *  every STATE while a round runs, the seed itself only when it ends. */
  _view() {
    const v = this.engine.publicView(this.state);
    if (this.state.dealCommit) v.dealCommit = this.state.dealCommit;
    if (v.phase === 'roundOver' || v.phase === 'matchOver') v.dealSeed = this.state.dealSeed ?? null;
    return v;
  }

  /** Commit-reveal deal: seed = hash of every seat's nonce (+ round), so no
   *  single device — host included — can steer it; committed as a hash here,
   *  revealed at round end for clients to re-verify their hand (verify.js). */
  async _deal() {
    if (this._dealing) return;
    this._dealing = true;
    try {
      const parts = this.state.players.map((p) => this.nonces.get(p) ?? '');
      const seed = await sha256hex(`${parts.join('|')}|r${this.state.round + 1}|${this.engine.GAME_ID}`);
      this.state.dealSeed = seed;
      this.state.dealCommit = (await sha256hex(`${seed}|r${this.state.round + 1}`)).slice(0, 16);
      this.engine.startRound(this.state, {rng: seededRng(parseInt(seed.slice(0, 8), 16))});
    } finally {
      this._dealing = false;
    }
  }

  /** Chat as the host: relayed to the table like any player's message. */
  sendChat(text) {
    const t = String(text ?? '').trim().slice(0, 200);
    if (!t) return;
    this._broadcast({type: MSG.CHAT, pid: this.hostPlayerId, text: t});
    this.handlers.chat?.({pid: this.hostPlayerId, text: t});
  }

  async startGame() {
    await this._credentialReady;
    await this._joinQueue;
    const seats = this._seats(true);
    const minPlayers = this._minPlayers();
    if (seats.length < minPlayers) {
      this.handlers.toast?.(
        tVar('Need at least {n} players', {n: minPlayers})
      );
      return false;
    }
    const dealError = this.engine.validateDeal?.(seats, this.state.options);
    if (dealError) {
      this.handlers.toast?.(dealError);
      return false;
    }
    this.state = this.engine.setup(seats, this.state.options);
    try {
      await this._deal();
    } catch (e) {
      this.handlers.toast?.(e.message);
      return false;
    }
    for (const e of this.roster.values()) if (!e.spectator) e.waiting = false;
    this._afterStateChange();
    return true;
  }

  async nextRound() {
    if (this.state.phase !== 'roundOver') return false;
    await this._credentialReady;
    await this._joinQueue;
    const seats = this._seats();
    const minPlayers = this._minPlayers();
    if (seats.length < minPlayers) {
      this.handlers.toast?.(
        tVar('Need at least {n} players', {n: minPlayers})
      );
      return false;
    }
    const dealError = this.engine.validateDeal?.(seats, this.state.options);
    if (dealError) {
      this.handlers.toast?.(dealError);
      return false;
    }
    this.state.players = seats;
    for (const p of seats) this.state.scores[p] ??= 0;
    // A voided deal (Badam Saat deadlock) redeals the same round number:
    // startRound re-increments, so step back first.
    if (this.state.voided) this.state.round -= 1;
    try {
      await this._deal();
    } catch (e) {
      this.handlers.toast?.(e.message);
      return false;
    }
    for (const e of this.roster.values()) if (!e.spectator) e.waiting = false;
    this._afterStateChange();
    return true;
  }

  playAgain() {
    if (this.state.phase !== 'matchOver') return false;
    // Same seat filter as startGame/nextRound: a disconnected player without
    // a grace seat must not be dealt into the fresh match.
    const seats = this._seats(true);
    this.state = this.engine.setup(seats, this.state.options);
    for (const e of this.roster.values()) if (!e.spectator) e.waiting = false;
    // Must go through _afterStateChange: followers render from STATE, and a
    // LOBBY-only push leaves them frozen on the finished match's screen.
    this._afterStateChange();
    return true;
  }

  _minPlayers() {
    return this.engine.minPlayers?.(this.state.options) ?? this.engine.MIN_PLAYERS;
  }

  _maxPlayers() {
    return this.engine.maxPlayers?.(this.state.options) ?? this.engine.MAX_PLAYERS;
  }

  setOption(key, value) {
    if (!this.engine.OPTIONS_SCHEMA.some((o) => o.key === key)) return;
    const next = String(value);
    if (key === 'ruleset') {
      const profile = next === 'pagat' && this.engine.pagatOptions
        ? this.engine.pagatOptions()
        : this.engine.defaultOptions();
      this.state.options = {...profile, ruleset: next};
    } else {
      this.state.options[key] = next;
    }
    this.broadcastLobby();
  }

  // ---------- migration ----------

  /** Graceful handoff: transfer FULL_STATE to the elected successor, then leave. */
  async migrateAway() {
    const candidates = [...this.roster.values()]
      .filter((e) => !e.isHost && e.connected && !e.spectator && !e.waiting)
      .sort((a, b) => a.playerId.localeCompare(b.playerId));

    // Stop reacting to inbound messages (e.g. the successor's HOST_CLAIM)
    // while the handoff is in flight.
    this.destroyed = true;

    if (!candidates.length) {
      this._broadcast({type: MSG.HOST_GONE, message: 'Host closed the table'});
      await this.shutdown();
      return;
    }

    const successor = candidates[0];
    this.migrationIndex += 1;
    this.electionSeq += 1;
    this._sendTo(successor.peerId, {
      type: MSG.FULL_STATE,
      state: structuredClone(this.state),
      roster: this._serializeRoster(),
      electionSeq: this.electionSeq,
    });
    this._broadcast({
      type: MSG.MIGRATE_HOST,
      successorPlayerId: successor.playerId,
      migrationIndex: this.migrationIndex,
    });

    const me = this.roster.get(this.hostPlayerId);
    if (me) me.connected = false;
    // Give targeted sends a tick to flush before closing.
    await new Promise((r) => setTimeout(r, 50));
    await this.shutdown();
  }

  _serializeRoster() {
    const out = {};
    for (const [pid, e] of this.roster) {
      out[pid] = {
        playerId: pid,
        name: e.name,
        peerId: e.peerId,
        userId: e.userId,
        connected: e.isHost ? false : e.connected,
        rtt: null,
        waiting: e.waiting,
        spectator: e.spectator === true,
        isHost: e.isHost,
        resumeHash: e.resumeHash ?? null,
        joinOrder: e.joinOrder,
      };
    }
    return out;
  }

  /** Broadcast our authority (used after promotion). */
  announce() {
    this._broadcast({
      type: MSG.HOST_CLAIM,
      hostPlayerId: this.hostPlayerId,
      electionSeq: this.electionSeq,
    });
    this.broadcastLobby();
    this._afterStateChange();
  }

  /** Heard a newer HOST_CLAIM from another peer → stop being host. */
  _onHostClaim(msg, meta) {
    if (msg.hostPlayerId === this.hostPlayerId) return;
    if ((msg.electionSeq ?? 0) <= this.electionSeq) return; // stale
    const claimed = this.roster.get(msg.hostPlayerId);
    if (
      !claimed ||
      claimed.spectator ||
      claimed.waiting ||
      !claimed.connected ||
      claimed.peerId !== meta.peerId
    ) return;
    const candidates = [...this.roster.values()]
      .filter((e) => !e.isHost && e.connected && !e.spectator && !e.waiting)
      .sort((a, b) => a.playerId.localeCompare(b.playerId));
    if (candidates[0]?.playerId !== msg.hostPlayerId) return;
    this.electionSeq = msg.electionSeq;
    if (typeof this.onDemoted === 'function') {
      const me = this.roster.get(this.hostPlayerId);
      this.destroyed = true;
      this._clearAllTimers();
      // Detach listeners but KEEP the transport: the replacement client, or a
      // future host, continues on it.
      for (const unsub of this._unsubs) {
        try {
          unsub();
        } catch {
          /* already gone */
        }
      }
      this._unsubs = [];
      this.onDemoted({
        transport: this.transport,
        roomId: this.roomId,
        newHostPeerId: meta.peerId,
        newHostPlayerId: msg.hostPlayerId,
        resumePlayerId: this.hostPlayerId,
        resumeToken: this.hostResumeToken,
        name: me?.name ?? 'Host',
      });
    }
  }

  _clearAllTimers() {
    clearTimeout(this._hbTimer);
    this._hbTimer = null;
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    this._autopilotTimer = null;
  }

  async shutdown() {
    if (this._shutdownDone) return;
    this._shutdownDone = true;
    this.destroyed = true;
    this._clearAllTimers();
    for (const unsub of this._unsubs) {
      try {
        unsub();
      } catch {
        /* already gone */
      }
    }
    this._unsubs = [];
    try {
      await this.transport.close();
    } catch {
      /* already closed */
    }
  }
}