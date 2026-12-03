// tarn · gallery: chat (createChat) in all states. The transport is a simulation: the "other side" answers a moment after sending.
import { h, card, button, createChat } from '../js/tarn.js';

const code = (txt) => h('pre', { class: 'g-code' }, txt.trim());
const demo = (title, usage, ...stage) => card({ title }, h('div', { class: 'g-demo' }, stage, usage && code(usage)));
const state = (label, el) => h('div', { class: 'g-state' }, el, h('span', { class: 'g-state-l' }, label));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const min = 60e3;

const REPORT = `**Weekly check**: 3 points need a decision.

- Cache service 2.4.1 → 2.4.3 (patch)
- Proxy 2.11.4 → 2.11.5 (patch, restart)
- Database 16 → 17 (major, **needs backup first**)

Which of them may I do?`;

/** A conversation with `n` messages, the last one the other side's. */
function history(now) {
  return [
    { id: 'a1', role: 'agent', text: REPORT, at: now - 95 * min },
    { id: 'm1', role: 'me', text: 'Do the first two. Database later.', at: now - 90 * min },
    { id: 'a2', role: 'agent', text: 'Done: cache service and proxy are updated and healthy. The database stays on 16.', at: now - 84 * min },
  ];
}

export function viewChat(now = Date.now()) {
  // 1 history
  const c1 = createChat({ send: () => Promise.resolve() });
  c1.setMessages(history(now));

  // 2 working: the board says the other side is busy
  const c2 = createChat({ send: () => Promise.resolve() });
  c2.setMessages(history(now).slice(0, 2), { working: true });

  // 3 failed send, and an error message from the board
  const c3 = createChat({ send: () => Promise.reject(new Error('offline')) });
  c3.setMessages([...history(now).slice(0, 2), { id: 'e1', role: 'error', text: 'The other side did not answer within 10 minutes.', at: now - 60 * min }]);
  c3.send('Is anybody there?');

  // 4 empty
  const c4 = createChat({ send: () => Promise.resolve() });

  // 5 text set from outside
  const c5 = createChat({ send: () => Promise.resolve() });
  c5.setMessages(history(now).slice(0, 1));
  c5.setDraft('Go ahead with:\n- Cache service 2.4.1 → 2.4.3\n- Proxy 2.11.4 → 2.11.5\n\n');

  // 6 live: the simulated other side answers after a moment
  const live = createChat({
    send: async ({ id, text }) => {
      await sleep(700);
      msgs.push({ id, role: 'me', text, at: Date.now() });
      working = true; live.setMessages(msgs, { working });
      sleep(1500).then(() => { msgs.push({ id: `r${msgs.length}`, role: 'agent', text: `You wrote: **${text.split('\n')[0]}**`, at: Date.now() }); working = false; live.setMessages(msgs, { working }); });
    },
  });
  const msgs = history(now).slice(0, 1); let working = false;
  live.setMessages(msgs);

  const opts = { agentName: 'Assistant' };
  return [
    h('p', { class: 'g-intro' }, 'createChat({ send }) for a conversation with an agent or a service. The kit draws the history, the input and the send state; the board sends and fetches messages itself (transport) and hands the list over with setMessages().'),
    demo('chat.view()', `const chat = createChat({ send: ({ id, text }) => post('/api/chat', { id, text }) })
chat.setMessages(list, { working })     // on every fetch; messages: { id, role: 'agent' | 'me' | 'error', text, at }
chat.view({ agentName: 'Assistant' })   // markdown for the other side, plain text for own messages`,
      h('div', { class: 'g-grid2' }, state('history', c1.view(opts)), state('working', c2.view(opts)), state('send failed, error message', c3.view(opts)), state('empty', c4.view(opts)))),
    demo('chat.setDraft(text)', `chat.setDraft('Go ahead with:\\n- …')   // fills the input from outside, the person edits and sends
createChat({ send, onDraft: (text) => … })   // called when the input text changes (typing, setDraft, sending empties it)`,
      h('div', { class: 'g-narrow' }, state('input filled from outside', c5.view(opts)))),
    demo('live (simulated other side)', `// send resolves → own message shows "Sent"; the board's list brings it back with the same id`,
      h('div', { class: 'g-narrow' }, live.view({ ...opts, title: 'Try it' }))),
  ];
}
