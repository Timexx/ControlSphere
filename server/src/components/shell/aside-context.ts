'use client'

import { createContext } from 'react'

/** The element of the shell that ShellAside renders into. */
export const AsideSlotContext = createContext<HTMLElement | null>(null)
