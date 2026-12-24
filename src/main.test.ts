import {afterEach, beforeEach, expect, it} from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'

let directory: string
let home: string
let repo: string
let remote: string

function git(...args: string[]) {
  return execFileSync(
    'git',
    [
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'user.name=Pushup Test',
      '-c',
      'user.email=pushup-test@example.invalid',
      ...args,
    ],
    {encoding: 'utf8'},
  ).trim()
}

beforeEach(() => {
  directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'pushup-cli-test-')),
  )
  home = path.join(directory, 'home')
  repo = path.join(directory, 'repo')
  remote = path.join(directory, 'remote.git')
  fs.mkdirSync(home)
  git('init', '--quiet', '--bare', remote)
  git('init', '--quiet', repo)
  git('-C', repo, 'switch', '--quiet', '-c', 'local-branch')
  git('-C', repo, 'commit', '--quiet', '--allow-empty', '-m', 'Test fixture')
  git('-C', repo, 'remote', 'add', 'up', remote)
  fs.mkdirSync(path.join(repo, 'config'))
  fs.mkdirSync(path.join(repo, 'src', 'nested'), {recursive: true})
  fs.writeFileSync(
    path.join(repo, 'config', 'pushup.yaml'),
    'format: INITIALS/TICKET-BRANCH\nticketPrefix: TEST-\n',
  )
  fs.writeFileSync(path.join(home, '.pushuprc.json5'), "{initials: 'zo',}")
})

afterEach(() => {
  fs.rmSync(directory, {recursive: true, force: true})
})

async function run(...args: string[]) {
  const child = Bun.spawn(
    [process.execPath, path.join(import.meta.dir, 'main.ts'), ...args],
    {
      cwd: path.join(repo, 'src', 'nested'),
      env: {
        ...process.env,
        HOME: home,
        XDG_CONFIG_HOME: path.join(home, '.config'),
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
      },
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    },
  )
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return {stdout, stderr, exitCode}
}

it('runs the Bun entry point and pushes to the first remote with repo and home config', async () => {
  const result = await run('123')

  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain(
    '$ git push up -u local-branch:zo/TEST-123-local-branch',
  )
  expect(
    git(
      '--git-dir',
      remote,
      'rev-parse',
      'refs/heads/zo/TEST-123-local-branch',
    ),
  ).toBe(git('-C', repo, 'rev-parse', 'HEAD'))
  expect(git('-C', repo, 'rev-parse', '--abbrev-ref', '@{u}')).toBe(
    'up/zo/TEST-123-local-branch',
  )
})

it('preserves --remote and unknown Git flags through the Bun entry point', async () => {
  const otherRemote = path.join(directory, 'other.git')
  git('init', '--quiet', '--bare', otherRemote)
  git('-C', repo, 'remote', 'add', 'other', otherRemote)

  const result = await run('456', '--remote', 'up', '--dry-run')

  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain(
    '$ git push up -u local-branch:zo/TEST-456-local-branch --dry-run',
  )
  expect(result.stderr).toContain('[new branch]')
  expect(git('--git-dir', remote, 'for-each-ref', '--format=%(refname)')).toBe(
    '',
  )
  expect(
    git('--git-dir', otherRemote, 'for-each-ref', '--format=%(refname)'),
  ).toBe('')
})

it('preserves a failed Git push exit code and reports it on stderr', async () => {
  git(
    '-C',
    repo,
    'remote',
    'set-url',
    'up',
    path.join(directory, 'missing.git'),
  )

  const result = await run('123')

  expect(result.exitCode).toBe(128)
  expect(result.stderr).toContain('Git command failed.')
  expect(git('--git-dir', remote, 'for-each-ref', '--format=%(refname)')).toBe(
    '',
  )
})

it('fails without prompting when no branch matches a deletion', async () => {
  const result = await run('delete', '123')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('No branch matching ticket 123')
  expect(result.stdout).not.toContain('Which branch')
})

it('fails on invalid open configuration instead of reporting success', async () => {
  const result = await run('open', '123')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('No ticketUrl could be found')
})

it('does not offer branches on another remote or longer ticket matches for deletion', async () => {
  const otherRemote = path.join(directory, 'other.git')
  git('init', '--quiet', '--bare', otherRemote)
  git('-C', repo, 'remote', 'add', 'other', otherRemote)
  git('-C', repo, 'push', '--quiet', 'other', 'HEAD:refs/heads/TEST-123')
  git('-C', repo, 'push', '--quiet', 'up', 'HEAD:refs/heads/TEST-1234')

  const result = await run('delete', '123', '--remote', 'up')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('No branch matching ticket 123')
  expect(
    git('--git-dir', otherRemote, 'rev-parse', 'refs/heads/TEST-123'),
  ).toBe(git('-C', repo, 'rev-parse', 'HEAD'))
})

it('does not offer a remote symbolic HEAD for deletion', async () => {
  git('-C', repo, 'push', '--quiet', 'up', 'HEAD:refs/heads/main')
  git(
    '-C',
    repo,
    'symbolic-ref',
    'refs/remotes/up/HEAD',
    'refs/remotes/up/main',
  )

  const result = await run('delete', 'HEAD')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('No branch matching ticket HEAD')
})

it('shows effective configuration and sources as clean JSON', async () => {
  const result = await run('config', '--show', '--initials', 'cli')
  const details = JSON.parse(result.stdout)

  expect(result.exitCode).toBe(0)
  expect(details.values.initials).toBe('cli')
  expect(details.sources.initials).toBe('CLI')
  expect(details.values.gitRemote).toBe('up')
  expect(details.sources.gitRemote).toBe('git remote (first entry)')
  expect(details.sources.format).toBe(path.join(repo, 'config', 'pushup.yaml'))
  expect(git('--git-dir', remote, 'for-each-ref', '--format=%(refname)')).toBe(
    '',
  )
})

it('reports missing remotes without inventing origin, while config inspection still works', async () => {
  git('-C', repo, 'remote', 'remove', 'up')

  const result = await run('123')
  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('No Git remotes found')
  expect(result.stdout).not.toContain('$ git push')

  const details = await run('config', '--show')
  expect(details.exitCode).toBe(0)
  expect(JSON.parse(details.stdout).values.gitRemote).toBeNull()
})

it('rejects invalid config field types with the file and property before pushing', async () => {
  const filepath = path.join(repo, 'config', 'pushup.yaml')
  fs.writeFileSync(filepath, 'format: [BRANCH]\n')

  const result = await run('123')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain(`${filepath}.format: expected a string`)
  expect(result.stdout).not.toContain('$ git push')
})

it('rejects malformed generated branch names before pushing', async () => {
  const result = await run('123', '--format', 'bad..branch')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('Invalid generated branch name "bad..branch"')
  expect(result.stdout).not.toContain('$ git push')
})

it('blocks detached HEAD instead of generating a deletion refspec', async () => {
  git('-C', repo, 'checkout', '--quiet', '--detach')

  const result = await run('123', '--format', 'TICKET')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain('Cannot push from detached HEAD')
  expect(result.stdout).not.toContain('$ git push')
  expect(git('--git-dir', remote, 'for-each-ref', '--format=%(refname)')).toBe(
    '',
  )
})

it('does not mistake a Git flag for the ticket', async () => {
  const result = await run('--dry-run')

  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain(
    '$ git push up -u local-branch:zo/local-branch --dry-run',
  )
})

it('refuses to delete a branch without a terminal to confirm in', async () => {
  git('-C', repo, 'push', '--quiet', 'up', 'HEAD:refs/heads/TEST-123')
  git('-C', repo, 'fetch', '--quiet', 'up')

  const result = await run('delete', '123')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain(
    'Deleting remote branch TEST-123 must be confirmed',
  )
  expect(git('--git-dir', remote, 'rev-parse', 'refs/heads/TEST-123')).toBe(
    git('-C', repo, 'rev-parse', 'HEAD'),
  )
})

function setRemoteDefaultBranch() {
  git('-C', repo, 'push', '--quiet', 'up', 'HEAD:refs/heads/main')
  git(
    '-C',
    repo,
    'symbolic-ref',
    'refs/remotes/up/HEAD',
    'refs/remotes/up/main',
  )
}

function commit(subject: string, ...extraArgs: string[]) {
  git(
    '-C',
    repo,
    'commit',
    '--quiet',
    '--allow-empty',
    '-m',
    subject,
    ...extraArgs,
  )
}

function remoteBranches() {
  return git('--git-dir', remote, 'for-each-ref', '--format=%(refname:short)')
    .split('\n')
    .filter(Boolean)
}

it('detects the ticket from commit subjects on the branch', async () => {
  commit('TEST-1: already on the default branch')
  setRemoteDefaultBranch()
  commit('test-77: Add the thing', '-m', 'Body mentions TEST-88')
  commit('Bump version to 2 (#45)')

  const result = await run()

  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain(
    'Detected ticket TEST-77 from commits since up/main',
  )
  expect(result.stdout).toContain(
    '$ git push up -u local-branch:zo/TEST-77-local-branch',
  )
  expect(remoteBranches()).toEqual(['main', 'zo/TEST-77-local-branch'])
})

it('prefers the ticket in the upstream branch name over commits', async () => {
  setRemoteDefaultBranch()
  expect((await run('123')).exitCode).toBe(0)
  commit('TEST-999: Mention another ticket')

  const result = await run()

  expect(result.exitCode).toBe(0)
  expect(result.stdout).toContain(
    'Detected ticket TEST-123 from upstream branch zo/TEST-123-local-branch',
  )
  expect(remoteBranches()).toEqual(['main', 'zo/TEST-123-local-branch'])
}, 20_000)

it('refuses to guess between multiple detected tickets without a terminal', async () => {
  setRemoteDefaultBranch()
  commit('TEST-77: One thing')
  commit('TEST-78: Another thing')

  const result = await run()

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain(
    'Multiple tickets were found in commits since up/main: TEST-78, TEST-77.',
  )
  expect(result.stdout).not.toContain('$ git push')
})

it('skips detection with --no-detect and prefers an explicit ticket', async () => {
  setRemoteDefaultBranch()
  commit('TEST-77: Add the thing')

  const skipped = await run('--no-detect', '--dry-run')
  expect(skipped.stdout).toContain('$ git push up -u local-branch:zo/local')
  expect(skipped.stdout).not.toContain('Detected ticket')

  const explicit = await run('5', '--dry-run')
  expect(explicit.stdout).toContain(
    '$ git push up -u local-branch:zo/TEST-5-local-branch',
  )
  expect(explicit.stdout).not.toContain('Detected ticket')
}, 20_000)

it('uses baseBranch when the remote has no default branch', async () => {
  git('-C', repo, 'push', '--quiet', 'up', 'HEAD:refs/heads/develop')
  commit('TEST-77: Add the thing')

  const withoutBase = await run('--dry-run')
  expect(withoutBase.stdout).toContain('up/HEAD is not set')
  expect(withoutBase.stdout).toContain('local-branch:zo/local-branch')

  const withBase = await run('--baseBranch', 'develop', '--dry-run')
  expect(withBase.stdout).toContain(
    'Detected ticket TEST-77 from commits since up/develop',
  )

  const missingBase = await run('--baseBranch', 'nope', '--dry-run')
  expect(missingBase.stdout).toContain('Could not find baseBranch "nope"')
}, 20_000)

it('ignores merge commits when detecting a ticket', async () => {
  setRemoteDefaultBranch()
  git('-C', repo, 'switch', '--quiet', '-c', 'other')
  commit('Unrelated work')
  git('-C', repo, 'switch', '--quiet', 'local-branch')
  commit('TEST-77: Add the thing')
  git('-C', repo, 'merge', '--quiet', '--no-ff', '-m', 'Merge TEST-55', 'other')

  const result = await run('--dry-run')

  expect(result.stdout).toContain('Detected ticket TEST-77')
})

it('offers the branch generated from a detected ticket for deletion', async () => {
  setRemoteDefaultBranch()
  commit('TEST-77: Add the thing')
  git(
    '-C',
    repo,
    'push',
    '--quiet',
    'up',
    'HEAD:refs/heads/zo/TEST-77-local-branch',
  )
  git('-C', repo, 'fetch', '--quiet', 'up')

  // The confirmation prompt cannot be answered without a terminal, so the
  // branch must be found but never deleted.
  const result = await run('delete')

  expect(result.exitCode).toBe(1)
  expect(result.stderr).toContain(
    'Deleting remote branch zo/TEST-77-local-branch must be confirmed',
  )
  expect(result.stdout).not.toContain('$ git push')
  expect(remoteBranches()).toContain('zo/TEST-77-local-branch')
})
