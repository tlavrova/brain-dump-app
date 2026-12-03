export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center">
      <span className="size-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      <span className="sr-only">{label}</span>
    </div>
  )
}
