import chalk from 'chalk'
import inquirer from 'inquirer'
import {CliError} from './errors'
import {
  escapeRegExp,
  getBranchCommitSubjects,
  getCurrentRemoteTrackingBranch,
} from './util'
import type {PushupOptions} from './types'

type DetectionConfig = Pick<
  PushupOptions,
  'ticketPrefix' | 'gitRemote' | 'baseBranch'
>

export interface DetectedTickets {
  /** Human readable description of where the tickets were found */
  source: string
  candidates: {ticket: string; commits?: number}[]
}

const notAlphaNumericBefore = '(?<![a-zA-Z0-9])'
const notAlphaNumericAfter = '(?![a-zA-Z0-9])'

/**
 * Find ticket IDs in free text without ever guessing from bare numbers.
 * With a ticket prefix only that prefix is matched (ignoring case, and
 * normalized to the configured casing). Without one, only the standard
 * Jira key shape (e.g. ABC-123) is matched.
 */
export function parseStrictTickets(
  text: string,
  ticketPrefix?: string | null,
): string[] {
  if (ticketPrefix) {
    const pattern = new RegExp(
      `${notAlphaNumericBefore}${escapeRegExp(ticketPrefix)}(\\d+)${notAlphaNumericAfter}`,
      'gi',
    )
    return Array.from(text.matchAll(pattern), match => ticketPrefix + match[1])
  }

  const jiraKey = new RegExp(
    `${notAlphaNumericBefore}[A-Z][A-Z0-9]+-\\d+${notAlphaNumericAfter}`,
    'g',
  )
  return text.match(jiraKey) ?? []
}

/**
 * Count how many commit subjects mention each ticket, ordered by the
 * most mentioned first and then by the most recently mentioned.
 * @param subjects Commit subject lines, newest first
 */
export function rankTicketsInSubjects(
  subjects: string[],
  ticketPrefix?: string | null,
) {
  const counts = new Map<string, number>()
  for (const subject of subjects) {
    for (const ticket of new Set(parseStrictTickets(subject, ticketPrefix))) {
      counts.set(ticket, (counts.get(ticket) ?? 0) + 1)
    }
  }

  // Map preserves insertion order (newest first) and sort is stable,
  // so ties stay ordered by recency.
  return Array.from(counts, ([ticket, commits]) => ({ticket, commits})).sort(
    (first, second) => second.commits - first.commits,
  )
}

export async function detectTicketsFromCommits(
  config: DetectionConfig,
): Promise<DetectedTickets | null> {
  const {ticketPrefix, gitRemote, baseBranch} = config
  const commits = await getBranchCommitSubjects({gitRemote, baseBranch})

  if (!commits) {
    console.log(
      baseBranch
        ? chalk.yellow(
            `warn: Could not find baseBranch "${baseBranch}", so commits were not searched for a ticket`,
          )
        : chalk.gray(
            `Commits were not searched for a ticket because ${
              gitRemote ? `${gitRemote}/HEAD is not set` : 'there is no remote'
            }. Set baseBranch${
              gitRemote
                ? ` or run "git remote set-head ${gitRemote} --auto"`
                : ''
            }.`,
          ),
    )
    return null
  }

  const candidates = rankTicketsInSubjects(commits.subjects, ticketPrefix)
  return candidates.length
    ? {source: `commits since ${commits.base}`, candidates}
    : null
}

/**
 * Infer the ticket for the current branch when none was given. The name
 * of the upstream branch is a decision that was already made, so it wins
 * over tickets mentioned in the branch's commit subjects.
 */
export async function detectTickets(
  config: DetectionConfig,
): Promise<DetectedTickets | null> {
  const upstream = await getCurrentRemoteTrackingBranch(config.gitRemote)
  if (upstream) {
    const tickets = new Set(parseStrictTickets(upstream, config.ticketPrefix))
    if (tickets.size) {
      return {
        source: `upstream branch ${upstream}`,
        candidates: Array.from(tickets, ticket => ({ticket})),
      }
    }
  }

  return detectTicketsFromCommits(config)
}

export function requireInteractiveChoice(tickets: string[], source: string) {
  if (process.stdin.isTTY) return
  throw new CliError(
    `Multiple tickets were found in ${source}: ${tickets.join(', ')}. ` +
      `Specify one (e.g. "pushup ${tickets[0]}") or skip detection with --no-detect.`,
  )
}

export async function chooseDetectedTicket({
  source,
  candidates,
}: DetectedTickets): Promise<string> {
  if (candidates.length === 1) {
    console.log(
      chalk.gray(`Detected ticket ${candidates[0].ticket} from ${source}`),
    )
    return candidates[0].ticket
  }

  requireInteractiveChoice(
    candidates.map(candidate => candidate.ticket),
    source,
  )

  const {ticket} = await inquirer.prompt<{ticket: string}>([
    {
      name: 'ticket',
      type: 'list',
      message: `Multiple tickets were found in ${source}, which one is this branch for?`,
      choices: candidates.map(({ticket, commits}) => ({
        value: ticket,
        name: commits
          ? `${ticket} (${commits} commit${commits === 1 ? '' : 's'})`
          : ticket,
      })),
    },
  ])
  return ticket
}
