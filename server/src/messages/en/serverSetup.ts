const serverSetup = {
  title: 'At which address can the server be reached?',
  intro: 'Agents and browsers connect through this address. Use the address in your network, not the one of the Docker container.',
  label: 'Server address',
  hint: 'For example http://192.168.10.10:3000 or https://controlsphere.example.com',
  detected: 'Suggestion:',
  useDetected: 'Use {url}',
  save: 'Save and continue',
  saved: 'Saved. Continuing in a moment.',
  later: 'You can change the address later under System.',
  errors: {
    invalid: 'The address has to start with http:// or https://.',
    forbidden: 'Only administrators can change the address.',
    saveFailed: 'The address was not saved. Please try again.',
    unreachable: 'The server cannot be reached. Please try again in a moment.',
  },
}

export default serverSetup
