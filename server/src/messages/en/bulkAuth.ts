const bulkAuth = {
  eyebrow: 'ControlSphere',
  title: 'Bulk Management Access',
  heading: 'Authentication required',
  warning: {
    title: 'Elevated privileges required',
    body: 'Bulk operations allow running commands across multiple machines simultaneously. Save time with parallel execution and efficient infrastructure management—with full security.'
  },
  password: {
    label: 'Password',
    placeholder: '••••••••'
  },
  actions: {
    cancel: 'Cancel',
    submit: 'Grant access',
    verifying: 'Verifying...'
  },
  errors: {
    required: 'Please enter your password',
    wrong: 'Incorrect password',
    network: 'Connection error. Please try again.'
  }
}

export default bulkAuth
