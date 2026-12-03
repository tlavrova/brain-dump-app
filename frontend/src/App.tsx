import { Navigate, Outlet, Route, Routes } from 'react-router'
import { AppShell } from './components/shell/AppShell'
import { sections } from './components/sections'
import { Spinner } from './components/Spinner'
import { useMe } from './lib/auth'
import { InboxPage } from './pages/InboxPage'
import { LoginPage } from './pages/LoginPage'
import { SectionPage } from './pages/SectionPage'
import { VerifyPage } from './pages/VerifyPage'

function RequireAuth() {
  const { data: me, isPending, isError } = useMe()
  if (isPending) return <Spinner />
  if (isError || !me) return <Navigate to="/login" replace />
  return <Outlet />
}

function GuestOnly() {
  const { data: me, isPending } = useMe()
  if (isPending) return <Spinner />
  if (me) return <Navigate to="/" replace />
  return <Outlet />
}

export function App() {
  return (
    <Routes>
      <Route path="/auth/verify" element={<VerifyPage />} />
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<InboxPage />} />
          {sections
            .filter((s) => s.path !== '/')
            .map((s) => (
              <Route key={s.path} path={s.path} element={<SectionPage section={s} />} />
            ))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
