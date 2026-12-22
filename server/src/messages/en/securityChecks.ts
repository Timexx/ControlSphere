const securityChecks = {
  title: 'Security checks',
  names: {
    packages: 'Package list',
    integrity: 'File integrity',
    config: 'SSH configuration',
    logins: 'Login monitoring',
    vulnerabilities: 'CVE check'
  },
  status: {
    ok: 'Active',
    unavailable: 'Check not active',
    error: 'Check failed',
    stale: 'Outdated',
    unknown: 'No result yet'
  },
  updateAgent: 'Update the agent',
  reason: {
    unsupportedSystem: 'CVE coverage is not available for this system',
    unsupportedWindows: 'CVE coverage is not available for Windows software',
    agentOutdated: 'The agent is too old for the CVE check',
    kernelNotCovered: 'The Raspberry Pi kernel is not covered'
  },
  agent: {
    baselineCreated: 'Initial state recorded, changes are reported from now on',
    noSshServer: 'No SSH server installed',
    noLoginLog: 'Neither journal nor log file found',
    noPackageManager: 'No supported package manager',
    notOnWindows: 'Not available on Windows',
    starting: 'Starting'
  },
  inactive: '{count, plural, one {# check not active} other {# checks not active}}'
}

export default securityChecks
