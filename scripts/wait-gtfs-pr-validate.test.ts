import { describe, expect, it } from 'vitest';
import { waitForGtfsPrValidate } from './wait-gtfs-pr-validate.mjs';

function fixture() {
  const now = Date.parse('2026-11-28T23:00:00Z');
  let time = now;
  const headSha = 'a'.repeat(40);
  const mergeSha = 'b'.repeat(40);
  const pr = {
    state: 'open',
    draft: false,
    user: { login: 'foldaway-gtfs-review-bot[bot]' },
    head: { sha: headSha, repo: { full_name: 'foldaway/mrtdown-data' } },
    base: { ref: 'main', repo: { full_name: 'foldaway/mrtdown-data' } },
    mergeable: true,
    merge_commit_sha: mergeSha,
  };
  const check = {
    name: 'validate',
    app: { slug: 'github-actions' },
    head_sha: headSha,
    pull_requests: [{ number: 516 }],
    details_url:
      'https://github.com/foldaway/mrtdown-data/actions/runs/123/job/456',
    status: 'in_progress',
    conclusion: null as string | null,
  };
  const run = {
    name: 'Validate',
    event: 'pull_request',
    status: 'completed',
    conclusion: 'success',
    head_sha: headSha,
    pull_requests: [{ number: 516 }],
  };
  const paths: string[] = [];
  const args = {
    repository: 'foldaway/mrtdown-data',
    prNumber: 516,
    headSha,
    baseBranch: 'main',
    botLogin: pr.user.login,
    checkedAt: new Date(now - 60_000).toISOString(),
    clock: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
    api: async (path: string) => {
      paths.push(path);
      if (path.includes('/check-runs'))
        return path.includes(`/commits/${headSha}/`)
          ? { total_count: 1, check_runs: [check] }
          : { total_count: 0, check_runs: [] };
      if (path.includes('/actions/runs/')) return run;
      return pr;
    },
  };
  return { args, pr, check, run, paths };
}

describe('GTFS PR validation wait', () => {
  it('waits for the PR head Validate check from GitHub Actions', async () => {
    const { args, check, paths } = fixture();
    let polls = 0;
    const originalApi = args.api;
    args.api = async (path) => {
      if (
        path.includes(`/commits/${args.headSha}/check-runs`) &&
        ++polls === 2
      ) {
        check.status = 'completed';
        check.conclusion = 'success';
      }
      return originalApi(path);
    };
    await expect(waitForGtfsPrValidate(args)).resolves.toEqual({
      checkSha: 'a'.repeat(40),
    });
    expect(polls).toBe(2);
    expect(paths).toContain(
      `/repos/foldaway/mrtdown-data/commits/${'a'.repeat(40)}/check-runs?check_name=validate&filter=latest&per_page=100`,
    );
  });

  it.each([
    'failure',
    'skipped',
    'neutral',
  ])('refuses a completed %s Validate result', async (conclusion) => {
    const { args, check } = fixture();
    check.status = 'completed';
    check.conclusion = conclusion;
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      `Validate ended with ${conclusion}.`,
    );
  });

  it('uses a test-merge Validate result when GitHub reports one', async () => {
    const { args, check, pr, run } = fixture();
    check.head_sha = pr.merge_commit_sha;
    check.status = 'completed';
    check.conclusion = 'success';
    run.head_sha = pr.merge_commit_sha;
    const originalApi = args.api;
    args.api = async (path) =>
      path.includes(`/commits/${pr.merge_commit_sha}/check-runs`)
        ? { total_count: 1, check_runs: [check] }
        : originalApi(path);
    await expect(waitForGtfsPrValidate(args)).resolves.toEqual({
      checkSha: pr.merge_commit_sha,
    });
  });

  it('keeps polling after the job passes while its parent run is finishing', async () => {
    const { args, check, run } = fixture();
    check.status = 'completed';
    check.conclusion = 'success';
    run.status = 'in_progress';
    let polls = 0;
    const originalApi = args.api;
    args.api = async (path) => {
      if (path.includes('/actions/runs/') && ++polls === 2)
        run.status = 'completed';
      return originalApi(path);
    };
    await expect(waitForGtfsPrValidate(args)).resolves.toEqual({
      checkSha: args.headSha,
    });
    expect(polls).toBe(2);
  });

  it('refuses a changed PR head or author', async () => {
    const { args, pr } = fixture();
    pr.head.sha = 'c'.repeat(40);
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      'GTFS review PR identity changed',
    );
    pr.head.sha = args.headSha;
    pr.user.login = 'github-actions[bot]';
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      'GTFS review PR identity changed',
    );
  });

  it('requires the check to belong to this PR and its Validate run', async () => {
    const { args, check, run } = fixture();
    check.status = 'completed';
    check.conclusion = 'success';
    check.app.slug = 'other-app';
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      'unexpected source',
    );
    check.app.slug = 'github-actions';
    run.event = 'workflow_dispatch';
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      'does not belong to this PR',
    );
  });

  it('leaves the PR open if Validate never reports before preparation expires', async () => {
    const { args } = fixture();
    args.checkedAt = new Date(
      Date.parse(args.checkedAt) - 58 * 60_000,
    ).toISOString();
    await expect(waitForGtfsPrValidate(args)).rejects.toThrow(
      'Validate did not pass before the GTFS preparation deadline.',
    );
  });
});
