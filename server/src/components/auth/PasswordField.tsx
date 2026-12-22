'use client'

import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslations } from 'next-intl'
import IconButton from '@/components/ui/IconButton'
import TextField from '@/components/ui/TextField'

type PasswordFieldProps = { label: string; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>

const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { label, hint, 'aria-describedby': describedBy, ...props },
  ref,
) {
  const t = useTranslations('login')
  const [visible, setVisible] = useState(false)
  const hintId = useId()
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <TextField
          {...props}
          ref={ref}
          label={label}
          type={visible ? 'text' : 'password'}
          aria-describedby={[describedBy, hint && hintId].filter(Boolean).join(' ') || undefined}
        />
        <IconButton
          label={visible ? t('hidePassword') : t('showPassword')}
          icon={visible ? EyeOff : Eye}
          pressed={visible}
          onClick={() => setVisible(!visible)}
          className="mb-0.5 min-[600px]:mb-[5px]"
        />
      </div>
      {hint && <p id={hintId} className="mt-[7px] text-side text-mut">{hint}</p>}
    </div>
  )
})

export default PasswordField
