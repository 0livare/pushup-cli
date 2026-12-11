import path from 'node:path'
import fs from 'node:fs'
import chalk from 'chalk'
import emoji from 'node-emoji'
import {error} from '../../util'
import type {PushupOptions} from '../../types'

import {checkForExistingConfig} from './check-for-existing-config'
import {removeEmptyConfigValues} from './remove-empty-config-values'
import {promptUser} from './prompt-user'

export async function init(options: PushupOptions) {
  await checkForExistingConfig()

  const userAnswers = await promptUser({cwd: process.cwd(), options})
  const {fileLocation, projects, ...otherUserAnswers} = userAnswers

  const finalConfigValues = {
    ...otherUserAnswers,
    ...options,
    projects,
  }

  removeEmptyConfigValues(finalConfigValues)

  if (!Object.keys(finalConfigValues).length) {
    error('No valid config values were supplied, not creating a config')
    process.exit(0)
  }

  const configFilePath = path.resolve(fileLocation, '.pushuprc.json')
  fs.writeFileSync(configFilePath, JSON.stringify(finalConfigValues, null, 2))

  console.log(
    emoji.get('white_check_mark') +
      ' ' +
      chalk.green(`Successfully wrote ${configFilePath}`),
  )
}
