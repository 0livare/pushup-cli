import {afterEach, beforeEach, expect, it, mock, spyOn} from 'bun:test'
import {findBranchNames} from './find-branch-names'
import * as create from '../create/create-branch-name'
import * as util from '../../util'

beforeEach(() => {
  spyOn(create, 'createBranchName').mockResolvedValue('zo-myBranch')
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([])
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue(null)
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue(null)
  spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => mock.restore())

it('only queries branches from the selected remote', async () => {
  await findBranchNames({gitRemote: 'up', ticketId: '123'})

  expect(util.getRemoteGitBranches).toHaveBeenCalledWith('up')
})

it('finds every full ticket match without matching longer ticket IDs', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([
    'zo/TEST-123-first',
    'TEST-123-second',
    'TEST-1234',
    'TEST-123abc',
    'MYTEST-123',
    'OTHER-123',
  ])
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue('unrelated')

  expect(
    await findBranchNames({
      gitRemote: 'up',
      ticketPrefix: 'TEST-',
      ticketId: '123',
    }),
  ).toEqual(['zo/TEST-123-first', 'TEST-123-second'])
})

it('falls back to complete numeric matches when the configured prefix is absent', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([
    'FOO-123',
    'BAR-123',
    'FOO-1234',
    '123abc',
  ])

  expect(
    await findBranchNames({
      gitRemote: 'up',
      ticketPrefix: 'TEST-',
      ticketId: '123',
    }),
  ).toEqual(['FOO-123', 'BAR-123'])
})

it('treats ticket prefixes as literal text', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue(['A+B-12', 'AAAB-12'])

  expect(
    await findBranchNames({
      gitRemote: 'up',
      ticketPrefix: 'A+B-',
      ticketId: '12',
    }),
  ).toEqual(['A+B-12'])
})

it('does not offer an unrelated upstream when a ticket was specified', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([
    'unrelated',
    'TEST-999',
  ])
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue('unrelated')

  expect(await findBranchNames({gitRemote: 'up', ticketId: '123'})).toEqual([])
})

it('suggests the selected remote upstream and generated branch without a ticket', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([
    'tracked',
    'zo-myBranch',
  ])
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue('tracked')

  expect(await findBranchNames({gitRemote: 'up'})).toEqual([
    'tracked',
    'zo-myBranch',
  ])
  expect(util.getCurrentRemoteTrackingBranch).toHaveBeenCalledWith('up')
})

it('does not suggest upstreams absent from the selected remote', async () => {
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue(
    'other-remote-branch',
  )

  expect(await findBranchNames({gitRemote: 'up'})).toEqual([])
})

it('deduplicates upstream and generated branch matches', async () => {
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue(['zo-myBranch'])
  spyOn(util, 'getCurrentRemoteTrackingBranch').mockResolvedValue('zo-myBranch')

  expect(await findBranchNames({gitRemote: 'up'})).toEqual(['zo-myBranch'])
})

it('suggests the branch generated from a ticket detected in commits', async () => {
  spyOn(create, 'createBranchName').mockImplementation(async config =>
    config.ticketId ? `zo/${config.ticketId}-myBranch` : 'zo/myBranch',
  )
  spyOn(util, 'getRemoteGitBranches').mockResolvedValue([
    'zo/TEST-5-myBranch',
    'zo/TEST-6-other',
  ])
  spyOn(util, 'getBranchCommitSubjects').mockResolvedValue({
    base: 'up/main',
    subjects: ['TEST-5: thing', 'TEST-9: other thing'],
  })

  expect(
    await findBranchNames({
      gitRemote: 'up',
      format: 'INITIALS/TICKET-BRANCH',
      ticketPrefix: 'TEST-',
    }),
  ).toEqual(['zo/TEST-5-myBranch'])
  expect(
    await findBranchNames({
      gitRemote: 'up',
      format: 'INITIALS/TICKET-BRANCH',
      ticketPrefix: 'TEST-',
      detect: false,
    }),
  ).toEqual([])
})
