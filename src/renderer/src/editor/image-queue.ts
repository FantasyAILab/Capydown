import { type EditorState, Transaction, type TransactionSpec } from '@codemirror/state'

interface View {
  state: EditorState
  dispatch: (spec: TransactionSpec) => void
}

export interface ImageJob {
  docPath: string
  placeholder: string
  replacement: string
}

export function placeholderChange(source: string, job: ImageJob) {
  const from = source.indexOf(job.placeholder)
  if (from < 0 || from !== source.lastIndexOf(job.placeholder)) return null
  return { from, to: from + job.placeholder.length, insert: job.replacement }
}

export function finishImage(view: View, job: ImageJob) {
  const changes = placeholderChange(view.state.doc.toString(), job)
  if (changes) view.dispatch({ changes, annotations: Transaction.addToHistory.of(false) })
}

/** Insert immediately. Serialize the I/O so two completions never race on an inactive file. */
export class ImageQueue {
  private tail = Promise.resolve()

  constructor(
    private readonly active: (path: string) => View | undefined,
    private readonly inactive: (job: ImageJob) => Promise<void>,
    private readonly report: (error: unknown) => void,
  ) {}

  enqueue(docPath: string, name: string, upload: () => Promise<string>) {
    const view = this.active(docPath)
    if (!view || view.state.readOnly) return Promise.resolve()
    const label = name.replace(/[\\[\]\r\n]/g, ' ')
    const placeholder = '![正在上传 ' + label + '…](capydown-uploading://' + crypto.randomUUID() + ')'
    const { from, to } = view.state.selection.main
    view.dispatch({ changes: { from, to, insert: placeholder }, selection: { anchor: from + placeholder.length } })
    const job: ImageJob = { docPath, placeholder, replacement: '' }
    this.tail = this.tail.then(async () => {
      try {
        const url = await upload()
        if (!url) throw new Error('上传失败，未获取到图片地址')
        job.replacement = '![](' + url + ')'
      }
      catch (error) {
        this.report(error)
      }
      const current = this.active(docPath)
      if (current) finishImage(current, job)
      else await this.inactive(job)
    }).catch(this.report)
    return this.tail
  }
}
