const security = {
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
}

export default security
