import { Outlet } from 'react-router'
import { MobileTopBar } from './MobileTopBar'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'

/**
 * The frame around every signed-in page.
 * Phone: top bar + bottom tab bar (thumb reach, safe areas).
 * Desktop (md and up): a sidebar on the left.
 */
export function AppShell() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <Sidebar />
      <div className="flex min-h-dvh flex-col">
        <MobileTopBar />
        <main className="flex-1 px-4 pt-6 pb-28 md:px-10 md:pt-10 md:pb-10">
          <div className="mx-auto w-full max-w-3xl">
            <Outlet />
          </div>
        </main>
        <TabBar />
      </div>
    </div>
  )
}
