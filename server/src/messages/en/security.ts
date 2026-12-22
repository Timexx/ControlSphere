const security = {
  severity: {
    critical: 'critical',
    high: 'high',
    medium: 'medium',
    low: 'low',
    info: 'note',
    unknown: 'unknown'
  },
  page: {
    loading: 'Loading the security status',
    failed: 'The security status could not be loaded.',
    empty: 'No machines yet',
    stale: 'These numbers are not up to date right now.',
    retry: 'Try again'
  },
  headline: {
    kernel: 'Almost everything comes down to the kernel.',
    kernelShare: 'It causes {count, number} of {total, number} critical vulnerabilities.',
    kernelShareAtLeast: 'It causes at least {count, number} of {total, number} critical vulnerabilities.',
    critical: '{count, plural, one {# critical vulnerability} other {# critical vulnerabilities}} on {machines, plural, one {# machine} other {# machines}}.',
    criticalOnly: '{count, plural, one {# critical vulnerability is open.} other {# critical vulnerabilities are open.}}',
    criticalMachines: '{count, plural, one {# machine has critical vulnerabilities.} other {# machines have critical vulnerabilities.}}',
    high: '{count, plural, one {# high vulnerability is open.} other {# high vulnerabilities are open.}}',
    noCritical: 'No critical vulnerability is waiting for an update.',
    findings: '{count, plural, one {# machine has open findings.} other {# machines have open findings.}}',
    noGaps: 'No critical or high vulnerability is waiting for an update.',
    calm: 'No critical or high vulnerability open.',
    clean: 'Everything that was checked is fine.',
    noneChecked: 'No machine is fully checked yet.',
    unknown: 'How many vulnerabilities are open is unknown right now.',
    unchecked: '{count, plural, one {# machine is not fully checked.} other {# machines are not fully checked.}}'
  },
  dots: {
    label: '{count, plural, one {# critical vulnerability} other {# critical vulnerabilities}}, one dot each',
    kernel: '{count, number} in the Linux kernel',
    kernelAtLeast: 'at least {count, number} in the Linux kernel',
    other: '{count, number} in other sources',
    explanation: 'Each dot is a critical vulnerability that an update closes.'
  },
  sources: {
    title: 'What helps most',
    loading: 'Loading the sources',
    failed: 'The sources could not be loaded.',
    none: 'No known vulnerability has an update waiting.',
    noneWithSeverity: 'No vulnerability of this severity has an update waiting.',
    filter: {
      label: 'Severity',
      critical: 'Critical',
      high: 'With high',
      all: 'All'
    },
    critical: '{count, number} critical',
    high: '{count, number} high',
    other: '{count, number} more',
    affected: '{count, plural, one {Affects # machine:} other {Affects # machines:}}',
    unknownMachine: 'Unknown machine',
    more: 'Show more ({count})',
    counting: 'Each vulnerability counts once per source, however many machines have it.',
    unfixed: '{count, plural, one {# more vulnerability has no update yet. There is nothing to do about it for now.} other {# more vulnerabilities have no update yet. There is nothing to do about them for now.}}',
    updateMany: 'Update several machines'
  },
  findings: {
    title: 'Open findings',
    failed: 'The findings could not be loaded.',
    machines: 'Affected machines',
    showAll: 'Show all {count, number}'
  },
  machines: {
    title: 'Machines',
    status: {
      good: 'Fine',
      warn: 'Attention',
      critical: 'Critical',
      unknown: 'Not fully checked'
    },
    securityUpdates: '{count, plural, one {# security update} other {# security updates}}',
    openFindings: '{count, plural, one {# open finding} other {# open findings}}',
    online: 'Online',
    offline: 'Offline, not being checked',
    lastScan: 'Last scan {time}',
    noScan: 'No scan received yet',
    showAll: 'Show all {count, number}'
  },
  coverage: {
    title: 'Coverage',
    machine: 'Machine',
    columns: {
      packages: 'Packages',
      integrity: 'Files',
      config: 'SSH',
      logins: 'Logins',
      vulnerabilities: 'CVE'
    },
    state: {
      ok: 'Fine',
      finding: 'Finding',
      offline: 'Offline, not checked',
      inactive: 'Not checked',
      error: 'Check failed',
      stale: 'Result outdated',
      unknown: 'Unknown'
    },
    open: 'Open the {check} finding on {machine}',
    showAll: 'Show all {count, number}',
    legend: 'A dash means not checked, not safe. The clock stands for an outdated result, the cross for a failed check.'
  },
  database: {
    title: 'Vulnerability database',
    stateFailed: 'The state of the check is not available.',
    lastSync: 'Last check',
    entries: 'Records',
    unknown: 'unknown',
    running: 'Check running',
    progress: '{done, number} of {total, number} records',
    lastError: 'The check failed: {error}',
    automatic: 'Runs daily and whenever packages change. You can also start it right away.',
    automaticOnly: 'Runs daily and whenever packages change. Only admins can start it right away.',
    start: 'Check now',
    showList: 'View CVE list',
    how: 'How the check works',
    started: 'Check started',
    alreadyRunning: 'A check is already running',
    forbidden: 'Only admins can start the check.',
    serverStarting: 'The server is still starting. Try again in a moment.',
    startFailed: 'The check could not be started.'
  },
  list: {
    title: 'CVEs on your machines',
    description: 'Most severe first.',
    search: 'Search by ID or description',
    severity: 'Severity',
    allSeverities: 'All severities',
    shown: '{shown, number} of {total, number}',
    machines: '{count, plural, one {# machine} other {# machines}}',
    fixable: 'Update available',
    notFixable: 'No update yet',
    published: 'Published {date}',
    empty: 'No CVEs found yet.',
    noMatch: 'No CVEs match your filters.'
  },
  info: {
    title: 'How the check works',
    source: 'The server looks up the source packages of your machines in the OSV (Open Source Vulnerabilities) database.',
    systems: 'Debian, Ubuntu, Alpine, Rocky Linux and AlmaLinux are supported. Windows software is not checked.',
    when: 'It runs daily, when the packages of a machine change, and on demand.',
    counting: 'The numbers per severity only include what an update can fix. CVEs without an update are named separately.',
    limits: 'The check can miss vulnerabilities.'
  }
}

export default security
