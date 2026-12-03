import { ArrowRight, MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Logo } from '../components/Logo'
import { useRequestLink } from '../lib/auth'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const request = useRequestLink()

  function submit(e: FormEvent) {
    e.preventDefault()
    request.mutate(email.trim())
  }

  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Logo className="text-xl" />
        {request.isSuccess ? (
          <div className="mt-10" role="status">
            <MailCheck className="size-10 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your email</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              If <strong className="text-zinc-800 dark:text-zinc-200">{email.trim()}</strong> can
              sign in, a link is on its way. It works once and expires in 15 minutes.
            </p>
            <button
              type="button"
              onClick={() => request.reset()}
              className="mt-6 text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
            >
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-10">
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              We'll email you a link. No password needed.
            </p>
            <label htmlFor="email" className="mt-8 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-2 block h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-ink-700 dark:bg-ink-900"
            />
            {request.isError && (
              <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
                Something went wrong. Please try again.
              </p>
            )}
            <button
              type="submit"
              disabled={request.isPending}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 font-medium text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
            >
              {request.isPending ? 'Sending…' : 'Email me a link'}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
