import {
  getCurrentRemoteTrackingBranch,
  ticketIdPrefixToNumber,
} from '../../util'
import {parseTicketsFromBranch} from './parse-tickets-from-branch'
import {detectTicketsFromCommits} from '../../detect-tickets'
import type {PushupOptions} from '../../types'

/**
 * Search through the CLI options, the name of the remote tracking
 * branch of the currently checked out git branch, and finally the
 * subjects of the commits on that branch to try and find a ticket
 * number with the given prefix.
 * @returns {string[]} Any ticket numbers that could be located
 * from a given source.  Only ticket numbers from a single source
 * (the CLI inputs, the branch name, or the commits) will be returned,
 * and preference is given to ticket numbers from any source that
 * include the passed ticket prefix.
 */
export async function findTicketNumbers(
  config: Pick<
    PushupOptions,
    'ticketId' | 'ticketPrefix' | 'gitRemote' | 'baseBranch' | 'detect'
  >,
) {
  const tickets = await findTicketNumbersFromInputsOrBranch(config)
  if (tickets.length || config.ticketId || config.detect === false) {
    return tickets
  }

  const detected = await detectTicketsFromCommits(config)
  return detected?.candidates.map(candidate => candidate.ticket) ?? []
}

async function findTicketNumbersFromInputsOrBranch({
  ticketId,
  ticketPrefix,
}: Pick<PushupOptions, 'ticketId' | 'ticketPrefix'>) {
  const ticketNumberFromInputs = ticketIdPrefixToNumber({
    ticketId,
    ticketPrefix,
  })
  const ticketNumbersFromBranch = parseTicketsFromBranch({
    ticketPrefix,
    branch: await getCurrentRemoteTrackingBranch(),
  })

  if (ticketPrefix) {
    // The presence of a ticket prefix option indicates that the
    // URL must have a ticket prefix
    return ticketNumberFromInputs.includes(ticketPrefix)
      ? [ticketNumberFromInputs]
      : ticketNumbersFromBranch.some(ticket => ticket.includes(ticketPrefix))
        ? ticketNumbersFromBranch
        : []
  }

  return ticketNumberFromInputs
    ? [ticketNumberFromInputs]
    : ticketNumbersFromBranch
}
