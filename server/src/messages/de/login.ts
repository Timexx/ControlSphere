const login = {
  loading: 'Wird geladen',
  title: 'Melde dich an.',
  setupTitle: 'Richte deinen Zugang ein.',
  setupIntro: 'Das erste Konto darf alles verwalten.',
  username: 'Benutzername',
  password: 'Passwort',
  confirmPassword: 'Passwort wiederholen',
  passwordHint: 'Mindestens {min} Zeichen',
  showPassword: 'Passwort anzeigen',
  hidePassword: 'Passwort verbergen',
  submit: 'Anmelden',
  submitSetup: 'Zugang anlegen',
  errors: {
    statusCheck: 'Der Server ist nicht erreichbar.',
    missing: 'Bitte fülle alle Felder aus.',
    passwordMismatch: 'Die beiden Passwörter sind nicht gleich.',
    passwordRule: 'Das Passwort braucht mindestens {min} und höchstens 128 Zeichen.',
    wrongCredentials: 'Benutzername oder Passwort stimmen nicht.',
    deactivated: 'Dieses Konto ist deaktiviert.',
    tooManyAttempts: 'Zu viele Versuche. Bitte warte {seconds, plural, one {# Sekunde} other {# Sekunden}}.',
    setupDone: 'Die Einrichtung ist schon abgeschlossen. Lade die Seite neu.',
    loginFailed: 'Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal.',
    setupFailed: 'Der Zugang wurde nicht angelegt. Bitte versuch es noch einmal.',
    unreachable: 'Der Server ist nicht erreichbar. Bitte versuch es gleich noch einmal.',
  },
}

export default login
