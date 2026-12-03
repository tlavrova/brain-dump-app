import { EmptyState } from '../components/EmptyState'
import type { Section } from '../components/sections'

/** Sections that have no content yet (Today, Tasks, Categories). */
export function SectionPage({ section }: { section: Section }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{section.label}</h1>
      <div className="mt-6">
        <EmptyState icon={section.icon} title={section.emptyTitle} text={section.emptyText} />
      </div>
    </>
  )
}
