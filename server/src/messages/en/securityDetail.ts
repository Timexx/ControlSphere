const securityDetail = {
  header: {
    eyebrow: 'SECURITY DETAIL',
    title: 'Vulnerability Analysis',
    subtitle: 'Real-time security events and system health metrics',
    openEvents: '{count, plural, one {# open event} other {# open events}}',
    severity: 'Severity: {severity}',
    noIssues: 'No open issues',
    incomplete: 'Checks incomplete'
  },
  tabs: {
    events: 'Security Events',
    logs: 'Audit Logs',
    packages: 'Packages',
    ports: 'Ports'
  },
  sections: {
    vulnerabilities: 'Vulnerabilities',
    securityEvents: 'Security Events',
    auditLogs: 'Audit Logs',
    packages: 'Packages',
    ports: 'Ports',
    handbook: 'How Scans Work',
    scanReport: 'Scan Report'
  },
  emptyStates: {
    events: {
      hint: 'No security events',
      detail: 'The agent has not detected any security issues on this system.'
    },
    logs: {
      hint: 'No audit logs',
      detail: 'This system has not generated any audit log entries yet.'
    },
    packages: {
      hint: 'No packages found',
      detail: 'Unable to query package information from this system.'
    },
    ports: {
      hint: 'No ports detected',
      detail: 'No listening ports could be detected on this system.'
    }
  },
  filters: {
    all: 'All events',
    important: 'Important (High + Medium)',
    highOnly: 'Critical only (High)',
    hiddenLow: 'low-priority hidden',
    noMatch: 'No events match the current filter.'
  },
  pagination: {
    loadMore: 'Load more events',
    loadingMore: 'Loading...',
    groupCount: '×{count}',
    groupExpand: 'Show examples',
    groupCollapse: 'Collapse',
  },
  liveScan: {
    running: 'Scan running...',
    phase: {
      starting: 'Starting',
      running: 'Running',
      inventory: 'Packages',
      integrity: 'Files',
      config: 'Configuration',
      finalizing: 'Finishing'
    },
    eta: 'ETA {seconds}s'
  },
  lastScan: {
    title: 'Last scan',
    performed: 'Performed {distance}.',
    none: 'No scan recorded yet.',
    nextDue: 'The agent scans every 30 minutes. The next scan is running now or will start shortly.',
    nextIn: 'The agent scans every 30 minutes. Next scan in {minutes, plural, one {# minute} other {# minutes}}.'
  },
  scanErrors: {
    agent_offline: 'The agent is offline.',
    machine_key_missing: 'The key of this machine is missing. Please reinstall the agent.',
    server_starting: 'The server is still starting. Please try again in a moment.',
    dispatch_failed: 'The request could not be sent to the agent.',
    forbidden: 'You are not allowed to start this scan.',
    notFound: 'Machine not found.'
  },
  scanButton: {
    start: 'Start scan now',
    starting: 'Starting scan...',
    disabled: 'Active scan running — please wait for completion.'
  },
  buttons: {
    download: 'Download',
    cancel: 'Cancel',
    close: 'Close',
    handbook: 'How it works',
    refresh: 'Refresh'
  },
  labels: {
    severity: 'Severity',
    timestamp: 'Timestamp',
    service: 'Service',
    description: 'Description',
    port: 'Port',
    protocol: 'Protocol',
    state: 'State',
    process: 'Process',
    package: 'Package',
    version: 'Version',
    manager: 'Manager',
    status: 'Status',
    command: 'Command',
    pathsScanned: 'Directories scanned for CVEs',
    pathsScannedEmpty: 'No scan paths were reported by the agent.'
  },
  portIdentification: {
    guess: 'Guess',
    identified: 'Known',
    guessTooltip: 'This service was guessed based on the port number – it may be a different service.',
    identifiedTooltip: 'This is a well-known IANA-assigned port for this service.',
    risk: 'Risk',
    riskLevel: {
      info: 'Info',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      critical: 'Critical'
    }
  },
  packageStatus: {
    securityUpdate: 'Security Update',
    updateAvailable: 'Update available',
    current: 'Current'
  },
  handbook: {
    title: 'How scans work',
    sections: {
      fileIntegrity: {
        title: '1. File integrity',
        description: 'Reports changed and new files in the system directories as high. Changes made by package updates are recognized, grouped and reported as low.',
        descriptionWindows: 'Reports changed and new files: hosts, group policies, scheduled tasks (except those from Microsoft) and the startup folder.',
        paths: 'Monitored paths'
      },
      sshConfig: {
        title: '2. SSH configuration',
        description: 'The effective configuration (sshd -T) is checked.',
        descriptionWindows: 'Not available on Windows.'
      },
      logins: {
        title: '3. Login monitoring',
        description: 'Reads the journal of the SSH service, or auth.log instead. Failed attempts of one address within 15 minutes are counted. Logins as root are reported as medium.',
        descriptionWindows: 'Reads the security event log (events 4625 and 4624). Failed attempts of one address within 15 minutes are counted. Administrator logins are reported as medium.',
        attemptsMedium: '5 to 9 failed attempts',
        attemptsHigh: '10 to 49 failed attempts',
        attemptsCritical: '50 or more failed attempts'
      },
      cve: {
        title: '4. CVE check',
        description: 'The server compares the source packages with the OSV database (api.osv.dev), daily and whenever packages change.',
        coverage: 'Debian, Ubuntu, Alpine, Rocky Linux and AlmaLinux are supported. Windows software is not checked.'
      },
      scanInterval: {
        title: 'Scan interval',
        description: 'The agent scans every 30 minutes, for the first time shortly after connecting. Logins are watched continuously.'
      }
    }
  },
  packageActions: {
    updateCommand: 'Update command',
    whySecurityUpdate: 'Why "Security Update"?',
    securityUpdateExplanation: 'This package has a security-relevant update according to the package source. The agent displays it until the latest secured version is installed.',
    afterUpdate: 'After the update, the agent will send the new package status on the next sync.',
    updateManagers: {
      apt: 'Update with apt',
      yum: 'Update with yum',
      dnf: 'Update with dnf',
      pacman: 'Update with pacman',
      choco: 'Update with Chocolatey',
      winget: 'Update with winget',
      windowsUpdate: 'Update via Windows Update'
    }
  },
  tooltips: {
    vulnerabilities: 'Installed packages with known CVEs.',
    fileIntegrity: 'Monitors critical system files on the machine',
    configDrift: 'Verifies security configurations are as expected',
    authMonitoring: 'Tracks suspicious authentication attempts',
    scanInterval: 'Shows how frequently security checks run'
  },
  modals: {
    handbook: {
      title: 'How Scans Work',
      description: 'The agent performs automated security scans and system checks'
    }
  },
  toasts: {
    scanRunFailed: 'Scan failed.',
    scanStarted: 'Scan started! Packages will be updated shortly.',
    scanCompleted: 'Scan completed. Security data is being updated.',
    scanFailed: 'Scan could not be started.',
    connectionError: 'Connection error. Please try again.',
    scanTimeout: 'Scan is taking longer than expected. Check the logs.',
    eventsResolved: 'Security events have been updated.'
  }
}

export default securityDetail
