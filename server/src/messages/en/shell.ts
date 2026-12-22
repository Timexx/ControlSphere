const shell = {
  home: 'ControlSphere, go to overview',
  machineTitle: 'Machine',
  nav: {
    label: 'Main navigation',
    overview: 'Overview',
    security: 'Security',
    commands: 'Commands',
    audit: 'Audit log',
    system: 'System',
    criticalNotice: 'critical vulnerabilities present',
    updateNotice: 'update available',
  },
  search: {
    button: 'Search or type a command',
    ctrlKey: 'Ctrl K',
  },
  approval: {
    label: 'Approval',
    end: 'End approval',
    endLabel: 'Approval, {time} left, end it',
  },
  menu: {
    title: 'User menu',
    openFor: 'User menu, signed in as {name}',
    unknownUser: 'Name unknown',
    language: 'Language',
    languageFailed: 'The language could not be changed.',
    addMachine: 'Add machine',
    logout: 'Sign out',
    logoutFailed: 'Signing out did not work. Please try again.',
  },
  roles: {
    admin: 'Administrator',
    user: 'User',
    viewer: 'View only',
  },
  session: {
    remaining: 'Session ends in',
    minutes: '{count, plural, one {# minute} other {# minutes}}',
    unknown: 'Unknown',
    extend: 'Extend',
    extendFailed: 'The session could not be extended.',
  },
  appearance: {
    label: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
  },
  palette: {
    title: 'Search and commands',
    results: 'Results',
    terminal: 'Terminal on {name}',
    action: 'Action',
    page: 'Page',
    offline: 'offline',
    loading: 'Loading machines …',
    machinesFailed: 'The machines could not be loaded.',
    empty: 'No match. Try a machine name or "Terminal".',
  },
  aside: {
    close: 'Close',
  },
  connection: {
    lost: 'The connection to the server is gone.',
    lostHint: 'The view is not updating right now. Reconnecting.',
  },
  expiry: {
    title: 'Session is about to expire',
    description: 'You will be signed out automatically in a moment.',
    seconds: '{seconds, plural, one {# second} other {# seconds}} left',
  },
}

export default shell
