const login = {
  loading: 'Loading',
  title: 'Sign in.',
  setupTitle: 'Set up your account.',
  setupIntro: 'The first account can manage everything.',
  username: 'Username',
  password: 'Password',
  confirmPassword: 'Repeat password',
  passwordHint: 'At least {min} characters',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  submit: 'Sign in',
  submitSetup: 'Create account',
  errors: {
    statusCheck: 'The server cannot be reached.',
    missing: 'Please fill in all fields.',
    passwordMismatch: 'The two passwords are not the same.',
    passwordRule: 'The password needs at least {min} and at most 128 characters.',
    wrongCredentials: 'Wrong username or password.',
    deactivated: 'This account is deactivated.',
    tooManyAttempts: 'Too many attempts. Please wait {seconds, plural, one {# second} other {# seconds}}.',
    setupDone: 'Setup is already complete. Reload the page.',
    loginFailed: 'Signing in did not work. Please try again.',
    setupFailed: 'The account was not created. Please try again.',
    unreachable: 'The server cannot be reached. Please try again in a moment.',
  },
}

export default login
