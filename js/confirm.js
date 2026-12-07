// @ts-check
// tarn · confirm(): confirmation of dangerous actions (a small modal dialog; shell, uses the scroll lock of the sheet layer).
import './locales/shell.js';   // shell texts
import { h, cls, nextId } from './dom.js';
import { icon } from './icons.js';
import { t } from './i18n.js';
import { button } from './primitives.js';
import { lockScroll, backLayer } from './sheet.js';
import { field, textField } from './inputs.js';
import { confirmMatches } from './actions-data.js';
import { imeComposing } from './inputs-data.js';
import { scopeDensity } from './density.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {{ title: string, text?: Child, confirmLabel?: string, cancelLabel?: string, danger?: boolean, typeToConfirm?: string }} ConfirmOptions */

/**
 * Confirm a dangerous action. confirm({ title, text, confirmLabel?, cancelLabel?, danger?, typeToConfirm?: 'text' }) → Promise<boolean>
 * A small modal dialog (centred, on top of open sheets); Esc, a tap outside and “Cancel” answer false. With `danger` the focus starts on “Cancel”;
 * with `typeToConfirm` the confirm button stays off until the text has been typed exactly (e.g. the host name), and a tap outside does nothing
 * (Esc, Back and “Cancel” still answer false). Enter while an input method composes a character does not confirm.
 * @param {ConfirmOptions} o
 * @returns {Promise<boolean>}
 */
export function confirm({ title, text, confirmLabel, cancelLabel, danger, typeToConfirm }) {
  return new Promise((resolve) => {
    const id = nextId('confirm');
    let answer = false;
    /** @param {boolean} v */
    const done = (v) => { answer = v; d.close(); };
    const ok = button(confirmLabel ?? t('confirm.ok'), { variant: danger ? 'danger' : 'primary', onClick: () => { if (!ok.disabled) done(true); } });
    const no = button(cancelLabel ?? t('common.cancel'), { variant: 'default', onClick: () => done(false) });
    const typed = typeToConfirm ? textField({ mono: true, autocomplete: 'off', onInput: (v) => { ok.disabled = !confirmMatches(v, typeToConfirm); } }) : null;
    if (typed) ok.disabled = true;
    const d = h('dialog', { class: cls('tn-confirm', danger && 'is-danger'), role: danger ? 'alertdialog' : 'dialog', 'aria-labelledby': `${id}-t`, 'aria-describedby': text ? `${id}-d` : null },
      h('h2', { class: 'tn-confirm-title', id: `${id}-t` }, danger && icon('alert', { size: 16 }), h('span', null, title)),
      text && h('div', { class: 'tn-confirm-text', id: `${id}-d` }, text),
      typed && field({ label: t('confirm.type', { text: String(typeToConfirm) }) }, typed),
      h('div', { class: 'tn-confirm-actions' }, no, ok));
    scopeDensity(d);   // the shown view's density (0.31)
    typed?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !imeComposing(e)) { e.preventDefault(); if (!ok.disabled) done(true); } });
    d.addEventListener('click', (e) => { if (e.target === d && !typed) done(false); });   // with a typed text a tap beside it does not throw the text away
    d.addEventListener('close', () => { lockScroll(false); release(); d.remove(); resolve(answer); });
    document.body.append(d);
    d.showModal();
    lockScroll(true);
    const release = backLayer(() => done(false));   // Back answers “Cancel” (createApp with back: 'levels')
    (typed ? typed.focusEl : danger ? no : ok).focus({ preventScroll: true });
  });
}
