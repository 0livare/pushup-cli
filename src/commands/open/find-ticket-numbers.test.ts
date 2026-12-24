import {afterEach, beforeEach, expect, it, mock, spyOn} from 'bun:test'
import {findTicketNumbers} from './find-ticket-numbers'
import * as util from '../../util'

beforeEach(() => {
  // This is the default branch name if mockResolvedValueOnce()
  // is not called in a particular test
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue('myBranch')
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue({
    base: 'up/main',
    subjects: [],
  })
})

afterEach(() => mock.restore())

it('finds prefixed ticket number in remote branch name', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'zp-ZACH-123__foo',
  )

  const result = await findTicketNumbers({ticketPrefix: 'ZACH-'})
  expect(result).toHaveLength(1)
  expect(result).toContain('ZACH-123')
})

it('finds multiple prefixed ticket numbers in remote branch name', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'zp-ZACH-123__fooZACH-999',
  )

  const result = await findTicketNumbers({ticketPrefix: 'ZACH-'})
  expect(result).toHaveLength(2)
  expect(result).toContain('ZACH-123')
  expect(result).toContain('ZACH-999')
})

it('finds prefixed ticket number for numeric input', async () => {
  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
    ticketId: '444',
  })

  expect(result).toHaveLength(1)
  expect(result).toContain('ZACH-444')
})

it('finds prefixed ticket number for prefixed input', async () => {
  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
    ticketId: 'ZACH-666',
  })

  expect(result).toHaveLength(1)
  expect(result).toContain('ZACH-666')
})

it('ignores remote branch when prefix is found in numeric input', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'ZACH-123',
  )

  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
    ticketId: '444',
  })

  expect(result).toHaveLength(1)
  expect(result).toContain('ZACH-444')
})

it('ignores remote branch when prefix is found in prefixed input', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'ZACH-123',
  )

  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
    ticketId: 'ZACH-999',
  })

  expect(result).toHaveLength(1)
  expect(result).toContain('ZACH-999')
})

it('returns an array when no prefixed ticket is found in inputs or branch', async () => {
  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
  })

  expect(Array.isArray(result)).toBe(true)
  expect(result).toHaveLength(0)
})

it('ignores lone numbers in the branch name when a prefix is present', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'zp-123__456',
  )

  const result = await findTicketNumbers({
    ticketPrefix: 'ZACH-',
  })

  expect(Array.isArray(result)).toBe(true)
  expect(result).toHaveLength(0)
})

it('finds lone numbers in the branch name when no prefix is present', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'zp-123__456',
  )

  const result = await findTicketNumbers({})

  expect(result).toHaveLength(2)
  expect(result).toContain('123')
  expect(result).toContain('456')
})

it('finds lone numbers in the input name when no prefix is present', async () => {
  const result = await findTicketNumbers({ticketId: '123'})
  expect(result).toHaveLength(1)
  expect(result).toContain('123')
})

it('falls back to tickets in commit subjects when the branch has none', async () => {
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue({
    base: 'up/main',
    subjects: ['ZACH-7: newest', 'ZACH-8: older', 'ZACH-8: oldest'],
  })

  expect(await findTicketNumbers({ticketPrefix: 'ZACH-'})).toEqual([
    'ZACH-8',
    'ZACH-7',
  ])
})

it('prefers the remote branch name over commit subjects', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValueOnce(
    'zp-ZACH-123__foo',
  )
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue({
    base: 'up/main',
    subjects: ['ZACH-7: thing'],
  })

  expect(await findTicketNumbers({ticketPrefix: 'ZACH-'})).toEqual(['ZACH-123'])
})

it('does not search commits when detection is disabled', async () => {
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue({
    base: 'up/main',
    subjects: ['ZACH-7: thing'],
  })

  expect(
    await findTicketNumbers({ticketPrefix: 'ZACH-', detect: false}),
  ).toEqual([])
})
