import type { ComparedAgent } from '../../shared/comparison'
import {
  bestAccount,
  startAccounts,
  startFrozen,
  type AccountOption
} from '../../shared/start-accounts'
import { AGENT_KINDS, type AgentKind, type AppState, type LimitSnapshot } from '../../shared/types'
import { agentName } from './format'
import { t } from './strings/t'

export interface AgentChoice {
  agent: AgentKind
  accounts: AccountOption[]
  // The unfrozen account with the most left; none means the agent cannot start.
  best: string | undefined
  reason: string | null
}

export function agentChoice(
  state: AppState,
  projectId: string,
  agent: AgentKind,
  limits: LimitSnapshot[],
  now: number
): AgentChoice {
  const accounts = startAccounts(state, projectId, agent)
  const free = accounts.filter(({ id }) => !startFrozen(state, projectId, id, now))
  const best = bestAccount(
    free.map(({ id }) => id),
    limits,
    now
  )
  const reason = accounts.length === 0 ? 'newTask.noAccount' : 'limits.freeze.allFrozen'
  return {
    agent,
    accounts,
    best,
    reason: best === undefined ? t(reason, { agent: agentName(agent) }) : null
  }
}

export function agentChoices(
  state: AppState,
  projectId: string,
  limits: LimitSnapshot[],
  now: number
): AgentChoice[] {
  return AGENT_KINDS.map((agent) => agentChoice(state, projectId, agent, limits, now))
}

// What the author picked, less the agents that cannot start and accounts frozen since.
export function chosenAgents(
  choices: readonly AgentChoice[],
  left: ReadonlySet<AgentKind>,
  picked: Partial<Record<AgentKind, string>>,
  frozen: (accountId: string) => boolean
): ComparedAgent[] {
  return choices.flatMap(({ agent, accounts, best }) => {
    if (best === undefined || left.has(agent)) return []
    const pick = accounts.find(({ id }) => id === picked[agent] && !frozen(id))
    return [{ agent, accountId: pick?.id ?? best }]
  })
}
