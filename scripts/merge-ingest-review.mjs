import { execFileSync } from 'node:child_process';
import { appendFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleepFor } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import {
  replayExistingIssueChanges,
  verifyIngestCandidate,
} from './ingest-review-candidate.mjs';
import { waitForGtfsPrValidate } from './wait-gtfs-pr-validate.mjs';

const sha = /^[a-f0-9]{40}$/;

function requireReview(pr, context, headSha, allowStaleHead = false) {
  if (
    pr.state !== 'open' ||
    pr.draft ||
    pr.user?.login !== context.botLogin ||
    (!allowStaleHead && pr.head?.sha !== headSha) ||
    pr.head.ref !== context.branch ||
    pr.head.repo?.full_name !== context.repository ||
    pr.base?.ref !== 'main' ||
    pr.base.repo?.full_name !== context.repository
  )
    throw new Error('Ingest PR identity or head changed.');
  if (pr.requested_reviewers?.length || pr.requested_teams?.length)
    throw new Error('Ingest PR has a manual review request.');
}

function requireNoBlockingReviews(reviews) {
  if (
    !Array.isArray(reviews) ||
    reviews.length >= 100 ||
    reviews.some((review) => review.state === 'CHANGES_REQUESTED')
  )
    throw new Error('Ingest PR requires manual review.');
}

/** Retry a moving base without repeating paid ingestion or trusting PR code. */
export async function mergeIngestReview({
  context,
  readPr,
  readReviews,
  readBase,
  readHead,
  awaitInitialHead = async () => {},
  rebase,
  waitForValidate,
  merge,
}) {
  if (
    !/^[-\w.]+\/[-\w.]+$/.test(context.repository) ||
    !Number.isSafeInteger(context.prNumber) ||
    context.prNumber < 1 ||
    !/^automated-[0-9]+$/.test(context.branch) ||
    !/^[a-z0-9][a-z0-9-]*\[bot\]$/.test(context.botLogin) ||
    !sha.test(context.baseSha) ||
    !sha.test(context.headSha)
  )
    throw new Error('Invalid ingest review context.');

  let { baseSha, headSha } = context;
  await awaitInitialHead(headSha);
  for (let attempt = 0; attempt < 3; attempt++) {
    requireReview(await readPr(), context, headSha);
    if ((await readHead()) !== headSha)
      throw new Error('Ingest review branch changed concurrently.');
    let liveBase = await readBase();
    if (liveBase !== baseSha) {
      headSha = await rebase(liveBase, headSha);
      baseSha = liveBase;
      continue;
    }

    try {
      await waitForValidate(headSha);
    } catch (error) {
      liveBase = await readBase();
      if (liveBase === baseSha) throw error;
      headSha = await rebase(liveBase, headSha);
      baseSha = liveBase;
      continue;
    }

    requireReview(await readPr(), context, headSha);
    if ((await readHead()) !== headSha)
      throw new Error('Ingest review branch changed concurrently.');
    requireNoBlockingReviews(await readReviews());
    liveBase = await readBase();
    if (liveBase !== baseSha) {
      headSha = await rebase(liveBase, headSha);
      baseSha = liveBase;
      continue;
    }

    requireReview(await readPr(), context, headSha);
    requireNoBlockingReviews(await readReviews());
    liveBase = await readBase();
    if (liveBase !== baseSha) {
      headSha = await rebase(liveBase, headSha);
      baseSha = liveBase;
      continue;
    }
    const result = await merge(headSha);
    if (result.merged === true) return { headSha, baseSha };
    liveBase = await readBase();
    if (liveBase === baseSha)
      throw new Error(result.message ?? 'GitHub declined the ingest merge.');
    headSha = await rebase(liveBase, headSha);
    baseSha = liveBase;
  }
  throw new Error('Main kept advancing; ingest PR remains open.');
}

if (
  process.argv[1] &&
  import.meta.url ===
    pathToFileURL(await realpath(resolve(process.argv[1]))).href
) {
  const env = process.env;
  const prUrl = new URL(env.REVIEW_PR_URL);
  const context = {
    repository: env.GITHUB_REPOSITORY,
    prNumber: Number(prUrl.pathname.split('/').at(-1)),
    branch: env.REVIEW_BRANCH,
    botLogin: env.REVIEW_BOT_LOGIN,
    baseSha: env.REVIEW_BASE_SHA,
    headSha: env.REVIEW_HEAD_SHA,
  };
  if (
    prUrl.origin !== 'https://github.com' ||
    prUrl.pathname !== `/${context.repository}/pull/${context.prNumber}` ||
    !/^\d+$/.test(prUrl.pathname.split('/').at(-1))
  )
    throw new Error('Unexpected ingest PR URL.');

  const git = (...args) =>
    execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd();
  const remoteSha = (ref) => {
    const result = git('ls-remote', 'origin', ref).split('\t')[0];
    if (!sha.test(result)) throw new Error(`Missing remote ref: ${ref}`);
    return result;
  };
  const api = async (path, token, body) => {
    const response = await fetch(`https://api.github.com${path}`, {
      method: body ? 'PUT' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (body && [403, 405, 409, 422].includes(response.status))
      return {
        merged: false,
        message: `GitHub declined the ingest merge (${response.status}).`,
      };
    if (!response.ok)
      throw new Error(`GitHub API failed (${response.status}).`);
    return response.json();
  };
  const prPath = `/repos/${context.repository}/pulls/${context.prNumber}`;
  const read = (path) => api(path, env.READ_TOKEN);
  const appToken = env.INGEST_APP_TOKEN;
  if (!env.READ_TOKEN || !appToken)
    throw new Error('Ingest merge tokens are missing.');

  const result = await mergeIngestReview({
    context,
    readPr: () => read(prPath),
    readReviews: () => read(`${prPath}/reviews?per_page=100`),
    readBase: () => remoteSha('refs/heads/main'),
    readHead: () => remoteSha(`refs/heads/${context.branch}`),
    awaitInitialHead: async (headSha) => {
      for (let poll = 0; poll < 10; poll++) {
        const pr = await read(prPath);
        requireReview(pr, context, headSha, true);
        if (pr.head.sha === headSha) return;
        await sleepFor(2000);
      }
      throw new Error('Pushed ingest PR head did not become visible.');
    },
    waitForValidate: (headSha) =>
      waitForGtfsPrValidate({
        repository: context.repository,
        prNumber: context.prNumber,
        headSha,
        baseBranch: 'main',
        botLogin: context.botLogin,
        checkedAt: new Date().toISOString(),
        reviewLabel: 'Ingest',
        api: read,
      }),
    rebase: async (baseSha, headSha) => {
      git('fetch', 'origin', 'main', context.branch);
      if (
        git('rev-parse', 'origin/main') !== baseSha ||
        git('rev-parse', `origin/${context.branch}`) !== headSha
      )
        throw new Error('Ingest base or branch moved during rebase.');
      git('checkout', '-B', 'main', baseSha);
      replayExistingIssueChanges(baseSha, headSha);
      const safeEnv = { ...process.env };
      delete safeEnv.READ_TOKEN;
      delete safeEnv.INGEST_APP_TOKEN;
      delete safeEnv.GH_TOKEN;
      execFileSync('npm', ['ci'], { stdio: 'inherit', env: safeEnv });
      execFileSync('bash', ['scripts/validate-ingest.sh'], {
        stdio: 'inherit',
        env: safeEnv,
      });
      git(
        '-c',
        'user.name=github-actions[bot]',
        '-c',
        'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit',
        '-m',
        'chore(data): automated changes',
      );
      if (git('status', '--porcelain'))
        throw new Error('Ingest rebase left unexpected files.');
      const newHead = git('rev-parse', 'HEAD');
      verifyIngestCandidate(baseSha, newHead);
      if (
        remoteSha('refs/heads/main') !== baseSha ||
        remoteSha(`refs/heads/${context.branch}`) !== headSha
      )
        throw new Error('Ingest base or branch moved before push.');
      execFileSync(
        'git',
        [
          'push',
          `--force-with-lease=refs/heads/${context.branch}:${headSha}`,
          'origin',
          `${newHead}:refs/heads/${context.branch}`,
        ],
        {
          stdio: 'inherit',
          env: { ...safeEnv, GH_TOKEN: appToken },
        },
      );
      for (let poll = 0; poll < 10; poll++) {
        if ((await read(prPath)).head?.sha === newHead) return newHead;
        await sleepFor(2000);
      }
      throw new Error('Updated ingest PR head did not become visible.');
    },
    merge: (headSha) =>
      api(`${prPath}/merge`, appToken, {
        sha: headSha,
        merge_method: 'squash',
        commit_title: 'chore(data): automated ingest',
        commit_message: `Validated issue data from ${context.branch}.\n\nCo-Authored-By: Codex <noreply@openai.com>`,
      }),
  });
  const summary = `Merged ingest PR #${context.prNumber} at ${result.headSha}.`;
  console.log(summary);
  if (env.GITHUB_STEP_SUMMARY)
    await appendFile(env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
