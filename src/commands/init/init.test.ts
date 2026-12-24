import {afterEach, beforeEach, expect, it, mock, spyOn} from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import inquirer from 'inquirer'
import {init} from './init'
import {getConfig} from '../../config'
import type {PushupOptions} from '../../types'

let directory: string
let repo: string
let nested: string

beforeEach(() => {
  directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'pushup-init-test-')),
  )
  repo = path.join(directory, 'repo')
  nested = path.join(repo, 'src', 'nested')
  const home = path.join(directory, 'home')
  fs.mkdirSync(nested, {recursive: true})
  fs.mkdirSync(home)
  execFileSync('git', ['init', '--quiet', repo])
  execFileSync('git', ['-C', repo, 'remote', 'add', 'up', '/unused-up'])
  spyOn(os, 'homedir').mockReturnValue(home)
  spyOn(process, 'cwd').mockReturnValue(nested)
  spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  mock.restore()
  fs.rmSync(directory, {recursive: true, force: true})
})

function answer(answers: PushupOptions) {
  return spyOn(inquirer, 'prompt')
    .mockResolvedValueOnce({fileLocation: repo})
    .mockResolvedValueOnce(answers)
}

function savedConfig() {
  return JSON.parse(fs.readFileSync(path.join(repo, '.pushuprc.json'), 'utf8'))
}

it('creates discoverable root config from a nested directory without pinning its only remote', async () => {
  const prompt = answer({format: 'BRANCH'})

  await init({})

  expect(savedConfig()).toEqual({format: 'BRANCH'})
  expect(fs.existsSync(path.join(nested, '.pushuprc.json'))).toBe(false)
  expect((await getConfig({})).format).toBe('BRANCH')
  expect(prompt).toHaveBeenNthCalledWith(1, [
    expect.objectContaining({
      choices: expect.arrayContaining([expect.objectContaining({value: repo})]),
    }),
  ])
})

it.each([
  ['', undefined],
  ['other', 'other'],
])(
  'saves a remote only for an explicit override: %s',
  async (selected, expected) => {
    execFileSync('git', ['-C', repo, 'remote', 'add', 'other', '/unused-other'])
    const prompt = answer({format: 'BRANCH', gitRemote: selected})

    await init({})

    expect(savedConfig().gitRemote).toBe(expected)
    expect(prompt).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gitRemote',
          choices: expect.arrayContaining([
            expect.objectContaining({value: ''}),
            'up',
            'other',
          ]),
        }),
      ]),
    )
  },
)

it('preserves an explicit CLI remote override', async () => {
  answer({format: 'BRANCH'})

  await init({gitRemote: 'up'})

  expect(savedConfig().gitRemote).toBe('up')
})
