/**
 * Typora 式工作台的界面状态：侧边栏、各种写作模式、编辑器主题、当前文档信息。
 * 公众号排版相关的状态仍在主 store（stores/index.ts）里。
 */
import { type EditorTypography, normalizeTypography, typographyVariables } from '../editor/typography'
import { stripMarkdownExtension } from '../../../shared/file-types'
import type { OutlineItem, TextStats } from '@renderer/editor/markdown-utils'
import type { MenuState } from '../../../shared/commands'
import { defineStore } from 'pinia'

export type EditorThemeName = 'github' | 'newsprint' | 'night' | 'marvel'

export const EDITOR_THEMES: { id: EditorThemeName, label: string, desc: string }[] = [
  { id: 'github', label: 'GitHub', desc: '干净的无衬线排版，默认主题' },
  { id: 'newsprint', label: 'Newsprint', desc: '米色纸张与衬线字体，适合长文' },
  { id: 'night', label: 'Night', desc: '低对比度深色，夜间写作' },
  { id: 'marvel', label: 'Marvel', desc: '漫威漫画风：深蓝底色、绯红与金色点缀' },
]

export function isDarkEditorTheme(theme: string): boolean {
  return theme === 'night' || theme === 'marvel'
}

const emptyStats: TextStats = {
  words: 0,
  cjk: 0,
  latinWords: 0,
  characters: 0,
  charactersWithSpaces: 0,
  paragraphs: 0,
  lines: 0,
  readingMinutes: 0,
}

export const useWorkbenchStore = defineStore('workbench', () => {
  // ------------------------------------------------------------- 布局与模式
  const imageFolder = useStorage('lb-image-folder', './assets')
  const tabsVisible = useStorage('lb-tabs-visible', true)
  const sidebarOpen = useStorage('lb-sidebar-open', true)
  const sidebarTab = useStorage<'files' | 'outline'>('lb-sidebar-tab', 'files')
  const sidebarWidth = useStorage('lb-sidebar-width', 260)
  const statusBarVisible = useStorage('lb-status-bar', true)
  const wechatOpen = useStorage('lb-wechat-open', false)
  const sourceMode = ref(false)
  const focusMode = useStorage('lb-focus-mode', false)
  const typewriterMode = useStorage('lb-typewriter-mode', false)
  const spellcheck = useStorage('lb-spellcheck', false)

  // ------------------------------------------------------------- 主题
  const storedTypography = useStorage('lb-editor-typography', normalizeTypography())
  const typography = computed(() => normalizeTypography(storedTypography.value))
  const editorStyle = computed(() => typographyVariables(typography.value))

  function setTypography(changes: Partial<EditorTypography>) {
    storedTypography.value = normalizeTypography({ ...typography.value, ...changes })
  }

  function resetTypography() {
    storedTypography.value = normalizeTypography()
  }

  const editorTheme = useStorage<EditorThemeName>('lb-editor-theme', 'github')
  const followSystem = useStorage('lb-follow-system', true)
  const prefersDark = usePreferredDark()
  const effectiveTheme = computed<EditorThemeName>(() => {
    if (followSystem.value && prefersDark.value)
      return 'night'
    return editorTheme.value
  })

  const lastLightTheme = useStorage<EditorThemeName>('lb-last-light-theme', 'github')
  const lastDarkTheme = useStorage<'night' | 'marvel'>('lb-last-dark-theme', 'night')

  watch(editorTheme, (t) => {
    if (t === 'github' || t === 'newsprint')
      lastLightTheme.value = t
    else if (t === 'night' || t === 'marvel')
      lastDarkTheme.value = t
  }, { immediate: true, flush: 'sync' })

  function toggleDark() {
    const toDark = !isDarkEditorTheme(effectiveTheme.value)
    followSystem.value = false
    editorTheme.value = toDark
      ? (lastDarkTheme.value === 'marvel' ? 'marvel' : 'night')
      : (lastLightTheme.value === 'newsprint' ? 'newsprint' : 'github')
  }

  function setTheme(theme: EditorThemeName) {
    editorTheme.value = theme
    if (theme === 'marvel') {
      // Marvel 是用户明确选择的深色主题
      followSystem.value = false
    }
    else if (followSystem.value && prefersDark.value && theme !== 'night') {
      // 保留原有行为：系统处于深色时手动选浅色主题，关闭跟随系统
      followSystem.value = false
    }
  }

  // ------------------------------------------------------------- 当前文档
  const docPath = ref('')
  const docFingerprint = ref<string | null>(null)
  const autosavePaused = ref(false)
  const docName = computed(() => {
    const base = docPath.value.split(/[\\/]/).pop() || ''
    return stripMarkdownExtension(base)
  })
  const dirty = ref(false)
  const saving = ref(false)
  const stats = shallowRef<TextStats>(emptyStats)
  const selectionStats = shallowRef<TextStats | null>(null)
  const outline = shallowRef<OutlineItem[]>([])
  const activeHeading = ref(-1)

  const menuState = computed<MenuState>(() => ({
    sourceMode: sourceMode.value,
    focusMode: focusMode.value,
    typewriterMode: typewriterMode.value,
    spellcheck: spellcheck.value,
    tabs: tabsVisible.value,
    sidebar: sidebarOpen.value,
    sidebarTab: sidebarTab.value,
    statusBar: statusBarVisible.value,
    wechat: wechatOpen.value,
    theme: effectiveTheme.value,
    followSystem: followSystem.value,
  }))

  return {
    imageFolder,
    tabsVisible,
    sidebarOpen,
    sidebarTab,
    sidebarWidth,
    statusBarVisible,
    wechatOpen,
    sourceMode,
    focusMode,
    typewriterMode,
    spellcheck,
    typography,
    editorStyle,
    setTypography,
    resetTypography,
    editorTheme,
    followSystem,
    effectiveTheme,
    setTheme,
    toggleDark,
    docPath,
    docFingerprint,
    autosavePaused,
    docName,
    dirty,
    saving,
    stats,
    selectionStats,
    outline,
    activeHeading,
    menuState,
  }
})
