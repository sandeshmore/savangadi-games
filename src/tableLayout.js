// DOM-only table presentation helpers. Game state and network code stay out of
// this module; the shell owns the scrollable public-table region.

const BASE_CARD_WIDTH = 38;
const BASE_CARD_HEIGHT = 54;
const MIN_SCALE = 0.85;
// A sparse table grows cards, but not into caricatures: past ~2.4x a single
// featured card outweighs the hand and the pair strip reads as one sliver.
const MAX_SCALE = 2.4;

export function tableScrollState(table) {
  const maxTop = Math.max(0, table.scrollHeight - table.clientHeight);
  const maxLeft = Math.max(0, table.scrollWidth - table.clientWidth);
  return {
    top: maxTop ? table.scrollTop / maxTop : 0,
    left: maxLeft ? table.scrollLeft / maxLeft : 0,
  };
}

export function restoreTableScroll(table, scroll = {top: 0, left: 0}) {
  const maxTop = Math.max(0, table.scrollHeight - table.clientHeight);
  const maxLeft = Math.max(0, table.scrollWidth - table.clientWidth);
  table.scrollTop = scroll.top * maxTop;
  table.scrollLeft = scroll.left * maxLeft;
}

export function applyTableScale(table, scale) {
  table.style.setProperty('--table-card-w', `${Math.round(BASE_CARD_WIDTH * scale)}px`);
  table.style.setProperty('--table-card-h', `${Math.round(BASE_CARD_HEIGHT * scale)}px`);
  table.style.setProperty('--table-card-pad', `${Math.max(2, Math.round(3 * scale))}px`);
  table.style.setProperty('--table-rank-size', `${Math.max(10, Math.round(12 * scale))}px`);
  table.style.setProperty('--table-suit-size', `${Math.max(10, Math.round(12 * scale))}px`);
  table.style.setProperty('--table-pip-size', `${Math.max(18, Math.round(20 * scale))}px`);
  table.style.setProperty('--table-card-gap', `${Math.max(3, Math.round(5 * scale))}px`);
}

/**
 * Fit public cards to the available table area without making them smaller
 * than the readable minimum. Crowded tables retain a two-axis scrollbar and
 * keep the same relative scroll position across re-renders and resizes.
 */
export function fitTableCards(table, scrollState = null) {
  if (!table) return;
  const scroll = scrollState ?? tableScrollState(table);
  for (const card of table.querySelectorAll('.card')) {
    // Draw buttons, hand cards and the scrolling pile strip keep their own
    // readable sizing; scaling them down turns the deal into noise.
    if (
      card.closest('button, [data-hand-fan], [data-gesture-source="flipped"], [data-pile-strip]')
    )
      continue;
    card.classList.add('table-card');
  }
  const cardCount = table.querySelectorAll('.table-card').length;
  const area = Math.max(1, table.clientWidth * table.clientHeight);
  const density = cardCount ? (cardCount * BASE_CARD_WIDTH * BASE_CARD_HEIGHT) / area : 0;
  let scale = cardCount
    ? Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.sqrt(0.62 / Math.max(density, 0.001))))
    : 1;
  let bestFit = null;
  table.classList.remove('table-centered');

  // Start with the density estimate, then use real layout measurements. If
  // even the minimum overflows, leave the minimum in place and let the table
  // scroll instead of making ranks and suits unreadable.
  for (let attempt = 0; attempt < 10; attempt++) {
    applyTableScale(table, scale);
    const overflow =
      table.scrollWidth > table.clientWidth + 1 || table.scrollHeight > table.clientHeight + 1;
    if (!overflow) {
      bestFit = scale;
      if (scale >= MAX_SCALE) break;
      scale = Math.min(MAX_SCALE, scale * 1.12);
    } else {
      if (bestFit !== null || scale <= MIN_SCALE) break;
      scale = Math.max(MIN_SCALE, scale * 0.85);
    }
  }
  if (bestFit !== null) scale = bestFit;
  applyTableScale(table, scale);
  table.classList.toggle(
    'table-centered',
    cardCount > 0 &&
      table.scrollHeight <= table.clientHeight + 1 &&
      table.scrollWidth <= table.clientWidth + 1,
  );
  restoreTableScroll(table, scroll);
}
