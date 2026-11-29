import { appendFile, readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleepFor } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;
const bot = /^[a-z0-9][a-z0-9-]*\[bot\]$/;
const maxWaitMs = 15 * 60 * 1000;
const pollMs = 10 * 1000;

/** Wait only for GitHub Actions' Validate job on this exact PR. */
export async function waitForGtfsPrValidate({
  repository,
  prNumber,
  headSha,
  baseBranch,
  botLogin,
  checkedAt,
  api,
  reviewLabel = 'GTFS',
  clock = Date.now,
  sleep = sleepFor,
}) {
  const preparedAt = Date.parse(checkedAt);
  const now = clock();
  if (
    !/^[\w.-]+\/[\w.-]+$/.test(repository) ||
    !Number.isSafeInteger(prNumber) ||
    prNumber < 1 ||
    !sha.test(headSha) ||
    !/^[\w./-]+$/.test(baseBranch) ||
    !bot.test(botLogin) ||
    !Number.isFinite(preparedAt) ||
    preparedAt > now ||
    now - preparedAt > 3600000
  )
    throw new Error(`Invalid or stale ${reviewLabel} review context.`);

  const deadline = Math.min(preparedAt + 3600000, now + maxWaitMs);
  const prPath = `/repos/${repository}/pulls/${prNumber}`;
  while (clock() < deadline) {
    const pr = await api(prPath);
    if (
      pr.state !== 'open' ||
      pr.draft ||
      pr.user?.login !== botLogin ||
      pr.head?.sha !== headSha ||
      pr.head.repo?.full_name !== repository ||
      pr.base?.ref !== baseBranch ||
      pr.base.repo?.full_name !== repository
    )
      throw new Error(
        `${reviewLabel} review PR identity changed while awaiting Validate.`,
      );
    if (pr.mergeable === false)
      throw new Error(`${reviewLabel} review PR cannot be merged.`);

    if (pr.mergeable === true && sha.test(pr.merge_commit_sha)) {
      const checkFor = async (ref) => {
        const checks = await api(
          `/repos/${repository}/commits/${ref}/check-runs?check_name=validate&filter=latest&per_page=100`,
        );
        if (
          !Array.isArray(checks.check_runs) ||
          checks.total_count !== checks.check_runs.length ||
          checks.total_count > 1
        )
          throw new Error('Validate check result is ambiguous.');
        return checks.check_runs[0];
      };
      // GitHub evaluates the test merge when it has a check, otherwise the head.
      let checkSha = pr.merge_commit_sha;
      let check = await checkFor(checkSha);
      if (!check) {
        checkSha = headSha;
        check = await checkFor(checkSha);
      }
      if (check) {
        if (
          check.name !== 'validate' ||
          check.app?.slug !== 'github-actions' ||
          check.head_sha !== checkSha ||
          !check.pull_requests?.some((item) => item.number === prNumber)
        )
          throw new Error('Validate check has an unexpected source.');
        if (check.status === 'completed') {
          if (check.conclusion !== 'success')
            throw new Error(
              `Validate ended with ${check.conclusion ?? 'no result'}.`,
            );
          const prefix = `https://github.com/${repository}/actions/runs/`;
          const match = check.details_url?.startsWith(prefix)
            ? /^(\d+)\/job\/\d+$/.exec(check.details_url.slice(prefix.length))
            : null;
          if (!match)
            throw new Error('Validate check has an unexpected run URL.');
          const run = await api(
            `/repos/${repository}/actions/runs/${match[1]}`,
          );
          if (
            run.name !== 'Validate' ||
            run.event !== 'pull_request' ||
            ![headSha, pr.merge_commit_sha].includes(run.head_sha) ||
            !run.pull_requests?.some((item) => item.number === prNumber)
          )
            throw new Error('Validate run does not belong to this PR.');
          if (run.status === 'completed') {
            if (run.conclusion !== 'success')
              throw new Error(`Validate run ended with ${run.conclusion}.`);
            return { checkSha };
          }
          if (
            ![
              'queued',
              'in_progress',
              'pending',
              'requested',
              'waiting',
            ].includes(run.status)
          )
            throw new Error('Validate run has an unexpected status.');
        }
      }
    }
    await sleep(Math.min(pollMs, deadline - clock()));
  }
  throw new Error(
    `Validate did not pass before the ${reviewLabel} preparation deadline.`,
  );
}

if (
  process.argv[1] &&
  import.meta.url ===
    pathToFileURL(await realpath(resolve(process.argv[1]))).href
) {
  const env = process.env;
  const prUrl = new URL(env.REVIEW_PR_URL);
  if (
    prUrl.origin !== 'https://github.com' ||
    prUrl.pathname !==
      `/${env.GITHUB_REPOSITORY}/pull/${prUrl.pathname.split('/').at(-1)}` ||
    !/^\d+$/.test(prUrl.pathname.split('/').at(-1))
  )
    throw new Error('Unexpected GTFS review PR URL.');
  const report = JSON.parse(await readFile(env.AUTOMATIC_REPORT_JSON, 'utf8'));
  if (!['no-op', 'ready'].includes(report.decision))
    throw new Error('No eligible GTFS preparation to validate.');
  const api = async (path) => {
    const response = await fetch(`https://api.github.com${path}`, {
      headers: {
        Authorization: `Bearer ${env.GH_TOKEN}`,
        Accept: 'application/vnd.github+json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw new Error(`GitHub API failed (${response.status}).`);
    return response.json();
  };
  try {
    await waitForGtfsPrValidate({
      repository: env.GITHUB_REPOSITORY,
      prNumber: Number(prUrl.pathname.split('/').at(-1)),
      headSha: env.REVIEW_HEAD_SHA,
      baseBranch: env.BASE_BRANCH,
      botLogin: env.REVIEW_BOT_LOGIN,
      checkedAt: report.preparation?.checkedAt,
      api,
    });
    if (env.GITHUB_STEP_SUMMARY)
      await appendFile(
        env.GITHUB_STEP_SUMMARY,
        'GTFS review Validate passed.\n',
      );
  } catch (error) {
    if (env.GITHUB_STEP_SUMMARY)
      await appendFile(
        env.GITHUB_STEP_SUMMARY,
        `GTFS review left open: ${error.message}\n`,
      );
    throw error;
  }
}
