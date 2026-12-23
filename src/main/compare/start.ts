import { randomUUID } from 'node:crypto'
import { byId } from '../../shared/by-id'
import {
  memberOf,
  unsent,
  type Comparison,
  type ComparisonInput,
  type ComparisonMember
} from '../../shared/comparison'
import type { Settings } from '../../shared/types'
import { messageOf } from '../../shared/errors'
import { splitLines } from '../../shared/lines'
import { t } from '../../renderer/src/strings/t'
import { git, hasRemote } from '../git'
import { comparisonIn, type CompareDeps } from './deps'

const TITLE_CHARS = 60

function titleOf({ title, text }: ComparisonInput): string {
  return title.trim() || splitLines(text.trim())[0].slice(0, TITLE_CHARS).trim()
}

async function baseCommitOf(d: CompareDeps, projectId: string): Promise<string> {
  const { repoPath } = byId(d.store.get().projects, projectId, 'project')
  const env = await d.gitEnv(projectId)
  if (await hasRemote(repoPath, env)) throw new Error(t('compare.notLocal'))
  const base = await d.sessions.getTaskBase(projectId)
  return (await git(repoPath, ['rev-parse', '--verify', `${base}^{commit}`], env)).trim()
}

function assertAllowed({ compare }: Settings, { agents, skillFlowId }: ComparisonInput): void {
  if (new Set(agents.map(({ accountId }) => accountId)).size > compare.maxAccounts)
    throw new Error(t('compare.overLimit', { limit: compare.maxAccounts }))
  if (compare.needsPreset && skillFlowId === null) throw new Error(t('compare.needsPreset'))
}

export async function startComparison(d: CompareDeps, input: ComparisonInput): Promise<string> {
  assertAllowed(d.store.get().settings, input)
  const comparison: Comparison = {
    id: randomUUID(),
    projectId: input.projectId,
    title: titleOf(input),
    text: input.text,
    baseCommit: await baseCommitOf(d, input.projectId),
    createdAt: new Date().toISOString(),
    skillFlowId: input.skillFlowId,
    members: input.agents.map((agent) => ({
      ...agent,
      taskId: null,
      sessionId: null,
      branch: null
    })),
    decision: null
  }
  d.store.update((draft) => {
    draft.comparisons.push(comparison)
  })
  await d.queue.run(comparison.id, () => startMembers(d, comparison))
  return comparison.id
}

async function startMembers(d: CompareDeps, comparison: Comparison): Promise<void> {
  const failures: unknown[] = []
  for (const member of comparison.members)
    try {
      await makeTask(d, comparison, member)
    } catch (error) {
      failures.push(error)
      d.store.update((draft) => {
        memberOf(comparisonIn(draft, comparison.id), member.agent).notStarted = messageOf(error)
      })
    }
  if (failures.length === comparison.members.length) {
    d.store.update((draft) => {
      draft.comparisons = draft.comparisons.filter(({ id }) => id !== comparison.id)
    })
    throw failures[0]
  }
  await sendTexts(d, comparison.id)
}

async function makeTask(
  d: CompareDeps,
  { id, projectId, title, baseCommit, skillFlowId }: Comparison,
  { agent, accountId }: ComparisonMember
): Promise<void> {
  await d.sessions.createTask(
    {
      projectId,
      title: t('compare.taskTitle', { title, agent: t(`vendor.${agent}`) }),
      agent,
      startAt: baseCommit,
      comparisonId: id
    },
    d.startOptions({ projectId, agent, accountId, skillFlowId })
  )
}

export async function sendTexts(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const { members, text } = comparisonIn(state, id)
  await Promise.all(
    members.map(async (member) => {
      if (!member.sessionId || !unsent(state, member)) return
      try {
        await d.sessions.sendPrompt(member.sessionId, text)
        d.store.update((draft) => {
          memberOf(comparisonIn(draft, id), member.agent).sent = true
        })
      } catch (error) {
        d.report(messageOf(error))
      }
    })
  )
}
