import { useStore, useFileTreeStore } from '@renderer/stores'
import { addPrefix } from '@renderer/utils'
import { restorePreviewImages } from '@renderer/utils/local-image'
import { prepareImagesForCopy } from '@renderer/editor/publish-images'
import { uploadDocumentImage } from '@renderer/utils/upload-document-image'
import { isWritableDocument } from '../../../shared/file-types'

export const isCopying = ref(false)

export function useWeChatCopy() {
  const store = useStore()
  const fileTree = useFileTreeStore()
  const copyMode = useStorage(addPrefix('copyMode'), 'txt')

  async function renderedArticle() {
    const editor = store.editor
    const doc = editor?.view.state.doc
    const path = store.currentFilePath
    if (!doc || !doc.length || !isWritableDocument(path)) throw new Error('请先打开有内容的 Markdown 文档')
    // Sanitization can strip an in-progress image's src before the DOM check.
    if (doc.toString().includes('](capydown-uploading://')) throw new Error('图片还在上传，请稍后再复制')
    const active = () => path === store.currentFilePath && store.editor?.view.state.doc === doc
    const [{ processClipboardContent }] = await Promise.all([import('@renderer/utils/wechat-clipboard'), store.editorRefresh()])
    const output = document.getElementById('output')
    if (!output || !active()) throw new Error('文章已变更，请重新复制')
    // Keep preview image URLs, selection, scroll position and editor theme untouched.
    const article = output.cloneNode(true) as HTMLElement
    restorePreviewImages(article)
    processClipboardContent(article, store.primaryColor)
    return { article, path, active }
  }

  async function renderWeChatHtml(): Promise<string> {
    return (await renderedArticle()).article.innerHTML
  }

  async function copy(forceRich = false) {
    if (isCopying.value) return
    isCopying.value = true
    try {
      const { article, path, active } = await renderedArticle()
      if (!forceRich && copyMode.value === 'html') {
        await navigator.clipboard.writeText(article.innerHTML)
        toast.success('已复制 HTML 源码')
        return
      }
      const host = localStorage.getItem('imgHost')
      const configured = host && host !== 'default' && localStorage.getItem(host + 'Config')
      const workspace = fileTree.currentWorkspacePath
      const ready = await prepareImagesForCopy(article, active,
        configured ? { host, upload: src => uploadDocumentImage(src, path, workspace, host) } : undefined,
        message => window.confirm(message))
      if (!ready) return
      if (!active()) throw new Error('文章已变更，请重新复制')
      const result = await window.$api.publish('wechat', '', { title: '' }, { html: article.innerHTML })
      if (!result.success) throw new Error(result.error || '复制失败')
      toast.success(result.message, result.warnings?.length ? { description: result.warnings.join(' '), duration: 5000 } : undefined)
      return result
    }
    catch (error) {
      const message = error instanceof Error ? error.message : '复制到公众号失败'
      toast.error(message)
      return { success: false, platform: 'wechat', error: message }
    }
    finally {
      isCopying.value = false
    }
  }

  return { copy, copyMode, renderWeChatHtml }
}
