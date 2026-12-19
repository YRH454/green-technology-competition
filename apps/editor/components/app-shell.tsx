import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Clean minimalist light studio shell modeled on shadcn/ui official workspace blocks.
 */
export function AppShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'min-h-screen bg-zinc-50 font-sans text-zinc-950 antialiased [color-scheme:light]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function AedifexMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('h-6 w-6 shrink-0', className)}
      fill="none"
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect fill="#09090B" height="30" rx="8" width="30" x="1" y="1" />
      <path
        d="M16 7L24 11.8V20.8L16 25.2L8 20.8V11.8L16 7Z"
        stroke="#FAFAFA"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="M16 7V15.8M16 15.8L24 11.8M16 15.8L8 11.8"
        stroke="#A1A1AA"
        strokeWidth="1.3"
      />
      <path
        d="M16 22.8C16 19.3 18.4 17.3 21.4 16.7C21.1 19.8 19.2 22.2 16 22.8Z"
        fill="#10B981"
      />
    </svg>
  )
}

export function AedifexLogo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <AedifexMark className="h-7 w-7" />
      <span className="flex flex-col leading-none">
        <span className="flex items-center gap-1.5 font-semibold text-sm text-zinc-950 tracking-tight">
          <span>绿构</span>
          <span className="font-mono font-normal text-emerald-600 text-xs">EcoSpace</span>
        </span>
        <span className="mt-0.5 text-[11px] text-zinc-500">低碳空间 3D 工坊</span>
      </span>
    </span>
  )
}

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-zinc-200/80 border-b bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-6">
        <Link
          aria-label="绿构 EcoSpace 工作台"
          className="-mx-2 flex items-center rounded-lg px-2 py-1.5 transition-colors hover:bg-zinc-100"
          href="/"
        >
          <AedifexLogo />
        </Link>
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </header>
  )
}

/** A centred card for single-purpose pages (sign-in, setup, not found). */
export function AppCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <AppShell className="flex items-center justify-center p-6">
      <div
        className={cn(
          'w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm',
          className,
        )}
      >
        <AedifexLogo />
        {children}
      </div>
    </AppShell>
  )
}

export const PRIMARY_PILL =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 font-medium text-white text-sm shadow-xs transition-colors hover:bg-zinc-800 disabled:opacity-50'

export const SECONDARY_PILL =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 font-medium text-zinc-800 text-sm transition-colors hover:bg-zinc-50 disabled:opacity-50'

export const ICON_BUTTON =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900'
