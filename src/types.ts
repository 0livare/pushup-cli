export interface PushupOptions {
  baseBranch?: string
  /** False when ticket detection was disabled with --no-detect */
  detect?: boolean
  format?: string
  gitRemote?: string
  initials?: string
  ticketPrefix?: string
  ticketUrl?: string
  ticket?: string
  ticketId?: string
  delete?: boolean
}

export interface ConfigFile extends PushupOptions {
  projects?: Record<string, PushupOptions>
}

export interface Config extends PushupOptions {
  baseBranch: string
  format: string
  gitRemote?: string
  initials: string
  ticketPrefix: string
  ticketUrl: string
  unknownOptions: string[]
}
