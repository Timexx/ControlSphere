/**
 * Titles, descriptions and detail labels of all notifications (German / English).
 * Messages reported by agents are inserted unchanged.
 */

export interface JobResult {
  name: string
  total: number
  succeeded: number
  failed: number
}

export interface NotificationTexts {
  labels: {
    type: string
    packages: string
    packageUpdates: string
    securityPatches: string
    commitsAhead: string
    username: string
    role: string
    newRole: string
    previousRole: string
    hostname: string
    resolved: string
    succeeded: string
    failed: string
    total: string
  }
  unknownUser: string
  securityEvent: { title: (message: string) => string; description: (host: string) => string }
  vulnerabilities: {
    criticalTitle: (count: number, host: string) => string
    highTitle: (count: number, host: string) => string
    description: (host: string, critical: number, high: number) => string
    truncated: (shown: number, total: number) => string
    fixedIn: (version: string) => string
  }
  scanCompleted: { title: (host: string) => string; description: (packages: number) => string }
  machineUpdates: { title: (count: number, host: string) => string; description: (host: string) => string }
  serverUpdate: { title: string; description: (aheadBy: number) => string }
  userCreated: { title: (user: string) => string; description: string }
  userRoleChanged: { title: (user: string) => string; description: string }
  userDeactivated: { title: (user: string) => string; description: string }
  loginBlocked: { title: string; description: (user: string) => string }
  machineDeleted: { title: (host: string) => string; description: string }
  jobSucceeded: { title: (name: string) => string; description: (job: JobResult) => string }
  jobFailed: { title: (name: string) => string; description: (job: JobResult) => string }
  jobAborted: { title: (name: string) => string; description: (job: JobResult) => string }
  agentRegistered: { title: (host: string) => string; description: string }
  agentOffline: { title: (host: string) => string; description: (host: string) => string }
  eventsResolved: { title: (count: number) => string; description: (host: string) => string }
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

const en: NotificationTexts = {
  labels: {
    type: 'Type',
    packages: 'Packages',
    packageUpdates: 'Package Updates',
    securityPatches: 'Security Patches',
    commitsAhead: 'Commits ahead',
    username: 'Username',
    role: 'Role',
    newRole: 'New Role',
    previousRole: 'Previous Role',
    hostname: 'Hostname',
    resolved: 'Resolved',
    succeeded: 'Succeeded',
    failed: 'Failed',
    total: 'Total',
  },
  unknownUser: 'unknown',
  securityEvent: {
    title: message => `Security Event: ${message}`,
    description: host => `A security event was detected on ${host}.`,
  },
  vulnerabilities: {
    criticalTitle: (n, host) => `${n} New Critical ${plural(n, 'Vulnerability', 'Vulnerabilities')} on ${host}`,
    highTitle: (n, host) => `${n} New High ${plural(n, 'Vulnerability', 'Vulnerabilities')} on ${host}`,
    description: (host, critical, high) =>
      `New fixable vulnerabilities were found on ${host}: ${critical} critical, ${high} high.`,
    truncated: (shown, total) => `Showing ${shown} of ${total}.`,
    fixedIn: version => `fixed in ${version}`,
  },
  scanCompleted: {
    title: host => `Security Scan Completed: ${host}`,
    description: n => `Scan finished. ${n} ${plural(n, 'package', 'packages')} analysed.`,
  },
  machineUpdates: {
    title: (n, host) => `${n} ${plural(n, 'Update', 'Updates')} Available: ${host}`,
    description: host => `Package updates are available on ${host}.`,
  },
  serverUpdate: {
    title: 'Server Update Available',
    description: n => `A new version of ControlSphere is available (${n} ${plural(n, 'commit', 'commits')} ahead).`,
  },
  userCreated: {
    title: user => `New User Created: ${user}`,
    description: 'A new user account was created in ControlSphere.',
  },
  userRoleChanged: {
    title: user => `User Role Changed: ${user}`,
    description: 'A user\'s role was updated in ControlSphere.',
  },
  userDeactivated: {
    title: user => `User Deactivated: ${user}`,
    description: 'A user account was deactivated.',
  },
  loginBlocked: {
    title: 'Login Attempt Blocked',
    description: user => `A login attempt was blocked for user: ${user}.`,
  },
  machineDeleted: {
    title: host => `Machine Deleted: ${host}`,
    description: 'A machine was permanently removed from ControlSphere.',
  },
  jobSucceeded: {
    title: name => `Bulk Job Succeeded: ${name}`,
    description: ({ succeeded, total }) =>
      succeeded === total
        ? `The job succeeded on ${total === 1 ? '1 machine' : `all ${total} machines`}.`
        : `The job succeeded on ${succeeded} of ${total} machines.`,
  },
  jobFailed: {
    title: name => `Bulk Job Failed: ${name}`,
    description: ({ failed, total }) => `The job failed on ${failed} of ${total} ${plural(total, 'machine', 'machines')}.`,
  },
  jobAborted: {
    title: name => `Bulk Job Aborted: ${name}`,
    description: ({ succeeded, failed, total }) =>
      `The job was aborted. Succeeded: ${succeeded}, failed: ${failed}, out of ${total} ${plural(total, 'machine', 'machines')}.`,
  },
  agentRegistered: {
    title: host => `New Agent Registered: ${host}`,
    description: 'A new machine has connected and registered with ControlSphere for the first time.',
  },
  agentOffline: {
    title: host => `Agent Went Offline: ${host}`,
    description: host => `The machine ${host} lost connection to ControlSphere.`,
  },
  eventsResolved: {
    title: n => `${n} Security ${plural(n, 'Event', 'Events')} Resolved`,
    description: host => `Security events were marked as resolved on ${host}.`,
  },
}

const de: NotificationTexts = {
  labels: {
    type: 'Typ',
    packages: 'Pakete',
    packageUpdates: 'Paket-Updates',
    securityPatches: 'Sicherheitsupdates',
    commitsAhead: 'Neue Commits',
    username: 'Benutzername',
    role: 'Rolle',
    newRole: 'Neue Rolle',
    previousRole: 'Bisherige Rolle',
    hostname: 'Hostname',
    resolved: 'Behoben',
    succeeded: 'Erfolgreich',
    failed: 'Fehlgeschlagen',
    total: 'Gesamt',
  },
  unknownUser: 'unbekannt',
  securityEvent: {
    title: message => `Sicherheitsereignis: ${message}`,
    description: host => `Auf ${host} wurde ein Sicherheitsereignis erkannt.`,
  },
  vulnerabilities: {
    criticalTitle: (n, host) => `${n} neue kritische ${plural(n, 'Schwachstelle', 'Schwachstellen')} auf ${host}`,
    highTitle: (n, host) =>
      `${n} neue ${plural(n, 'Schwachstelle', 'Schwachstellen')} mit hohem Schweregrad auf ${host}`,
    description: (host, critical, high) =>
      `Auf ${host} wurden neue behebbare Schwachstellen gefunden: ${critical} kritisch, ${high} hoch.`,
    truncated: (shown, total) => `Angezeigt werden ${shown} von ${total}.`,
    fixedIn: version => `behoben in ${version}`,
  },
  scanCompleted: {
    title: host => `Sicherheitsscan abgeschlossen: ${host}`,
    description: n => `Der Scan ist fertig. ${n} ${plural(n, 'Paket', 'Pakete')} geprüft.`,
  },
  machineUpdates: {
    title: (n, host) => `${n} ${plural(n, 'Update', 'Updates')} verfügbar: ${host}`,
    description: host => `Auf ${host} sind Paket-Updates verfügbar.`,
  },
  serverUpdate: {
    title: 'Server-Update verfügbar',
    description: n =>
      `Eine neue Version von ControlSphere ist verfügbar (${n} ${plural(n, 'neuer Commit', 'neue Commits')}).`,
  },
  userCreated: {
    title: user => `Neuer Benutzer angelegt: ${user}`,
    description: 'In ControlSphere wurde ein neues Benutzerkonto angelegt.',
  },
  userRoleChanged: {
    title: user => `Benutzerrolle geändert: ${user}`,
    description: 'In ControlSphere wurde die Rolle eines Benutzers geändert.',
  },
  userDeactivated: {
    title: user => `Benutzer deaktiviert: ${user}`,
    description: 'Ein Benutzerkonto wurde deaktiviert.',
  },
  loginBlocked: {
    title: 'Anmeldeversuch blockiert',
    description: user => `Ein Anmeldeversuch des Benutzers ${user} wurde blockiert.`,
  },
  machineDeleted: {
    title: host => `Maschine gelöscht: ${host}`,
    description: 'Eine Maschine wurde dauerhaft aus ControlSphere entfernt.',
  },
  jobSucceeded: {
    title: name => `Bulk-Job erfolgreich: ${name}`,
    description: ({ succeeded, total }) =>
      succeeded === total
        ? `Der Job war auf ${total === 1 ? '1 Maschine' : `allen ${total} Maschinen`} erfolgreich.`
        : `Der Job war auf ${succeeded} von ${total} Maschinen erfolgreich.`,
  },
  jobFailed: {
    title: name => `Bulk-Job fehlgeschlagen: ${name}`,
    description: ({ failed, total }) =>
      `Der Job ist auf ${failed} von ${total} ${plural(total, 'Maschine', 'Maschinen')} fehlgeschlagen.`,
  },
  jobAborted: {
    title: name => `Bulk-Job abgebrochen: ${name}`,
    description: ({ succeeded, failed, total }) =>
      `Der Job wurde abgebrochen. Erfolgreich: ${succeeded}, fehlgeschlagen: ${failed}, von ${total} ${plural(total, 'Maschine', 'Maschinen')}.`,
  },
  agentRegistered: {
    title: host => `Neuer Agent registriert: ${host}`,
    description: 'Eine neue Maschine hat sich erstmals bei ControlSphere registriert.',
  },
  agentOffline: {
    title: host => `Agent offline: ${host}`,
    description: host => `Die Maschine ${host} hat die Verbindung zu ControlSphere verloren.`,
  },
  eventsResolved: {
    title: n => `${n} ${plural(n, 'Sicherheitsereignis', 'Sicherheitsereignisse')} behoben`,
    description: host => `Auf ${host} wurden Sicherheitsereignisse als behoben markiert.`,
  },
}

export function getNotificationTexts(lang: string): NotificationTexts {
  return lang === 'de' ? de : en
}
