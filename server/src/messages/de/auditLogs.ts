const auditLogs = {
  header: {
    title: 'Audit Logs',
    subtitle: 'Systemweite Ereignisse und kritische Aktionen im Überblick'
  },
  buttons: {
    refresh: 'Aktualisieren',
    refreshing: 'Wird aktualisiert...',
    export: 'CSV Export'
  },
  stats: {
    total: 'Gesamt',
    info: 'Info',
    warnings: 'Warnungen',
    critical: 'Kritisch'
  },
  filterSection: {
    title: 'Filter & Suche',
    showMore: 'Mehr Filter',
    showLess: 'Weniger'
  },
  searchPlaceholder: 'Suche nach Action, Event Type, Benutzer, Machine, Details...',
  filterLabels: {
    severity: 'Schweregrad',
    action: 'Aktion',
    from: 'Von Datum',
    to: 'Bis Datum',
    all: 'Alle'
  },
  activeFilters: 'Aktive Filter:',
  filterTags: {
    severity: 'Schweregrad:',
    action: 'Aktion:',
    from: 'Von:',
    to: 'Bis:'
  },
  loading: 'Lade Audit Logs...',
  empty: {
    title: 'Keine Audit Logs gefunden',
    subtitle: 'Passe deine Filter an oder warte auf neue Ereignisse'
  },
  details: {
    title: 'Audit Log Details',
    code: 'Ausgeführter Code',
    id: 'ID',
    action: 'Aktion',
    eventType: 'Event Type',
    severity: 'Schweregrad',
    timestamp: 'Zeitstempel',
    user: 'Benutzer',
    machine: 'Machine',
    details: 'Details'
  },
  actions: {
    LOGIN: 'Anmeldung',
    LOGIN_FAILED: 'Anmeldung fehlgeschlagen',
    STEP_UP_FAILED: 'Passwortbestätigung fehlgeschlagen',
    STEP_UP_REQUIRED: 'Aktion ohne Passwortbestätigung abgelehnt',
    COMMAND_EXEC: 'Befehlsausführung',
    COMMAND_START: 'Befehl gestartet',
    COMMAND_END: 'Befehl beendet',
    SHELL_OPEN: 'Shell geöffnet',
    SHELL_CLOSE: 'Shell geschlossen',
    AGENT_EVENT: 'Agent-Ereignis',
    SESSION_CREATED: 'Sitzung erstellt',
    SESSION_ENDED: 'Sitzung beendet',
    RATE_LIMIT_EXCEEDED: 'Rate Limit überschritten',
    REPLAY_DETECTED: 'Replay erkannt',
    HMAC_FAILED: 'HMAC-Validierung fehlgeschlagen',
    BULK_PAGE_ACCESS: 'Bulk-Seite aufgerufen',
    BULK_JOB_CREATED: 'Bulk-Job erstellt',
    SECURITY_SCAN_TRIGGERED: 'Security-Scan ausgelöst',
    USER_CREATED: 'Benutzer erstellt',
    USER_UPDATED: 'Benutzer aktualisiert',
    USER_DELETED: 'Benutzer gelöscht',
    USER_DEACTIVATED: 'Benutzer deaktiviert',
    USER_ACTIVATED: 'Benutzer aktiviert',
    USER_ROLE_CHANGED: 'Benutzerrolle geändert',
    USER_PASSWORD_RESET: 'Passwort zurückgesetzt',
    USER_MACHINE_ACCESS_UPDATED: 'Maschinenzugriff aktualisiert',
    USER_LOGIN_BLOCKED: 'Anmeldung blockiert',
    MACHINE_ACCESS_DENIED: 'Maschinenzugriff verweigert',
  },
  severity: {
    info: 'Info',
    warn: 'Warnung',
    critical: 'Kritisch'
  }
}

export default auditLogs
