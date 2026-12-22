const bulkManagement = {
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
}

export default bulkManagement
