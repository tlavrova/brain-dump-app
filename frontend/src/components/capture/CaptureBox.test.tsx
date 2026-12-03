import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi, makeItem } from '../../test/fakeApi'
import { renderAt, renderInbox } from '../../test/render'

const box = () => screen.getByLabelText('Capture a thought')

describe('Capture box', () => {
  it('Enter saves a thought and it appears at the top of the Inbox', async () => {
    const fake = fakeApi({ items: [makeItem('older thought')] })
    await renderInbox()
    await screen.findByText('older thought')

    await userEvent.type(box(), '  buy oat milk  {Enter}')

    const list = await screen.findByRole('list')
    await waitFor(() =>
      expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('buy oat milk'),
    )
    expect(box()).toHaveValue('')
    expect(fake.sent('POST', '/api/captures')[0]?.body).toEqual({ text: 'buy oat milk' })
  })

  it('Shift+Enter makes a new line instead of saving', async () => {
    const fake = fakeApi()
    await renderInbox()
    await userEvent.type(box(), 'line one{Shift>}{Enter}{/Shift}line two')
    expect(box()).toHaveValue('line one\nline two')
    expect(fake.sent('POST', '/api/captures')).toHaveLength(0)
  })

  it('does not save an empty thought', async () => {
    const fake = fakeApi()
    await renderInbox()
    await userEvent.type(box(), '   {Enter}')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(fake.sent('POST', '/api/captures')).toHaveLength(0)
  })

  it('clears at once, so the next thought is never wiped', async () => {
    const fake = fakeApi()
    await renderInbox()
    const release = fake.holdNext('POST', '/api/captures')
    await userEvent.type(box(), 'first{Enter}')
    // Typed straight away, while the first save is still on its way.
    await userEvent.type(box(), 'second')
    release()
    await screen.findByText('first')
    expect(box()).toHaveValue('second')

    await userEvent.type(box(), '{Enter}')
    await screen.findByText('second')
    expect(fake.state.items.map((i) => i.text)).toEqual(['first', 'second'])
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('second'),
      expect.stringContaining('first'),
    ])
  })

  it('puts the text back when saving fails', async () => {
    const fake = fakeApi()
    await renderInbox()
    fake.failNext('POST', '/api/captures')
    await userEvent.type(box(), 'do not lose me{Enter}')
    expect(await screen.findByText(/Couldn't save/)).toBeInTheDocument()
    expect(box()).toHaveValue('do not lose me')
  })

  it.each([
    ['⌘K', '{Meta>}k{/Meta}'],
    ['Ctrl+K', '{Control>}k{/Control}'],
  ])('%s focuses the box from another page', async (_name, keys) => {
    fakeApi()
    renderAt('/tasks')
    await screen.findByRole('heading', { name: 'Tasks' })
    expect(box()).not.toHaveFocus()
    await userEvent.keyboard(keys)
    expect(box()).toHaveFocus()
  })

  it('says "Saved to Inbox" when capturing from another page', async () => {
    fakeApi()
    renderAt('/tasks')
    await screen.findByRole('heading', { name: 'Tasks' })
    await userEvent.type(box(), 'idea from the tasks page{Enter}')
    expect(await screen.findByText('Saved to Inbox')).toBeInTheDocument()
  })
})
