import { z } from 'zod'
import { MAX_COMPARED, MIN_COMPARED, OUTCOMES, type Comparison } from '../../shared/comparison'
import { AGENT_KINDS } from '../../shared/types'

const agent = z.enum(AGENT_KINDS)

const member = z.object({
  agent,
  accountId: z.string(),
  taskId: z.string().nullable(),
  sessionId: z.string().nullable(),
  branch: z.string().nullable(),
  sent: z.literal(true).optional(),
  notStarted: z.string().optional(),
  ended: z
    .object({
      outcome: z.enum(OUTCOMES),
      message: z.string(),
      error: z.string().optional(),
      account: z.string(),
      workMs: z.number().nonnegative()
    })
    .optional()
})

const decision = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pick'),
    agent,
    step: z.enum(['merging', 'discarding', 'done']),
    commit: z.string().optional(),
    undone: z.boolean().optional()
  }),
  z.object({ kind: z.literal('reject'), step: z.enum(['discarding', 'done']) })
])

const comparison: z.ZodType<Comparison> = z
  .object({
    id: z.string(),
    projectId: z.string(),
    title: z.string(),
    text: z.string(),
    baseCommit: z.string(),
    createdAt: z.string(),
    skillFlowId: z.string().nullable(),
    members: z.array(member).min(MIN_COMPARED).max(MAX_COMPARED),
    decision: decision.nullable()
  })
  .refine(({ members }) => new Set(members.map(({ agent }) => agent)).size === members.length)
  .refine(
    ({ members, decision }) =>
      decision?.kind !== 'pick' || members.some(({ agent }) => agent === decision.agent)
  )

export function validComparisons(value: unknown): boolean {
  return z.array(comparison).safeParse(value).success
}
