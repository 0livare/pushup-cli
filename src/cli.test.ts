import {expect, it, mock} from 'bun:test'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import packageJson from '../package.json'
import {createCli} from './cli'
import type {PushupOptions} from './types'

it.each(['--version', '-v'])('prints the version with %s', flag => {
  const output = execFileSync(
    process.execPath,
    [path.join(import.meta.dir, 'main.ts'), flag],
    {encoding: 'utf8'},
  )

  expect(output.trim()).toBe(packageJson.version)
})

it.each(
  ['create', 'delete', 'init', 'config'].flatMap(command =>
    ['--gitRemote', '-r', '--remote'].map(flag => [command, flag]),
  ),
)('accepts %s %s as a remote override', async (command, flag) => {
  const cli = createCli()
  const action = mock((...args: unknown[]) => {})
  cli.commands.find(candidate => candidate.name() === command)!.action(action)

  await cli.parseAsync(['bun', 'pushup', command, flag, 'custom'])

  const options = action.mock.calls[0][
    ['init', 'config'].includes(command) ? 0 : 1
  ] as PushupOptions
  expect(options.gitRemote).toBe('custom')
  expect(options).not.toHaveProperty('remote')
})

it.each([
  ['--remote', '--gitRemote'],
  ['--gitRemote', '--remote'],
])('uses the last override when passing %s then %s', async (first, last) => {
  const cli = createCli()
  const action = mock((...args: unknown[]) => {})
  cli.commands.find(command => command.name() === 'create')!.action(action)

  await cli.parseAsync([
    'bun',
    'pushup',
    'create',
    first,
    'first',
    last,
    'last',
  ])

  expect((action.mock.calls[0][1] as PushupOptions).gitRemote).toBe('last')
})

it.each(['--gitRemote', '-r', '--remote'])(
  'accepts %s with the implicit create command',
  async flag => {
    const cli = createCli()
    const action = mock((...args: unknown[]) => {})
    cli.commands.find(command => command.name() === 'create')!.action(action)

    await cli.parseAsync(['bun', 'pushup', '123', flag, 'custom'])

    expect(action.mock.calls[0][0]).toBe('123')
    expect((action.mock.calls[0][1] as PushupOptions).gitRemote).toBe('custom')
  },
)
