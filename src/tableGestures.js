// Pure table presentation and gesture policy shared by the shell and tests.
// No DOM, network, timers, or game state live here.

export function fanLayout(count, {cardWidth = 76, minStep = 48, rows = 1} = {}) {
  if (!Number.isFinite(count) || count <= 0) return [];
  const total = Math.max(1, Math.floor(count));
  const requestedRows = Number.isFinite(rows) ? Math.max(1, Math.floor(rows)) : 1;
  const rowCount = Math.min(requestedRows, total);
  const columns = Math.ceil(total / rowCount);
  return Array.from({length: total}, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const inRow = Math.min(columns, total - row * columns);
    const overlap = inRow > 20 ? 48 : inRow > 13 ? 38 : 26;
    const step = Math.max(minStep, cardWidth - overlap);
    const middle = (inRow - 1) / 2;
    const offset = middle ? (column - middle) / middle : 0;
    return {
      index,
      row,
      column,
      rowCount,
      columns,
      step,
      overlap: cardWidth - step,
      angle: offset * 9,
      lift: inRow === 1 ? 0 : (1 - Math.abs(offset)) * 8,
      selectedLift: 18,
    };
  });
}

/** Use a second row only when a narrow screen has a hand worth splitting. */
export function handRowCount(count, {narrow = false} = {}) {
  return narrow && Number.isFinite(count) && count > 6 ? 2 : 1;
}

// A drop must travel upward toward the table. A flick may finish outside the
// table, but needs both distance and speed. Invalid coordinates never become a
// gesture; an over-table drop does not require a duration.
export function isTableGesture(
  {dx = 0, dy = 0, duration = 0, overTable = false} = {},
  {minDropDistance = 24, minFlickDistance = 48, minFlickVelocity = 0.2} = {},
) {
  const values = [dx, dy, duration, minDropDistance, minFlickDistance, minFlickVelocity];
  if (!values.every(Number.isFinite)) return false;
  if (duration < 0 || minDropDistance < 0 || minFlickDistance < 0 || minFlickVelocity < 0) {
    return false;
  }
  const upward = -dy;
  const upwardDominant = upward >= Math.abs(dx) * 0.65;
  if (upward <= 0 || !upwardDominant) return false;
  if (overTable) return upward >= minDropDistance;
  return (
    upward >= minFlickDistance &&
    duration > 0 &&
    upward / duration >= minFlickVelocity
  );
}
