#!/usr/bin/env bun
import {createCli} from './cli'

await createCli().parseAsync(process.argv)
