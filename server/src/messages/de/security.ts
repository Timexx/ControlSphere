const security = {
  severity: {
    critical: 'kritisch',
    high: 'hoch',
    medium: 'mittel',
    low: 'niedrig',
    info: 'Hinweis',
    unknown: 'unbekannt'
  },
  page: {
    loading: 'Der Sicherheitsstatus wird geladen',
    failed: 'Der Sicherheitsstatus konnte nicht geladen werden.',
    empty: 'Noch keine Maschinen',
    stale: 'Die Zahlen sind gerade nicht aktuell.',
    retry: 'Erneut versuchen'
  },
  headline: {
    kernel: 'Fast alles hängt am Kernel.',
    kernelShare: 'Er verursacht {count, number} von {total, number} kritischen Lücken.',
    kernelShareAtLeast: 'Er verursacht mindestens {count, number} von {total, number} kritischen Lücken.',
    critical: '{count, plural, one {# kritische Lücke} other {# kritische Lücken}} auf {machines, plural, one {# Maschine} other {# Maschinen}}.',
    criticalOnly: '{count, plural, one {# kritische Lücke ist offen.} other {# kritische Lücken sind offen.}}',
    criticalMachines: '{count, plural, one {# Maschine hat kritische Lücken.} other {# Maschinen haben kritische Lücken.}}',
    high: '{count, plural, one {# hohe Lücke ist offen.} other {# hohe Lücken sind offen.}}',
    noCritical: 'Keine kritische Lücke wartet auf ein Update.',
    findings: '{count, plural, one {# Maschine hat offene Befunde.} other {# Maschinen haben offene Befunde.}}',
    noGaps: 'Keine kritische oder hohe Lücke wartet auf ein Update.',
    calm: 'Keine kritische oder hohe Lücke offen.',
    clean: 'Alles Geprüfte ist in Ordnung.',
    noneChecked: 'Noch ist keine Maschine vollständig geprüft.',
    unknown: 'Wie viele Lücken offen sind, ist gerade unbekannt.',
    unchecked: '{count, plural, one {# Maschine ist nicht vollständig geprüft.} other {# Maschinen sind nicht vollständig geprüft.}}'
  },
  dots: {
    label: '{count, plural, one {# kritische Lücke} other {# kritische Lücken}}, jeder Punkt ist eine',
    kernel: '{count, number} im Linux-Kernel',
    kernelAtLeast: 'mindestens {count, number} im Linux-Kernel',
    other: '{count, number} in anderen Quellen',
    explanation: 'Jeder Punkt ist eine kritische Lücke, die ein Update schließt.'
  },
  sources: {
    title: 'Was am meisten bringt',
    loading: 'Die Quellen werden geladen',
    failed: 'Die Quellen konnten nicht geladen werden.',
    none: 'Für keine bekannte Lücke wartet gerade ein Update.',
    noneWithSeverity: 'Keine Lücke mit diesem Schweregrad wartet auf ein Update.',
    filter: {
      label: 'Schweregrad',
      critical: 'Kritisch',
      high: 'Mit hoch',
      all: 'Alle'
    },
    critical: '{count, number} kritisch',
    high: '{count, number} hoch',
    other: '{count, number} weitere',
    affected: '{count, plural, one {Betrifft # Maschine:} other {Betrifft # Maschinen:}}',
    unknownMachine: 'Unbekannte Maschine',
    more: 'Weitere anzeigen ({count})',
    counting: 'Jede Lücke zählt je Quelle einmal, egal auf wie vielen Maschinen.',
    unfixed: '{count, plural, one {# weitere Lücke hat noch kein Update. Daran lässt sich gerade nichts tun.} other {# weitere Lücken haben noch kein Update. Daran lässt sich gerade nichts tun.}}',
    updateMany: 'Mehrere Maschinen aktualisieren'
  },
  findings: {
    title: 'Offene Befunde',
    failed: 'Die Befunde konnten nicht geladen werden.',
    machines: 'Betroffene Maschinen',
    showAll: 'Alle {count, number} anzeigen'
  },
  machines: {
    title: 'Maschinen',
    status: {
      good: 'In Ordnung',
      warn: 'Achtung',
      critical: 'Kritisch',
      unknown: 'Nicht vollständig geprüft'
    },
    securityUpdates: '{count, plural, one {# Sicherheitsupdate} other {# Sicherheitsupdates}}',
    openFindings: '{count, plural, one {# offener Befund} other {# offene Befunde}}',
    online: 'Online',
    offline: 'Offline, gerade nicht geprüft',
    lastScan: 'Letzter Scan {time}',
    noScan: 'Noch kein Scan empfangen',
    showAll: 'Alle {count, number} anzeigen'
  },
  coverage: {
    title: 'Abdeckung',
    machine: 'Maschine',
    columns: {
      packages: 'Pakete',
      integrity: 'Dateien',
      config: 'SSH',
      logins: 'Logins',
      vulnerabilities: 'CVE'
    },
    state: {
      ok: 'In Ordnung',
      finding: 'Befund',
      offline: 'Offline, nicht geprüft',
      inactive: 'Nicht geprüft',
      error: 'Prüfung fehlgeschlagen',
      stale: 'Ergebnis veraltet',
      unknown: 'Unbekannt'
    },
    open: 'Befund bei {check} auf {machine} öffnen',
    showAll: 'Alle {count, number} anzeigen',
    legend: 'Ein Strich heißt nicht geprüft, nicht etwa sicher. Die Uhr steht für ein veraltetes Ergebnis, das Kreuz für eine fehlgeschlagene Prüfung.'
  },
  database: {
    title: 'Schwachstellen-Datenbank',
    stateFailed: 'Der Stand des Abgleichs ist nicht abrufbar.',
    lastSync: 'Letzter Abgleich',
    entries: 'Einträge',
    unknown: 'unbekannt',
    running: 'Abgleich läuft',
    progress: '{done, number} von {total, number} Einträgen',
    lastError: 'Fehler beim Abgleich: {error}',
    automatic: 'Läuft täglich und wenn sich Pakete ändern. Du kannst ihn auch sofort starten.',
    automaticOnly: 'Läuft täglich und wenn sich Pakete ändern. Sofort starten können ihn nur Admins.',
    start: 'Jetzt abgleichen',
    showList: 'CVE-Liste ansehen',
    how: 'So funktioniert der Abgleich',
    started: 'Abgleich gestartet',
    alreadyRunning: 'Ein Abgleich läuft bereits',
    forbidden: 'Nur Admins können den Abgleich starten.',
    serverStarting: 'Der Server startet noch. Versuch es gleich erneut.',
    startFailed: 'Der Abgleich konnte nicht gestartet werden.'
  },
  list: {
    title: 'CVEs auf deinen Maschinen',
    description: 'Die schwersten zuerst.',
    search: 'Nach ID oder Beschreibung suchen',
    severity: 'Schweregrad',
    allSeverities: 'Alle Schweregrade',
    shown: '{shown, number} von {total, number}',
    machines: '{count, plural, one {# Maschine} other {# Maschinen}}',
    fixable: 'Update verfügbar',
    notFixable: 'Noch kein Update',
    published: 'Veröffentlicht am {date}',
    empty: 'Noch keine CVEs gefunden.',
    noMatch: 'Keine CVEs passen zu deinen Filtern.'
  },
  info: {
    title: 'So funktioniert der Abgleich',
    source: 'Der Server fragt die Quellpakete deiner Maschinen bei der OSV-Datenbank (Open Source Vulnerabilities) ab.',
    systems: 'Unterstützt werden Debian, Ubuntu, Alpine, Rocky Linux und AlmaLinux. Windows-Software wird nicht abgeglichen.',
    when: 'Abgeglichen wird täglich, wenn sich die Pakete einer Maschine ändern und auf Knopfdruck.',
    counting: 'Die Zahlen je Schweregrad enthalten nur, was ein Update beheben kann. CVEs ohne Update werden getrennt genannt.',
    limits: 'Der Abgleich kann Lücken übersehen.'
  }
}

export default security
