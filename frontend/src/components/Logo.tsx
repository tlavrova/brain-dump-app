export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true" className="size-7 shrink-0">
        <rect width="64" height="64" rx="16" fill="#6d4aff" />
        <path d="M20 22h24M20 32h18M20 42h12" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="46" cy="42" r="5" fill="#ffd166" />
      </svg>
      Brain Dump
    </span>
  )
}
