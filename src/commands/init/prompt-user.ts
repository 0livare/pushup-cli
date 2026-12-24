import fs from 'node:fs'
import os from 'node:os'
import inquirer from 'inquirer'
import chalk from 'chalk'
import {removeEmptyConfigValues} from './remove-empty-config-values'
import {getGitRemotes, resolveHomePath} from '../../util'
import type {ConfigFile, PushupOptions} from '../../types'

export const textEntryPoint = chalk.blue('--> ')

export async function promptUser({
  cwd,
  options,
}: {
  cwd: string
  options: PushupOptions
}): Promise<ConfigFile & {fileLocation: string}> {
  const {fileLocation} = await inquirer.prompt<{fileLocation: string}>([
    {
      name: 'fileLocation',
      type: 'list',
      message: `Where do you want to put your config file?`,
      choices: [
        {name: `This project (${cwd})`, value: cwd},
        {name: 'Your home directory', value: os.homedir()},
      ],
    },
  ])

  if (fileLocation !== os.homedir()) {
    return standardPrompt()
  }

  const {addProjects} = await inquirer.prompt<{addProjects: boolean}>([
    {
      name: 'addProjects',
      type: 'confirm',
      message: `Do you need to support multiple projects from this single config?`,
    },
  ])

  if (!addProjects) {
    return standardPrompt()
  }

  let defineMoreProjects = true
  const projects: Record<string, PushupOptions> = {}

  while (defineMoreProjects) {
    const {projectPath} = await inquirer.prompt<{projectPath: string}>([
      {
        name: 'projectPath',
        type: 'input',
        message: `What's the path to this project?\n${textEntryPoint}`,
        validate(enteredProjectPath: string) {
          const pathWithoutTilde = resolveHomePath(enteredProjectPath)
          return !enteredProjectPath || fs.existsSync(pathWithoutTilde)
            ? true
            : 'The path must exist'
        },
      },
    ])

    if (!projectPath) {
      defineMoreProjects = false
      break
    }

    const projectConfig = await promptForConfig({
      cwd: projectPath,
      options,
      projectSuffix: chalk.yellow(` for ${projectPath}`),
    })

    const {anotherProject} = await inquirer.prompt<{anotherProject: boolean}>([
      {
        name: 'anotherProject',
        type: 'confirm',
        message: `Do you want to define another project configuration?`,
      },
    ])

    projects[projectPath] = projectConfig
    defineMoreProjects = anotherProject
  }

  const {supplyDefault} = await inquirer.prompt<{supplyDefault: boolean}>([
    {
      name: 'supplyDefault',
      type: 'confirm',
      message: `Do you want to define default config values for other projects?`,
    },
  ])

  let defaultConfig: PushupOptions = {}
  if (supplyDefault) {
    defaultConfig = await promptForConfig({
      options,
      projectSuffix: chalk.yellow(` for other projects (the default)`),
    })
  }

  removeEmptyConfigValues(defaultConfig)
  Object.values(projects).forEach(removeEmptyConfigValues)

  return {
    fileLocation,
    ...defaultConfig,
    projects,
  }

  async function standardPrompt() {
    const config = await promptForConfig({
      cwd,
      options,
      projectSuffix: '',
    })
    return {fileLocation, ...config}
  }
}

async function promptForConfig({
  cwd,
  options,
  projectSuffix,
}: {
  cwd?: string
  options: PushupOptions
  projectSuffix: string
}): Promise<PushupOptions> {
  const gitRemotes = cwd ? await getGitRemotes(cwd) : []

  // prettier-ignore
  const answers = await inquirer.prompt<PushupOptions>([
    {
      name: 'format',
      type: 'input',
      message: [
        `What do you want the format of your remote branches to be${projectSuffix}?`,
        chalk.gray('  Use TICKET as a placeholder for your ticket number (optional)'),
        chalk.gray('  Use BRANCH as a placeholder for your local branch name (optional)'),
        chalk.gray('  Use INITIALS as a placeholder for your name\'s initials (optional)'),
        textEntryPoint,
      ].join('\n'),
      when: !options.format,
    },
    {
      name: 'initials',
      type: 'input',
      message: `What are the initials for your name?\n${textEntryPoint}`,
      when: answers => !options.initials && (options.format || answers.format || '').includes('INITIALS')
    },
    {
      name: 'ticketPrefix',
      type: 'input',
      message: [
        `What is the prefix on your ticket numbers${projectSuffix}?`, 
        chalk.gray('  Be sure to include a dash or other divider if it exists'), 
        textEntryPoint,
      ].join('\n'),
      when: answers => !options.ticketPrefix && (options.format || answers.format || '').includes('TICKET'),
    },
    {
      name: 'gitRemote',
      type: gitRemotes.length ? 'list' : 'input',
      message: `Override automatic Git remote selection${projectSuffix}?${gitRemotes.length ? '' : ` (leave blank for automatic)\n${textEntryPoint}`}`,
      choices: [
        {name: 'Automatic (first remote returned by git remote)', value: ''},
        ...gitRemotes,
      ],
      when: !options.gitRemote && gitRemotes.length !== 1,
    },
    {
      name: 'ticketUrl',
      type: 'input',
      message: [
        `What is the URL of a ticket in your ticketing system${projectSuffix}?`,
        chalk.gray('  Use TICKET as a placeholder for the ticket number'),
        textEntryPoint,
      ].join('\n'),
      when: !options.ticketUrl,
      validate(enteredTicketUrl: string) {
        if (enteredTicketUrl && !enteredTicketUrl.includes('TICKET')) {
          return 'Your ticket URL must include "TICKET" as a placeholder for the ticket number'
        }
        if (enteredTicketUrl && !enteredTicketUrl.startsWith('http')) {
          return 'Your ticket URL must start with "http"'
        }

        return true
      }
    },
  ])

  return {
    ...answers,
    gitRemote: options.gitRemote || answers.gitRemote || undefined,
  }
}
