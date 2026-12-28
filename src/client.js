// GameClient — player-side connection, modelled on delcard_games' GameClient.
//
// Lifecycle (delcard protocol doc):
//  - JOIN (broadcast until the host answers, then targeted) with exponential
//    backoff [1,2,4,8,12,20]s × 6 attempts
//  - WELCOME assigns/restores playerId; LOBBY/STATE/HAND follow
//  - STATE carries a seq; a gap → RESYNC
//  - heartbeat via transport.ping() (control ping/pong on the net action);
//    2 missed pings (~10s) ≈ delcard's 12s PONG timeout → host considered dead
//  - host death → deterministic election: lowest playerId among reachable,
//    seated players wins. Winner promotes to GameHost on the same transport;
//    losers re-JOIN the winner with their resumePlayerId.
//  - promotion mid-round: hidden hands are unrecoverable (the host's memory
//    died with it) → the round is VOIDED and redealt. Lobby/roundOver/
//    matchOver states are reconstructible from the public view + scores.
//  - a newer HOST_CLAIM heard by an old host demotes it (see GameHost).

import * as GC from './gulamchor.js';
import { GameHost } from './host.js';
import { MSG, CONSTANTS } from './protocol.js';
import { cryptoRng } from './cards.js';
import { verifyDeal } from './verify.js';
import { tVar } from './i18n.js';

export class GameClient {
  constructor({transport, roomId, name, resumePlayerId = null, resumeToken = null, timings = {}, handlers = {}, engine = GC, spectator = false}) {
    this.transport = transport;
    this.engine = engine;
    this.roomId = roomId;
    this.name = name;
    this.spectator = spectator;
    this.playerId = resumePlayerId;
    this.resumeToken = resumeToken;
    this.hostPlayerId = null;
    this.hostPeerId = null;
    this.handlers = handlers; // {state,hand,lobby,toast,quality,welcome,hostGone,promoted,rejected,giveUp}
    this.rng = cryptoRng();
    this.timings = {
      pingMs: CONSTANTS.PING_INTERVAL_MS,
      idlePingMs: CONSTANTS.IDLE_PING_INTERVAL_MS,
      pingFailures: CONSTANTS.PING_FAILURES_BEFORE_DEAD,
      retryBackoff: CONSTANTS.RETRY_BACKOFF_MS,
      maxRetries: CONSTANTS.MAX_RETRIES,
      migrationRaceTimeoutMs: CONSTANTS.MIGRATION_RACE_TIMEOUT_MS,
      ...timings,
    };

    this.lastSeq = 0;
    this.lastState = null;
    this.lobby = null;
    this.pendingLobby = null;
    this.myHand = null;
    this.commitRound = null; // round whose deal commitment we track
    this.dealHand = null; // snapshot of the fresh hand at the deal
    this.canVerify = false; // seated at the deal; mid-round joiners cannot
    this._pendingHand = null; // HAND that beat its STATE on the p2p path
    this.sawPreDeal = false;
    this.dealCheck = null;
    this.electionSeq = 0;
    this.peerView = new Set();
    this.joinAttempts = 0;
    this.pingFailures = 0;
    this.electing = false;
    this.destroyed = false;
    this._gotWelcome = false;
    /** set after promotion — the authoritative host instance */
    this.host = null;

    this._timers = new Set();
    this._unsubs = [];
    this._unsubs.push(
      transport.onMessage((msg, meta) => this._onMessage(msg, meta)),
      transport.onPeerJoin((peerId) => {
        this.peerView.add(peerId);
      }),
      transport.onPeerLeave((peerId) => {
        this.peerView.delete(peerId);
        if (peerId === this.hostPeerId) this._onHostLost();
      })
    );

    this._lastPhase = null;
    this._scheduleHeartbeat();
    this._tryJoin();
  }

  // ---------- timers / sends ----------

  _setTimeout(fn, ms) {
    const t = setTimeout(() => {
      this._timers.delete(t);
      fn();
    }, ms);
    this._timers.add(t);
    return t;
  }

  _clearTimer(name) {
    const t = this[name];
    if (t != null) {
      clearTimeout(t);
      this._timers.delete(t);
      this[name] = null;
    }
  }

  /** Idle-aware probe cadence — mirrors GameHost so both sides sleep together. */
  _scheduleHeartbeat() {
    if (this.destroyed || this._hbTimer != null) return;
    const playing = this.lastState?.phase === 'playing';
    const delay = playing ? this.timings.pingMs : this.timings.idlePingMs;
    this._hbTimer = this._setTimeout(() => {
      this._hbTimer = null;
      this._heartbeat();
    }, delay);
  }

  _resetHeartbeat() {
    this._clearTimer('_hbTimer');
    this._scheduleHeartbeat();
  }

  _safeSend(msg, to) {
    try {
      const p = this.transport.send(msg, to);
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* peer gone — retry loop or election will handle */
    }
  }

  // ---------- joining ----------

  _tryJoin() {
    if (this.destroyed || this._gotWelcome) return;
    const msg = {type: MSG.JOIN, playerName: this.name};
    if (this.playerId) {
      msg.resumePlayerId = this.playerId;
      if (this.resumeToken) msg.resumeToken = this.resumeToken;
    }
    if (this.spectator) msg.spectator = true;
    // Target the known host; before WELCOME, broadcast (only a host replies).
    this._safeSend(msg, this.hostPeerId ?? undefined);

    if (this.joinAttempts >= this.timings.maxRetries) {
      this._onJoinExhausted();
      return;
    }
    const delay =
      this.timings.retryBackoff[Math.min(this.joinAttempts, this.timings.retryBackoff.length - 1)];
    this.joinAttempts += 1;
    this._clearTimer('_joinTimer');
    this._joinTimer = this._setTimeout(() => this._tryJoin(), delay);
  }

  _onJoinExhausted() {
    if (this.destroyed) return;
    // Alone in the room and I hold a seat from a previous life (host reload):
    // rebuild the table. Otherwise surface the failure and stop.
    if (this.playerId && this.peerView.size === 0 && !this.lobby) {
      this._promoteToHost({fresh: true});
      return;
    }
    this.handlers.toast?.('Cannot reach the table');
    this.handlers.giveUp?.();
  }

  // ---------- inbound ----------

  _isFromHost(meta) {
    return Boolean(this.hostPeerId) && meta.peerId === this.hostPeerId;
  }

  _onMessage(msg, meta) {
    if (this.destroyed || !msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case MSG.WELCOME:
        return this._onWelcome(msg, meta);
      case MSG.LOBBY:
        if (!this._isFromHost(meta)) return;
        return this._onLobby(msg);
      case MSG.STATE:
        if (!this._isFromHost(meta)) return;
        return this._onState(msg);
      case MSG.HAND:
        if (!this._isFromHost(meta)) return;
        // Drop stale hands: a HAND with an older seq than the last STATE
        // was superseded (dual-path delivery can reorder them).
        if (typeof msg.seq === 'number' && msg.seq < this.lastSeq) return;
        this.myHand = msg.cards;
        // A targeted HAND can beat its STATE on the p2p path. Buffer it and
        // let _onState adopt it only when the STATE of the same seq lands —
        // snapshotting on seq alone would accept a mid-round hand if the
        // deal STATE was dropped.
        if (typeof msg.seq === 'number' && msg.seq > this.lastSeq) {
          this._pendingHand = {seq: msg.seq, cards: msg.cards.slice()};
        } else {
          this._pendingHand = null;
          if (this.canVerify && this.dealHand == null && this.lastState?.phase === 'playing') {
            this.dealHand = msg.cards.slice();
          }
        }
        this.handlers.hand?.(msg.cards, msg.window ?? null, msg.seq);
        return;
      case MSG.CHAT:
        if (!this._isFromHost(meta)) return;
        this.handlers.chat?.({pid: msg.pid, text: msg.text});
        return;
      case MSG.REJECTED:
        if (!this._isFromHost(meta)) return;
        return this._onRejected(msg);
      case MSG.FULL_STATE:
        return this._onFullState(msg, meta);
      case MSG.MIGRATE_HOST:
        return this._onMigrateHost(msg, meta);
      case MSG.HOST_CLAIM:
        return this._onHostClaim(msg, meta);
      case MSG.HOST_GONE:
        if (!this._isFromHost(meta)) return;
        this.handlers.hostGone?.(msg.message);
        return;
      default:
        return;
    }
  }

  _onRejected(msg) {
    if (msg.code === 'resume') {
      // A missing/expired credential must never disclose the old seat. Start
      // a fresh join instead of repeatedly trying the same identity.
      this.playerId = null;
      this.resumeToken = null;
      this.hostPlayerId = null;
      this.hostPeerId = null;
      this._gotWelcome = false;
      this.joinAttempts = 0;
      this._clearTimer('_joinTimer');
      this._tryJoin();
    }
    this.handlers.toast?.(msg.params ? tVar(msg.message, msg.params) : msg.message);
    this.handlers.rejected?.(msg);
  }

  _onWelcome(msg, meta) {
    if (this.playerId && msg.playerId !== this.playerId) return;
    this._gotWelcome = true;
    this.playerId = msg.playerId;
    if (msg.resumeToken) this.resumeToken = msg.resumeToken;
    this.hostPlayerId = msg.hostPlayerId;
    this.hostPeerId = meta.peerId;
    // Private deal randomness for commit-reveal: only the host ever sees it.
    this._safeSend(
      {
        type: MSG.NONCE,
        nonce: [...globalThis.crypto.getRandomValues(new Uint8Array(16))]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(''),
      },
      this.hostPeerId
    );
    this.pingFailures = 0;
    this.electing = false;
    this.joinAttempts = 0;
    this._clearTimer('_joinTimer');
    this._clearTimer('_fallbackTimer');
    this.handlers.welcome?.(msg);
    if (this.pendingLobby) {
      const l = this.pendingLobby;
      this.pendingLobby = null;
      this._onLobby(l);
    }
  }

  /** Table chat: the host relays it to every seat at the table. */
  sendChat(text) {
    const t = String(text ?? '').trim().slice(0, 200);
    if (!t || !this.hostPeerId) return;
    this._safeSend({type: MSG.CHAT, text: t}, this.hostPeerId);
  }

  _onLobby(msg) {
    if (!this.playerId) {
      this.pendingLobby = msg; // wait for WELCOME to know who we are
      return;
    }
    this.lobby = msg;
    this.handlers.lobby?.(msg);
  }

  _onState(msg) {
    if (msg.seq < this.lastSeq) return; // stale
    if (this.lastSeq && msg.seq > this.lastSeq + 1) {
      // Sequence gap → ask for a full resync (delcard RESYNC).
      this._safeSend({type: MSG.RESYNC}, this.hostPeerId);
    }
    const phase = msg.state.phase;
    if (phase !== this._lastPhase) {
      this._lastPhase = phase;
      this._resetHeartbeat();
    }
    // Commit-reveal bookkeeping: a fresh commitment means a fresh deal.
    // Snapshot the HAND that follows it, but only for players who were present
    // before the deal — a mid-round joiner never saw their fresh hand.
    if (msg.state.dealCommit && phase === 'playing') {
      if (this.commitRound !== msg.state.round) {
        this.commitRound = msg.state.round;
        this.dealHand = null;
        this.canVerify = this.sawPreDeal;
        // A HAND that arrived ahead of this STATE (same seq) is the deal hand.
        if (this._pendingHand?.seq === msg.seq) {
          this.dealHand = this._pendingHand.cards;
          this._pendingHand = null;
        }
      }
    }
    if (phase !== 'playing') this.sawPreDeal = true;
    this.lastSeq = msg.seq;
    this.lastState = msg.state;
    this.handlers.state?.(msg.state, msg.seq);
    // A revealed seed lets this device re-derive its own hand: if the deal
    // does not reproduce, the host dealt something other than the commit.
    if (msg.state.dealSeed) {
      this.dealCheck =
        this.dealHand != null
          ? verifyDeal({
              gameId: msg.state.activeGameId,
              seedHex: msg.state.dealSeed,
              round: msg.state.round,
              dealerIdx: msg.state.dealerIdx,
              players: msg.state.players,
              options: msg.state.options,
              seatingDraw: msg.state.seatingDraw,
              seatingContext: msg.state.seatingContext,
              playerId: this.playerId,
              hand: this.dealHand,
              hiddenCard: msg.state.hiddenCard,
            })
          : null;
      this.handlers.dealCheck?.(this.dealCheck);
    } else if (this.dealCheck !== null) {
      this.dealCheck = null;
      this.handlers.dealCheck?.(null);
    }
  }

  /** Graceful handoff: the old host transferred its complete state to us. */
  _onFullState(msg, meta) {
    if (this.destroyed || this.host || !this._isFromHost(meta)) return;
    if (!msg.state || typeof msg.state !== 'object' || !msg.roster || typeof msg.roster !== 'object') return;
    this._promoteToHost({transferred: msg});
  }

  _onMigrateHost(msg, meta) {
    if (this.destroyed || this.host || !this._isFromHost(meta)) return;
    // Graceful handoff announced; the successor should claim shortly.
    // The claim (HOST_CLAIM) is broadcast before MIGRATE_HOST on the same
    // channel, so a healthy successor has already been adopted by the time
    // we get here — no fallback election may run, or we usurp the table.
    if (msg.successorPlayerId === this.hostPlayerId) return;
    const entry = this.lobby?.players.find((p) => p.playerId === msg.successorPlayerId);
    if (!entry?.peerId || entry.spectator || entry.waiting) return;
    this._retarget(entry);
    this._clearTimer('_fallbackTimer');
    this._fallbackTimer = this._setTimeout(() => {
      this._fallbackTimer = null;
      this._startElection();
    }, this.timings.migrationRaceTimeoutMs);
  }

  _onHostClaim(msg, meta) {
    if (this.destroyed || this.host) return;
    const claimed = this.lobby?.players.find((p) => p.playerId === msg.hostPlayerId);
    if (!claimed || claimed.peerId !== meta.peerId || claimed.spectator || claimed.waiting) return;
    if (this._electionCandidates()[0]?.playerId !== msg.hostPlayerId) return;
    const seq = msg.electionSeq ?? 0;
    const better =
      seq > this.electionSeq ||
      (seq === this.electionSeq && msg.hostPlayerId < (this.hostPlayerId ?? ''));
    if (!better) return; // stale or lost the tie-break
    this.electionSeq = seq;
    this.hostPlayerId = msg.hostPlayerId;
    this.hostPeerId = meta.peerId;
    this.pingFailures = 0;
    this.electing = false;
    this._clearTimer('_fallbackTimer');
    // Re-JOIN so the new host binds our peerId and resends state + hand.
    this._gotWelcome = false;
    this.joinAttempts = 0;
    this._clearTimer('_joinTimer');
    this._tryJoin();
  }

  // ---------- heartbeat & election ----------

  async _heartbeat() {
    if (this.destroyed) return;
    if (!this.hostPeerId) {
      // No host yet (still joining): keep the probe alive or liveness dies.
      this._scheduleHeartbeat();
      return;
    }
    try {
      const rtt = await this.transport.ping(this.hostPeerId);
      this.pingFailures = 0;
      this.handlers.quality?.(rtt);
    } catch {
      this.pingFailures += 1;
      this.handlers.quality?.(null);
      if (this.pingFailures >= this.timings.pingFailures) this._startElection();
    }
    this._scheduleHeartbeat();
  }

  _onHostLost() {
    if (this.destroyed || this.electing || this.host) return;
    this._startElection();
  }

  _electionCandidates() {
    const lobbyPlayers = this.lobby?.players ?? [];
    const candidates = [];
    for (const p of lobbyPlayers) {
      if (p.playerId === this.hostPlayerId || p.spectator || p.waiting) continue;
      const reachable = p.peerId ? this.peerView.has(p.peerId) : false;
      if (reachable || p.playerId === this.playerId) candidates.push(p);
    }
    const me = lobbyPlayers.find((p) => p.playerId === this.playerId);
    if (me && !me.spectator && !me.waiting && !candidates.some((c) => c.playerId === this.playerId)) {
      candidates.push({...me, peerId: null});
    }
    // Deterministic: lowest playerId wins (zero-padded → lexicographic == numeric).
    return candidates.sort((a, b) => a.playerId.localeCompare(b.playerId));
  }

  _startElection() {
    if (this.electing || this.destroyed || this.host) return;
    this.electing = true;
    this.handlers.quality?.(null);

    const next = this._electionCandidates()[0];

    if (!next) {
      this.electing = false;
      this.handlers.hostGone?.('The host left and no players remain');
      return;
    }
    if (next.playerId === this.playerId) {
      this._promoteToHost();
    } else {
      this._retarget(next);
    }
  }

  _retarget(entry) {
    this.hostPlayerId = entry.playerId;
    this.hostPeerId = entry.peerId ?? null;
    this.pingFailures = 0;
    this.electing = false;
    this._gotWelcome = false;
    this.joinAttempts = 0;
    this._clearTimer('_joinTimer');
    this._tryJoin();
  }

  // ---------- promotion ----------

  _promoteToHost({fresh = false, transferred = null} = {}) {
    if (this.destroyed || this.host || this.spectator) return;
    const me = this.lobby?.players.find((p) => p.playerId === this.playerId);
    if (me?.spectator || me?.waiting) return;
    this.electing = true; // suppress re-entrant elections while building
    // Graceful migration carries the old host's seq+1; elections bump ours.
    this.electionSeq = transferred
      ? (transferred.electionSeq ?? this.electionSeq + 1)
      : this.electionSeq + 1;

    const lastState = fresh ? null : this.lastState;
    const wasPlaying = !fresh && lastState?.phase === 'playing';

    let state;
    let roster = {};

    if (transferred) {
      // Seamless path: complete hidden state (all hands, deck, hidden card).
      state = structuredClone(transferred.state);
      for (const [pid, e] of Object.entries(transferred.roster ?? {})) {
        roster[pid] = {...e};
      }
      if (roster[this.playerId]) {
        roster[this.playerId].isHost = true;
        roster[this.playerId].connected = true;
      } else {
        roster[this.playerId] = {
          playerId: this.playerId,
          name: this.name,
          peerId: null,
          userId: null,
          connected: true,
          rtt: null,
          waiting: false,
          isHost: true,
          resumeHash: me?.resumeHash ?? null,
          joinOrder: 0,
        };
      }
    } else {
      // Rebuild the roster from the last LOBBY (fresh: just me).
      if (!fresh && this.lobby) {
        for (const p of this.lobby.players) {
          if (p.playerId === this.playerId) continue;
          roster[p.playerId] = {
            ...p,
            connected: p.peerId ? this.peerView.has(p.peerId) : false,
            rtt: null,
            failCount: 0,
            isHost: false,
          };
        }
      }
      roster[this.playerId] = {
        playerId: this.playerId,
        name: this.name,
        peerId: null,
        userId: null,
        connected: true,
        rtt: null,
        waiting: false,
        isHost: true,
        resumeHash: me?.resumeHash ?? null,
        joinOrder: 0,
      };
      if (this.hostPlayerId && roster[this.hostPlayerId]) {
        roster[this.hostPlayerId].connected = false; // the host we are replacing is gone
      }
      state = this._reconstructState({fresh, wasPlaying, lastState, roster});
    }

    // Hand the transport over: detach my listeners, then become the host.
    this._detach();
    this.host = new GameHost({
      transport: this.transport,
      roomId: this.roomId,
      engine: this.engine,
      hostName: this.name,
      hostPlayerId: this.playerId,
      state,
      roster,
      timings: this.timings,
      handlers: this.handlers,
      rng: this.rng,
      resumeToken: this.resumeToken,
      initialElectionSeq: this.electionSeq,
      initialSeq: this.lastSeq ?? 0,
    });
    this.host.announce();

    if (wasPlaying && !transferred) {
      this.handlers.toast?.('Host changed — round voided and redealt');
    } else if (!fresh) {
      this.handlers.toast?.('You are the new host');
    }
    this.electing = false;
    this.handlers.promoted?.(this.host);
  }

  _reconstructState({fresh, wasPlaying, lastState, roster}) {
    const seats =
      lastState?.players?.length > 0
        ? [...lastState.players]
        : Object.values(roster)
            .filter((e) => !e.waiting)
            .map((e) => e.playerId);

    if (fresh) {
      return this.engine.setup([this.playerId], this.engine.pagatOptions?.() ?? {});
    }

    if (wasPlaying) {
      // Ungraceful host loss mid-round: hidden hands died with the host.
      // Void the round (nobody scores) and redeal the same round number.
      const state = this.engine.setup(seats, lastState.options);
      state.round = Math.max(0, (lastState.round ?? 1) - 1); // startRound re-increments
      state.dealerIdx = lastState.dealerIdx ?? 0;
      state.scores = {...lastState.scores};
      for (const p of seats) state.scores[p] ??= 0;
      this.engine.startRound(state, {rng: this.rng});
      state.events.push({t: 'void', reason: 'host-changed'});
      return state;
    }

    const state = this.engine.setup(seats, lastState?.options ?? {});
    if (lastState) {
      state.round = lastState.round;
      state.dealerIdx = lastState.dealerIdx ?? 0;
      state.scores = {...lastState.scores};
      for (const p of seats) state.scores[p] ??= 0;
      if (lastState.phase === 'roundOver' || lastState.phase === 'matchOver') {
        // Derive the schema from a fresh lobby state before copying result
        // fields into the reconstructed terminal state.
        const publicKeys = new Set([
          ...Object.keys(this.engine.publicView(state)),
          'dealSeed', 'dealCommit',
        ]);
        state.phase = lastState.phase;
        // Copy only public result metadata; hidden hands and deck order are
        // not recoverable after an ungraceful host loss.
        for (const key of [
          'winnerId', 'winnerIds', 'matchWinnerTeam', 'roundWinnerId',
          'roundPoints', 'lastDeal', 'voided', 'hiddenCard', 'chorPlayerId',
          'dealSeed', 'dealCommit',
        ]) {
          if (Object.prototype.hasOwnProperty.call(lastState, key)) {
            state[key] = lastState[key];
          }
        }
        // Do not trust arbitrary STATE keys when a reconstructed host
        // broadcasts again. startRound clears this before the next deal.
        state.reconstructedPublic = {};
        for (const key of publicKeys) {
          if (Object.prototype.hasOwnProperty.call(lastState, key)) {
            state.reconstructedPublic[key] = lastState[key];
          }
        }
        state.hiddenRevealed = true;
      }
    }
    return state;
  }

  // ---------- public API ----------

  sendAction(action) {
    if (!this.hostPeerId) return;
    this._safeSend({type: MSG.ACTION, action}, this.hostPeerId);
  }

  async leave() {
    if (this.hostPeerId) this._safeSend({type: MSG.LEAVE}, this.hostPeerId);
    this.destroy({closeTransport: true});
  }

  destroy({closeTransport = false} = {}) {
    this.destroyed = true;
    clearTimeout(this._hbTimer);
    this._hbTimer = null;
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    for (const unsub of this._unsubs) {
      try {
        unsub();
      } catch {
        /* already gone */
      }
    }
    this._unsubs = [];
    if (closeTransport) {
      try {
        this.transport.close();
      } catch {
        /* already closed */
      }
    }
  }

  /** Stop client duties but keep the transport alive (used on promotion). */
  _detach() {
    this.destroyed = true;
    clearTimeout(this._hbTimer);
    this._hbTimer = null;
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    for (const unsub of this._unsubs) {
      try {
        unsub();
      } catch {
        /* already gone */
      }
    }
    this._unsubs = [];
  }
}