import os from 'node:os'
import path from 'node:path'
import {cosmiconfigSync} from 'cosmiconfig'
import JSON5 from 'json5'
import {getGitRoot} from './util'

const extensions = ['json', 'json5', 'jsonc', 'yaml', 'yml', 'js', 'cjs']
const configNames = [
  '.pushuprc',
  ...extensions.map(extension => `.pushuprc.${extension}`),
  ...extensions.map(extension => `pushup.config.${extension}`),
]

function searchConfig(directory: string, includeConfigDirectory: boolean) {
  const searchPlaces = ['package.json', ...configNames]
  if (includeConfigDirectory) {
    searchPlaces.push(
      ...configNames.map(name => path.join('config', name)),
      ...extensions.map(extension => `config/pushup.${extension}`),
    )
  }

  return cosmiconfigSync('pushup', {
    searchPlaces,
    stopDir: directory,
    loaders: {
      '.json5': (filepath, content) => JSON5.parse(content),
      '.jsonc': (filepath, content) => JSON5.parse(content),
    },
  }).search(directory)
}

export async function findConfigs() {
  const cwd = process.cwd()
  const root = path.resolve((await getGitRoot(cwd)) || cwd)
  const home = path.resolve(os.homedir())

  return {
    local: root === home ? null : searchConfig(root, true),
    home: searchConfig(home, false),
  }
}
