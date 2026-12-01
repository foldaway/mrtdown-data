import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';

const script = resolve(import.meta.dirname, 'ingest-review-candidate.mjs');
const directories: string[] = [];

function repository() {
  const dir = mkdtempSync(join(tmpdir(), 'mrtdown-ingest-review-'));
  directories.push(dir);
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '--initial-branch=main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  mkdirSync(join(dir, 'data/issue/example'), { recursive: true });
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{}\n');
  writeFileSync(join(dir, 'README.md'), 'trusted\n');
  git('add', '.');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  const run = (mode: string, head: string) =>
    spawnSync(process.execPath, [script, mode, base, head], {
      cwd: dir,
      encoding: 'utf8',
    });
  return { dir, git, base, run };
}

afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true });
});

test('accepts one regular issue-data commit on the checked base', () => {
  const { dir, git, base, run } = repository();
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{"ok":true}\n');
  git('add', '.');
  git('commit', '-qm', 'candidate');
  expect(run('verify', git('rev-parse', 'HEAD')).status).toBe(0);
  expect(base).not.toBe(git('rev-parse', 'HEAD'));
});

test('transports the checked candidate through a Git bundle', () => {
  const { dir, git, base } = repository();
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{"ok":true}\n');
  git('add', '.');
  git('commit', '-qm', 'candidate');
  const head = git('rev-parse', 'HEAD');
  const bundle = join(dir, 'candidate.bundle');
  git('bundle', 'create', bundle, 'HEAD', `^${base}`);

  const receiving = mkdtempSync(join(tmpdir(), 'mrtdown-ingest-receive-'));
  directories.push(receiving);
  const receive = (...args: string[]) =>
    execFileSync('git', args, { cwd: receiving, encoding: 'utf8' }).trim();
  receive('init', '-q');
  receive('fetch', dir, base);
  receive('bundle', 'verify', bundle);
  receive('fetch', bundle, 'HEAD');
  expect(receive('rev-parse', 'FETCH_HEAD')).toBe(head);
});

test('rejects code changes and non-regular issue files', () => {
  const { dir, git, run } = repository();
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{"ok":true}\n');
  writeFileSync(join(dir, 'README.md'), 'changed\n');
  git('add', '.');
  git('commit', '-qm', 'mixed candidate');
  expect(run('verify', git('rev-parse', 'HEAD')).status).not.toBe(0);
});

test('rejects executable issue data without unrelated path changes', () => {
  const { dir, git, run } = repository();
  const path = join(dir, 'data/issue/example/issue.json');
  writeFileSync(path, '{"ok":true}\n', { mode: 0o755 });
  git('update-index', '--chmod=+x', 'data/issue/example/issue.json');
  git('commit', '-qm', 'executable candidate');
  expect(run('verify', git('rev-parse', 'HEAD')).status).not.toBe(0);
});

test('replays pending issue data onto trusted main before follow-up ingestion', () => {
  const { dir, git } = repository();
  git('checkout', '-qb', 'automated-123');
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{"old":true}\n');
  git('add', '.');
  git('commit', '-qm', 'old review');
  const oldHead = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  writeFileSync(join(dir, 'README.md'), 'new trusted main\n');
  git('add', '.');
  git('commit', '-qm', 'new main');
  const currentBase = git('rev-parse', 'HEAD');
  expect(
    spawnSync(process.execPath, [script, 'existing', currentBase, oldHead], {
      cwd: dir,
    }).status,
  ).toBe(0);
  const applied = spawnSync(
    process.execPath,
    [script, 'replay', currentBase, oldHead],
    {
      cwd: dir,
      encoding: 'utf8',
    },
  );
  expect(applied.status).toBe(0);
  expect(git('diff', '--cached', '--name-only')).toBe(
    'data/issue/example/issue.json',
  );
  expect(git('show', 'HEAD:README.md')).toBe('new trusted main');
  // A follow-up ingest can now find and update the issue from the open PR.
  expect(
    execFileSync('git', ['show', ':data/issue/example/issue.json'], {
      cwd: dir,
      encoding: 'utf8',
    }),
  ).toBe('{"old":true}\n');
  writeFileSync(
    join(dir, 'data/issue/example/issue.json'),
    '{"old":true,"followUp":true}\n',
  );
  git('add', '--', 'data/issue/');
  git('commit', '-qm', 'combined candidate');
  const combinedHead = git('rev-parse', 'HEAD');
  expect(
    spawnSync(process.execPath, [script, 'verify', currentBase, combinedHead], {
      cwd: dir,
    }).status,
  ).toBe(0);
});

test('combines a prior review with a separate checked ingest commit', () => {
  const { dir, git, base } = repository();
  git('checkout', '-qb', 'automated-123');
  writeFileSync(join(dir, 'data/issue/example/old.json'), '{}\n');
  git('add', '.');
  git('commit', '-qm', 'old review');
  const oldHead = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  writeFileSync(join(dir, 'data/issue/example/new.json'), '{}\n');
  git('add', '.');
  git('commit', '-qm', 'new ingest');
  const newHead = git('rev-parse', 'HEAD');
  const patch = execFileSync(
    'git',
    ['diff', '--binary', '--no-renames', base, newHead, '--', 'data/issue/'],
    { cwd: dir },
  );
  git('checkout', '-q', base);
  expect(
    spawnSync(process.execPath, [script, 'replay', base, oldHead], {
      cwd: dir,
    }).status,
  ).toBe(0);
  expect(
    spawnSync('git', ['apply', '--3way', '--index'], { cwd: dir, input: patch })
      .status,
  ).toBe(0);
  git('commit', '-qm', 'combined review');
  expect(
    spawnSync(
      process.execPath,
      [script, 'verify', base, git('rev-parse', 'HEAD')],
      {
        cwd: dir,
      },
    ).status,
  ).toBe(0);
  expect(git('ls-files', 'data/issue/example')).toContain('old.json');
  expect(git('ls-files', 'data/issue/example')).toContain('new.json');
});

test('recognizes an already published candidate across a newer main base', () => {
  const { dir, git, base } = repository();
  git('checkout', '-qb', 'automated-123');
  writeFileSync(join(dir, 'data/issue/example/issue.json'), '{"new":true}\n');
  git('add', '.');
  git('commit', '-qm', 'published review');
  const published = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  writeFileSync(join(dir, 'README.md'), 'new trusted main\n');
  git('add', '.');
  git('commit', '-qm', 'advance main');
  const currentBase = git('rev-parse', 'HEAD');
  expect(
    spawnSync(process.execPath, [script, 'replay', currentBase, published], {
      cwd: dir,
    }).status,
  ).toBe(0);
  git('commit', '-qm', 'recovered candidate');
  const candidate = git('rev-parse', 'HEAD');
  expect(
    spawnSync(
      process.execPath,
      [script, 'equivalent', currentBase, candidate, published],
      { cwd: dir },
    ).status,
  ).toBe(0);

  git('checkout', '-q', 'automated-123');
  writeFileSync(join(dir, 'data/issue/example/extra.json'), '{}\n');
  git('add', '.');
  git('commit', '-qm', 'unexpected issue change');
  expect(
    spawnSync(
      process.execPath,
      [script, 'equivalent', currentBase, candidate, git('rev-parse', 'HEAD')],
      { cwd: dir },
    ).status,
  ).not.toBe(0);
  expect(base).not.toBe(currentBase);
});

test('does not replay a review branch containing code changes', () => {
  const { dir, git, run } = repository();
  git('checkout', '-qb', 'automated-123');
  writeFileSync(join(dir, 'README.md'), 'untrusted\n');
  git('add', '.');
  git('commit', '-qm', 'untrusted review');
  const oldHead = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  expect(run('existing', oldHead).status).not.toBe(0);
  expect(run('replay', oldHead).status).not.toBe(0);
  expect(git('status', '--porcelain')).toBe('');
});
