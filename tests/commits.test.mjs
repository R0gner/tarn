// node --test tests/ · commit-message check: board details in commit texts since the last release tag
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { COMMIT_RULES, badCommitMessages, commitFindings } from '../tools/lib/commits.mjs';

const GIT_ID = ['-c', 'user.name=t', '-c', 'user.email=t@example.org'];
const git = (dir, args) => execFileSync('git', [...GIT_ID, ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-commits-'));
  git(dir, ['init', '-q']);
  return dir;
}
function commit(dir, message) {
  fs.writeFileSync(path.join(dir, 'a.txt'), message);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-q', '-m', message]);
}

test('badCommitMessages: ticket numbers and board names, but not UTF-8, ISO-8601 or SHA-256', () => {
  assert.deepEqual(COMMIT_RULES.map((r) => r.id), ['ticket', 'board']);
  const commits = [
    { sha: 'a'.repeat(40), subject: 'fix FUN-253 parser', body: '' },
    { sha: 'b'.repeat(40), subject: 'handle UTF-8, ISO-8601 and SHA-256', body: 'no board here' },
    { sha: 'c'.repeat(40), subject: 'tune the Heimkino grid', body: '' },
    { sha: 'd'.repeat(40), subject: 'cleanup', body: 'fundcore: drop the cache' },
  ];
  assert.deepEqual(badCommitMessages(commits), [
    { sha: 'a'.repeat(40), rule: 'ticket', text: 'FUN-253' },
    { sha: 'c'.repeat(40), rule: 'board', text: 'Heimkino' },
    { sha: 'd'.repeat(40), rule: 'board', text: 'fundcore' },
  ]);
});

test('commitFindings: only commits since the last release tag are checked', () => {
  const dir = repo();
  try {
    commit(dir, 'FUN-9 before the tag is history');
    git(dir, ['tag', 'v0.1.0']);
    commit(dir, 'fix FUN-1 parser');
    const r = commitFindings(dir);
    assert.equal(r.findings.length, 1);
    assert.deepEqual(r.findings[0], {
      check: 'lint', rule: 'commit-message', page: '-', view: 'git', size: '-', theme: '-',
      sel: r.findings[0].sel, where: '', text: 'ticket: FUN-1',
    });
    assert.equal(r.findings[0].sel.length, 10);
    assert.equal(r.summary, 'commits 1 with board details');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('commitFindings: no finding since the tag, and skipped without a tag or git', () => {
  const clean = repo();
  try {
    commit(clean, 'initial');
    git(clean, ['tag', 'v0.1.0']);
    commit(clean, 'improve the docs');
    assert.deepEqual(commitFindings(clean), { findings: [], summary: 'commits ok (1 since v0.1.0)' });
  } finally { fs.rmSync(clean, { recursive: true, force: true }); }
  const untagged = repo();
  try {
    commit(untagged, 'fix FUN-1');
    assert.deepEqual(commitFindings(untagged), { findings: [], summary: 'commits skipped (no tag)' });
  } finally { fs.rmSync(untagged, { recursive: true, force: true }); }
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-commits-plain-'));
  try {
    assert.deepEqual(commitFindings(plain), { findings: [], summary: 'commits skipped (no git)' });
  } finally { fs.rmSync(plain, { recursive: true, force: true }); }
});
