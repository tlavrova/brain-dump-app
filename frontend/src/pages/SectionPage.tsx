import type { Section } from '../components/sections'

export function SectionPage({ section }: { section: Section }) {
  const Icon = section.icon
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{section.label}</h1>
      <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-zinc-300 bg-white/50 px-6 py-14 text-center md:mt-8 md:py-20 dark:border-ink-700 dark:bg-ink-900/40">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
          <Icon className="size-7" aria-hidden="true" />
        </span>
        <h2 className="mt-5 text-lg font-semibold">{section.emptyTitle}</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          {section.emptyText}
        </p>
      </div>
    </>
  )
}
