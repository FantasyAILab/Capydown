/**
 * 产品名称（界面显示用）：只有一个名字 Capydown（Capybara 卡皮巴拉 + Markdown；原名 LazyBox / Slothdown）。
 * 中文语境需要说明时用 APP_DESCRIPTOR_ZH。
 * 安装包 / Bundle 名是 electron-builder 的 productName「Capydown」；appId 仍是 com.lazybox.app（见 CLAUDE.md）。
 */
export const APP_NAME = 'Capydown'
/** 窗口标题、关于面板、菜单共用 */
export const APP_DISPLAY_NAME = APP_NAME
/** 中文描述语：需要解释产品是什么时跟在名字后面 */
export const APP_DESCRIPTOR_ZH = '给公众号作者的 Markdown 编辑器'
/** 各语言共用。首屏在脚本加载前显示相同的静态文案。 */
export const APP_SLOGAN = 'Just write.'
