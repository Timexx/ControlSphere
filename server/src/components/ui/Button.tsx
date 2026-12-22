'use client'

import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type LookProps = {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'md' | 'lg'
  icon?: LucideIcon
  full?: boolean
}

export type ButtonProps = LookProps & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>

export type ButtonLinkProps = LookProps & { href: string; external?: boolean } &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>

const variants = {
  primary: 'bg-btn text-onbtn',
  secondary: 'bg-up2 text-ink hover:shadow-[inset_0_0_0_1px_var(--mut)]',
  ghost: 'text-ink hover:shadow-[inset_0_0_0_1px_var(--mut)]',
  danger: 'bg-cf text-up',
}

const sizes = {
  md: 'h-11 rounded-control px-3.5 text-[14.5px] min-[600px]:h-[42px]',
  lg: 'h-[50px] rounded-[15px] px-[18px] text-[16px]',
}

function buttonClass({ variant = 'secondary', size = 'md', full }: LookProps, className?: string) {
  return cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition active:scale-[.985]',
    'disabled:cursor-default disabled:opacity-[.45] disabled:shadow-none disabled:active:scale-100',
    variants[variant],
    sizes[size],
    full && 'w-full',
    className,
  )
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, icon: Icon, busy, full, className, disabled, type = 'button', children, ...props },
  ref,
) {
  const t = useTranslations('ui')
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={buttonClass({ variant, size, full }, className)}
    >
      {busy ? (
        <Loader2 size={18} className="flex-none animate-spin" aria-hidden />
      ) : (
        Icon && <Icon size={18} className="flex-none" aria-hidden />
      )}
      {children}
      {busy && <span className="sr-only">{t('loading')}</span>}
    </button>
  )
})

export default Button

export function ButtonLink({ variant, size, icon: Icon, full, href, external, className, children, ...props }: ButtonLinkProps) {
  const classes = buttonClass({ variant, size, full }, className)
  const content = (
    <>
      {Icon && <Icon size={18} className="flex-none" aria-hidden />}
      {children}
    </>
  )
  if (external) {
    return (
      <a {...props} href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {content}
      </a>
    )
  }
  return (
    <Link {...props} href={href} className={classes}>
      {content}
    </Link>
  )
}
