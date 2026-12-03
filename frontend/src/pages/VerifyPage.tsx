import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Logo } from '../components/Logo'
import { Spinner } from '../components/Spinner'
import { api } from '../lib/api'
import { meKey, type Me } from '../lib/auth'

/** Opened from the email link: /auth/verify#token=... */
export function VerifyPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  const [failed, setFailed] = useState(!token)
  const started = useRef(false)

  useEffect(() => {
    // Keep the token out of browser history.
    window.history.replaceState(null, '', window.location.pathname)
    // The token is single use: never send it twice (React StrictMode runs effects twice).
    if (!token || started.current) return
    started.current = true
    api<Me>('/auth/verify', { method: 'POST', body: { token } })
      .then((me) => {
        qc.setQueryData(meKey, me)
        navigate('/', { replace: true })
      })
      .catch(() => setFailed(true))
  }, [navigate, qc, token])

  if (!failed) return <Spinner label="Signing in" />
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Logo className="text-xl" />
        <h1 className="mt-10 text-2xl font-semibold tracking-tight">This link doesn't work</h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Sign-in links work once and expire after 15 minutes.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-flex h-12 items-center rounded-xl bg-brand-600 px-5 font-medium text-white hover:bg-brand-700"
        >
          Get a new link
        </Link>
      </div>
    </div>
  )
}
