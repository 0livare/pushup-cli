import {escapeRegExp} from '../../util'

/**
 * Search through a branch name for possible ticket numbers.
 * If the passed prefix can be found, only ticket numbers including
 * that prefix will be returned.  If no instance of the prefix was found,
 * any number will be considered a possible ticket number and returned.
 * @returns {string[]} An array of strings of the possible ticket
 * matches or null if no possible matches were found
 */
export function parseTicketsFromBranch({
  ticketPrefix,
  branch,
}: {
  ticketPrefix?: string | null
  branch?: string | null
}) {
  if (!branch) return []

  if (ticketPrefix) {
    const ticketsWithPrefixes = branch.match(
      new RegExp(`${escapeRegExp(ticketPrefix)}\\d+`, 'g'),
    )
    if (ticketsWithPrefixes) return ticketsWithPrefixes
  }

  const ticketsWithLoneNumbers = branch.match(/\d+/g)
  return ticketsWithLoneNumbers ? ticketsWithLoneNumbers : []
}
