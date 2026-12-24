import { Check } from 'lucide-react'
import type { AgentKind } from '../../../shared/types'
import { agentName } from '../format'
import { AgentLogo } from './AgentLogo'

export function AgentTile({
  agent,
  checked,
  disabled,
  reason,
  onClick
}: {
  agent: AgentKind
  checked: boolean
  disabled: boolean
  // Why the agent cannot be chosen.
  reason: string | null
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      title={reason ?? undefined}
      onClick={onClick}
      className="option-card flex-1"
    >
      <span className="choice-mark small">
        <AgentLogo agent={agent} title={null} decorative />
      </span>
      {agentName(agent)}
      <span
        className={`ml-auto grid size-3.5 flex-none place-items-center rounded border ${checked ? 'border-accent bg-accent' : 'border-line-strong'}`}
      >
        {checked && (
          <Check aria-hidden className="size-2.5 text-[var(--on-accent)]" strokeWidth={3} />
        )}
      </span>
    </button>
  )
}
