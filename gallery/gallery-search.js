// tarn · gallery: the global search (createApp({ search }), 0.35) over the gallery itself – its views, a shelf of books, authors – in all its states.
// Type “slow” for a source that answers late, “fail” for a search that fails, “down” for a group whose source is not reachable, “zzz” for no hits.
// The modes: “shelf” is the toolbar search of the view Cards with pictures (ViewDef.search: 'shelf'), “reading” adds books to a reading list and
// stays open (app.search.open({ mode: 'reading' })). Example data only, no board's own terms.
import { matchQuery, toast, tag, tags, categoryColor } from '../js/tarn.js';
import { SHELF, AUTHORS } from './gallery-media.js';

/** the gallery's own wait for a demo source; aborted with the query */
const wait = (ms, signal) => new Promise((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
});
const QUICK_MS = 60;     // the first source (views, books)
const LATE_MS = 450;     // the authors arrive after the rest (update() shows the rest meanwhile)
const SLOW_MS = 1200;    // “slow”: a late answer that a newer query must not overwrite
const reading = new Set(['book-2']);
const GENRES = ['Fiction', 'Travel', 'Science', 'History'];

/**
 * @param {{ id: string, label: string, icon?: string }[]} views the gallery's views
 * @param {() => any} getApp the app (built after this config)
 */
export function gallerySearch(views, getApp) {
  const go = (view, o) => getApp().go(view, o);
  const book = (b, mode) => ({
    key: b.id, title: b.title, media: { image: b.cover },
    lines: [tags(tag(b.genre, { color: categoryColor(GENRES.indexOf(b.genre)) }), String(b.year))],
    action: mode === 'reading' || mode === 'shelf'
      ? { icon: 'bookmark', label: `Reading list: ${b.title}`, pressed: reading.has(b.id), onToggle: (on) => { if (on) reading.add(b.id); else reading.delete(b.id); toast(on ? `On the reading list: ${b.title}` : `Off the reading list: ${b.title}`, { tone: 'ok' }); } }
      : { icon: 'download', label: `Borrow ${b.title}`, onClick: () => toast(`Borrowed: ${b.title}`, { tone: 'ok' }) },
    onPick: mode === 'reading' ? () => { reading.add(b.id); toast(`On the reading list: ${b.title}`, { tone: 'ok' }); getApp().search?.refresh(); } : () => go('media', { open: b.id }),
    go: mode === 'reading' ? undefined : 'view',
  });
  const books = (q, mode) => SHELF.filter((b) => matchQuery(`${b.title} ${b.genre} ${b.year}`, q)).slice(0, mode ? 12 : 5).map((b) => book(b, mode));
  return {
    placeholder: 'Search the gallery',
    label: 'Search views, books and authors',
    async run(q, { signal, mode, update }) {
      if (/^fail/i.test(q.trim())) { await wait(QUICK_MS, signal); throw new Error('demo: the search source failed'); }
      if (mode) { await wait(QUICK_MS, signal); return [{ id: 'books', label: 'Books', items: books(q, mode) }]; }
      const first = [
        { id: 'views', label: 'Views', items: views.filter((v) => matchQuery(v.label, q)).map((v) => ({ key: `view:${v.id}`, title: v.label, icon: v.icon || 'list', go: 'view', onPick: () => go(v.id) })) },
        { id: 'books', label: 'Books', items: books(q, null) },
      ];
      if (/^slo/i.test(q.trim())) {
        await wait(q.trim().toLowerCase() === 'slow' ? SLOW_MS : QUICK_MS, signal);
        return [{ id: 'answer', label: 'Slow source', items: [{ key: 'answer', title: `Answer to “${q.trim()}”`, icon: 'clock', onPick: () => toast(`Picked the answer to “${q.trim()}”`) }] }];
      }
      await wait(QUICK_MS, signal);
      update(first);
      await wait(LATE_MS, signal);
      const authors = AUTHORS.filter((a) => matchQuery(a.name, q)).map((a) => ({
        key: a.id, title: a.name, media: { image: a.photo, round: true }, lines: [`${a.books} books`],
        onPick: () => toast(`Author: ${a.name}`),
      }));
      const down = /down/i.test(q);
      return [...first, { id: 'authors', label: 'Authors', items: down ? [] : authors, note: down ? 'Catalogue not reachable' : undefined }];
    },
    /* the empty field: the reading list first (the recent queries come from the kit) */
    suggest: ({ mode }) => (mode === 'reading' ? null : [{ id: 'reading', label: 'Reading list', items: SHELF.filter((b) => reading.has(b.id)).map((b) => book(b, null)) }]),
    modes: {
      shelf: { placeholder: 'Search the shelf', label: 'Search the shelf' },
      reading: { placeholder: 'Add a book to the reading list', label: 'Add a book to the reading list', stay: true },
    },
  };
}
