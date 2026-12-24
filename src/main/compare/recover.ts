import { byId } from '../../shared/by-id'
import { dropBrokenComparisons, memberOf } from '../../shared/comparison'
import { messageOf } from '../../shared/errors'
import { splitLines } from '../../shared/lines'
import { t } from '../../renderer/src/strings/t'
import { record } from '../finish/local-merge'
import { defaultBranchOf } from '../finish/merge-policy'
import { branchTip, git } from '../git'
import { finishDecision, settlePick } from './decide'
import { comparisonIn, type CompareDeps } from './deps'
import { refreshComparison } from './results'
import { sendTexts } from './start'

// Once the sessions resumed at launch: goes on with whatever a quit or a crash cut short.
export async function recoverComparisons(d: CompareDeps): Promise<void> {
  await Promise.all(
    d.store.get().comparisons.map(({ id }) =>
      d.queue
        .run(id, () => recover(d, id))
        .catch((error: unknown) => {
          d.report(messageOf(error))
        })
    )
  )
}

async function recover(d: CompareDeps, id: string): Promise<void> {
  const { decision } = comparisonIn(d.store.get(), id)
  if (!decision) return restart(d, id)
  if (decision.kind === 'pick' && decision.step === 'merging') {
    await findMerge(d, id)
    await settlePick(d, id)
  }
  await finishDecision(d, id)
}

async function restart(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.update((draft) => {
    for (const member of comparisonIn(draft, id).members)
      if (member.branch === null) member.notStarted ??= t('compare.cutOff')
    dropBrokenComparisons(draft)
  })
  if (!state.comparisons.some((comparison) => comparison.id === id)) return
  await sendTexts(d, id)
  // Waits for this step to end, as it runs in the same queue.
  void refreshComparison(d, id)
}

// A merge git made but Moly had no time to save: the one that took in the picked branch's tip.
async function findMerge(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const comparison = comparisonIn(state, id)
  if (comparison.decision?.kind !== 'pick') return
  const { taskId, sessionId } = memberOf(comparison, comparison.decision.agent)
  if (!taskId || !sessionId) return
  const task = byId(state.tasks, taskId, 'task')
  if (task.localMerge?.merge) return
  const { repoPath } = byId(state.projects, task.projectId, 'project')
  const env = await d.gitEnv(task.projectId)
  const tip = await branchTip(repoPath, task.branch, env)
  const range = `${comparison.baseCommit}..refs/heads/${defaultBranchOf(task.baseRef)}`
  const merges = await git(
    repoPath,
    ['rev-list', '--first-parent', '--merges', '--parents', range],
    env
  )
  const found = splitLines(merges)
    .map((line) => line.split(' '))
    .find(([, , taken]) => taken !== undefined && taken === tip)
  if (!found) return
  const [commit, before] = found
  record(d.localMerge, taskId, (local) => {
    local.merge = { before, commit, tip, sessionId }
    delete local.refused
  })
}
