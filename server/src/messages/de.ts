const messages = {
  login: {
    loading: {
      title: 'Initialisierung',
      subtitle: 'System-Handshake läuft...',
    },
    errors: {
      statusCheck: 'Systemstatus konnte nicht geprüft werden',
      passwordMismatch: 'Passwörter stimmen nicht überein',
      setupFailed: 'Setup fehlgeschlagen',
      loginFailed: 'Anmeldung fehlgeschlagen',
      tooManyAttempts: 'Zu viele Versuche. Bitte in {seconds} Sekunden erneut versuchen.',
    },
    titles: {
      primary: {
        login: 'Anmelden',
        setup: 'Erstkonfiguration',
      },
      form: {
        login: 'Anmelden',
        setup: 'Benutzer erstellen',
      },
    },
    subtitles: {
      login: 'Gib deine Zugangsdaten ein.',
      setup: 'Erstelle einen Benutzer für das System.',
    },
    labels: {
      username: 'Benutzername',
      password: 'Passwort',
      confirmPassword: 'Passwort bestätigen',
    },
    placeholders: {
      username: 'Benutzername',
      password: '••••••••',
      confirmPassword: 'Passwort bestätigen',
    },
    buttons: {
      submitting: {
        login: 'Anmeldung...',
        setup: 'Zugang wird erstellt...',
      },
      submit: {
        login: 'Anmelden',
        setup: 'Zugang erstellen',
      },
    },
  },
  languageSetup: {
    eyebrow: 'Sprachwahl',
    title: 'Bevorzugte Sprache auswählen',
    subtitle: 'Wähle deine Sprache für ControlSphere. Diese Einstellung gilt für alle Geräte und Logins.',
    errors: {
      saveFailed: 'Sprache konnte nicht aktualisiert werden.',
    },
    languages: {
      de: {
        tagline: 'Deutsche Oberfläche',
        title: 'Deutsch',
        description: 'Klar strukturierte deutsche Oberfläche für Teams im DACH-Raum.',
        flag: '🇩🇪',
      },
      en: {
        tagline: 'Englische Oberfläche',
        title: 'English',
        description: 'Englische UI für globale Teams und gemeinsame Operationen.',
        flag: '🇺🇸',
      },
    },
    cta: {
      active: 'Aktive Sprache',
      switch: 'Sprache wechseln',
      select: 'Sprache verwenden',
    },
    saving: 'Einstellung wird gespeichert...',
    footnote: 'Du kannst dies später im Profil ändern.',
  },
  severity: {
    critical: 'Kritisch',
    high: 'Hoch',
    medium: 'Mittel',
    low: 'Niedrig'
  },
  appShell: {
    nav: {
      dashboard: 'System Übersicht',
      bulk: 'Bulk Management',
      security: 'Security',
      secure: 'Sicher',
      audit: 'Audit Logs',
      settings: 'Einstellungen',
      users: 'Benutzerverwaltung',
    },
    actions: {
      toggleNav: 'Navigation umschalten',
      addAgent: 'Agent',
      language: {
        title: 'Sprache',
        label: 'Deutsch',
        loading: 'Sprache wird geändert...',
      },
      refresh: {
        title: 'Session verlängern',
        subtitle: 'Verlängert die Login-Session um 30 Minuten',
      },
      logout: {
        title: 'Abmelden',
        label: 'Abmelden',
        loading: 'Abmelden...',
      },
    },
    sessionExpiry: {
      title: 'Session läuft ab',
      description: 'Deine Session läuft in weniger als einer Minute ab. Du wirst automatisch abgemeldet.',
      cancel: 'Abbrechen',
      extend: 'Session verlängern',
      extending: 'Verlängern...',
    },
  },
  machine: {
    loading: {
      sync: 'Node-Status wird synchronisiert...'
    },
    shared: {
      noData: 'Keine Daten'
    },
    header: {
      eyebrow: 'Node Control',
      securityLink: 'Zu Security Events',
      securityBadge: '{count, plural, one {# Event} other {# Events}}'
    },
    status: {
      title: 'Status',
      lastSeen: 'Zuletzt gesehen',
      added: 'Hinzugefügt',
      connection: 'Verbindung',
      connected: 'Verbunden',
      disconnected: 'Getrennt',
      online: 'Online',
      offline: 'Offline',
      live: 'Live verbunden',
      agentVersion: 'Agent-Version',
      agentVersionUnknown: 'unbekannt (Neuinstallation nötig)',
      agentOutdated: '{version} – veraltet (aktuell: {latest})'
    },
    system: {
      title: 'System Information',
      os: 'OS',
      kernel: 'Kernel',
      hostname: 'Hostname',
      ip: 'IP Adresse'
    },
    actions: {
      title: 'Schnellaktionen',
      openTerminal: 'Terminal öffnen',
      systemUpdate: 'System Update',
      agentUpdate: 'Agent Update',
      reboot: 'Neustart',
      refresh: 'Aktualisieren',
      executing: 'Ausführung: {command}',
      delete: {
        title: 'Machine löschen',
        label: 'Entfernen'
      }
    },
    systemUpdateDialog: {
      title: 'System Update',
      auth: {
        title: 'Sicherheitsbestätigung',
        passwordPlaceholder: 'Passwort eingeben',
        errorEmpty: 'Bitte Passwort eingeben',
        errorWrong: 'Falsches Passwort',
        errorConnection: 'Verbindungsfehler. Bitte erneut versuchen.',
        cancel: 'Abbrechen',
        confirm: 'Bestätigen',
        confirming: 'Prüfe...',
      },
      statusSecurity: 'Security',
      statusUpdate: 'Update',
      badgeSecurity: '{count} Security',
      badgeUpdates: '{count} Updates',
      updateAllBtn: 'Alle {count} aktualisieren',
      updateAllLabel: 'Alle {count} Pakete aktualisieren',
      refreshList: 'Liste aktualisieren',
      searchPlaceholder: 'Pakete suchen...',
      packageCount: '{total} Updates verfügbar',
      packageCountFiltered: '{filtered} von {total} Updates',
      loading: 'Lade Pakete...',
      noUpdates: 'Keine Updates verfügbar',
      noResults: 'Keine Pakete gefunden',
      updateBtn: 'Update',
      infoText: 'Diese Liste spiegelt den letzten Security-Scan wider. Neue Updates werden erst nach einem neuen Scan angezeigt.',
      lastScan: 'Letzter Scan:',
      scanNowBtn: 'Jetzt scannen',
      scanNowTitle: 'Neuen Security-Scan starten',
      outputTitle: 'Ausgabe',
      placeholderTitle: 'Noch nichts gestartet',
      placeholderHint: 'Klicke bei einem Paket auf „Update“ oder aktualisiere alle auf einmal.',
      unattended: 'Läuft ohne Rückfragen. Geänderte Konfigurationsdateien bleiben erhalten.',
      scanAfterUpdate: 'Update beendet, die Paketliste wird mit einem neuen Scan aktualisiert …',
      loadFailed: 'Die Paketliste konnte nicht geladen werden.',
      toastTitle: 'Security-Scan gestartet',
      toastDesc: 'Der Agent führt jetzt einen neuen Scan durch. Die Paketliste wird nach Abschluss aktualisiert.',
    },
    metrics: {
      title: 'Live Metriken',
      cpu: 'CPU Nutzung',
      ram: 'RAM Nutzung',
      disk: 'Disk Nutzung',
      uptime: 'Betriebszeit'
    },
    analytics: {
      eyebrow: 'Historische Analysen',
      title: 'Forecasting & Trends (deterministisch)',
      subtitle: 'SMA-Glättung, lineare Regression und Rates-of-Change für CPU / RAM / Disk. Kein Blackbox-AI, nur nachvollziehbare Mathematik.',
      badge: 'Gewichtete Regression | adaptives SMA | Bollinger | R²',
      refresh: 'Aktualisieren',
      loading: 'Lädt...',
      processing: 'Berechne Zeitreihen...',
      tooFew: 'Noch zu wenige Datenpunkte im gewählten Zeitraum.',
      series: {
        cpu: 'CPU',
        ram: 'RAM',
        disk: 'Disk'
      },
      smoothing: 'SMA-Glättung (gleitender Mittelwert, k={window})',
      smoothingHint: 'Glättet Ausreißer und zeigt den Mitteltrend (k = Fenstergröße).',
      tiles: {
        disk: {
          title: 'Disk Forecast',
          fullIn: 'Voll in {time}',
          noLimit: 'Kein absehbarer Grenzwert',
          eta: 'ETA {time}',
          trend: 'Trend: {trend}',
          fillTrend: 'Fülltrend aktiv',
          fullAt: 'Voll {time}',
          trendLabel: 'Trend: {trend}'
        },
        ramLeak: {
          title: 'RAM Leak Watch',
          noData: 'Zu wenige Daten'
        },
        cpu: {
          title: 'CPU Headroom',
          ninetyIn: '90% in {time}',
          headroom: 'Genügend Puffer',
          eta: 'ETA {time}',
          stable: 'Trend stabil'
        },
        dynamics: {
          title: 'System-Überblick',
          cpuLine: 'CPU: {arrow} Ø {avg}%',
          ramLine: 'RAM: {arrow} Ø {avg}%',
          diskLine: 'Disk: {arrow} Ø {avg}%',
        },
        trend: {
          rising: '↑ steigend',
          falling: '↓ fallend',
          stable: '→ stabil'
        },
        insufficientData: 'Wenige Daten — Prognose unsicher',
        provision: {
          cpu: 'CPU Provisioning',
          ram: 'RAM Provisioning',
          disk: 'Disk Outlook',
          leak: 'Leak-Tendenz'
        }
      },
      error: 'Analytics konnten nicht geladen werden',
      trend: {
        flat: 'flach'
      },
      statuses: {
        noData: 'Keine Daten',
        underprovisioned: 'Unterversorgt',
        overprovisioned: 'Überversorgt',
        balanced: 'Ausbalanciert'
      },
      load: {
        high: 'Spitzen ~{peak}% — Reserve ~{headroom}% (knapp)',
        low: 'Spitzen ~{peak}% — ungenutzt ~{unused}%',
        balanced: 'Spitzen ~{peak}% — Reserve ~{headroom}%'
      },
      time: {
        decadeOrMore: '>10 Jahre',
        years: '{value} Jahre',
        days: '{value} Tage',
        hours: '{value} Std',
        minutes: '{value} Min'
      },
      downsample: {
        compacted: 'Downsample x{bucket} ({raw} Rohpunkte)',
        raw: '{raw} Rohpunkte'
      },
      confidence: {
        label: 'Konfidenz',
        high: 'Hoch (R²≥0.7)',
        medium: 'Mittel (R²≥0.35)',
        low: 'Niedrig (R²<0.35)'
      },
      healthScore: {
        label: 'System-Gesundheit',
        badge: 'Score {score}%',
        ok: 'Stabil',
        warn: 'Unter Last',
        critical: 'Kritisch'
      },
      bollinger: 'Bollinger-Band (±2σ)',
      trendLine: 'Trendlinie'
    },
    notes: {
      saved: 'Gespeichert {time}'
    },
    errors: {
      agentUpdate: 'Fehler beim Agent-Update',
      deleteMachine: 'Fehler beim Löschen der Machine',
      saveNotes: 'Fehler beim Speichern der Notizen',
      addLink: 'Fehler beim Speichern des Links',
      linkValidation: 'Bitte Titel und URL angeben',
      deleteLink: 'Fehler beim Löschen des Links'
    },
    notesPanel: {
      title: 'Dokumentation & Notizen',
      summary: '{notes, plural, one {Notizen} other {Notizen}} • {links} Links',
      unsaved: 'Nicht gespeichert',
      notesTitle: 'Team-Notizen',
      placeholder: 'Dokumentiere Runbooks, Recovery-Prozeduren, Wartungsfenster, verantwortliche Teams...',
      save: 'Speichern',
      saving: 'Speichern...',
      links: {
        title: 'Quick Links',
        count: '{count, plural, one {# Link} other {# Links}}',
        titlePlaceholder: 'Titel',
        urlPlaceholder: 'https://...',
        descriptionPlaceholder: 'Beschreibung (optional)',
        add: 'Hinzufügen',
        saving: 'Speichern...',
        empty: 'Noch keine Links vorhanden',
        remove: 'Link entfernen'
      }
    },
    security: {
      title: 'Security Center',
      open: '{count, plural, one {# Event} other {# Events}} offen • {severity}',
      safe: 'Keine offenen Events • System sicher',
      vulnerabilitiesFound: 'Schwachstellen gefunden — Details ansehen',
      severity: {
        critical: 'Kritisch',
        high: 'Hoch',
        medium: 'Mittel',
        low: 'Niedrig',
        info: 'Info'
      }
    },
    deleteModal: {
      title: 'Machine löschen',
      description: 'Möchten Sie die Machine "{hostname}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.',
      cancel: 'Abbrechen',
      confirm: 'Löschen',
      deleting: 'Wird gelöscht...'
    },
    rebooting: {
      title: 'System wird neu gestartet',
      subtitle: 'Bitte warten, bis die Verbindung wiederhergestellt ist...',
      goingDown: 'Die Maschine fährt herunter …',
      overdue: 'Die Maschine hat sich seit 5 Minuten nicht zurückgemeldet. Bitte vor Ort oder in der Virtualisierung prüfen.',
      close: 'Ausblenden',
    }
  },
  remote: {
    terminal: {
      title: 'Remote-Terminal',
      close: 'Schließen',
      connecting: 'Verbinde …',
      connected: 'Verbunden',
      waiting: 'Verbindung zur Maschine unterbrochen, warte auf Rückkehr …',
      ended: 'Beendet',
      disconnected: 'Getrennt',
      reconnect: 'Neu verbinden',
      signInAgain: 'Passwort eingeben und neu verbinden',
      loadFailed: 'Das Terminal konnte nicht geladen werden. Bitte die Seite neu laden.',
      noAnswer: 'Die Maschine hat nicht geantwortet.',
      serverGone: 'Die Verbindung zum Server ist unterbrochen. Sie wird automatisch wieder aufgebaut.',
      exitCode: 'Exit-Code {code}',
      exit: {
        exited: 'Die Shell wurde beendet.',
        closed: 'Die Sitzung wurde geschlossen.',
        spawn_failed: 'Auf der Maschine konnte keine Shell gestartet werden.',
        idle: 'Die Sitzung wurde nach 15 Minuten ohne Eingabe beendet.',
        max_age: 'Die Sitzung hat die Höchstdauer von 8 Stunden erreicht.',
        agent_offline: 'Die Maschine ist seit über einer Minute nicht erreichbar.',
        agent_restarted: 'Der Agent wurde neu gestartet, die Shell gibt es nicht mehr.',
        access_revoked: 'Der Zugriff auf diese Maschine wurde entzogen.',
      },
    },
    command: {
      title: 'Befehl ausführen',
      running: 'Wird ausgeführt …',
      cancelling: 'Wird abgebrochen …',
      success: 'Erfolgreich beendet',
      failed: 'Fehlgeschlagen (Exit-Code {code})',
      refused: 'Nicht ausgeführt',
      duration: 'Dauer: {duration}',
      noOutput: 'Der Befehl hat nichts ausgegeben.',
      waitingForOutput: 'Noch keine Ausgabe …',
      cancel: 'Abbrechen',
      close: 'Schließen',
      closeRunning: 'Im Hintergrund weiterlaufen lassen',
      agentUpdate: 'Agent wird aktualisiert, die Maschine meldet sich gleich neu …',
      agentUpdateSilent: 'Seit 7 Minuten keine Rückmeldung. Den aktuellen Stand zeigt die Maschinenseite nach dem Neuladen.',
      disconnected: 'Die Verbindung zum Server ist unterbrochen. Das Ergebnis erscheint hier, falls sie rechtzeitig zurückkehrt.',
      reason: {
        timeout: 'Das Zeitlimit wurde erreicht, der Befehl wurde beendet.',
        cancelled: 'Der Befehl wurde abgebrochen.',
        agent_stopped: 'Der Agent wurde beendet, während der Befehl lief.',
        agent_restarted: 'Der Agent wurde neu gestartet, während der Befehl lief.',
        agent_disconnected: 'Die Maschine ist nicht mehr erreichbar.',
        no_response: 'Die Maschine hat nicht rechtzeitig geantwortet.',
        start_failed: 'Der Befehl konnte nicht gestartet werden.',
        signature: 'Der Agent hat die Signatur abgelehnt.',
        clock: 'Die Uhr der Maschine weicht zu stark vom Server ab.',
        format: 'Der Agent konnte die Nachricht nicht lesen.',
      },
    },
    error: {
      agent_offline: 'Die Maschine ist nicht verbunden.',
      agent_too_old: 'Der Agent dieser Maschine ist zu alt dafür. Bitte zuerst den Agent aktualisieren.',
      machine_key_missing: 'Für diese Maschine ist kein Schlüssel hinterlegt.',
      duplicate_command: 'Dieser Befehl läuft bereits.',
      dispatch_failed: 'Der Befehl konnte nicht gesendet werden.',
      step_up_required: 'Bitte zuerst das Passwort bestätigen.',
      forbidden: 'Dafür fehlt die Berechtigung.',
      not_found: 'Nicht mehr vorhanden.',
      overflow: 'Zu viel Eingabe auf einmal, sie wurde nicht gesendet.',
      no_packages: 'Für diese Auswahl gibt es keine Updates mehr. Bitte die Liste neu laden.',
      unsupported_packages: 'Diese Pakete lassen sich nicht per Befehl aktualisieren.',
      unknown: 'Es ist ein Fehler aufgetreten.',
    },
  },
  bulkManagement: {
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
  },
  bulkAuth: {
    eyebrow: 'ControlSphere',
    title: 'Bulk Management Zugriff',
    heading: 'Authentifizierung erforderlich',
    warning: {
      title: 'Erhöhte Berechtigungen erforderlich',
      body: 'Bulk Operations ermöglichen die gleichzeitige Ausführung von Befehlen auf mehreren Maschinen. Sparen Sie Zeit durch parallele Ausführung und effiziente Infrastruktur-Verwaltung – mit voller Sicherheit.'
    },
    password: {
      label: 'Passwort',
      placeholder: '••••••••'
    },
    actions: {
      cancel: 'Abbrechen',
      submit: 'Zugriff gewähren',
      verifying: 'Wird verifiziert...'
    },
    errors: {
      required: 'Bitte geben Sie Ihr Passwort ein',
      wrong: 'Falsches Passwort',
      network: 'Verbindungsfehler. Bitte versuchen Sie es erneut.'
    }
  },
  security: {
    severity: {
      critical: 'Kritisch',
      high: 'Hoch',
      medium: 'Mittel',
      low: 'Niedrig'
    },
    header: {
      eyebrow: 'Security Center',
      title: 'Security Übersicht',
      subtitle: 'Status, Events und letzte Scans je Agent.'
    },
    badges: {
      systems: '{count, plural, one {# System} other {# Systeme}}',
      stable: '{count, plural, one {# stabil} other {# stabil}}',
      open: '{count, plural, one {# offen} other {# offen}}'
    },
    states: {
      loading: 'Lade Sicherheitsstatus...',
      empty: 'Keine Systeme gefunden.'
    },
    cveSync: {
      eyebrow: 'CVE Mirror',
      title: 'CVE Sync & Matching',
      subtitle: 'Nutzt OSV-Daten und erkannte Paket-Ökosysteme, um Schwachstellen aktuell zu halten.',
      automatic: 'Automatischer Trigger: alle 2 Stunden nach Serverstart (auf erkannte Paket-Ökosysteme begrenzt).',
      manual: 'Manueller Trigger: sofortiges Sync anstoßen, um CVE-Daten jetzt zu aktualisieren.',
      beta: 'Beta-Phase: Das System befindet sich noch in der Entwicklung und kann möglicherweise einige Sicherheitslücken übersehen.',
      button: 'CVE-Sync jetzt starten',
      buttonLoading: 'Sync läuft...',
      state: 'Status: {status} • Letzter Sync: {lastSync}',
      stateUnknown: 'unbekannt',
      status: {
        started: 'Manueller CVE-Sync gestartet.',
        alreadyRunning: 'Ein CVE-Sync läuft bereits.',
        failed: 'CVE-Sync konnte nicht gestartet werden.'
      },
      viewMirror: 'CVE-Mirror ansehen',
      mode: 'Modus: {mode}',
      coverage: 'Ökosysteme: {count} • CVEs: {total}',
      infoButton: 'Informationen zu CVE-Quellen'
    },
    cveInfoDialog: {
      title: 'CVE-Datenquellen',
      subtitle: 'Informationen über die verwendeten CVE-Quellen und -Ökosysteme',
      source: {
        title: 'Datenquelle',
        description: 'CVE-Daten werden von der Open Source Vulnerabilities (OSV) Datenbank bezogen, einer umfassenden Quelle für Sicherheitslücken in Open-Source-Software.',
        api: {
          label: 'OSV Batch API'
        },
        storage: {
          label: 'Google Cloud Storage'
        }
      },
      ecosystems: {
        title: 'Unterstützte Ökosysteme'
      },
      updateCycle: {
        title: 'Aktualisierungszyklus',
        description: 'Der Server synchronisiert die CVE-Datenbank automatisch alle 24 Stunden. Sie können auch manuell eine Synchronisierung anstoßen, um die neuesten Sicherheitsinformationen zu erhalten.'
      },
      note: {
        title: 'Hinweis:',
        description: 'Alle CVE-Daten werden zentral auf dem Server gespeichert und mit den installierten Paketen Ihrer Systeme abgeglichen. Dies gewährleistet eine konsistente und vertrauenswürdige Schwachstellenerkennung.'
      }
    },
    cveDialog: {
      title: 'CVE Mirror',
      subtitle: 'Neueste gespiegelte CVEs mit Quellen und Veröffentlichungsdatum.',
      loading: 'Lade CVEs...',
      empty: 'Noch keine CVEs gespiegelt.',
      published: 'Veröffentlicht: {date}',
      searchPlaceholder: 'Suche nach ID oder Beschreibung',
      filterSeverity: 'Schweregrad',
      filterAll: 'Alle',
      noResults: 'Keine CVEs passen zu deinen Filtern.'
    },
    cards: {
      status: {
        good: 'Sicher',
        warn: 'Achtung',
        critical: 'Kritisch'
      },
      agent: 'Agent:',
      events: 'Events: {count}',
      lastScan: 'Letzter Scan {distance}',
      noScan: 'Kein Scan empfangen'
    }
  },
  securityDetail: {
    header: {
      eyebrow: 'SECURITY DETAIL',
      title: 'Schwachstellen-Analyse',
      subtitle: 'Echtzeit-Sicherheitsereignisse und Systemzustand'
    },
    tabs: {
      events: 'Sicherheitsereignisse',
      logs: 'Audit Logs',
      packages: 'Pakete',
      ports: 'Ports'
    },
    sections: {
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
      eta: 'Verbleibend: {seconds}s'
    },
    scanButton: {
      disabled: 'Aktiver Scan läuft – bitte auf Abschluss warten.'
    },
    cveDialog: {
      title: 'CVE Mirror',
      subtitle: 'Neueste gespiegelte CVEs mit Quellen und Veröffentlichungsdatum.',
      loading: 'Lade CVEs...',
      empty: 'Noch keine CVEs gespiegelt.',
      published: 'Veröffentlicht: {date}',
      searchPlaceholder: 'Suche nach ID oder Beschreibung',
      filterSeverity: 'Schweregrad',
      filterAll: 'Alle',
      noResults: 'Keine CVEs passen zu deinen Filtern.'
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
    severity: {
      critical: 'Kritisch',
      high: 'Hoch',
      medium: 'Mittel',
      low: 'Niedrig'
    },
    packageStatus: {
      securityUpdate: 'Sicherheitsupdate',
      updateAvailable: 'Update verfügbar',
      current: 'Aktuell'
    },
    handbook: {
      title: 'So funktionieren Scans',
      subtitle: 'Der Agent führt alle 30 Minuten folgende Sicherheitsprüfungen durch',
      sections: {
        fileIntegrity: {
          title: '1. File Integrity Monitoring',
          description: 'Überwacht das gesamte Dateisystem auf unerwartete Änderungen. Die Severity wird automatisch nach Pfad klassifiziert: Systemkritische Dateien (z.B. /etc/) werden als HIGH eingestuft, Anwendungsdateien als MEDIUM, und Log-/Temp-/Docker-Dateien als LOW.',
          descriptionWindows: 'Überwacht kritische Systemdateien auf unerwartete Änderungen. Die Severity wird automatisch nach Pfad klassifiziert: Systemkritische Dateien (z.B. System32\\config) werden als HIGH eingestuft, Program Files als MEDIUM, und Temp-/Log-Dateien als LOW.',
          files: 'Überwachte Dateien:',
          filesList: [
            '/etc/passwd',
            '/etc/shadow',
            '/etc/sudoers',
            '/etc/ssh/sshd_config',
            '/etc/hosts',
            '/etc/crontab',
            '/root/.ssh/authorized_keys',
            '/etc/pam.d/sshd',
            '/etc/security/access.conf'
          ]
        },
        configDrift: {
          title: '2. Config Drift Detection',
          description: 'Prüft sicherheitsrelevante Konfigurationen auf Abweichungen von Best Practices. Ein Drift wird als "medium" oder "critical" eingestuft.',
          sshConfig: 'SSH-Konfiguration (/etc/ssh/sshd_config):',
          expectations: [
            { key: 'PermitRootLogin', value: 'erwartet: no' },
            { key: 'PasswordAuthentication', value: 'erwartet: no' },
            { key: 'PermitEmptyPasswords', value: 'erwartet: no' }
          ]
        },
        authLogMonitoring: {
          title: '3. Auth Log Monitoring',
          description: 'Analysiert Authentifizierungs-Logs auf verdächtige Aktivitäten wie Brute-Force-Angriffe oder Root-Logins.',
          descriptionWindows: 'Analysiert das Windows Security Event Log auf verdächtige Aktivitäten wie Brute-Force-Angriffe (Event ID 4625) und erfolgreiche Anmeldungen (Event ID 4624).',
          failedLogins: 'Fehlgeschlagene Logins:',
          failedAttempts: [
            { range: '3-9 Versuche', severity: 'medium' },
            { range: '10-49 Versuche', severity: 'high' },
            { range: '50+ Versuche', severity: 'critical' }
          ],
          rootLogins: 'Root-Logins:',
          rootLoginsDetail: 'Jeder erfolgreiche Root-Login wird als "medium" Event gemeldet.',
          monitoredFiles: 'Überwachte Log-Dateien:',
          monitoredSources: 'Überwachte Eventquellen',
          logFiles: [
            '/var/log/auth.log (Debian/Ubuntu)',
            '/var/log/secure (RHEL/CentOS)'
          ]
        },
        scanInterval: {
          title: 'Scan-Intervall',
          description: 'Alle Security-Checks werden automatisch vom Agent durchgeführt. Der erste Scan startet kurz nach der Agent-Verbindung.',
          interval: 'alle 30 Minuten'
        },
        cveSync: {
          title: '4. CVE Sync & Matching',
          description: 'Der Server spiegelt CVE/OSV-Daten und gleicht sie mit installierten Paketen ab.',
          automatic: 'Automatischer Trigger: alle 2 Stunden nach Serverstart (OSV-Batch, begrenzt auf erkannte Ökosysteme).',
          manual: 'Manueller Trigger: Security → "CVE-Sync jetzt starten" stößt einen sofortigen Mirror an.',
          apiHint: 'API: POST /api/security/cve (Status: GET /api/security/cve)'
        },
        cveCoverage: {
          title: '5. CVE-Abdeckung sicherstellen',
          description: 'So stellen Agent und Server sicher, dass alle CVEs über Subsysteme geprüft werden.',
          bullets: {
            serverMirror: 'Server spiegelt OSV-CVEs täglich (Debian, Alpine, npm, PyPI, Maven, NuGet, Go, crates.io, Packagist, RubyGems, OSS-Fuzz).',
            agentPaths: 'Agent sendet installierte Pakete und optionale Scan-Pfade (Verzeichnisse, die auf verwundbare Binaries/Pakete geprüft wurden).',
            serverMatching: 'Server führt das CVE-Matching zentral mit dem gespiegelten Datensatz und ecosystem-bewusster Versionslogik aus.',
            operatorChecks: 'Operatoren sehen „Verzeichnisse, die auf CVEs geprüft wurden“ im Scan-Report und können CVE-Sync via POST /api/security/cve neu anstoßen.'
          }
        },
        severityClassification: {
          title: '6. Severity-Klassifizierung',
          description: 'File-Integrity-Events werden automatisch nach Pfad klassifiziert, um Rauschen zu reduzieren und kritische Änderungen zu priorisieren.',
          descriptionWindows: 'File-Integrity-Events werden automatisch nach Pfad klassifiziert, um Rauschen zu reduzieren und kritische Änderungen auf Windows-Systemen zu priorisieren.',
          high: 'HIGH — Systemkritische Pfade',
          highPaths: '/etc/, /root/.ssh/, /usr/bin/, /usr/sbin/, /sbin/, /bin/, /boot/, /lib/',
          highPathsWindows: 'System32\\config\\, System32\\drivers\\etc\\, GroupPolicy\\, Windows\\System32\\',
          medium: 'MEDIUM — Anwendungspfade',
          mediumPaths: '/opt/, /srv/, /var/www/, /home/*/bin/ und andere Anwendungsverzeichnisse',
          mediumPathsWindows: 'Program Files\\, Program Files (x86)\\, ProgramData\\, Users\\*\\AppData\\',
          low: 'LOW — Logs & temporäre Dateien',
          lowPaths: '*.log, /var/log/, /tmp/, /var/cache/, Docker-Overlay-Layer, PM2-Logs, Letsencrypt-Logs',
          lowPathsWindows: '*.log, Windows\\Temp\\, Users\\*\\AppData\\Local\\Temp\\, Windows\\Logs\\',
          ignored: 'IGNORIERT — Vollständig gefiltert',
          ignoredPaths: 'PostgreSQL (pg_wal/, pg_xact/, base/), MySQL (*.ibd, ib_logfile*), Redis (/var/lib/redis/), Next.js (/.next/static/, /.next/cache/), Node.js (node_modules/.cache/, .npm/, .yarn/), Docker (/var/lib/docker/containers/), Paket-Caches (/var/lib/apt/, /var/lib/dpkg/, /var/cache/apt/), PM2-Logs, *.log-Dateien',
          ignoredPathsWindows: 'Windows\\WinSxS\\, Windows\\SoftwareDistribution\\, $Recycle.Bin\\, System Volume Information\\, Next.js (.next\\static\\, .next\\cache\\), Node.js (node_modules\\.cache\\, .npm\\, .yarn\\), *.log-Dateien',
          filterNote: 'Die Standardansicht blendet LOW-Events aus. Nutze die Filter-Buttons, um bei Bedarf alle Events anzuzeigen.'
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
      scanStarted: 'Scan gestartet! Pakete werden gleich aktualisiert.',
      scanCompleted: 'Scan abgeschlossen. Security-Daten werden aktualisiert.',
      scanFailed: 'Scan konnte nicht gestartet werden.',
      connectionError: 'Verbindungsfehler. Bitte erneut versuchen.',
      scanTimeout: 'Scan dauert länger als erwartet. Prüfen Sie die Logs.',
      eventsResolved: 'Security-Events wurden aktualisiert.'
    }
  },
  shared: {
    noData: 'Keine Daten'
  },
  addAgentModal: {
    title: 'Agent hinzufügen',
    subtitle: 'Installiere den Agent auf einem neuen System',
    quickInstall: {
      title: 'Schnell-Installation (Empfohlen)',
      description: 'Kopiere diesen Befehl und führe ihn auf deinem Linux-System aus:',
      descriptionWindows: 'Führe diesen Befehl in einer erhöhten PowerShell-Konsole aus (Als Administrator ausführen):',
      download: 'Install-Script herunterladen',
      copyScript: 'Script kopieren',
    },
    copied: 'Kopiert!',
    copyFailed: 'Kopieren fehlgeschlagen. Bitte manuell kopieren.',
    notes: {
      title: 'Wichtige Hinweise:',
      root: 'Der Agent muss als root ausgeführt werden (sudo)',
      runAsAdmin: 'PowerShell als Administrator ausführen',
      windowsService: 'Der Agent läuft als Windows-Dienst "MaintainerAgent"',
      secret: 'Speichere den generierten Secret Key sicher',
      dashboard: 'Der Agent erscheint automatisch im Dashboard nach der Installation',
      port: 'Port 3000 muss vom VM-System erreichbar sein',
    },
    troubleshooting: {
      title: 'Fehlerbehebung (Windows)',
      description: 'Falls der Agent nicht im Dashboard erscheint, prüfe Folgendes:',
      viewLogs: 'Agent-Logs anzeigen (letzte 50 Zeilen):',
      checkService: 'Service-Status prüfen:',
    },
    close: 'Schließen',
  },
  dashboard: {
    agentUpdate: {
      outdated: '{count, plural, one {# Agent ist} other {# Agents sind}} veraltet (aktuell: {version}).',
      legacy: '{count, plural, one {# Agent meldet} other {# Agents melden}} keine Version und {count, plural, one {braucht} other {brauchen}} eine einmalige Neuinstallation.',
      button: 'Veraltete Agents aktualisieren',
      started: '{count} Updates gestartet',
    },
    loading: 'Systeme werden kalibriert...',
    hero: {
      eyebrow: 'SYSTEM ÜBERSICHT',
      title: 'Dashboard',
      subtitle: 'Alle Agents und Telemetrie auf einen Blick.',
    },
    stats: {
      online: '{count} online',
      total: '{count} gesamt',
      critical: '{count} Kritisch',
      high: '{count} Hoch',
      securityUpdates: '{count} Updates',
    },
    badges: {
      critical: '{count} Kritisch',
      high: '{count} Hoch',
      medium: '{count} Mittel',
      events: '{count, plural, one {# Event} other {# Events}}',
      updates: '{count, plural, one {# Update} other {# Updates}}',
      severityCritical: 'Kritisch',
      severityHigh: 'Hoch',
      noIssues: 'Keine Sicherheitsprobleme',
    },
    empty: {
      title: 'Noch keine Systeme',
      subtitle: 'Installiere den Agent oder füge einen Host hinzu, um Telemetrie zu empfangen.',
    },
    status: {
      online: 'Online',
      offline: 'Offline',
    },
    metrics: {
      cpu: 'CPU',
      ram: 'RAM',
      disk: 'Disk',
      uptime: 'Uptime',
    },
    lastSeen: 'Zuletzt gesehen:',
  },
  auditLogs: {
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
  },
  serverSetup: {
    eyebrow: 'Server-Konfiguration',
    title: 'Server-URL festlegen',
    subtitle: 'Gib die URL ein, über die Agents und Browser diesen Server erreichen. Verwende deine LAN-IP — nicht die Docker-Container-IP.',
    label: 'Server-URL',
    placeholder: 'http://192.168.10.10:3000',
    hint: 'Beispiele: http://192.168.10.10:3000  ·  https://controlsphere.example.com  ·  http://truenas.local:3000',
    detectedHint: 'Automatisch erkannt',
    save: 'Speichern und weiter',
    saving: 'Wird gespeichert...',
    savedFeedback: 'Gespeichert — wird weitergeleitet…',
    footnote: 'Du kannst dies später in den Einstellungen ändern.',
    errors: {
      saveFailed: 'Server-URL konnte nicht gespeichert werden.',
    },
  },
  settings: {
    eyebrow: 'Administration',
    title: 'Einstellungen',
    subtitle: 'Systemweite Konfiguration dieser ControlSphere-Instanz.',
    tabs: {
      general: 'Allgemein',
      update: 'System Update',
      users: 'Benutzer',
      logs: 'Logs',
      notifications: 'Benachrichtigungen',
    },
    logs: {
      eyebrow: 'System',
      title: 'Log-Dateien',
      refresh: 'Aktualisieren',
      refreshFile: 'Datei neu laden',
      noFiles: 'Keine Log-Dateien gefunden.',
      selectFile: 'Log-Datei auswählen, um den Inhalt anzuzeigen.',
      filter: 'Zeilen filtern…',
      copy: 'In Zwischenablage kopieren',
      download: 'Herunterladen',
      delete: 'Datei löschen',
      deleteConfirm: 'Bestätigen',
      deleteCancel: 'Abbrechen',
      emptyFile: 'Datei ist leer.',
      noMatches: 'Keine passenden Zeilen.',
      matchCount: '{count, plural, one {# Treffer} other {# Treffer}}',
    },
    serverUrl: {
      eyebrow: 'Netzwerk',
      title: 'Server-URL',
      description: 'Die öffentliche URL, unter der dieser Server erreichbar ist. Wird vom Agenten-Install-Script, WebSocket-Verbindungen und QR-Codes verwendet. Nach jeder Netzwerkrekonfiguration aktualisieren.',
      inputLabel: 'Neue Server-URL',
      copy: 'In Zwischenablage kopieren',
      detected: 'Automatisch erkannte Netzwerkschnittstelle',
      useDetected: 'Übernehmen',
      save: 'Speichern',
      saving: 'Speichern…',
      saveSuccess: 'URL erfolgreich gespeichert.',
      errorGeneric: 'Konnte nicht gespeichert werden. Erwartet: http(s)://host:port',
      impactTitle: 'Davon betroffen',
      impactAgent: 'Agenten-Install-Script (curl … | bash)',
      impactWs: 'WebSocket-Verbindungen laufender Agenten',
      impactInstall: 'Download-URL für das Agenten-Binary',
    },
    update: {
      eyebrow: 'System',
      title: 'Server Update',
      description: 'ControlSphere-Updates aus dem offiziellen Repository prüfen und installieren.',
      version: 'Version',
      buildSha: 'Build',
      githubCommit: 'GitHub',
      lastChecked: 'Zuletzt geprüft',
      checkNow: 'Jetzt prüfen',
      checking: 'Prüfe...',
      upToDate: 'Dein Server ist auf dem neuesten Stand.',
      updateAvailable: 'Update verfügbar',
      currentLabel: 'Aktuell',
      latestLabel: 'Neueste',
      commitsAhead: '{count, plural, one {# neuer Commit} other {# neue Commits}} verfügbar',
      newVersion: 'Eine neuere Version ist verfügbar.',
      changelog: 'Changelog',
      andMore: 'und {count} weitere...',
      startUpdate: 'Server aktualisieren',
      dismiss: 'Ausblenden',
      migrationNote: 'Datenbank-Migrationen werden automatisch beim Update angewendet.',
      logLabel: 'Update-Log',
      retry: 'Erneut versuchen',
      auth: {
        title: 'Server-Update bestätigen',
        description: 'Der Server wird während des Updates neu gestartet. Alle Agents verbinden sich automatisch neu.',
        passwordLabel: 'Passwort zur Bestätigung eingeben',
        passwordPlaceholder: 'Passwort',
        cancel: 'Abbrechen',
        confirm: 'Update starten',
        confirming: 'Prüfe...',
        errorEmpty: 'Bitte Passwort eingeben',
        errorWrong: 'Falsches Passwort',
        errorConnection: 'Verbindungsfehler. Bitte erneut versuchen.',
      },
      progress: {
        title: 'ControlSphere wird aktualisiert',
        pulling: 'Neuester Code wird geladen...',
        building: 'Anwendung wird gebaut...',
        restarting: 'Server wird neu gestartet...',
        waitingRestart: 'Warte auf Neustart des Servers...',
        completed: 'Update abgeschlossen!',
        completedDesc: 'ControlSphere wurde erfolgreich aktualisiert.',
        failed: 'Update fehlgeschlagen',
        timeout: 'Der Server hat innerhalb von 5 Minuten nicht geantwortet. Bitte prüfe den Server manuell.',
        close: 'Schließen',
        fixInstructions: 'Führe diesen Befehl auf dem Server aus, um das Problem zu beheben:',
      },
      errors: {
        checkFailed: 'Update-Prüfung fehlgeschlagen.',
        updateFailed: 'Update konnte nicht gestartet werden.',
        readOnlyFs: 'Das Installationsverzeichnis ist schreibgeschützt. Der systemd-Service benötigt erweiterte Schreibrechte.',
      },
    },
  },
  userManagement: {
    eyebrow: 'Administration',
    title: 'Benutzerverwaltung',
    subtitle: 'Benutzer, Rollen und Maschinenzugriff verwalten.',
    breadcrumb: {
      settings: 'Einstellungen',
      users: 'Benutzer',
    },
    roles: {
      admin: 'Admin',
      user: 'Benutzer',
      viewer: 'Betrachter',
    },
    roleDescriptions: {
      admin: 'Voller Zugriff – Benutzerverwaltung, alle Maschinen',
      user: 'Eigene + zugewiesene Maschinen, Terminal-Zugriff',
      viewer: 'Nur lesen – kein Terminal, keine Befehle',
    },
    table: {
      username: 'Benutzername',
      role: 'Rolle',
      status: 'Status',
      machines: 'Maschinen',
      lastLogin: 'Letzte Anmeldung',
      created: 'Erstellt',
      actions: 'Aktionen',
      active: 'Aktiv',
      inactive: 'Inaktiv',
      never: 'Nie',
      noUsers: 'Keine Benutzer gefunden.',
      allMachines: 'Alle (Admin)',
    },
    create: {
      button: 'Benutzer erstellen',
      title: 'Neuen Benutzer erstellen',
      subtitle: 'Ein sicheres Passwort wird automatisch generiert.',
      username: 'Benutzername',
      usernamePlaceholder: 'z.B. max.mustermann',
      role: 'Rolle',
      submit: 'Benutzer erstellen',
      creating: 'Erstelle...',
    },
    created: {
      title: 'Benutzer erfolgreich erstellt',
      subtitle: 'Speichere dieses Passwort jetzt — es wird nur einmal angezeigt.',
      warning: 'Dieses Passwort kann nicht wiederhergestellt werden. Bei Verlust muss es zurückgesetzt werden.',
      password: 'Generiertes Passwort',
      copied: 'Kopiert!',
      copy: 'Passwort kopieren',
      done: 'Fertig',
    },
    edit: {
      title: 'Benutzer bearbeiten',
      role: 'Rolle',
      save: 'Änderungen speichern',
      saving: 'Speichern...',
    },
    machines: {
      title: 'Maschinenzugriff',
      subtitle: 'Maschinen zuweisen, auf die dieser Benutzer zugreifen kann.',
      available: 'Verfügbare Maschinen',
      assigned: 'Zugewiesene Maschinen',
      search: 'Maschinen suchen...',
      noMachines: 'Keine Maschinen verfügbar.',
      noAssigned: 'Keine Maschinen zugewiesen.',
      save: 'Zuweisungen speichern',
      saving: 'Speichern...',
      saved: 'Zuweisungen gespeichert.',
    },
    resetPassword: {
      button: 'Passwort zurücksetzen',
      title: 'Passwort zurücksetzen',
      titleSelf: 'Eigenes Passwort ändern',
      confirm: 'Dies generiert ein neues Passwort und macht das alte ungültig. Fortfahren?',
      submit: 'Passwort zurücksetzen',
      resetting: 'Zurücksetzen...',
      success: 'Passwort wurde zurückgesetzt.',
      warning: 'Speichere dieses Passwort jetzt — es wird nur einmal angezeigt.',
      newPassword: 'Neues Passwort',
      confirmPassword: 'Passwort bestätigen',
      passwordMismatch: 'Passwörter stimmen nicht überein.',
      passwordTooShort: 'Das Passwort muss mindestens 8 Zeichen lang sein.',
      setPassword: 'Passwort setzen',
      setting: 'Wird gesetzt...',
    },
    deleteUser: {
      button: 'Löschen',
      title: 'Benutzer löschen',
      confirm: 'Möchtest du den Benutzer "{username}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.',
      confirmLabel: 'Benutzernamen zur Bestätigung eingeben',
      submit: 'Benutzer löschen',
      deleting: 'Löschen...',
    },
    toggleActive: {
      activate: 'Aktivieren',
      deactivate: 'Deaktivieren',
    },
    errors: {
      loadFailed: 'Benutzer konnten nicht geladen werden.',
      createFailed: 'Benutzer konnte nicht erstellt werden.',
      updateFailed: 'Benutzer konnte nicht aktualisiert werden.',
      deleteFailed: 'Benutzer konnte nicht gelöscht werden.',
      resetFailed: 'Passwort konnte nicht zurückgesetzt werden.',
      machinesFailed: 'Maschinenzuweisungen konnten nicht aktualisiert werden.',
      usernameExists: 'Benutzername existiert bereits.',
      usernameTooShort: 'Benutzername muss mindestens 2 Zeichen haben.',
    },
  },

  notifications: {
    eyebrow: 'Meldungen & Benachrichtigungen',
    title: 'Benachrichtigungs-Einstellungen',
    subtitle: 'Konfiguriere E-Mail-Benachrichtigungen für wichtige Systemereignisse. Erfordert einen SMTP-fähigen E-Mail-Account.',
    adminOnly: 'Benachrichtigungen sind nur für Administratoren verfügbar.',

    provider: {
      eyebrow: 'E-Mail-Anbieter',
      title: 'SMTP-Konfiguration',
      description: 'Verbinde einen beliebigen SMTP-fähigen E-Mail-Account. Für Gmail ein App-Passwort verwenden (Google-Konto → Sicherheit → App-Passwörter).',
      host: 'SMTP-Host',
      hostPlaceholder: 'smtp.gmail.com',
      port: 'Port',
      username: 'Benutzername / E-Mail',
      usernamePlaceholder: 'dich@gmail.com',
      password: 'Passwort / App-Passwort',
      passwordPlaceholder: '••••••••••••••••',
      passwordHint: 'Leer lassen, um das bestehende Passwort beizubehalten.',
      fromEmail: 'Absender-Adresse',
      fromEmailPlaceholder: 'controlsphere@deinedomain.de',
      fromName: 'Absender-Name',
      fromNamePlaceholder: 'ControlSphere',
      tls: 'TLS / STARTTLS verwenden',
      verifyCert: 'TLS-Zertifikat prüfen',
      recipients: 'Empfänger-Adressen',
      recipientsPlaceholder: 'admin@beispiel.de, ops@beispiel.de',
      recipientsHint: 'Mehrere Adressen mit Komma trennen.',
      enabled: 'E-Mail-Benachrichtigungen aktivieren',
      save: 'Konfiguration speichern',
      saving: 'Speichern…',
      saveSuccess: 'Konfiguration gespeichert.',
      testButton: 'Test-E-Mail senden',
      testSending: 'Wird gesendet…',
      testSuccess: 'Test-E-Mail erfolgreich gesendet.',
      testFailed: 'Test fehlgeschlagen',
    },

    schedule: {
      eyebrow: 'Zustellung',
      title: 'Benachrichtigungs-Zeitplan',
      description: 'Lege fest, wann du Benachrichtigungen erhältst. "Sofort" sendet direkt beim Ereignis. "Tages-Digest" fasst alle Ereignisse in einer täglichen Zusammenfassung zusammen.',
      modeLabel: 'Standard-Zustellmodus',
      modeImmediate: 'Sofort',
      modeDigest: 'Tages-Digest',
      digestEnabled: 'Tages-Digest aktivieren',
      digestTime: 'Digest senden um',
      serverTime: '(Server-Lokalzeit)',
      digestDays: 'An diesen Tagen',
      days: {
        sun: 'So',
        mon: 'Mo',
        tue: 'Di',
        wed: 'Mi',
        thu: 'Do',
        fri: 'Fr',
        sat: 'Sa',
      },
    },

    events: {
      eyebrow: 'Ereignisse',
      title: 'Ereignis-Abonnements',
      description: 'Wähle, bei welchen Ereignissen du benachrichtigt werden möchtest und wie die Zustellung erfolgt.',
      categories: {
        security:       'Sicherheit & Schwachstellen',
        machines:       'Maschinen & Agenten',
        updates:        'Updates',
        administration: 'Administration',
      },
      modes: {
        immediate: 'Sofort',
        digest:    'Digest',
        off:       'Aus',
      },
      items: {
        criticalCve:            'Kritische CVE gefunden',
        highCve:                'Hohe CVE gefunden',
        securityEvent:          'Sicherheitsereignis erkannt',
        integrityViolation:     'Integritätsverletzung',
        eventsResolved:         'Sicherheitsereignisse aufgelöst',
        agentRegistered:        'Neuer Agent registriert',
        agentOffline:           'Agent offline gegangen',
        machineDeleted:         'Maschine gelöscht',
        scanCompleted:          'Sicherheits-Scan abgeschlossen',
        serverUpdateAvailable:  'Server-Update verfügbar',
        machineUpdatesAvailable:'Maschinen-Updates verfügbar',
        userCreated:            'Neuer Benutzer angelegt',
        userRoleChanged:        'Benutzerrolle geändert',
        loginBlocked:           'Anmeldeversuch blockiert',
        bulkJobCompleted:       'Bulk-Job abgeschlossen',
      },
      descriptions: {
        criticalCve:            'Eine kritische CVE wurde in installierten Paketen gefunden',
        highCve:                'Eine hohe CVE wurde in installierten Paketen gefunden',
        securityEvent:          'Fehlgeschlagene Anmeldung oder verdächtige Aktivität erkannt',
        integrityViolation:     'Datei-Integrität oder Konfigurationsabweichung auf einer Maschine erkannt',
        eventsResolved:         'Ein oder mehrere Sicherheitsereignisse wurden als aufgelöst markiert',
        agentRegistered:        'Eine neue Maschine hat sich zum ersten Mal verbunden und registriert',
        agentOffline:           'Eine überwachte Maschine hat die Verbindung zum Server verloren',
        machineDeleted:         'Eine Maschine wurde dauerhaft aus ControlSphere entfernt',
        scanCompleted:          'Ein vollständiger Sicherheits-Scan wurde mit einer Zusammenfassung abgeschlossen',
        serverUpdateAvailable:  'Eine neue Version des ControlSphere-Servers ist auf GitHub verfügbar',
        machineUpdatesAvailable:'Eine oder mehrere Maschinen haben ausstehende Paket-Updates',
        userCreated:            'Ein neues Benutzerkonto wurde in ControlSphere erstellt',
        userRoleChanged:        'Die Rolle oder Berechtigungen eines Benutzers wurden geändert',
        loginBlocked:           'Eine Anmeldung wurde wegen deaktiviertem Konto oder Rate-Limiting blockiert',
        bulkJobCompleted:       'Ein Bulk-Job wurde auf den Zielmaschinen ausgeführt',
      },
    },

    history: {
      eyebrow: 'Protokoll',
      title: 'Benachrichtigungsprotokoll',
      description: 'Letzte 50 Benachrichtigungsversuche.',
      empty: 'Noch keine Benachrichtigungen gesendet.',
      status: {
        sent:   'Gesendet',
        failed: 'Fehlgeschlagen',
      },
      columns: {
        event:      'Ereignis',
        subject:    'Betreff',
        recipients: 'Empfänger',
        status:     'Status',
        time:       'Zeit',
      },
    },

    save: 'Alle Einstellungen speichern',
    saving: 'Speichern…',
    saved: 'Einstellungen gespeichert.',
    errors: {
      loadFailed:       'Benachrichtigungseinstellungen konnten nicht geladen werden.',
      saveFailed:       'Einstellungen konnten nicht gespeichert werden.',
      smtpRequired:     'SMTP-Host und Absender-Adresse sind erforderlich.',
      recipientRequired:'Mindestens eine Empfänger-Adresse ist erforderlich.',
      testFailed:       'Test-E-Mail fehlgeschlagen.',
    },
  },
}

export default messages
