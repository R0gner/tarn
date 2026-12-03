// @ts-check
// tarn · chat bookkeeping, no DOM (tested in Node): which messages to show and the send state of own messages.
// The DOM part is chat.js. Nothing here knows who the other side is or how messages travel: the board delivers `messages` and sends through its own transport.

/** @typedef {'me' | 'agent' | 'error'} ChatRole */
/** @typedef {'sending' | 'sent' | 'failed'} ChatState */
/** @typedef {{ id: string, role: ChatRole, text: string, at: number, state?: ChatState }} ChatMessage */

export const CHAT_ROLES = Object.freeze(['me', 'agent', 'error']);
/** A message that left this page and is not in the board's list after this long counts as "not picked up" (seconds). */
export const STALE_AFTER_SEC = 120;
/** Longest message a board may be asked to carry (characters); the board can set its own limit. */
export const MAX_TEXT = 8000;

/**
 * Board data → messages the chat can draw: only known roles, text as string, a time, unique ids (the first wins), oldest first.
 * Accepts `at` or `atMs`. Entries that are not objects or carry no id are dropped.
 * @param {any} list
 * @returns {ChatMessage[]}
 */
export function normalizeMessages(list) {
  if (!Array.isArray(list)) return [];
  /** @type {Map<string, { m: ChatMessage, i: number }>} */
  const seen = new Map();
  list.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id || seen.has(raw.id)) return;
    /** @type {ChatMessage} */
    const m = {
      id: raw.id, role: CHAT_ROLES.includes(raw.role) ? raw.role : 'agent', text: typeof raw.text === 'string' ? raw.text : String(raw.text ?? ''),
      at: Number.isFinite(raw.at) ? raw.at : Number.isFinite(raw.atMs) ? raw.atMs : 0,
    };
    if (raw.state != null) m.state = raw.state;
    seen.set(m.id, { m, i });
  });
  return [...seen.values()].sort((a, b) => a.m.at - b.m.at || a.i - b.i).map((e) => e.m);
}

/**
 * The list to draw: the board's messages plus own messages that the board has not confirmed yet (same id), oldest first.
 * An own message the board already lists is shown from the board's copy (its state wins).
 * @param {ChatMessage[]} server
 * @param {ChatMessage[]} local
 * @returns {ChatMessage[]}
 */
export function mergeMessages(server, local) {
  const ids = new Set(server.map((m) => m.id));
  const open = local.filter((m) => !ids.has(m.id));
  return normalizeMessages([...server, ...open]);
}

/**
 * Send state of an own message for display: 'sending' | 'sent' | 'failed' | 'stale' | null (nothing to say).
 * A message that was sent but is still missing from the board after STALE_AFTER_SEC is 'stale'.
 * @param {ChatMessage} m
 * @param {number} now
 * @param {number} [staleAfterSec]
 * @returns {'sending' | 'sent' | 'failed' | 'stale' | null}
 */
export function sendState(m, now, staleAfterSec = STALE_AFTER_SEC) {
  if (m.role !== 'me') return null;
  if (m.state === 'failed' || m.state === 'sending') return m.state;
  if (m.state === 'sent') return now - m.at > staleAfterSec * 1000 ? 'stale' : 'sent';
  return null;
}

/**
 * Whether the other side is expected to be working: the board says so, or an own message is on its way (not yet in the board's list and not
 * stale; a message nobody picked up must not show "working" for ever).
 * @param {boolean} boardWorking @param {ChatMessage[]} local @param {Set<string>} [serverIds] @param {number} [now] @param {number} [staleAfterSec]
 */
export function isWorking(boardWorking, local, serverIds = new Set(), now = Date.now(), staleAfterSec = STALE_AFTER_SEC) {
  return !!boardWorking || local.some((m) => !serverIds.has(m.id) && (m.state === 'sending' || (m.state === 'sent' && now - m.at <= staleAfterSec * 1000)));
}

/** Random-enough message id (lowercase letters, digits, dashes) for boards without crypto.randomUUID. */
export function newMessageId(now = Date.now(), rnd = Math.random) {
  return `m-${now.toString(36)}-${Math.floor(rnd() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

/**
 * The state of a chat without any DOM: the board's messages, own messages on their way, the input text. chat.js draws it and passes `emit(kind, source)`
 * ('messages' | 'draft'; source 'own' for sending and its result, 'input' | 'api' | 'send' for the text) to redraw.
 * @param {{ send: (msg: { id: string, text: string }) => Promise<unknown> | unknown, maxlength?: number, staleAfterSec?: number,
 *   onDraft?: (text: string) => void, now?: () => number, emit?: (kind: string, source?: string) => void }} o
 */
export function createChatCore({ send, maxlength = MAX_TEXT, staleAfterSec, onDraft, now = Date.now, emit = () => {} }) {
  /** @type {ChatMessage[]} */ let server = [];
  /** @type {ChatMessage[]} */ let local = [];
  let boardWorking = false, draft = '';
  const serverIds = () => new Set(server.map((m) => m.id));

  /** @param {string} text @param {string} source */
  function setDraft(text, source = 'api') {
    draft = text ?? '';
    emit('draft', source);
    if (onDraft) onDraft(draft);
  }
  /** @param {ChatMessage} m */
  async function deliver(m) {
    try {
      await send({ id: m.id, text: m.text });
      if (local.includes(m)) m.state = 'sent';
    } catch {
      m.state = 'failed';
    }
    emit('messages', 'own');
    return m.state === 'sent';
  }

  return {
    /** The messages to draw: the board's plus own ones it has not confirmed yet. */
    messages: () => mergeMessages(server, local),
    working: () => isWorking(boardWorking, local, serverIds(), now(), staleAfterSec),
    /** What the board delivered. `working`: the other side is busy (from the board's data). */
    setMessages(/** @type {any} */ list, { working = false } = {}) {
      server = normalizeMessages(list);
      boardWorking = !!working;
      const ids = serverIds();
      local = local.filter((m) => !ids.has(m.id));
      emit('messages');
    },
    draft: () => draft,
    /** Set the input text from outside (the field shows it at once). */
    setDraft,
    /** Send `text` (default: the input). Own message appears at once; resolves true when the board took it. */
    async send(/** @type {string} */ text = draft) {
      const body = String(text).trim();
      if (!body || body.length > maxlength) return false;
      /** @type {ChatMessage} */
      const m = { id: newMessageId(now()), role: 'me', text: body, at: now(), state: 'sending' };
      local.push(m);
      setDraft('', 'send');
      emit('messages', 'own');
      return deliver(m);
    },
    /** Send a failed own message again (same id, so the board counts it once). */
    retry(/** @type {string} */ id) {
      const m = local.find((x) => x.id === id && x.state === 'failed');
      if (!m) return Promise.resolve(false);
      m.state = 'sending';
      emit('messages', 'own');
      return deliver(m);
    },
  };
}
