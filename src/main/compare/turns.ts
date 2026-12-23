import { comparisonOf, endedTurn, held, memberSession } from '../../shared/comparison'
import type { TurnEnd } from '../../shared/types'
import type { CompareDeps } from './deps'

// Keeps how each compared agent's last turn ended; once decided, the comparison stays as it was.
export function noteComparedTurn(d: Pick<CompareDeps, 'store'>, turn: TurnEnd): void {
  if (turn.retrying || turn.shutdown || (!turn.started && turn.error === null)) return
  const state = d.store.get()
  const session = state.sessions.find(({ id }) => id === turn.sessionId)
  if (!session || !held(state, session.taskId)) return
  const isMembers = comparisonOf(state, session.taskId)?.members.some(
    (member) => member.taskId === session.taskId && memberSession(state, member)?.id === session.id
  )
  if (!isMembers) return
  d.store.update((draft) => {
    const member = comparisonOf(draft, session.taskId)?.members.find(
      ({ taskId }) => taskId === session.taskId
    )
    if (member) member.ended = endedTurn(state, session, turn)
  })
}
