const messages = {
  login: {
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
  },
  languageSetup: {
    eyebrow: 'Language setup',
    title: 'Choose your language',
    subtitle: 'Pick the language you want to use across ControlSphere. This preference is saved for every login and device.',
    errors: {
      saveFailed: 'Could not update your language preference.',
    },
    languages: {
      de: {
        tagline: 'German interface',
        title: 'Deutsch',
        description: 'Clear, concise German copy for operating your fleet from Europe.',
        flag: '🇩🇪',
      },
      en: {
        tagline: 'English interface',
        title: 'English',
        description: 'English UI for global teams and shared operations.',
        flag: '🇺🇸',
      },
    },
    cta: {
      active: 'Active language',
      switch: 'Switch language',
      select: 'Use this language',
    },
    saving: 'Saving preference...',
    footnote: 'You can change this later from your profile.',
  },
  severity: {
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    unknown: 'Unknown',
    info: 'Info'
  },
  securityChecks: {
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
  },
  vulnerablePackages: {
    restartPending: 'A new kernel is installed. It only becomes active after a restart.',
    runningKernel: 'Running kernel',
    fixedIn: 'Fixed in {version}',
    none: 'No vulnerabilities that an update can fix.',
    incomplete: 'No complete result yet.',
    unfixed: 'Without an available fix ({count, number})',
    loading: 'Loading…',
    loadMore: 'Load more',
    loadFailed: 'Loading failed.',
    retry: 'Try again'
  },
  appShell: {
    connection: {
      live: 'Live',
      lost: 'Connection lost',
      lostHint: 'The page is not updating right now. Reconnecting …',
    },
    nav: {
      dashboard: 'System overview',
      bulk: 'Bulk management',
      security: 'Security',
      secure: 'Secure',
      audit: 'Audit logs',
      settings: 'Settings',
      users: 'User management',
    },
    actions: {
      toggleNav: 'Toggle navigation',
      addAgent: 'Agent',
      language: {
        title: 'Language',
        label: 'English',
        loading: 'Changing language...',
      },
      refresh: {
        title: 'Extend session',
        subtitle: 'Extends your login session by 30 minutes',
      },
      logout: {
        title: 'Log out',
        label: 'Log out',
        loading: 'Logging out...',
      },
    },
    sessionExpiry: {
      title: 'Session expiring',
      description: 'Your session expires in less than a minute. You will be logged out automatically.',
      cancel: 'Cancel',
      extend: 'Extend session',
      extending: 'Extending...',
    },
  },
  machine: {
    loading: {
      sync: 'Syncing node status...'
    },
    shared: {
      noData: 'No data'
    },
    header: {
      eyebrow: 'Node Control',
      securityLink: 'View security events',
      securityBadge: '{count, plural, one {# event} other {# events}}'
    },
    status: {
      title: 'Status',
      lastSeen: 'Last seen',
      added: 'Added',
      connection: 'Connection',
      connected: 'Connected',
      disconnected: 'Disconnected',
      online: 'Online',
      offline: 'Offline',
      live: 'Live connected',
      agentVersion: 'Agent version',
      agentVersionUnknown: 'unknown (reinstall required)',
      agentOutdated: '{version} – outdated (latest: {latest})'
    },
    system: {
      title: 'System information',
      os: 'OS',
      kernel: 'Kernel',
      hostname: 'Hostname',
      ip: 'IP address'
    },
    actions: {
      title: 'Quick actions',
      openTerminal: 'Open terminal',
      systemUpdate: 'System update',
      agentUpdate: 'Agent update',
      reboot: 'Reboot',
      refresh: 'Refresh',
      executing: 'Executing: {command}',
      delete: {
        title: 'Delete machine',
        label: 'Remove'
      }
    },
    systemUpdateDialog: {
      title: 'System Update',
      auth: {
        title: 'Security confirmation',
        passwordPlaceholder: 'Enter password',
        errorEmpty: 'Please enter your password',
        errorWrong: 'Wrong password',
        errorConnection: 'Connection error. Please try again.',
        cancel: 'Cancel',
        confirm: 'Confirm',
        confirming: 'Verifying...',
      },
      statusSecurity: 'Security',
      statusUpdate: 'Update',
      badgeSecurity: '{count} Security',
      badgeUpdates: '{count} Updates',
      updateAllBtn: 'Update all {count}',
      updateAllLabel: 'Update all {count} packages',
      refreshList: 'Refresh list',
      searchPlaceholder: 'Search packages...',
      packageCount: '{total} updates available',
      packageCountFiltered: '{filtered} of {total} updates',
      loading: 'Loading packages...',
      noUpdates: 'No updates available',
      noResults: 'No packages found',
      updateBtn: 'Update',
      infoText: 'This list reflects the last security scan. New updates will only appear after a new scan.',
      lastScan: 'Last scan:',
      scanNowBtn: 'Scan now',
      scanNowTitle: 'Start new security scan',
      outputTitle: 'Output',
      placeholderTitle: 'Nothing started yet',
      placeholderHint: 'Click “Update” next to a package, or update everything at once.',
      unattended: 'Runs without questions. Modified configuration files are kept.',
      scanAfterUpdate: 'Update finished, the package list is being refreshed with a new scan…',
      loadFailed: 'The package list could not be loaded.',
      toastTitle: 'Security scan started',
      toastDesc: 'The agent is now running a new scan. The package list will be refreshed once it completes.',
    },
    metrics: {
      title: 'Live metrics',
      cpu: 'CPU usage',
      ram: 'RAM usage',
      disk: 'Disk usage',
      uptime: 'Uptime'
    },
    analytics: {
      eyebrow: 'Historical analytics',
      title: 'Forecasting & trends (deterministic)',
      subtitle: 'SMA smoothing, linear regression and rates of change for CPU / RAM / Disk. No black-box AI, only transparent math.',
      badge: 'Weighted regression | adaptive SMA | Bollinger | R²',
      refresh: 'Refresh',
      loading: 'Loading...',
      processing: 'Computing time series...',
      tooFew: 'Not enough data points for the selected range.',
      series: {
        cpu: 'CPU',
        ram: 'RAM',
        disk: 'Disk'
      },
      smoothing: 'SMA smoothing (moving average, k={window})',
      smoothingHint: 'Smooths outliers and shows the mean trend (k = window size).',
      tiles: {
        disk: {
          title: 'Disk forecast',
          fullIn: 'Full in {time}',
          noLimit: 'No foreseeable limit',
          eta: 'ETA {time}',
          trend: 'Trend: {trend}',
          fillTrend: 'Fill trend active',
          fullAt: 'Full {time}',
          trendLabel: 'Trend: {trend}'
        },
        ramLeak: {
          title: 'RAM leak watch',
          noData: 'Not enough data'
        },
        cpu: {
          title: 'CPU headroom',
          ninetyIn: '90% in {time}',
          headroom: 'Sufficient headroom',
          eta: 'ETA {time}',
          stable: 'Trend stable'
        },
        dynamics: {
          title: 'System overview',
          cpuLine: 'CPU: {arrow} avg {avg}%',
          ramLine: 'RAM: {arrow} avg {avg}%',
          diskLine: 'Disk: {arrow} avg {avg}%',
        },
        trend: {
          rising: '↑ rising',
          falling: '↓ falling',
          stable: '→ stable'
        },
        insufficientData: 'Limited data — forecast uncertain',
        provision: {
          cpu: 'CPU provisioning',
          ram: 'RAM provisioning',
          disk: 'Disk outlook',
          leak: 'Leak tendency'
        }
      },
      error: 'Failed to load analytics',
      trend: {
        flat: 'flat',
        perDay: '%/day'
      },
      statuses: {
        noData: 'No data',
        underprovisioned: 'Underprovisioned',
        overprovisioned: 'Overprovisioned',
        balanced: 'Balanced'
      },
      load: {
        high: 'Peak ~{peak}% — Headroom ~{headroom}% (tight)',
        low: 'Peak ~{peak}% — Unused ~{unused}%',
        balanced: 'Peak ~{peak}% — Headroom ~{headroom}%'
      },
      time: {
        decadeOrMore: '>10 years',
        years: '{value} years',
        days: '{value} days',
        hours: '{value} hrs',
        minutes: '{value} min'
      },
      downsample: '{interval} per point, from {samples} readings',
      confidence: {
        label: 'Confidence',
        high: 'High (R²≥0.7)',
        medium: 'Medium (R²≥0.35)',
        low: 'Low (R²<0.35)'
      },
      healthScore: {
        label: 'System health',
        badge: 'Score {score}%',
        ok: 'Stable',
        warn: 'Under load',
        critical: 'Critical'
      },
      bollinger: 'Bollinger band (±2σ)',
      trendLine: 'Trend line'
    },
    notes: {
      saved: 'Saved {time}'
    },
    errors: {
      agentUpdate: 'Failed to update agent',
      deleteMachine: 'Failed to delete machine',
      saveNotes: 'Failed to save notes',
      addLink: 'Failed to add link',
      linkValidation: 'Please provide a title and URL',
      deleteLink: 'Failed to delete link'
    },
    notesPanel: {
      title: 'Documentation & Notes',
      summary: '{notes, plural, one {Notes} other {Notes}} • {links} Links',
      unsaved: 'Unsaved changes',
      notesTitle: 'Team Notes',
      placeholder: 'Document runbooks, recovery procedures, maintenance windows, responsible teams...',
      save: 'Save',
      saving: 'Saving...',
      links: {
        title: 'Quick Links',
        count: '{count, plural, one {# Link} other {# Links}}',
        titlePlaceholder: 'Title',
        urlPlaceholder: 'https://...',
        descriptionPlaceholder: 'Description (optional)',
        add: 'Add',
        saving: 'Saving...',
        empty: 'No links yet',
        remove: 'Remove link'
      }
    },
    security: {
      title: 'Security Center',
      open: '{count, plural, one {# event} other {# events}} open • {severity}',
      safe: 'No open events • System secure',
      notFullyChecked: 'Not fully checked',
      vulnerabilitiesFound: 'Vulnerabilities found — view details',
      severity: {
        critical: 'Critical',
        high: 'High',
        medium: 'Medium',
        low: 'Low',
        unknown: 'Unknown',
        info: 'Info'
      }
    },
    deleteModal: {
      title: 'Delete machine',
      description: 'Are you sure you want to delete the machine "{hostname}"? This action cannot be undone.',
      cancel: 'Cancel',
      confirm: 'Delete',
      deleting: 'Deleting...'
    },
    rebooting: {
      title: 'System restarting',
      subtitle: 'Please wait while the connection is restored...',
      goingDown: 'The machine is shutting down…',
      overdue: 'The machine has not reported back for 5 minutes. Please check it on site or in the hypervisor.',
      close: 'Hide',
    }
  },
  remote: {
    terminal: {
      title: 'Remote terminal',
      close: 'Close',
      connecting: 'Connecting…',
      connected: 'Connected',
      waiting: 'Connection to the machine lost, waiting for it to come back…',
      ended: 'Ended',
      disconnected: 'Disconnected',
      reconnect: 'Reconnect',
      signInAgain: 'Enter password and reconnect',
      loadFailed: 'The terminal could not be loaded. Please reload the page.',
      noAnswer: 'The machine did not answer.',
      serverGone: 'The connection to the server was lost. It will be restored automatically.',
      exitCode: 'Exit code {code}',
      exit: {
        exited: 'The shell has ended.',
        closed: 'The session was closed.',
        spawn_failed: 'No shell could be started on the machine.',
        idle: 'The session was ended after 15 minutes without input.',
        max_age: 'The session has reached the maximum of 8 hours.',
        agent_offline: 'The machine has been unreachable for more than a minute.',
        agent_restarted: 'The agent was restarted, the shell no longer exists.',
        access_revoked: 'Access to this machine was revoked.',
      },
    },
    command: {
      title: 'Run command',
      running: 'Running…',
      cancelling: 'Cancelling…',
      success: 'Finished successfully',
      failed: 'Failed (exit code {code})',
      refused: 'Not executed',
      duration: 'Duration: {duration}',
      noOutput: 'The command produced no output.',
      waitingForOutput: 'No output yet…',
      cancel: 'Cancel',
      close: 'Close',
      closeRunning: 'Keep running in the background',
      agentUpdate: 'The agent is being updated, the machine will report back shortly…',
      agentUpdateSilent: 'No response for 7 minutes. Reload the machine page to see the current state.',
      disconnected: 'The connection to the server was lost. The result will appear here if it comes back in time.',
      reason: {
        timeout: 'The time limit was reached and the command was stopped.',
        cancelled: 'The command was cancelled.',
        agent_stopped: 'The agent was stopped while the command was running.',
        agent_restarted: 'The agent was restarted while the command was running.',
        agent_disconnected: 'The machine can no longer be reached.',
        no_response: 'The machine did not answer in time.',
        start_failed: 'The command could not be started.',
        signature: 'The agent rejected the signature.',
        clock: 'The clock of the machine differs too much from the server.',
        format: 'The agent could not read the message.',
      },
    },
    error: {
      agent_offline: 'The machine is not connected.',
      agent_too_old: 'The agent of this machine is too old for this. Please update the agent first.',
      machine_key_missing: 'No key is stored for this machine.',
      duplicate_command: 'This command is already running.',
      dispatch_failed: 'The command could not be sent.',
      step_up_required: 'Please confirm your password first.',
      forbidden: 'You do not have permission for this.',
      not_found: 'No longer available.',
      overflow: 'Too much input at once, it was not sent.',
      no_packages: 'There are no updates left for this selection. Please reload the list.',
      unsupported_packages: 'These packages cannot be updated by a command.',
      unknown: 'An error occurred.',
    },
  },
  bulkManagement: {
    loading: 'Loading bulk management...',
    header: {
      eyebrow: 'Bulk Management',
      title: 'Jobs & Executions',
      subtitle: 'Create new bulk jobs, open details, and track outputs live.'
    },
    actions: {
      newJob: 'New Bulk Job',
      refresh: 'Refresh'
    },
    dialog: {
      header: {
        eyebrow: 'Bulk Operation',
        title: '{count, plural, one {# machine} other {# machines}} selected',
        subtitle: 'Execute the same command across multiple hosts – either in parallel for speed, or in controlled waves for safety.',
        editingSubtitle: 'Edit job & rerun',
        loadingJobData: 'Job data is loading...',
        dryRun: 'Dry run: {total} {total, plural, one {target} other {targets}}{offline, plural, =0 {} other { (# offline)}}'
      },
      closeButton: 'Close'
    },
    form: {
      commandLabel: 'Define command',
      commandHint: 'This command will be executed on all selected machines',
      commandPlaceholder: 'e.g. apt update && apt upgrade -y',
      strategyLabel: 'Execution strategy',
      strategyParallel: '⚡ Parallel – All at once',
      strategyRolling: '🌊 Rolling – In controlled waves',
      strategyTipParallel: '💡 Fastest method, but higher risk if command fails',
      strategyTipRolling: '💡 Safer approach with step-by-step execution and error monitoring',
      configLabel: 'Configuration parameters',
      timeoutLabel: 'Time limit per machine (minutes)',
      timeoutHint: 'After that the command is stopped on the machine.',
      concurrencyLabel: 'Max concurrent hosts',
      batchSizeLabel: 'Hosts per wave',
      batchSizeHint: 'Number of machines processed in parallel per round',
      waitSecondsLabel: 'Pause (seconds)',
      failureToleranceLabel: 'Fault tolerance (%)',
      failureToleranceHint: 'Job will abort if this percentage fails',
      targetSelectionLabel: 'Select target hosts',
      targetSelectionPrefilledHint: 'Prefilled selection based on original job – adjust as needed.',
      targetSelectionGroupHint: 'Target selection from original group/dynamic; list is for reference.',
      noMachinesAvailable: 'No machines available',
      selectAll: 'All',
      clearSelection: 'Clear',
      online: 'Online',
      offline: 'Offline',
      dryRun: 'Dry Run',
      runJob: 'Run Job',
      running: 'Starting...',
      applyAndRun: 'Apply changes & run',
      runJobTitle: 'Start the job immediately on the selected machines with the chosen strategy',
      dryRunTitle: 'Simulate the job to see how many targets would be affected (no execution)',
      selectionSummary: '{count} of {total} {total, plural, one {machine} other {machines}} selected',
      cancel: 'Cancel'
    },
    jobsList: {
      title: 'Job history',
      empty: 'No jobs yet',
      noJobs: 'No bulk jobs created yet. Create your first job above.',
      unnamed: 'Unnamed Job',
      columns: {
        name: 'Job name',
        command: 'Command',
        mode: 'Mode',
        targets: 'Targets',
        status: 'Status',
        created: 'Created',
        actions: 'Actions'
      },
      statuses: {
        pending: 'Pending',
        running: 'Running',
        completed: 'Completed',
        failed: 'Failed',
        aborted: 'Aborted'
      },
      actions: {
        viewDetails: 'View details',
        rerun: 'Rerun',
        abort: 'Abort',
        delete: 'Delete'
      }
    },
    jobDetail: {
      title: 'Job execution',
      editAndRun: 'Edit & run',
      killSwitch: 'Kill switch',
      deleteJob: 'Delete job',
      close: 'Close',
      loading: 'Loading job details...',
      summary: 'Summary',
      executions: 'Executions',
      status: 'Status',
      totalTargets: 'Total targets',
      successful: 'Successful',
      failed: 'Failed',
      pending: 'Pending',
      created: 'Created',
      started: 'Started',
      completed: 'Completed',
      noExecutions: 'No executions',
      noLogs: 'No output yet',
      liveOutput: 'Live output',
      executionStatus: {
        pending: 'Pending',
        running: 'Running',
        success: 'Success',
        failed: 'Failed'
      }
    },
    errors: {
      jobDeleteConfirm: 'Are you sure you want to delete this job?',
      jobLoadFailed: 'Job could not be loaded',
      jobLoadFailedRetry: 'Job could not be loaded. Please try again.',
      deleteFailed: 'Error deleting job'
    }
  },
  bulkAuth: {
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
  },
  security: {
    severity: {
      critical: 'Critical',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      unknown: 'Unknown'
    },
    header: {
      eyebrow: 'Security Center',
      title: 'Security Overview',
      subtitle: 'Status, events, and last scans per agent.'
    },
    badges: {
      systems: '{count, plural, one {# system} other {# systems}}',
      stable: '{count, plural, one {# stable} other {# stable}}',
      unchecked: '{count} not fully checked',
      open: '{count, plural, one {# open} other {# open}}'
    },
    states: {
      loading: 'Loading security status...',
      empty: 'No systems found.'
    },
    cveSync: {
      eyebrow: 'Vulnerabilities',
      title: 'CVE check',
      subtitle: 'Compares the installed packages with the OSV database.',
      automatic: 'Automatic: daily and whenever packages change.',
      manual: 'Manual: admins can start a check right away.',
      beta: 'Beta Phase: This system is still in development and may potentially miss some security vulnerabilities.',
      button: 'Check now',
      buttonLoading: 'Starting...',
      lastSync: 'Last check',
      stateUnknown: 'unknown',
      running: 'Check running...',
      progress: '{done, number} of {total, number} records',
      status: {
        started: 'Check started.',
        alreadyRunning: 'A check is already running.',
        forbidden: 'Only admins can start the check.',
        failed: 'The check could not be started.'
      },
      viewMirror: 'View CVE list',
      infoButton: 'How the CVE check works'
    },
    cveInfoDialog: {
      title: 'How the CVE check works',
      subtitle: 'Data source and coverage',
      source: {
        title: 'Data source',
        description: 'The server looks up the source packages of your machines in the OSV (Open Source Vulnerabilities) database.',
        api: {
          label: 'OSV API'
        }
      },
      ecosystems: {
        title: 'Supported systems',
        windows: 'Windows software is not checked.'
      },
      updateCycle: {
        title: 'When does it run?',
        description: 'Daily, when the packages of a machine change, and on demand.'
      },
      note: {
        title: 'Note:',
        description: 'The counts per severity only include what an update can fix. CVEs without an available fix are listed separately.'
      }
    },
    cveDialog: {
      title: 'CVEs on your machines',
      subtitle: 'Most severe first.',
      loading: 'Loading CVEs...',
      empty: 'No CVEs found yet.',
      searchPlaceholder: 'Search by ID or description',
      filterSeverity: 'Severity',
      filterAll: 'All',
      noResults: 'No CVEs match your filters.',
      machines: 'Machines:',
      fixable: 'Update available:',
      yes: 'Yes',
      no: 'No',
      loadMore: 'Load more'
    },
    cards: {
      status: {
        good: 'Secure',
        warn: 'Attention',
        critical: 'Critical',
        unknown: 'Not fully checked'
      },
      agent: 'Agent:',
      events: 'Events: {count}',
      lastScan: 'Last scan {distance}',
      noScan: 'No scan received'
    }
  },
  securityDetail: {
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
  },
  auditLogs: {
    header: {
      title: 'Audit Logs',
      subtitle: 'System-wide events and critical actions at a glance'
    },
    buttons: {
      refresh: 'Refresh',
      refreshing: 'Refreshing...',
      export: 'CSV Export'
    },
    stats: {
      total: 'Total',
      info: 'Info',
      warnings: 'Warnings',
      critical: 'Critical'
    },
    filterSection: {
      title: 'Filter & Search',
      showMore: 'More Filters',
      showLess: 'Less'
    },
    searchPlaceholder: 'Search by action, event type, user, machine, details...',
    filterLabels: {
      severity: 'Severity',
      action: 'Action',
      from: 'From Date',
      to: 'To Date',
      all: 'All'
    },
    activeFilters: 'Active filters:',
    filterTags: {
      severity: 'Severity:',
      action: 'Action:',
      from: 'From:',
      to: 'To:'
    },
    loading: 'Loading audit logs...',
    empty: {
      title: 'No audit logs found',
      subtitle: 'Adjust your filters or wait for new events'
    },
    details: {
      title: 'Audit Log Details',
      code: 'Executed Code',
      id: 'ID',
      action: 'Action',
      eventType: 'Event Type',
      severity: 'Severity',
      timestamp: 'Timestamp',
      user: 'User',
      machine: 'Machine',
      details: 'Details'
    },
    actions: {
      LOGIN: 'Login',
      LOGIN_FAILED: 'Login Failed',
      STEP_UP_FAILED: 'Password Confirmation Failed',
      STEP_UP_REQUIRED: 'Action Rejected: No Password Confirmation',
      COMMAND_EXEC: 'Command Execution',
      COMMAND_START: 'Command Started',
      COMMAND_END: 'Command Ended',
      SHELL_OPEN: 'Shell Opened',
      SHELL_CLOSE: 'Shell Closed',
      AGENT_EVENT: 'Agent Event',
      SESSION_CREATED: 'Session Created',
      SESSION_ENDED: 'Session Ended',
      RATE_LIMIT_EXCEEDED: 'Rate Limit Exceeded',
      REPLAY_DETECTED: 'Replay Detected',
      HMAC_FAILED: 'HMAC Validation Failed',
      BULK_PAGE_ACCESS: 'Bulk Page Access',
      BULK_JOB_CREATED: 'Bulk Job Created',
      SECURITY_SCAN_TRIGGERED: 'Security Scan Triggered',
      USER_CREATED: 'User Created',
      USER_UPDATED: 'User Updated',
      USER_DELETED: 'User Deleted',
      USER_DEACTIVATED: 'User Deactivated',
      USER_ACTIVATED: 'User Activated',
      USER_ROLE_CHANGED: 'User Role Changed',
      USER_PASSWORD_RESET: 'Password Reset',
      USER_MACHINE_ACCESS_UPDATED: 'Machine Access Updated',
      USER_LOGIN_BLOCKED: 'Login Blocked',
      MACHINE_ACCESS_DENIED: 'Machine Access Denied',
    },
    severity: {
      info: 'Info',
      warn: 'Warning',
      critical: 'Critical'
    }
  },
  shared: {
    noData: 'No data'
  },
  addAgentModal: {
    title: 'Add Agent',
    subtitle: 'Install the agent on a new system',
    quickInstall: {
      title: 'Quick install (recommended)',
      description: 'Copy this command and run it on your Linux system:',
      descriptionWindows: 'Run this command in an elevated PowerShell terminal (Run as Administrator):',
      download: 'Download install script',
      copyScript: 'Copy script',
    },
    copied: 'Copied!',
    copyFailed: 'Copy failed. Please copy manually.',
    notes: {
      title: 'Important notes:',
      root: 'The agent must run as root (sudo)',
      runAsAdmin: 'Run PowerShell as Administrator',
      windowsService: 'The agent runs as the "MaintainerAgent" Windows Service',
      secret: 'Store the generated secret key securely',
      dashboard: 'The agent appears automatically in the dashboard after installation',
      port: 'Port 3000 must be reachable from the VM system',
    },
    troubleshooting: {
      title: 'Troubleshooting (Windows)',
      description: 'If the agent does not appear in the dashboard, check the following:',
      viewLogs: 'View agent logs (last 50 lines):',
      checkService: 'Check service status:',
    },
    close: 'Close',
  },
  dashboard: {
    agentUpdate: {
      outdated: '{count, plural, one {# agent is} other {# agents are}} outdated (latest: {version}).',
      legacy: '{count, plural, one {# agent reports} other {# agents report}} no version and {count, plural, one {needs} other {need}} a one-time reinstall.',
      button: 'Update outdated agents',
      started: '{count} updates started',
    },
    loading: 'Calibrating systems...',
    hero: {
      eyebrow: 'SYSTEM OVERVIEW',
      title: 'Dashboard',
      subtitle: 'All agents and telemetry at a glance.',
    },
    stats: {
      online: '{count} online',
      total: '{count} total',
      critical: '{count} Critical',
      high: '{count} High',
      securityUpdates: '{count} Updates',
    },
    badges: {
      critical: '{count} Critical',
      high: '{count} High',
      medium: '{count} Medium',
      events: '{count, plural, one {# Event} other {# Events}}',
      updates: '{count, plural, one {# Update} other {# Updates}}',
      severityCritical: 'Critical',
      severityHigh: 'High',
      noIssues: 'No security issues',
    },
    empty: {
      title: 'No systems yet',
      subtitle: 'Install the agent or add a host to start receiving telemetry.',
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
    lastSeen: 'Last seen:',
  },
  serverSetup: {
    eyebrow: 'Server setup',
    title: 'Set your server URL',
    subtitle: 'Enter the URL that agents and browsers use to reach this server. Use your LAN IP — not the Docker container IP.',
    label: 'Server URL',
    placeholder: 'http://192.168.10.10:3000',
    hint: 'Examples: http://192.168.10.10:3000  ·  https://controlsphere.example.com  ·  http://truenas.local:3000',
    detectedHint: 'Auto-detected',
    save: 'Save and continue',
    saving: 'Saving...',
    savedFeedback: 'Saved — redirecting…',
    footnote: 'You can change this later in the settings.',
    errors: {
      saveFailed: 'Could not save the server URL.',
    },
  },
  settings: {
    eyebrow: 'Administration',
    title: 'Settings',
    subtitle: 'System-wide configuration for this ControlSphere instance.',
    tabs: {
      general: 'General',
      update: 'System Update',
      users: 'Users',
      logs: 'Logs',
      notifications: 'Notifications',
    },
    logs: {
      eyebrow: 'System',
      title: 'Log Files',
      refresh: 'Refresh',
      refreshFile: 'Reload file',
      noFiles: 'No log files found.',
      selectFile: 'Select a log file to view its contents.',
      filter: 'Filter lines…',
      copy: 'Copy to clipboard',
      download: 'Download',
      delete: 'Delete file',
      deleteConfirm: 'Confirm',
      deleteCancel: 'Cancel',
      emptyFile: 'File is empty.',
      noMatches: 'No matching lines.',
      matchCount: '{count, plural, one {# match} other {# matches}}',
    },
    serverUrl: {
      eyebrow: 'Network',
      title: 'Server URL',
      description: 'The public URL under which this server is reachable. Used by agent install scripts, WebSocket connections, and QR codes. Update this after any network reconfiguration.',
      inputLabel: 'New server URL',
      copy: 'Copy to clipboard',
      detected: 'Auto-detected from network interface',
      useDetected: 'Use this',
      save: 'Save',
      saving: 'Saving…',
      saveSuccess: 'URL saved successfully.',
      errorGeneric: 'Could not save. Expected format: http(s)://host:port',
      impactTitle: 'Affected by this setting',
      impactAgent: 'Agent install script (curl … | bash)',
      impactWs: 'WebSocket connections from running agents',
      impactInstall: 'Download URL for agent binary',
    },
    update: {
      eyebrow: 'System',
      title: 'Server Update',
      description: 'Check for and apply ControlSphere updates from the official repository.',
      version: 'Version',
      buildSha: 'Build',
      githubCommit: 'GitHub',
      lastChecked: 'Last checked',
      checkNow: 'Check now',
      checking: 'Checking...',
      upToDate: 'Your server is up to date.',
      updateAvailable: 'Update available',
      currentLabel: 'Current',
      latestLabel: 'Latest',
      commitsAhead: '{count, plural, one {# new commit} other {# new commits}} available',
      newVersion: 'A newer version is available.',
      changelog: 'Changelog',
      andMore: 'and {count} more...',
      startUpdate: 'Update server',
      dismiss: 'Dismiss',
      migrationNote: 'Database migrations are applied automatically during the update.',
      logLabel: 'Update log',
      retry: 'Retry',
      auth: {
        title: 'Confirm server update',
        description: 'The server will restart during the update. All agents reconnect automatically.',
        passwordLabel: 'Enter your password to confirm',
        passwordPlaceholder: 'Password',
        cancel: 'Cancel',
        confirm: 'Start update',
        confirming: 'Verifying...',
        errorEmpty: 'Please enter your password',
        errorWrong: 'Incorrect password',
        errorConnection: 'Connection error. Please try again.',
      },
      progress: {
        title: 'Updating ControlSphere',
        pulling: 'Pulling latest code...',
        building: 'Building application...',
        restarting: 'Restarting server...',
        waitingRestart: 'Waiting for server to come back online...',
        completed: 'Update complete!',
        completedDesc: 'ControlSphere has been updated successfully.',
        failed: 'Update failed',
        timeout: 'Server has not responded within 5 minutes. Please check your server manually.',
        close: 'Close',
        fixInstructions: 'Run this command on the server to fix the issue, then try again:',
      },
      errors: {
        checkFailed: 'Failed to check for updates.',
        updateFailed: 'Failed to start update process.',
        readOnlyFs: 'The install directory is read-only. The systemd service needs wider write permissions.',
      },
    },
  },
  userManagement: {
    eyebrow: 'Administration',
    title: 'User Management',
    subtitle: 'Manage users, roles, and machine access permissions.',
    breadcrumb: {
      settings: 'Settings',
      users: 'Users',
    },
    roles: {
      admin: 'Admin',
      user: 'User',
      viewer: 'Viewer',
    },
    roleDescriptions: {
      admin: 'Full access – user management, all machines',
      user: 'Own machines + assigned machines, terminal access',
      viewer: 'Read-only – no terminal, no commands',
    },
    table: {
      username: 'Username',
      role: 'Role',
      status: 'Status',
      machines: 'Machines',
      lastLogin: 'Last login',
      created: 'Created',
      actions: 'Actions',
      active: 'Active',
      inactive: 'Inactive',
      never: 'Never',
      noUsers: 'No users found.',
      allMachines: 'All (admin)',
    },
    create: {
      button: 'Create user',
      title: 'Create new user',
      subtitle: 'A secure password will be automatically generated.',
      username: 'Username',
      usernamePlaceholder: 'e.g. john.doe',
      role: 'Role',
      submit: 'Create user',
      creating: 'Creating...',
    },
    created: {
      title: 'User created successfully',
      subtitle: 'Save this password now — it will only be shown once.',
      warning: 'This password cannot be recovered. If lost, you must reset it.',
      password: 'Generated password',
      copied: 'Copied!',
      copy: 'Copy password',
      done: 'Done',
    },
    edit: {
      title: 'Edit user',
      role: 'Role',
      save: 'Save changes',
      saving: 'Saving...',
    },
    machines: {
      title: 'Machine access',
      subtitle: 'Assign machines this user can access.',
      available: 'Available machines',
      assigned: 'Assigned machines',
      search: 'Search machines...',
      noMachines: 'No machines available.',
      noAssigned: 'No machines assigned.',
      save: 'Save assignments',
      saving: 'Saving...',
      saved: 'Assignments saved.',
    },
    resetPassword: {
      button: 'Reset password',
      title: 'Reset password',
      titleSelf: 'Change your password',
      confirm: 'This will generate a new password and invalidate the old one. Continue?',
      submit: 'Reset password',
      resetting: 'Resetting...',
      success: 'Password has been reset.',
      warning: 'Save this password now — it will only be shown once.',
      newPassword: 'New password',
      confirmPassword: 'Confirm password',
      passwordMismatch: 'Passwords do not match.',
      passwordTooShort: 'Password must be at least 8 characters.',
      setPassword: 'Set password',
      setting: 'Setting...',
    },
    deleteUser: {
      button: 'Delete',
      title: 'Delete user',
      confirm: 'Are you sure you want to delete user "{username}"? This action cannot be undone.',
      confirmLabel: 'Type the username to confirm',
      submit: 'Delete user',
      deleting: 'Deleting...',
    },
    toggleActive: {
      activate: 'Activate',
      deactivate: 'Deactivate',
    },
    errors: {
      loadFailed: 'Failed to load users.',
      createFailed: 'Failed to create user.',
      updateFailed: 'Failed to update user.',
      deleteFailed: 'Failed to delete user.',
      resetFailed: 'Failed to reset password.',
      machinesFailed: 'Failed to update machine assignments.',
      usernameExists: 'Username already exists.',
      usernameTooShort: 'Username must be at least 2 characters.',
    },
  },

  notifications: {
    eyebrow: 'Alerts & Notifications',
    title: 'Notification Settings',
    subtitle: 'Configure email alerts for important system events. Requires an SMTP-capable email account.',
    adminOnly: 'Notifications are an admin-only feature.',

    provider: {
      eyebrow: 'Email Provider',
      title: 'SMTP Configuration',
      description: 'Connect any SMTP-capable email account. For Gmail, use an App Password (Google Account → Security → App Passwords).',
      host: 'SMTP Host',
      hostPlaceholder: 'smtp.gmail.com',
      port: 'Port',
      username: 'Username / Email',
      usernamePlaceholder: 'you@gmail.com',
      password: 'Password / App Password',
      passwordPlaceholder: '••••••••••••••••',
      passwordHint: 'Leave blank to keep existing password.',
      fromEmail: 'From Address',
      fromEmailPlaceholder: 'controlsphere@yourdomain.com',
      fromName: 'From Name',
      fromNamePlaceholder: 'ControlSphere',
      tls: 'Use TLS / STARTTLS',
      verifyCert: 'Verify TLS Certificate',
      recipients: 'Recipient Addresses',
      recipientsPlaceholder: 'admin@example.com, ops@example.com',
      recipientsHint: 'Separate multiple addresses with commas.',
      enabled: 'Enable email notifications',
      save: 'Save Configuration',
      saving: 'Saving…',
      saveSuccess: 'Configuration saved.',
      testButton: 'Send Test Email',
      testSending: 'Sending…',
      testSuccess: 'Test email sent successfully.',
      testFailed: 'Test failed',
    },

    schedule: {
      eyebrow: 'Delivery',
      title: 'Notification Schedule',
      description: 'Choose when to receive notifications. "Immediate" sends as soon as an event occurs. "Daily Digest" batches all events into a single daily summary.',
      modeLabel: 'Default delivery mode',
      modeImmediate: 'Immediate',
      modeDigest: 'Daily Digest',
      digestEnabled: 'Enable daily digest',
      digestTime: 'Send digest at',
      serverTime: '(server local time)',
      digestDays: 'On days',
      days: {
        sun: 'Sun',
        mon: 'Mon',
        tue: 'Tue',
        wed: 'Wed',
        thu: 'Thu',
        fri: 'Fri',
        sat: 'Sat',
      },
    },

    events: {
      eyebrow: 'Events',
      title: 'Event Subscriptions',
      description: 'Select which events trigger a notification and how they are delivered.',
      categories: {
        security:       'Security & Vulnerabilities',
        machines:       'Machines & Agents',
        updates:        'Updates',
        administration: 'Administration',
      },
      modes: {
        immediate: 'Immediate',
        digest:    'Digest',
        off:       'Off',
      },
      items: {
        criticalCve:            'Critical CVE Found',
        highCve:                'High CVE Found',
        securityEvent:          'Security Event Detected',
        integrityViolation:     'Integrity Violation',
        eventsResolved:         'Security Events Resolved',
        agentRegistered:        'New Agent Registered',
        agentOffline:           'Agent Went Offline',
        machineDeleted:         'Machine Deleted',
        scanCompleted:          'Security Scan Completed',
        serverUpdateAvailable:  'Server Update Available',
        machineUpdatesAvailable:'Machine Updates Available',
        userCreated:            'New User Created',
        userRoleChanged:        'User Role Changed',
        loginBlocked:           'Login Attempt Blocked',
        bulkJobCompleted:       'Bulk Job Completed',
      },
      descriptions: {
        criticalCve:            'A critical severity CVE was matched against installed packages',
        highCve:                'A high severity CVE was matched against installed packages',
        securityEvent:          'Failed authentication or suspicious activity detected',
        integrityViolation:     'File integrity or configuration drift detected on a machine',
        eventsResolved:         'One or more security events were marked as resolved',
        agentRegistered:        'A new machine connected and registered for the first time',
        agentOffline:           'A monitored machine lost connection to the server',
        machineDeleted:         'A machine was permanently removed from ControlSphere',
        scanCompleted:          'A full security scan finished with a summary of findings',
        serverUpdateAvailable:  'A new version of ControlSphere server is available on GitHub',
        machineUpdatesAvailable:'One or more managed machines have pending OS/package updates',
        userCreated:            'A new user account was created in ControlSphere',
        userRoleChanged:        "A user's role or permissions were modified",
        loginBlocked:           'A login was blocked due to deactivated account or rate limiting',
        bulkJobCompleted:       'A bulk management job finished execution across target machines',
      },
    },

    history: {
      eyebrow: 'Log',
      title: 'Notification History',
      description: 'Last 50 notification attempts.',
      empty: 'No notifications sent yet.',
      status: {
        sent:   'Sent',
        failed: 'Failed',
      },
      columns: {
        event:      'Event',
        subject:    'Subject',
        recipients: 'Recipients',
        status:     'Status',
        time:       'Time',
      },
    },

    save: 'Save All Settings',
    saving: 'Saving…',
    saved: 'Settings saved.',
    errors: {
      loadFailed:       'Failed to load notification settings.',
      saveFailed:       'Failed to save settings.',
      smtpRequired:     'SMTP host and from address are required.',
      recipientRequired:'At least one recipient address is required.',
      testFailed:       'Test email failed.',
    },
  },
}

export default messages
