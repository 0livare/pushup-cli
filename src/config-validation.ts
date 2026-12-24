import {CliError} from './errors'
import type {ConfigFile} from './types'

const stringSettings = new Set([
  'baseBranch',
  'format',
  'gitRemote',
  'initials',
  'ticketPrefix',
  'ticketUrl',
])

export function validateConfig(
  config: unknown,
  source: string,
): asserts config is ConfigFile {
  validateObject(config, source, true)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validateObject(
  value: unknown,
  source: string,
  allowProjects: boolean,
) {
  if (!isObject(value)) {
    throw new CliError(
      `Invalid configuration at ${source}: expected an object.`,
    )
  }
  for (const [key, setting] of Object.entries(value)) {
    const location = `${source}.${key}`
    if (key === 'projects' && allowProjects) {
      if (!isObject(setting)) {
        throw new CliError(
          `Invalid configuration at ${location}: expected an object of project paths.`,
        )
      }
      for (const [project, options] of Object.entries(setting)) {
        validateObject(
          options,
          `${location}[${JSON.stringify(project)}]`,
          false,
        )
      }
    } else if (!stringSettings.has(key)) {
      throw new CliError(`Unknown configuration setting at ${location}.`)
    } else if (typeof setting !== 'string') {
      throw new CliError(
        `Invalid configuration at ${location}: expected a string.`,
      )
    }
  }
}
