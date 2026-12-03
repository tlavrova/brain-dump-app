import { NavLink } from 'react-router'
import { sections } from '../sections'

/** Phone only (below md): navigation at the bottom, within thumb reach, above the home bar. */
export function TabBar() {
  return (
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
  )
}
