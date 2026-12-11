import {getCurrentBranchName, validateBranchName} from '../../util'
import {createBranchName} from './create-branch-name'
import type {Config} from '../../types'
import {requireGitRemote} from '../../config'

export async function createGitArgs(config: Config) {
  const remote = requireGitRemote(config)
  const localBranchName = await getCurrentBranchName()
  const remoteBranchName = await createBranchName(config)
  await validateBranchName(remoteBranchName)
  return ['push', remote, '-u', `${localBranchName}:${remoteBranchName}`]
}
