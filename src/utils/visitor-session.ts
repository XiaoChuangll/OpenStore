const SESSION_KEY = 'openstore_visit_session';
const SESSION_IDLE_MS = 30 * 60 * 1000;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

export interface VisitorSession {
  id: string;
  startedAt: number;
  lastSeenAt: number;
}

let memorySession: VisitorSession | null = null;
let listenersBound = false;
let lastEndSentAt = 0;

const makeSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
};

const readSession = (): VisitorSession | null => {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return memorySession;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.startedAt !== 'number' ||
      typeof parsed.lastSeenAt !== 'number'
    ) {
      return memorySession;
    }
    return parsed as VisitorSession;
  } catch {
    return memorySession;
  }
};

const writeSession = (session: VisitorSession) => {
  memorySession = session;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // 无痕模式或存储不可用时只保留内存会话
  }
};

export const getCurrentVisitorSession = (): VisitorSession => {
  const now = Date.now();
  const existing = readSession();
  const expired = !existing || now - existing.lastSeenAt > SESSION_IDLE_MS;
  const session = expired
    ? { id: makeSessionId(), startedAt: now, lastSeenAt: now }
    : { ...existing, lastSeenAt: now };
  writeSession(session);
  return session;
};

export const visitorSessionElapsedMs = (session: VisitorSession) =>
  Math.min(MAX_DURATION_MS, Math.max(0, Date.now() - session.startedAt));

const sendSessionEnd = () => {
  const session = readSession();
  if (!session) return;

  const now = Date.now();
  if (now - lastEndSentAt < 1000) return;
  lastEndSentAt = now;

  const body = JSON.stringify({
    session_id: session.id,
    duration_ms: Math.min(MAX_DURATION_MS, Math.max(0, now - session.startedAt)),
  });

  if (typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon('/api/public/track-end', blob)) return;
  }

  void fetch('/api/public/track-end', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
};

export const initVisitorSessionTracking = () => {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  window.addEventListener('pagehide', sendSessionEnd);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendSessionEnd();
  });
};
