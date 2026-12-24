import {Command} from 'commander'
import packageJson from '../package.json'
import {create} from './commands/create/create'
import {deleteBranch} from './commands/delete/delete'
import {init} from './commands/init/init'
import {openTickets} from './commands/open/open'
import {showConfig} from './commands/config/show'

export function createCli() {
  const cli = new Command().name('pushup')

  cli
    .command('create', {isDefault: true})
    .description(
      "Automatically create remote git branches that follow your team's standard",
    )
    .action(create)
    .argument('[ticket]', 'A ticket identifier')
    .option(
      '-b, --baseBranch <baseBranch>',
      'The branch your work started from, used to find the commits on your branch',
    )
    .option('-d, --delete', 'Synonym for "pushup delete" command')
    .option(
      '--no-detect',
      'Do not infer the ticket from the upstream branch name or commits',
    )
    .option(
      '--format <format>',
      'The format of the name of the remote branch name to be created',
    )
    .option(
      '-r, --gitRemote <gitRemote>',
      'The git remote that a branch should be pushed to',
    )
    .option('-i, --initials <initials>', 'The initials of your name')
    .option('-t, --ticket <ticket>', 'A ticket identifier')
    .option(
      '-p, --ticketPrefix <ticketPrefix>',
      'The alphabetic prefix that should be appended to ticket IDs',
    )
    .allowUnknownOption()

  cli
    .command('delete')
    .description(
      'Automatically delete the remote git branch corresponding to a particular ticket number',
    )
    .action(deleteBranch)
    .argument('[ticket]', 'A ticket identifier')
    .option(
      '-b, --baseBranch <baseBranch>',
      'The branch your work started from, used to find the commits on your branch',
    )
    .option(
      '--no-detect',
      'Do not infer the ticket from the upstream branch name or commits',
    )
    .option(
      '--format <format>',
      'The format of the name of the remote branch name to be deleted',
    )
    .option(
      '-r, --gitRemote <gitRemote>',
      'The git remote that a branch should be deleted from',
    )
    .option('-i, --initials <initials>', 'The initials of your name')
    .option('-t, --ticket <ticket>', 'A ticket identifier')
    .option(
      '-p, --ticketPrefix <ticketPrefix>',
      'The alphabetic prefix that should be appended to ticket IDs',
    )
    .allowUnknownOption()

  cli
    .command('init')
    .description('Create a pushup config file via interactive prompts')
    .action(init)
    .option(
      '--format <format>',
      'The format of the name of the remote branch name to be deleted',
    )
    .option(
      '-r, --gitRemote <gitRemote>',
      'The git remote that a branch should be deleted from',
    )
    .option('-i, --initials <initials>', 'The initials of your name')
    .option(
      '-p, --ticketPrefix <ticketPrefix>',
      'The alphabetic prefix that should be appended to ticket IDs',
    )

  cli
    .command('open')
    .description('Open a ticket in your web browser')
    .action(openTickets)
    .argument('[ticket]', 'A ticket identifier')
    .option(
      '-b, --baseBranch <baseBranch>',
      'The branch your work started from, used to find the commits on your branch',
    )
    .option(
      '--no-detect',
      'Do not infer the ticket from the upstream branch name or commits',
    )
    .option(
      '--format <format>',
      'The format of the name of the remote branch name to be deleted',
    )
    .option('-i, --initials <initials>', 'The initials of your name')
    .option(
      '-p, --ticketPrefix <ticketPrefix>',
      'The alphabetic prefix that should be appended to ticket IDs',
    )
    .option('-t, --ticket <ticket>', 'A ticket identifier')
    .option(
      '-u, --ticketUrl <ticketUrl>',
      'The format of the URLs for your ticketing system',
    )

  cli
    .command('config')
    .description(
      'Show effective configuration and where each setting came from',
    )
    .option('--show', 'Show effective configuration as JSON')
    .option('-b, --baseBranch <baseBranch>', 'Override the base branch')
    .option('--format <format>', 'Override the branch format')
    .option('-r, --gitRemote <gitRemote>', 'Override the Git remote')
    .option('-i, --initials <initials>', 'Override your initials')
    .option('-p, --ticketPrefix <ticketPrefix>', 'Override the ticket prefix')
    .option('-u, --ticketUrl <ticketUrl>', 'Override the ticket URL')
    .action(showConfig)

  for (const command of cli.commands) {
    if (['create', 'delete', 'init', 'config'].includes(command.name())) {
      command
        .option('--remote <gitRemote>', 'Alias for --gitRemote')
        .on('option:remote', (remote: string) => {
          command.setOptionValue('gitRemote', remote)
          delete command.opts().remote
        })
    }
  }

  return cli.version(packageJson.version, '-v, --version')
}
