/** Bcrypt is slow on purpose, so the length has an upper limit as well. */
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

export const isAllowedPassword = (password: string): boolean =>
  password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX
