import path from 'node:path'
import chalk from 'chalk'
import type {Command} from 'commander'
import {findConfigs} from './config-files'
import {CliError} from './errors'
import {getGitRemotes, resolveHomePath} from './util'
import type {Config, ConfigFile, PushupOptions} from './types'

export const defaultOptions = {
  ticketPrefix: '',
  gitRemote: undefined as string | undefined,
  format: 'TICKET-BRANCH',
  ticketUrl: '',
  initials: '',
  baseBranch: '',
}

export async function getConfigDetails(
  cliOptions: PushupOptions,
  commander?: Pick<Command, 'args'>,
) {
  const {local, home} = await findConfigs()
  let values: PushupOptions = {...defaultOptions}
  const sources: Partial<Record<keyof PushupOptions, string>> =
    Object.fromEntries(Object.keys(defaultOptions).map(key => [key, 'default']))

  function apply(options: PushupOptions, source: string) {
    const defined = Object.fromEntries(
      Object.entries(options).filter(([, value]) => value !== undefined),
    )
    values = {...values, ...defined}
    for (const key of Object.keys(defined) as (keyof PushupOptions)[]) {
      sources[key] = source
    }
  }

  for (const result of [home, local]) {
    if (!result?.config) continue
    const {projects, ...options}: ConfigFile = result.config
    apply(options, result.filepath)
    const project = matchingProject(projects)
    if (project) {
      apply(
        project.options,
        `${result.filepath}#projects[${JSON.stringify(project.key)}]`,
      )
    }
  }
  apply(cliOptions, 'CLI')

  if (!values.gitRemote) {
    const remotes = await getGitRemotes(process.cwd())
    values.gitRemote = remotes[0]
    sources.gitRemote = remotes.length
      ? 'git remote (first entry)'
      : 'none (no Git remotes found)'
  }

  const config: Config = {
    ...defaultOptions,
    ...values,
    ticketId: cliOptions.ticket,
    unknownOptions: commander?.args.filter(arg => arg.startsWith('-')) ?? [],
  }
  return {
    config,
    sources,
    files: {
      repository: local?.filepath ?? null,
      home: home?.filepath ?? null,
    },
  }
}

export async function getConfig(
  cliOptions: PushupOptions,
  commander?: Pick<Command, 'args'>,
): Promise<Config> {
  const details = await getConfigDetails(cliOptions, commander)
  const {repository, home} = details.files
  if (repository || home) {
    console.log(chalk.gray(`Using config from ${repository || home}`))
  } else {
    console.log(chalk.gray('No config found'))
  }
  if (repository && home) {
    console.log(chalk.gray('Also using config from home directory as backup'))
  }
  return details.config
}

export function requireGitRemote(config: PushupOptions): string {
  if (!config.gitRemote) {
    throw new CliError(
      'No Git remotes found. Add one with "git remote add" or specify --remote.',
    )
  }
  return config.gitRemote
}

function matchingProject(projects: ConfigFile['projects']) {
  const cwd = path.resolve(process.cwd())
  return Object.entries(projects ?? {})
    .map(([key, options]) => ({
      key,
      options,
      path: path.resolve(resolveHomePath(key)),
    }))
    .sort((first, second) => second.path.length - first.path.length)
    .find(project => {
      const relative = path.relative(project.path, cwd)
      return (
        relative !== '..' &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      )
    })
}
