import os from 'node:os'
import path from 'node:path'
import {ConfigError, loadConfigSync} from 'lunarconfig'
import {getGitRoot} from './util'
import {validateConfig} from './config-validation'
import {CliError} from './errors'
import type {ConfigFile} from './types'

function searchConfig(directory: string) {
  let result
  try {
    result = loadConfigSync('pushup', {
      cwd: directory,
      walkUp: false,
      home: false,
      cache: false,
    })
  } catch (cause) {
    if (cause instanceof ConfigError) throw new CliError(cause.message)
    throw cause
  }

  const filepath = result.filepaths.at(-1)
  if (!filepath) return null
  validateConfig(result.config, filepath)
  return {config: result.config as ConfigFile, filepath}
}

export async function findConfigs() {
  const cwd = process.cwd()
  const root = path.resolve((await getGitRoot(cwd)) || cwd)
  const home = path.resolve(os.homedir())

  return {
    local: root === home ? null : searchConfig(root),
    home: searchConfig(home),
  }
}
