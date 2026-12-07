// @ts-check
// tarn · Hash router, pure functions (no DOM). Format: #/view?open=id&more=values, or a path a board declares (createApp({ paths }), 0.32):
// #/catalog/item/42 → view 'item', params { id: '42' }. Paths are read and built from the same rules, so app.go() writes the path back.

/** @typedef {{ path: string, view: string, params?: Record<string, string> }} PathDef One path of createApp({ paths }): `path` is segments joined by '/', a segment `:name` takes one value into params[name] (`:open` is the detail); `params` are fixed values the path stands for (read: added, build: the path is used only when they match). */
/** @typedef {{ view: string, fixed: Record<string, string>, segs: { lit?: string, key?: string }[] }} PathRule A compiled PathDef. */

/**
 * Compiles the paths of createApp({ paths }). A pattern that cannot work throws (empty segment, a name used twice, no view): a wrong path
 * should fail where it is written, not as a link that silently opens the start view.
 * @param {PathDef[] | null | undefined} paths
 * @returns {PathRule[]}
 */
export function compilePaths(paths) {
  return (paths || []).map((d) => {
    const raw = String(d?.path ?? '').replace(/^#?\/*/, '').replace(/\/+$/, '');
    if (!d?.view || !raw) throw new Error(`tarn paths: ${JSON.stringify(d)} needs a path and a view`);
    const keys = new Set();
    const segs = raw.split('/').map((s) => {
      if (!s) throw new Error(`tarn paths: empty segment in '${raw}'`);
      if (!s.startsWith(':')) return { lit: s };
      const key = s.slice(1);
      if (!/^[\w-]+$/.test(key) || keys.has(key)) throw new Error(`tarn paths: bad or repeated name ':${key}' in '${raw}'`);
      keys.add(key);
      return { key };
    });
    const fixed = Object.fromEntries(Object.entries(d.params || {}).map(([k, v]) => [k, String(v)]));
    return { view: d.view, fixed, segs };
  });
}

/** @param {string} s */
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/**
 * The first rule whose segments match the path part of a hash ('catalog/item/42'): its view and the values it takes, else null.
 * @param {PathRule[]} rules
 * @param {string} path
 * @returns {{ view: string, params: Record<string, string> } | null}
 */
export function matchPath(rules, path) {
  const segs = String(path || '').replace(/^#?\/*/, '').replace(/\/+$/, '').split('/');
  for (const r of rules) {
    if (r.segs.length !== segs.length) continue;
    /** @type {Record<string, string>} */
    const params = { ...r.fixed };
    if (r.segs.every((g, i) => (g.key ? (params[g.key] = dec(segs[i])) !== '' : dec(segs[i]) === g.lit))) return { view: r.view, params };
  }
  return null;
}

/**
 * The path a view's parameters make: the rule of that view that takes the most of them (all its names present, its fixed values equal), else
 * null. `rest` holds the parameters the path does not carry (they go into the query).
 * @param {PathRule[]} rules
 * @param {string} view
 * @param {Record<string, string | number | boolean | null | undefined>} params
 * @returns {{ path: string, rest: Record<string, string | number | boolean | null | undefined> } | null}
 */
export function pathFor(rules, view, params) {
  const has = (/** @type {string} */ k) => params[k] != null && params[k] !== '';
  /** @type {{ r: PathRule, keys: string[] } | null} */
  let best = null;
  let size = -1;
  for (const r of rules) {
    if (r.view !== view) continue;
    const keys = r.segs.filter((g) => g.key).map((g) => /** @type {string} */ (g.key));
    if (!keys.every(has) || !Object.entries(r.fixed).every(([k, v]) => String(params[k] ?? '') === v)) continue;
    const n = keys.length + Object.keys(r.fixed).length;
    if (n > size) { best = { r, keys }; size = n; }
  }
  if (!best) return null;
  const { r, keys } = best;
  const path = r.segs.map((g) => (g.key ? encodeURIComponent(String(params[g.key])) : encodeURIComponent(/** @type {string} */ (g.lit)))).join('/');
  const drop = new Set([...keys, ...Object.keys(r.fixed)]);
  return { path, rest: Object.fromEntries(Object.entries(params).filter(([k]) => !drop.has(k))) };
}

/**
 * '#/automations?open=ct%3Aweb&q=x' → { view: 'automations', params: { open: 'ct:web', q: 'x' } }. With rules (compilePaths) a path that matches
 * one is that rule's view, its values join the query's (the path's win): '#/catalog/item/42?tab=cast' → { view: 'item', params: { tab: 'cast', id: '42' } }.
 * @param {string | null | undefined} hash
 * @param {string} [fallback]
 * @param {PathRule[]} [rules]
 * @returns {{ view: string, params: Record<string, string> }}
 */
export function parseHash(hash, fallback = '', rules = []) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const qi = raw.indexOf('?');
  const path = qi < 0 ? raw : raw.slice(0, qi);
  const params = Object.fromEntries(new URLSearchParams(qi < 0 ? '' : raw.slice(qi + 1)));
  const hit = rules.length && path ? matchPath(rules, path) : null;
  if (hit) return { view: hit.view, params: { ...params, ...hit.params } };
  let view = '';
  try { view = decodeURIComponent(path.replace(/\/+$/, '')); } catch { view = path; }
  return { view: view || fallback, params };
}

/**
 * ('automations', { open: 'ct:web' }) → '#/automations?open=ct%3Aweb'; empty values are dropped. With rules the view's path is used when its
 * values are there: ('item', { id: '42', tab: 'cast' }) → '#/catalog/item/42?tab=cast'.
 * @param {string | null | undefined} view
 * @param {Record<string, string | number | boolean | null | undefined>} [params]
 * @param {PathRule[]} [rules]
 * @returns {string}
 */
export function buildHash(view, params = {}, rules = []) {
  const p = rules.length && view ? pathFor(rules, view, params) : null;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p ? p.rest : params)) if (v != null && v !== '') sp.set(k, String(v));
  const q = sp.toString();
  return `#/${p ? p.path : encodeURIComponent(view || '')}${q ? `?${q}` : ''}`;
}

/**
 * The parameters of a view without the detail on top (`open`): what ctx.params holds and what app.go() takes as `params`. A view that copies
 * ctx.params into a link (`go(view, { params: { ...ctx.params, tab } })`) must never carry the detail along – a view drawn while a detail was
 * open would otherwise reopen it on the next switch (0.9.1, Markt-Scout: swipe to the next tab after closing a detail reopened it).
 * @param {Record<string, string> | null | undefined} params
 * @returns {Record<string, string>}
 */
export function viewParams(params) {
  const { open: _open, ...rest } = params || {};
  return rest;
}

/**
 * Do two parameter sets of the same view show different content? Every parameter counts except `open` (the detail on top) and empty values
 * (buildHash drops them, so they never reach the URL). The shell redraws the view when this is true.
 * @param {Record<string, string | undefined> | null | undefined} a
 * @param {Record<string, string | undefined> | null | undefined} b
 * @returns {boolean}
 */
export function viewParamsDiffer(a, b) {
  /** @param {Record<string, string | undefined> | null | undefined} p @returns {[string, string][]} */
  const norm = (p) => Object.entries(p || {}).filter(([k, v]) => k !== 'open' && v != null && v !== '').map(([k, v]) => [k, String(v)]);
  const x = norm(a), y = new Map(norm(b));
  return x.length !== y.size || x.some(([k, v]) => y.get(k) !== v);
}

/**
 * The views of createApp() with `label` and `group` as plain strings: both may be functions (so they can call t() after the language is set), evaluated here, once.
 * @template {{ label: string | (() => string), group?: string | (() => string | undefined) }} V
 * @param {V[]} views
 * @returns {(Omit<V, 'label' | 'group'> & { label: string, group?: string })[]}
 */
export function resolveViews(views) {
  return views.map((v) => ({ ...v, label: typeof v.label === 'function' ? v.label() : v.label, group: typeof v.group === 'function' ? v.group() : v.group }));
}
