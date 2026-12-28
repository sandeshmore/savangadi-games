// Local, synthesized audio cues. The shell supplies public views and the local
// player id; private hands and network messages never cross this boundary.

const STORAGE_KEY = 'savangadi-audio';
const VOLUME = 0.07;

const SOUNDS = {
  deal: {frequency: 261.63, duration: 0.22, type: 'sine'},
  draw: {frequency: 293.66, duration: 0.16, type: 'sine'},
  play: {frequency: 329.63, duration: 0.2, type: 'sine'},
  meld: {frequency: 349.23, duration: 0.22, type: 'sine'},
  discard: {frequency: 196, duration: 0.18, type: 'sine'},
  keep: {frequency: 220, duration: 0.18, type: 'sine'},
  pass: {frequency: 174.61, duration: 0.16, type: 'sine'},
  turn: {frequency: 392, duration: 0.24, type: 'sine'},
  win: {frequency: 440, duration: 0.32, type: 'sine'},
  end: {frequency: 261.63, duration: 0.3, type: 'sine'},
  error: {frequency: 146.83, duration: 0.24, type: 'sine'},
  challenge: {frequency: 220, duration: 0.26, type: 'sine'},
  trump: {frequency: 246.94, duration: 0.2, type: 'sine'},
  trick: {frequency: 293.66, duration: 0.24, type: 'sine'},
};

function readEnabled(storage) {
  try {
    return storage?.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function sameEvent(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Return only events appended since the previous public view. Event logs are
 * capped, so compare the longest matching tail/prefix overlap rather than
 * replaying the whole visible log. */
function appendedEvents(previousView, view) {
  const before = previousView?.events ?? [];
  const after = view?.events ?? [];
  let overlap = 0;
  for (let n = Math.min(before.length, after.length); n > 0; n--) {
    if (before.slice(-n).every((ev, i) => sameEvent(ev, after[i]))) {
      overlap = n;
      break;
    }
  }
  return after.slice(overlap);
}

export function createAudioCues({
  createContext,
  storage = globalThis.localStorage,
  unlockTimeoutMs = 1200,
} = {}) {
  let context = null;
  let enabled = readEnabled(storage);
  let lastState = null;
  let unlockPromise = null;
  let unlockTurn = false;

  function unlock() {
    if (!enabled) return Promise.resolve(false);
    // Coalesce simultaneous gestures, but never let a stalled resume() block
    // a later gesture from trying again.
    if (unlockPromise && unlockTurn) return unlockPromise;
    unlockTurn = true;
    queueMicrotask(() => {
      unlockTurn = false;
    });
    let timeout = null;
    const attempt = (async () => {
      try {
        if (!context) {
          if (createContext) {
            context = createContext();
          } else {
            const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
            if (!AudioContextClass) return false;
            context = new AudioContextClass();
          }
        }
        if (context.state !== 'running') {
          const resumed = Promise.resolve(context.resume()).then(
            () => true,
            () => false
          );
          const expired = new Promise((resolve) => {
            timeout = setTimeout(() => resolve(false), unlockTimeoutMs);
          });
          if (!(await Promise.race([resumed, expired]))) return false;
        }
        return enabled && context.state === 'running';
      } catch {
        return false;
      } finally {
        clearTimeout(timeout);
      }
    })().finally(() => {
      if (unlockPromise === attempt) unlockPromise = null;
    });
    unlockPromise = attempt;
    return attempt;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try {
      storage?.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    } catch {
      // The toggle still works when storage is unavailable.
    }
    return enabled;
  }

  function play(cue) {
    const sound = SOUNDS[cue];
    if (!enabled || !context || context.state !== 'running' || !sound) return false;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = sound.type;
      oscillator.frequency.setValueAtTime(sound.frequency, now);
      const attack = Math.min(0.05, sound.duration * 0.25);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(VOLUME, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + sound.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + sound.duration + 0.02);
      return true;
    } catch {
      // Audio is optional; a browser audio failure must not break a turn.
      return false;
    }
  }

  function onState({view, seq, tableKey, game, ctx}) {
    const previous = lastState;
    const current = {tableKey, gameId: game?.id, seq, view};
    const initial = !previous ||
      previous.tableKey !== tableKey ||
      previous.gameId !== game?.id ||
      typeof seq !== 'number' ||
      typeof previous.seq !== 'number';
    const stale = previous && typeof seq === 'number' && seq < previous.seq;
    const duplicate = previous && seq === previous.seq;
    const gap = previous && typeof seq === 'number' && seq > previous.seq + 1;

    // A stale snapshot must not move the baseline backwards. Other snapshots
    // become the baseline even when they are silent (initial, duplicate, gap,
    // or muted), so enabling sound never replays an old backlog.
    if (!stale) lastState = current;
    if (initial || stale || duplicate || gap || !enabled) return;

    const previousView = previous.view;
    for (const ev of appendedEvents(previousView, view)) {
      const cue = game?.audioCue?.(ev, ctx);
      if (cue) play(cue);
    }
    if (
      view.phase === 'playing' &&
      view.turnPlayerId === ctx?.me &&
      (previousView?.phase !== 'playing' || previousView?.turnPlayerId !== view.turnPlayerId)
    ) {
      play('turn');
    }
  }

  return {
    get enabled() {
      return enabled;
    },
    unlock,
    setEnabled,
    play,
    onState,
    reset() {
      lastState = null;
    },
  };
}
