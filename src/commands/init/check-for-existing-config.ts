import {findConfigs} from '../../config-files'
import inquirer from 'inquirer'
import chalk from 'chalk'
import {textEntryPoint} from './prompt-user'

export async function checkForExistingConfig() {
  const {local, home} = await findConfigs()
  const cosmicSearchResults = local || home

  if (!cosmicSearchResults) return

  const configLocation = chalk.gray(cosmicSearchResults.filepath)
  const {createNewFile} = await inquirer.prompt([
    {
      name: 'createNewFile',
      type: 'confirm',
      message: [
        `A config file already exists, do you wish to continue?`,
        '  ' + configLocation,
        textEntryPoint,
      ].join('\n'),
    },
  ])

  if (!createNewFile) process.exit(0)
}
