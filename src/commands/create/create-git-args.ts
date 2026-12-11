import {getCurrentBranchName} from '../../util'
import {createBranchName} from './create-branch-name'
import type {Config} from '../../types'

export async function createGitArgs(config: Config) {
  const localBranchName = await getCurrentBranchName()
  const remoteBranchName = await createBranchName(config)
  return [
    'push',
    config.gitRemote,
    '-u',
    `${localBranchName}:${remoteBranchName}`,
  ]
}
