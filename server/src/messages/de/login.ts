const login = {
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
}

export default login
