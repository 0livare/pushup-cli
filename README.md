# pushup-cli 💪

Automatically push remote git branches that follow your team's standard.

## Why?

Teams often create rules about the format of their branch names. The goal is usually to be able to identify who created the branch, or to be able to correlate the branch with a ticket number in your ticketing system (e.g. Jira). For example:

```bash
zo/my-branch # Where zo are someone's initials
MLD-419-add-graphql-support # Where MLD-419 is a ticket number
zo-NVM-8907-supportAdditionalProviders
```

To follow this standard, devs will often create a local branch in that format and then just push it up like normal. But as you've probably found (if you've made your way here), that method has some drawbacks:

- It's super repetitive
- For some reason it's always harder than it should be to remember the damn format you're supposed to use
- Your branch names become long and a pain to type
- Even terminal auto-complete can't help very much because the repetitive part of the branch name tends to be at the beginning, and for auto-complete to work you at least have to type it out until you get to a unique portion of the branch name.

**pushup-cli** solves that problem by allowing you to create a short local branch name, and automatically publishing a remote branch name that meets your teams standards.

## Getting Started

1. Install [Bun](https://bun.sh/), clone this repository, and link `pushup`:

   ```bash
   git clone https://github.com/0livare/pushup-cli.git
   cd pushup-cli
   bun install
   bun link
   ```

   Bun must be on your `PATH`. `bun link` makes the TypeScript entry point available globally as `pushup`; no build step is required.

2. Create a [configuration file](#configuration-file) by running `pushup init` and following the prompts.

3. Now, pushing a remote branch is as simple as

   ```bash
   ➜  git switch -c myBranch
   Switched to a new branch 'myBranch'

   ➜  pushup 123 # Where 123 is your ticket number
   Branch 'myBranch' set up to track remote branch 'zo-NVM-123-myBranch' from 'origin'.
   ```

## Ticket detection

If you leave the ticket off, pushup works it out for you:

```bash
➜  git commit -m "NVM-123: Support additional providers"

➜  pushup
Detected ticket NVM-123 from commits since origin/main
Branch 'myBranch' set up to track remote branch 'zo-NVM-123-myBranch' from 'origin'.
```

A ticket is looked for in this order, and the first source that has one wins:

1. The ticket you passed (`pushup 123` or `--ticket`). Nothing is detected when you supply one.
2. The name of the branch your local branch already tracks on the selected remote. Once a branch is pushed, a bare `pushup` keeps pushing to that same branch.
3. The subject lines of the commits on your branch, meaning the commits on `HEAD` that are not on the remote's default branch (`<remote>/HEAD`, e.g. `origin/main`). Commit bodies and merge commits are ignored.

What counts as a ticket:

- With a `ticketPrefix`, only that prefix followed by digits (`NVM-123`). Casing is ignored and normalized to your prefix, so `nvm-123` is found too.
- Without a `ticketPrefix`, only the standard Jira shape (`ABC-123`).
- Bare numbers are never detected, so version numbers and PR numbers in commit subjects are not mistaken for tickets.

If exactly one ticket is found it is used, and pushup prints where it came from. If several are found, you are asked to pick one (listed by how many commits mention each). When there is no terminal to ask in, pushup stops with an error listing the candidates rather than guessing.

`pushup delete` and `pushup open` use the same detection. `open` additionally keeps its looser behavior of reading bare numbers from the tracked branch name.

Things to know:

- If the remote's default branch is unknown (common after `git remote add`), commits are not searched. Run `git remote set-head <remote> --auto`, or set [`baseBranch`](#config-file-contents).
- If your branch was created from another feature branch, set `baseBranch` (or pass `--baseBranch`) to that branch so its commits are not searched too.
- Detection uses the refs you already have locally and never fetches.
- Pass `--no-detect` to skip detection, for example to push a branch that deliberately has no ticket.

## Configuration File

> 💡 The `pushup init` command will create a configuration file for you via interactive prompts

### Config file location

pushup uses [lunarconfig](https://github.com/0livare/lunarconfig) to load config (JSON, JSON5, JSONC, YAML, TOML, INI, JS/TS), from the repo root, `config/`, or `.config/`.

Configuration is searched in this order, even when running from a repository subdirectory:

1. The Git repository root.
2. The `config/` directory at the repository root.
3. Your home directory.

The first repository config found is used; root and `config/` files are not merged. Home settings fill in missing values, and CLI options override both. Searches do not continue above the repository root or home directory. Outside Git, the current working directory is used instead of the repository root.

Supported filenames in the repository root and home directory, in search order:

- `package.json`, using its `"pushup"` property.
- `.pushuprc`, containing JSON or YAML.
- `.pushuprc.json`, `.pushuprc.json5`, `.pushuprc.jsonc`, `.pushuprc.yaml`, `.pushuprc.yml`, `.pushuprc.js`, `.pushuprc.cjs`.
- `pushup.config.json`, `pushup.config.json5`, `pushup.config.jsonc`, `pushup.config.yaml`, `pushup.config.yml`, `pushup.config.js`, `pushup.config.cjs`.

The repository's `config/` directory supports the same filenames except `package.json`, plus `pushup.json`, `pushup.json5`, `pushup.jsonc`, `pushup.yaml`, `pushup.yml`, `pushup.js`, and `pushup.cjs`.

JSON5 and JSONC files support comments and trailing commas; `.json` files remain strict JSON. JavaScript (`.js`/`.cjs`) configs must export a CommonJS object. `pushup init` still creates `.pushuprc.json`.

For example, `config/pushup.yaml` could contain:

```yaml
format: INITIALS/TICKET-BRANCH
ticketPrefix: TEAM-
```

Keep personal defaults, such as `initials`, in a home config like `~/.pushuprc.json5`:

```json5
{
  // Used when the repository config does not specify initials.
  initials: 'zo',
}
```

Placing a config directly in a project is nice because it allows customizing the ticket prefix on a per-project basis. You can also customize config values via the [CLI options](#CLI-Commands) each time you run a command. If your team is not using pushup but you need to support multiple projects, (after reminding your teammates they're wasting their valuable time) take a look at the [projects](#Projects) section below.

### Config file contents

Your configuration file may contain the following keys:

Config files must contain an object. The settings below must be strings; `projects` must map paths to objects with the same string settings. Unknown settings and invalid types are rejected with their file/property location. Empty strings are allowed. Generated branch names are checked by Git before pushing, and pushing from detached HEAD is rejected.

- `format` _(default: `TICKET-BRANCH`)_ - The format of the remote branch name to be pushed. It can optionally accept certain placeholders that will be replaced with calculated values. All text that does not match a placeholder will not be modified and will become part of the remote branch name.

  The currently supported placeholders are:

  - `TICKET`: Will be replaced with the parsed ticket number
  - `BRANCH`: Will be replaced with the name of your currently checked out local branch
  - `INITIALS`: Will be replaced with the `initials` config value. This is useful for teams sharing the same `format`.

  Here are some example formats:

  ```
  INITIALS/BRANCH
  TICKET-BRANCH
  foo-TICKET-BRANCH-bar
  ```

- `ticketPrefix` _(default: `""`)_ - The prefix that appears at the beginning of all of your ticket numbers. This prefix is typically used to identify which project a particular ticket is associated with.

  For example, if this is set to `FOO-`, the command `pushup 44` will result in BRANCH (one of the `format` placeholders) being equal to `FOO-44`.

  > If your ticket numbers contain a divider (like a dash "-" for example), make sure that divider is included in your `ticketPrefix`.

  This prefix can also be supplied all at once along with your ticket ID, like `pushup BAR-123`. Doing so will cause `ticketPrefix` to be ignored.

- `gitRemote` _(default: the first remote returned by `git remote`)_ - The name of the git remote that should be pushed to. Optional; set it in your config or pass `--gitRemote`, `-r`, or `--remote` to override automatic selection. Push/delete fail with guidance if no remote is available; `origin` is never assumed.

- `ticketUrl` (_default: `""`)_ - The URL of a ticket in your ticketing system. You must include `TICKET` somewhere in this URL as a placeholder for the ticket number that is being opened.

  If you're using Jira as your ticking system for example, this might look something like:

  ```json
  "ticketUrl": "https://company.atlassian.net/browse/TICKET"
  ```

- `initials` _(default: `""`)_ - The initials of your name. If provided, this is used to fill the INITIALS placeholder in the `format` option.

- `baseBranch` _(default: `""`, meaning the default branch of the remote)_ - The branch your work starts from, e.g. `develop`. It is only used by [ticket detection](#ticket-detection) to decide which commits belong to your branch. The branch is looked up on the selected remote first (`<remote>/<baseBranch>`), then as a local ref.

> Note: When using a project level config file, you can also create a config file in your home directory that contains your initials.

### Projects

If you are using pushup but your team isn't, supporting multiple projects can prove difficult. The standard solution to support multiple projects is to create a config file that the entire team shares inside each repository. Because you need to add a config file to the repo though, that requires sign-off from your team.

For situations where you don't have that team sign-off, you can create a config file in your home directory that contains a `projects` object. The keys of `projects` are file paths to projects, and the values are entire config objects, as described in [config file contents](#config-file-contents) above.

Within each config, the most specific matching project path overrides its top-level values. Repository settings still take precedence over home settings, including home project settings.

See [.pushuprc SAMPLE.json](https://github.com/0livare/pushup-cli/blob/main/.pushuprc%20SAMPLE.json) for an example.

## CLI Commands

Many CLI options also have an identically named config value. Please see the [config file contents](#config-file-contents) section for more information about each option.

### `pushup config --show`

Print effective configuration as JSON, including `values`, per-setting `sources`, and the repository/home config `files` used. Sources identify defaults, config files, matching `projects` entries, CLI overrides, and automatic remote selection. A missing remote is shown as `null`; inspecting config never requires a remote or pushes anything.

You can preview overrides, for example: `pushup config --show --remote up --initials zo`.

### `pushup [ticket]`, `pushup create [ticket]`

> This is the default command, and is identical to just running `pushup [ticket]`.

Automatically create remote git branches that follow your team's standard.

As stated above, the simplest usage of the CLI is just `pushup 44`, where `44` is your ticket identifier. This wil be combined with either your configuration file or the default options to publish a remote branch.

If you leave the ticket off and your `format` contains `TICKET`, the ticket is [detected](#ticket-detection) from the tracked branch name or your commits.

Supports the following options:

- `--baseBranch`, `-b`
- `--delete`, `-d`(Synonym for`pushup delete` command)
- `--format`
- `--gitRemote`, `-r`, `--remote`
- `--help`
- `--initials`, `-i`
- `--no-detect`
- `--ticket`, `-t` (identical to `[ticket]` argument)
- `--ticketPrefix`, `-p`

Any unknown options will be passed along to `git`.

### `pushup delete [ticket]`

Automatically delete the remote git branch corresponding to a particular ticket number. If a ticket number is not supplied, a best guess is made and suggested to you when possible, including the branch that `pushup` would have created from a [detected](#ticket-detection) ticket.

You are always asked to confirm the branch before it is deleted. Without an interactive terminal the command fails instead of deleting anything.

Only locally known branches on the selected remote are considered; run `git fetch <remote>` to refresh them. Ticket matching respects boundaries (`123` does not match `1234`), and multiple matches require a selection. When a ticket is supplied, unrelated upstream branches are not suggested. Without a ticket, only existing upstream/generated branches on the selected remote are suggested. Symbolic remote `HEAD` refs are excluded.

Supports the following options:

- `--baseBranch`, `-b`
- `--format`
- `--gitRemote`, `-r`, `--remote`
- `--help`
- `--initials`, `-i`
- `--no-detect`
- `--ticket`, `-t` (identical to `[ticket]` argument)
- `--ticketPrefix`, `-p`

Any unknown options will be passed along to `git`.

### `pushup init`

Create a pushup config file via interactive prompts.

The project location is the Git repository root, even when invoked from a subdirectory (or the current directory outside Git). You can also choose your home directory. Automatic remote selection is not written into the config: `gitRemote` is saved only when you explicitly choose an override or pass a remote flag.

Supports the following options:

- `--format`
- `--gitRemote`, `-r`, `--remote`
- `--help`
- `--initials`, `-i`
- `--ticketPrefix`, `-p`

### `pushup open [ticket]`

Open a ticket in your web browser. Requires a `ticketUrl` either in your config file or supplied as a CLI option.

Without a ticket, the ticket for the current branch is opened: it is read from the tracked branch name, or [detected](#ticket-detection) from your commits.

Supports the following options:

- `--baseBranch`, `-b`
- `--format`
- `--help`
- `--initials`, `-i`
- `--no-detect`
- `--ticket`, `-t` (identical to `[ticket]` argument)
- `--ticketPrefix`, `-p`
- `--ticketUrl`, `-u`

## Running locally

```bash
bun install
bun link
```

The linked `pushup` command runs `src/main.ts` directly with Bun, so source changes take effect immediately. Run it from any Git repository, or use `bun run pushup --help` from this checkout.

Development checks:

```bash
bun test        # Run the TypeScript tests with bun:test
bun run types   # Strict TypeScript checking, without emitting build files
bun run pr      # Type-check and format with Prettier
```

The project uses `bun.lock` for reproducible installs. Use `bun install --frozen-lockfile` in CI.
