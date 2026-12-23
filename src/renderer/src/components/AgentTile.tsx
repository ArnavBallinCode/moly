import { Check } from 'lucide-react'
import type { AgentKind } from '../../../shared/types'
import { agentName } from '../format'
import { VendorPlate } from './VendorPlate'

export function AgentTile({
  agent,
  role,
  checked,
  disabled,
  reason,
  onClick
}: {
  agent: AgentKind
  role: 'radio' | 'checkbox'
  checked: boolean
  disabled: boolean
  // Why the agent cannot be chosen.
  reason: string | null
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      disabled={disabled}
      title={reason ?? undefined}
      onClick={onClick}
      className={`flex flex-1 items-center gap-2 rounded-md border px-2.5 py-2 font-normal disabled:opacity-50 ${checked ? 'border-accent bg-sel' : 'border-line-strong'}`}
    >
      <VendorPlate agent={agent} />
      {agentName(agent)}
      {role === 'checkbox' && (
        <span
          className={`ml-auto grid size-3.5 flex-none place-items-center rounded border ${checked ? 'border-accent bg-accent' : 'border-line-strong'}`}
        >
          {checked && (
            <Check aria-hidden className="size-2.5 text-[var(--on-accent)]" strokeWidth={3} />
          )}
        </span>
      )}
    </button>
  )
}
