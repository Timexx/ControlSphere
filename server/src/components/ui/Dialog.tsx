'use client'

import DialogFrame, { type DialogFrameProps } from './DialogFrame'

export default function Dialog(props: Omit<DialogFrameProps, 'locked'>) {
  return <DialogFrame {...props} />
}
