// A run of tools/verify.mjs must not leave temporary folders behind: the automatic output folder goes on green (a red run keeps it), and the
// folder Chrome makes for its SingletonSocket in $TMPDIR goes with the throw-away profile (tools/lib/cdp.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromeSocketDir } from '../tools/lib/cdp.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tn-verify-tmp-test-'));
const rm = (dir) => fs.rmSync(dir, { recursive: true, force: true });
const leftovers = (dir) => fs.readdirSync(dir).filter((n) => /^(tn-verify-|tn-chrome-profile-|com\.google\.Chrome\.)/.test(n)).sort();

/** A fake profile whose `SingletonSocket` links into a folder of the given name next to it. */
function fakeProfile(dir, socketDirName, target = (socketDir) => path.join(socketDir, 'SingletonSocket')) {
  const profile = path.join(dir, 'tn-chrome-profile-x');
  fs.mkdirSync(profile);
  const socketDir = path.join(dir, socketDirName);
  fs.mkdirSync(socketDir, { recursive: true });
  fs.writeFileSync(path.join(socketDir, 'SingletonSocket'), '');
  fs.symlinkSync(target(socketDir), path.join(profile, 'SingletonSocket'));
  return { profile, socketDir };
}

test('chromeSocketDir finds the folder Chrome links its SingletonSocket into', () => {
  for (const name of ['com.google.Chrome.AbC123', 'org.chromium.Chromium.Xy9', '.com.google.Chrome.Zz1']) {
    const dir = tmp();
    try {
      const { profile, socketDir } = fakeProfile(dir, name);
      assert.equal(chromeSocketDir(profile), socketDir, name);
    } finally { rm(dir); }
  }
});

test('chromeSocketDir takes nothing that is not Chrome\'s socket folder', () => {
  const dir = tmp();
  try {
    const { profile } = fakeProfile(dir, 'com.google.Chrome.AbC123');
    // a foreign target outside the pattern
    fs.unlinkSync(path.join(profile, 'SingletonSocket'));
    fs.symlinkSync('/etc/x/SingletonSocket', path.join(profile, 'SingletonSocket'));
    assert.equal(chromeSocketDir(profile), null, 'foreign target');
    // a folder of another name
    fs.unlinkSync(path.join(profile, 'SingletonSocket'));
    fs.symlinkSync(path.join(dir, 'not-chrome.123', 'SingletonSocket'), path.join(profile, 'SingletonSocket'));
    fs.mkdirSync(path.join(dir, 'not-chrome.123'));
    assert.equal(chromeSocketDir(profile), null, 'other name');
    // a link into the profile itself
    fs.unlinkSync(path.join(profile, 'SingletonSocket'));
    fs.writeFileSync(path.join(profile, 'x'), '');
    fs.symlinkSync(path.join(profile, 'x'), path.join(profile, 'SingletonSocket'));
    assert.equal(chromeSocketDir(profile), null, 'the profile itself');
    // no link at all
    fs.unlinkSync(path.join(profile, 'SingletonSocket'));
    assert.equal(chromeSocketDir(profile), null, 'no link');
    assert.equal(chromeSocketDir(path.join(dir, 'nowhere')), null, 'no profile');
  } finally { rm(dir); }
});

test('a green run without a browser leaves no folder in TMPDIR', () => {
  const dir = tmp();
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'verify.mjs'), '--only', 'lint'], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /GREEN/);
    assert.deepEqual(leftovers(dir), []);
  } finally { rm(dir); }
});

test('a run that refuses to measure (exit 2) leaves no folder in TMPDIR', () => {
  const dir = tmp();
  try {
    // no Chrome and no server at that address: the browser cannot be reached, no verdict
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'verify.mjs'), '--only', 'overlay', '--attach', 'http://127.0.0.1:9'], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir },
    });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /measurement refused/);
    assert.deepEqual(leftovers(dir), []);
  } finally { rm(dir); }
});

test('a signal during a run without a browser leaves no folder in TMPDIR', async () => {
  const dir = tmp();
  try {
    const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'verify.mjs'), '--only', 'lint'], {
      cwd: ROOT, stdio: 'ignore', env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir },
    });
    const exited = new Promise((res) => child.once('exit', (code, signal) => res({ code, signal })));
    // the folder exists before the first check runs; lint runs for a few seconds, so the signal lands in between
    let seen = null;
    for (let i = 0; i < 600 && !seen; i++) {
      seen = fs.readdirSync(dir).find((n) => n.startsWith('tn-verify-')) || null;
      if (!seen) await new Promise((r) => setTimeout(r, 10));
    }
    assert.ok(seen, 'the run opened its temporary folder');
    child.kill('SIGINT');
    const r = await exited;
    // the signal handler of a page (own Chrome) or verify's own ends the run at 130; a signal that lands in a synchronous check leaves the run to
    // finish (it is not observed before the check returns) – either way nothing stays behind
    assert.ok(r.code === 130 || r.code === 0, `exit ${r.code} (signal ${r.signal})`);
    assert.deepEqual(leftovers(dir), []);
  } finally { rm(dir); }
});
