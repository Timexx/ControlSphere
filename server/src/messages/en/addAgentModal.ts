const addAgentModal = {
  title: 'Add machine',
  system: 'Operating system',
  steps: {
    linux: {
      open: 'Open a terminal on the new machine, as a user who may use sudo.',
      command: 'Install command for Linux',
    },
    windows: {
      open: 'Open PowerShell as administrator on the new machine.',
      command: 'Install command for Windows',
    },
    run: 'Run this command.',
    appears: 'The machine shows up here by itself.',
  },
  notes: {
    port: 'Port 3000 must be reachable from the new machine.',
    windowsService: 'The agent runs as the Windows service "MaintainerAgent".',
  },
  waiting: 'Waiting for the new machine',
  connected: '{hostname} is connected',
  show: 'Open machine',
}

export default addAgentModal
