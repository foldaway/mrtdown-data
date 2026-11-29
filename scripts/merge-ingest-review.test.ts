import { expect, test, vi } from 'vitest';
import { mergeIngestReview } from './merge-ingest-review.mjs';

function fixture() {
  const baseSha = 'a'.repeat(40);
  const headSha = 'b'.repeat(40);
  const context = {
    repository: 'foldaway/mrtdown-data',
    prNumber: 518,
    branch: 'automated-123',
    botLogin: 'foldaway-ingest-review[bot]',
    baseSha,
    headSha,
  };
  const pr = {
    state: 'open',
    draft: false,
    user: { login: context.botLogin },
    head: {
      sha: headSha,
      ref: context.branch,
      repo: { full_name: context.repository },
    },
    base: { ref: 'main', repo: { full_name: context.repository } },
    requested_reviewers: [],
    requested_teams: [],
  };
  const deps = {
    context,
    readPr: vi.fn(async () => pr),
    readReviews: vi.fn(async () => []),
    readBase: vi.fn(async () => baseSha),
    readHead: vi.fn(async () => pr.head.sha),
    awaitInitialHead: vi.fn(async () => undefined),
    rebase: vi.fn(async () => 'c'.repeat(40)),
    waitForValidate: vi.fn(async () => undefined),
    merge: vi.fn(async () => ({ merged: true })),
  };
  return { deps, pr };
}

test('merges only the checked head after independent Validate', async () => {
  const { deps } = fixture();
  let finishValidation: (() => void) | undefined;
  deps.waitForValidate.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finishValidation = resolve;
      }),
  );
  const merging = mergeIngestReview(deps);
  await vi.waitFor(() =>
    expect(deps.waitForValidate).toHaveBeenCalledWith(deps.context.headSha),
  );
  expect(deps.merge).not.toHaveBeenCalled();
  finishValidation?.();
  await expect(merging).resolves.toEqual({
    baseSha: deps.context.baseSha,
    headSha: deps.context.headSha,
  });
  expect(deps.awaitInitialHead).toHaveBeenCalledWith(deps.context.headSha);
  expect(deps.merge).toHaveBeenCalledWith(deps.context.headSha);
});

test('leaves the PR open when Validate fails', async () => {
  const { deps } = fixture();
  deps.waitForValidate.mockRejectedValue(new Error('Validate failed.'));
  await expect(mergeIngestReview(deps)).rejects.toThrow('Validate failed.');
  expect(deps.merge).not.toHaveBeenCalled();
});

test('waits for the pushed PR head to become visible before checking identity', async () => {
  const { deps } = fixture();
  let revealHead: (() => void) | undefined;
  deps.awaitInitialHead.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        revealHead = resolve;
      }),
  );
  const merging = mergeIngestReview(deps);
  await vi.waitFor(() => expect(deps.awaitInitialHead).toHaveBeenCalled());
  expect(deps.readPr).not.toHaveBeenCalled();
  expect(deps.merge).not.toHaveBeenCalled();
  revealHead?.();
  await expect(merging).resolves.toEqual({
    baseSha: deps.context.baseSha,
    headSha: deps.context.headSha,
  });
});

test('rebases and waits for a fresh Validate when main advances', async () => {
  const { deps, pr } = fixture();
  const newBase = 'd'.repeat(40);
  const newHead = 'c'.repeat(40);
  let baseReads = 0;
  deps.readBase.mockImplementation(async () =>
    ++baseReads >= 2 ? newBase : deps.context.baseSha,
  );
  deps.rebase.mockImplementation(async () => {
    pr.head.sha = newHead;
    return newHead;
  });
  await expect(mergeIngestReview(deps)).resolves.toEqual({
    baseSha: newBase,
    headSha: newHead,
  });
  expect(deps.rebase).toHaveBeenCalledWith(newBase, deps.context.headSha);
  expect(deps.waitForValidate.mock.calls).toEqual([
    [deps.context.headSha],
    [newHead],
  ]);
  expect(deps.merge).toHaveBeenCalledWith(newHead);
});

test('catches a base change at the last pre-merge read', async () => {
  const { deps, pr } = fixture();
  const newBase = 'd'.repeat(40);
  const newHead = 'c'.repeat(40);
  let baseReads = 0;
  deps.readBase.mockImplementation(async () =>
    ++baseReads >= 3 ? newBase : deps.context.baseSha,
  );
  deps.rebase.mockImplementation(async () => {
    pr.head.sha = newHead;
    return newHead;
  });
  await expect(mergeIngestReview(deps)).resolves.toEqual({
    baseSha: newBase,
    headSha: newHead,
  });
  expect(deps.merge).toHaveBeenCalledOnce();
  expect(deps.merge).toHaveBeenCalledWith(newHead);
});

test('rejects a changed bot identity or review head', async () => {
  const { deps, pr } = fixture();
  pr.user.login = 'someone-else[bot]';
  await expect(mergeIngestReview(deps)).rejects.toThrow('identity or head');
  expect(deps.merge).not.toHaveBeenCalled();
  pr.user.login = deps.context.botLogin;
  deps.readHead.mockResolvedValue('f'.repeat(40));
  await expect(mergeIngestReview(deps)).rejects.toThrow(
    'branch changed concurrently',
  );
  expect(deps.merge).not.toHaveBeenCalled();
});

test('respects a requested human review', async () => {
  const { deps } = fixture();
  deps.readReviews
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ state: 'CHANGES_REQUESTED' }]);
  await expect(mergeIngestReview(deps)).rejects.toThrow('manual review');
  expect(deps.merge).not.toHaveBeenCalled();
});
