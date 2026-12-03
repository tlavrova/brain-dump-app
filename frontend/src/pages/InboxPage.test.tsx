import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi, makeItem } from '../test/fakeApi'
import { renderInbox } from '../test/render'

describe('Inbox', () => {
  it('ticking an item moves it to Done, and back', async () => {
    const fake = fakeApi({ items: [makeItem('water plants')] })
    await renderInbox()
    await screen.findByText('water plants')

    await userEvent.click(screen.getByRole('button', { name: 'Mark as done' }))
    expect(await screen.findByText('Your inbox is empty')).toBeInTheDocument()
    expect(fake.state.items[0]!.status).toBe('done')

    await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark as not done' }))
    expect(await screen.findByText('Nothing done yet')).toBeInTheDocument()
    expect(fake.state.items[0]!.status).toBe('open')
  })

  it('edits an item: Enter saves, Esc cancels', async () => {
    const fake = fakeApi({ items: [makeItem('call mum')] })
    await renderInbox()
    await userEvent.click(await screen.findByText('call mum'))
    const edit = screen.getByLabelText('Edit')
    await userEvent.clear(edit)
    await userEvent.type(edit, 'call mum on Sunday{Enter}')
    expect(await screen.findByText('call mum on Sunday')).toBeInTheDocument()
    expect(fake.state.items[0]!.text).toBe('call mum on Sunday')

    await userEvent.click(screen.getByText('call mum on Sunday'))
    await userEvent.type(screen.getByLabelText('Edit'), ' NOPE{Escape}')
    expect(screen.getByText('call mum on Sunday')).toBeInTheDocument()
    expect(fake.state.items[0]!.text).toBe('call mum on Sunday')
  })

  it('two items can be edited at once, each with its own box', async () => {
    fakeApi({ items: [makeItem('first'), makeItem('second')] })
    await renderInbox()
    await userEvent.click(await screen.findByText('first'))
    await userEvent.click(screen.getByText('second'))
    const boxes = screen.getAllByLabelText('Edit')
    expect(boxes).toHaveLength(2)
    expect(boxes[0]!.id).not.toBe(boxes[1]!.id)
    expect(boxes.map((b) => (b as HTMLTextAreaElement).value)).toEqual(['first', 'second'])
  })

  it("shows the server's version after an edit", async () => {
    const fake = fakeApi({ items: [makeItem('draft')] })
    await renderInbox()
    await userEvent.click(await screen.findByText('draft'))
    fake.changeNext('PATCH', '/api/items/', (saved) => ({ ...saved, text: 'as the server stored it' }))
    await userEvent.type(screen.getByLabelText('Edit'), ' edited{Enter}')
    expect(await screen.findByText('as the server stored it')).toBeInTheDocument()
  })

  it('deletes only after a second tap', async () => {
    const fake = fakeApi({ items: [makeItem('temporary')] })
    await renderInbox()
    await screen.findByText('temporary')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(fake.state.items).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Delete?' }))
    expect(await screen.findByText('Your inbox is empty')).toBeInTheDocument()
    expect(fake.state.items).toHaveLength(0)
  })

  it('"Show more" loads the next 50, continuing after the last item shown', async () => {
    const items = Array.from({ length: 55 }, (_, n) =>
      makeItem(`thought ${n}`, { created_at: '2026-12-03T09:00:00Z' }),
    )
    const fake = fakeApi({ items })
    await renderInbox()
    await screen.findByText('thought 49')
    expect(screen.queryByText('thought 50')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(await screen.findByText('thought 54')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(55)
    const next = fake.sent('GET', '/api/items').pop()!
    expect(next.url).toContain('before=2026-12-03T09%3A00%3A00Z')
    expect(next.url).toContain('before_id=seed-thought-49')
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })
})

describe('Inbox when the server says no', () => {
  it('a failed delete brings the item back', async () => {
    const fake = fakeApi({ items: [makeItem('keep me')] })
    await renderInbox()
    await screen.findByText('keep me')
    fake.failNext('DELETE', '/api/items/')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete?' }))
    expect(await screen.findByText('keep me')).toBeInTheDocument()
    expect(fake.state.items).toHaveLength(1)
  })

  it('a failed tick puts the item back in Open', async () => {
    const fake = fakeApi({ items: [makeItem('still open')] })
    await renderInbox()
    await screen.findByText('still open')
    fake.failNext('PATCH', '/api/items/')
    await userEvent.click(screen.getByRole('button', { name: 'Mark as done' }))
    expect(await screen.findByText('still open')).toBeInTheDocument()
    expect(fake.state.items[0]!.status).toBe('open')
  })

  it('a failed edit shows the old text again', async () => {
    const fake = fakeApi({ items: [makeItem('original')] })
    await renderInbox()
    await userEvent.click(await screen.findByText('original'))
    fake.failNext('PATCH', '/api/items/')
    await userEvent.type(screen.getByLabelText('Edit'), ' changed{Enter}')
    expect(await screen.findByText('original')).toBeInTheDocument()
    expect(screen.queryByText('original changed')).not.toBeInTheDocument()
    expect(fake.state.items[0]!.text).toBe('original')
  })
})
