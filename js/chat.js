// @ts-check
// tarn · chat: a conversation with something on the other side (an agent, a service) inside a board. The kit draws the history (the other side's
// messages as markdown), own messages with their send state, "working …", the input field and the send button. How messages travel is the board's
// job: createChat({ send }) gets the text, the board calls chat.setMessages(list) with what it fetched. The kit knows nothing about the other side.
// The bookkeeping lives in chat-data.js (tested without the DOM).
import './locales/shell.js';   // shell texts
import { h, cls } from './dom.js';
import { t } from './i18n.js';
import { fmtWhen } from './format.js';
import { icon } from './icons.js';
import { button } from './primitives.js';
import { textField } from './inputs.js';
import { card, empty } from './components.js';
import { markdown } from './markdown.js';
import { MAX_TEXT, createChatCore, sendState } from './chat-data.js';

/** @typedef {import('./chat-data.js').ChatMessage} ChatMessage */
/**
 * @typedef {{ send: (msg: { id: string, text: string }) => Promise<unknown> | unknown, maxlength?: number, staleAfterSec?: number,
 *   onDraft?: (text: string) => void, now?: () => number }} ChatOptions
 * send: the board's transport; it gets `{ id, text }` and returns a promise (rejects when the message did not leave). The same id comes back as the
 * message's `id` in the list the board delivers, which is how the kit knows the board has seen it. onDraft: the input text changed (typed, set with
 * setDraft, or emptied by sending).
 */
/**
 * @typedef {{ title?: string, sub?: string, actions?: any, agentName?: string, meName?: string, placeholder?: string, emptyText?: string,
 *   workingLabel?: string, sendLabel?: string, label?: string, className?: string }} ChatViewOptions
 */

/**
 * Chat controller. Create it once for the page (module level in the board): it keeps messages and draft while the view is drawn again.
 *   const chat = createChat({ send: ({ id, text }) => post('/api/chat/send', { id, text }) });
 *   chat.setMessages(data.messages, { working: data.working });   // on every fetch
 *   chat.view({ agentName: 'Assistant' })                         // the element, as often as the view is drawn
 *   chat.setDraft('Some text')                                    // fill the input from outside
 * @param {ChatOptions} o
 */
export function createChat({ send, maxlength = MAX_TEXT, staleAfterSec, onDraft, now = Date.now }) {
  /** @type {Set<{ fn: (kind: string, source?: unknown) => void, root: Element, seen: boolean, misses: number }>} */ const subs = new Set();

  /** @param {string} kind @param {unknown} [source] */
  function notify(kind, source) {
    for (const s of [...subs]) {
      if (s.root.isConnected) s.seen = true;
      else if (s.seen || ++s.misses > 50) { subs.delete(s); continue; }
      s.fn(kind, source);
    }
  }
  /** @param {Element} root @param {(kind: string, source?: unknown) => void} fn */
  function subscribe(root, fn) { subs.add({ fn, root, seen: false, misses: 0 }); }

  const core = createChatCore({ send, maxlength, staleAfterSec, onDraft, now, emit: notify });
  const chat = Object.assign(core, { view });

  /** @param {ChatViewOptions} [o] */
  function view(o = {}) {
    /** @type {Map<string, { sig: string, el: HTMLElement }>} */ const cache = new Map();
    const log = h('div', { class: 'tn-chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': o.label ?? t('chat.label'), tabindex: '0' });
    const input = textField({ rows: 3, placeholder: o.placeholder ?? t('chat.placeholder'), label: t('chat.input'), maxlength,
      onInput: (v) => core.setDraft(v, 'input') });
    const sendBtn = button(o.sendLabel ?? t('chat.send'), { variant: 'primary', icon: 'send', type: 'submit' });
    const form = h('form', { class: 'tn-chat-compose', onsubmit: (/** @type {Event} */ e) => { e.preventDefault(); submit(); } }, input, sendBtn);
    const root = card({ title: o.title, sub: o.sub, actions: o.actions, flush: true, className: cls('tn-chat', o.className) }, log, form);

    function submit() {
      if (!chat.draft().trim()) { input.focusEl.focus(); return; }
      chat.send();
      input.focusEl.focus();
    }
    input.focusEl.addEventListener('keydown', (/** @type {Event} */ ev) => {
      const e = /** @type {KeyboardEvent} */ (ev);
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); submit(); }
    });

    /** @param {ChatMessage} m */
    function messageEl(m) {
      const at = now();
      const state = sendState(m, at, staleAfterSec);
      const time = m.at ? fmtWhen(m.at, at) : '';
      const sig = `${m.role}|${m.text}|${state}|${time}`;
      const hit = cache.get(m.id);
      if (hit && hit.sig === sig) return hit.el;
      const who = m.role === 'me' ? (o.meName ?? t('chat.you')) : m.role === 'error' ? t('chat.error') : (o.agentName ?? t('chat.agent'));
      const whoEl = h('span', { class: 'tn-chat-who' }, m.role === 'error' ? icon('alert', { size: 14 }) : null, who);
      /** @type {any[]} */ const status = [];
      if (state === 'sending') { const s = icon('spinner', { size: 12 }); s.classList.add('tn-spin'); status.push(s, h('span', null, t('chat.sending'))); }
      else if (state === 'sent') status.push(h('span', null, t('chat.sent')));
      else if (state === 'stale') status.push(icon('clock', { size: 12 }), h('span', null, t('chat.stale')));
      else if (state === 'failed') status.push(icon('alert', { size: 12 }), h('span', null, t('chat.failed')),
        button(t('chat.retry'), { small: true, onClick: () => chat.retry(m.id) }));
      const meta = h('div', { class: 'tn-chat-meta' }, whoEl, time && h('span', { class: 'tn-chat-time' }, time),
        status.length ? h('span', { class: cls('tn-chat-state', state === 'failed' && 'is-bad', state === 'stale' && 'is-warn') }, status) : null);
      const body = m.role === 'me' ? h('div', { class: 'tn-chat-text' }, m.text)
        : m.role === 'error' ? h('div', { class: 'tn-chat-text' }, m.text)
          : markdown(m.text, { compact: true });
      const el = h('article', { class: cls('tn-chat-msg', `is-${m.role}`), 'data-id': m.id }, meta, h('div', { class: 'tn-chat-body' }, body));
      cache.set(m.id, { sig, el });
      return el;
    }
    function renderLog(forceEnd = false) {
      const msgs = chat.messages();
      const atEnd = !log.isConnected || log.scrollHeight - log.scrollTop - log.clientHeight < 48;
      const ids = new Set(msgs.map((m) => m.id));
      for (const k of cache.keys()) if (!ids.has(k)) cache.delete(k);
      const kids = msgs.map(messageEl);
      if (chat.working()) {
        const s = icon('spinner', { size: 14 }); s.classList.add('tn-spin');
        kids.push(h('div', { class: 'tn-chat-working', role: 'status' }, s, h('span', null, o.workingLabel ?? t('chat.working'))));
      }
      if (!kids.length) kids.push(empty({ compact: true, title: o.emptyText ?? t('chat.empty') }));
      log.replaceChildren(...kids);
      if (atEnd || forceEnd) { log.scrollTop = log.scrollHeight; if (!log.isConnected) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); }
    }
    function renderSend() { sendBtn.disabled = !chat.draft().trim(); }
    renderLog(); renderSend();
    input.setValue(chat.draft());
    subscribe(root, (kind, source) => {
      if (kind === 'messages') renderLog(source === 'own');
      else if (kind === 'draft') { if (source !== 'input') input.setValue(chat.draft()); renderSend(); }
    });
    return Object.assign(root, { focus: () => input.focusEl.focus(), scrollToEnd: () => renderLog(true) });
  }

  return chat;
}
