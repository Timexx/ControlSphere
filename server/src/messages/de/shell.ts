const shell = {
  home: 'ControlSphere, zur Übersicht',
  machineTitle: 'Maschine',
  nav: {
    label: 'Hauptnavigation',
    overview: 'Übersicht',
    security: 'Sicherheit',
    commands: 'Befehle',
    audit: 'Protokoll',
    system: 'System',
    criticalNotice: 'kritische Lücken vorhanden',
    updateNotice: 'Update verfügbar',
  },
  search: {
    button: 'Suchen oder Befehl eingeben',
    ctrlKey: 'Strg K',
  },
  approval: {
    label: 'Freigabe',
    end: 'Freigabe beenden',
    endLabel: 'Freigabe noch {time}, beenden',
  },
  menu: {
    title: 'Benutzermenü',
    openFor: 'Benutzermenü, angemeldet als {name}',
    unknownUser: 'Name unbekannt',
    language: 'Sprache',
    languageFailed: 'Die Sprache konnte nicht geändert werden.',
    addMachine: 'Maschine hinzufügen',
    logout: 'Abmelden',
    logoutFailed: 'Abmelden hat nicht geklappt. Versuch es noch einmal.',
  },
  roles: {
    admin: 'Administrator',
    user: 'Benutzer',
    viewer: 'Nur ansehen',
  },
  session: {
    remaining: 'Sitzung endet in',
    minutes: '{count, plural, one {# Minute} other {# Minuten}}',
    unknown: 'Unbekannt',
    extend: 'Verlängern',
    extendFailed: 'Die Sitzung konnte nicht verlängert werden.',
  },
  appearance: {
    label: 'Darstellung',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',
  },
  palette: {
    title: 'Suche und Befehle',
    results: 'Treffer',
    terminal: 'Terminal auf {name}',
    action: 'Aktion',
    page: 'Seite',
    offline: 'offline',
    loading: 'Maschinen werden geladen …',
    machinesFailed: 'Die Maschinen konnten nicht geladen werden.',
    empty: 'Kein Treffer. Versuch es mit einem Maschinennamen oder „Terminal“.',
  },
  aside: {
    close: 'Schließen',
  },
  connection: {
    lost: 'Die Verbindung zum Server ist weg.',
    lostHint: 'Die Anzeige aktualisiert sich gerade nicht. Die Verbindung wird neu aufgebaut.',
  },
  expiry: {
    title: 'Sitzung läuft ab',
    description: 'Gleich wirst du automatisch abgemeldet.',
    seconds: 'Noch {seconds, plural, one {# Sekunde} other {# Sekunden}}',
  },
}

export default shell
