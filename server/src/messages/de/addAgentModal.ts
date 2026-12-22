const addAgentModal = {
  title: 'Maschine hinzufügen',
  system: 'Betriebssystem',
  steps: {
    linux: {
      open: 'Öffne auf der neuen Maschine ein Terminal, mit einem Benutzer, der sudo darf.',
      command: 'Installationsbefehl für Linux',
    },
    windows: {
      open: 'Öffne auf der neuen Maschine PowerShell als Administrator.',
      command: 'Installationsbefehl für Windows',
    },
    run: 'Führe diesen Befehl aus.',
    appears: 'Die Maschine erscheint hier von selbst.',
  },
  notes: {
    port: 'Port 3000 muss von der neuen Maschine aus erreichbar sein.',
    windowsService: 'Der Agent läuft als Windows-Dienst „MaintainerAgent“.',
  },
  waiting: 'Wartet auf die neue Maschine',
  connected: '{hostname} ist verbunden',
  show: 'Maschine öffnen',
}

export default addAgentModal
