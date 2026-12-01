const SESSION_EXPIRED = 'session:expired';

export function emitSessionExpired() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED));
}

export function onSessionExpired(handler) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(SESSION_EXPIRED, handler);
  return () => window.removeEventListener(SESSION_EXPIRED, handler);
}
