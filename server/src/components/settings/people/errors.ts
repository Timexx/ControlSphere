export type PeopleError =
  | 'nameTaken'
  | 'nameShort'
  | 'ownRole'
  | 'ownLock'
  | 'ownDelete'
  | 'passwordLength'
  | 'adminMachines'
  | 'unknownMachines'
  | 'unchanged'
  | 'gone'
  | 'forbidden'
  | 'failed'

// The routes answer with English texts only
const BY_TEXT: Record<string, PeopleError> = {
  'Username already exists': 'nameTaken',
  'Username must be at least 2 characters': 'nameShort',
  'Cannot change your own role': 'ownRole',
  'Cannot deactivate your own account': 'ownLock',
  'Cannot delete your own account': 'ownDelete',
  'Password must be between 8 and 128 characters': 'passwordLength',
  'Admin users have access to all machines and cannot have individual assignments': 'adminMachines',
  'No changes provided': 'unchanged',
  'User not found': 'gone',
}

export function peopleError(status: number | null, text: string | null): PeopleError {
  if (status === 403) return 'forbidden'
  if (text?.startsWith('Invalid machine IDs')) return 'unknownMachines'
  return (text && BY_TEXT[text]) || 'failed'
}
