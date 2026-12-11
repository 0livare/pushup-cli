export interface PushupOptions {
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
  format: string
  gitRemote?: string
  initials: string
  ticketPrefix: string
  ticketUrl: string
  unknownOptions: string[]
}
