import { beforeEach, describe, expect, it } from 'vitest'
import { boardContent, menuCounts } from '../../src/renderer/src/board-menu'
import { boardModel } from '../../src/renderer/src/board-model'
import { agentChoices, chosenAgents } from '../../src/renderer/src/compare-choice'
import { memberFacts, wordOf } from '../../src/renderer/src/comparison-view'
import { t } from '../../src/renderer/src/strings/t'
import { defaultState } from '../../src/main/store'
import type { Comparison } from '../../src/shared/comparison'
import type { AgentKind, AppState, PermissionRequest } from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

const NOW = Date.parse('2026-11-08T12:00:00.000Z')
const quiet = {
  requests: [] as PermissionRequest[],
  quickReplies: {},
  lastLine: {},
  background: {},
  orchestrators: {}
}
let state: AppState
let comparison: Comparison

function addAccount(id: string, vendor: AgentKind): void {
  state.aiAccounts.push({ id, vendor, label: id, configDir: `/${id}`, email: null, createdAt: '' })
}

beforeEach(() => {
  state = defaultState()
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    repoPath: '/repo',
    name: 'repo',
    slug: 'repo',
    secrets: [],
    overrides: {}
  })
  const ended = { outcome: 'finished' as const, message: 'Done', account: 'Old', workMs: 7 }
  comparison = comparisonFor([memberFor('claude', { ended }), memberFor('codex', { ended })])
  state.comparisons = [comparison]
  state.tasks = [taskOf('claude'), taskOf('codex'), taskOf('own')]
  state.sessions = [
    sessionOf('claude', { hasRunTurn: true, unread: true }),
    sessionOf('codex', { agent: 'codex', hasRunTurn: true, status: 'running' }),
    sessionOf('own', { unread: true })
  ]
})

describe('a comparison on the Board', () => {
  const content = (spaceId: string | null = null): ReturnType<typeof boardContent> =>
    boardContent(boardModel(state, quiet), spaceId)

  it('is one group while an agent works, and its tasks have no rows of their own', () => {
    const { comparing, running, needsYou, idle } = content()
    expect(comparing.map(({ members }) => members.map(({ word }) => word))).toEqual([
      ['finished', 'running']
    ])
    expect(running).toEqual([])
    expect(needsYou.map(({ sessionId }) => sessionId)).toEqual(['own'])
    expect(idle.map(({ lane }) => lane.taskId)).not.toContain('claude')
  })

  it('waits on the author once every agent is at rest', () => {
    const before = menuCounts(boardModel(state, quiet), null).waiting
    state.sessions[1].status = 'error'
    const { comparing, compared } = content()
    expect(comparing).toEqual([])
    expect(compared).toMatchObject([{ id: 'comparison', phase: 'ready', usable: 2 }])
    expect(menuCounts(boardModel(state, quiet), null).waiting).toBe(before + 1)
    expect(content('another space').compared).toEqual([])
  })

  it('leaves the Board once decided', () => {
    comparison.decision = { kind: 'pick', agent: 'claude', step: 'done' }
    const { comparing, compared } = content()
    expect([comparing, compared]).toEqual([[], []])
  })
})

describe('what a member shows', () => {
  it('waits for the author while one of its sessions asks', () => {
    const request: PermissionRequest = {
      type: 'permission-request',
      askedAt: '',
      toolKind: null,
      acpSessionId: 'acp',
      sessionId: 'codex',
      requestId: 'r',
      title: 'Run',
      options: []
    }
    const word = (requests: PermissionRequest[]): string =>
      wordOf(state, comparison, comparison.members[1], { requests, quickReplies: {} })
    expect([word([]), word([request])]).toEqual(['running', 'waiting'])
  })

  it('adds the running turn to its time, and reads the record once the task is gone', () => {
    addAccount('work', 'codex')
    Object.assign(state.sessions[1], {
      accountId: 'work',
      cost: { workMs: 1000, reported: 0, todayUsd: 0, day: '2026-11-08' }
    })
    const startedAt = new Date(NOW - 500).toISOString()
    expect(memberFacts(state, comparison.members[1], startedAt, NOW)).toEqual({
      account: 'work',
      workMs: 1500
    })
    expect(memberFacts(state, { ...comparison.members[1], taskId: null }, undefined, NOW)).toEqual({
      account: 'Old',
      workMs: 7
    })
  })
})

describe('the agents offered in the dialog', () => {
  it('say why one cannot start, and start the picked or else the best account', () => {
    for (const [id, vendor] of [
      ['claude-1', 'claude'],
      ['claude-2', 'claude'],
      ['codex-1', 'codex']
    ] as const)
      addAccount(id, vendor)
    const { identity } = state.spaces[0]
    identity.claudeAccountIds = ['claude-1', 'claude-2']
    identity.codexAccountIds = ['codex-1']
    const choices = agentChoices(state, 'project', [], NOW)
    expect(choices.map(({ agent, best }) => [agent, best])).toEqual([
      ['claude', 'claude-1'],
      ['codex', 'codex-1'],
      ['grok', undefined]
    ])
    expect(choices[2].reason).toBe(t('newTask.noAccount', { agent: t('vendor.grok') }))

    const chosen = (
      left: AgentKind[],
      picked: Partial<Record<AgentKind, string>>,
      frozen: string[] = []
    ): string[] =>
      chosenAgents(choices, new Set(left), picked, (id) => frozen.includes(id)).map(
        ({ accountId }) => accountId
      )
    expect(chosen([], {})).toEqual(['claude-1', 'codex-1'])
    expect(chosen(['codex'], { claude: 'claude-2' })).toEqual(['claude-2'])
    expect(chosen([], { claude: 'claude-2' }, ['claude-2'])).toEqual(['claude-1', 'codex-1'])
    expect(chosen([], { claude: 'gone' })).toEqual(['claude-1', 'codex-1'])
  })
})
