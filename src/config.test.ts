import {afterEach, beforeEach, expect, it, mock, spyOn} from 'bun:test'
import os from 'node:os'
import {getConfig, getConfigDetails, defaultOptions} from './config'
import * as configFiles from './config-files'
import * as util from './util'
import type {Config, ConfigFile, PushupOptions} from './types'

const search = mock((): {config: ConfigFile; filepath: string} | null => null)

beforeEach(() => {
  spyOn(process, 'cwd').mockReturnValue('/home/dev/repo')
  spyOn(os, 'homedir').mockReturnValue('/home')
  spyOn(util, 'getGitRemotes').mockResolvedValue([])
  spyOn(configFiles, 'findConfigs').mockImplementation(async () => ({
    local: search(),
    home: search(),
  }))
  search.mockReset()
})

afterEach(() => mock.restore())

const testConfig = {
  format: 'format',
  ticketPrefix: 'ticketPrefix',
  gitRemote: 'gitRemote',
  ticketUrl: 'ticketUrl',
  initials: 'zp',
}

function prefixObjectValues<T extends Record<string, string>>(
  object: T,
  prefix: string,
): T {
  return Object.fromEntries(
    Object.entries(object).map(([key, value]) => [key, prefix + value]),
  ) as T
}

const projectTestConfig = {
  ...testConfig,
  projects: {
    '/home/dev/project1': prefixObjectValues(testConfig, 'project1-'),
    '~/dev/project2': prefixObjectValues(testConfig, 'project2-'),
  },
}

function mockConfigFile(config: ConfigFile | null, filepath = 'mock') {
  search.mockReturnValueOnce(config ? {config, filepath} : null)
}

function expectConfigsToMatch({
  expected,
  result,
}: {
  expected: PushupOptions
  result: Config
}) {
  for (const key of Object.keys(
    defaultOptions,
  ) as (keyof typeof defaultOptions)[]) {
    if (expected[key] === undefined) continue
    expect(key + '__' + result[key]).toBe(key + '__' + expected[key])
  }
}

it('returns default options if none other are provided', async () => {
  mockConfigFile(null)
  const result = await getConfig({})

  expectConfigsToMatch({
    result,
    expected: defaultOptions,
  })
})

it.each([null, {format: 'BRANCH'}])(
  'uses the first git remote when gitRemote is omitted from config %p',
  async config => {
    mockConfigFile(config)
    spyOn(process, 'cwd').mockReturnValue('/home/dev/repo')
    spyOn(util, 'getGitRemotes').mockResolvedValueOnce(['upstream', 'origin'])

    const result = await getConfig({})

    expect(result.gitRemote).toBe('upstream')
    expect(util.getGitRemotes).toHaveBeenLastCalledWith('/home/dev/repo')
  },
)

it('preserves an explicitly configured remote', async () => {
  mockConfigFile(testConfig)

  const result = await getConfig({})

  expect(result.gitRemote).toBe(testConfig.gitRemote)
  expect(util.getGitRemotes).not.toHaveBeenCalled()
})

it('accepts a CLI remote without a config file', async () => {
  mockConfigFile(null)

  const result = await getConfig({gitRemote: 'custom'})

  expect(result.gitRemote).toBe('custom')
  expect(util.getGitRemotes).not.toHaveBeenCalled()
})

it('returns ticket cli option as ticketId when no config is found', async () => {
  mockConfigFile(null)
  const result = await getConfig({ticket: '1234'})
  expect(result.ticketId).toBe('1234')
})

it('returns ticket cli option as ticketId when config is found', async () => {
  mockConfigFile(testConfig)
  const result = await getConfig({ticket: '1234'})
  expect(result.ticketId).toBe('1234')
})

it('overrides defaults with config', async () => {
  mockConfigFile(testConfig)
  const result = await getConfig({})

  expectConfigsToMatch({
    result,
    expected: testConfig,
  })
})

it('overrides config with projects', async () => {
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project1')

  const result = await getConfig({})
  const configForProject = projectTestConfig.projects['/home/dev/project1']

  expectConfigsToMatch({
    result,
    expected: configForProject,
  })
})

it('maps "~" in a path to the user\'s home dir', async () => {
  mockConfigFile(projectTestConfig)
  // Note: "/home" here matches the value that was mocked
  // to the `os` module above.
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2')

  const result = await getConfig({})
  const configForProject = projectTestConfig.projects['~/dev/project2']

  expectConfigsToMatch({
    result,
    expected: configForProject,
  })
})

it('resolves the correct project when cwd is a sub-directory', async () => {
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project1/foo/bar')

  const result = await getConfig({})
  const configForProject = projectTestConfig.projects['/home/dev/project1']

  expectConfigsToMatch({
    result,
    expected: configForProject,
  })
})

it('falls back to other config values if project is not present', async () => {
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/other-project')

  const result = await getConfig({})

  expectConfigsToMatch({
    result,
    expected: testConfig,
  })
})

it('overrides projects with CLI options', async () => {
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2')

  const cliOptions = prefixObjectValues(testConfig, 'cli-')

  const result = await getConfig(cliOptions)

  expectConfigsToMatch({
    result,
    expected: cliOptions,
  })
})

it('passes through unknown CLI options', async () => {
  mockConfigFile(null)
  const result = await getConfig({}, {args: ['-f', '--zach']})

  expect(result.unknownOptions).toContain('-f')
  expect(result.unknownOptions).toContain('--zach')
})

it('fetches backup values from home config when project config is present', async () => {
  const {initials, ...testConfigNoInitials} = testConfig

  search.mockClear()
  mockConfigFile(testConfigNoInitials) // Project config
  mockConfigFile({initials: testConfig.initials}) // Home config

  const result = await getConfig({})

  expect(search).toHaveBeenCalledTimes(2)
  expect(result.initials).toBe(testConfig.initials)
})

it('overrides home config values with project config values when both are present', async () => {
  mockConfigFile(testConfig) // Project config
  mockConfigFile(prefixObjectValues(testConfig, 'home-')) // Home config

  const result = await getConfig({})

  expectConfigsToMatch({
    result,
    expected: testConfig,
  })
})

it('uses matching home project settings when a repo config also exists', async () => {
  mockConfigFile({ticketPrefix: 'REPO-'})
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2/src')

  const result = await getConfig({})

  expect(result.ticketPrefix).toBe('REPO-')
  expect(result.initials).toBe('project2-zp')
  expect(result.gitRemote).toBe('project2-gitRemote')
})

it('uses home project settings when no repo config exists', async () => {
  mockConfigFile(null)
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2/src')

  const result = await getConfig({})

  expect(result.initials).toBe('project2-zp')
})

it('does not match project paths by partial directory name', async () => {
  mockConfigFile(projectTestConfig)
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2-other')

  const result = await getConfig({})

  expect(result.initials).toBe('zp')
})

it('prefers the most specific matching project path', async () => {
  mockConfigFile({
    projects: {
      '/home/dev': {initials: 'parent'},
      '/home/dev/repo': {initials: 'child'},
    },
  })

  const result = await getConfig({})

  expect(result.initials).toBe('child')
})

it('tracks sources across home, project, repo, and CLI layers without logging', async () => {
  mockConfigFile({ticketPrefix: 'REPO-'}, '/repo/pushup.yaml')
  mockConfigFile(projectTestConfig, '/home/.pushuprc.json')
  spyOn(process, 'cwd').mockReturnValue('/home/dev/project2/src')
  const log = spyOn(console, 'log').mockImplementation(() => {})

  const result = await getConfigDetails({initials: 'cli'})

  expect(result.config.initials).toBe('cli')
  expect(result.sources.initials).toBe('CLI')
  expect(result.sources.ticketPrefix).toBe('/repo/pushup.yaml')
  expect(result.sources.gitRemote).toBe(
    '/home/.pushuprc.json#projects["~/dev/project2"]',
  )
  expect(log).not.toHaveBeenCalled()
})

it('does not assume origin when no remotes exist', async () => {
  const result = await getConfigDetails({})

  expect(result.config.gitRemote).toBeUndefined()
  expect(result.sources.gitRemote).toBe('none (no Git remotes found)')
})
