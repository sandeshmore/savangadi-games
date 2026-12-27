import {normalizeRoomCode} from './protocol.js';

/** Build a shareable link for the current app path. Invalid codes return null. */
export function buildInviteUrl(roomCode, currentHref) {
  const code = normalizeRoomCode(roomCode);
  if (!code) return null;
  const url = new URL(currentHref);
  url.search = '';
  url.hash = '';
  url.searchParams.set('table', code);
  return url.href;
}

/** Keep missing and invalid invites distinct so boot can suppress auto-rejoin. */
export function parseInviteUrl(currentHref) {
  const url = new URL(currentHref);
  if (!url.searchParams.has('table')) return {present: false, code: null};
  return {present: true, code: normalizeRoomCode(url.searchParams.get('table'))};
}
