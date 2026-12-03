import { LogOut } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { useMe, useSignOut } from '../lib/auth'
import { Logo } from './Logo'
import { sections } from './sections'

/**
 * Phone: top bar + bottom tab bar (thumb reach, safe areas).
 * Desktop (md and up): a sidebar on the left.
 */
export function AppShell() {
  const { data: me } = useMe()
  const signOut = useSignOut()
  const navigate = useNavigate()
  const handleSignOut = () =>
    signOut.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-zinc-200/80 bg-white/60 px-3 py-5 backdrop-blur md:flex dark:border-ink-700 dark:bg-ink-900/60">
        <Logo className="px-3 text-lg" />
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          {sections.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end
              className={({ isActive }) =>
                `flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-ink-800 dark:hover:text-zinc-100'
                }`
              }
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-zinc-200/80 px-3 pt-4 dark:border-ink-700">
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={me?.email}>
            {me?.email}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="pt-safe sticky top-0 z-10 border-b border-zinc-200/80 bg-paper/85 backdrop-blur md:hidden dark:border-ink-700 dark:bg-ink-950/85">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo />
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-zinc-500 active:bg-zinc-200/70 dark:text-zinc-400 dark:active:bg-ink-800"
            >
              <LogOut className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 pt-6 pb-28 md:px-10 md:pt-10 md:pb-10">
          <div className="mx-auto w-full max-w-3xl">
            <Outlet />
          </div>
        </main>

        <nav
          aria-label="Main"
          className="pb-safe fixed inset-x-0 bottom-0 z-10 border-t border-zinc-200/80 bg-white/90 backdrop-blur md:hidden dark:border-ink-700 dark:bg-ink-900/90"
        >
          <div className="grid grid-cols-4">
            {sections.map(({ path, label, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                end
                className={({ isActive }) =>
                  `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    isActive ? 'text-brand-600 dark:text-brand-400' : 'text-zinc-500 dark:text-zinc-400'
                  }`
                }
              >
                <Icon className="size-6" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  )
}
