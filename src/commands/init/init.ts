import path from 'node:path'
import fs from 'node:fs'
import chalk from 'chalk'
import emoji from 'node-emoji'
import {CliError} from '../../errors'
import type {PushupOptions} from '../../types'

import {checkForExistingConfig} from './check-for-existing-config'
import {removeEmptyConfigValues} from './remove-empty-config-values'
import {promptUser} from './prompt-user'
import {getGitRoot} from '../../util'

export async function init(options: PushupOptions) {
  await checkForExistingConfig()

  const cwd = process.cwd()
  const root = (await getGitRoot(cwd)) || cwd
  const userAnswers = await promptUser({cwd: root, options})
  const {fileLocation, projects, ...otherUserAnswers} = userAnswers

  const finalConfigValues = {
    ...otherUserAnswers,
    ...options,
    projects,
  }

  removeEmptyConfigValues(finalConfigValues)

  if (!Object.keys(finalConfigValues).length) {
    throw new CliError(
      'No valid config values were supplied, not creating a config',
    )
  }

  const configFilePath = path.resolve(fileLocation, '.pushuprc.json')
  fs.writeFileSync(configFilePath, JSON.stringify(finalConfigValues, null, 2))

  console.log(
    emoji.get('white_check_mark') +
      ' ' +
      chalk.green(`Successfully wrote ${configFilePath}`),
  )
}
