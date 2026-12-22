const bulkManagement = {
  loading: 'Lade Bulk Management...',
  header: {
    eyebrow: 'Bulk Management',
    title: 'Jobs & Ausführungen',
    subtitle: 'Erstelle neue Bulk-Jobs, öffne Details und verfolge Ausgaben live.'
  },
  actions: {
    newJob: 'Neuer Bulk Job',
    refresh: 'Aktualisieren'
  },
  dialog: {
    header: {
      eyebrow: 'Bulk Operation',
      title: '{count, plural, one {# Maschine} other {# Maschinen}} ausgewählt',
      subtitle: 'Führe denselben Befehl auf mehreren Hosts aus – wahlweise parallel für maximale Geschwindigkeit oder in kontrollierten Wellen für mehr Sicherheit.',
      editingSubtitle: 'Job bearbeiten & neu starten',
      loadingJobData: 'Job-Daten werden geladen...',
      dryRun: 'Dry Run: {total} {total, plural, one {Ziel} other {Ziele}}{offline, plural, =0 {} other { (# offline)}}'
    },
    closeButton: 'Schließen'
  },
  form: {
    commandLabel: 'Befehl definieren',
    commandHint: 'Dieser Befehl wird auf allen ausgewählten Maschinen ausgeführt',
    commandPlaceholder: 'z.B. apt update && apt upgrade -y',
    strategyLabel: 'Ausführungs-Strategie',
    strategyParallel: '⚡ Parallel – Alle gleichzeitig',
    strategyRolling: '🌊 Rolling – In kontrollierten Wellen',
    strategyTipParallel: '💡 Schnellste Methode, aber höheres Risiko bei fehlerhaften Befehlen',
    strategyTipRolling: '💡 Sicherer Ansatz mit schrittweiser Ausführung und Fehlerüberwachung',
    configLabel: 'Konfigurations-Parameter',
    timeoutLabel: 'Zeitlimit je Maschine (Minuten)',
    timeoutHint: 'Danach wird der Befehl auf der Maschine beendet.',
    concurrencyLabel: 'Max. gleichzeitige Hosts',
    batchSizeLabel: 'Hosts pro Welle',
    batchSizeHint: 'Anzahl der Maschinen, die pro Durchlauf parallel bearbeitet werden',
    waitSecondsLabel: 'Pause (Sekunden)',
    failureToleranceLabel: 'Fehlertoleranz (%)',
    failureToleranceHint: 'Job wird abgebrochen, wenn dieser Prozentsatz fehlschlägt',
    targetSelectionLabel: 'Ziel-Hosts auswählen',
    targetSelectionPrefilledHint: 'Vorbelegte Auswahl basiert auf dem ursprünglichen Job – passe sie nach Bedarf an.',
    targetSelectionGroupHint: 'Zielauswahl wird aus der ursprünglichen Gruppe/Dynamik übernommen; Liste dient als Referenz.',
    noMachinesAvailable: 'Keine Maschinen verfügbar',
    selectAll: 'Alle',
    clearSelection: 'Leeren',
    online: 'Online',
    offline: 'Offline',
    dryRun: 'Dry Run',
    runJob: 'Job ausführen',
    running: 'Wird gestartet...',
    applyAndRun: 'Änderungen anwenden & starten',
    runJobTitle: 'Startet den Job sofort auf den ausgewählten Maschinen mit der gewählten Strategie',
    dryRunTitle: 'Simuliert den Job und zeigt, wie viele Ziele betroffen wären (ohne Ausführung)',
    selectionSummary: '{count} von {total} {total, plural, one {Maschine} other {Maschinen}} ausgewählt',
    cancel: 'Abbrechen'
  },
  jobsList: {
    title: 'Job-Verlauf',
    empty: 'Keine Jobs vorhanden',
    noJobs: 'Noch keine Bulk-Jobs erstellt. Erstelle oben deinen ersten Job.',
    unnamed: 'Unbenannter Job',
    columns: {
      name: 'Job-Name',
      command: 'Befehl',
      mode: 'Modus',
      targets: 'Ziele',
      status: 'Status',
      created: 'Erstellt',
      actions: 'Aktionen'
    },
    statuses: {
      pending: 'Ausstehend',
      running: 'Läuft',
      completed: 'Abgeschlossen',
      failed: 'Fehlgeschlagen',
      aborted: 'Abgebrochen'
    },
    actions: {
      viewDetails: 'Details anzeigen',
      rerun: 'Neu starten',
      abort: 'Abbrechen',
      delete: 'Löschen'
    }
  },
  jobDetail: {
    title: 'Job-Ausführung',
    editAndRun: 'Bearbeiten & starten',
    killSwitch: 'Kill Switch',
    deleteJob: 'Job löschen',
    close: 'Schließen',
    loading: 'Lade Job Details...',
    summary: 'Zusammenfassung',
    executions: 'Ausführungen',
    status: 'Status',
    totalTargets: 'Gesamt-Ziele',
    successful: 'Erfolgreich',
    failed: 'Fehlgeschlagen',
    pending: 'Ausstehend',
    created: 'Erstellt',
    started: 'Gestartet',
    completed: 'Abgeschlossen',
    noExecutions: 'Keine Ausführungen',
    noLogs: 'Noch keine Ausgabe',
    liveOutput: 'Live Output',
    executionStatus: {
      pending: 'Ausstehend',
      running: 'Läuft',
      success: 'Erfolg',
      failed: 'Fehlgeschlagen'
    }
  },
  errors: {
    jobDeleteConfirm: 'Möchten Sie diesen Job wirklich löschen?',
    jobLoadFailed: 'Job konnte nicht geladen werden',
    jobLoadFailedRetry: 'Job konnte nicht geladen werden. Bitte erneut versuchen.',
    deleteFailed: 'Fehler beim Löschen des Jobs'
  }
}

export default bulkManagement
