import openUrl from 'open'
import inquirer from 'inquirer'
import chalk from 'chalk'
import type {Command} from 'commander'
import {getConfig} from '../../config'
import {CliError} from '../../errors'
import {requireInteractiveChoice} from '../../detect-tickets'
import {findTicketNumbers} from './find-ticket-numbers'
import type {PushupOptions} from '../../types'

export async function openTickets(
  firstTicketIdArg: string | undefined,
  options: PushupOptions,
  commander: Command,
) {
  const config = await getConfig(options, commander)
  const {ticketId: ticketIdOption, ticketUrl} = config

  const allTicketIds = [...commander.args, ticketIdOption].filter(
    (ticket): ticket is string => Boolean(ticket),
  )

  if (!ticketUrl) {
    throw new CliError(
      'No ticketUrl could be found.  Please supply it either in your config file or as a CLI option.',
    )
  }
  if (!ticketUrl.includes('TICKET')) {
    throw new CliError(
      'Your ticketUrl must include TICKET as a placeholder to insert the ticket number',
    )
  }

  // Without any ticket, infer one from the current branch
  const ticketIdsToFind = allTicketIds.length ? allTicketIds : [undefined]

  for (const ticketId of ticketIdsToFind) {
    const ticketNumbers = await findTicketNumbers({
      ...config,
      ticketId: ticketIdOption ?? ticketId,
    })

    if (!ticketNumbers || !ticketNumbers.length) {
      throw new CliError(
        ticketId
          ? `Could not determine ticket number for ${ticketId}`
          : 'Could not determine a ticket number from the current branch or its commits. Please supply one.',
      )
    }

    let ticketsToOpen = ticketNumbers

    if (ticketNumbers.length > 1) {
      requireInteractiveChoice(ticketNumbers, 'the current branch')
      const {choseTicketNumber} = await inquirer.prompt([
        {
          name: 'choseTicketNumber',
          type: 'list',
          message:
            'Multiple possible ticket numbers were found, which would you like to open?',
          choices: [...ticketNumbers, 'all'],
        },
      ])

      if (choseTicketNumber !== 'all') {
        ticketsToOpen = [choseTicketNumber]
      }
    }

    for (let ticketToOpen of ticketsToOpen) {
      console.log(chalk.gray(`Opening ticket ${ticketToOpen}`))
      const url = ticketUrl.replace('TICKET', ticketToOpen)
      await openUrl(url)
    }
  }
}
