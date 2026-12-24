import chalk from 'chalk'
import inquirer from 'inquirer'
import {CliError} from '../../errors'
import {findBranchNames} from './find-branch-names'
import type {Config} from '../../types'
import {requireGitRemote} from '../../config'

export async function createGitArgs(config: Config) {
  const remote = requireGitRemote(config)
  const remoteBranchNames = await findBranchNames(config)

  if (!remoteBranchNames.length) {
    const errorMsg = config.ticketId
      ? `No branch matching ticket ${chalk.yellow(
          config.ticketId,
        )} could be found`
      : 'No matching remote branch could be found, did you forget to supply a ticket?'

    throw new CliError(errorMsg)
  }

  if (remoteBranchNames.length > 1) {
    // We found multiple possible matches
    if (!process.stdin.isTTY) {
      throw new CliError(
        `Multiple remote branches could be deleted: ${remoteBranchNames.join(', ')}. Choose one in an interactive terminal.`,
      )
    }
    const quitOption = 'Actually, nevermind'
    const {chosenBranch} = await inquirer.prompt([
      {
        name: 'chosenBranch',
        type: 'list',
        message: `Which branch would you like to delete?\n`,
        choices: [...remoteBranchNames, quitOption],
      },
    ])

    if (chosenBranch === quitOption) {
      process.exit(0)
    }

    remoteBranchNames[0] = chosenBranch
  }

  return ['push', remote, `:${remoteBranchNames[0]}`]
}
