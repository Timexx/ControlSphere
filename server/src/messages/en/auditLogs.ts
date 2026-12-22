const auditLogs = {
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
}

export default auditLogs
