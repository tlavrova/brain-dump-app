import { Inbox, ListTodo, Sun, Tags, type LucideIcon } from 'lucide-react'

export type Section = {
  path: string
  label: string
  icon: LucideIcon
  emptyTitle: string
  emptyText: string
}

export const sections: Section[] = [
  {
    path: '/',
    label: 'Inbox',
    icon: Inbox,
    emptyTitle: 'Your inbox is empty',
    emptyText: 'Everything you capture lands here first. AI will sort it into tasks, ideas and notes.',
  },
  {
    path: '/today',
    label: 'Today',
    icon: Sun,
    emptyTitle: 'Nothing for today',
    emptyText: 'Your daily briefing and the tasks due today will show up here.',
  },
  {
    path: '/tasks',
    label: 'Tasks',
    icon: ListTodo,
    emptyTitle: 'No tasks yet',
    emptyText: 'Tasks pulled out of your thoughts, with suggested deadlines, will be listed here.',
  },
  {
    path: '/categories',
    label: 'Categories',
    icon: Tags,
    emptyTitle: 'No categories yet',
    emptyText: 'Categories appear as AI learns how you think. You can rename and merge them.',
  },
]
