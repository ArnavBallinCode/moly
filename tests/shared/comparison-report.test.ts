import { expect, it } from 'vitest'
import { openCount, reportOf } from '../../src/shared/comparison-report'

it.each([
  ['## What changed\n- Tags\n\n## Left open\n- No filter', '- Tags', '- No filter'],
  ['Done.\n\n**What changed**\n\nTags\n\n**Left open:**\nNothing', 'Tags', 'Nothing'],
  ['What changed:\r\n- Tags\r\nLeft open:\r\n- Tests', '- Tags', '- Tests'],
  ['## what changed\nTags\n## Notes\nMore', 'Tags', null],
  ['## What changed\nOld\n## What changed\nNew', 'New', null]
])('reads the two sections of %j', (message, changed, open) => {
  expect(reportOf(message)).toEqual({ changed, open })
})

it.each([
  'All done.',
  '',
  '## Left open\n- Tests',
  '## What changed\n\n## Left open\n- Tests',
  'I say what changed: tags.'
])('leaves %j to be shown as it is', (message) => {
  expect(reportOf(message)).toBeNull()
})

it('counts what is left open', () => {
  expect(openCount('Nothing.')).toBe(0)
  expect(openCount('- None')).toBe(0)
  expect(openCount('- One\n  more on it\n- Two\n3. Three')).toBe(3)
  expect(openCount('The filter is missing.')).toBe(1)
})
