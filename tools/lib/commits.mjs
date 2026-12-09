// @ts-check
// tarn · commit-message check: commits since the last release tag must not name a ticket of a board or a particular board.
// Pure parsing (badCommitMessages) plus the git lookup (commitFindings); the rule list is shared with the tests.
import { execFileSync } from 'node:child_process';

/** @typedef {{ id: string, re: RegExp, why: string }} CommitRule */
/** @typedef {{ sha: string, subject: string, body: string }} Commit */
/** @typedef {{ sha: string, rule: string, text: string }} BadCommit */
/** @typedef {{ findings: Array<{ check: string, rule: string, page: string, view: string, size: string, theme: string, sel: string, where: string, text: string }>, summary: string }} CommitFindings */

/** @type {CommitRule[]} */
export const COMMIT_RULES = [
  { id: 'ticket', re: /\b(?:FUN|W2C|HL)-\d+\b/i, why: 'ticket number of a board' },
  { id: 'board', re: /\b(?:Heimkino|fundcore)\b/i, why: 'name of a particular board' },
];

/**
 * The board details in commit texts: one hit per rule and commit, first match.
 * @param {Commit[]} commits
 * @returns {BadCommit[]}
 */
export function badCommitMessages(commits) {
  const out = [];
  for (const c of commits) {
    const text = `${c.subject || ''}\n${c.body || ''}`;
    for (const rule of COMMIT_RULES) {
      const m = rule.re.exec(text);
      if (m) out.push({ sha: c.sha, rule: rule.id, text: m[0] });
    }
  }
  return out;
}

/** @param {string} root @param {string[]} args */
function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 });
}

/**
 * Commit texts between the last release tag and HEAD, in verify's finding format. Without git or a release tag
 * (a shallow CI clone, for instance) the check is skipped.
 * @param {string} root
 * @returns {CommitFindings}
 */
export function commitFindings(root) {
  try { git(root, ['rev-parse', '--is-inside-work-tree']); } catch { return { findings: [], summary: 'commits skipped (no git)' }; }
  let tag = '';
  try { tag = git(root, ['describe', '--tags', '--abbrev=0', '--match', 'v*', 'HEAD']).trim(); } catch { /* no tag */ }
  if (!tag) return { findings: [], summary: 'commits skipped (no tag)' };
  let log = '';
  try { log = git(root, ['log', '--format=%H%x1f%s%x1f%b%x1e', `${tag}..HEAD`]); } catch { return { findings: [], summary: 'commits skipped (no git log)' }; }
  const commits = log.split('\x1e').map((s) => s.trim()).filter(Boolean).map((rec) => {
    const parts = rec.split('\x1f');
    return { sha: (parts[0] || '').trim(), subject: parts[1] || '', body: parts.slice(2).join('\x1f') };
  });
  const bad = badCommitMessages(commits);
  const findings = bad.map((b) => ({
    check: 'lint', rule: 'commit-message', page: '-', view: 'git', size: '-', theme: '-',
    sel: b.sha.slice(0, 10), where: '', text: `${b.rule}: ${b.text}`,
  }));
  return { findings, summary: findings.length ? `commits ${new Set(bad.map((b) => b.sha)).size} with board details` : `commits ok (${commits.length} since ${tag})` };
}
