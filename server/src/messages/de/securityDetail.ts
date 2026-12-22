const securityDetail = {
  header: {
    eyebrow: 'SECURITY DETAIL',
    title: 'Schwachstellen-Analyse',
    subtitle: 'Echtzeit-Sicherheitsereignisse und Systemzustand',
    openEvents: '{count, plural, one {# offenes Event} other {# offene Events}}',
    severity: 'Schweregrad: {severity}',
    noIssues: 'Keine offenen Probleme',
    incomplete: 'Prüfung nicht vollständig'
  },
  tabs: {
    events: 'Sicherheitsereignisse',
    logs: 'Audit Logs',
    packages: 'Pakete',
    ports: 'Ports'
  },
  sections: {
    vulnerabilities: 'Schwachstellen',
    securityEvents: 'Sicherheitsereignisse',
    auditLogs: 'Audit Logs',
    packages: 'Pakete',
    ports: 'Ports',
    handbook: 'So funktionieren Scans',
    scanReport: 'Scan-Report'
  },
  emptyStates: {
    events: {
      hint: 'Keine Sicherheitsereignisse',
      detail: 'Der Agent hat keine Sicherheitsprobleme auf diesem System erkannt.'
    },
    logs: {
      hint: 'Keine Audit Logs',
      detail: 'Dieses System hat noch keine Audit-Log-Einträge generiert.'
    },
    packages: {
      hint: 'Keine Pakete gefunden',
      detail: 'Es konnten keine Paketinformationen von diesem System abgerufen werden.'
    },
    ports: {
      hint: 'Keine Ports erkannt',
      detail: 'Es konnten keine offenen Ports auf diesem System erkannt werden.'
    }
  },
  filters: {
    all: 'Alle Ereignisse',
    important: 'Wichtig (Hoch + Mittel)',
    highOnly: 'Nur kritisch (Hoch)',
    hiddenLow: 'unwichtige ausgeblendet',
    noMatch: 'Keine Ereignisse passen zum aktuellen Filter.'
  },
  pagination: {
    loadMore: 'Weitere Ereignisse laden',
    loadingMore: 'Wird geladen...',
    groupCount: '×{count}',
    groupExpand: 'Beispiele anzeigen',
    groupCollapse: 'Einklappen',
  },
  liveScan: {
    running: 'Scan läuft...',
    phase: {
      starting: 'Start',
      running: 'Läuft',
      inventory: 'Pakete',
      integrity: 'Dateien',
      config: 'Konfiguration',
      finalizing: 'Abschluss'
    },
    eta: 'Verbleibend: {seconds}s'
  },
  lastScan: {
    title: 'Letzter Scan',
    performed: 'Durchgeführt {distance}.',
    none: 'Noch kein Scan registriert.',
    nextDue: 'Der Agent scannt alle 30 Minuten. Der nächste Scan läuft gerade oder startet in Kürze.',
    nextIn: 'Der Agent scannt alle 30 Minuten. Nächster Scan in {minutes, plural, one {# Minute} other {# Minuten}}.'
  },
  scanErrors: {
    agent_offline: 'Der Agent ist offline.',
    machine_key_missing: 'Für diese Maschine fehlt der Schlüssel. Bitte den Agent neu installieren.',
    server_starting: 'Der Server startet gerade. Bitte gleich noch einmal versuchen.',
    dispatch_failed: 'Die Anfrage konnte nicht an den Agent gesendet werden.',
    forbidden: 'Dir fehlt die Berechtigung für diesen Scan.',
    notFound: 'Maschine nicht gefunden.'
  },
  scanButton: {
    start: 'Scan jetzt starten',
    starting: 'Scan wird gestartet...',
    disabled: 'Aktiver Scan läuft – bitte auf Abschluss warten.'
  },
  buttons: {
    download: 'Herunterladen',
    cancel: 'Abbrechen',
    close: 'Schließen',
    handbook: 'So funktioniert es',
    refresh: 'Aktualisieren'
  },
  labels: {
    severity: 'Schweregrad',
    timestamp: 'Zeitstempel',
    service: 'Service',
    description: 'Beschreibung',
    port: 'Port',
    protocol: 'Protokoll',
    state: 'Status',
    process: 'Prozess',
    package: 'Paket',
    version: 'Version',
    manager: 'Paketmanager',
    status: 'Status',
    command: 'Befehl',
    pathsScanned: 'Verzeichnisse, die auf CVEs geprüft wurden',
    pathsScannedEmpty: 'Keine Scan-Pfade vom Agent gemeldet.'
  },
  portIdentification: {
    guess: 'Vermutung',
    identified: 'Bekannt',
    guessTooltip: 'Dieser Dienst wurde anhand der Portnummer vermutet – es könnte ein anderer Dienst sein.',
    identifiedTooltip: 'Dies ist ein bekannter, von der IANA zugewiesener Port für diesen Dienst.',
    risk: 'Risiko',
    riskLevel: {
      info: 'Info',
      low: 'Niedrig',
      medium: 'Mittel',
      high: 'Hoch',
      critical: 'Kritisch'
    }
  },
  packageStatus: {
    securityUpdate: 'Sicherheitsupdate',
    updateAvailable: 'Update verfügbar',
    current: 'Aktuell'
  },
  handbook: {
    title: 'So funktionieren Scans',
    sections: {
      fileIntegrity: {
        title: '1. Dateiintegrität',
        description: 'Meldet geänderte und neue Dateien in den Systemverzeichnissen als hoch. Änderungen durch Paketupdates werden erkannt, zusammengefasst und als niedrig gemeldet.',
        descriptionWindows: 'Meldet geänderte und neue Dateien: hosts, Gruppenrichtlinien, geplante Aufgaben (ohne die von Microsoft) und den Autostart-Ordner.',
        paths: 'Überwachte Pfade'
      },
      sshConfig: {
        title: '2. SSH-Konfiguration',
        description: 'Geprüft wird die wirksame Konfiguration (sshd -T).',
        descriptionWindows: 'Unter Windows nicht verfügbar.'
      },
      logins: {
        title: '3. Login-Überwachung',
        description: 'Liest das Journal des SSH-Dienstes, ersatzweise auth.log. Gezählt werden Fehlversuche einer Adresse innerhalb von 15 Minuten. Anmeldungen als root werden als mittel gemeldet.',
        descriptionWindows: 'Liest das Sicherheitsprotokoll (Ereignisse 4625 und 4624). Gezählt werden Fehlversuche einer Adresse innerhalb von 15 Minuten. Anmeldungen als Administrator werden als mittel gemeldet.',
        attemptsMedium: '5 bis 9 Fehlversuche',
        attemptsHigh: '10 bis 49 Fehlversuche',
        attemptsCritical: 'Ab 50 Fehlversuchen'
      },
      cve: {
        title: '4. CVE-Abgleich',
        description: 'Der Server gleicht die Quellpakete mit der OSV-Datenbank (api.osv.dev) ab, täglich und wenn sich Pakete ändern.',
        coverage: 'Unterstützt werden Debian, Ubuntu, Alpine, Rocky Linux und AlmaLinux. Windows-Software wird nicht abgeglichen.'
      },
      scanInterval: {
        title: 'Scan-Intervall',
        description: 'Der Agent scannt alle 30 Minuten, das erste Mal kurz nach dem Verbinden. Anmeldungen überwacht er laufend.'
      }
    }
  },
  packageActions: {
    updateCommand: 'Aktualisierungsbefehl',
    whySecurityUpdate: 'Warum "Security Update"?',
    securityUpdateExplanation: 'Dieses Paket hat laut Paketquelle eine als sicherheitsrelevant markierte Aktualisierung. Der Agent zeigt es, bis die neueste abgesicherte Version installiert ist.',
    afterUpdate: 'Nach dem Update sendet der Agent beim nächsten Sync den neuen Paketstatus.',
    updateManagers: {
      apt: 'Mit apt aktualisieren',
      yum: 'Mit yum aktualisieren',
      dnf: 'Mit dnf aktualisieren',
      pacman: 'Mit pacman aktualisieren',
      choco: 'Mit Chocolatey aktualisieren',
      winget: 'Mit winget aktualisieren',
      windowsUpdate: 'Über Windows Update aktualisieren'
    }
  },
  tooltips: {
    vulnerabilities: 'Installierte Pakete mit bekannten CVEs.',
    fileIntegrity: 'Überwacht kritische Systemdateien auf der Maschine',
    configDrift: 'Prüft, ob Sicherheitskonfigurationen erwartungsgemäß sind',
    authMonitoring: 'Verfolgt verdächtige Authentifizierungsversuche',
    scanInterval: 'Zeigt an, wie häufig Sicherheitsprüfungen durchgeführt werden'
  },
  modals: {
    handbook: {
      title: 'So funktionieren Scans',
      description: 'Der Agent führt automatisierte Sicherheits-Scans und Systemprüfungen durch'
    }
  },
  toasts: {
    scanRunFailed: 'Scan fehlgeschlagen.',
    scanStarted: 'Scan gestartet! Pakete werden gleich aktualisiert.',
    scanCompleted: 'Scan abgeschlossen. Security-Daten werden aktualisiert.',
    scanFailed: 'Scan konnte nicht gestartet werden.',
    connectionError: 'Verbindungsfehler. Bitte erneut versuchen.',
    scanTimeout: 'Scan dauert länger als erwartet. Prüfen Sie die Logs.',
    eventsResolved: 'Security-Events wurden aktualisiert.'
  }
}

export default securityDetail
