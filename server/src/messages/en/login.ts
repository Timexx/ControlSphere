const login = {
  loading: {
    title: 'Initializing',
    subtitle: 'System handshake in progress...',
  },
  errors: {
    statusCheck: 'Failed to check system status',
    passwordMismatch: 'Passwords do not match',
    setupFailed: 'Setup failed',
    loginFailed: 'Login failed',
    tooManyAttempts: 'Too many attempts. Please try again in {seconds} seconds.',
  },
  titles: {
    primary: {
      login: 'Sign in',
      setup: 'Initial setup',
    },
    form: {
      login: 'Sign in',
      setup: 'Create user',
    },
  },
  subtitles: {
    login: 'Enter your credentials.',
    setup: 'Create an account for this system.',
  },
  labels: {
    username: 'Username',
    password: 'Password',
    confirmPassword: 'Confirm password',
  },
  placeholders: {
    username: 'Username',
    password: '••••••••',
    confirmPassword: 'Confirm password',
  },
  buttons: {
    submitting: {
      login: 'Signing in...',
      setup: 'Creating account...',
    },
    submit: {
      login: 'Sign in',
      setup: 'Create account',
    },
  },
}

export default login
