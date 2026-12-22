const security = {
  severity: {
    critical: 'Kritisch',
    high: 'Hoch',
    medium: 'Mittel',
    low: 'Niedrig',
    unknown: 'Unbekannt'
  },
  header: {
    eyebrow: 'Security Center',
    title: 'Security Übersicht',
    subtitle: 'Status, Events und letzte Scans je Agent.'
  },
  badges: {
    systems: '{count, plural, one {# System} other {# Systeme}}',
    stable: '{count, plural, one {# stabil} other {# stabil}}',
    unchecked: '{count} nicht vollständig geprüft',
    open: '{count, plural, one {# offen} other {# offen}}'
  },
  states: {
    loading: 'Lade Sicherheitsstatus...',
    empty: 'Keine Systeme gefunden.'
  },
  cveSync: {
    eyebrow: 'Schwachstellen',
    title: 'CVE-Abgleich',
    subtitle: 'Vergleicht die installierten Pakete mit der OSV-Datenbank.',
    automatic: 'Automatisch: täglich und wenn sich Pakete ändern.',
    manual: 'Manuell: Admins starten den Abgleich sofort.',
    beta: 'Beta-Phase: Das System befindet sich noch in der Entwicklung und kann möglicherweise einige Sicherheitslücken übersehen.',
    button: 'Jetzt abgleichen',
    buttonLoading: 'Wird gestartet...',
    lastSync: 'Letzter Abgleich',
    stateUnknown: 'unbekannt',
    running: 'Abgleich läuft...',
    progress: '{done, number} von {total, number} Einträgen',
    status: {
      started: 'Abgleich gestartet.',
      alreadyRunning: 'Ein Abgleich läuft bereits.',
      forbidden: 'Nur Admins können den Abgleich starten.',
      failed: 'Der Abgleich konnte nicht gestartet werden.'
    },
    viewMirror: 'CVE-Liste ansehen',
    infoButton: 'So funktioniert der CVE-Abgleich'
  },
  cveInfoDialog: {
    title: 'So funktioniert der CVE-Abgleich',
    subtitle: 'Datenquelle und Abdeckung',
    source: {
      title: 'Datenquelle',
      description: 'Der Server fragt die Quellpakete deiner Maschinen bei der OSV-Datenbank (Open Source Vulnerabilities) ab.',
      api: {
        label: 'OSV API'
      }
    },
    ecosystems: {
      title: 'Unterstützte Systeme',
      windows: 'Windows-Software wird nicht abgeglichen.'
    },
    updateCycle: {
      title: 'Wann wird abgeglichen?',
      description: 'Täglich, wenn sich die Pakete einer Maschine ändern und auf Knopfdruck.'
    },
    note: {
      title: 'Hinweis:',
      description: 'Die Zähler je Schweregrad enthalten nur, was ein Update beheben kann. CVEs ohne verfügbaren Fix werden getrennt aufgeführt.'
    }
  },
  cveDialog: {
    title: 'CVEs auf deinen Maschinen',
    subtitle: 'Die schwersten zuerst.',
    loading: 'Lade CVEs...',
    empty: 'Noch keine CVEs gefunden.',
    searchPlaceholder: 'Suche nach ID oder Beschreibung',
    filterSeverity: 'Schweregrad',
    filterAll: 'Alle',
    noResults: 'Keine CVEs passen zu deinen Filtern.',
    machines: 'Maschinen:',
    fixable: 'Update verfügbar:',
    yes: 'Ja',
    no: 'Nein',
    loadMore: 'Mehr laden'
  },
  cards: {
    status: {
      good: 'Sicher',
      warn: 'Achtung',
      critical: 'Kritisch',
      unknown: 'Nicht vollständig geprüft'
    },
    agent: 'Agent:',
    events: 'Events: {count}',
    lastScan: 'Letzter Scan {distance}',
    noScan: 'Kein Scan empfangen'
  }
}

export default security
