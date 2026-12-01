import { execFileSync, spawnSync } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trimEnd();
}

function changedIssueFiles(base, head) {
  if (!sha.test(base) || !sha.test(head))
    throw new Error('Invalid ingest commit identity.');
  const changes = execFileSync(
    'git',
    ['diff', '--name-status', '-z', '--no-renames', base, head],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).split('\0');
  changes.pop();
  if (changes.length === 0 || changes.length % 2 !== 0)
    throw new Error('Ingest candidate has no reviewable issue changes.');
  const files = [];
  for (let index = 0; index < changes.length; index += 2) {
    const [status, path] = changes.slice(index, index + 2);
    if (
      !['A', 'M'].includes(status) ||
      !path.startsWith('data/issue/') ||
      path.split('/').some((part) => !part || part === '.' || part === '..') ||
      [...path].some((character) => {
        const code = character.codePointAt(0);
        return code < 32 || code === 127 || character === '\\';
      }) ||
      git('ls-tree', head, '--', path).split(' ')[0] !== '100644'
    )
      throw new Error(`Ingest candidate has an unsupported change: ${path}`);
    files.push(path);
  }
  return files;
}

/** Replay only reviewed issue data from an existing automated PR onto current main. */
export function replayExistingIssueChanges(base, head) {
  verifyExistingIssueChanges(base, head);
  const mergeBase = git('merge-base', base, head);
  const patch = execFileSync(
    'git',
    ['diff', '--binary', '--no-renames', mergeBase, head, '--', 'data/issue/'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const applied = spawnSync('git', ['apply', '--3way', '--index'], {
    input: patch,
    encoding: 'utf8',
  });
  if (applied.status !== 0)
    throw new Error(
      `Existing ingest PR could not be replayed: ${applied.stderr}`,
    );
}

/** Inspect a prior review without checking out or executing its code. */
export function verifyExistingIssueChanges(base, head) {
  if (!sha.test(base) || !sha.test(head))
    throw new Error('Invalid ingest commit identity.');
  const mergeBase = git('merge-base', base, head);
  return changedIssueFiles(mergeBase, head);
}

/** The transport bundle must contain one data-only commit on the checked base. */
export function verifyIngestCandidate(base, head) {
  if (!sha.test(base) || !sha.test(head))
    throw new Error('Invalid ingest commit identity.');
  if (git('rev-list', '--parents', '-n', '1', head) !== `${head} ${base}`)
    throw new Error(
      'Ingest candidate is not a direct child of its checked base.',
    );
  return changedIssueFiles(base, head);
}

/** A retried publish may reuse only the issue bytes it already published. */
export function verifyEquivalentIssueChanges(base, candidate, published) {
  const candidateFiles = verifyIngestCandidate(base, candidate);
  const publishedFiles = verifyExistingIssueChanges(base, published);
  if (
    candidateFiles.length !== publishedFiles.length ||
    candidateFiles.some((file, index) => file !== publishedFiles[index]) ||
    candidateFiles.some(
      (file) =>
        git('rev-parse', `${candidate}:${file}`) !==
        git('rev-parse', `${published}:${file}`),
    )
  )
    throw new Error(
      'Published ingest PR does not match the checked candidate.',
    );
}

if (
  process.argv[1] &&
  import.meta.url ===
    pathToFileURL(await realpath(resolve(process.argv[1]))).href
) {
  const [mode, base, head, published] = process.argv.slice(2);
  if (mode === 'replay') replayExistingIssueChanges(base, head);
  else if (mode === 'existing') verifyExistingIssueChanges(base, head);
  else if (mode === 'verify') verifyIngestCandidate(base, head);
  else if (mode === 'equivalent')
    verifyEquivalentIssueChanges(base, head, published);
  else
    throw new Error('Expected replay, existing, equivalent, or verify mode.');
}
