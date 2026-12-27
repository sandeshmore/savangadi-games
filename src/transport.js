// Trystero transport adapter — implements the Transport interface consumed by
// GameHost/GameClient (send / onMessage / onPeerJoin / onPeerLeave / ping /
// close) over two Trystero rooms at once:
//
//  - relay room (Nostr strategy): every message rides a public relay as an
//    encrypted event. Reachable from behind any NAT — the fallback path that
//    keeps a table playable from mobile CGNAT.
//  - p2p room (torrent strategy): trackers announce, then WebRTC data channels
//    carry game data peer-to-peer. Preferred path when the punch succeeds: no
//    relay fan-out per message, lower latency, lighter radio.
//
// Both rooms carry the same protocol, but the host/client must never see the
// two connections: every message is wrapped with this tab's alias plus its own
// self-ids in each room, so one relay message links a peer in both meshes.
// The first room a peer messages from fixes its canonical peerId; targeted
// sends prefer the p2p path and fall back to the relay; a leave on one path
// while the other lives is suppressed. Broadcasts go over the relay room —
// every peer is subscribed there, so one publish reaches the whole table.
//
// Wire identity: Trystero peerId (per connection). The protocol binds seats by
// its own playerId (WELCOME/JOIN), and re-binds on resume, so a churned
// peerId is harmless; userId rides along in meta for display only.
//
// identity: 'none' keeps every tab its own user even inside one browser
// profile (needed for local two-tab testing, and it sidesteps Trystero's
// multi-tab presence dedupe).

import { joinRoom } from 'trystero';
import { joinRoom as joinTorrentRoom } from '@trystero-p2p/torrent';

/** Trystero scopes rooms by appId, but a table's identity is its room code
 *  (the topic), never the game: a guest who joined with a different game
 *  selection must still reach the host, and adopts the host's game from
 *  WELCOME. Scoping by game would strand exactly those guests in an empty
 *  room with no way to hear the table they typed the code of. */
const APP_ID = 'dev.savangadi/table-v1';

export const roomTopic = (roomCode) => `savangadi-${roomCode}`;

/** A pong slower than this is a dead path, not a slow one: the heartbeat's
 *  two-strike rule then starts the election instead of a single slow hop. */
const PING_TIMEOUT_MS = 4_000;

const hexAlias = () =>
  [...globalThis.crypto.getRandomValues(new Uint8Array(6))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/**
 * Join (or open) a table room. Sends issued before the room is ready are
 * queued in order and flushed on ready — the protocol's JOIN retry loop and
 * host grace windows cover anything that still doesn't land.
 */
export async function createTrysteroTransport(
  roomCode,
  { onError, joinRelay = joinRoom, joinP2P = joinTorrentRoom } = {}
) {
  const topic = roomTopic(roomCode);
  const relay = joinRelay({appId: APP_ID, identity: 'none'}, topic);
  const p2p = joinP2P({appId: `${APP_ID}/p2p`, identity: 'none'}, topic);

  const rooms = {
    relay: {room: relay, net: relay.makeAction('net'), ready: false},
    p2p: {room: p2p, net: p2p.makeAction('net'), ready: false},
  };

  let closed = false;
  let relayReady = false;
  const outQueue = [];
  const messageCbs = new Set();
  const joinCbs = new Set();
  const leaveCbs = new Set();

  // Identity bookkeeping across the two rooms.
  const myAlias = hexAlias();
  const aliasOf = new Map(); // alias → {relay: id|null, p2p: id|null}
  const canonicalOf = new Map(); // alias → peerId the protocol sees
  const peerAlias = new Map(); // any room-local peerId → alias
  const emittedJoin = new Set();

  const canonicalFor = (alias, fallback) => {
    let c = canonicalOf.get(alias);
    if (!c) {
      c = fallback;
      canonicalOf.set(alias, c);
    }
    return c;
  };

  const emitJoin = (peerId) => {
    if (emittedJoin.has(peerId)) return;
    emittedJoin.add(peerId);
    for (const cb of [...joinCbs]) cb(peerId);
  };
  const emitLeave = (peerId) => {
    emittedJoin.delete(peerId);
    for (const cb of [...leaveCbs]) cb(peerId);
  };

  rooms.relay.room.ready.then(
    () => {
      relayReady = true;
      while (outQueue.length && !closed) {
        const {msg, to} = outQueue.shift();
        try {
          Promise.resolve(rawSend(msg, to)).catch(() => {
            /* path died mid-flush — grace/RESYNC covers it */
          });
        } catch {
          /* path died mid-flush — grace/RESYNC covers it */
        }
      }
    },
    (e) => onError?.(e)
  );
  const sendHello = () => {
    if (closed || !rooms.p2p.ready) return;
    try {
      rooms.p2p.net.send({a: myAlias, h: 1});
    } catch {
      /* tracker churn — the next join re-announces */
    }
  };
  rooms.p2p.room.ready.then(
    () => {
      rooms.p2p.ready = true;
      sendHello();
    },
    () => {} // trackers unreachable: relay path carries everything
  );
  relay.onError?.((e) => onError?.(e));

  /** Preferred live path for an alias: p2p when punched, relay otherwise. */
  const livePath = (alias) => {
    const e = aliasOf.get(alias);
    if (!e) return null;
    if (rooms.p2p.ready && e.p2p) return {room: rooms.p2p, id: e.p2p};
    if (relayReady && e.relay) return {room: rooms.relay, id: e.relay};
    return null;
  };

  const pathKey = (room) => (room === rooms.p2p ? 'p2p' : 'relay');

  const rawSend = (msg, to) => {
    const wrap = {a: myAlias, m: msg};
    if (to == null) {
      // Broadcast: one relay publish reaches every subscribed peer.
      return rooms.relay.net.send(wrap);
    }
    const id = Array.isArray(to) ? to[0] : to;
    let alias = null;
    for (const [a, e] of aliasOf) {
      if (e.relay === id || e.p2p === id) alias = a;
    }
    const path = alias && livePath(alias);
    if (!path) return Promise.reject(new Error('no live path'));
    return path.room.net
      .send(wrap, {target: [pathKey(path.room) === 'p2p' ? aliasOf.get(alias).p2p : aliasOf.get(alias).relay]})
      .catch((e) => {
        // p2p channel not open yet: fall back to the relay for this message.
        if (pathKey(path.room) === 'relay') throw e;
        return rooms.relay.net.send(wrap, {target: aliasOf.get(alias).relay});
      });
  };

  // Liveness probe: trystero rooms expose no ping, so ping/pong ride the same
  // `net` action as control frames ({k}) that never reach the protocol.
  const pendingPings = new Map(); // reqId → {resolve, reject, timer}
  let pingSeq = 0;

  const dropPing = (reqId) => {
    const p = pendingPings.get(reqId);
    if (!p) return null;
    pendingPings.delete(reqId);
    clearTimeout(p.timer);
    return p;
  };

  const onRoomMessage = (roomName) => (data, {peerId}) => {
    if (closed || !data) return;
    if (data.k === 'pg') {
      try {
        rooms[roomName].net.send({k: 'pp', r: data.r}, {target: [peerId]});
      } catch {
        /* peer vanished mid-probe — the ping times out instead */
      }
      return;
    }
    if (data.k === 'pp') {
      const p = dropPing(data.r);
      if (p) p.resolve(Date.now() - p.t);
      return;
    }
    if (data.a == null) return;
    const alias = data.a;
    const e = aliasOf.get(alias) ?? {relay: null, p2p: null};
    // Arrivals fix the peer's id in this room. A hello broadcast on the p2p
    // room is how a peer publishes its p2p id under its alias: the sender
    // knows its alias, the receiver sees its room id — no self id needed.
    if (data.h) {
      if (roomName === 'p2p') e.p2p = peerId;
      aliasOf.set(alias, e);
      peerAlias.set(peerId, alias);
      return;
    }
    e[roomName] = peerId;
    aliasOf.set(alias, e);
    peerAlias.set(peerId, alias);
    const canonical = canonicalFor(alias, peerId);
    e.canonical = canonical;
    for (const cb of [...messageCbs]) cb(data.m, {peerId: canonical, userId: null});
    emitJoin(canonical);
  };

  const unRelay = rooms.relay.net.onMessage(onRoomMessage('relay'));
  const unP2p = rooms.p2p.net.onMessage(onRoomMessage('p2p'));

  const onRoomJoin = (roomName) => ({peerId}) => {
    const alias = peerAlias.get(peerId);
    if (alias && aliasOf.get(alias)) aliasOf.get(alias)[roomName] = peerId;
    // A newcomer announces itself on the p2p room so every peer already
    // there can bind its alias to this connection.
    if (roomName === 'p2p') sendHello();
    emitJoin(alias ? canonicalFor(alias, peerId) : peerId);
  };
  const unJoinRelay = rooms.relay.room.onPeerJoin(onRoomJoin('relay'));
  const unJoinP2p = rooms.p2p.room.onPeerJoin(onRoomJoin('p2p'));

  const onRoomLeave = (roomName) => (peerId) => {
    const alias = peerAlias.get(peerId);
    if (!alias || !aliasOf.get(alias)) {
      emitLeave(peerId);
      return;
    }
    const e = aliasOf.get(alias);
    e[roomName] = null;
    // One path down is not a leave: the peer still talks over the other.
    if (e.relay || e.p2p) return;
    emitLeave(canonicalOf.get(alias) ?? peerId);
  };
  const unLeaveRelay = rooms.relay.room.onPeerLeave(onRoomLeave('relay'));
  const unLeaveP2p = rooms.p2p.room.onPeerLeave(onRoomLeave('p2p'));

  return {
    ready: relay.ready,
    send(msg, to) {
      if (closed) return Promise.reject(new Error('transport closed'));
      const queue = () => {
        if (!closed) outQueue.push({msg, to});
        return Promise.resolve();
      };
      if (to != null) {
        // A live p2p path is useful even before the relay is available. Queue
        // only when no path can carry this targeted message right now.
        try {
          return Promise.resolve(rawSend(msg, to)).catch((e) => {
            if (!relayReady && !closed) {
              outQueue.push({msg, to});
              return;
            }
            throw e;
          });
        } catch (e) {
          if (!relayReady && !closed) return queue();
          return Promise.reject(e);
        }
      }
      if (!relayReady) return queue();
      try {
        return rawSend(msg, to);
      } catch (e) {
        return Promise.reject(e);
      }
    },
    onMessage(cb) {
      messageCbs.add(cb);
      return () => messageCbs.delete(cb);
    },
    onPeerJoin(cb) {
      joinCbs.add(cb);
      return () => joinCbs.delete(cb);
    },
    onPeerLeave(cb) {
      leaveCbs.add(cb);
      return () => leaveCbs.delete(cb);
    },
    /** Playtest seam (?dbg=1 in app.js exposes the transport): which paths
     *  are live per alias — relay, p2p, or both. */
    debugPaths() {
      return Object.fromEntries([...aliasOf].map(([a, e]) => [a, {...e}]));
    },
    ping(peerId) {
      let alias = null;
      for (const [a, e] of aliasOf) {
        if (e.canonical === peerId) alias = a;
      }
      const path = alias && livePath(alias);
      if (!path) return Promise.reject(new Error('no live path'));
      const reqId = ++pingSeq;
      const t = Date.now();
      const target = pathKey(path.room) === 'p2p' ? aliasOf.get(alias).p2p : aliasOf.get(alias).relay;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const p = dropPing(reqId);
          if (p) p.reject(new Error('ping timeout'));
        }, PING_TIMEOUT_MS);
        pendingPings.set(reqId, {resolve, reject, timer, t});
        try {
          path.room.net
            .send({k: 'pg', r: reqId}, {target: [target]})
            .catch(() => {
              const p = dropPing(reqId);
              if (p) p.reject(new Error('ping send failed'));
            });
        } catch (e) {
          const p = dropPing(reqId);
          if (p) p.reject(e);
        }
      });
    },
    async close() {
      if (closed) return;
      closed = true;
      outQueue.length = 0;
      for (const reqId of [...pendingPings.keys()]) {
        const p = dropPing(reqId);
        if (p) p.reject(new Error('transport closed'));
      }
      unRelay();
      unP2p();
      unJoinRelay();
      unJoinP2p();
      unLeaveRelay();
      unLeaveP2p();
      messageCbs.clear();
      joinCbs.clear();
      leaveCbs.clear();
      await Promise.allSettled([relay.leave(), p2p.leave()]);
    },
  };
}