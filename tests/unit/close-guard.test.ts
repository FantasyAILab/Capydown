import { afterEach, expect, it, vi } from 'vitest'
import { createCloseGuard } from '../../src/main/close-guard'

function setup() {
  const event = { preventDefault: vi.fn() }
  const options = {
    requestSave: vi.fn(),
    onFailure: vi.fn(async (): Promise<'retry' | 'cancel' | 'discard'> => 'cancel'),
    close: vi.fn(),
    cancel: vi.fn(),
  }
  return { ...options, event, ...createCloseGuard(options, 100) }
}

afterEach(() => { vi.useRealTimers() })

it('closes once after a clean acknowledgment and allows the second close event through', async () => {
  const guard = setup()
  const attempt = guard.onClose(guard.event)
  expect(guard.event.preventDefault).toHaveBeenCalledOnce()
  expect(guard.requestSave).toHaveBeenCalledWith(1)
  expect(guard.close).not.toHaveBeenCalled()
  guard.acknowledge(1, { ok: true })
  await attempt
  await guard.onClose(guard.event)
  expect(guard.event.preventDefault).toHaveBeenCalledOnce()
  expect(guard.close).toHaveBeenCalledOnce()
  expect(guard.onFailure).not.toHaveBeenCalled()
})

it('coalesces repeated close attempts while saving and stays open on failure', async () => {
  const guard = setup()
  const attempt = guard.onClose(guard.event)
  await guard.onClose(guard.event)
  expect(guard.requestSave).toHaveBeenCalledOnce()
  guard.acknowledge(1, { ok: false, error: 'disk full' })
  await attempt
  expect(guard.onFailure).toHaveBeenCalledWith('disk full')
  expect(guard.cancel).toHaveBeenCalledOnce()
  expect(guard.close).not.toHaveBeenCalled()
  guard.onFailure.mockResolvedValueOnce('discard')
  const again = guard.onClose(guard.event)
  guard.acknowledge(2, { ok: false })
  await again
  expect(guard.close).toHaveBeenCalledOnce()
})

it('prompts on timeout and ignores late acknowledgments during retry', async () => {
  vi.useFakeTimers()
  const guard = setup()
  guard.onFailure.mockResolvedValueOnce('retry')
  const attempt = guard.onClose(guard.event)
  await vi.advanceTimersByTimeAsync(100)
  expect(guard.onFailure).toHaveBeenCalledOnce()
  expect(guard.requestSave).toHaveBeenLastCalledWith(2)
  guard.acknowledge(1, { ok: true })
  await Promise.resolve()
  expect(guard.close).not.toHaveBeenCalled()
  guard.acknowledge(2, { ok: true })
  await attempt
  expect(guard.close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('cleans up the pending request when the window is destroyed', async () => {
  const guard = setup()
  const attempt = guard.onClose(guard.event)
  guard.dispose()
  await attempt
  expect(guard.onFailure).not.toHaveBeenCalled()
  expect(guard.close).not.toHaveBeenCalled()
})
