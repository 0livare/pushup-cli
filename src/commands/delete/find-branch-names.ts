import {
  ticketIdPrefixToNumber,
  getCurrentRemoteTrackingBranch,
  getRemoteGitBranches,
  escapeRegExp,
} from '../../util'
import {createBranchName} from '../create/create-branch-name'
import {detectTickets} from '../../detect-tickets'
import {CliError} from '../../errors'
import type {PushupOptions} from '../../types'

export async function findBranchNames(config: PushupOptions) {
  const {ticketId, ticketPrefix, gitRemote} = config
  if (!gitRemote) throw new CliError('No Git remote was selected.')

  const ticketNumber = ticketIdPrefixToNumber({ticketId, ticketPrefix})
  const remoteBranches = await getRemoteGitBranches(gitRemote)

  if (ticketId) {
    const matches = remoteBranches.filter(branch =>
      matchesTicket(branch, ticketNumber),
    )
    return matches.length
      ? matches
      : remoteBranches.filter(branch => matchesTicket(branch, ticketId))
  }

  const possibleRemoteBranchMatches = new Set<string>()

  const remoteTrackingBranch = await getCurrentRemoteTrackingBranch(gitRemote)
  if (remoteTrackingBranch && remoteBranches.includes(remoteTrackingBranch)) {
    possibleRemoteBranchMatches.add(remoteTrackingBranch)
  }

  // If no ticket ID has been provided, then we should
  // delete the same branch that would have been
  // created via the create command for the format
  // they have specified and the local branch they
  // have checked out.
  //
  // That branch may have been named with a ticket that was detected
  // rather than typed, so the same detection is repeated here. Every
  // detected ticket is tried, because only names that exist on the
  // remote are kept and the user confirms the branch before deletion.
  const possibleTickets: (string | undefined)[] = [undefined]
  if (
    config.detect !== false &&
    (config.format ?? 'TICKET').includes('TICKET')
  ) {
    const detected = await detectTickets(config)
    for (const {ticket} of detected?.candidates ?? []) {
      possibleTickets.push(ticket)
    }
  }

  for (const possibleTicket of possibleTickets) {
    const possibleRemoteBranchName = await createBranchName(
      {...config, ticketId: possibleTicket},
      {printWarnings: false},
    )

    if (remoteBranches.includes(possibleRemoteBranchName)) {
      possibleRemoteBranchMatches.add(possibleRemoteBranchName)
    }
  }

  return Array.from(possibleRemoteBranchMatches)
}

function matchesTicket(branch: string, ticket: string) {
  return new RegExp(
    `(^|[^a-zA-Z0-9])${escapeRegExp(ticket)}(?=$|[^a-zA-Z0-9])`,
  ).test(branch)
}
