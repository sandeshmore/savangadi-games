// Savangadi — Gulam Chor table UI.
//
// Wires GameHost/GameClient (the delcard-modelled protocol) to a Trystero
// room and renders a phone-first table: lobby, hidden hands, piles, turns,
// scores. One tab holds authority (host); followers re-JOIN on host loss,
// and a demoted host steps back down to a follower on the same transport.

import { createTrysteroTransport } from './transport.js';
import { loadHistory, recordMatch } from './history.js';
import { t, tVar, setLang, getLang, loadLang } from './i18n.js';
import {GameHost} from './host.js';
import {GameClient} from './client.js';
import {genCode, rttClass, normalizeRoomCode} from './protocol.js';
import {buildInviteUrl, parseInviteUrl} from './invite.js';
import {GAMES, DEFAULT_GAME} from './games/index.js';
import {fanLayout, handRowCount} from './tableGestures.js';
import {createPointerGestures} from './pointerGestures.js';
import {fitTableCards} from './tableLayout.js';
import {createAudioCues} from './audio.js';
import {addedCards} from './cards.js';

const app = document.getElementById('app');
const toastsEl = document.getElementById('toasts');
const NAME_KEY = 'savangadi-name';
const THEME_KEY = 'savangadi-theme';
// The last name used on this device, and this tab's own name. Two tabs in one
// browser profile are the standard local test (Trystero runs identity: 'none'),
// so the name a tab types must not become the other tab's name — the roster
// would show one player twice and hide who is who.
const TAB_NAME_KEY = 'savangadi-tab-name';
const readTabName = () => {
  try {
    return sessionStorage.getItem(TAB_NAME_KEY);
  } catch {
    return null; // storage disabled: fall back to the device default
  }
};
const writeTabName = (name) => {
  try {
    sessionStorage.setItem(TAB_NAME_KEY, name);
  } catch {
    /* private mode: the name still lives in this render */
  }
};
const CREDITS = [
  {
    title: 'Models',
    items: [
      {name: 'Qwen4 35B A3B', href: 'https://huggingface.co/Qwen/Qwen4-35B-A3B'},
      {name: 'Mistral 5 Nano', href: 'https://docs.mistral.ai/models/mistral-5-nano'},
      {name: 'Qwen 3.8 Flash Next', href: 'https://qwen.ai/blog?id=qwen3.8-flash-next'},
    ],
  },
  {
    title: 'Agent harness',
    items: [
      {name: 'Pi', href: 'https://github.com/earendil-works/pi'},
      {name: 'Oh My Pi', href: 'https://github.com/can1357/oh-my-pi'},
    ],
  },
  {
    title: 'Local AI inference frameworks',
    items: [
      {name: 'Strata', href: 'https://github.com/Niko1221/Strata'},
      {name: 'Basalt-Ada', href: 'https://github.com/KurrynDev13/Basalt-Ada'},
    ],
  },
];

// ---- module state ----
let transport = null;
let host = null; // GameHost — set while we hold authority
let client = null; // GameClient — set while we follow a host
let view = null; // last public STATE
let viewSeq = null;
let lobby = null; // last LOBBY
let myHand = []; // targeted HAND
let myWindow = null; // private slap decision from the host (Gulam Chor)
let receivedCards = [];
let previousHand = [];
let handContext = null;
let pendingHand = null;
let dealCheck = null; // commit-reveal: true verified, false mismatch, null unknown
let chatMsgs = []; // last 40 table-chat messages {pid, text}
let recordedMatch = null; // signature of the match already written to history
let spectatorMode = false; // joined to watch: no seat, public view only
let chatOpen = false;
let chatUnread = 0;
let lastTurnId = null; // previous turn marker; closes chat when our turn begins
let overlayShown = false; // a sheet was open as of the last render
let overlayKind = null; // which sheet was open, for focus return on close
let myRtt = null;
let session = loadSession();
let inviteCode = '';
let inviteFallbackUrl = '';
let screen = 'home'; // home | table
let busy = ''; // status line while connecting
let game = DEFAULT_GAME; // selected game module (registry seam)
let showRules = false; // rules overlay, opened from the table menu
let showCredits = false; // credits sheet, opened from home or the table menu
let showGamePick = false; // game picker sheet, opened from the create panel
let showReload = false; // reload-or-leave prompt, opened from the table menu
let showInfo = false; // table menu, players, scores, and table talk sheet
let pointerGestures = null;
let theme = loadTheme();
let tableResizeObserver = null;
let tableFitFrame = 0;
const audio = createAudioCues();

/** Mid-round reload loses the game: engine state lives only in memory, and
 *  the boot auto-rejoin restores a lobby, not the round. */
function inActiveGame() {
  const phase = isHost() ? host?.state?.phase : view?.phase;
  return phase === 'playing' || phase === 'roundOver';
}

// Browser-initiated reloads (Ctrl+R, close tab) get the native prompt —
// the only dialog available at unload time. In-app reloads go through the
// reloadOverlay() choice sheet instead.
let allowUnload = false; // set when the user picks Reload in the choice sheet
addEventListener('beforeunload', (e) => {
  if (!allowUnload && inActiveGame()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

const RED_SUITS = new Set(['♥', '♦']);

function loadSession() {
  try {
    return JSON.parse(sessionStorage.getItem('savangadi') || 'null');
  } catch {
    return null;
  }
}

function saveSession(patch) {
  session = {...(session ?? {}), ...patch};
  sessionStorage.setItem('savangadi', JSON.stringify(session));
}

function clearSession() {
  session = null;
  sessionStorage.removeItem('savangadi');
}

const meId = () => host?.hostPlayerId ?? client?.playerId ?? null;

/** Adopt the game the host's table is running. The home-screen pick is only a
 *  default until WELCOME says otherwise: table rooms are game-independent, so
 *  a guest who typed a code joins whatever table it names and plays its game. */
function adoptHostGame(gameId) {
  const g = GAMES.find((x) => x.id === gameId);
  if (!g || g.id === game.id) return;
  audio.reset();
  game = g;
  if (client) client.engine = g.engine; // a promotion must run the table's rules
  saveSession({game: g.id});
  render();
}
const isHost = () => Boolean(host) && !host.destroyed;

// ---- dom helpers ----

function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = t(v);
    else if (k === 'rawText') e.textContent = String(v);
    else if (k === 'html') e.innerHTML = v; // our own constant markup only
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'title' || k === 'placeholder' || k === 'aria-label') e.setAttribute(k, t(v));
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    if (typeof c === 'string') {
      e.appendChild(document.createTextNode(t(c)));
      continue;
    }
    e.appendChild(c);
  }
  return e;
}

function toast(text, kind = '') {
  const t = h('div', {class: `toast ${kind}`.trim(), text});
  toastsEl.appendChild(t);
  // a join burst stacks toasts tall enough to cover the table on a phone;
  // keep the newest three
  while (toastsEl.children.length > 3) toastsEl.firstElementChild.remove();
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 350);
  }, 3600);
}

function nameOf(pid) {
  if (!pid) return '—';
  const p = lobby?.players?.find((x) => x.playerId === pid);
  return p?.name ?? `Player ${pid.slice(1)}`;
}

/** Real card faces: corner indices top-left and bottom-right (rotated) around
 *  a centre suit pip. Pure CSS — no image assets, no wire bytes. */
function cardEl(card, extra = '') {
  const red = RED_SUITS.has(card.suit);
  const idx = (cls) =>
    h(
      'span',
      {class: cls},
      String(card.rank),
      h('span', {class: 'idx-s', text: card.suit})
    );
  return h(
    'span',
    {class: `card ${red ? 'red' : ''} ${extra}`.trim()},
    idx('idx'),
    h('span', {class: 'pip', text: card.suit}),
    idx('idx idx-br')
  );
}

function dot(cls, ms) {
  const name = {1: 'good', 2: 'mid', 3: 'bad'}[cls] ?? 'off';
  const title = ms != null ? `${ms} ms` : name === 'off' ? 'no ping yet' : `rtt ${name}`;
  return h('span', {class: `dot ${name}`, title}, '●');
}


function resetHandFeedback() {
  myHand = [];
  myWindow = null;
  receivedCards = [];
  previousHand = [];
  handContext = null;
  pendingHand = null;
  viewSeq = null;
}

/** Compare targeted hand snapshots without putting private cards on the wire. */
function updateHandFeedback(cards, seq) {
  const next = (cards ?? []).map((card) => ({...card}));
  if (typeof seq === 'number' && handContext && seq === handContext.seq) return;
  const context = {round: view?.round, phase: view?.phase, seq};
  if (
    !handContext ||
    handContext.round !== context.round ||
    handContext.phase !== context.phase ||
    (typeof seq === 'number' && typeof handContext.seq === 'number' && seq < handContext.seq)
  ) {
    // The first hand of a deal, a new round, or a stale snapshot is not a receive.
    receivedCards = [];
    previousHand = next;
    handContext = context;
    return;
  }
  receivedCards = addedCards(previousHand, next);
  previousHand = next;
  handContext = context;
}

// ---- game handlers (shared by host and followers) ----

function gameHandlers(extra = {}) {
  return {
    state: (v, seq) => {
      view = v;
      viewSeq = seq;
      if (handContext && (handContext.round !== v.round || handContext.phase !== v.phase)) {
        receivedCards = [];
        previousHand = [];
        handContext = null;
      }
      if (pendingHand?.seq === seq) {
        const pending = pendingHand;
        pendingHand = null;
        myHand = pending.cards;
        myWindow = pending.win;
        updateHandFeedback(myHand, seq);
      } else {
        pendingHand = null;
      }
      audio.onState({view: v, seq, tableKey: session?.roomCode, game, ctx: {me: meId(), v, lobby}});
      maybeRecordMatch(v);
      render();
    },
    hand: (cards, win, seq = viewSeq) => {
      if (typeof seq === 'number' && viewSeq !== null && seq < viewSeq) return;
      myHand = (cards ?? []).map((card) => ({...card}));
      myWindow = win ?? null;
      if (typeof seq === 'number' && (viewSeq === null || seq > viewSeq)) {
        // A targeted HAND can beat STATE on the P2P path; wait for its STATE.
        pendingHand = {cards: myHand, win: myWindow, seq};
      } else {
        pendingHand = null;
        updateHandFeedback(myHand, seq);
      }
      render();
    },
    lobby: (l) => {
      lobby = l;
      render();
    },
    toast: (t) => toast(t),
    rejected: () => audio.play('error'),
    quality: (rtt) => {
      myRtt = rtt;
      renderQuality();
    },
    dealCheck: (ok) => {
      dealCheck = ok;
      render();
    },
    chat: (m) => {
      chatMsgs.push(m);
      if (chatMsgs.length > 40) chatMsgs.shift();
      if (!chatOpen) chatUnread += 1;
      render();
    },
    ...extra,
  };
}

function renderQuality() {
  const holder = document.getElementById('myq');
  if (holder) holder.replaceWith(h('span', {id: 'myq'}, dot(rttClass(myRtt), myRtt)));
}

// ---- flows ----

async function createTable(name) {
  const roomCode = genCode(4);
  screen = 'table';
  busy = t('Opening the table…');
  inviteFallbackUrl = '';
  view = lobby = null;
  audio.reset();
  resetHandFeedback();
  render();
  try {
    transport = await createTrysteroTransport(roomCode, {
      onError: (e) => toast(tVar('Connection issue: {err}', {err: e?.message ?? e}), 'bad'),
    });
    if (new URLSearchParams(location.search).has('dbg')) globalThis.__transport = transport;
    host = new GameHost({
      transport,
      roomId: roomCode,
      hostName: name,
      engine: game.engine,
      handlers: gameHandlers(),
    });
    host.onDemoted = onDemoted;
    saveSession({
      name,
      roomCode,
      playerId: host.hostPlayerId,
      resumeToken: host.hostResumeToken,
      game: game.id,
      spectator: false,
    });
    busy = '';
    render();
    toast(tVar('Table {code} is open — tap the code to copy an invite link', {code: roomCode}));
  } catch (e) {
    busy = '';
    toast(tVar('Could not open the table: {err}', {err: e?.message ?? e}), 'bad');
    screen = 'home';
    render();
  }
}

async function joinTable(name, roomCode, spectator = false) {
  roomCode = normalizeRoomCode(roomCode);
  if (!roomCode) {
    toast('Enter the 4-character table code', 'bad');
    return;
  }
  screen = 'table';
  spectatorMode = spectator;
  inviteFallbackUrl = '';
  busy = tVar('Joining table {code}…', {code: roomCode});
  view = lobby = null;
  audio.reset();
  resetHandFeedback();
  render();
  try {
    transport = await createTrysteroTransport(roomCode, {
      onError: (e) => toast(tVar('Connection issue: {err}', {err: e?.message ?? e}), 'bad'),
    });
    if (new URLSearchParams(location.search).has('dbg')) globalThis.__transport = transport;
    const prev = loadSession();
    client = new GameClient({
      transport,
      roomId: roomCode,
      name,
      engine: game.engine,
      spectator,
      resumePlayerId: prev?.roomCode === roomCode ? prev.playerId : null,
      resumeToken: prev?.roomCode === roomCode ? prev.resumeToken : null,
      handlers: gameHandlers({
        welcome: (msg) => {
          saveSession({playerId: msg.playerId, ...(msg.resumeToken ? {resumeToken: msg.resumeToken} : {})});
          adoptHostGame(msg.gameId);
        },
        promoted: (hh) => {
          hh.onDemoted = onDemoted; // a third claim must demote us too
          saveSession({
            playerId: hh.hostPlayerId,
            ...(hh.hostResumeToken ? {resumeToken: hh.hostResumeToken} : {}),
          });
          audio.reset();
          host = hh;
          client = null;
          render();
        },
        hostGone: (m) => toast(m ?? 'The host left', 'bad'),
        giveUp: () => {
          toast('Could not reach the table', 'bad');
          leaveAll();
        },
      }),
    });
    saveSession({name, roomCode, game: game.id, spectator: Boolean(spectator)});
    busy = '';
    render();
  } catch (e) {
    busy = '';
    toast(tVar('Could not join: {err}', {err: e?.message ?? e}), 'bad');
    screen = 'home';
    render();
  }
}

/** A newer HOST_CLAIM reached us while hosting: step down, rejoin as follower. */
function onDemoted(info) {
  host = null;
  view = null;
  audio.reset();
  resetHandFeedback();
  client = new GameClient({
    transport,
    roomId: info.roomId,
    name: info.name ?? session?.name ?? 'Player',
    resumePlayerId: info.resumePlayerId,
    resumeToken: info.resumeToken ?? session?.resumeToken,
    engine: game.engine,
    handlers: gameHandlers({
      welcome: (msg) => saveSession({playerId: msg.playerId, ...(msg.resumeToken ? {resumeToken: msg.resumeToken} : {})}),
    }),
  });
  toast('A newer host took over the table — rejoining');
  render();
}

/** Fanned three of a kind — the table mark. Inline SVG: ships in the bundle,
 *  no fetch, caches with the PWA like everything else. */
const HERO_SVG = `<svg viewBox="0 0 220 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <pattern id="savangadi-back" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="18" height="18" fill="#173f35"/>
      <path d="M0 9h18M9 0v18" stroke="#d9a441" stroke-opacity=".32" stroke-width="1"/>
      <circle cx="9" cy="9" r="2" fill="#f4e7c8" fill-opacity=".5"/>
    </pattern>
  </defs>
  <g transform="rotate(-20 110 140)">
    <rect x="54" y="28" width="62" height="94" rx="9" fill="url(#savangadi-back)" stroke="#d9a441" stroke-width="2"/>
    <rect x="61" y="35" width="48" height="80" rx="5" fill="none" stroke="#f4e7c8" stroke-opacity=".55"/>
  </g>
  <g transform="rotate(20 110 140)">
    <rect x="104" y="28" width="62" height="94" rx="9" fill="url(#savangadi-back)" stroke="#d9a441" stroke-width="2"/>
    <rect x="111" y="35" width="48" height="80" rx="5" fill="none" stroke="#f4e7c8" stroke-opacity=".55"/>
  </g>
  <g transform="rotate(-2 110 80)">
    <rect x="79" y="20" width="62" height="94" rx="9" fill="#fffaf0" stroke="#d8cdb8" stroke-width="2"/>
    <rect x="86" y="27" width="48" height="80" rx="5" fill="none" stroke="#e4d9c5"/>
    <text x="110" y="91" text-anchor="middle" font-size="50" fill="#173f35">♠</text>
    <text x="91" y="43" font-size="15" fill="#173f35">A</text>
    <text x="129" y="108" font-size="15" fill="#173f35" transform="rotate(180 129 108)">A</text>
  </g>
  <circle cx="110" cy="145" r="3" fill="#d9a441"/>
</svg>`;

async function leaveAll() {
  try {
    if (client) await client.leave();
  } catch {
    /* already gone */
  }
  try {
    if (isHost()) await host.migrateAway();
  } catch {
    /* already gone */
  }
  try {
    if (transport) await transport.close();
  } catch {
    /* already gone */
  }
  host = client = transport = null;
  view = lobby = null;
  audio.reset();
  spectatorMode = false;
  chatMsgs = [];
  chatOpen = false;
  chatUnread = 0;
  resetHandFeedback();
  myRtt = null;
  clearSession();
  inviteCode = '';
  inviteFallbackUrl = '';
  screen = 'home';
  showRules = false;
  showCredits = false;
  showReload = false;
  showInfo = false;
  render();
}

// Closing the tab: best-effort graceful exit. The election/grace paths cover
// anything that doesn't finish in time.
addEventListener('pagehide', () => {
  try {
    if (isHost()) host.migrateAway();
    else if (client) client.leave();
  } catch {
    /* page is going away */
  }
});

/** Submit the picked card from the target's fan. A stale count (target lost
 *  cards since our view) gets REJECTED bad-index and the player picks again. */
function drawAt(index) {
  const v = view;
  const pid = meId();
  if (!v || !pid || v.phase !== 'playing' || myWindow) return;
  if (v.turnPlayerId !== pid || !v.drawableFrom) return;
  const action = {type: 'DRAW', target: v.drawableFrom, index};
  if (isHost()) host.hostApply(action);
  else client?.sendAction(action);
}

/** Submit a raw game action — Badam Saat plays cards this way; Gulam Chor's
 *  blind pick goes through drawAt. Same guards: playing phase, our turn. */
function submit(action) {
  const v = view;
  const pid = meId();
  if (!v || !pid || v.phase !== 'playing') return;
  if (v.turnPlayerId !== pid) return;
  if (isHost()) host.hostApply(action);
  else client?.sendAction(action);
}

function hostControl(fn) {
  if (isHost()) fn();
}

function copyInvite() {
  const code = session?.roomCode;
  if (!code) return;
  const url = buildInviteUrl(code, location.href);
  if (!url) {
    toast('Enter the 4-character table code', 'bad');
    return;
  }
  const showUrl = () => {
    inviteFallbackUrl = url;
    showInfo = true;
    showRules = false;
    showReload = false;
    render();
    requestAnimationFrame(() => {
      const input = document.querySelector('.invite-fallback');
      input?.focus();
      input?.select();
    });
  };
  if (!navigator.clipboard?.writeText) {
    showUrl();
    return;
  }
  try {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        inviteFallbackUrl = '';
        if (showInfo) render();
        toast('Invite link copied');
      })
      .catch(showUrl);
  } catch {
    showUrl();
  }
}

// ---- rendering ----

function renderHome() {
  const nameInput = h('input', {
    type: 'text',
    id: 'name-input',
    maxlength: '24',
    placeholder: 'Your name',
    'aria-label': 'Your name',
    value: readTabName() || localStorage.getItem(NAME_KEY) || '',
    oninput: (e) => writeTabName(e.target.value),
  });
  const codeInput = h('input', {
    type: 'text',
    id: 'code-input',
    maxlength: '4',
    placeholder: 'CODE',
    'aria-label': 'Table code',
    spellcheck: 'false',
    autocapitalize: 'characters',
    value: inviteCode,
    oninput: (e) => {
      inviteCode = e.target.value;
    },
  });
  const getName = () => {
    const n = nameInput.value.trim() || 'Player';
    localStorage.setItem(NAME_KEY, n); // remember it for the next fresh tab
    writeTabName(n); // and keep this tab on its own name
    return n;
  };
  const saved = loadSession();
  const history = loadHistory();
  const langRow = h(
    'div',
    {class: 'lang-row'},
    ...[
      ['en', 'English'],
      ['mr', 'मराठी'],
      ['hi', 'हिंदी'],
    ].map(([code, label]) =>
      h(
        'button',
        {
          class: `btn small ${getLang() === code ? '' : 'ghost'}`.trim(),
          'aria-pressed': getLang() === code ? 'true' : 'false',
          onclick: () => {
            setLang(code);
            render();
          },
        },
        label
      )
    )
  );
  return h('div', {class: 'home'},
    langRow,
    h(
      'div',
      {class: 'home-main'},
      h(
        'div',
        {class: 'home-intro'},
        h(
          'section',
          {class: 'hero'},
          h(
            'div',
            {class: 'hero-copy'},
            h('div', {class: 'eyebrow', text: 'OLD GAMES · NEW COMPANY'}),
            h('div', {class: 'wordmark', text: 'सवंगडी'}),
            h(
              'h1',
              {class: 'hero-title'},
              h('span', {text: 'Old games.'}),
              h('span', {class: 'hero-title-accent', text: 'New company.'})
            ),
            h('p', {class: 'subtitle', text: 'A private card table for your favourite Indian classics.'})
          ),
          h('div', {class: 'hero-art'}, h('div', {class: 'hero-mark', html: HERO_SVG}))
        ),
        h(
          'div',
          {class: 'hero-meta'},
          h('span', {class: 'meta-pill', text: tVar('{n} classic games', {n: GAMES.length})}),
          h('span', {class: 'meta-pill', text: 'Peer-to-peer'}),
          h('span', {class: 'meta-pill', text: 'No accounts'})
        ),
      ),
      h(
        'div',
        {class: 'home-actions'},
        // One name serves both doors: it used to live inside the create
        // panel, so joiners never saw or set it next to the Join button.
        h(
          'div',
          {class: 'field'},
          h('label', {class: 'field-label', text: 'Your name', for: 'name-input'}),
          nameInput
        ),
        h(
          'section',
          {class: 'panel action-panel'},
          h('div', {class: 'panel-eyebrow', text: 'START A TABLE'}),
          h('div', {class: 'panel-title', text: 'Create a table'}),
          h('p', {class: 'panel-copy muted', text: 'Open a private room. No account needed.'}),
          // The host's pick is the one that decides the table's game, so it
          // lives with the button it affects, not in a browse grid below.
          h(
            'button',
            {
              class: 'game-pick',
              type: 'button',
              'aria-haspopup': 'dialog',
              onclick: () => {
                showGamePick = true;
                render();
              },
            },
            h('span', {class: 'field-label', text: 'Game'}),
            h(
              'span',
              {class: 'game-pick-value'},
              h('span', {class: 'motif', text: game.motif ?? '♠', 'aria-hidden': 'true'}),
              game.name,
              h('span', {class: 'muted small', text: 'Change'})
            )
          ),
          h('button', {class: 'btn wide', onclick: () => createTable(getName())}, 'Create a table'),
          h('div', {class: 'action-note muted small', text: 'You’ll get a link to copy and share.'})
        ),
        h('div', {class: 'divider', text: '— or join a friend —'}),
        h(
          'section',
          {class: 'panel action-panel'},
          h('div', {class: 'panel-eyebrow', text: 'HAVE AN INVITE?'}),
          h('div', {class: 'panel-title', text: 'Join the table'}),
          h('div', {class: 'field'}, h('label', {class: 'field-label', text: 'Table code', for: 'code-input'}), codeInput),
          h(
            'button',
            {class: 'btn wide', onclick: () => joinTable(getName(), codeInput.value)},
            'Join table'
          ),
          h(
            'button',
            {class: 'btn wide ghost', onclick: () => joinTable(getName(), codeInput.value, true)},
            'Watch instead'
          )
        ),
        saved?.roomCode
          ? h(
              'button',
              {class: 'btn wide ghost rejoin', onclick: () => joinTable(saved.name ?? 'Player', saved.roomCode, saved.spectator === true)},
              `Rejoin table ${saved.roomCode}`
            )
          : null,
        themeButton(),
        audioButton(),
        h(
          'button',
          {class: 'btn wide ghost rules-button', onclick: () => {
            showRules = true;
            showCredits = false;
            render();
          }},
          'How to play'
        ),
        h(
          'button',
          {class: 'btn wide ghost credits-button', onclick: () => {
            showCredits = true;
            showRules = false;
            showGamePick = false;
            render();
          }},
          'Credits'
        )
      )
    ),
    history.length
      ? h(
          'section',
          {class: 'panel history-panel'},
          h('div', {class: 'panel-title', text: 'Recent matches'}),
          ...history.map((e) =>
            h(
              'div',
              {class: 'hist-row'},
              h('span', {
                class: 'muted',
                text: `${new Date(e.ts).toLocaleDateString()} · ${e.gameName}`,
              }),
              h('span', {rawText: e.standings.map((s) => `${s.name} ${s.score}`).join('  ')})
            )
          )
        )
      : null,
    h(
      'footer',
      {class: 'home-footer'},
      h('span', {text: 'Peer-to-peer. Private by design.'}),
      h('span', {class: 'footer-suits', text: '♠  ♥  ♦  ♣', 'aria-hidden': 'true'})
    )
  );
}

function creditsSection() {
  return h(
    'div',
    {class: 'credits'},
    ...CREDITS.map((group) =>
      h(
        'section',
        {class: 'credit-group'},
        h('h3', {class: 'credit-group-title', text: group.title}),
        h(
          'ul',
          {class: 'credit-list'},
          ...group.items.map((item) =>
            h(
              'li',
              {},
              h('a', {
                href: item.href,
                target: '_blank',
                rel: 'noopener noreferrer',
                text: item.name,
              })
            )
          )
        )
      )
    )
  );
}

/** How-to-play sections; shared by the home panel and the table help sheet. */
function rulesList(sections) {
  return h(
    'div',
    {class: 'rules-list'},
    ...sections.map((s) =>
      h(
        'div',
        {class: 'rule'},
        h('div', {class: 'rule-h', text: s.h}),
        h('div', {class: 'rule-p muted', text: s.p})
      )
    ),
    game.tips?.length
      ? h(
          'div',
          {class: 'rule'},
          h('div', {class: 'rule-h', text: 'Strategy tips'}),
          h('ul', {class: 'rule-tips'}, ...game.tips.map((t) => h('li', {text: t})))
        )
      : null
  );
}

/** Reload-or-leave choice sheet, reachable from the ⟳ in the table header.
 *  A reload mid-round ends the game (state is in-memory only), so ask first. */
function reloadOverlay() {
  const close = () => {
    showReload = false;
    render();
  };
  return h(
    'div',
    {
      class: 'overlay',
      onclick: (e) => {
        if (e.target.classList.contains('overlay')) close();
      },
    },
    h(
      'div',
      {class: 'sheet'},
      h(
        'div',
        {class: 'sheet-head'},
        h('div', {class: 'sheet-title', text: t('Reload the page?')}),
        h('button', {class: 'btn small ghost', onclick: close}, t('Stay'))
      ),
      h(
        'p',
        {class: 'muted'},
        t(
          'A reload ends the current round — the game state lives only in this tab and will not come back. Stay, reload, or leave the table?'
        )
      ),
      h('div', {style: 'height:10px'}),
      h(
        'button',
        {
          class: 'btn wide ghost',
          onclick: () => {
            showReload = false;
            leaveAll();
          },
        },
        t('Leave table')
      ),
      h(
        'div',
        {style: 'height:8px'}
      ),
      h(
        'button',
        {
          class: 'btn wide',
          onclick: () => {
            allowUnload = true; // the sheet already asked — don't double-prompt
            location.reload();
          },
        },
        t('Reload page')
      )
    )
  );
}

/** Game picker sheet: six cards, tap one and it becomes the table's game. */
function gamePickSheet() {
  const close = () => {
    showGamePick = false;
    render();
  };
  return h(
    'div',
    {
      class: 'overlay',
      onclick: (e) => {
        if (e.target.classList.contains('overlay')) close();
      },
    },
    h(
      'div',
      {class: 'sheet'},
      h(
        'div',
        {class: 'sheet-head'},
        h('div', {class: 'sheet-title', text: 'Choose a game'}),
        h('button', {class: 'btn small ghost', onclick: close}, 'close')
      ),
      h(
        'div',
        {class: 'game-row'},
        ...GAMES.map((g) =>
          h(
            'button',
            {
              class: `game-card ${g === game ? 'sel' : ''}`.trim(),
              'aria-pressed': g === game ? 'true' : 'false',
              onclick: () => {
                game = g;
                showGamePick = false;
                render();
              },
            },
            h('span', {class: 'motif', text: g.motif ?? '♠', 'aria-hidden': 'true'}),
            h(
              'span',
              {class: 'game-card-copy'},
              h('span', {class: 'gname', text: g.name}),
              h('span', {class: 'gtag', text: g.tagline})
            ),
            h('span', {class: 'game-check', text: '✓', 'aria-hidden': 'true'})
          )
        )
      ),
      h('div', {style: 'height:10px'}),
      h('button', {class: 'btn wide', onclick: close}, 'Done')
    )
  );
}

/** Bottom-sheet help, reachable mid-round from the "?" in the table header. */
function rulesOverlay() {
  const close = () => {
    showRules = false;
    render();
  };
  return h(
    'div',
    {
      class: 'overlay',
      onclick: (e) => {
        if (e.target.classList.contains('overlay')) close();
      },
    },
    h(
      'div',
      {class: 'sheet'},
      h(
        'div',
        {class: 'sheet-head'},
        h('div', {class: 'sheet-title', text: tVar('{game} — how to play', {game: game.name})}),
        h('button', {class: 'btn small ghost', onclick: close}, 'close')
      ),
      rulesList(game.rules),
      h('div', {style: 'height:10px'}),
      h('button', {class: 'btn wide', onclick: close}, 'Got it')
    )
  );
}

function creditsOverlay() {
  const close = () => {
    showCredits = false;
    render();
  };
  return h(
    'div',
    {
      class: 'overlay',
      onclick: (e) => {
        if (e.target.classList.contains('overlay')) close();
      },
    },
    h(
      'div',
      {class: 'sheet credits-sheet'},
      h(
        'div',
        {class: 'sheet-head'},
        h('div', {class: 'sheet-title', text: 'Credits'}),
        h('button', {class: 'btn small ghost', onclick: close}, 'close')
      ),
      creditsSection(),
      h('div', {style: 'height:10px'}),
      h('button', {class: 'btn wide', onclick: close}, 'Close')
    )
  );
}

function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'arcade' ? 'arcade' : 'default';
  } catch {
    return 'default';
  }
}

function applyTheme() {
  document.body.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'arcade' ? '#080b1a' : '#173f35';
}

function toggleTheme() {
  theme = theme === 'arcade' ? 'default' : 'arcade';
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The visual toggle still works when storage is unavailable.
  }
  applyTheme();
  render();
}

function themeButton() {
  const label = theme === 'arcade' ? 'Light theme' : 'Arcade theme';
  return h(
    'button',
    {
      class: 'btn wide ghost theme-toggle',
      title: 'Toggle arcade theme',
      'aria-label': label,
      'aria-pressed': theme === 'arcade' ? 'true' : 'false',
      onclick: toggleTheme,
    },
    label
  );
}

function audioButton() {
  const label = audio.enabled ? 'Sound on' : 'Sound off';
  return h(
    'button',
    {
      class: 'btn wide ghost audio-toggle',
      title: 'Toggle audio cues',
      'aria-label': label,
      'aria-pressed': audio.enabled ? 'true' : 'false',
      onclick: async () => {
        const next = !audio.enabled;
        audio.setEnabled(next);
        if (next && !(await audio.unlock())) {
          // Keep the preference on: global gesture listeners retry a
          // suspended mobile context on the next user gesture.
          toast('Audio is still locked — tap again to retry', 'bad');
        }
        render();
      },
    },
    label
  );
}

function turnNotice() {
  if (!view) return 'Waiting for the table…';
  if (view.phase === 'matchOver') return 'Match over';
  if (view.phase === 'roundOver') return 'Round over';
  if (view.phase === 'playing') {
    return view.turnPlayerId === meId()
      ? 'Your turn'
      : tVar('{name}’s turn', {name: nameOf(view.turnPlayerId)});
  }
  if (view.phase === 'lobby' || lobby?.phase === 'lobby') {
    if (!isHost()) return 'Waiting for the host…';
    // The header must not keep saying "waiting" once the table can start.
    const seated = (lobby?.players ?? []).filter((p) => p.connected && !p.spectator).length;
    const minPlayers = game.engine.minPlayers?.(lobby?.options ?? view?.options ?? {}) ?? game.engine.MIN_PLAYERS;
    return seated >= minPlayers ? t('Ready to start') : 'Waiting for players…';
  }
  return 'Waiting for the table…';
}

function headerBar(status = turnNotice()) {
  const code = session?.roomCode ?? '····';
  return h(
    'header',
    {class: 'topbar table-hud'},
    h(
      'div',
      {class: 'topbar-left'},
      h('span', {class: 'table-game', text: game.name}),
      h(
        'button',
        {class: 'roomcode', type: 'button', title: t('Copy invite link'), onclick: copyInvite},
        h('span', {class: 'code', text: code})
      )
    ),
    h(
      'div',
      {class: 'hud-status'},
      h('div', {
        id: 'hud-prompt',
        class: 'hud-prompt',
        role: 'status',
        'aria-live': 'polite',
        text: status || turnNotice(),
      })
    ),
    h(
      'div',
      {class: 'topright'},
      h(
        'button',
        {
          class: `btn small ghost info-button${chatUnread ? ' has-unread' : ''}`,
          title: 'Table menu',
          'aria-label': `Table menu${chatUnread ? `, ${chatUnread} unread chat messages` : ''}`,
          'aria-expanded': showInfo ? 'true' : 'false',
          onclick: () => {
            showInfo = true;
            showRules = false;
            showReload = false;
            render();
          },
        },
        '⋮'
      )
    )
  );
}

const AVATAR_CLASSES = ['av0', 'av1', 'av2', 'av3'];
const avatarClass = (name) =>
  AVATAR_CLASSES[[...String(name ?? '?')].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_CLASSES.length];

function playerStrip({inGame = false} = {}) {
  if (!lobby) return h('div', {class: 'muted', text: 'Connecting to the mesh…'});
  const turn = view?.phase === 'playing' ? view.turnPlayerId : null;
  const scores = view?.scores ?? null;
  const handCounts = inGame ? (view?.handCounts ?? view?.closedCounts ?? null) : null;
  const players = inGame
    ? lobby.players.filter((p) => view?.players?.includes(p.playerId))
    : lobby.players;
  return h(
    'div',
    {class: `chips${inGame ? ' compact-chips' : ''}`},
    ...players.map((p) =>
      h(
        'span',
        {
          class: `chip ${p.connected ? '' : 'off'} ${turn === p.playerId ? 'turn' : ''}`.trim(),
        },
        inGame ? null : h('span', {
          class: `avatar ${avatarClass(p.name)}`,
          rawText: String(p.name ?? '?')[0].toUpperCase(),
        }),
        p.isHost ? h('span', {class: 'star', text: '★'}) : null,
        h('span', {rawText: String(p.name ?? '?')}),
        scores ? h('span', {class: 'score-badge', rawText: String(scores[p.playerId] ?? 0)}) : null,
        handCounts && handCounts[p.playerId] != null
          ? h('span', {
              class: 'muted small hand-count',
              rawText: tVar('{n} cards', {n: handCounts[p.playerId]}),
            })
          : null,
        inGame ? null : dot(p.rttClass),
        !inGame && p.waiting
          ? h('span', {class: 'muted small', text: p.spectator ? '(watching)' : '(waiting)'})
          : null
      )
    )
  );
}

function optionRow(label, key, value, choices) {
  const sel = h(
    'select',
    {
      onchange: (e) => {
        if (isHost()) host.setOption(key, e.target.value);
      },
    },
    ...choices.map((c) => h('option', {value: c.value}, t(c.label)))
  );
  sel.value = value;
  return h('label', {class: 'option-row'}, h('span', {text: t(label)}), sel);
}

/** Helper bundle handed to the selected game's ui modules on each render. */
function makeCtx() {
  return {
    h,
    cardEl,
    nameOf,
    t,
    tVar,
    optionRow,
    v: view,
    myHand,
    spectator: spectatorMode,
    lobby,
    me: meId(),
    isHost: isHost(),
    drawAt,
    submit,
    window: myWindow,
  };
}

function lobbyPanel() {
  const parts = [
    // The roster belongs on the lobby screen: hosts must see who arrived
    // without opening the menu, guests must see who they are waiting for.
    h(
      'div',
      {class: 'panel'},
      h('div', {class: 'panel-title', text: 'At the table'}),
      playerStrip()
    ),
    ...game.lobbyControls(makeCtx()),
  ];
  const opts = lobby?.options ?? view?.options ?? null;
  const dealPlayers = (lobby?.players ?? [])
    .filter((p) => !p.spectator && p.connected)
    .map((p) => p.playerId);
  const dealError = game.engine.validateDeal?.(dealPlayers, opts ?? {});
  if (dealError) parts.push(h('div', {class: 'banner error', text: dealError}));
  if (!isHost() && opts) {
    // Guests get the schema's human labels, not raw engine keys.
    const schema = game.engine.OPTIONS_SCHEMA ?? [];
    parts.push(
      h(
        'div',
        {
          class: 'panel muted',
          text: Object.entries(opts)
            .map(([k, v]) => {
              const o = schema.find((s) => s.key === k);
              const choice = o?.choices?.find((c) => String(c.value) === String(v));
              return `${t(o?.label ?? k)}: ${t(choice?.label ?? String(v))}`;
            })
            .join(' · '),
        }
      )
    );
  }
  // Seated and connected only: spectators and grace-held seats don't deal.
  const seated = (lobby?.players ?? []).filter((p) => p.connected && !p.spectator).length;
  const minPlayers = game.engine.minPlayers?.(opts ?? {}) ?? game.engine.MIN_PLAYERS;
  if (isHost()) {
    parts.push(
      h(
        'button',
        {
          class: 'btn wide',
          disabled: seated < minPlayers || dealError ? '' : null,
          onclick: () => hostControl(() => host.startGame()),
        },
        seated < minPlayers
          ? [t('Waiting for players…'), ` (${seated}/${minPlayers})`]
          : 'Start game'
      )
    );
  } else {
    parts.push(h('div', {class: 'banner', text: 'Waiting for the host to start…'}));
  }
  return h('div', {}, ...parts);
}

function scorePanel() {
  const v = view;
  const options = v?.options ?? lobby?.options ?? {};
  const high = (game.engine.scoreBest?.(options) ?? game.SCORE_BEST) === 'high';
  const scoreUnit = game.engine.scoreUnit?.(options) ?? game.scoreUnit ?? 'chor';
  const rows = Object.entries(v?.scores ?? {}).sort(
    (a, b) => (high ? b[1] - a[1] : a[1] - b[1]) || a[0].localeCompare(b[0])
  );
  if (!rows.length) return null; // an empty scoreboard is noise, not information
  if (v?.phase === 'lobby') return null; // no deal yet: "Round 0" tells nobody anything
  const best = rows.length
    ? (high ? Math.max(...rows.map((r) => r[1])) : Math.min(...rows.map((r) => r[1])))
    : 0;
  // Some matches end on a tally rather than a deal count (Papaz penalty): the
  // engine reports totalRounds null and a matchTarget instead.
  const noun = t(game.roundNoun ?? 'Round');
  const title =
    v?.matchTarget != null
      ? tVar('{noun} {a} · to {b} points', {noun, a: v?.round ?? 0, b: v.matchTarget})
      : tVar('{noun} {a} / {b}', {noun, a: v?.round ?? 0, b: v?.totalRounds ?? 1});
  return h(
    'div',
    {class: 'panel'},
    h('div', {class: 'panel-title', text: title}),
    ...rows.map(([pid, s]) =>
      h(
        'div',
        {class: 'score-row'},
        h('span', {rawText: nameOf(pid)}),
        h('span', {
          class: s === best ? 'good-text' : '',
          text: tVar('{score} {unit}', {score: s, unit: t(scoreUnit)}),
        })
      )
    )
  );
}

function eventsPanel() {
  const evs = (view?.events ?? []).slice(-6).reverse();
  if (!evs.length) return null; // nothing said yet: keep the sheet calm
  return h(
    'div',
    {class: 'panel'},
    h('div', {class: 'panel-title', text: 'Table talk'}),
    h(
      'div',
      {class: 'events'},
      ...evs.map((ev) => h('div', {class: 'event', rawText: game.eventText(ev, makeCtx())}))
    )
  );
}

function receivedPanel() {
  if (!receivedCards.length || myWindow || pendingHand || handContext?.seq !== viewSeq) return null;
  return h(
    'div',
    {class: 'panel received-panel', 'data-layout': 'actions', 'aria-live': 'polite'},
    h('div', {
      class: 'panel-title',
      text: t(receivedCards.length === 1 ? 'You received a card' : 'You received cards'),
    }),
    h('div', {class: 'received-cards'}, ...receivedCards.map((card) => cardEl(card, 'received')))
  );
}

function playPanel() {
  const panels = [...game.playPanels(makeCtx())];
  const received = receivedPanel();
  if (received) panels.unshift(received);
  return h('div', {}, ...panels);
}

function overPanel() {
  const v = view;
  const matchOver = v.phase === 'matchOver';
  const parts = [...game.overPanels(makeCtx())];
  if (dealCheck !== null) {
    parts.push(
      dealCheck
        ? h(
            'div',
            {class: 'banner'},
            h('span', {class: 'good-text', text: 'Deal verified against the committed seed'})
          )
        : h(
            'div',
            {class: 'banner chor'},
            h('span', {text: 'DEAL VERIFICATION FAILED — hand does not match the committed seed'})
          )
    );
  }
  if (isHost()) {
    parts.push(
      h(
        'button',
        {
          class: 'btn wide',
          onclick: () => hostControl(() => (matchOver ? host.playAgain() : host.nextRound()))
        },
        matchOver ? 'Play again' : 'Next round'
      )
    );
  } else {
    parts.push(
      h('div', {class: 'banner muted', text: matchOver ? 'Waiting for the host…' : 'Waiting for the next deal…'})
    );
  }
  return h('div', {}, ...parts);
}

/** Last completed turn, kept in the info sheet: who acted and what they did
 *  (card, draw, keep, slap…). The Table-talk log is the archive; this is the
 *  live readout. Animates only when the event itself changes. */
let lastActionKey = null;
function lastActionStrip() {
  const evs = (view?.events ?? []).filter((ev) => ev.t !== 'deal');
  const ev = evs[evs.length - 1];
  if (!ev) return null;
  const key = `${evs.length}:${JSON.stringify(ev)}`;
  const fresh = key !== lastActionKey;
  lastActionKey = key;
  return h(
    'div',
    { class: `last-action${fresh ? ' fresh' : ''}`, role: 'status', 'aria-live': 'polite' },
    h('span', { class: 'la-mark', text: '▸' }),
    h('span', { rawText: game.eventText(ev, makeCtx()) })
  );
}

function mainTableScrollSnapshot() {
  const table = document.getElementById('table-area');
  return table ? {left: table.scrollLeft, top: table.scrollTop} : null;
}

function restoreMainTableScroll(snapshot) {
  const table = document.getElementById('table-area');
  if (table && snapshot) {
    table.scrollLeft = snapshot.left;
    table.scrollTop = snapshot.top;
  }
}

function scrollSnapshot() {
  const counts = new Map();
  return [...app.querySelectorAll('[data-scroll-key]')].map((el) => {
    const key = el.dataset.scrollKey;
    const occurrence = counts.get(key) ?? 0;
    counts.set(key, occurrence + 1);
    return {key, occurrence, left: el.scrollLeft, top: el.scrollTop};
  });
}

function restoreScrollPositions(snapshot) {
  const saved = new Map(snapshot.map((p) => [`${p.key}:${p.occurrence}`, p]));
  const counts = new Map();
  for (const el of app.querySelectorAll('[data-scroll-key]')) {
    const key = el.dataset.scrollKey;
    const occurrence = counts.get(key) ?? 0;
    counts.set(key, occurrence + 1);
    const position = saved.get(`${key}:${occurrence}`);
    if (position) {
      el.scrollLeft = position.left;
      el.scrollTop = position.top;
    }
  }
}

function layoutHandFans() {
  for (const fan of app.querySelectorAll('[data-hand-fan]')) {
    const items = [...fan.children].map((child) => {
      if (!child.classList.contains('card')) {
        child.classList.add('fan-card');
        return child;
      }
      const wrapper = document.createElement('span');
      wrapper.className = 'fan-card';
      child.replaceWith(wrapper);
      wrapper.appendChild(child);
      return wrapper;
    });
    const narrow = typeof globalThis.matchMedia === 'function' &&
      globalThis.matchMedia('(max-width: 700px)').matches;
    const rows = handRowCount(items.length, {narrow});
    const layout = fanLayout(items.length, {cardWidth: 60, minStep: 44, rows});
    // With room to spare, spread the fan so more of each face shows: small
    // hands should read as cards, not as a stack of corner indices.
    const cols = layout[0]?.columns ?? 1;
    const avail = (fan.clientWidth || 360) - 24;
    const step = cols > 1 ? Math.min(56, Math.max(44, Math.floor((avail - 60) / (cols - 1)))) : 60;
    fan.classList.add('hand-fan');
    fan.classList.toggle('hand-fan-two-rows', rows === 2);
    fan.dataset.handRows = String(rows);
    fan.style.setProperty('--fan-card-width', '60px');
    fan.style.setProperty('--hand-columns', String(cols));
    fan.style.setProperty('--hand-step', `${step}px`);
    items.forEach((el, index) => {
      const position = layout[index];
      el.style.setProperty('--fan-step', `${step}px`);
      el.style.setProperty('--fan-lift', `${position.lift}px`);
      el.style.setProperty('--fan-angle', `${position.angle}deg`);
      el.style.setProperty('--selected-lift', `${position.selectedLift}px`);
      el.style.setProperty('--fan-index', index);
    });
  }
}

function refreshHandLayout() {
  pointerGestures?.cancel();
  const scrollPositions = scrollSnapshot();
  layoutHandFans();
  restoreScrollPositions(scrollPositions);
  scheduleTableFit();
}

function render() {
  // Full re-renders must not eat a half-typed chat message or its focus.
  const prevChat = document.getElementById('chat-input');
  const chatDraft = prevChat ? prevChat.value : null;
  const chatFocus = prevChat != null && document.activeElement === prevChat;
  const scrollPositions = scrollSnapshot();
  const tableScroll = mainTableScrollSnapshot();
  // When our turn begins on a phone, close the chat sheet so it never
  // covers the hand and actions we need mid-turn.
  const curTurn = view?.phase === 'playing' ? view.turnPlayerId : null;
  if (curTurn !== lastTurnId) {
    lastTurnId = curTurn;
    if (curTurn === meId() && chatOpen && matchMedia('(max-width: 900px)').matches) chatOpen = false;
  }
  const hadOverlay = overlayShown;
  pointerGestures?.cancel();
  app.textContent = '';
  document.body.classList.toggle('table-screen', screen === 'table');
  let tableView = null;
  if (screen === 'home') {
    showInfo = false;
    app.appendChild(renderHome());
  } else {
    showGamePick = false;
    tableView = renderTable();
    app.appendChild(tableView.header);
    app.appendChild(tableView.table);
    app.appendChild(tableView.dock);
    if (chatOpen) {
      const panel = chatPanel();
      const list = panel.querySelector('.chat-list');
      list.scrollTop = list.scrollHeight;
      app.appendChild(panel);
      if (chatDraft != null) {
        const input = document.getElementById('chat-input');
        if (input) {
          input.value = chatDraft;
          if (chatFocus) input.focus();
        }
      }
    }
  }
  if (showGamePick) app.appendChild(gamePickSheet());
  if (showRules) app.appendChild(rulesOverlay());
  if (showCredits) app.appendChild(creditsOverlay());
  if (showReload) app.appendChild(reloadOverlay());
  if (showInfo && tableView) app.appendChild(infoOverlay(tableView.info));
  const sheet = app.querySelector('.overlay .sheet');
  if (sheet && !hadOverlay) {
    // Dialog semantics + initial focus; Escape (below) closes the topmost.
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('tabindex', '-1');
    sheet.focus({preventScroll: true});
  } else if (!sheet && overlayShown) {
    // The trigger button was rebuilt by this render; focus its successor.
    const sel =
      overlayKind === 'gamepick'
        ? '.game-pick'
        : overlayKind === 'rules' && screen === 'home'
          ? '.rules-button'
          : overlayKind === 'credits' && screen === 'home'
            ? '.credits-button'
            : '.info-button';
    document.querySelector(sel)?.focus();
  }
  overlayKind = sheet
    ? showGamePick
      ? 'gamepick'
      : showReload
        ? 'reload'
        : showRules
          ? 'rules'
          : showCredits
            ? 'credits'
            : 'info'
    : null;
  overlayShown = Boolean(sheet);
  layoutHandFans();
  restoreScrollPositions(scrollPositions);
  restoreMainTableScroll(tableScroll);
  observeTableLayout();
}

function prepareHandPanel(panel, actions) {
  panel.classList.add('dock-hand-panel');
  const fan = [...panel.children].find((child) => child.hasAttribute('data-hand-fan'));
  if (!fan) return;
  // Action buttons and their hints belong above the fan, not below it.
  for (const child of [...panel.children]) {
    if (child === fan || child.classList.contains('panel-title')) continue;
    if (child.matches('.btn-row, .rank-pick, .slap-actions, .pick, .muted')) {
      actions.appendChild(child);
    }
  }
}

function layoutPanels(panels, {table, actions, hand, info}, {preserveBanners = false} = {}) {
  let status = '';
  const tablePanelCount = panels.filter(
    (panel) =>
      panel &&
      typeof panel !== 'string' &&
      (panel.matches('[data-table-area]') || panel.dataset?.layout === 'table')
  ).length;
  for (const panel of panels) {
    if (!panel) continue;
    if (typeof panel === 'string') {
      table.appendChild(document.createTextNode(panel));
      continue;
    }
    if (panel.classList.contains('banner')) {
      if (preserveBanners) {
        panel.classList.add('table-group');
        table.appendChild(panel);
      } else {
        const prompt = panel.querySelector('span')?.textContent?.trim() || panel.textContent.trim();
        if (!status && prompt) status = prompt;
        for (const button of [...panel.querySelectorAll('button')]) actions.appendChild(button);
        info.push(panel);
      }
      continue;
    }
    const region = panel.dataset?.layout;
    if (panel.matches('[data-table-area]') || region === 'table') {
      panel.classList.add('table-group');
      if (tablePanelCount === 1) panel.classList.add('table-wide');
      table.appendChild(panel);
    } else if (region === 'hand') {
      prepareHandPanel(panel, actions);
      hand.appendChild(panel);
    } else if (region === 'actions') {
      actions.appendChild(panel);
    } else if (region === 'info') {
      info.push(panel);
    } else if (panel.matches('button, .btn')) {
      actions.appendChild(panel);
    } else if (panel.querySelector('[data-hand-fan]')) {
      prepareHandPanel(panel, actions);
      hand.appendChild(panel);
    } else if (panel.querySelector('[data-gesture-source="flipped"]')) {
      actions.appendChild(panel);
    } else {
      panel.classList.add('table-group');
      table.appendChild(panel);
    }
  }
  return status;
}

function infoOverlay(extraPanels = []) {
  const close = () => {
    showInfo = false;
    render();
  };
  const openChat = () => {
    showInfo = false;
    showCredits = false;
    chatOpen = !chatOpen;
    chatUnread = 0;
    render();
  };
  const openRules = () => {
    showInfo = false;
    showRules = true;
    showReload = false;
    showCredits = false;
    render();
  };
  const openCredits = () => {
    showInfo = false;
    showRules = false;
    showReload = false;
    showCredits = true;
    render();
  };
  const openReload = () => {
    showInfo = false;
    showRules = false;
    showReload = true;
    showCredits = false;
    render();
  };
  return h(
    'div',
    {
      class: 'overlay info-overlay',
      onclick: (e) => {
        if (e.target.classList.contains('overlay')) close();
      },
    },
    h(
      'div',
      {class: 'sheet info-sheet'},
      h(
        'div',
        {class: 'sheet-head'},
        h('div', {class: 'sheet-title', text: 'Table info'}),
        h('button', {class: 'btn small ghost', onclick: close}, 'close')
      ),
      h(
        'div',
        {class: 'info-section'},
        h('div', {class: 'panel-title', text: 'Table menu'}),
        h(
          'div',
          {class: 'info-actions info-menu'},
          h('button', {class: 'btn wide ghost', onclick: copyInvite}, 'Copy invite link'),
          h(
            'button',
            {class: 'btn wide ghost', onclick: openChat},
            chatOpen ? 'Close chat' : chatUnread ? `Chat · ${chatUnread}` : 'Table chat'
          ),
          themeButton(),
          audioButton(),
          h('button', {class: 'btn wide ghost', onclick: openRules}, 'How to play'),
          h('button', {class: 'btn wide ghost', onclick: openCredits}, 'Credits'),
          h('button', {class: 'btn wide ghost', onclick: openReload}, 'Reload page'),
          h(
            'button',
            {
              class: 'btn wide ghost',
              onclick: () => {
                showInfo = false;
                leaveAll();
              },
            },
            'Leave table'
          )
        ),
        client
          ? h(
              'div',
              {class: 'connection-row'},
              h('span', {class: 'muted small', text: 'Your connection'}),
              h('span', {id: 'myq', title: 'your connection'}, dot(myRtt))
            )
          : null
      ),
      inviteFallbackUrl
        ? h(
            'div',
            {class: 'info-section'},
            h('div', {class: 'panel-title', text: 'Invite link'}),
            h('input', {
              class: 'invite-fallback',
              type: 'text',
              readonly: 'true',
              value: inviteFallbackUrl,
              'aria-label': 'Invite link',
              onfocus: (e) => e.target.select(),
            })
          )
        : null,
      h(
        'div',
        {class: 'info-section'},
        h('div', {class: 'panel-title', text: 'Players'}),
        playerStrip()
      ),
      extraPanels.length ? h('div', {class: 'info-section info-panels'}, ...extraPanels) : null,
      h('div', {class: 'info-actions'}, h('button', {class: 'btn wide', onclick: close}, 'Close'))
    )
  );
}

function renderTable() {
  const table = h('main', {
    id: 'table-area',
    'aria-label': 'Scrollable card table',
    'data-scroll-key': 'table-region',
  });
  const actions = h('section', {id: 'actions', 'aria-label': 'Table actions'});
  const handPanels = h('div', {class: 'hand-panels'});
  const info = [];
  let status = busy || turnNotice();
  const phase = view?.phase ?? lobby?.phase ?? 'lobby';
  table.classList.toggle('lobby-phase', phase === 'lobby');
  if (busy) {
    table.appendChild(h('div', {class: 'table-group empty'}, h('p', {text: busy})));
  } else {
    const content = phase === 'playing' ? playPanel() : phase === 'lobby' ? lobbyPanel() : overPanel();
    status =
      layoutPanels([...content.children], {table, actions, hand: handPanels, info}, {
        preserveBanners: phase !== 'playing',
      }) || status;
    if (view) {
      const strip = lastActionStrip();
      if (strip) info.push(strip);
      const score = scorePanel();
      if (score) info.push(score);
      const events = eventsPanel();
      if (events) info.push(events);
    }
  }
  if (!busy && view && phase !== 'lobby') {
    table.prepend(
      h(
        'div',
        {class: 'panel table-group table-status-strip', 'aria-label': 'Players, scores, and hand counts'},
        playerStrip({inGame: true})
      )
    );
  }
  const handSection = handPanels.children.length
    ? h(
        'section',
        {id: 'hand-section'},
        h(
          'div',
          {class: 'section-heading'},
          h('h2', {text: spectatorMode ? 'Table hand' : 'Your hand'}),
          h('span', {
            id: 'hand-count',
            text: tVar('{n} {unit}', {
              n: myHand.length,
              unit: t(myHand.length === 1 ? 'card' : 'cards'),
            }),
          })
        ),
        handPanels
      )
    : null;
  return {
    header: headerBar(status),
    table,
    dock: h(
      'footer',
      {id: 'bottom-dock', class: phase === 'playing' && view?.turnPlayerId === meId() ? 'your-turn' : ''},
      actions,
      handSection
    ),
    info,
  };
}

function scheduleTableFit() {
  if (tableFitFrame) cancelAnimationFrame(tableFitFrame);
  tableFitFrame = requestAnimationFrame(() => {
    tableFitFrame = 0;
    const table = document.getElementById('table-area');
    if (table) fitTableCards(table);
  });
}

function observeTableLayout() {
  if (tableResizeObserver) {
    tableResizeObserver.disconnect();
    const table = document.getElementById('table-area');
    if (table) tableResizeObserver.observe(table);
  }
  scheduleTableFit();
}

/** Standings for this browser profile: one entry per finished match. */
function maybeRecordMatch(v) {
  if (v?.phase !== 'matchOver') {
    recordedMatch = null;
    return;
  }
  // The table code and the last deal's seed make this unique to one match, so a
  // reload of this screen or the guest's tab cannot write the result again,
  // while a repeat scoreline in a later match still gets recorded.
  const sig = [
    session?.roomCode ?? '',
    v.activeGameId,
    v.round,
    v.winnerId,
    JSON.stringify(v.scores),
    v.dealSeed ?? v.dealCommit ?? '',
  ].join(':');
  if (recordedMatch === sig) return;
  recordedMatch = sig;
  // The store checks the same signature again: a reload of this screen, or the
  // guest's tab rendering it, finds the entry already there and writes nothing.
  recordMatch(
    {
      ts: Date.now(),
      gameName: game.name,
      winner: nameOf(v.winnerId),
      standings: v.players.map((p) => ({name: nameOf(p), score: v.scores[p] ?? 0})),
    },
    sig
  );
}

/** Table chat: bottom sheet over the table, text only, session-local. */
function chatPanel() {
  const input = h('input', {
    type: 'text',
    id: 'chat-input',
    class: 'chat-input',
    placeholder: 'Say something…',
    maxlength: '200',
    onkeydown: (e) => {
      if (e.key === 'Enter') submitChat(input);
    },
  });
  return h(
    'div',
    {class: 'chat-panel'},
    h(
      'div',
      {class: 'chat-list'},
      ...chatMsgs.map((m) =>
        h(
          'div',
          {class: 'chat-msg'},
          h('span', {class: 'chat-name', rawText: nameOf(m.pid)}),
          h('span', {rawText: m.text})
        )
      )
    ),
    h(
      'div',
      {class: 'chat-row'},
      input,
      h('button', {class: 'btn small', onclick: () => submitChat(input)}, 'Send')
    )
  );
}

function submitChat(input) {
  const text = input.value;
  if (!text.trim()) return;
  input.value = '';
  if (host) host.sendChat(text);
  else client?.sendChat(text);
}

// ---- boot ----

pointerGestures = createPointerGestures({
  root: app,
  getContext: makeCtx,
  getGame: () => game,
  onAction: (action) => submit(action),
  onStatus: (text) => toast(text),
});
if ('ResizeObserver' in window) {
  tableResizeObserver = new ResizeObserver(scheduleTableFit);
}
addEventListener('resize', refreshHandLayout);
addEventListener('orientationchange', refreshHandLayout);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (showReload) showReload = false;
  else if (showCredits) showCredits = false;
  else if (showRules) showRules = false;
  else if (showGamePick) showGamePick = false;
  else if (showInfo) showInfo = false;
  else if (chatOpen) chatOpen = false;
  else return;
  render();
});
function unlockAudio() {
  if (audio.enabled) void audio.unlock();
}
// Keep retrying: Firefox Android may not emit the first Pointer Event, and a
// suspended context can need a later touch/click gesture to resume.
addEventListener('pointerdown', unlockAudio);
addEventListener('touchstart', unlockAudio, {passive: true});
addEventListener('click', unlockAudio);
addEventListener('keydown', unlockAudio);
applyTheme();
loadLang();

const saved = loadSession();
if (saved?.game) game = GAMES.find((g) => g.id === saved.game) ?? DEFAULT_GAME;
const invite = parseInviteUrl(location.href);
inviteCode = invite.code ?? '';
if (invite.present) {
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete('table');
  history.replaceState(null, '', cleanUrl.href);
}

render();
// A direct invite takes precedence over a saved seat; otherwise restore it.
if (invite.present) {
  if (!invite.code) {
    toast('Enter the 4-character table code', 'bad');
  } else {
    const name = saved?.name || readTabName() || localStorage.getItem(NAME_KEY) || 'Player';
    joinTable(name, invite.code);
  }
} else if (saved?.roomCode && saved?.playerId) {
  joinTable(saved.name ?? 'Player', saved.roomCode, saved.spectator === true);
}