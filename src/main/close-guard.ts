import type { CloseSaveResult } from '../shared/close-save'

interface CloseOptions {
  requestSave: (id: number) => void
  onFailure: (message: string) => Promise<'retry' | 'discard' | 'cancel'>
  close: () => void
  cancel: () => void
}

/** One outstanding request per window. Ignore stale replies after a timeout or retry. */
export function createCloseGuard(options: CloseOptions, timeoutMs = 15000) {
  let sequence = 0
  let closing = false
  let approved = false
  let disposed = false
  let pending: ((result: CloseSaveResult) => void) | undefined

  function acknowledge(id: number, result: CloseSaveResult) {
    if (id === sequence) pending?.(result)
  }

  function request() {
    return new Promise<CloseSaveResult>((resolve) => {
      const id = ++sequence
      const timer = setTimeout(() => acknowledge(id, { ok: false, error: '等待保存超时' }), timeoutMs)
      pending = (result) => {
        clearTimeout(timer)
        pending = undefined
        resolve(result)
      }
      try {
        options.requestSave(id)
      }
      catch (error) {
        acknowledge(id, { ok: false, error: String(error) })
      }
    })
  }

  async function onClose(event: { preventDefault: () => void }) {
    if (approved) return
    event.preventDefault()
    if (closing || disposed) return
    closing = true
    try {
      while (!disposed) {
        const result = await request()
        if (disposed) return
        const action = result?.ok === true ? 'close' : await options.onFailure(result?.error || '无法保存当前文档')
        if (disposed) return
        if (action === 'retry') continue
        if (action === 'cancel') {
          options.cancel()
          return
        }
        approved = true
        options.close()
        return
      }
    }
    catch (error) {
      approved = false
      options.cancel()
      console.error('Close canceled', error)
    }
    finally {
      closing = false
    }
  }

  function dispose() {
    disposed = true
    pending?.({ ok: false })
  }

  return { onClose, acknowledge, dispose }
}
