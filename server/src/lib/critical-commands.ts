/**
 * Recognises commands that need a password confirmation.
 *
 * Used by the browser (to show the dialog) and by the server (to enforce it),
 * so: no imports, no Node APIs.
 *
 * The command line is split into its sub-commands and each one is judged by
 * its first word and arguments. This protects against slips and against
 * skipping the dialog; it is not a sandbox. Someone who may run commands can
 * always hide one (scripts, encodings), which is what roles are for.
 */

export type CriticalReason =
  | 'power'
  | 'recursiveDelete'
  | 'filesystem'
  | 'rawDevice'
  | 'firewall'
  | 'permissions'
  | 'users'
  | 'serviceDisable'
  | 'packageRemoval'
  | 'pipeToShell'

const REASON_TEXT: Record<CriticalReason, string> = {
  power: 'System-Neustart/Herunterfahren',
  recursiveDelete: 'Rekursives Löschen',
  filesystem: 'Dateisystem-Löschung',
  rawDevice: 'Low-Level Disk Operation',
  firewall: 'Firewall-Änderung',
  permissions: 'Berechtigungsänderung',
  users: 'User-Management',
  serviceDisable: 'Service-Deaktivierung',
  packageRemoval: 'Paket-Entfernung',
  pipeToShell: 'Unbekannter Code wird an eine Shell übergeben',
}

const MAX_DEPTH = 5

interface SubCommand {
  words: string[]
  /** Output redirection targets */
  redirects: string[]
  /** Fed by a pipe */
  piped: boolean
}

interface Parsed {
  commands: SubCommand[]
  /** Contents of $(…) and `…` */
  nested: string[]
}

/** Returns the index of the parenthesis closing the one at `open`. */
function closingParen(s: string, open: number): number {
  let depth = 0
  let quote = ''
  for (let i = open; i < s.length; i++) {
    const c = s[i]
    if (quote) {
      if (c === '\\' && quote === '"') i++
      else if (c === quote) quote = ''
    } else if (c === '\\') i++
    else if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return s.length
}

/** `posix`: backslash escapes. Otherwise it is an ordinary character (Windows paths). */
function parse(input: string, posix: boolean): Parsed {
  const commands: SubCommand[] = []
  const nested: string[] = []
  let cur: SubCommand = { words: [], redirects: [], piped: false }
  let word = ''
  let inWord = false
  let quote = ''
  let redirect = false

  const endWord = () => {
    if (!inWord) return
    if (redirect) cur.redirects.push(word)
    else cur.words.push(word)
    word = ''
    inWord = false
    redirect = false
  }
  const endCommand = (piped = false) => {
    endWord()
    redirect = false
    if (cur.words.length || cur.redirects.length) commands.push(cur)
    cur = { words: [], redirects: [], piped }
  }

  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    const next = input[i + 1]

    if (quote === "'") {
      if (c === "'") quote = ''
      else word += c
      continue
    }
    if (posix && c === '\\') {
      if (next === '\n') { i++; continue }
      if (next !== undefined) { word += next; inWord = true; i++ }
      continue
    }
    // Command substitution also works inside double quotes
    if (c === '$' && next === '(') {
      const end = closingParen(input, i + 1)
      nested.push(input.slice(i + 2, end))
      word += '$()'
      inWord = true
      i = end
      continue
    }
    if (posix && c === '`') {
      const end = input.indexOf('`', i + 1)
      const stop = end === -1 ? input.length : end
      nested.push(input.slice(i + 1, stop))
      word += '$()'
      inWord = true
      i = stop
      continue
    }
    if (quote === '"') {
      if (c === '"') quote = ''
      else word += c
      continue
    }
    if (c === '"' || c === "'") { quote = c; inWord = true; continue }
    if (c === ' ' || c === '\t' || c === '\r') { endWord(); continue }
    if (c === '#' && posix && !inWord) {
      while (i + 1 < input.length && input[i + 1] !== '\n') i++
      continue
    }
    if (c === '>') {
      // `2>`: the digit belongs to the operator
      if (inWord && /^\d+$/.test(word)) { word = ''; inWord = false }
      endWord()
      if (next === '>' || next === '|') i++
      if (input[i + 1] === '&') { i++; redirect = false; while (/[\d-]/.test(input[i + 1] ?? '')) i++; continue }
      redirect = true
      continue
    }
    if (c === '&' && next === '>') { endWord(); continue }
    if (c === '|') { if (next === '|') { i++; endCommand() } else { if (next === '&') i++; endCommand(true) } continue }
    if (c === '&') { if (next === '&') i++; endCommand(); continue }
    if (c === ';' || c === '\n' || c === '(' || c === ')') { endCommand(); continue }
    word += c
    inWord = true
  }
  endCommand()
  return { commands, nested }
}

const KEYWORDS = new Set(['{', '}', '!', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until'])

/** Commands that run another command, with those of their options that take a value (case matters). */
const WRAPPERS: Record<string, string[]> = {
  sudo: ['-u', '--user', '-g', '--group', '-h', '--host', '-p', '--prompt', '-C', '-r', '-t', '-D', '-R', '-T', '-U'],
  doas: ['-u', '-C'],
  env: ['-u', '--unset', '-C', '--chdir'],
  nohup: [], setsid: [], command: [], builtin: [], exec: ['-a'], time: ['-f', '-o'], stdbuf: ['-i', '-o', '-e'],
  nice: ['-n', '--adjustment'], ionice: ['-c', '-n', '-p'],
  timeout: ['-s', '--signal', '-k', '--kill-after'],
  watch: ['-n', '--interval'],
  xargs: ['-n', '-I', '-L', '-P', '-d', '-E', '-s', '-a'],
  'systemd-run': ['-u', '--unit', '-p', '--property', '-m', '--machine'],
  start: [], busybox: [],
}

const SHELLS = new Set(['sh', 'bash', 'dash', 'zsh', 'ksh', 'ash', 'fish', 'cmd', 'powershell', 'pwsh', 'su'])
const INTERPRETERS = new Set([...SHELLS, 'python', 'python2', 'python3', 'perl', 'ruby', 'node', 'php', 'iex', 'invoke-expression'])

function baseName(word: string): string {
  const parts = word.split(/[\\/]/)
  return (parts[parts.length - 1] || word).toLowerCase().replace(/\.(exe|cmd|bat|com)$/, '')
}

/** Single-letter option inside a bundle such as -Rf; case-sensitive. */
function hasFlag(args: string[], letters: string): boolean {
  return args.some((a) => /^-[a-zA-Z]+$/.test(a) && [...letters].some((l) => a.slice(1).includes(l)))
}

function firstArg(args: string[]): string | undefined {
  return args.find((a) => !a.startsWith('-'))?.toLowerCase()
}

const HARMLESS_DEVICES = /^\/dev\/(null|zero|full|stdin|stdout|stderr|tty|fd\/.*|pts\/.*|shm\/.*)$/

function judgeWords(input: string[], piped: boolean, depth: number): CriticalReason | null {
  let words = input
  // Peel off keywords, assignments and wrappers such as sudo
  for (let guard = 0; guard < 20 && words.length; guard++) {
    if (KEYWORDS.has(words[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
      words = words.slice(1)
      continue
    }
    const wrapper = baseName(words[0])
    if (!Object.prototype.hasOwnProperty.call(WRAPPERS, wrapper)) break
    const withValue = WRAPPERS[wrapper]
    let i = 1
    while (i < words.length && words[i].startsWith('-')) {
      const takesValue = withValue.includes(words[i])
      if (words[i] === '--') { i++; break }
      i += takesValue ? 2 : 1
    }
    if (wrapper === 'timeout' && i < words.length) i++ // duration
    words = words.slice(i)
  }
  if (!words.length) return null

  const name = baseName(words[0])
  const args = words.slice(1)
  const lower = args.map((a) => a.toLowerCase())
  const has = (...options: string[]) => lower.some((a) => options.includes(a))
  const first = firstArg(args)

  // Shells: look into the command they are given
  if (SHELLS.has(name) || name === 'eval' || name === 'iex' || name === 'invoke-expression') {
    const at = lower.findIndex((a) => /^-[a-z]*c$/.test(a) || a === '/c' || a === '/k' || a === '-command')
    const inner = name === 'eval' || name === 'iex' || name === 'invoke-expression' ? args : at >= 0 ? args.slice(at + 1) : []
    if (inner.length) {
      const reason = depth < MAX_DEPTH ? analyse(inner.join(' '), depth + 1) : 'pipeToShell'
      if (reason) return reason
    }
    if (has('-encodedcommand', '-enc', '-ec')) return 'pipeToShell'
  }
  if (piped && INTERPRETERS.has(name) && !args.some((a) => !a.startsWith('-') || a === '-c' || a === '-e')) {
    return 'pipeToShell'
  }

  switch (name) {
    case 'reboot': case 'shutdown': case 'poweroff': case 'halt': case 'kexec':
    case 'restart-computer': case 'stop-computer':
      return 'power'
    case 'init': case 'telinit':
      return first === '0' || first === '6' ? 'power' : null
    case 'systemctl':
      if (['reboot', 'poweroff', 'halt', 'kexec', 'soft-reboot', 'rescue', 'emergency', 'isolate'].includes(first ?? '')) return 'power'
      return first === 'disable' || first === 'mask' ? 'serviceDisable' : null
    case 'rm':
      return hasFlag(args, 'rR') || has('--recursive') ? 'recursiveDelete' : null
    case 'remove-item': case 'ri':
      return lower.some((a) => /^-r(e|ec|ecu|ecur|ecurs|ecurse)?$/.test(a)) ? 'recursiveDelete' : null
    case 'rd': case 'rmdir': case 'del': case 'erase':
      return has('/s', '-recurse', '-r') ? 'recursiveDelete' : null
    case 'find': {
      if (has('-delete')) return 'recursiveDelete'
      const exec = lower.findIndex((a) => a === '-exec' || a === '-execdir' || a === '-ok' || a === '-okdir')
      if (exec < 0) return null
      return baseName(args[exec + 1] ?? '') === 'rm' ? 'recursiveDelete' : judgeWords(args.slice(exec + 1), false, depth)
    }
    case 'wipefs': case 'shred': case 'format': case 'diskpart': case 'mkswap': case 'blkdiscard':
    case 'format-volume': case 'clear-disk': case 'remove-partition': case 'initialize-disk':
      return 'filesystem'
    case 'dd':
      return lower.some((a) => a.startsWith('if=') || a.startsWith('of=')) ? 'rawDevice' : null
    case 'chmod':
      return (hasFlag(args, 'R') || has('--recursive')) &&
        args.some((a) => /^0?(000|777)$/.test(a) || /^(a|ugo)?[+=](rwx|w)/.test(a))
        ? 'permissions' : null
    case 'chown': case 'chgrp':
      return hasFlag(args, 'R') || has('--recursive') ? 'permissions' : null
    case 'iptables': case 'ip6tables':
      return args.includes('-F') || args.includes('-X') || has('--flush', '--delete-chain') ||
        (args.includes('-P') || has('--policy')) && has('drop', 'reject') ? 'firewall' : null
    case 'nft':
      return has('flush') ? 'firewall' : null
    case 'ufw':
      return first === 'disable' || first === 'reset' ? 'firewall' : null
    case 'firewall-cmd':
      return has('--panic-on') ? 'firewall' : null
    case 'apt': case 'apt-get': case 'aptitude':
      if (first === 'purge') return 'packageRemoval'
      return (first === 'remove' || first === 'autoremove') && has('--purge') ? 'packageRemoval' : null
    case 'dpkg':
      return args.includes('-P') || has('--purge') ? 'packageRemoval' : null
    case 'yum': case 'dnf': case 'zypper':
      return first === 'remove' || first === 'erase' || first === 'rm' ? 'packageRemoval' : null
    case 'userdel': case 'deluser': case 'remove-localuser':
      return 'users'
    case 'passwd':
      return first === 'root' ? 'users' : null
    case 'usermod':
      return (hasFlag(args, 'L') || has('--lock')) && has('root') ? 'users' : null
    default:
      return name === 'mkfs' || name.startsWith('mkfs.') ? 'filesystem' : null
  }
}

function analyse(command: string, depth: number): CriticalReason | null {
  for (const posix of [true, false]) {
    const { commands, nested } = parse(command, posix)
    for (const cmd of commands) {
      const reason = judgeWords(cmd.words, cmd.piped, depth)
      if (reason) return reason
      if (cmd.redirects.some((r) => /^\/dev\//.test(r) && !HARMLESS_DEVICES.test(r))) return 'rawDevice'
    }
    for (const inner of nested) {
      if (depth >= MAX_DEPTH) return 'pipeToShell'
      const reason = analyse(inner, depth + 1)
      if (reason) return reason
    }
  }
  return null
}

/** Why the command is critical, or null if it is not. */
export function criticalReason(command: string): CriticalReason | null {
  return analyse(command, 0)
}

export function isCriticalCommand(command: string): boolean {
  return criticalReason(command) !== null
}

/** Reason as display text (moves to i18n with UI-12). */
export function getCriticalReason(command: string): string {
  const reason = criticalReason(command)
  return reason ? REASON_TEXT[reason] : 'Kritischer Systembefehl'
}
