// tarn · positive control of the lint rules `gallery` and `docs` for verify --selftest.
// Runs on a temp copy of js/, gallery/, docs/ and tools/lint/allow.json with planted gaps; the repository is not touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lintGallery, lintDocs } from '../lint.mjs';

const sig = (x) => `${x.rule}|${x.file}|${x.text}`;

/** @param {string} root */
function filesOf(root, dir, ext) {
  const out = [];
  const visit = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) visit(p);
      else if (p.endsWith(ext)) out.push(p);
    }
  };
  visit(path.join(root, dir));
  return out.sort();
}

export function coverageMutant(root) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-coverage-mutant-'));
  try {
    for (const dir of ['js', 'gallery', 'docs']) fs.cpSync(path.join(root, dir), path.join(tmp, dir), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'tools', 'lint'), { recursive: true });
    fs.copyFileSync(path.join(root, 'tools', 'lint', 'allow.json'), path.join(tmp, 'tools', 'lint', 'allow.json'));

    const allowOf = (r) => JSON.parse(fs.readFileSync(path.join(r, 'tools', 'lint', 'allow.json'), 'utf8'));
    const collect = (r) => {
      const out = [];
      const allow = allowOf(r);
      lintGallery((f) => out.push(f), allow, r);
      lintDocs((f) => out.push(f), allow, r);
      return out;
    };
    const baseline = new Set(collect(root).map(sig));
    const clean = collect(tmp);
    const extra = clean.filter((f) => !baseline.has(sig(f)));
    const missed = [];

    // (a) documentation entry gone: the docs no longer describe keyFigures
    const docs = filesOf(tmp, 'docs', '.md');
    const docsBefore = new Map(docs.map((f) => [f, fs.readFileSync(f, 'utf8')]));
    for (const f of docs) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/`keyFigures/g, '`keyFiguresGone'));
    const noDocs = collect(tmp);
    if (!noDocs.some((f) => f.rule === 'docs' && f.text === 'keyFigures')) missed.push('docs keyFigures');
    for (const [f, src] of docsBefore) fs.writeFileSync(f, src);

    // (b) gallery entry gone: the gallery no longer calls keyFigures
    const gallery = filesOf(tmp, 'gallery', '.js');
    const galleryBefore = new Map(gallery.map((f) => [f, fs.readFileSync(f, 'utf8')]));
    for (const f of gallery) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/keyFigures\(/g, 'keyFiguresGone('));
    const noGallery = collect(tmp);
    if (!noGallery.some((f) => f.rule === 'gallery' && f.text === 'keyFigures')) missed.push('gallery keyFigures');
    for (const [f, src] of galleryBefore) fs.writeFileSync(f, src);

    // (c) a new block without either entry
    const components = path.join(tmp, 'js', 'components.js');
    const componentsBefore = fs.readFileSync(components, 'utf8');
    fs.writeFileSync(components, `${componentsBefore}\nexport function plantedBlock() { return null; }\n`);
    const planted = collect(tmp);
    if (!planted.some((f) => f.rule === 'docs' && f.text === 'plantedBlock')) missed.push('docs plantedBlock');
    if (!planted.some((f) => f.rule === 'gallery' && f.text === 'plantedBlock')) missed.push('gallery plantedBlock');
    fs.writeFileSync(components, componentsBefore);

    const ok = !missed.length && !extra.length;
    return { ok, line: `selftest: coverage mutants (gallery, docs) ${missed.length ? `MISSED ${missed.join(', ')}` : 'detected'}${extra.length ? ` · clean copy NOT clean (${extra.length})` : ''}` };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
