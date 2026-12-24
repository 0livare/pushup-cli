import type {Command} from 'commander'
import {createGitArgs} from './create-git-args'
import {executeGitCommand, ticketArgument} from '../../util'
import {getConfig} from '../../config'
import {deleteBranch} from '../delete/delete'
import {chooseDetectedTicket, detectTickets} from '../../detect-tickets'
import type {PushupOptions} from '../../types'

export async function create(
  ticketIdArg: string | undefined,
  options: PushupOptions,
  commander: Command,
) {
  // Oop - we're not actually creating a branch here, we're deleting one.
  // This is useful when the user runs `pushup` without a command, which
  // receives `create` as the default command.
  if (options.delete) {
    await deleteBranch(ticketIdArg, options, commander)
    return
  }

  const config = await getConfig(options, commander)
  const {ticketId: ticketIdOption, unknownOptions} = config

  let ticketId = ticketIdOption ?? ticketArgument(ticketIdArg)
  if (
    !ticketId &&
    config.detect !== false &&
    config.format.includes('TICKET')
  ) {
    const detected = await detectTickets(config)
    if (detected) ticketId = await chooseDetectedTicket(detected)
  }

  const gitArgs = await createGitArgs({...config, ticketId})
  await executeGitCommand([...gitArgs, ...unknownOptions])
}
