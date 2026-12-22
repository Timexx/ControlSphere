const securityChecks = {
  title: 'Sicherheitsprüfungen',
  names: {
    packages: 'Paketliste',
    integrity: 'Dateiintegrität',
    config: 'SSH-Konfiguration',
    logins: 'Login-Überwachung',
    vulnerabilities: 'CVE-Abgleich'
  },
  status: {
    ok: 'Aktiv',
    unavailable: 'Prüfung nicht aktiv',
    error: 'Prüfung fehlgeschlagen',
    stale: 'Veraltet',
    unknown: 'Noch kein Ergebnis'
  },
  updateAgent: 'Agent aktualisieren',
  reason: {
    unsupportedSystem: 'CVE-Abdeckung für dieses System nicht verfügbar',
    unsupportedWindows: 'CVE-Abdeckung für Windows-Software nicht verfügbar',
    agentOutdated: 'Der Agent ist zu alt für den CVE-Abgleich',
    kernelNotCovered: 'Der Kernel des Raspberry Pi wird nicht abgedeckt'
  },
  agent: {
    baselineCreated: 'Ausgangsstand erfasst, Änderungen werden ab jetzt gemeldet',
    noSshServer: 'Kein SSH-Server installiert',
    noLoginLog: 'Weder Journal noch Protokolldatei gefunden',
    noPackageManager: 'Kein unterstützter Paketmanager',
    notOnWindows: 'Unter Windows nicht verfügbar',
    starting: 'Startet gerade'
  },
  inactive: '{count, plural, one {# Prüfung nicht aktiv} other {# Prüfungen nicht aktiv}}'
}

export default securityChecks
