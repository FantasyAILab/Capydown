import GithubSlugger, { slug } from 'github-slugger'

/** 去掉标题文字里的行内 Markdown 标记，用于大纲显示 */
export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, '$1')
    .trim()
}

export const tocLine = /^ {0,3}\[toc\][ \t]*(?=\n|$)/i

export function headingSlugger() {
  const slugger = new GithubSlugger()
  return (text: string) => slugger.slug(slug(text) ? text : 'heading')
}

/** Compress skipped heading levels without indenting the first entry. */
export function tocHierarchy<T extends { level: number }>(items: T[]) {
  const parents: number[] = []
  return items.map((item) => {
    while (parents.length && parents[parents.length - 1] >= item.level)
      parents.pop()
    const depth = parents.length
    parents.push(item.level)
    return { ...item, depth }
  })
}
