import chalk from 'chalk'
import inquirer from 'inquirer'
import type {Command} from 'commander'
import {createGitArgs} from './create-git-args'
import {executeGitCommand, ticketArgument} from '../../util'
import {getConfig} from '../../config'
import type {PushupOptions} from '../../types'

export async function deleteBranch(
  ticketIdArg: string | undefined,
  options: PushupOptions,
  commander: Command,
) {
  const config = await getConfig(options, commander)
  const {ticketId: ticketIdOption, unknownOptions} = config

  const gitArgs = await createGitArgs({
    ...config,
    ticketId: ticketIdOption ?? ticketArgument(ticketIdArg),
  })

  const {confirmation} = await inquirer.prompt([
    {
      name: 'confirmation',
      type: 'confirm',
      message: `Delete remote branch ${chalk.yellow(gitArgs[2].slice(1))}?\n`,
    },
  ])

  if (!confirmation) process.exit(0)

  await executeGitCommand([...gitArgs, ...unknownOptions])
}
