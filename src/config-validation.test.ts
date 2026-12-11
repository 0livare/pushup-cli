import {expect, it} from 'bun:test'
import {validateConfig} from './config-validation'

it.each([
  [[], '/repo/pushup.yaml: expected an object'],
  [{format: []}, '.format: expected a string'],
  [{gitRemote: 42}, '.gitRemote: expected a string'],
  [{projects: []}, '.projects: expected an object'],
  [{projects: {'~/repo': null}}, '.projects["~/repo"]: expected an object'],
  [
    {projects: {'~/repo': {initials: 42}}},
    '.projects["~/repo"].initials: expected a string',
  ],
  [{gitRemtoe: 'up'}, 'Unknown configuration setting'],
  [{projects: {'~/repo': {projects: {}}}}, 'Unknown configuration setting'],
] as const)(
  'rejects invalid config %j with a useful location',
  (value, message) => {
    expect(() => validateConfig(value, '/repo/pushup.yaml')).toThrow(message)
  },
)

it('allows optional fields, empty strings, and project-specific settings', () => {
  expect(() =>
    validateConfig(
      {
        initials: '',
        ticketPrefix: '',
        gitRemote: '',
        projects: {
          '~/repo': {
            format: 'BRANCH',
            ticketUrl: 'https://tickets.test/TICKET',
          },
        },
      },
      '/repo/pushup.yaml',
    ),
  ).not.toThrow()
})
