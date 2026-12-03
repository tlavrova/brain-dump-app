import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi, makeItem } from '../test/fakeApi'
import { renderAt } from '../test/render'

const box = () => screen.getByLabelText('Capture a thought')
const ready = () => screen.findByRole('heading', { name: 'Inbox' })

describe('Capture and Inbox', () => {
  it('Enter saves a thought and it appears at the top', async () => {
    const { state } = fakeApi({ items: [makeItem('older thought')] })
    renderAt('/')
    await screen.findByText('older thought')

    await userEvent.type(box(), '  buy oat milk  {Enter}')

    const list = await screen.findByRole('list')
    await waitFor(() =>
      expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('buy oat milk'),
    )
    expect(box()).toHaveValue('')
    expect(state.calls.find((c) => c.url === '/api/captures')?.body).toEqual({ text: 'buy oat milk' })
  })

  it('clears the box at once, so the next thought is never wiped', async () => {
    const { state, fetch } = fakeApi()
    renderAt('/')
    await ready()
    // Hold the first save until we say so, like a slow network.
    const real = fetch.getMockImplementation()!
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    fetch.mockImplementationOnce(async (...args) => {
      await held
      return real(...args)
    })
    await userEvent.type(box(), 'first{Enter}')
    // Typed straight away, before the first save has finished.
    await userEvent.type(box(), 'second')
    release()
    await screen.findByText('first')
    expect(box()).toHaveValue('second')
    await userEvent.type(box(), '{Enter}')
    await screen.findByText('second')
    expect(state.items.map((i) => i.text)).toEqual(['second', 'first'])
  })

  it('puts the text back when saving fails', async () => {
    const { fetch } = fakeApi()
    renderAt('/')
    await ready()
    fetch.mockImplementationOnce(async () => new Response('{}', { status: 500 }))
    await userEvent.type(box(), 'do not lose me{Enter}')
    expect(await screen.findByText(/Couldn't save/)).toBeInTheDocument()
    expect(box()).toHaveValue('do not lose me')
  })

  it('Shift+Enter makes a new line instead of saving', async () => {
    const { state } = fakeApi()
    renderAt('/')
    await ready()
    await userEvent.type(box(), 'line one{Shift>}{Enter}{/Shift}line two')
    expect(box()).toHaveValue('line one\nline two')
    expect(state.calls.some((c) => c.url === '/api/captures')).toBe(false)
  })

  it('does not save an empty thought', async () => {
    const { state } = fakeApi()
    renderAt('/')
    await ready()
    await userEvent.type(box(), '   {Enter}')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(state.calls.some((c) => c.url === '/api/captures')).toBe(false)
  })

  it('⌘K focuses the capture box from another page', async () => {
    fakeApi()
    renderAt('/tasks')
    await screen.findByRole('heading', { name: 'Tasks' })
    expect(box()).not.toHaveFocus()
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    expect(box()).toHaveFocus()
  })

  it('says "Saved to Inbox" when capturing from another page', async () => {
    fakeApi()
    renderAt('/tasks')
    await screen.findByRole('heading', { name: 'Tasks' })
    await userEvent.type(box(), 'idea from the tasks page{Enter}')
    expect(await screen.findByText('Saved to Inbox')).toBeInTheDocument()
  })

  it('ticking an item moves it to Done, and back', async () => {
    const { state } = fakeApi({ items: [makeItem('water plants')] })
    renderAt('/')
    await screen.findByText('water plants')

    await userEvent.click(screen.getByRole('button', { name: 'Mark as done' }))
    expect(await screen.findByText('Your inbox is empty')).toBeInTheDocument()
    expect(state.items[0]!.status).toBe('done')

    await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark as not done' }))
    expect(await screen.findByText('Nothing done yet')).toBeInTheDocument()
    expect(state.items[0]!.status).toBe('open')
  })

  it('edits an item: Enter saves, Esc cancels', async () => {
    const { state } = fakeApi({ items: [makeItem('call mum')] })
    renderAt('/')
    await userEvent.click(await screen.findByText('call mum'))
    const edit = screen.getByLabelText('Edit')
    await userEvent.clear(edit)
    await userEvent.type(edit, 'call mum on Sunday{Enter}')
    expect(await screen.findByText('call mum on Sunday')).toBeInTheDocument()
    expect(state.items[0]!.text).toBe('call mum on Sunday')

    await userEvent.click(screen.getByText('call mum on Sunday'))
    await userEvent.type(screen.getByLabelText('Edit'), ' NOPE{Escape}')
    expect(screen.getByText('call mum on Sunday')).toBeInTheDocument()
    expect(state.items[0]!.text).toBe('call mum on Sunday')
  })

  it('deletes only after a second tap', async () => {
    const { state } = fakeApi({ items: [makeItem('temporary')] })
    renderAt('/')
    await screen.findByText('temporary')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(state.items).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Delete?' }))
    expect(await screen.findByText('Your inbox is empty')).toBeInTheDocument()
    expect(state.items).toHaveLength(0)
  })

  it('"Show more" loads the next 50, continuing after the last item shown', async () => {
    const items = Array.from({ length: 55 }, (_, n) =>
      makeItem(`thought ${n}`, { created_at: '2026-12-03T09:00:00Z' }),
    )
    const { state } = fakeApi({ items })
    renderAt('/')
    await screen.findByText('thought 49')
    expect(screen.queryByText('thought 50')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(await screen.findByText('thought 54')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(55)
    const next = state.calls.filter((c) => c.url.startsWith('/api/items?')).pop()!
    expect(next.url).toContain('before=2026-12-03T09%3A00%3A00Z')
    expect(next.url).toContain('before_id=seed-thought-49')
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })

  it('two items can be edited at once, each with its own box', async () => {
    fakeApi({ items: [makeItem('first'), makeItem('second')] })
    renderAt('/')
    await userEvent.click(await screen.findByText('first'))
    await userEvent.click(screen.getByText('second'))
    const boxes = screen.getAllByLabelText('Edit')
    expect(boxes).toHaveLength(2)
    expect(boxes[0]!.id).not.toBe(boxes[1]!.id)
    expect(boxes.map((b) => (b as HTMLTextAreaElement).value)).toEqual(['first', 'second'])
  })

  it("shows the server's version after an edit", async () => {
    const { fetch } = fakeApi({ items: [makeItem('draft')] })
    renderAt('/')
    await userEvent.click(await screen.findByText('draft'))
    const real = fetch.getMockImplementation()!
    fetch.mockImplementationOnce(async (input, init) => {
      const res = await real(input, init)
      const saved = await res.json()
      return new Response(JSON.stringify({ ...saved, text: 'as the server stored it' }), { status: 200 })
    })
    await userEvent.type(screen.getByLabelText('Edit'), ' edited{Enter}')
    expect(await screen.findByText('as the server stored it')).toBeInTheDocument()
  })
})
