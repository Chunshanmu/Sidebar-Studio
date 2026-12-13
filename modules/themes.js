// SidebarStudio 扩展模块 · 美化主题 (Themes)
// 上传至 GitHub 仓库 modules/themes.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'themes',
    tabId: 'themes',
    label: 'Themes',
    zhLabel: '美化主题',
    version: '1.2',
    mount(api) {
      const {
        h, doc, win, ctx, toast, IDB, ICONS, MENU_BARS_ICON, DRAWER_ID,
        showPopup, closePopup, registerStyle,
        closeScriptFullscreenEditor,
        closeAllStripPopovers, toggleStripPopover, populateStripPopover, registerStripPopover,
        getInstalledThemeNames, getRawCurrentThemeName, switchSillyTavernTheme,
        getThemeCssText, syncSidebarThemeColors,
        getThemeBindings, setThemeBindings, normalizeThemeBindings,
        getThemeGroups, setThemeGroups, persistThemeGroups, normalizeThemeGroupsData,
        isTabActive: hostIsTabActive,
      } = api;

      const isTabActive = typeof hostIsTabActive === 'function' ? hostIsTabActive : () => true;
      const persistThemeGroupsData = typeof persistThemeGroups === 'function' ? persistThemeGroups : async () => {};
      const drawerSelector = DRAWER_ID ? `#${DRAWER_ID}` : '#usb-studio-drawer';
      const TH_STYLE_ID = 'usb-themes-ext-style';
      const TH_FS_ID = 'usb-theme-css-fs';
      const TH_COLOR_MODAL_ID = 'usb-theme-color-modal';
      const META_STORAGE_KEY = 'usb_themes_meta_v1';

      const HOST_TH = {
        get themeGroupsData() { return typeof getThemeGroups === 'function' ? getThemeGroups() : { groups: [], map: {} }; },
        set themeGroupsData(val) { if (typeof setThemeGroups === 'function') setThemeGroups(val); },
        get themeBindings() { return typeof getThemeBindings === 'function' ? getThemeBindings() : { autoSync: true, disableOnUnbound: true, map: {} }; },
        set themeBindings(val) {
          if (typeof setThemeBindings === 'function') {
            setThemeBindings(val);
          } else if (typeof getThemeBindings === 'function') {
            const cur = getThemeBindings();
            if (cur && val && typeof cur === 'object' && typeof val === 'object') {
              cur.autoSync = Boolean(val.autoSync);
              cur.disableOnUnbound = Boolean(val.disableOnUnbound);
              cur.map = val.map && typeof val.map === 'object' ? val.map : {};
            }
          }
        },
      };

      const SORT_OPTIONS = [
        { key: 'default', label: '默认排序' },
        { key: 'name_asc', label: '名称 A→Z' },
        { key: 'name_desc', label: '名称 Z→A' },
        { key: 'added_desc', label: '最新加入' },
        { key: 'added_asc', label: '最早加入' },
      ];

      const NATIVE_COLOR_FIELDS = [
        { key: 'main_text_color', cssVar: '--SmartThemeBodyColor', pickerId: 'main-text-color-picker', label: '正文主文字' },
        { key: 'italics_text_color', cssVar: '--SmartThemeEmColor', pickerId: 'italics-color-picker', label: '斜体 / 旁白' },
        { key: 'quote_text_color', cssVar: '--SmartThemeQuoteColor', pickerId: 'quote-color-picker', label: '引号 / 对话' },
        { key: 'underline_text_color', cssVar: '--SmartThemeUnderlineColor', pickerId: 'underline-color-picker', label: '下划线 / 强调' },
        { key: 'chat_tint_color', cssVar: '--SmartThemeChatTintColor', pickerId: 'chat-tint-color-picker', label: '聊天区底色' },
        { key: 'blur_tint_color', cssVar: '--SmartThemeBlurTintColor', pickerId: 'blur-tint-color-picker', label: 'UI 面板底色' },
        { key: 'bot_mes_blur_tint_color', cssVar: '--SmartThemeBotMesBlurTintColor', pickerId: 'bot-mes-blur-tint-color-picker', label: 'AI 消息底色' },
        { key: 'user_mes_blur_tint_color', cssVar: '--SmartThemeUserMesBlurTintColor', pickerId: 'user-mes-blur-tint-color-picker', label: '用户消息底色' },
        { key: 'shadow_color', cssVar: '--SmartThemeShadowColor', pickerId: 'shadow-color-picker', label: '阴影颜色' },
        { key: 'border_color', cssVar: '--SmartThemeBorderColor', pickerId: 'border-color-picker', label: '边框颜色' },
      ];

      const NATIVE_RANGE_FIELDS = [
        { key: 'font_scale', cssVar: '--fontScale', inputSel: 'input[name="font_scale"], #font_scale', counterSel: '#font_scale_counter', label: '字体大小缩放', min: 0.5, max: 1.5, step: 0.05, unit: 'x', fallback: 1 },
        { key: 'blur_strength', cssVar: '--blurStrength', inputSel: 'input[name="blur_strength"], #blur_strength', counterSel: '#blur_strength_counter', label: '背景模糊强度', min: 0, max: 30, step: 1, unit: '', fallback: 10 },
        { key: 'shadow_width', cssVar: '--shadowWidth', inputSel: 'input[name="shadow_width"], #shadow_width', counterSel: '#shadow_width_counter', label: '阴影宽度', min: 0, max: 5, step: 1, unit: 'px', fallback: 2 },
        { key: 'chat_width', cssVar: '--sheldWidth', inputSel: '#chat_width_slider', counterSel: '#chat_width_slider_counter', label: '聊天区宽度', min: 25, max: 100, step: 1, unit: 'vw', fallback: 50 },
      ];

      const TSTATE = {
        themeGroupFilter: 'ALL',
        themeSearchFilter: '',
        themeRandomPoolKey: 'ALL',
        lastRandomTheme: '',
        sortMode: 'default',
        orderMap: {},
        nextSeq: 1,
        batchMode: false,
        selectedThemes: new Set(),
        expandedTheme: '',
        expandedTab: 'css', // 'css' | 'vars'
        themeJsonCache: new Map(),
        themeCacheLoaded: false,
      };

      let lastThemesSig = '';
      let currentVisibleList = [];
      let metaLoaded = false;
      let activeFsOverlay = null;
      let activeFsKeydownHandler = null;
      let activeColorModal = null;
      let activeColorKeydownHandler = null;

      // =========================================================================
      // 模块样式注入（与主侧边栏变量无缝联动）
      // =========================================================================
      const CHECKER_BG = `repeating-conic-gradient(rgba(128,128,128,0.22) 0% 25%, rgba(255,255,255,0.85) 0% 50%) 50% / 10px 10px`;

      const EXT_CSS = `
${drawerSelector} .usb-th-ctrl-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  margin-bottom: 4px !important;
  flex-shrink: 0 !important;
}
${drawerSelector} .usb-th-sort-select {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 30px !important;
  padding: 0 8px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  font-size: 11.5px !important;
  outline: none !important;
  cursor: pointer !important;
}
${drawerSelector} .usb-th-batch-btn {
  flex: 0 0 auto !important;
  height: 30px !important;
  padding: 0 10px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink-sub) !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  cursor: pointer !important;
  transition: all 0.14s ease !important;
}
${drawerSelector} .usb-th-batch-btn.is-active {
  background: var(--dlb-accent) !important;
  color: var(--dlb-accent-fg) !important;
  border-color: var(--dlb-accent) !important;
}
/* 底部吸底批量操作栏（仅在批量模式时显示） */
${drawerSelector} .usb-th-batch-bar {
  position: sticky !important;
  bottom: 0 !important;
  z-index: 30 !important;
  margin-top: auto !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
  padding: 9px 10px !important;
  border-radius: 11px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--usb-th-batch-bg, var(--dlb-card, #FFFFFF)) !important;
  box-shadow: 0 -6px 18px rgba(0, 0, 0, 0.14) !important;
  flex-shrink: 0 !important;
}
${drawerSelector} .usb-th-batch-bar.is-hidden {
  display: none !important;
}
${drawerSelector} .usb-th-batch-info {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  font-size: 12px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
}
${drawerSelector} .usb-th-batch-acts {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  flex-wrap: wrap !important;
}
${drawerSelector} .usb-theme-item {
  list-style: none !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 0 !important;
}
${drawerSelector} .usb-theme-item .usb-theme-card {
  cursor: pointer !important;
}
${drawerSelector} .usb-theme-item.is-expanded .usb-theme-card {
  border-bottom-left-radius: 0 !important;
  border-bottom-right-radius: 0 !important;
  border-color: var(--dlb-border-strong) !important;
}
${drawerSelector} .usb-theme-card.is-batch-selected {
  border-color: var(--dlb-accent) !important;
  box-shadow: inset 0 0 0 1px var(--dlb-accent) !important;
}
/* 自定义复选框，避免酒馆全局 checkbox 样式把未勾选框染成黑块 */
${drawerSelector} .usb-th-chk-box {
  width: 18px !important;
  height: 18px !important;
  margin-right: 8px !important;
  border-radius: 5px !important;
  border: 1.5px solid var(--dlb-border-strong) !important;
  background: var(--dlb-card) !important;
  color: transparent !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease !important;
}
${drawerSelector} .usb-theme-card.is-batch-selected .usb-th-chk-box {
  background: var(--dlb-accent) !important;
  border-color: var(--dlb-accent) !important;
  color: var(--dlb-accent-fg) !important;
}
${drawerSelector} .usb-theme-exp-btn {
  width: 26px !important;
  height: 28px !important;
  padding: 0 !important;
  border-radius: 7px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
  transition: transform 0.16s ease, color 0.14s ease, border-color 0.14s ease !important;
}
${drawerSelector} .usb-theme-exp-btn:hover {
  border-color: var(--dlb-border-strong) !important;
  color: var(--dlb-ink) !important;
}
${drawerSelector} .usb-theme-item.is-expanded .usb-theme-exp-btn svg {
  transform: rotate(180deg) !important;
}
${drawerSelector} .usb-th-panel {
  border: 1px solid var(--dlb-border-strong) !important;
  border-top: none !important;
  border-bottom-left-radius: 10px !important;
  border-bottom-right-radius: 10px !important;
  background: var(--dlb-card) !important;
  padding: 10px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 9px !important;
}
${drawerSelector} .usb-th-panel-top {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
}
${drawerSelector} .usb-th-subtabs {
  display: inline-flex !important;
  gap: 4px !important;
  background: var(--dlb-surface) !important;
  padding: 3px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
}
${drawerSelector} .usb-th-subtab {
  height: 24px !important;
  padding: 0 9px !important;
  border-radius: 6px !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-sub) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}
${drawerSelector} .usb-th-subtab.is-active {
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  box-shadow: 0 1px 2px rgba(0,0,0,0.08) !important;
}
${drawerSelector} .usb-th-sync-badge {
  font-size: 10px !important;
  color: var(--dlb-ink-muted) !important;
}
${drawerSelector} .usb-th-css-ta {
  width: 100% !important;
  min-height: 150px !important;
  max-height: 260px !important;
  resize: vertical !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 11.5px !important;
  line-height: 1.55 !important;
  padding: 8px 9px !important;
  outline: none !important;
  box-sizing: border-box !important;
  tab-size: 2 !important;
}
${drawerSelector} .usb-th-css-meta {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  font-size: 10.5px !important;
  color: var(--dlb-ink-muted) !important;
}
${drawerSelector} .usb-th-vars-sec-title {
  font-size: 11px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink-sub) !important;
  margin: 2px 0 4px !important;
}
${drawerSelector} .usb-th-color-grid {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  gap: 6px !important;
}
${drawerSelector} .usb-th-color-btn {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  width: 100% !important;
  padding: 7px 8px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  cursor: pointer !important;
  text-align: left !important;
  transition: border-color 0.14s ease, background-color 0.14s ease !important;
}
${drawerSelector} .usb-th-color-btn:hover {
  border-color: var(--dlb-border-strong) !important;
  background: var(--dlb-card) !important;
}
${drawerSelector} .usb-th-color-info {
  display: flex !important;
  flex-direction: column !important;
  gap: 2px !important;
  min-width: 0 !important;
  flex: 1 1 auto !important;
}
${drawerSelector} .usb-th-color-label {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
${drawerSelector} .usb-th-color-code {
  font-size: 9.5px !important;
  color: var(--dlb-ink-muted) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
${drawerSelector} .usb-th-swatch-wrap {
  width: 24px !important;
  height: 24px !important;
  border-radius: 6px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: ${CHECKER_BG} !important;
  overflow: hidden !important;
  flex-shrink: 0 !important;
  position: relative !important;
}
${drawerSelector} .usb-th-swatch-fill {
  position: absolute !important;
  inset: 0 !important;
}
${drawerSelector} .usb-th-range-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
}
${drawerSelector} .usb-th-range-item {
  display: flex !important;
  flex-direction: column !important;
  gap: 3px !important;
  padding: 6px 8px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
}
${drawerSelector} .usb-th-range-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  font-size: 11px !important;
  color: var(--dlb-ink) !important;
}
${drawerSelector} .usb-th-range-val {
  font-size: 11px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink-sub) !important;
  font-variant-numeric: tabular-nums !important;
}
${drawerSelector} .usb-th-range-in {
  width: 100% !important;
  accent-color: var(--dlb-accent) !important;
  cursor: pointer !important;
}
${drawerSelector} .usb-th-panel-foot {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
  padding-top: 4px !important;
  border-top: 1px solid var(--dlb-divider) !important;
}
${drawerSelector} .usb-th-panel-foot-r {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  margin-left: auto !important;
}

/* =========================================================================
   自定义美化取色弹窗（跟随调色盘 + 自动检测透明通道黑白实底兜底）
   ========================================================================= */
#${TH_COLOR_MODAL_ID} {
  position: fixed !important;
  inset: 0 !important;
  z-index: 2147483050 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 16px !important;
  background: rgba(0, 0, 0, 0.45) !important;
  isolation: isolate !important;
  box-sizing: border-box !important;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-card {
  width: 100% !important;
  max-width: 326px !important;
  border-radius: 14px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-bg, #FFFFFF) !important;
  background-color: var(--th-fs-bg, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.28) !important;
  padding: 14px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  box-sizing: border-box !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-title {
  font-size: 13.5px !important;
  font-weight: 700 !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-close {
  width: 28px !important;
  height: 28px !important;
  border-radius: 8px !important;
  border: 1px solid var(--th-fs-border, #DCD8CE) !important;
  background: var(--th-fs-surface, #F0EFEA) !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-sv {
  position: relative !important;
  width: 100% !important;
  height: 152px !important;
  border-radius: 10px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  overflow: hidden !important;
  cursor: crosshair !important;
  touch-action: none !important;
  user-select: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-sv-white {
  position: absolute !important;
  inset: 0 !important;
  background: linear-gradient(to right, #FFFFFF, rgba(255,255,255,0)) !important;
  pointer-events: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-sv-black {
  position: absolute !important;
  inset: 0 !important;
  background: linear-gradient(to top, #000000, rgba(0,0,0,0)) !important;
  pointer-events: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-sv-thumb {
  position: absolute !important;
  width: 14px !important;
  height: 14px !important;
  border-radius: 50% !important;
  border: 2px solid #FFFFFF !important;
  box-shadow: 0 0 0 1.5px rgba(0,0,0,0.55), 0 2px 5px rgba(0,0,0,0.35) !important;
  transform: translate(-50%, -50%) !important;
  pointer-events: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-sliders {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-wrap {
  position: relative !important;
  height: 16px !important;
  border-radius: 999px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  overflow: visible !important;
  cursor: pointer !important;
  touch-action: none !important;
  user-select: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-bg {
  position: absolute !important;
  inset: 0 !important;
  border-radius: 999px !important;
  overflow: hidden !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-hue {
  background: linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%) !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-alpha-checker {
  background: ${CHECKER_BG} !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-alpha-grad {
  position: absolute !important;
  inset: 0 !important;
  border-radius: 999px !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-bar-thumb {
  position: absolute !important;
  top: 50% !important;
  width: 16px !important;
  height: 16px !important;
  border-radius: 50% !important;
  background: #FFFFFF !important;
  border: 2px solid var(--th-fs-ink, #22211E) !important;
  box-shadow: 0 1px 4px rgba(0,0,0,0.32) !important;
  transform: translate(-50%, -50%) !important;
  pointer-events: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-preview-row {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  padding: 6px 8px !important;
  border-radius: 9px !important;
  background: var(--th-fs-surface, #F0EFEA) !important;
  border: 1px solid var(--th-fs-border, #DCD8CE) !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-preview-sw {
  width: 30px !important;
  height: 30px !important;
  border-radius: 7px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: ${CHECKER_BG} !important;
  overflow: hidden !important;
  position: relative !important;
  flex-shrink: 0 !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-preview-fill {
  position: absolute !important;
  inset: 0 !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-preview-txt {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 11px !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
  flex: 1 1 auto !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-inputs {
  display: grid !important;
  grid-template-columns: 1.7fr 1fr 1fr 1fr 1fr !important;
  gap: 5px !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-field {
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  gap: 3px !important;
  min-width: 0 !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-in {
  width: 100% !important;
  height: 30px !important;
  padding: 0 4px !important;
  border-radius: 7px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-card, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 11.5px !important;
  text-align: center !important;
  box-sizing: border-box !important;
  outline: none !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-in:focus {
  border-color: var(--th-fs-accent, #2C2A26) !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-lbl {
  font-size: 10px !important;
  font-weight: 600 !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-foot {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 8px !important;
  padding-top: 2px !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-btn {
  height: 34px !important;
  padding: 0 14px !important;
  border-radius: 8px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-card, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  font-size: 12.5px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}
#${TH_COLOR_MODAL_ID} .usb-th-cp-btn.is-primary {
  background: var(--th-fs-accent, #2C2A26) !important;
  color: var(--th-fs-accent-fg, #FFFFFF) !important;
  border-color: var(--th-fs-accent, #2C2A26) !important;
}

/* =========================================================================
   全屏 CSS 编辑器（默认跟随调色盘 + 自动检测透明通道黑白实底兜底）
   ========================================================================= */
#${TH_FS_ID} {
  position: fixed !important;
  inset: 0 !important;
  z-index: 2147483000 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  padding: max(12px, env(safe-area-inset-top)) 14px max(12px, env(safe-area-inset-bottom)) !important;
  box-sizing: border-box !important;
  background: var(--th-fs-bg, #FFFFFF) !important;
  background-color: var(--th-fs-bg, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  isolation: isolate !important;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif !important;
}
#${TH_FS_ID} .usb-th-fs-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  flex-shrink: 0 !important;
  flex-wrap: wrap !important;
}
#${TH_FS_ID} .usb-th-fs-title-wrap {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  min-width: 0 !important;
  flex: 1 1 auto !important;
}
#${TH_FS_ID} .usb-th-fs-title {
  font-size: 14.5px !important;
  font-weight: 700 !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
#${TH_FS_ID} .usb-th-fs-pill {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  padding: 2px 8px !important;
  border-radius: 999px !important;
  background: var(--th-fs-surface, #F0EFEA) !important;
  border: 1px solid var(--th-fs-border, #DCD8CE) !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
#${TH_FS_ID} .usb-th-fs-ta {
  flex: 1 1 auto !important;
  width: 100% !important;
  min-height: 0 !important;
  height: 100% !important;
  box-sizing: border-box !important;
  border-radius: 11px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-card, #FFFFFF) !important;
  background-color: var(--th-fs-card, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 13px !important;
  line-height: 1.6 !important;
  padding: 12px 14px !important;
  resize: none !important;
  outline: none !important;
  overflow-y: auto !important;
  overflow-x: auto !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  tab-size: 2 !important;
  -webkit-overflow-scrolling: touch !important;
}
#${TH_FS_ID} .usb-th-fs-foot {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  flex-shrink: 0 !important;
  flex-wrap: wrap !important;
}
#${TH_FS_ID} .usb-th-fs-foot-r {
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  margin-left: auto !important;
  flex-wrap: wrap !important;
}
#${TH_FS_ID} .usb-th-fs-btn {
  height: 36px !important;
  padding: 0 14px !important;
  border-radius: 9px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-card, #FFFFFF) !important;
  color: var(--th-fs-ink, #1A1A1A) !important;
  font-size: 12.5px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 5px !important;
  cursor: pointer !important;
}
#${TH_FS_ID} .usb-th-fs-btn.is-primary {
  background: var(--th-fs-accent, #2C2A26) !important;
  color: var(--th-fs-accent-fg, #FFFFFF) !important;
  border-color: var(--th-fs-accent, #2C2A26) !important;
}
#${TH_FS_ID} .usb-th-fs-btn:disabled {
  opacity: 0.55 !important;
  cursor: not-allowed !important;
}
`;

      function ensureExtStyle() {
        if (typeof registerStyle === 'function') {
          registerStyle(TH_STYLE_ID, EXT_CSS);
          return;
        }
        const parent = doc.head || doc.documentElement;
        let st = doc.getElementById(TH_STYLE_ID);
        if (!st) {
          st = doc.createElement('style');
          st.id = TH_STYLE_ID;
          parent.appendChild(st);
        }
        if (st.textContent !== EXT_CSS) st.textContent = EXT_CSS;
      }

      ensureExtStyle();

      // =========================================================================
      // 元数据持久化（排序方式、加入先后顺序）
      // =========================================================================
      async function loadThemeMeta() {
        if (metaLoaded) return;
        metaLoaded = true;
        let raw = null;
        try {
          if (IDB && typeof IDB.get === 'function') {
            raw = await IDB.get(META_STORAGE_KEY);
          }
        } catch (_) {}
        if (!raw) {
          try {
            const s = win.localStorage.getItem(META_STORAGE_KEY);
            if (s) raw = JSON.parse(s);
          } catch (_) {}
        }
        if (raw && typeof raw === 'object') {
          if (SORT_OPTIONS.some((o) => o.key === raw.sortMode)) TSTATE.sortMode = raw.sortMode;
          if (raw.orderMap && typeof raw.orderMap === 'object') TSTATE.orderMap = { ...raw.orderMap };
          if (Number.isFinite(Number(raw.nextSeq)) && Number(raw.nextSeq) > 0) TSTATE.nextSeq = Number(raw.nextSeq);
        }
      }

      async function saveThemeMeta() {
        const payload = {
          sortMode: TSTATE.sortMode,
          orderMap: TSTATE.orderMap,
          nextSeq: TSTATE.nextSeq,
        };
        try {
          if (IDB && typeof IDB.set === 'function') {
            await IDB.set(META_STORAGE_KEY, payload);
          }
        } catch (_) {}
        try {
          win.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(payload));
        } catch (_) {}
      }

      function syncThemeOrderMap(installed) {
        let changed = false;
        let maxSeq = Number(TSTATE.nextSeq) || 1;
        Object.values(TSTATE.orderMap).forEach((v) => {
          const n = Number(v);
          if (Number.isFinite(n) && n >= maxSeq) maxSeq = n + 1;
        });
        installed.forEach((name) => {
          if (!Object.prototype.hasOwnProperty.call(TSTATE.orderMap, name)) {
            TSTATE.orderMap[name] = maxSeq++;
            changed = true;
          }
        });
        if (changed) {
          TSTATE.nextSeq = maxSeq;
          saveThemeMeta();
        }
      }

      // =========================================================================
      // 颜色数学 & 自动透明通道检测 + 调色盘/黑白实底合成
      // =========================================================================
      function parseRgbaLocal(raw) {
        const s = String(raw || '').trim();
        if (!s || s === 'transparent' || s === 'none') return null;
        const hexM = s.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
        if (hexM) {
          let code = hexM[1];
          if (code.length === 3 || code.length === 4) {
            code = code.split('').map((c) => c + c).join('');
          }
          const r = parseInt(code.slice(0, 2), 16);
          const g = parseInt(code.slice(2, 4), 16);
          const b = parseInt(code.slice(4, 6), 16);
          const a = code.length === 8 ? parseInt(code.slice(6, 8), 16) / 255 : 1;
          return { r, g, b, a };
        }
        const rgbM = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i);
        if (rgbM) {
          const r = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[1]))));
          const g = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[2]))));
          const b = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[3]))));
          let a = 1;
          if (rgbM[4] !== undefined) {
            a = parseFloat(rgbM[4]);
            if (rgbM[5] === '%') a /= 100;
          }
          return { r, g, b, a: Math.max(0, Math.min(1, a)) };
        }
        return null;
      }

      function rgbToHexLocal(r, g, b) {
        const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        return `#${to2(r)}${to2(g)}${to2(b)}`.toUpperCase();
      }

      function rgbToHsv(r, g, b) {
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const max = Math.max(rn, gn, bn);
        const min = Math.min(rn, gn, bn);
        const d = max - min;
        let hVal = 0;
        if (d !== 0) {
          if (max === rn) hVal = ((gn - bn) / d) % 6;
          else if (max === gn) hVal = (bn - rn) / d + 2;
          else hVal = (rn - gn) / d + 4;
          hVal *= 60;
          if (hVal < 0) hVal += 360;
        }
        const sVal = max === 0 ? 0 : d / max;
        return { h: hVal, s: sVal, v: max };
      }

      function hsvToRgb(hDeg, s, v) {
        const hNorm = ((hDeg % 360) + 360) % 360;
        const c = v * s;
        const x = c * (1 - Math.abs(((hNorm / 60) % 2) - 1));
        const m = v - c;
        let rn = 0; let gn = 0; let bn = 0;
        if (hNorm < 60) { rn = c; gn = x; bn = 0; }
        else if (hNorm < 120) { rn = x; gn = c; bn = 0; }
        else if (hNorm < 180) { rn = 0; gn = c; bn = x; }
        else if (hNorm < 240) { rn = 0; gn = x; bn = c; }
        else if (hNorm < 300) { rn = x; gn = 0; bn = c; }
        else { rn = c; gn = 0; bn = x; }
        return {
          r: Math.round((rn + m) * 255),
          g: Math.round((gn + m) * 255),
          b: Math.round((bn + m) * 255),
        };
      }

      function formatRgbaFromParts(r, g, b, alpha) {
        const cr = Math.max(0, Math.min(255, Math.round(r)));
        const cg = Math.max(0, Math.min(255, Math.round(g)));
        const cb = Math.max(0, Math.min(255, Math.round(b)));
        const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
        const aStr = a >= 0.995 ? '1' : String(Math.round(a * 100) / 100);
        return `rgba(${cr}, ${cg}, ${cb}, ${aStr})`;
      }

      function luminanceLocal(hexOrCss) {
        if (typeof api.getLuminance === 'function') {
          try {
            const p = parseRgbaLocal(hexOrCss);
            if (p) return api.getLuminance(rgbToHexLocal(p.r, p.g, p.b));
          } catch (_) {}
        }
        const p = parseRgbaLocal(hexOrCss);
        if (!p) return 0.9;
        const [r, g, b] = [p.r, p.g, p.b].map((v) => {
          const n = v / 255;
          return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }

      // 自动检查 alpha 通道：实色直接沿用调色盘；透明/半透明则自动用黑/白实底垫底
      function resolveOpaquePaletteTheme() {
        const drawerEl = api.drawer || (DRAWER_ID ? doc.getElementById(DRAWER_ID) : null);
        const readDrawerVar = (name) => {
          if (!drawerEl) return '';
          const inlineVal = drawerEl.style.getPropertyValue(name).trim();
          if (inlineVal) return inlineVal;
          try {
            return win.getComputedStyle(drawerEl).getPropertyValue(name).trim();
          } catch (_) {
            return '';
          }
        };

        let palColors = null;
        try {
          const fixedMono = typeof api.getSidebarFixedColor === 'function' && api.getSidebarFixedColor();
          if (fixedMono) {
            palColors = {
              bg: '#F4F4F5',
              card: '#FFFFFF',
              surface: '#EAEAEF',
              border: '#DFDFE4',
              textMain: '#1E1E22',
              textSub: '#575760',
              textMuted: '#7E7E88',
              accent: '#232327',
            };
          } else {
            const pal = typeof api.getPalette === 'function' ? api.getPalette() : null;
            if (pal && pal.enabled && pal.globalShift && pal.colors) {
              palColors = pal.colors;
            } else if (typeof api.getCachedNativeThemeColors === 'function') {
              palColors = api.getCachedNativeThemeColors();
            }
          }
        } catch (_) {}

        let blurTintRaw = '';
        try {
          blurTintRaw = win.getComputedStyle(doc.documentElement).getPropertyValue('--SmartThemeBlurTintColor').trim();
        } catch (_) {}

        const rawInk = readDrawerVar('--dlb-ink') || (palColors && palColors.textMain) || '#1A1A1A';
        const likelyDark = luminanceLocal(rawInk) > 0.52;

        // 透明美化时的纯黑白搭配垫底色
        const monoBg = likelyDark ? '#18181B' : '#FFFFFF';
        const monoCard = likelyDark ? '#222226' : '#FAFAFA';
        const monoSurface = likelyDark ? '#2C2C31' : '#F2F2F4';
        const monoBorder = likelyDark ? '#3A3A42' : '#E2E2E6';
        const monoBorderStrong = likelyDark ? '#4E4E58' : '#CFCFD6';
        const monoAccent = likelyDark ? '#F4F4F5' : '#18181B';

        // 检查候选色 alpha 通道：仅当不透明度足够高（>= 0.92）才直接取用；
        // 若为透明/半透明（alpha < 0.92），则以黑白实底垫底合成或直接回退黑白实底
        const pickSolidOrMono = (candidates, monoFallback) => {
          for (const cand of candidates) {
            const parsed = parseRgbaLocal(cand);
            if (!parsed) continue;
            if (parsed.a >= 0.92) {
              return rgbToHexLocal(parsed.r, parsed.g, parsed.b);
            }
            if (parsed.a >= 0.25) {
              const base = likelyDark ? { r: 24, g: 24, b: 27 } : { r: 255, g: 255, b: 255 };
              const a = parsed.a;
              return rgbToHexLocal(
                parsed.r * a + base.r * (1 - a),
                parsed.g * a + base.g * (1 - a),
                parsed.b * a + base.b * (1 - a),
              );
            }
            // alpha < 0.25 视为全透美化，直接采用黑白实底
            return monoFallback;
          }
          return monoFallback;
        };

        const bg = pickSolidOrMono([
          readDrawerVar('--dlb-bg'),
          palColors && palColors.bg,
          blurTintRaw,
        ], monoBg);

        const bgIsDark = luminanceLocal(bg) < 0.44;
        const card = pickSolidOrMono([
          readDrawerVar('--dlb-card'),
          palColors && palColors.card,
          blurTintRaw,
        ], bgIsDark ? '#222226' : '#FFFFFF');

        const surface = pickSolidOrMono([
          readDrawerVar('--dlb-surface'),
          palColors && palColors.surface,
        ], bgIsDark ? '#2C2C31' : '#F2F2F4');

        const border = pickSolidOrMono([
          readDrawerVar('--dlb-border'),
          palColors && palColors.border,
        ], bgIsDark ? '#3A3A42' : monoBorder);

        const borderStrong = pickSolidOrMono([
          readDrawerVar('--dlb-border-strong'),
          readDrawerVar('--dlb-border'),
          palColors && palColors.border,
        ], bgIsDark ? '#4E4E58' : monoBorderStrong);

        let ink = pickSolidOrMono([
          readDrawerVar('--dlb-ink'),
          palColors && palColors.textMain,
        ], bgIsDark ? '#F4F4F5' : '#18181B');
        const finalInkLum = luminanceLocal(ink);
        if (bgIsDark && finalInkLum < 0.42) ink = '#F4F4F5';
        if (!bgIsDark && finalInkLum > 0.58) ink = '#18181B';

        let inkSub = pickSolidOrMono([
          readDrawerVar('--dlb-ink-sub'),
          palColors && palColors.textSub,
        ], bgIsDark ? '#B4B4BC' : '#55555E');
        const subLum = luminanceLocal(inkSub);
        if (bgIsDark && subLum < 0.30) inkSub = '#B4B4BC';
        if (!bgIsDark && subLum > 0.72) inkSub = '#55555E';

        let accent = pickSolidOrMono([
          readDrawerVar('--dlb-accent'),
          palColors && palColors.accent,
        ], bgIsDark ? '#F4F4F5' : monoAccent);
        const accLum = luminanceLocal(accent);
        if (bgIsDark && accLum < 0.25) accent = '#F4F4F5';
        if (!bgIsDark && accLum > 0.80) accent = '#18181B';

        const accentFg = luminanceLocal(accent) > 0.54 ? '#18181B' : '#FFFFFF';

        return { bg, card, surface, border, borderStrong, ink, inkSub, accent, accentFg };
      }

      function applyOpaqueVarsToEl(el, setOwnBg = false) {
        if (!el) return;
        const t = resolveOpaquePaletteTheme();
        const pairs = [
          ['--th-fs-bg', t.bg],
          ['--th-fs-card', t.card],
          ['--th-fs-surface', t.surface],
          ['--th-fs-border', t.border],
          ['--th-fs-border-strong', t.borderStrong],
          ['--th-fs-ink', t.ink],
          ['--th-fs-ink-sub', t.inkSub],
          ['--th-fs-accent', t.accent],
          ['--th-fs-accent-fg', t.accentFg],
        ];
        pairs.forEach(([k, v]) => el.style.setProperty(k, v, 'important'));
        if (setOwnBg) {
          el.style.setProperty('background', t.bg, 'important');
          el.style.setProperty('background-color', t.bg, 'important');
          el.style.setProperty('color', t.ink, 'important');
        }
      }

      function syncBatchBarOpaqueBg() {
        if (!batchBar) return;
        const t = resolveOpaquePaletteTheme();
        batchBar.style.setProperty('--usb-th-batch-bg', t.card, 'important');
      }

      function closeCssFullscreenEditor() {
        const prev = doc.getElementById(TH_FS_ID);
        if (prev) prev.remove();
        activeFsOverlay = null;
        if (activeFsKeydownHandler) {
          win.removeEventListener('keydown', activeFsKeydownHandler, true);
          activeFsKeydownHandler = null;
        }
      }

      function closeStyledColorPickerModal() {
        const prev = doc.getElementById(TH_COLOR_MODAL_ID);
        if (prev) prev.remove();
        activeColorModal = null;
        if (activeColorKeydownHandler) {
          win.removeEventListener('keydown', activeColorKeydownHandler, true);
          activeColorKeydownHandler = null;
        }
      }

      // =========================================================================
      // 自定义美化取色弹窗（HSV 调色板 + 透明度 + Hex/RGB 输入，打开时不自动弹输入法）
      // =========================================================================
      function openStyledColorPickerModal(titleText, initialColorStr, onConfirm) {
        ensureExtStyle();
        closeStyledColorPickerModal();

        const initParsed = parseRgbaLocal(initialColorStr) || { r: 34, g: 33, b: 30, a: 1 };
        const initHsv = rgbToHsv(initParsed.r, initParsed.g, initParsed.b);
        const state = {
          h: initHsv.h,
          s: initHsv.s,
          v: initHsv.v,
          a: initParsed.a,
        };

        const overlay = h('div');
        overlay.id = TH_COLOR_MODAL_ID;
        applyOpaqueVarsToEl(overlay, false);
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) closeStyledColorPickerModal();
        });

        const card = h('div', 'usb-th-cp-card');
        card.addEventListener('click', (e) => e.stopPropagation());

        const head = h('div', 'usb-th-cp-head');
        head.append(h('div', 'usb-th-cp-title', titleText));
        const closeBtn = h('button', 'usb-th-cp-close');
        closeBtn.type = 'button';
        closeBtn.title = '关闭';
        closeBtn.innerHTML = ICONS.close || '✕';
        closeBtn.addEventListener('click', closeStyledColorPickerModal);
        head.append(closeBtn);

        // 2D 饱和度 / 明度面板
        const svBox = h('div', 'usb-th-cp-sv');
        const svWhite = h('div', 'usb-th-cp-sv-white');
        const svBlack = h('div', 'usb-th-cp-sv-black');
        const svThumb = h('div', 'usb-th-cp-sv-thumb');
        svBox.append(svWhite, svBlack, svThumb);

        // 色相条 + 透明度条
        const slidersWrap = h('div', 'usb-th-cp-sliders');

        const hueWrap = h('div', 'usb-th-cp-bar-wrap');
        const hueBg = h('div', 'usb-th-cp-bar-bg usb-th-cp-bar-hue');
        const hueThumb = h('div', 'usb-th-cp-bar-thumb');
        hueWrap.append(hueBg, hueThumb);

        const alphaWrap = h('div', 'usb-th-cp-bar-wrap');
        const alphaChecker = h('div', 'usb-th-cp-bar-bg usb-th-cp-bar-alpha-checker');
        const alphaGrad = h('div', 'usb-th-cp-bar-alpha-grad');
        const alphaThumb = h('div', 'usb-th-cp-bar-thumb');
        alphaChecker.append(alphaGrad);
        alphaWrap.append(alphaChecker, alphaThumb);
        slidersWrap.append(hueWrap, alphaWrap);

        // 实时预览条
        const previewRow = h('div', 'usb-th-cp-preview-row');
        const previewSw = h('div', 'usb-th-cp-preview-sw');
        const previewFill = h('div', 'usb-th-cp-preview-fill');
        previewSw.append(previewFill);
        const previewTxt = h('div', 'usb-th-cp-preview-txt');
        previewRow.append(previewSw, previewTxt);

        // Hex / R / G / B / A(%) 输入框（禁止自动聚焦，避免移动端自动弹输入法）
        const inputsGrid = h('div', 'usb-th-cp-inputs');
        const makeInputField = (lbl, opts = {}) => {
          const wrap = h('div', 'usb-th-cp-field');
          const inp = h('input', 'usb-th-cp-in');
          inp.type = 'text';
          inp.autocomplete = 'off';
          inp.spellcheck = false;
          if (opts.inputMode) inp.setAttribute('inputmode', opts.inputMode);
          if (opts.maxLength) inp.maxLength = opts.maxLength;
          inp.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') inp.blur();
          });
          wrap.append(inp, h('span', 'usb-th-cp-lbl', lbl));
          inputsGrid.append(wrap);
          return inp;
        };

        const hexIn = makeInputField('Hex (#)', { maxLength: 32 });
        const rIn = makeInputField('R', { inputMode: 'numeric', maxLength: 3 });
        const gIn = makeInputField('G', { inputMode: 'numeric', maxLength: 3 });
        const bIn = makeInputField('B', { inputMode: 'numeric', maxLength: 3 });
        const aIn = makeInputField('A%', { inputMode: 'numeric', maxLength: 3 });

        const syncUI = (skipInputEl = null) => {
          const rgb = hsvToRgb(state.h, state.s, state.v);
          const hex = rgbToHexLocal(rgb.r, rgb.g, rgb.b);
          const rgbaStr = formatRgbaFromParts(rgb.r, rgb.g, rgb.b, state.a);

          svBox.style.setProperty('background-color', `hsl(${Math.round(state.h)}, 100%, 50%)`, 'important');
          svThumb.style.left = `${(state.s * 100).toFixed(2)}%`;
          svThumb.style.top = `${((1 - state.v) * 100).toFixed(2)}%`;

          hueThumb.style.left = `${((state.h / 360) * 100).toFixed(2)}%`;
          alphaThumb.style.left = `${(state.a * 100).toFixed(2)}%`;
          alphaGrad.style.background = `linear-gradient(to right, rgba(${rgb.r},${rgb.g},${rgb.b},0), rgba(${rgb.r},${rgb.g},${rgb.b},1))`;

          previewFill.style.background = rgbaStr;
          previewTxt.textContent = rgbaStr;

          if (skipInputEl !== hexIn) hexIn.value = hex;
          if (skipInputEl !== rIn) rIn.value = String(rgb.r);
          if (skipInputEl !== gIn) gIn.value = String(rgb.g);
          if (skipInputEl !== bIn) bIn.value = String(rgb.b);
          if (skipInputEl !== aIn) aIn.value = String(Math.round(state.a * 100));
        };

        // 指针拖动绑定工具
        const bindDrag = (el, onPoint) => {
          let dragging = false;
          const handleMove = (e) => {
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            onPoint(x, y);
          };
          el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            dragging = true;
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
            handleMove(e);
          });
          el.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            e.preventDefault();
            handleMove(e);
          });
          const endDrag = (e) => {
            if (!dragging) return;
            dragging = false;
            try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          };
          el.addEventListener('pointerup', endDrag);
          el.addEventListener('pointercancel', endDrag);
        };

        bindDrag(svBox, (x, y) => {
          state.s = x;
          state.v = 1 - y;
          syncUI();
        });
        bindDrag(hueWrap, (x) => {
          state.h = Math.max(0, Math.min(359.9, x * 360));
          syncUI();
        });
        bindDrag(alphaWrap, (x) => {
          state.a = Math.round(x * 100) / 100;
          syncUI();
        });

        // Hex / rgb() / rgba() 输入解析
        const applyHexOrCssInput = () => {
          const parsed = parseRgbaLocal(hexIn.value);
          if (!parsed) return;
          const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
          state.h = hsv.h;
          state.s = hsv.s;
          state.v = hsv.v;
          if (/rgba?\(/i.test(hexIn.value) || /^#?[0-9a-fA-F]{8}$/.test(hexIn.value.trim()) || /^#?[0-9a-fA-F]{4}$/.test(hexIn.value.trim())) {
            state.a = parsed.a;
          }
          syncUI(hexIn);
        };
        hexIn.addEventListener('input', applyHexOrCssInput);
        hexIn.addEventListener('blur', () => syncUI());

        // R / G / B 数值输入
        const applyRgbInputs = (srcEl) => {
          const clampByte = (v, fb) => {
            const n = parseInt(String(v).trim(), 10);
            return Number.isFinite(n) ? Math.max(0, Math.min(255, n)) : fb;
          };
          const cur = hsvToRgb(state.h, state.s, state.v);
          const nr = clampByte(rIn.value, cur.r);
          const ng = clampByte(gIn.value, cur.g);
          const nb = clampByte(bIn.value, cur.b);
          const hsv = rgbToHsv(nr, ng, nb);
          state.h = hsv.h;
          state.s = hsv.s;
          state.v = hsv.v;
          syncUI(srcEl);
        };
        [rIn, gIn, bIn].forEach((el) => {
          el.addEventListener('input', () => applyRgbInputs(el));
          el.addEventListener('blur', () => syncUI());
        });

        aIn.addEventListener('input', () => {
          const n = parseInt(String(aIn.value).trim(), 10);
          if (!Number.isFinite(n)) return;
          state.a = Math.max(0, Math.min(100, n)) / 100;
          syncUI(aIn);
        });
        aIn.addEventListener('blur', () => syncUI());

        // 底部按钮
        const foot = h('div', 'usb-th-cp-foot');
        const cancelBtn = h('button', 'usb-th-cp-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closeStyledColorPickerModal);

        const okBtn = h('button', 'usb-th-cp-btn is-primary', '确定');
        okBtn.type = 'button';
        okBtn.addEventListener('click', () => {
          const rgb = hsvToRgb(state.h, state.s, state.v);
          const rgbaStr = formatRgbaFromParts(rgb.r, rgb.g, rgb.b, state.a);
          closeStyledColorPickerModal();
          if (typeof onConfirm === 'function') onConfirm(rgbaStr);
        });
        foot.append(cancelBtn, okBtn);

        card.append(head, svBox, slidersWrap, previewRow, inputsGrid, foot);
        overlay.append(card);
        doc.body.appendChild(overlay);
        activeColorModal = overlay;

        syncUI();

        activeColorKeydownHandler = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeStyledColorPickerModal();
          }
        };
        win.addEventListener('keydown', activeColorKeydownHandler, true);
      }

      // =========================================================================
      // 酒馆原生主题读写与同步 API（/api/settings/get + /api/themes/save + power_user）
      // =========================================================================
      function getStHeaders() {
        try {
          const c = typeof ctx === 'function' ? ctx() : null;
          if (c && typeof c.getRequestHeaders === 'function') {
            return { ...c.getRequestHeaders(), 'Content-Type': 'application/json' };
          }
        } catch (_) {}
        return { 'Content-Type': 'application/json' };
      }

      async function fetchAllSillyTavernThemes(force = false) {
        if (TSTATE.themeCacheLoaded && !force) return TSTATE.themeJsonCache;
        try {
          const resp = await win.fetch('/api/settings/get', {
            method: 'POST',
            headers: getStHeaders(),
            body: JSON.stringify({}),
          });
          if (resp && resp.ok) {
            const data = await resp.json();
            if (data && Array.isArray(data.themes)) {
              TSTATE.themeJsonCache.clear();
              data.themes.forEach((th) => {
                if (th && typeof th.name === 'string' && th.name.trim()) {
                  TSTATE.themeJsonCache.set(th.name.trim(), th);
                }
              });
              TSTATE.themeCacheLoaded = true;
            }
          }
        } catch (_) {}
        return TSTATE.themeJsonCache;
      }

      function buildCurrentThemeSnapshot(themeName) {
        const c = typeof ctx === 'function' ? ctx() : null;
        const pus = (c && c.powerUserSettings) ? c.powerUserSettings : {};
        const cached = TSTATE.themeJsonCache.get(themeName) || {};
        const snap = { ...cached, name: themeName };

        NATIVE_COLOR_FIELDS.forEach((f) => {
          if (pus[f.key] !== undefined) {
            snap[f.key] = pus[f.key];
          } else if (snap[f.key] === undefined) {
            try {
              const v = win.getComputedStyle(doc.documentElement).getPropertyValue(f.cssVar).trim();
              if (v) snap[f.key] = v;
            } catch (_) {}
          }
        });
        NATIVE_RANGE_FIELDS.forEach((f) => {
          if (pus[f.key] !== undefined) {
            snap[f.key] = Number(pus[f.key]);
          } else if (snap[f.key] === undefined) {
            snap[f.key] = f.fallback;
          }
        });

        const ta = doc.querySelector('#customCSS');
        if (ta && typeof ta.value === 'string') {
          snap.custom_css = ta.value;
        } else if (typeof pus.custom_css === 'string') {
          snap.custom_css = pus.custom_css;
        } else if (typeof getThemeCssText === 'function') {
          snap.custom_css = getThemeCssText() || '';
        } else {
          snap.custom_css = snap.custom_css || '';
        }
        return snap;
      }

      async function loadThemeDataForEdit(themeName, forceRefresh = false) {
        const curTheme = getRawCurrentThemeName();
        await fetchAllSillyTavernThemes(forceRefresh);
        if (themeName === curTheme) {
          return buildCurrentThemeSnapshot(themeName);
        }
        const hit = TSTATE.themeJsonCache.get(themeName);
        if (hit) return { ...hit };
        return { name: themeName, custom_css: '' };
      }

      function applyEditsToActiveSillyTavern(edits) {
        const c = typeof ctx === 'function' ? ctx() : null;
        const pus = (c && c.powerUserSettings) ? c.powerUserSettings : null;
        const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
        const CustomEventCtor = (win && typeof win.CustomEvent === 'function') ? win.CustomEvent : CustomEvent;

        NATIVE_COLOR_FIELDS.forEach((f) => {
          if (edits[f.key] === undefined) return;
          const val = String(edits[f.key]);
          if (pus) pus[f.key] = val;
          try { doc.documentElement.style.setProperty(f.cssVar, val); } catch (_) {}
          const picker = doc.getElementById(f.pickerId);
          if (picker) {
            try {
              picker.setAttribute('color', val);
              picker.dispatchEvent(new CustomEventCtor('change', { bubbles: true, detail: { rgba: val } }));
            } catch (_) {}
          }
        });

        NATIVE_RANGE_FIELDS.forEach((f) => {
          if (edits[f.key] === undefined) return;
          const num = Number(edits[f.key]);
          if (!Number.isFinite(num)) return;
          if (pus) pus[f.key] = num;
          try {
            const cssVal = f.key === 'chat_width' ? `${num}vw` : String(num);
            doc.documentElement.style.setProperty(f.cssVar, cssVal);
          } catch (_) {}
          const inp = doc.querySelector(f.inputSel);
          if (inp) {
            try {
              inp.value = String(num);
              inp.dispatchEvent(new EventCtor('input', { bubbles: true }));
              inp.dispatchEvent(new EventCtor('mouseup', { bubbles: true }));
            } catch (_) {}
          }
          const cnt = doc.querySelector(f.counterSel);
          if (cnt) {
            try { cnt.value = String(num); } catch (_) {}
          }
        });

        if (edits.custom_css !== undefined) {
          const cssStr = String(edits.custom_css);
          if (pus) pus.custom_css = cssStr;
          const ta = doc.querySelector('#customCSS');
          if (ta) {
            ta.value = cssStr;
            try {
              ta.dispatchEvent(new EventCtor('input', { bubbles: true }));
              ta.dispatchEvent(new EventCtor('change', { bubbles: true }));
            } catch (_) {}
          }
          let st = doc.getElementById('custom-style');
          if (!st) {
            st = doc.createElement('style');
            st.id = 'custom-style';
            (doc.head || doc.documentElement).appendChild(st);
          }
          st.textContent = cssStr;
        }

        if (c && typeof c.saveSettingsDebounced === 'function') {
          try { c.saveSettingsDebounced(); } catch (_) {}
        }
        if (typeof syncSidebarThemeColors === 'function') {
          win.setTimeout(() => {
            try { syncSidebarThemeColors(); } catch (_) {}
          }, 80);
        }
      }

      async function saveAndSyncThemeEdits(themeName, baseObj, edits) {
        const curTheme = getRawCurrentThemeName();
        const isCurrent = themeName === curTheme;
        const merged = { ...(baseObj || {}), ...edits, name: themeName };

        if (isCurrent) {
          applyEditsToActiveSillyTavern(edits);
          const nativeUpdateBtn = doc.getElementById('ui-preset-update-button');
          if (nativeUpdateBtn) {
            try {
              nativeUpdateBtn.click();
              TSTATE.themeJsonCache.set(themeName, merged);
              return { ok: true, mode: 'native_button' };
            } catch (_) {}
          }
        }

        const resp = await win.fetch('/api/themes/save', {
          method: 'POST',
          headers: getStHeaders(),
          body: JSON.stringify(merged),
        });
        if (!resp || !resp.ok) {
          throw new Error(`HTTP ${resp ? resp.status : 'ERR'}`);
        }
        TSTATE.themeJsonCache.set(themeName, merged);
        return { ok: true, mode: isCurrent ? 'api_current' : 'api_inactive' };
      }

      // =========================================================================
      // 全屏 CSS 编辑器弹窗（自动跟随调色盘，检测透明通道自动黑白实底兜底）
      // =========================================================================
      function openCssFullscreenEditor(themeName, initialCss, opts = {}) {
        ensureExtStyle();
        if (typeof closeScriptFullscreenEditor === 'function') closeScriptFullscreenEditor();
        closeCssFullscreenEditor();

        const isCur = themeName === getRawCurrentThemeName();
        const wrap = h('div');
        wrap.id = TH_FS_ID;
        applyOpaqueVarsToEl(wrap, true);

        const head = h('div', 'usb-th-fs-head');
        const titleWrap = h('div', 'usb-th-fs-title-wrap');
        titleWrap.append(
          h('div', 'usb-th-fs-title', `CSS 全屏编辑 · ${themeName}`),
          h('span', 'usb-th-fs-pill', isCur ? '当前使用中' : '非当前主题'),
        );
        const statPill = h('span', 'usb-th-fs-pill');
        head.append(titleWrap, statPill);

        const ta = h('textarea', 'usb-th-fs-ta');
        ta.spellcheck = false;
        ta.value = String(initialCss ?? '');
        const syncStat = () => {
          const val = ta.value || '';
          const lines = val ? val.split('\n').length : 0;
          statPill.textContent = `${lines} 行 · ${val.length} 字`;
        };
        syncStat();
        ta.addEventListener('input', syncStat);
        ta.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Tab') {
            e.preventDefault();
            const start = ta.selectionStart;
            const end = ta.selectionEnd;
            ta.value = ta.value.slice(0, start) + '  ' + ta.value.slice(end);
            ta.selectionStart = ta.selectionEnd = start + 2;
            syncStat();
          } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            saveBtn.click();
          }
        });

        const foot = h('div', 'usb-th-fs-foot');
        const copyBtn = h('button', 'usb-th-fs-btn', '复制 CSS');
        copyBtn.type = 'button';
        copyBtn.addEventListener('click', async () => {
          try {
            await win.navigator.clipboard.writeText(ta.value);
            toast('已复制 CSS 到剪贴板', 'success');
          } catch (_) {
            toast('复制失败，请手动全选复制', 'warning');
          }
        });

        const footR = h('div', 'usb-th-fs-foot-r');
        const cancelBtn = h('button', 'usb-th-fs-btn', '返回');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => {
          if (typeof opts.onApplyDraft === 'function') opts.onApplyDraft(ta.value);
          closeCssFullscreenEditor();
        });

        const saveBtn = h('button', 'usb-th-fs-btn is-primary', '保存并同步到酒馆');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          const prevText = saveBtn.textContent;
          saveBtn.textContent = '同步中…';
          try {
            if (typeof opts.onApplyDraft === 'function') opts.onApplyDraft(ta.value);
            if (typeof opts.onSave === 'function') {
              await opts.onSave(ta.value);
            }
            closeCssFullscreenEditor();
          } catch (err) {
            toast(`保存失败：${err && err.message ? err.message : '未知错误'}`, 'warning');
          } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = prevText;
          }
        });

        footR.append(cancelBtn, saveBtn);
        foot.append(copyBtn, footR);

        wrap.append(head, ta, foot);
        doc.body.appendChild(wrap);
        activeFsOverlay = wrap;

        activeFsKeydownHandler = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (typeof opts.onApplyDraft === 'function') opts.onApplyDraft(ta.value);
            closeCssFullscreenEditor();
          }
        };
        win.addEventListener('keydown', activeFsKeydownHandler, true);
      }

      // =========================================================================
      // 主界面结构（批量操作栏放在列表最底部并吸底，平常隐藏）
      // =========================================================================
      const paneThemes = h('div', 'dlb-pane');

      const themesTop = h('div', 'usb-themes-top');
      const themeSearchIn = h('input', 'dlb-input');
      themeSearchIn.type = 'search';
      themeSearchIn.autocomplete = 'off';
      themeSearchIn.placeholder = '搜索美化名称或分组…';
      themeSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
      themeSearchIn.addEventListener('input', () => {
        TSTATE.themeSearchFilter = themeSearchIn.value;
        renderThemesPage();
      });

      const themeRandBtn = h('button', 'usb-friend-gacha-btn');
      themeRandBtn.type = 'button';
      themeRandBtn.title = '随机抽取一套美化';
      themeRandBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg><span>随机</span>`;
      themeRandBtn.addEventListener('click', openThemeRandomPopup);

      const themeGrpMgrBtn = h('button', 'dlb-layout-btn');
      themeGrpMgrBtn.type = 'button';
      themeGrpMgrBtn.title = '管理美化虚拟分组';
      themeGrpMgrBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`;
      themeGrpMgrBtn.addEventListener('click', openThemeGroupsManagerPopup);
      themesTop.append(themeSearchIn, themeRandBtn, themeGrpMgrBtn);

      const themesCtrlRow = h('div', 'usb-th-ctrl-row');
      const sortSelect = h('select', 'usb-th-sort-select');
      sortSelect.title = '美化列表排序方式';
      SORT_OPTIONS.forEach((opt) => {
        const o = doc.createElement('option');
        o.value = opt.key;
        o.textContent = `排序：${opt.label}`;
        sortSelect.appendChild(o);
      });
      sortSelect.addEventListener('change', () => {
        TSTATE.sortMode = sortSelect.value;
        saveThemeMeta();
        renderThemesPage(true);
      });

      const batchToggleBtn = h('button', 'usb-th-batch-btn');
      batchToggleBtn.type = 'button';
      batchToggleBtn.title = '批量选择美化并移入分组';
      batchToggleBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg><span>批量分组</span>`;
      batchToggleBtn.addEventListener('click', () => {
        TSTATE.batchMode = !TSTATE.batchMode;
        if (TSTATE.batchMode) {
          TSTATE.expandedTheme = '';
        } else {
          TSTATE.selectedThemes.clear();
        }
        renderThemesPage(true);
      });
      themesCtrlRow.append(sortSelect, batchToggleBtn);

      const themesGroupRow = h('div', 'usb-hscroll-row');
      const themesGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
      themesGroupMenuBtn.type = 'button';
      themesGroupMenuBtn.title = '展开美化分组下拉列表';
      themesGroupMenuBtn.innerHTML = MENU_BARS_ICON;
      themesGroupMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStripPopover('themeGroups');
      });
      const themesGroupStrip = h('div', 'dlb-tag-strip');
      const themesGroupPopover = h('div', 'usb-strip-popover');
      themesGroupPopover.addEventListener('click', (e) => e.stopPropagation());
      themesGroupRow.append(themesGroupMenuBtn, themesGroupStrip, themesGroupPopover);

      const themesList = h('ul', 'usb-theme-list');

      // 底部吸底批量操作栏（仅在 batchMode 为 true 时可见）
      const batchBar = h('div', 'usb-th-batch-bar is-hidden');
      const batchInfoEl = h('div', 'usb-th-batch-info', '已选 0 项');
      const batchActsEl = h('div', 'usb-th-batch-acts');
      const batchSelAllBtn = h('button', 'dlb-btn is-sm', '全选当前');
      batchSelAllBtn.type = 'button';
      const batchMoveBtn = h('button', 'dlb-btn is-sm is-primary', '加入分组…');
      batchMoveBtn.type = 'button';
      const batchExitBtn = h('button', 'dlb-btn is-sm', '完成');
      batchExitBtn.type = 'button';

      batchSelAllBtn.addEventListener('click', () => {
        const allVisibleSelected = currentVisibleList.length > 0 && currentVisibleList.every((t) => TSTATE.selectedThemes.has(t));
        if (allVisibleSelected) {
          currentVisibleList.forEach((t) => TSTATE.selectedThemes.delete(t));
        } else {
          currentVisibleList.forEach((t) => TSTATE.selectedThemes.add(t));
        }
        syncBatchSelectionInPlace();
      });
      batchMoveBtn.addEventListener('click', () => {
        if (!TSTATE.selectedThemes.size) return;
        openThemeGroupAssignPopup(Array.from(TSTATE.selectedThemes));
      });
      batchExitBtn.addEventListener('click', () => {
        TSTATE.batchMode = false;
        TSTATE.selectedThemes.clear();
        renderThemesPage(true);
      });
      batchActsEl.append(batchSelAllBtn, batchMoveBtn, batchExitBtn);
      batchBar.append(batchInfoEl, batchActsEl);

      paneThemes.append(themesTop, themesCtrlRow, themesGroupRow, themesList, batchBar);

      function updateBatchBarUI() {
        batchBar.classList.toggle('is-hidden', !TSTATE.batchMode);
        if (!TSTATE.batchMode) return;
        syncBatchBarOpaqueBg();
        const cnt = TSTATE.selectedThemes.size;
        const allVisibleSelected = currentVisibleList.length > 0 && currentVisibleList.every((t) => TSTATE.selectedThemes.has(t));
        batchInfoEl.textContent = `已选 ${cnt} 项`;
        batchSelAllBtn.textContent = allVisibleSelected ? '取消全选' : '全选当前';
        batchMoveBtn.disabled = cnt === 0;
      }

      // 原地更新选中状态，不销毁重建列表 DOM，彻底消除滚动跳动
      function syncBatchSelectionInPlace() {
        const cards = themesList.querySelectorAll('.usb-theme-card[data-theme-name]');
        cards.forEach((card) => {
          const tn = card.getAttribute('data-theme-name');
          const sel = TSTATE.selectedThemes.has(tn);
          card.classList.toggle('is-batch-selected', sel);
        });
        updateBatchBarUI();
      }

      function getThemeBoundScriptCount(themeName) {
        const tb = HOST_TH.themeBindings;
        if (!tb || !tb.map || !themeName) return 0;
        const arr = tb.map[themeName];
        return Array.isArray(arr) ? arr.length : 0;
      }

      // =========================================================================
      // 分组赋值（支持单套 & 批量）
      // =========================================================================
      function openThemeGroupAssignPopup(themeNamesInput) {
        const targets = Array.isArray(themeNamesInput)
          ? themeNamesInput.filter(Boolean)
          : [themeNamesInput].filter(Boolean);
        if (!targets.length) return;
        const isBatch = targets.length > 1;

        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;
        const curGrp = isBatch ? '' : (gd.map[targets[0]] || '');

        const titleText = isBatch
          ? `批量移入分组 · 已选 ${targets.length} 套美化`
          : `设置分组 · ${targets[0]}`;
        const title = h('div', 'dlb-pop-title', titleText);
        const listWrap = h('div', 'usb-gacha-pool-dd is-open');
        listWrap.style.cssText = 'position:static !important;display:flex !important;max-height:180px !important;box-shadow:none !important;margin-bottom:8px !important;';

        const assignTo = async (grp) => {
          const nextGd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
          const cleanGrp = String(grp || '').trim();
          if (cleanGrp && !nextGd.groups.includes(cleanGrp)) {
            nextGd.groups.push(cleanGrp);
          }
          targets.forEach((tn) => {
            if (!cleanGrp) delete nextGd.map[tn];
            else nextGd.map[tn] = cleanGrp;
          });
          HOST_TH.themeGroupsData = nextGd;
          await persistThemeGroupsData();
          closePopup();
          if (isBatch) {
            TSTATE.selectedThemes.clear();
          }
          renderThemesPage(true);
          if (isBatch) {
            toast(cleanGrp ? `已将 ${targets.length} 套美化归入「${cleanGrp}」` : `已将 ${targets.length} 套美化移至未分组`, 'success');
          } else {
            toast(cleanGrp ? `已将「${targets[0]}」归入「${cleanGrp}」` : `已将「${targets[0]}」移至未分组`, 'success');
          }
        };

        const ungroupedBtn = h('button', 'usb-gacha-pool-opt' + (!isBatch && !curGrp ? ' is-active' : ''), '未分组');
        ungroupedBtn.type = 'button';
        ungroupedBtn.addEventListener('click', () => assignTo(''));
        listWrap.append(ungroupedBtn);

        gd.groups.forEach((gName) => {
          const b = h('button', 'usb-gacha-pool-opt' + (!isBatch && curGrp === gName ? ' is-active' : ''), gName);
          b.type = 'button';
          b.addEventListener('click', () => assignTo(gName));
          listWrap.append(b);
        });

        const newRow = h('div', 'dlb-url-row');
        newRow.style.marginBottom = '10px';
        const newIn = h('input', 'dlb-input');
        newIn.type = 'text';
        newIn.placeholder = '输入新分组名称并归入…';
        newIn.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') addBtn.click();
        });
        const addBtn = h('button', 'dlb-btn is-sm is-primary', '新建并归入');
        addBtn.type = 'button';
        addBtn.style.flex = '0 0 auto';
        addBtn.addEventListener('click', () => {
          const name = newIn.value.trim();
          if (!name) { toast('请输入分组名称', 'warning'); return; }
          assignTo(name);
        });
        newRow.append(newIn, addBtn);

        const btns = h('div', 'dlb-pop-btns');
        const closeBtn = h('button', 'dlb-btn', '关闭');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closePopup);
        btns.append(closeBtn);
        showPopup([title, listWrap, newRow, btns]);
      }

      // =========================================================================
      // 管理美化虚拟分组
      // =========================================================================
      function openThemeGroupsManagerPopup() {
        const renderMgr = () => {
          const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
          const title = h('div', 'dlb-pop-title', '管理美化虚拟分组');
          const addRow = h('div', 'dlb-url-row');
          addRow.style.marginBottom = '8px';
          const addIn = h('input', 'dlb-input');
          addIn.type = 'text';
          addIn.placeholder = '新建美化分组名称…';
          addIn.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') addBtn.click();
          });
          const addBtn = h('button', 'dlb-btn is-sm is-primary', '新建');
          addBtn.type = 'button';
          addBtn.style.flex = '0 0 auto';
          addBtn.addEventListener('click', async () => {
            const name = addIn.value.trim();
            if (!name) { toast('请输入分组名称', 'warning'); return; }
            const nextGd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
            if (nextGd.groups.includes(name)) { toast('该分组已存在', 'warning'); return; }
            nextGd.groups.push(name);
            HOST_TH.themeGroupsData = nextGd;
            await persistThemeGroupsData();
            renderThemesPage(true);
            renderMgr();
            toast(`已新建分组「${name}」`, 'success');
          });
          addRow.append(addIn, addBtn);

          const listBox = h('div', 'usb-theme-list');
          listBox.style.cssText = 'max-height:210px !important;overflow-y:auto !important;margin-bottom:10px !important;';
          if (!gd.groups.length) {
            listBox.append(h('div', 'dlb-empty', '暂无自定义分组，可在上方新建'));
          } else {
            gd.groups.forEach((gName) => {
              const row = h('div', 'usb-theme-card');
              const cnt = Object.values(gd.map).filter((v) => v === gName).length;
              const left = h('div', 'usb-theme-meta');
              left.append(h('div', 'usb-theme-name', `${gName} (${cnt})`));
              const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
              delBtn.type = 'button';
              delBtn.addEventListener('click', async () => {
                const nextGd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
                nextGd.groups = nextGd.groups.filter((x) => x !== gName);
                for (const [k, v] of Object.entries(nextGd.map)) {
                  if (v === gName) delete nextGd.map[k];
                }
                if (TSTATE.themeGroupFilter === gName) TSTATE.themeGroupFilter = 'ALL';
                HOST_TH.themeGroupsData = nextGd;
                await persistThemeGroupsData();
                renderThemesPage(true);
                renderMgr();
                toast(`已删除分组「${gName}」`, 'info');
              });
              row.append(left, delBtn);
              listBox.append(row);
            });
          }

          const btns = h('div', 'dlb-pop-btns');
          const okBtn = h('button', 'dlb-btn is-primary', '完成');
          okBtn.type = 'button';
          okBtn.addEventListener('click', closePopup);
          btns.append(okBtn);
          showPopup([title, addRow, listBox, btns]);
        };
        renderMgr();
      }

      // =========================================================================
      // 切换主题与随机抽取
      // =========================================================================
      let isThemeSwitchingNow = false;
      function applyThemeFromThemesPage(themeName) {
        if (isThemeSwitchingNow) return;
        isThemeSwitchingNow = true;
        win.setTimeout(() => { isThemeSwitchingNow = false; }, 900);
        const runSwitch = () => {
          const ok = switchSillyTavernTheme(themeName);
          if (!ok) { isThemeSwitchingNow = false; return; }
          const bindCnt = getThemeBoundScriptCount(themeName);
          const autoSync = Boolean(HOST_TH.themeBindings && HOST_TH.themeBindings.autoSync);
          if (bindCnt > 0) {
            if (autoSync) {
              toast(`已切换美化「${themeName}」，稍后自动同步绑定的 ${bindCnt} 个脚本`, 'success');
            } else {
              toast(`已切换美化「${themeName}」（该美化绑有 ${bindCnt} 个脚本，可在 Bind 页同步）`, 'info');
            }
          } else {
            toast(`已切换美化「${themeName}」`, 'success');
          }
          win.setTimeout(() => {
            if (isTabActive('themes')) renderThemesPage(true);
          }, 420);
        };
        win.requestAnimationFrame(() => win.setTimeout(runSwitch, 40));
      }

      function openThemeRandomPopup() {
        const installed = getInstalledThemeNames();
        if (!installed.length) {
          toast('未检测到可用的酒馆美化主题', 'warning');
          return;
        }
        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;
        const ungroupedCnt = installed.filter((t) => !gd.map[t]).length;

        const poolOptions = [{ key: 'ALL', label: '全部美化', count: installed.length }];
        if (ungroupedCnt > 0) poolOptions.push({ key: 'UNGROUPED', label: '未分组', count: ungroupedCnt });
        gd.groups.forEach((gName) => {
          const cnt = installed.filter((t) => gd.map[t] === gName).length;
          if (cnt > 0) poolOptions.push({ key: gName, label: gName, count: cnt });
        });

        const pref = TSTATE.themeRandomPoolKey || TSTATE.themeGroupFilter || 'ALL';
        let activeKey = poolOptions.some((o) => o.key === pref) ? pref : 'ALL';
        let pickedTheme = '';

        const getPool = (key) => {
          if (key === 'UNGROUPED') return installed.filter((t) => !gd.map[t]);
          if (key && key !== 'ALL') {
            const sub = installed.filter((t) => gd.map[t] === key);
            if (sub.length) return sub;
          }
          return installed;
        };

        const head = h('div', 'usb-gacha-head');
        const titleEl = h('div', 'dlb-pop-title', '随机抽取美化');
        titleEl.style.margin = '0';
        const closeBtn = h('button', 'usb-gacha-close');
        closeBtn.type = 'button';
        closeBtn.title = '关闭';
        closeBtn.innerHTML = ICONS.close;
        closeBtn.addEventListener('click', closePopup);
        head.append(titleEl, closeBtn);

        const toolbar = h('div', 'usb-gacha-toolbar');
        const poolWrap = h('div', 'usb-gacha-pool-wrap');
        const poolTrigger = h('button', 'usb-gacha-pool-trigger');
        poolTrigger.type = 'button';
        const poolLabel = h('span', 'usb-gacha-pool-label');
        const poolCaret = h('span', 'usb-gacha-pool-caret', '▾');
        poolTrigger.append(poolLabel, poolCaret);

        const poolDd = h('div', 'usb-gacha-pool-dd');
        poolDd.addEventListener('click', (e) => e.stopPropagation());

        const syncLabel = () => {
          const opt = poolOptions.find((o) => o.key === activeKey) || poolOptions[0];
          poolLabel.textContent = `${opt.label} · ${opt.count} 套`;
        };
        const renderDd = () => {
          poolDd.textContent = '';
          poolOptions.forEach((opt) => {
            const b = h('button', 'usb-gacha-pool-opt' + (opt.key === activeKey ? ' is-active' : ''));
            b.type = 'button';
            const nm = h('span', null, opt.label);
            nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            const cnt = h('span', 'usb-gacha-pool-opt-cnt', `${opt.count} 套`);
            b.append(nm, cnt);
            b.addEventListener('click', () => {
              activeKey = opt.key;
              TSTATE.themeRandomPoolKey = opt.key;
              syncLabel();
              poolDd.classList.remove('is-open');
              if (!pickedTheme) renderIdle();
            });
            poolDd.append(b);
          });
        };
        poolTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !poolDd.classList.contains('is-open');
          if (willOpen) renderDd();
          poolDd.classList.toggle('is-open', willOpen);
        });
        poolWrap.append(poolTrigger, poolDd);
        toolbar.append(poolWrap);

        const stage = h('div', 'usb-theme-rand-stage');
        stage.addEventListener('click', () => poolDd.classList.remove('is-open'));
        const nameEl = h('div', 'usb-theme-rand-name', '点击开始抽取美化');
        const tagsEl = h('div', 'usb-gacha-tags');
        stage.append(nameEl, tagsEl);

        const actRow = h('div', 'usb-gacha-actions');
        const drawBtn = h('button', 'dlb-btn is-primary', '开始抽取');
        drawBtn.type = 'button';
        const applyBtn = h('button', 'dlb-btn', '立即切换');
        applyBtn.type = 'button';
        applyBtn.disabled = true;
        actRow.append(drawBtn, applyBtn);

        const renderIdle = () => {
          pickedTheme = '';
          const opt = poolOptions.find((o) => o.key === activeKey) || poolOptions[0];
          nameEl.textContent = '准备抽取美化';
          tagsEl.textContent = '';
          tagsEl.append(h('span', 'usb-gacha-tag', `美化池：${opt.label} (${opt.count} 套)`));
          drawBtn.textContent = '开始抽取';
          drawBtn.classList.add('is-primary');
          applyBtn.classList.remove('is-primary');
          applyBtn.disabled = true;
        };

        const doDraw = () => {
          poolDd.classList.remove('is-open');
          const pool = getPool(activeKey);
          if (!pool.length) { toast('该分组下暂无美化', 'warning'); return; }
          let cands = pool;
          if (pool.length > 1 && TSTATE.lastRandomTheme) {
            const diff = pool.filter((t) => t !== TSTATE.lastRandomTheme);
            if (diff.length) cands = diff;
          }
          pickedTheme = cands[Math.floor(Math.random() * cands.length)];
          TSTATE.lastRandomTheme = pickedTheme;
          nameEl.textContent = pickedTheme;
          tagsEl.textContent = '';
          const gName = gd.map[pickedTheme] || '未分组';
          tagsEl.append(h('span', 'usb-gacha-tag', gName));
          const bindCnt = getThemeBoundScriptCount(pickedTheme);
          if (bindCnt > 0) {
            const autoSync = Boolean(HOST_TH.themeBindings && HOST_TH.themeBindings.autoSync);
            tagsEl.append(h('span', 'usb-gacha-tag', `已绑 ${bindCnt} 个脚本${autoSync ? ' · 自动同步' : ''}`));
          }
          if (pickedTheme === getRawCurrentThemeName()) {
            tagsEl.append(h('span', 'usb-gacha-tag', '当前使用中'));
          }
          drawBtn.textContent = '再抽一个';
          drawBtn.classList.remove('is-primary');
          applyBtn.classList.add('is-primary');
          applyBtn.disabled = false;
        };

        drawBtn.addEventListener('click', doDraw);
        applyBtn.addEventListener('click', () => {
          if (!pickedTheme) return;
          closePopup();
          applyThemeFromThemesPage(pickedTheme);
        });

        syncLabel();
        renderIdle();
        showPopup([head, toolbar, stage, actRow]);
      }

      // =========================================================================
      // 展开式主题编辑器面板（CSS 编辑 + 全屏展开 + 自定义取色器 + 原生变量同步）
      // =========================================================================
      function buildThemeEditorPanel(themeName) {
        const panel = h('div', 'usb-th-panel');
        panel.addEventListener('click', (e) => e.stopPropagation());

        const loadingEl = h('div', 'dlb-empty', '正在读取酒馆主题配置…');
        loadingEl.style.padding = '12px 6px';
        panel.append(loadingEl);

        const populate = async (forceRefresh = false) => {
          const baseObj = await loadThemeDataForEdit(themeName, forceRefresh);
          if (TSTATE.expandedTheme !== themeName || !panel.isConnected) return;

          const isCur = themeName === getRawCurrentThemeName();
          const draft = {
            custom_css: String(baseObj.custom_css ?? ''),
          };
          NATIVE_COLOR_FIELDS.forEach((f) => {
            if (baseObj[f.key] !== undefined) draft[f.key] = String(baseObj[f.key]);
          });
          NATIVE_RANGE_FIELDS.forEach((f) => {
            const n = Number(baseObj[f.key]);
            draft[f.key] = Number.isFinite(n) ? n : f.fallback;
          });

          panel.textContent = '';

          const topBar = h('div', 'usb-th-panel-top');
          const subTabs = h('div', 'usb-th-subtabs');
          const cssTabBtn = h('button', 'usb-th-subtab' + (TSTATE.expandedTab === 'css' ? ' is-active' : ''), '自定义 CSS');
          cssTabBtn.type = 'button';
          const varsTabBtn = h('button', 'usb-th-subtab' + (TSTATE.expandedTab === 'vars' ? ' is-active' : ''), '原生变量');
          varsTabBtn.type = 'button';
          subTabs.append(cssTabBtn, varsTabBtn);

          const syncBadge = h('span', 'usb-th-sync-badge', isCur ? '当前主题 · 保存实时同步' : '非当前主题 · 写入原生文件');
          topBar.append(subTabs, syncBadge);

          // --- CSS 编辑区 ---
          const cssWrap = h('div');
          cssWrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
          const cssTa = h('textarea', 'usb-th-css-ta');
          cssTa.spellcheck = false;
          cssTa.placeholder = '在此编辑酒馆原生自定义 CSS…';
          cssTa.value = draft.custom_css;
          cssTa.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Tab') {
              e.preventDefault();
              const s = cssTa.selectionStart;
              const end = cssTa.selectionEnd;
              cssTa.value = cssTa.value.slice(0, s) + '  ' + cssTa.value.slice(end);
              cssTa.selectionStart = cssTa.selectionEnd = s + 2;
              draft.custom_css = cssTa.value;
              updateCssMeta();
            }
          });
          const cssMetaRow = h('div', 'usb-th-css-meta');
          const cssCountEl = h('span');
          const updateCssMeta = () => {
            const v = cssTa.value || '';
            const lines = v ? v.split('\n').length : 0;
            cssCountEl.textContent = `${lines} 行 · ${v.length} 字`;
          };
          updateCssMeta();
          cssTa.addEventListener('input', () => {
            draft.custom_css = cssTa.value;
            updateCssMeta();
          });

          const fsBtn = h('button', 'dlb-btn is-sm');
          fsBtn.type = 'button';
          fsBtn.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg><span>全屏编辑</span>`;
          fsBtn.addEventListener('click', () => {
            openCssFullscreenEditor(themeName, draft.custom_css, {
              onApplyDraft(newCss) {
                draft.custom_css = newCss;
                cssTa.value = newCss;
                updateCssMeta();
              },
              async onSave(newCss) {
                draft.custom_css = newCss;
                cssTa.value = newCss;
                updateCssMeta();
                await doSave();
              },
            });
          });
          cssMetaRow.append(cssCountEl, fsBtn);
          cssWrap.append(cssTa, cssMetaRow);

          // --- 酒馆原生变量编辑区（自定义美化取色弹窗，支持滑块、透明度、Hex/RGB 输入） ---
          const varsWrap = h('div');
          varsWrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

          varsWrap.append(h('div', 'usb-th-vars-sec-title', '文字与界面颜色（点击打开调色器）'));
          const colorGrid = h('div', 'usb-th-color-grid');
          NATIVE_COLOR_FIELDS.forEach((f) => {
            const btn = h('button', 'usb-th-color-btn');
            btn.type = 'button';
            const info = h('div', 'usb-th-color-info');
            const lblEl = h('span', 'usb-th-color-label', f.label);
            const codeEl = h('span', 'usb-th-color-code');
            info.append(lblEl, codeEl);

            const swWrap = h('span', 'usb-th-swatch-wrap');
            const swFill = h('span', 'usb-th-swatch-fill');
            swWrap.append(swFill);

            const refreshSwatch = () => {
              const p = parseRgbaLocal(draft[f.key]) || { r: 220, g: 220, b: 220, a: 1 };
              const hex = rgbToHexLocal(p.r, p.g, p.b);
              const pct = Math.round(p.a * 100);
              swFill.style.background = formatRgbaFromParts(p.r, p.g, p.b, p.a);
              codeEl.textContent = pct < 100 ? `${hex} · ${pct}%` : hex;
            };
            refreshSwatch();

            btn.addEventListener('click', () => {
              openStyledColorPickerModal(f.label, draft[f.key] || 'rgba(34, 33, 30, 1)', (newRgba) => {
                draft[f.key] = newRgba;
                refreshSwatch();
              });
            });

            btn.append(info, swWrap);
            colorGrid.append(btn);
          });
          varsWrap.append(colorGrid);

          varsWrap.append(h('div', 'usb-th-vars-sec-title', '字体与布局参数'));
          const rangeList = h('div', 'usb-th-range-list');
          NATIVE_RANGE_FIELDS.forEach((f) => {
            const item = h('div', 'usb-th-range-item');
            const head = h('div', 'usb-th-range-head');
            const valEl = h('span', 'usb-th-range-val', `${draft[f.key]}${f.unit}`);
            head.append(h('span', null, f.label), valEl);

            const rng = h('input', 'usb-th-range-in');
            rng.type = 'range';
            rng.min = String(f.min);
            rng.max = String(f.max);
            rng.step = String(f.step);
            rng.value = String(draft[f.key]);
            rng.addEventListener('input', () => {
              const num = Number(rng.value);
              draft[f.key] = num;
              valEl.textContent = `${num}${f.unit}`;
            });

            item.append(head, rng);
            rangeList.append(item);
          });
          varsWrap.append(rangeList);

          const syncSubTabView = () => {
            const showCss = TSTATE.expandedTab === 'css';
            cssTabBtn.classList.toggle('is-active', showCss);
            varsTabBtn.classList.toggle('is-active', !showCss);
            cssWrap.style.display = showCss ? 'flex' : 'none';
            varsWrap.style.display = showCss ? 'none' : 'flex';
          };
          cssTabBtn.addEventListener('click', () => {
            TSTATE.expandedTab = 'css';
            syncSubTabView();
          });
          varsTabBtn.addEventListener('click', () => {
            TSTATE.expandedTab = 'vars';
            syncSubTabView();
          });
          syncSubTabView();

          // --- 底部保存 / 重新读取按钮 ---
          const foot = h('div', 'usb-th-panel-foot');
          const resetBtn = h('button', 'dlb-btn is-sm', '重新读取');
          resetBtn.type = 'button';
          resetBtn.addEventListener('click', () => {
            populate(true);
            toast('已从酒馆重新读取该主题配置', 'info');
          });

          const footR = h('div', 'usb-th-panel-foot-r');
          const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存并同步到酒馆');
          saveBtn.type = 'button';

          const doSave = async () => {
            saveBtn.disabled = true;
            const prevTxt = saveBtn.textContent;
            saveBtn.textContent = '同步中…';
            try {
              const res = await saveAndSyncThemeEdits(themeName, baseObj, draft);
              if (res.mode === 'api_inactive') {
                toast(`已将「${themeName}」写入酒馆原生主题文件`, 'success');
              } else {
                toast(`已保存并同步「${themeName}」到酒馆原生美化`, 'success');
              }
            } catch (err) {
              toast(`同步失败：${err && err.message ? err.message : '请检查酒馆连接'}`, 'warning');
              throw err;
            } finally {
              saveBtn.disabled = false;
              saveBtn.textContent = prevTxt;
            }
          };

          saveBtn.addEventListener('click', () => {
            doSave().catch(() => {});
          });

          footR.append(saveBtn);
          foot.append(resetBtn, footR);

          panel.append(topBar, cssWrap, varsWrap, foot);
        };

        populate(false);
        return panel;
      }

      // =========================================================================
      // 主列表渲染
      // =========================================================================
      function renderThemesPage(force = false) {
        if (!themesList || !themesGroupStrip) return;
        HOST_TH.themeBindings = normalizeThemeBindings(HOST_TH.themeBindings);

        const installed = getInstalledThemeNames();
        syncThemeOrderMap(installed);

        const curTheme = getRawCurrentThemeName();
        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;

        const installedSet = new Set(installed);
        for (const tn of Array.from(TSTATE.selectedThemes)) {
          if (!installedSet.has(tn)) TSTATE.selectedThemes.delete(tn);
        }
        if (TSTATE.expandedTheme && !installedSet.has(TSTATE.expandedTheme)) {
          TSTATE.expandedTheme = '';
        }

        const thSig = [
          curTheme,
          installed.length,
          TSTATE.themeGroupFilter,
          TSTATE.themeSearchFilter,
          TSTATE.sortMode,
          TSTATE.batchMode ? 'B1' : 'B0',
          TSTATE.expandedTheme,
          gd.groups.length,
          Object.keys(gd.map).length,
          Object.keys(HOST_TH.themeBindings.map || {}).length,
        ].join('|');

        sortSelect.value = TSTATE.sortMode;
        batchToggleBtn.classList.toggle('is-active', TSTATE.batchMode);

        if (!force && themesList.childNodes.length > 0 && lastThemesSig === thSig) {
          updateBatchBarUI();
          return;
        }
        lastThemesSig = thSig;

        const ungroupedCount = installed.filter((t) => !gd.map[t]).length;
        const groupCounts = new Map();
        gd.groups.forEach((g) => groupCounts.set(g, 0));
        installed.forEach((t) => {
          const g = gd.map[t];
          if (g && groupCounts.has(g)) groupCounts.set(g, groupCounts.get(g) + 1);
        });

        if (TSTATE.themeGroupFilter !== 'ALL' && TSTATE.themeGroupFilter !== 'UNGROUPED' && !gd.groups.includes(TSTATE.themeGroupFilter)) {
          TSTATE.themeGroupFilter = 'ALL';
        }

        themesGroupStrip.textContent = '';
        const popItems = [];
        const addChip = (label, key, popName, popBadge) => {
          popItems.push({ key, label: popName || label, badge: popBadge });
          const b = h('button', 'dlb-tag-chip' + (TSTATE.themeGroupFilter === key ? ' is-active' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            TSTATE.themeGroupFilter = (TSTATE.themeGroupFilter === key && key !== 'ALL') ? 'ALL' : key;
            closeAllStripPopovers('');
            renderThemesPage();
          });
          themesGroupStrip.append(b);
        };
        addChip(`全部 · ${installed.length}`, 'ALL', '全部美化', String(installed.length));
        if (ungroupedCount > 0) addChip(`未分组 · ${ungroupedCount}`, 'UNGROUPED', '未分组', String(ungroupedCount));
        gd.groups.forEach((gName) => {
          const cnt = groupCounts.get(gName) || 0;
          addChip(`${gName} · ${cnt}`, gName, gName, String(cnt));
        });
        populateStripPopover(themesGroupPopover, popItems, TSTATE.themeGroupFilter, (pickedKey) => {
          TSTATE.themeGroupFilter = pickedKey;
          renderThemesPage();
        });

        const q = (TSTATE.themeSearchFilter || '').trim().toLowerCase();
        let list = installed.slice();
        if (TSTATE.themeGroupFilter === 'UNGROUPED') {
          list = list.filter((t) => !gd.map[t]);
        } else if (TSTATE.themeGroupFilter !== 'ALL') {
          list = list.filter((t) => gd.map[t] === TSTATE.themeGroupFilter);
        }
        if (q) {
          list = list.filter((t) => t.toLowerCase().includes(q) || String(gd.map[t] || '').toLowerCase().includes(q));
        }

        if (TSTATE.sortMode === 'name_asc') {
          list.sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true, sensitivity: 'base' }));
        } else if (TSTATE.sortMode === 'name_desc') {
          list.sort((a, b) => b.localeCompare(a, 'zh-CN', { numeric: true, sensitivity: 'base' }));
        } else if (TSTATE.sortMode === 'added_desc') {
          list.sort((a, b) => (Number(TSTATE.orderMap[b]) || 0) - (Number(TSTATE.orderMap[a]) || 0));
        } else if (TSTATE.sortMode === 'added_asc') {
          list.sort((a, b) => (Number(TSTATE.orderMap[a]) || 0) - (Number(TSTATE.orderMap[b]) || 0));
        } else {
          list.sort((a, b) => {
            if (a === curTheme) return -1;
            if (b === curTheme) return 1;
            return 0;
          });
        }

        currentVisibleList = list;
        updateBatchBarUI();

        themesList.textContent = '';
        if (!list.length) {
          themesList.append(h('div', 'dlb-empty', q ? '没有匹配的美化主题' : '当前分组下暂无美化主题'));
          return;
        }

        const frag = doc.createDocumentFragment();
        list.forEach((tName) => {
          const isCur = tName === curTheme;
          const gName = gd.map[tName] || '';
          const bindCnt = getThemeBoundScriptCount(tName);
          const isSelected = TSTATE.batchMode && TSTATE.selectedThemes.has(tName);
          const isExpanded = !TSTATE.batchMode && TSTATE.expandedTheme === tName;

          const li = h('li', 'usb-theme-item' + (isExpanded ? ' is-expanded' : ''));
          const card = h('div', 'usb-theme-card' + (isCur ? ' is-current' : '') + (isSelected ? ' is-batch-selected' : ''));
          card.setAttribute('data-theme-name', tName);

          if (TSTATE.batchMode) {
            const chkBox = h('span', 'usb-th-chk-box');
            chkBox.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
            card.append(chkBox);
          }

          const meta = h('div', 'usb-theme-meta');
          meta.append(h('div', 'usb-theme-name', tName));

          const badges = h('div', 'usb-theme-badges');
          if (isCur) badges.append(h('span', 'usb-theme-pill is-cur', '使用中'));
          if (gName) badges.append(h('span', 'usb-theme-pill', gName));
          if (bindCnt > 0) badges.append(h('span', 'usb-theme-pill is-bind', `绑 ${bindCnt} 脚本`));
          if (badges.childNodes.length) meta.append(badges);

          card.append(meta);

          if (!TSTATE.batchMode) {
            const acts = h('div', 'usb-theme-acts');

            const expBtn = h('button', 'usb-theme-exp-btn');
            expBtn.type = 'button';
            expBtn.title = isExpanded ? '收起 CSS 与变量面板' : '展开修改 CSS 与原生变量';
            expBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
            expBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              TSTATE.expandedTheme = isExpanded ? '' : tName;
              renderThemesPage(true);
            });

            const grpBtn = h('button', 'usb-theme-grp-btn');
            grpBtn.type = 'button';
            grpBtn.title = '设置虚拟分组';
            grpBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
            grpBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              openThemeGroupAssignPopup(tName);
            });

            const useBtn = h('button', 'dlb-btn is-sm' + (isCur ? '' : ' is-primary'), isCur ? '当前' : '切换');
            useBtn.type = 'button';
            useBtn.disabled = isCur;
            useBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              applyThemeFromThemesPage(tName);
            });

            acts.append(expBtn, grpBtn, useBtn);
            card.append(acts);
          }

          card.addEventListener('click', () => {
            if (TSTATE.batchMode) {
              // 原地切换选中状态，不重建列表 DOM，彻底避免滚动跳动
              if (TSTATE.selectedThemes.has(tName)) {
                TSTATE.selectedThemes.delete(tName);
                card.classList.remove('is-batch-selected');
              } else {
                TSTATE.selectedThemes.add(tName);
                card.classList.add('is-batch-selected');
              }
              updateBatchBarUI();
            } else {
              TSTATE.expandedTheme = isExpanded ? '' : tName;
              renderThemesPage(true);
            }
          });

          li.append(card);
          if (isExpanded) {
            li.append(buildThemeEditorPanel(tName));
          }
          frag.append(li);
        });
        themesList.append(frag);
      }

      if (typeof registerStripPopover === 'function') {
        registerStripPopover('themeGroups', themesGroupMenuBtn, themesGroupPopover);
      }

      loadThemeMeta().then(() => {
        if (isTabActive('themes')) renderThemesPage(true);
      });

      return {
        pane: paneThemes,
        onShow() {
          ensureExtStyle();
          loadThemeMeta().then(() => renderThemesPage(false));
        },
        onRefresh() {
          TSTATE.themeCacheLoaded = false;
          TSTATE.themeJsonCache.clear();
          lastThemesSig = '';
          renderThemesPage(true);
          toast('已刷新美化主题列表', 'info');
        },
        onThemeChanged() {
          TSTATE.themeCacheLoaded = false;
          lastThemesSig = '';
          if (activeFsOverlay) applyOpaqueVarsToEl(activeFsOverlay, true);
          if (activeColorModal) applyOpaqueVarsToEl(activeColorModal, false);
          syncBatchBarOpaqueBg();
          renderThemesPage(true);
        },
        onThemeStateChanged() {
          lastThemesSig = '';
          if (activeFsOverlay) applyOpaqueVarsToEl(activeFsOverlay, true);
          if (activeColorModal) applyOpaqueVarsToEl(activeColorModal, false);
          syncBatchBarOpaqueBg();
          if (isTabActive('themes')) renderThemesPage(true);
        },
        onThemeBindingsChanged() {
          lastThemesSig = '';
          if (isTabActive('themes')) renderThemesPage(true);
        },
        dispose() {
          closeCssFullscreenEditor();
          closeStyledColorPickerModal();
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('themeGroups', null, null);
          }
        },
      };
    },
  });
})();