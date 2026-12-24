import {afterEach, beforeEach, expect, it, mock, spyOn} from 'bun:test'
import {
  chooseDetectedTicket,
  detectTickets,
  parseStrictTickets,
  rankTicketsInSubjects,
} from './detect-tickets'
import * as util from './util'

function mockCommits(subjects: string[] | null) {
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue(
    subjects ? {base: 'up/main', subjects} : null,
  )
}

beforeEach(() => {
  spyOn(console, 'log').mockImplementation(() => {})
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue(null)
  mockCommits([])
})

afterEach(() => mock.restore())

it('only matches the configured prefix and never bare numbers', () => {
  expect(
    parseStrictTickets('TEST-12: bump v2 to 3.4 for OTHER-9 (#88)', 'TEST-'),
  ).toEqual(['TEST-12'])
})

it('normalizes the casing of a configured prefix', () => {
  expect(parseStrictTickets('fix(test-12): thing', 'TEST-')).toEqual([
    'TEST-12',
  ])
})

it('respects ticket boundaries', () => {
  expect(parseStrictTickets('MYTEST-12 TEST-12abc TEST-123', 'TEST-')).toEqual([
    'TEST-123',
  ])
})

it('treats the ticket prefix as literal text', () => {
  expect(parseStrictTickets('AAAB-12 A+B-12', 'A+B-')).toEqual(['A+B-12'])
})

it('matches Jira keys but not bare numbers or lowercase words without a prefix', () => {
  expect(
    parseStrictTickets('zo-NVM-8907 fixes 42 and utf-8, see AB2-7', ''),
  ).toEqual(['NVM-8907', 'AB2-7'])
})

it('ranks tickets by commit count and then by recency', () => {
  expect(
    rankTicketsInSubjects(
      [
        'TEST-3: newest',
        'TEST-1: mentioned twice TEST-1',
        'TEST-2: older',
        'TEST-1: oldest',
        'no ticket here',
      ],
      'TEST-',
    ),
  ).toEqual([
    {ticket: 'TEST-1', commits: 2},
    {ticket: 'TEST-3', commits: 1},
    {ticket: 'TEST-2', commits: 1},
  ])
})

it('detects tickets from commits when there is no upstream', async () => {
  mockCommits(['TEST-5: thing'])

  expect(await detectTickets({ticketPrefix: 'TEST-', gitRemote: 'up'})).toEqual(
    {
      source: 'commits since up/main',
      candidates: [{ticket: 'TEST-5', commits: 1}],
    },
  )
  expect(util.getBranchCommitSubjects).toHaveBeenCalledWith({
    gitRemote: 'up',
    baseBranch: undefined,
  })
})

it('prefers the upstream branch name over commits', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue(
    'zo/TEST-1-foo',
  )
  mockCommits(['TEST-5: thing'])

  expect(await detectTickets({ticketPrefix: 'TEST-', gitRemote: 'up'})).toEqual(
    {
      source: 'upstream branch zo/TEST-1-foo',
      candidates: [{ticket: 'TEST-1'}],
    },
  )
  expect(util.getCurrentRemoteTrackingBranch).toHaveBeenCalledWith('up')
})

it('does not guess a ticket from numbers in the upstream branch name', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue(
    'zo/fix-oauth2-login',
  )
  mockCommits(['TEST-5: thing'])

  const detected = await detectTickets({ticketPrefix: '', gitRemote: 'up'})
  expect(detected?.candidates).toEqual([{ticket: 'TEST-5', commits: 1}])
})

it('detects nothing when no base can be resolved or no commit has a ticket', async () => {
  mockCommits(null)
  expect(await detectTickets({ticketPrefix: 'TEST-'})).toBeNull()

  mockCommits(['no ticket'])
  expect(await detectTickets({ticketPrefix: 'TEST-'})).toBeNull()
})

it('uses a single detected ticket without prompting', async () => {
  expect(
    await chooseDetectedTicket({
      source: 'commits since up/main',
      candidates: [{ticket: 'TEST-5', commits: 2}],
    }),
  ).toBe('TEST-5')
})

it('refuses to pick between multiple tickets without a terminal', async () => {
  const isTTY = process.stdin.isTTY
  process.stdin.isTTY = false
  try {
    await expect(
      chooseDetectedTicket({
        source: 'commits since up/main',
        candidates: [
          {ticket: 'TEST-5', commits: 2},
          {ticket: 'TEST-6', commits: 1},
        ],
      }),
    ).rejects.toThrow(
      'Multiple tickets were found in commits since up/main: TEST-5, TEST-6.',
    )
  } finally {
    process.stdin.isTTY = isTTY
  }
})
