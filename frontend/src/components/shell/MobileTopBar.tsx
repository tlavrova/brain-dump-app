import { LogOut } from 'lucide-react'
import { useSignOut } from '../../lib/auth'
import { Logo } from '../Logo'

/** Phone only (below md): logo and Sign out, below the notch. */
export function MobileTopBar() {
  const signOut = useSignOut()

  return (
    <header className="pt-safe sticky top-0 z-10 border-b border-zinc-200/80 bg-paper/85 backdrop-blur md:hidden dark:border-ink-700 dark:bg-ink-950/85">
      <div className="flex h-14 items-center justify-between px-4">
        <Logo />
        <button
          type="button"
          onClick={() => signOut.mutate()}
          aria-label="Sign out"
          className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-zinc-500 active:bg-zinc-200/70 dark:text-zinc-400 dark:active:bg-ink-800"
        >
          <LogOut className="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
