#!/usr/bin/env bun
import {createCli} from './cli'
import {CliError} from './errors'
import {error} from './util'

try {
  await createCli().parseAsync(process.argv)
} catch (cause) {
  error(cause instanceof Error ? cause.message : String(cause))
  process.exitCode = cause instanceof CliError ? cause.exitCode : 1
}
