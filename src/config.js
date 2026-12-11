const path = require('path')
const chalk = require('chalk')
const findConfigs = require('./config-files')
const {getGitRemotes, resolveHomePath} = require('./util')

const defaultOptions = {
  ticketPrefix: '',
  gitRemote: 'origin',
  format: 'TICKET-BRANCH',
  ticketUrl: '',
  initials: '',
}

/**
 * Determine the correct config by combining commander options,
 * the applicable config file, and the defaults.
 */
async function getConfig(cliOptions, commander) {
  // Commander.args contains positional arguments and
  // any unknown options because they're not interpreted
  // as options
  const unknownOptions = commander?.args.filter(arg => arg.startsWith('-'))

  const {local, home} = await findConfigs()
  const configSearchResult = local || home

  if (!configSearchResult?.config) {
    console.log(chalk.gray(`No config found`))
  } else {
    console.log(
      chalk.gray(`Using config from ${configSearchResult.filepath}`),
    )
  }

  if (local?.config && home?.config) {
    console.log(chalk.gray(`Also using config from home directory as backup`))
  }

  const config = {
    ...configForProject(home?.config),
    ...configForProject(local?.config),
    ...cliOptions,
    ticketId: cliOptions.ticket,
    unknownOptions,
  }

  if (!config.gitRemote) {
    const gitRemotes = await getGitRemotes(process.cwd())
    config.gitRemote = gitRemotes[0] || defaultOptions.gitRemote
  }

  return {...defaultOptions, ...config}
}

function configForProject(config = {}) {
  const {projects, ...options} = config ?? {}
  const cwd = path.resolve(process.cwd())
  const project = Object.entries(projects ?? {})
    .map(([projectPath, projectConfig]) => [
      path.resolve(resolveHomePath(projectPath)),
      projectConfig,
    ])
    .sort(([first], [second]) => second.length - first.length)
    .find(([projectPath]) => {
      const relative = path.relative(projectPath, cwd)
      return (
        relative !== '..' &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      )
    })

  return {...options, ...project?.[1]}
}

module.exports = {getConfig, defaultOptions}
