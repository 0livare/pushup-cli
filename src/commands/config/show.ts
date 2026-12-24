import {defaultOptions, getConfigDetails} from '../../config'
import type {PushupOptions} from '../../types'

export async function showConfig(options: PushupOptions) {
  const details = await getConfigDetails(options)
  const values = Object.fromEntries(
    (Object.keys(defaultOptions) as (keyof typeof defaultOptions)[]).map(
      key => [key, details.config[key] ?? null],
    ),
  )
  const sources = Object.fromEntries(
    Object.keys(values).map(key => [
      key,
      details.sources[key as keyof PushupOptions],
    ]),
  )
  console.log(JSON.stringify({values, sources, files: details.files}, null, 2))
}
