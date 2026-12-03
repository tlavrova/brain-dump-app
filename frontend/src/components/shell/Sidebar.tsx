import { LogOut } from 'lucide-react'
import { NavLink } from 'react-router'
import { useMe, useSignOut } from '../../lib/auth'
import { Logo } from '../Logo'
import { sections } from '../sections'

/** Desktop only (md and up): logo, navigation, the signed-in email and Sign out. */
export function Sidebar() {
  const { data: me } = useMe()
  const signOut = useSignOut()

  return (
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
          onClick={() => signOut.mutate()}
          className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
