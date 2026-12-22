/** All texts of the mails (German / English). Messages reported by agents are inserted unchanged. */

import deMessages from '../../messages/de/notifications'
import enMessages from '../../messages/en/notifications'
import type { NotificationEventKey } from '../email-templates'

export interface EmailStrings {
  locale: string
  change: string
  and: string
  words: string[]
  more: (n: number) => string
  time: (time: string) => string
  /** Names of the events as the settings page shows them */
  events: Record<NotificationEventKey, string>
  severities: Record<string, string>
  roles: Record<string, string>
  weekdays: string[]
  open: string
  openMachine: (host: string) => string

  report: {
    updatesHead: (word: string, n: number) => string
    restartHead: (word: string, n: number) => string
    findingsHead: (word: string, n: number) => string
    offlineHead: (word: string, n: number) => string
    calm: string
    plain: string
    quiet: (word: string, n: number) => string
    offline: (word: string, n: number) => string
    quietAndOffline: (quiet: string, quietCount: number, offline: string, offlineCount: number) => string
    updatesSubject: (n: number) => string
    restartSubject: (n: number) => string
    findingsSubject: (n: number) => string
    offlineSubject: (n: number) => string
    andOffline: (n: number) => string
    eventsSubject: (n: number) => string
    closes: (n: number) => string
    todo: string
    update: (n: number) => string
    closesFor: (hosts: string, critical: number) => string
    restart: string
    restartDetail: (hosts: string) => string
    ssh: { password: string; root: string }
    findingDetail: (n: number, severity: string) => string
    reinstall: string
    allOffline: (hosts: string, n: number) => string
    pulse: string
    busiest: (host: string, percent: number, time: string) => string
    pulseLabel: string
    since: string
    schedule: (time: string, days: string) => string
    everyDay: string
    noSchedule: string
  }

  /** One line for the same kind of entry on one or several machines */
  grouped: {
    failedLogins: (where: string) => string
    message: (message: string, where: string) => string
    events: Record<NotificationEventKey, (where: string, n: number) => string>
    attempts: (counts: string) => string
  }

  immediate: {
    because: (label: string) => string
    becauseFailed: string
    viewUpdate: (host: string) => string
    viewEvent: string
    affected: string
    installed: string
    fixedIn: string
    fixedInLine: (version: string) => string
    critical: (word: string, n: number, host: string) => string
    high: (word: string, n: number, host: string) => string
    criticalSubject: (host: string, n: number, source: string | null) => string
    highSubject: (host: string, n: number, source: string | null) => string
    oneUpdate: (source: string, n: number) => string
    shown: (shown: number, total: number) => string
    offline: (host: string) => string
    offlineSubject: (host: string) => string
    othersRun: string
    othersOffline: (n: number) => string
    lastSeen: string
    lastSeenAt: (time: string) => string
    lastValues: string
    values: (cpu: number, ram: number) => string
    wasUp: string
    duration: (seconds: number) => string
    offlineHint: (host: string) => string
    offlinePulse: (host: string, time: string | null) => string
    offlinePulseLabel: (host: string) => string
    loginsHead: (word: string, n: number, host: string) => string
    sameAddress: string
    loginsSubject: (host: string, n: number) => string
    from: string
    thisIs: (host: string) => string
    attempts: string
    lastAttempt: string
    severity: string
    wasThisYou: string
    markResolved: (source: string) => string
    eventHead: (host: string) => string
    integrityHead: (host: string) => string
    fileHead: (host: string) => string
    fileSubject: (host: string) => string
    file: string
    finding: string
    jobFailed: (name: string, where: string) => string
    jobFailedSubject: (name: string, where: string) => string
    jobAborted: (name: string) => string
    jobSucceeded: (name: string) => string
    jobCounts: (succeeded: number, total: number) => string
    untouched: (hosts: string, n: number) => string
    sequence: string
    machines: (n: number) => string
    states: Record<'SUCCESS' | 'FAILED' | 'SKIPPED' | 'ABORTED' | 'PENDING' | 'RUNNING', string>
    userCreatedSubject: (user: string) => string
    access: (user: string) => string
    createdAs: (role: string, by: string | null) => string
    viewerHint: string
    manageUsers: string
    roleNow: (user: string, role: string) => string
    roleBefore: (role: string, by: string | null) => string
    deactivated: (user: string) => string
    blocked: (user: string) => string
    changedBy: (by: string) => string
    address: string
    registered: (host: string) => string
    registeredSub: string
    deleted: (host: string) => string
    deletedSub: string
    serverHead: string
    serverSub: (n: number) => string
    viewServerUpdate: string
  }

  test: {
    subject: string
    preheader: string
    heading: [string, string]
    text: string
    button: string
    footer: string
  }
}

const s = (n: number) => (n === 1 ? '' : 's')
const maschinen = (n: number) => `${n} ${n === 1 ? 'Maschine' : 'Maschinen'}`
const machines = (n: number) => `${n} machine${s(n)}`
const duration = (seconds: number, day: [string, string], hour: [string, string], minute: [string, string]) => {
  const [value, unit] = seconds >= 86_400 ? [Math.floor(seconds / 86_400), day]
    : seconds >= 3600 ? [Math.floor(seconds / 3600), hour]
      : [Math.floor(seconds / 60), minute]
  return `${value} ${value === 1 ? unit[0] : unit[1]}`
}

const de: EmailStrings = {
  locale: 'de-DE',
  change: 'Ändern',
  and: 'und',
  words: ['keine', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'],
  more: n => `und ${n} weitere`,
  time: time => `${time} Uhr`,
  events: deMessages.events.items,
  severities: { critical: 'kritisch', high: 'hoch', medium: 'mittel', low: 'niedrig', info: 'Info', unknown: 'unbekannt' },
  roles: { admin: 'Administrator', user: 'Benutzer', viewer: 'Betrachter' },
  weekdays: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
  open: 'ControlSphere öffnen',
  openMachine: host => `${host} ansehen`,
  report: {
    updatesHead: (word, n) => `${word} ${n === 1 ? 'Maschine braucht' : 'Maschinen brauchen'} Updates.`,
    restartHead: (word, n) => `${word} ${n === 1 ? 'Maschine wartet' : 'Maschinen warten'} auf den Neustart.`,
    findingsHead: (word, n) => `${word} ${n === 1 ? 'Maschine hat' : 'Maschinen haben'} offene Warnungen.`,
    offlineHead: (word, n) => `${word} ${n === 1 ? 'Maschine ist' : 'Maschinen sind'} offline.`,
    calm: 'Alles läuft ruhig.',
    plain: 'Dein Bericht.',
    quiet: (word, n) => `${word} ${n === 1 ? 'läuft' : 'laufen'} ruhig.`,
    offline: (word, n) => `${word} ${n === 1 ? 'ist' : 'sind'} offline.`,
    quietAndOffline: (quiet, q, offline, o) =>
      `${quiet} ${q === 1 ? 'läuft' : 'laufen'} ruhig, ${offline} ${o === 1 ? 'ist' : 'sind'} offline.`,
    updatesSubject: n => `${maschinen(n)} ${n === 1 ? 'braucht' : 'brauchen'} Updates`,
    restartSubject: n => `${maschinen(n)} ${n === 1 ? 'wartet' : 'warten'} auf den Neustart`,
    findingsSubject: n => `${maschinen(n)} ${n === 1 ? 'hat' : 'haben'} offene Warnungen`,
    offlineSubject: n => `${maschinen(n)} ${n === 1 ? 'ist' : 'sind'} offline`,
    andOffline: n => `${n} ${n === 1 ? 'ist' : 'sind'} offline`,
    eventsSubject: n => `${n} ${n === 1 ? 'Ereignis' : 'Ereignisse'} seit dem letzten Bericht`,
    closes: n => `Schließt ${n} kritische ${n === 1 ? 'Lücke' : 'Lücken'}.`,
    todo: 'Zu tun',
    update: n => `${maschinen(n)} aktualisieren`,
    closesFor: (hosts, critical) =>
      critical ? `${hosts}. Schließt ${critical} kritische ${critical === 1 ? 'Lücke' : 'Lücken'}.` : `${hosts}. Sicherheitsupdates stehen an.`,
    restart: 'Neustart nachholen',
    restartDetail: hosts => `${hosts}. Erst danach sind die Updates aktiv.`,
    ssh: { password: 'SSH-Anmeldung mit Passwort abschalten', root: 'SSH-Anmeldung als root abschalten' },
    findingDetail: (n, severity) => `${maschinen(n)}, Schweregrad ${severity}`,
    reinstall: 'Agent neu installieren',
    allOffline: (hosts, n) => `${hosts}, ${n === 1 ? 'offline' : n === 2 ? 'beide offline' : 'alle offline'}`,
    pulse: 'Alle Maschinen, letzte 24 Stunden.',
    busiest: (host, percent, time) => `Am meisten los war auf ${host}: ${percent} % gegen ${time} Uhr.`,
    pulseLabel: 'Verlauf der letzten 24 Stunden',
    since: 'Seit dem letzten Bericht',
    schedule: (time, days) => `Dein Bericht kommt um ${time} Uhr: ${days}. Gibt es nichts zu melden, kommt keiner.`,
    everyDay: 'jeden Tag',
    noSchedule: 'Gibt es nichts zu melden, kommt kein Bericht.',
  },
  grouped: {
    failedLogins: where => `Fehlgeschlagene Anmeldungen auf ${where}`,
    message: (message, where) => `${message} auf ${where}`,
    events: {
      criticalCve: where => `Neue kritische Lücken auf ${where}`,
      highCve: where => `Neue Lücken mit hohem Schweregrad auf ${where}`,
      securityEvent: (where, n) => `${n} Sicherheitsereignisse auf ${where}`,
      integrityViolation: (where, n) => `${n} geänderte Dateien auf ${where}`,
      eventsResolved: where => `Sicherheitsereignisse behoben auf ${where}`,
      agentRegistered: where => `Neue Agents: ${where}`,
      agentOffline: where => `Offline gegangen: ${where}`,
      machineDeleted: where => `Gelöscht: ${where}`,
      scanCompleted: where => `Sicherheitsscan abgeschlossen auf ${where}`,
      serverUpdateAvailable: () => 'Server-Update verfügbar',
      machineUpdatesAvailable: where => `Updates verfügbar auf ${where}`,
      userCreated: (_, n) => `${n} neue Benutzer`,
      userRoleChanged: (_, n) => `${n} geänderte Rollen`,
      loginBlocked: (_, n) => `${n} blockierte Anmeldungen`,
      bulkJobCompleted: (_, n) => `${n} abgeschlossene Aufträge`,
    },
    attempts: counts => `${counts} Versuche`,
  },
  immediate: {
    because: label => `Kommt sofort, weil „${label}“ auf sofort steht.`,
    becauseFailed: 'Kommt sofort, weil ein Auftrag fehlgeschlagen ist. Erfolgreiche stehen im Bericht.',
    viewUpdate: host => `Update auf ${host} ansehen`,
    viewEvent: 'Ereignis ansehen',
    affected: 'Was ist betroffen',
    installed: 'Installiert',
    fixedIn: 'Behoben in',
    fixedInLine: version => `behoben in ${version}`,
    critical: (word, n, host) => `${word} ${n === 1 ? 'neue kritische Lücke' : 'neue kritische Lücken'} auf ${host}.`,
    high: (word, n, host) => `${word} ${n === 1 ? 'neue Lücke' : 'neue Lücken'} mit hohem Schweregrad auf ${host}.`,
    criticalSubject: (host, n, source) =>
      `${host}: ${n} ${n === 1 ? 'neue kritische Lücke' : 'neue kritische Lücken'}${source ? ` in ${source}` : ''}`,
    highSubject: (host, n, source) =>
      `${host}: ${n} ${n === 1 ? 'neue Lücke' : 'neue Lücken'} mit hohem Schweregrad${source ? ` in ${source}` : ''}`,
    oneUpdate: (source, n) => `Ein Update von ${source} schließt ${n === 1 ? 'sie' : n === 2 ? 'beide' : 'alle'}.`,
    shown: (shown, total) => `Angezeigt werden ${shown} von ${total}.`,
    offline: host => `${host} ist offline.`,
    offlineSubject: host => `${host} ist offline`,
    othersRun: 'Alle anderen laufen weiter.',
    othersOffline: n => `${n} ${n === 1 ? 'weitere Maschine ist' : 'weitere Maschinen sind'} auch offline.`,
    lastSeen: 'Letztes Lebenszeichen',
    lastSeenAt: time => `Letztes Lebenszeichen um ${time} Uhr.`,
    lastValues: 'Letzte Werte',
    values: (cpu, ram) => `CPU ${cpu} %, RAM ${ram} %`,
    wasUp: 'Lief zuvor',
    duration: seconds => duration(seconds, ['Tag', 'Tage'], ['Stunde', 'Stunden'], ['Minute', 'Minuten']),
    offlineHint: host => `Meist steckt ein Neustart oder das Netzwerk dahinter. Sobald ${host} zurück ist, siehst du es in der Übersicht.`,
    offlinePulse: (host, time) => `${host}, letzte Stunde.${time ? ` Seit ${time} Uhr kommt nichts mehr.` : ''}`,
    offlinePulseLabel: host => `Verlauf von ${host}`,
    loginsHead: (word, n, host) => `${word} ${n === 1 ? 'fehlgeschlagene Anmeldung' : 'fehlgeschlagene Anmeldungen'} auf ${host}.`,
    sameAddress: 'Alle von derselben Adresse.',
    loginsSubject: (host, n) => `${host}: ${n} ${n === 1 ? 'fehlgeschlagene Anmeldung' : 'fehlgeschlagene Anmeldungen'}`,
    from: 'Von',
    thisIs: host => `Das ist ${host}`,
    attempts: 'Versuche',
    lastAttempt: 'Letzter Versuch',
    severity: 'Schweregrad',
    wasThisYou: 'Warst du das?',
    markResolved: source => `Dann markiere das Ereignis als erledigt. Wenn nicht, sieh nach, was auf ${source} gerade läuft.`,
    eventHead: host => `Sicherheitsereignis auf ${host}.`,
    integrityHead: host => `Integritätsverletzung auf ${host}.`,
    fileHead: host => `Eine Datei auf ${host} wurde geändert.`,
    fileSubject: host => `${host}: Datei geändert`,
    file: 'Datei',
    finding: 'Befund',
    jobFailed: (name, where) => `„${name}“ ist auf ${where} fehlgeschlagen.`,
    jobFailedSubject: (name, where) => `„${name}“ ist auf ${where} fehlgeschlagen`,
    jobAborted: name => `„${name}“ wurde abgebrochen.`,
    jobSucceeded: name => `„${name}“ ist fertig.`,
    jobCounts: (succeeded, total) => `Erfolgreich auf ${succeeded} von ${maschinen(total)}.`,
    untouched: (hosts, n) => `${hosts} ${n === 1 ? 'blieb' : 'blieben'} unberührt.`,
    sequence: 'Ablauf',
    machines: maschinen,
    states: { SUCCESS: 'fertig', FAILED: 'fehlgeschlagen', SKIPPED: 'angehalten', ABORTED: 'abgebrochen', PENDING: 'offen', RUNNING: 'läuft' },
    userCreatedSubject: user => `Neuer Benutzer: ${user}`,
    access: user => `${user} hat jetzt Zugang.`,
    createdAs: (role, by) => `Als ${role}${by ? `, angelegt von ${by}` : ''}.`,
    viewerHint: 'Betrachter sehen alles, können aber nichts auslösen. War das nicht so gedacht, entziehe den Zugang in der Benutzerverwaltung.',
    manageUsers: 'Benutzer verwalten',
    roleNow: (user, role) => `${user} ist jetzt ${role}.`,
    roleBefore: (role, by) => `Vorher ${role}${by ? `, geändert von ${by}` : ''}.`,
    deactivated: user => `${user} wurde deaktiviert.`,
    blocked: user => `Anmeldung von ${user} blockiert.`,
    changedBy: by => `Geändert von ${by}.`,
    address: 'Adresse',
    registered: host => `${host} ist neu dabei.`,
    registeredSub: 'Der Agent hat sich zum ersten Mal gemeldet.',
    deleted: host => `${host} wurde entfernt.`,
    deletedSub: 'Die Maschine ist dauerhaft aus ControlSphere gelöscht.',
    serverHead: 'Für ControlSphere gibt es ein Update.',
    serverSub: n => `${n} ${n === 1 ? 'neuer Commit' : 'neue Commits'}.`,
    viewServerUpdate: 'Update ansehen',
  },
  test: {
    subject: 'Test: E-Mails kommen an',
    preheader: 'Mehr ist nicht zu tun.',
    heading: ['Es funktioniert.', 'ControlSphere kann dich jetzt erreichen.'],
    text: 'Dringendes kommt sofort, alles andere gesammelt im Bericht. Was wohin gehört, stellst du unter System ein.',
    button: 'Benachrichtigungen einstellen',
    footer: 'Ausgelöst über „Testmail senden“.',
  },
}

const en: EmailStrings = {
  locale: 'en-GB',
  change: 'Change',
  and: 'and',
  words: ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
  more: n => `and ${n} more`,
  time: time => time,
  events: enMessages.events.items,
  severities: { critical: 'critical', high: 'high', medium: 'medium', low: 'low', info: 'info', unknown: 'unknown' },
  roles: { admin: 'administrator', user: 'user', viewer: 'viewer' },
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  open: 'Open ControlSphere',
  openMachine: host => `View ${host}`,
  report: {
    updatesHead: (word, n) => `${word} ${n === 1 ? 'machine needs' : 'machines need'} updates.`,
    restartHead: (word, n) => `${word} ${n === 1 ? 'machine is' : 'machines are'} waiting for a restart.`,
    findingsHead: (word, n) => `${word} ${n === 1 ? 'machine has' : 'machines have'} open warnings.`,
    offlineHead: (word, n) => `${word} ${n === 1 ? 'machine is' : 'machines are'} offline.`,
    calm: 'Everything runs quietly.',
    plain: 'Your report.',
    quiet: (word, n) => `${word} ${n === 1 ? 'runs' : 'run'} quietly.`,
    offline: (word, n) => `${word} ${n === 1 ? 'is' : 'are'} offline.`,
    quietAndOffline: (quiet, q, offline, o) =>
      `${quiet} ${q === 1 ? 'runs' : 'run'} quietly, ${offline} ${o === 1 ? 'is' : 'are'} offline.`,
    updatesSubject: n => `${machines(n)} ${n === 1 ? 'needs' : 'need'} updates`,
    restartSubject: n => `${machines(n)} ${n === 1 ? 'is' : 'are'} waiting for a restart`,
    findingsSubject: n => `${machines(n)} ${n === 1 ? 'has' : 'have'} open warnings`,
    offlineSubject: n => `${machines(n)} ${n === 1 ? 'is' : 'are'} offline`,
    andOffline: n => `${n} ${n === 1 ? 'is' : 'are'} offline`,
    eventsSubject: n => `${n} event${s(n)} since the last report`,
    closes: n => `Closes ${n} critical ${n === 1 ? 'vulnerability' : 'vulnerabilities'}.`,
    todo: 'To do',
    update: n => `Update ${machines(n)}`,
    closesFor: (hosts, critical) =>
      critical ? `${hosts}. Closes ${critical} critical ${critical === 1 ? 'vulnerability' : 'vulnerabilities'}.` : `${hosts}. Security updates are pending.`,
    restart: 'Restart to finish',
    restartDetail: hosts => `${hosts}. The updates only take effect after that.`,
    ssh: { password: 'Turn off SSH password login', root: 'Turn off SSH login as root' },
    findingDetail: (n, severity) => `${machines(n)}, ${severity} severity`,
    reinstall: 'Reinstall the agent',
    allOffline: (hosts, n) => `${hosts}, ${n === 1 ? 'offline' : n === 2 ? 'both offline' : 'all offline'}`,
    pulse: 'All machines, last 24 hours.',
    busiest: (host, percent, time) => `Busiest was ${host}: ${percent}% around ${time}.`,
    pulseLabel: 'Activity over the last 24 hours',
    since: 'Since the last report',
    schedule: (time, days) => `Your report arrives at ${time} on ${days}. If there is nothing to report, none is sent.`,
    everyDay: 'every day',
    noSchedule: 'If there is nothing to report, no report is sent.',
  },
  grouped: {
    failedLogins: where => `Failed logins on ${where}`,
    message: (message, where) => `${message} on ${where}`,
    events: {
      criticalCve: where => `New critical vulnerabilities on ${where}`,
      highCve: where => `New high vulnerabilities on ${where}`,
      securityEvent: (where, n) => `${n} security events on ${where}`,
      integrityViolation: (where, n) => `${n} changed files on ${where}`,
      eventsResolved: where => `Security events resolved on ${where}`,
      agentRegistered: where => `New agents: ${where}`,
      agentOffline: where => `Went offline: ${where}`,
      machineDeleted: where => `Deleted: ${where}`,
      scanCompleted: where => `Security scan completed on ${where}`,
      serverUpdateAvailable: () => 'Server update available',
      machineUpdatesAvailable: where => `Updates available on ${where}`,
      userCreated: (_, n) => `${n} new users`,
      userRoleChanged: (_, n) => `${n} changed roles`,
      loginBlocked: (_, n) => `${n} blocked logins`,
      bulkJobCompleted: (_, n) => `${n} finished jobs`,
    },
    attempts: counts => `${counts} attempts`,
  },
  immediate: {
    because: label => `Sent immediately because “${label}” is set to immediate.`,
    becauseFailed: 'Sent immediately because a job failed. Successful ones appear in the report.',
    viewUpdate: host => `View update on ${host}`,
    viewEvent: 'View event',
    affected: 'What is affected',
    installed: 'Installed',
    fixedIn: 'Fixed in',
    fixedInLine: version => `fixed in ${version}`,
    critical: (word, n, host) => `${word} new critical ${n === 1 ? 'vulnerability' : 'vulnerabilities'} on ${host}.`,
    high: (word, n, host) => `${word} new high ${n === 1 ? 'vulnerability' : 'vulnerabilities'} on ${host}.`,
    criticalSubject: (host, n, source) =>
      `${host}: ${n} new critical ${n === 1 ? 'vulnerability' : 'vulnerabilities'}${source ? ` in ${source}` : ''}`,
    highSubject: (host, n, source) =>
      `${host}: ${n} new high ${n === 1 ? 'vulnerability' : 'vulnerabilities'}${source ? ` in ${source}` : ''}`,
    oneUpdate: (source, n) => `One ${source} update closes ${n === 1 ? 'it' : n === 2 ? 'both' : 'all of them'}.`,
    shown: (shown, total) => `Showing ${shown} of ${total}.`,
    offline: host => `${host} is offline.`,
    offlineSubject: host => `${host} is offline`,
    othersRun: 'All others keep running.',
    othersOffline: n => `${n} other ${n === 1 ? 'machine is' : 'machines are'} offline too.`,
    lastSeen: 'Last seen',
    lastSeenAt: time => `Last seen at ${time}.`,
    lastValues: 'Last values',
    values: (cpu, ram) => `CPU ${cpu}%, RAM ${ram}%`,
    wasUp: 'Was up for',
    duration: seconds => duration(seconds, ['day', 'days'], ['hour', 'hours'], ['minute', 'minutes']),
    offlineHint: host => `Usually a reboot or the network is behind it. Once ${host} is back, the overview shows it.`,
    offlinePulse: (host, time) => `${host}, last hour.${time ? ` Silent since ${time}.` : ''}`,
    offlinePulseLabel: host => `Activity of ${host}`,
    loginsHead: (word, n, host) => `${word} failed login${s(n)} on ${host}.`,
    sameAddress: 'All from the same address.',
    loginsSubject: (host, n) => `${host}: ${n} failed login${s(n)}`,
    from: 'From',
    thisIs: host => `This is ${host}`,
    attempts: 'Attempts',
    lastAttempt: 'Last attempt',
    severity: 'Severity',
    wasThisYou: 'Was this you?',
    markResolved: source => `Then mark the event as resolved. If not, check what is running on ${source}.`,
    eventHead: host => `Security event on ${host}.`,
    integrityHead: host => `Integrity violation on ${host}.`,
    fileHead: host => `A file on ${host} was changed.`,
    fileSubject: host => `${host}: file changed`,
    file: 'File',
    finding: 'Finding',
    jobFailed: (name, where) => `“${name}” failed on ${where}.`,
    jobFailedSubject: (name, where) => `“${name}” failed on ${where}`,
    jobAborted: name => `“${name}” was aborted.`,
    jobSucceeded: name => `“${name}” is done.`,
    jobCounts: (succeeded, total) => `Successful on ${succeeded} of ${machines(total)}.`,
    untouched: (hosts, n) => `${hosts} ${n === 1 ? 'was' : 'were'} left untouched.`,
    sequence: 'Sequence',
    machines,
    states: { SUCCESS: 'done', FAILED: 'failed', SKIPPED: 'stopped', ABORTED: 'aborted', PENDING: 'pending', RUNNING: 'running' },
    userCreatedSubject: user => `New user: ${user}`,
    access: user => `${user} now has access.`,
    createdAs: (role, by) => `As ${role}${by ? `, created by ${by}` : ''}.`,
    viewerHint: 'Viewers can see everything but cannot trigger anything. If this was not intended, revoke access in user management.',
    manageUsers: 'Manage users',
    roleNow: (user, role) => `${user} now has the role ${role}.`,
    roleBefore: (role, by) => `Previously ${role}${by ? `, changed by ${by}` : ''}.`,
    deactivated: user => `${user} was deactivated.`,
    blocked: user => `Login of ${user} blocked.`,
    changedBy: by => `Changed by ${by}.`,
    address: 'Address',
    registered: host => `${host} has joined.`,
    registeredSub: 'The agent reported for the first time.',
    deleted: host => `${host} was removed.`,
    deletedSub: 'The machine is permanently deleted from ControlSphere.',
    serverHead: 'An update for ControlSphere is available.',
    serverSub: n => `${n} new commit${s(n)}.`,
    viewServerUpdate: 'View update',
  },
  test: {
    subject: 'Test: emails are getting through',
    preheader: 'Nothing else to do.',
    heading: ['It works.', 'ControlSphere can now reach you.'],
    text: 'Urgent things arrive immediately, everything else is collected in the report. You decide which is which under System.',
    button: 'Set up notifications',
    footer: 'Triggered via “Send test mail”.',
  },
}

export const EMAIL_STRINGS = { de, en }

export function mailLang(lang: string | null | undefined): 'de' | 'en' {
  return lang === 'de' ? 'de' : 'en'
}

export function getEmailStrings(lang: string | null | undefined): EmailStrings {
  return EMAIL_STRINGS[mailLang(lang)]
}

/** "A, B und C", long lists are cut to three names. */
export function nameList(t: EmailStrings, names: string[]): string {
  const short = names.map(name => (name.length > 60 ? `${name.slice(0, 59)}…` : name))
  if (short.length > 4) return `${short.slice(0, 3).join(', ')} ${t.more(short.length - 3)}`
  if (short.length < 2) return short[0] ?? ''
  return `${short.slice(0, -1).join(', ')} ${t.and} ${short[short.length - 1]}`
}

export function numberWord(t: EmailStrings, n: number, capital = false): string {
  const word = t.words[n] ?? String(n)
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word
}
