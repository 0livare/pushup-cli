import emoji from 'node-emoji'
import execa from 'execa'
import chalk from 'chalk'
import os from 'node:os'
import type {PushupOptions} from './types'
import {CliError} from './errors'

export function error(string: unknown) {
  const x = emoji.get('x')
  console.error(x + ' ' + string)
}

export function warn(string: string) {
  console.log(`${emoji.get('warning')} ${string}`)
}

export async function executeGitCommand(gitArgs: string[]) {
  try {
    console.log(chalk.gray(`$ git ${gitArgs.join(' ')}`))
    await execa('git', gitArgs, {stdio: 'inherit'})
  } catch (cause) {
    const exitCode =
      cause instanceof Error &&
      'exitCode' in cause &&
      typeof cause.exitCode === 'number'
        ? cause.exitCode
        : 1
    throw new CliError('Git command failed.', exitCode || 1)
  }
}

export async function getGitRemotes(cwd: string) {
  try {
    const {stdout: gitRemotesRaw} = await execa('git', ['remote'], {
      cwd: resolveHomePath(cwd),
    })
    return gitRemotesRaw.split('\n').filter(Boolean)
  } catch (e) {
    return []
  }
}

export async function getGitRoot(cwd: string) {
  try {
    const {stdout} = await execa('git', ['rev-parse', '--show-toplevel'], {cwd})
    return stdout
  } catch (e) {
    return null
  }
}

export async function getRemoteGitBranches(remote: string) {
  const prefix = `refs/remotes/${remote}/`
  try {
    const {stdout} = await execa('git', [
      'for-each-ref',
      '--format=%(refname)%00%(symref)',
      '--',
      prefix,
    ])

    return stdout
      .split('\n')
      .map(line => line.split('\0'))
      .filter(([ref, symref]) => ref.startsWith(prefix) && !symref)
      .map(([ref]) => ref.slice(prefix.length))
  } catch (e) {
    throw new CliError(`Could not list branches for remote "${remote}".`)
  }
}

export async function getCurrentBranchName() {
  try {
    const {stdout: localBranchName} = await execa('git', [
      'branch',
      '--show-current',
    ])
    if (!localBranchName) {
      throw new CliError(
        'Cannot push from detached HEAD. Switch to a local branch first.',
      )
    }
    return localBranchName
  } catch (cause) {
    if (cause instanceof CliError) throw cause
    throw new CliError(
      'Could not read the current branch. Run pushup inside a Git repository.',
    )
  }
}

export async function validateBranchName(branch: string) {
  try {
    const {stdout} = await execa('git', [
      'check-ref-format',
      '--branch',
      branch,
    ])
    if (stdout !== branch)
      throw new Error('Branch shorthand is not a literal name')
  } catch {
    throw new CliError(
      `Invalid generated branch name ${JSON.stringify(branch)}. Check format, ticket, and initials.`,
    )
  }
}

export async function getCurrentRemoteTrackingBranch(remote?: string) {
  try {
    // e.g. origin/foo
    const {stdout: remoteTrackingBranch} = await execa('git', [
      'rev-parse',
      '--abbrev-ref',
      '--symbolic-full-name',
      '@{u}',
    ])

    if (remote) {
      return remoteTrackingBranch.startsWith(`${remote}/`)
        ? remoteTrackingBranch.slice(remote.length + 1)
        : null
    }

    return removeRemoteFromBranchName(remoteTrackingBranch)
  } catch (e) {
    return null
  }
}

/**
 * List the subject lines (newest first) of the non-merge commits on the
 * current branch that are not on its base. The base is `baseBranch` when
 * provided, otherwise the default branch of the remote.
 * @returns null when no base could be resolved
 */
export async function getBranchCommitSubjects({
  gitRemote,
  baseBranch,
}: Pick<PushupOptions, 'gitRemote' | 'baseBranch'>) {
  const remoteRef = (name: string) =>
    gitRemote ? [`refs/remotes/${gitRemote}/${name}`] : []
  const bases = baseBranch
    ? [...remoteRef(baseBranch), baseBranch]
    : remoteRef('HEAD')

  for (const base of bases) {
    try {
      await execa('git', [
        'rev-parse',
        '--verify',
        '--quiet',
        `${base}^{commit}`,
      ])
      const {stdout: baseName} = await execa('git', [
        'rev-parse',
        '--abbrev-ref',
        base,
      ])
      const {stdout} = await execa('git', [
        'log',
        '--no-merges',
        '--max-count=1000',
        '--format=%s',
        `${base}..HEAD`,
      ])
      return {
        base: baseName || base,
        subjects: stdout.split('\n').filter(Boolean),
      }
    } catch (e) {
      // Try the next candidate
    }
  }

  return null
}

function removeRemoteFromBranchName(branchName: string) {
  return branchName.substring(branchName.indexOf('/') + 1)
}

export function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Unknown options are passed along to git, but when no ticket is given
 * commander hands the first of them to us as the ticket argument.
 */
export function ticketArgument(argument: string | undefined) {
  return argument?.startsWith('-') ? undefined : argument
}

export function ticketIdPrefixToNumber({
  ticketId,
  ticketPrefix,
}: Pick<PushupOptions, 'ticketId' | 'ticketPrefix'>) {
  const ticketIdContainsPrefix =
    ticketId &&
    (ticketId.match(/^[a-zA-Z]/) ||
      (ticketPrefix && ticketId.startsWith(ticketPrefix)))

  return ticketIdContainsPrefix
    ? ticketId
    : ticketPrefix && ticketId
      ? `${ticketPrefix}${ticketId}`
      : ticketId
        ? ticketId
        : ''
}

/**
 * Remove "~" from path strings by replacing it with the
 * path to the user's home directory
 */
export function resolveHomePath(pathWithTilde: string) {
  return pathWithTilde.replace('~', os.homedir())
}
