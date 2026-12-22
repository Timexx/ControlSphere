const COMMANDS: Partial<Record<string, (name: string) => string>> = {
  apt: (name) => `sudo apt-get update && sudo apt-get install --only-upgrade ${name}`,
  yum: (name) => `sudo yum update ${name}`,
  dnf: (name) => `sudo dnf upgrade ${name}`,
  pacman: (name) => `sudo pacman -Syu ${name}`,
  choco: (name) => `choco upgrade ${name} -y`,
  chocolatey: (name) => `choco upgrade ${name} -y`,
  winget: (name) => `winget upgrade ${name}`,
}

/** Names come from the machine and end up in a shell: only plain ones get a command. */
export function updateCommand(manager: string | null, name: string): string | null {
  const command = COMMANDS[manager?.toLowerCase() ?? '']
  return command && /^[A-Za-z0-9][A-Za-z0-9+._:-]*$/.test(name) ? command(name) : null
}
