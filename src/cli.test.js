const {execFileSync} = require('child_process')
const path = require('path')

jest.mock('./commands/create', () => jest.fn())
jest.mock('./commands/delete', () => jest.fn())
jest.mock('./commands/init', () => jest.fn())
jest.mock('./commands/open', () => jest.fn())

const originalArgv = process.argv

it.each(['--version', '-v'])('prints the version with %s', flag => {
  const output = execFileSync(
    process.execPath,
    [path.join(__dirname, 'cli.js'), flag],
    {encoding: 'utf8'},
  )

  expect(output.trim()).toBe(require('../package.json').version)
})

afterEach(() => {
  process.argv = originalArgv
})

it.each(
  ['create', 'delete', 'init'].flatMap(command =>
    ['--gitRemote', '-r', '--remote'].map(flag => [command, flag]),
  ),
)('accepts %s %s as a remote override', (command, flag) => {
  jest.resetModules()
  process.argv = ['node', 'pushup', command, flag, 'custom']

  require('./cli')

  const action = require(`./commands/${command}`)
  const options = action.mock.calls[0][command === 'init' ? 0 : 1]
  expect(options.gitRemote).toBe('custom')
  expect(options.remote).toBeUndefined()
})

it.each([
  ['--remote', '--gitRemote'],
  ['--gitRemote', '--remote'],
])('uses the last override when passing %s then %s', (first, last) => {
  jest.resetModules()
  process.argv = ['node', 'pushup', 'create', first, 'first', last, 'last']

  require('./cli')

  const action = require('./commands/create')
  expect(action.mock.calls[0][1].gitRemote).toBe('last')
})

it.each(['--gitRemote', '-r', '--remote'])(
  'accepts %s with the implicit create command',
  flag => {
    jest.resetModules()
    process.argv = ['node', 'pushup', '123', flag, 'custom']

    require('./cli')

    const action = require('./commands/create')
    expect(action.mock.calls[0][0]).toBe('123')
    expect(action.mock.calls[0][1].gitRemote).toBe('custom')
  },
)
