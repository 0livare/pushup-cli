const fs = require('fs')
const os = require('os')
const path = require('path')
const {execFileSync} = require('child_process')
const findConfigs = require('./config-files')
const {getConfig} = require('./config')

let directory
let home
let repo
let nested

beforeEach(() => {
  directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'pushup-config-test-')),
  )
  home = path.join(directory, 'home')
  repo = path.join(home, 'projects', 'repo')
  nested = path.join(repo, 'src', 'nested')
  fs.mkdirSync(nested, {recursive: true})
  execFileSync('git', ['init', '--quiet', repo])
  jest.spyOn(os, 'homedir').mockReturnValue(home)
  jest.spyOn(process, 'cwd').mockReturnValue(nested)
})

afterEach(() => {
  jest.restoreAllMocks()
  fs.rmSync(directory, {recursive: true, force: true})
})

function writeConfig(filename, content, base = repo) {
  const filepath = path.join(base, filename)
  fs.mkdirSync(path.dirname(filepath), {recursive: true})
  fs.writeFileSync(filepath, content)
  return filepath
}

const formats = [
  ['json', '{"ticketPrefix": "TEST-"}'],
  ['json5', "{ // JSON5\n ticketPrefix: 'TEST-', }"],
  ['jsonc', '{ // JSONC\n "ticketPrefix": "TEST-", }'],
  ['yaml', '# YAML\nticketPrefix: TEST-\n'],
  ['yml', 'ticketPrefix: TEST-\n'],
  ['js', "module.exports = {ticketPrefix: 'TEST-'}"],
  ['cjs', "module.exports = {ticketPrefix: 'TEST-'}"],
]

it.each(
  formats.flatMap(([extension, content]) => [
    [`.pushuprc.${extension}`, content],
    [`pushup.config.${extension}`, content],
  ]),
)(
  'loads %s from the repo root when run in a subdirectory',
  async (name, content) => {
    const filepath = writeConfig(name, content)

    const {local} = await findConfigs()

    expect(local.filepath).toBe(filepath)
    expect(local.config.ticketPrefix).toBe('TEST-')
  },
)

it.each(formats)(
  'loads config/pushup.%s before home config',
  async (extension, content) => {
    const filepath = writeConfig(`config/pushup.${extension}`, content)
    writeConfig('.pushuprc.json', '{"ticketPrefix": "HOME-"}', home)

    const {local, home: homeConfig} = await findConfigs()

    expect(local.filepath).toBe(filepath)
    expect(local.config.ticketPrefix).toBe('TEST-')
    expect(homeConfig.config.ticketPrefix).toBe('HOME-')
  },
)

it.each(['config/.pushuprc.yaml', 'config/pushup.config.yaml'])(
  'loads %s from the repo root',
  async name => {
    writeConfig(name, 'ticketPrefix: TEST-\n')

    const {local} = await findConfigs()

    expect(local.config.ticketPrefix).toBe('TEST-')
  },
)

it('preserves extensionless YAML config support', async () => {
  writeConfig('.pushuprc', 'ticketPrefix: TEST-\n')

  const {local} = await findConfigs()

  expect(local.config.ticketPrefix).toBe('TEST-')
})

it('preserves the pushup property in package.json', async () => {
  writeConfig('package.json', '{"pushup": {"ticketPrefix": "TEST-"}}')

  const {local} = await findConfigs()

  expect(local.config.ticketPrefix).toBe('TEST-')
})

it('prefers repo root config to config/ and nested directory configs', async () => {
  writeConfig('.pushuprc.json', '{"ticketPrefix": "ROOT-"}')
  writeConfig('config/.pushuprc.json', '{"ticketPrefix": "CONFIG-"}')
  writeConfig('.pushuprc.json', '{"ticketPrefix": "NESTED-"}', nested)

  const {local} = await findConfigs()

  expect(local.config.ticketPrefix).toBe('ROOT-')
})

it('fills missing repo values from home, with CLI taking precedence', async () => {
  writeConfig('config/pushup.yaml', 'ticketPrefix: REPO-\n')
  writeConfig(
    '.pushuprc.json5',
    "{initials: 'home', ticketPrefix: 'HOME-', gitRemote: 'home-remote'}",
    home,
  )

  const config = await getConfig({gitRemote: 'cli-remote'})

  expect(config.ticketPrefix).toBe('REPO-')
  expect(config.initials).toBe('home')
  expect(config.gitRemote).toBe('cli-remote')
})

it('loads home config when there is no repo config', async () => {
  const filepath = writeConfig(
    '.pushuprc.json',
    '{"ticketPrefix": "HOME-"}',
    home,
  )
  const log = jest.spyOn(console, 'log').mockImplementation(() => {})

  const config = await getConfig({})

  expect(config.ticketPrefix).toBe('HOME-')
  expect(log).toHaveBeenCalledTimes(1)
  expect(log.mock.calls[0][0]).toContain(`Using config from ${filepath}`)
})

it('warns during init when a config/ JSONC config already exists', async () => {
  const inquirer = require('inquirer')
  const prompt = jest
    .spyOn(inquirer, 'prompt')
    .mockResolvedValue({createNewFile: true})
  const checkForExistingConfig = require('./commands/init/check-for-existing-config')
  const filepath = writeConfig(
    'config/pushup.jsonc',
    '{"ticketPrefix": "TEST-",}',
  )

  await checkForExistingConfig()

  expect(prompt).toHaveBeenCalledTimes(1)
  expect(prompt.mock.calls[0][0][0].message).toContain(filepath)
})

it('does not load configs from directories above the repo or home', async () => {
  writeConfig('.pushuprc.json', '{"ticketPrefix": "PARENT-"}', path.dirname(repo))
  writeConfig('.pushuprc.json', '{"ticketPrefix": "PARENT-"}', directory)

  expect(await findConfigs()).toEqual({local: null, home: null})
})

it('uses the working directory outside Git and still loads home defaults', async () => {
  const outside = path.join(directory, 'outside')
  fs.mkdirSync(outside)
  process.cwd.mockReturnValue(outside)
  writeConfig('pushup.config.jsonc', '{"ticketPrefix": "LOCAL-",}', outside)
  writeConfig('.pushuprc.yml', 'initials: home\n', home)

  const config = await getConfig({})

  expect(config.ticketPrefix).toBe('LOCAL-')
  expect(config.initials).toBe('home')
})

it('loads home config once when running in the home directory', async () => {
  process.cwd.mockReturnValue(home)
  writeConfig('.pushuprc.yaml', 'initials: home\n', home)

  const {local, home: homeConfig} = await findConfigs()

  expect(local).toBeNull()
  expect(homeConfig.config.initials).toBe('home')
})

it.each(['json', 'json5', 'jsonc', 'yaml'])(
  'reports malformed %s instead of silently falling back to home',
  async extension => {
    writeConfig(`.pushuprc.${extension}`, '{ invalid: [')
    writeConfig('.pushuprc.json', '{"ticketPrefix": "HOME-"}', home)

    await expect(findConfigs()).rejects.toThrow()
  },
)
