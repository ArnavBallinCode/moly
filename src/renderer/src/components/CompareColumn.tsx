import { Fragment, type ReactNode } from 'react'
import { MessageSquare, Undo2 } from 'lucide-react'
import {
  memberSession,
  pickable,
  type Comparison,
  type ComparisonMember,
  type MemberWord
} from '../../../shared/comparison'
import type { AppState } from '../../../shared/types'
import { memberFacts, wordOf, WORD_GLYPH } from '../comparison-view'
import { agentName, roughDurationLabel } from '../format'
import { useNow } from '../hooks'
import { selectTask, useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { Markdown } from './aui/markdown'
import { StatusGlyph } from './StatusGlyph'

export function CompareColumn({
  state,
  comparison,
  member,
  busy,
  onUse,
  onUndo
}: {
  state: AppState
  comparison: Comparison
  member: ComparisonMember
  busy: boolean
  onUse: () => void
  onUndo: (taskId: string) => void
}): React.JSX.Element {
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const session = memberSession(state, member)
  const turnStartedAt = useMoly((store) =>
    session ? store.liveActivities[session.id]?.turnStartedAt : undefined
  )
  const now = useNow().getTime()
  const { agent, branch, taskId } = member
  const name = agentName(agent)
  const word = wordOf(state, comparison, member, { requests, quickReplies })
  const { account, workMs } = memberFacts(state, member, turnStartedAt, now)
  const facts = [
    branch && <span className="font-mono text-[11px]">{branch}</span>,
    workMs !== null && t('compare.page.workedFor', { time: roughDurationLabel(workMs / 1000) }),
    t('compare.page.account', { account })
  ].filter(Boolean)
  const gone = word === 'discarded' || word === 'removed'
  return (
    <article
      aria-label={name}
      className={`flex min-w-0 flex-col rounded-lg border bg-bg ${word === 'merged' ? 'border-st-done' : 'border-line-strong'} ${gone ? 'text-muted' : ''}`}
    >
      <header className="grid gap-1.5 border-b border-line px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2">
          <AgentLogo agent={agent} decorative />
          <h3 className="font-semibold">{name}</h3>
          <span className="ml-auto flex items-center gap-1.5 text-xs">
            <StatusGlyph state={WORD_GLYPH[word]} />
            {t(`compare.state.${word}`)}
          </span>
        </div>
        <p className="flex flex-wrap items-center text-xs break-all text-muted">
          {facts.map((fact, index) => (
            <Fragment key={index}>
              {index > 0 && <span className="sep">{'·'}</span>}
              <span>{fact}</span>
            </Fragment>
          ))}
        </p>
      </header>
      <ColumnActions
        state={state}
        comparison={comparison}
        member={member}
        word={word}
        busy={busy}
        onUse={onUse}
        onUndo={onUndo}
      />
      <div className="grid flex-1 content-start gap-3 px-3 py-3 text-[13px]">
        {member.notStarted !== undefined && (
          <Part title={t('compare.page.notStarted')}>
            <p className="break-words text-st-error">{member.notStarted}</p>
          </Part>
        )}
        {member.ended?.error && (word === 'failed' || gone) && (
          <Part title={t('compare.page.whyFailed')}>
            <p className="break-words text-st-error">{member.ended.error}</p>
          </Part>
        )}
        {member.ended ? (
          <Part title={t('compare.page.report', { agent: name })}>
            {member.ended.message ? (
              <Markdown text={member.ended.message} />
            ) : (
              <p className="text-muted">{t('compare.page.noReport', { agent: name })}</p>
            )}
          </Part>
        ) : (
          taskId && <p className="text-muted">{t('compare.page.notDone', { agent: name })}</p>
        )}
      </div>
    </article>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="min-w-0">
      <h4 className="mb-1.5 text-[11px] font-semibold text-muted">{title}</h4>
      {children}
    </section>
  )
}

function ColumnActions({
  state,
  comparison,
  member,
  word,
  busy,
  onUse,
  onUndo
}: Parameters<typeof CompareColumn>[0] & { word: MemberWord }): React.JSX.Element | null {
  const { taskId, agent } = member
  const { decision } = comparison
  if (!taskId)
    return member.branch ? (
      <Bar>
        <span className="text-xs text-muted">{t('compare.page.deletedNote')}</span>
      </Bar>
    ) : null
  const openChat = (
    <button type="button" className="btn btn-ghost" onClick={() => selectTask(taskId)}>
      <MessageSquare aria-hidden />
      {t('compare.page.openChat')}
    </button>
  )
  const usable = pickable(state, member)
  if (!decision)
    return (
      <Bar>
        {openChat}
        <button
          type="button"
          className="btn btn-primary ml-auto"
          disabled={busy || !usable}
          title={usable ? undefined : t('compare.page.stillWorking', { agent: agentName(agent) })}
          onClick={onUse}
        >
          {t('compare.page.use')}
        </button>
      </Bar>
    )
  if (word !== 'merged' && word !== 'undone') return null
  return (
    <Bar>
      <span className="text-xs text-muted">
        {t(word === 'merged' ? 'compare.page.kept' : 'compare.page.undoneNote')}
      </span>
      {openChat}
      {word === 'merged' && (
        <button
          type="button"
          className="btn btn-ghost ml-auto"
          disabled={busy}
          onClick={() => onUndo(taskId)}
        >
          <Undo2 aria-hidden />
          {t('compare.page.undo')}
        </button>
      )}
    </Bar>
  )
}

function Bar({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-h-[41px] flex-wrap items-center gap-1.5 border-b border-line bg-bg-well px-3 py-2">
      {children}
    </div>
  )
}
