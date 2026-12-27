import {isTableGesture} from './tableGestures.js';

const samePublicCard = (a, b) =>
  a === b ||
  Boolean(
    a &&
      b &&
      a.rank === b.rank &&
      a.suit === b.suit &&
      (a.deck ?? 1) === (b.deck ?? 1) &&
      (a.id == null || b.id == null || a.id === b.id),
  );

/**
 * Delegated pointer gestures for the persistent #app root. Game modules opt in
 * with gestureAction(ctx, card, zone, index, source); they return the same
 * targeted action object as their buttons, without a playerId.
 */
export function createPointerGestures({
  root,
  getContext,
  getGame,
  onAction = () => {},
  onStatus = () => {},
}) {
  let gesture = null;
  let ghost = null;
  let suppressClick = false;
  let suppressionTimer = null;

  const canGesture = (ctx, game) => {
    const seat = ctx?.lobby?.players?.find((p) => p.playerId === ctx.me);
    return Boolean(
      ctx?.v &&
        ctx.me &&
        seat &&
        !ctx.spectator &&
        !seat.waiting &&
        !seat.spectator &&
        ctx.v.phase === 'playing' &&
        ctx.v.turnPlayerId === ctx.me &&
        typeof game?.gestureAction === 'function',
    );
  };

  const clearSuppressionTimer = () => {
    if (suppressionTimer != null) clearTimeout(suppressionTimer);
    suppressionTimer = null;
  };

  const suppressNextClick = () => {
    suppressClick = true;
    clearSuppressionTimer();
    // The fallback expires if a browser does not emit a compatibility click.
    // A subsequent deliberate pointerdown clears it immediately.
    suppressionTimer = setTimeout(() => {
      suppressClick = false;
      suppressionTimer = null;
    }, 1000);
  };

  const actionFor = (card, zone, index, source) => {
    const ctx = getContext();
    const game = getGame();
    if (!canGesture(ctx, game)) return null;
    if (source === 'hand') {
      if (!Number.isInteger(index) || ctx.myHand?.[index] !== card) return null;
    } else if (source === 'table') {
      if (!samePublicCard(ctx.v.flipped, card)) return null;
    } else {
      return null;
    }
    return game.gestureAction(ctx, card, zone, index, source) ?? null;
  };

  const zones = () => [...root.querySelectorAll('[data-drop-zone]')];

  const highlightZones = () => {
    if (!gesture) return;
    for (const zoneEl of zones()) {
      const legal = Boolean(
        actionFor(gesture.card, zoneEl.dataset.dropZone, gesture.index, gesture.source),
      );
      zoneEl.classList.toggle('gesture-legal', legal);
    }
  };

  const dropTargetAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el || !root.contains(el)) return {overTable: false, zone: null, zoneEl: null, tableEl: null};
    const zoneEl = el.closest('[data-drop-zone]');
    const tableEl = el.closest('[data-table-area]');
    return {
      overTable: Boolean(zoneEl || tableEl),
      zone: zoneEl?.dataset.dropZone ?? null,
      zoneEl,
      tableEl,
    };
  };

  const setTarget = (target) => {
    for (const el of root.querySelectorAll('[data-table-area]')) {
      el.classList.toggle(
        'gesture-over',
        target.overTable && (el === target.tableEl || el.contains(target.tableEl)),
      );
    }
    for (const el of zones()) el.classList.toggle('gesture-hover', el === target.zoneEl);
  };

  const moveGhost = (x, y) => {
    if (!ghost || !gesture) return;
    const width = ghost.offsetWidth;
    const height = ghost.offsetHeight;
    const angle = Math.max(-8, Math.min(8, (x - gesture.startX) * 0.04));
    ghost.style.transform = `translate3d(${x - width / 2}px, ${y - height / 2}px, 0) rotate(${angle}deg)`;
  };

  const clear = () => {
    if (gesture?.el?.hasPointerCapture?.(gesture.pointerId)) {
      try {
        gesture.el.releasePointerCapture(gesture.pointerId);
      } catch {
        // The element may already have been replaced by a render.
      }
    }
    gesture?.el?.classList.remove('gesture-source');
    ghost?.remove();
    ghost = null;
    root.classList.remove('gesture-active');
    for (const el of root.querySelectorAll('.gesture-legal, .gesture-hover, .gesture-over, .gesture-active')) {
      el.classList.remove('gesture-legal', 'gesture-hover', 'gesture-over', 'gesture-active');
    }
    gesture = null;
  };

  const begin = () => {
    const ctx = getContext();
    gesture.active = true;
    if (typeof ctx.cardEl === 'function') {
      ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.appendChild(ctx.cardEl(gesture.card));
      document.body.appendChild(ghost);
    }
    gesture.el.classList.add('gesture-source');
    root.classList.add('gesture-active');
    for (const el of root.querySelectorAll('[data-table-area]')) el.classList.add('gesture-active');
    highlightZones();
    try {
      gesture.el.setPointerCapture?.(gesture.pointerId);
    } catch {
      // Pointer capture is an enhancement; window listeners still handle it.
    }
    moveGhost(gesture.lastX, gesture.lastY);
  };

  const onPointerDown = (event) => {
    if (event.isPrimary === false) return;
    // A new deliberate tap always gets its click back after a prior drag.
    if (suppressClick) {
      suppressClick = false;
      clearSuppressionTimer();
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (gesture) return;
    const el = event.target?.closest?.('[data-gesture-index], [data-gesture-source="flipped"]');
    if (!el || !root.contains(el)) return;
    const ctx = getContext();
    const game = getGame();
    if (!canGesture(ctx, game)) return;
    const source = el.hasAttribute('data-gesture-index') ? 'hand' : 'table';
    const index = source === 'hand' ? Number(el.dataset.gestureIndex) : null;
    const card = source === 'hand' ? ctx.myHand?.[index] : ctx.v.flipped;
    if (!card || (source === 'hand' && !Number.isInteger(index))) return;
    if (source === 'hand') {
      if (!actionFor(card, null, index, source)) return;
    } else if (!zones().some((zoneEl) => actionFor(card, zoneEl.dataset.dropZone, null, source))) {
      return;
    }
    gesture = {
      el,
      card,
      index,
      source,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      startTime: performance.now(),
      moved: false,
      active: false,
    };
  };

  const onPointerMove = (event) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) gesture.moved = true;
    if (!gesture.active) {
      if (gesture.source === 'table') {
        if (Math.hypot(dx, dy) < 12) return;
      } else if (dy >= -12 || -dy < Math.abs(dx) * 0.55) {
        return;
      }
      begin();
    }
    event.preventDefault();
    moveGhost(event.clientX, event.clientY);
    setTarget(dropTargetAt(event.clientX, event.clientY));
  };

  const onPointerUp = (event) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const current = gesture;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    const duration = Math.max(1, performance.now() - current.startTime);
    const target = dropTargetAt(event.clientX, event.clientY);
    if (!current.active) {
      if (current.moved) suppressNextClick();
      clear();
      return;
    }
    const shouldPlay =
      current.source === 'table' && target.zone
        ? true
        : isTableGesture({dx, dy, duration, overTable: target.overTable});
    const action = shouldPlay
      ? actionFor(current.card, target.zone, current.index, current.source)
      : null;
    clear();
    suppressNextClick();
    if (!shouldPlay) {
      onStatus('Drop upward on the table, or flick toward it.');
      return;
    }
    if (current.source === 'table' && !target.zone) {
      onStatus('Drop on a highlighted pile or the centre.');
      return;
    }
    if (!action) {
      onStatus('That card or pile is not legal right now.');
      return;
    }
    onAction(action);
  };

  const onPointerCancel = (event) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const hadGesture = Boolean(gesture.moved || gesture.active);
    clear();
    if (hadGesture) suppressNextClick();
  };

  const onClickCapture = (event) => {
    if (!suppressClick) return;
    // Keyboard/programmatic clicks have no compatibility pointer sequence;
    // never swallow those as the tail of a completed drag.
    if (event.detail === 0) {
      suppressClick = false;
      clearSuppressionTimer();
      return;
    }
    suppressClick = false;
    clearSuppressionTimer();
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const cancel = () => {
    const hadGesture = Boolean(gesture);
    clear();
    if (hadGesture) suppressNextClick();
  };

  const destroy = () => {
    clear();
    clearSuppressionTimer();
    root.removeEventListener('pointerdown', onPointerDown);
    root.removeEventListener('click', onClickCapture, true);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
  };

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('click', onClickCapture, true);
  window.addEventListener('pointermove', onPointerMove, {passive: false});
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);

  return {cancel, destroy};
}
