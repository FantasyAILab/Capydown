import type { EditorView } from '@codemirror/view'
import { fileTypeOf, isSameOrDescendant } from '../../../shared/file-types'

type SessionView = Pick<EditorView, 'state' | 'scrollDOM' | 'scrollSnapshot' | 'setState' | 'dispatch'>

interface Session {
  fingerprint: string
  state: EditorView['state']
  scrollTop: number
  scrollLeft: number
  anchor: ReturnType<EditorView['scrollSnapshot']>
}

// States contain extensions bound to one editor. Keep them out of Pinia and
// release them with that editor. Only inactive, successfully saved files enter.
export class DocumentSessions {
  private readonly entries = new Map<string, Session>()

  constructor(private readonly view: SessionView, private readonly limit = 12) {}

  save(path: string, fingerprint: string) {
    const { state, scrollDOM } = this.view
    this.entries.delete(path)
    this.entries.set(path, {
      fingerprint, state, scrollTop: scrollDOM.scrollTop, scrollLeft: scrollDOM.scrollLeft,
      anchor: this.view.scrollSnapshot(),
    })
    if (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value!)
  }

  restore(path: string, fingerprint: string, configure: () => void) {
    const session = this.entries.get(path)
    this.entries.delete(path)
    if (!session || session.fingerprint !== fingerprint) return false
    this.view.setState(session.state)
    configure()
    this.view.scrollDOM.scrollTop = session.scrollTop
    this.view.scrollDOM.scrollLeft = session.scrollLeft
    // Let CodeMirror restore the logical anchor again after measuring wrapped lines.
    this.view.dispatch({ effects: session.anchor })
    return true
  }

  remove(root: string) {
    for (const path of this.entries.keys())
      if (isSameOrDescendant(path, root)) this.entries.delete(path)
  }

  move(from: string, to: string) {
    if (from === to) return
    this.remove(to)
    for (const [path, session] of [...this.entries]) {
      if (!isSameOrDescendant(path, from)) continue
      this.entries.delete(path)
      const next = to + path.slice(from.length)
      if (fileTypeOf(next) === fileTypeOf(path)) this.entries.set(next, session)
    }
  }
}
