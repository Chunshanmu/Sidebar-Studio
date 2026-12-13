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
    version: '1.1',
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

      const FS_BACKDROP_PRESETS = [
        { key: 'auto', label: '调色盘实底', hex: '' },
        { key: '#F5F4F0', label: '暖米纸', hex: '#F5F4F0' },
        { key: '#FFFFFF', label: '纯白', hex: '#FFFFFF' },
        { key: '#1D1D21', label: '炭灰', hex: '#1D1D21' },
        { key: '#1B2433', label: '深蓝', hex: '#1B2433' },
      ];

      const TSTATE = {
        themeGroupFilter: 'ALL',
        themeSearchFilter: '',
        themeRandomPoolKey: 'ALL',
        lastRandomTheme: '',
        sortMode: 'default',
        orderMap: {},
        nextSeq: 1,
        fsBackdrop: 'auto',
        batchMode: false,
        selectedThemes: new Set(),
        expandedTheme: '',
        expandedTab: 'css', // 'css' | 'vars'
        themeJsonCache: new Map(), // themeName -> themeObj
        themeCacheLoaded: false,
        loadingThemeName: '',
      };

      let lastThemesSig = '';
      let metaLoaded = false;
      let activeFsOverlay = null;
      let activeFsKeydownHandler = null;

      // =========================================================================
      // 模块样式注入（与主侧边栏变量无缝联动）
      // =========================================================================
      const EXT_CSS = `
${drawerSelector} .usb-th-ctrl-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  margin-bottom: 8px !important;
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
${drawerSelector} .usb-th-batch-bar {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
  padding: 8px 10px !important;
  margin-bottom: 8px !important;
  border-radius: 10px !important;
  border: 1px solid var(--dlb-accent) !important;
  background: var(--dlb-card) !important;
}
${drawerSelector} .usb-th-batch-info {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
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
${drawerSelector} .usb-th-chk {
  width: 16px !important;
  height: 16px !important;
  margin: 0 6px 0 0 !important;
  flex-shrink: 0 !important;
  accent-color: var(--dlb-accent) !important;
  cursor: pointer !important;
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
${drawerSelector} .usb-th-color-item {
  display: flex !important;
  flex-direction: column !important;
  gap: 4px !important;
  padding: 6px 7px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
}
${drawerSelector} .usb-th-color-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 5px !important;
}
${drawerSelector} .usb-th-color-label {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
${drawerSelector} .usb-th-color-pick {
  width: 22px !important;
  height: 18px !important;
  padding: 0 !important;
  border: 1px solid var(--dlb-border-strong) !important;
  border-radius: 4px !important;
  background: transparent !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
}
${drawerSelector} .usb-th-color-alpha-row {
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
}
${drawerSelector} .usb-th-color-alpha {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 4px !important;
  accent-color: var(--dlb-accent) !important;
  cursor: pointer !important;
}
${drawerSelector} .usb-th-color-alpha-val {
  font-size: 9.5px !important;
  color: var(--dlb-ink-muted) !important;
  min-width: 28px !important;
  text-align: right !important;
  font-variant-numeric: tabular-nums !important;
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

/* 全屏 CSS 编辑器（防高透明美化透底 + 严格跟随调色盘并支持实色垫底） */
#${TH_FS_ID} {
  position: fixed !important;
  inset: 0 !important;
  z-index: 2147483000 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  padding: max(12px, env(safe-area-inset-top)) 14px max(12px, env(safe-area-inset-bottom)) !important;
  box-sizing: border-box !important;
  background: var(--th-fs-bg, #F5F4F0) !important;
  background-color: var(--th-fs-bg, #F5F4F0) !important;
  color: var(--th-fs-ink, #22211E) !important;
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
  color: var(--th-fs-ink, #22211E) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
#${TH_FS_ID} .usb-th-fs-pill {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  padding: 2px 8px !important;
  border-radius: 999px !important;
  background: var(--th-fs-surface, #EAE8E2) !important;
  border: 1px solid var(--th-fs-border, #DCD8CE) !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
#${TH_FS_ID} .usb-th-fs-backdrop-bar {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
  flex-shrink: 0 !important;
  padding: 6px 10px !important;
  border-radius: 9px !important;
  background: var(--th-fs-surface, #EAE8E2) !important;
  border: 1px solid var(--th-fs-border, #DCD8CE) !important;
}
#${TH_FS_ID} .usb-th-fs-backdrop-label {
  font-size: 11px !important;
  font-weight: 600 !important;
  color: var(--th-fs-ink-sub, #54524C) !important;
  margin-right: 2px !important;
}
#${TH_FS_ID} .usb-th-fs-sw {
  height: 24px !important;
  padding: 0 8px !important;
  border-radius: 6px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: var(--th-fs-card, #FFFFFF) !important;
  color: var(--th-fs-ink, #22211E) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  cursor: pointer !important;
}
#${TH_FS_ID} .usb-th-fs-sw.is-active {
  background: var(--th-fs-accent, #2C2A26) !important;
  color: var(--th-fs-accent-fg, #FFFFFF) !important;
  border-color: var(--th-fs-accent, #2C2A26) !important;
}
#${TH_FS_ID} .usb-th-fs-dot {
  width: 10px !important;
  height: 10px !important;
  border-radius: 50% !important;
  border: 1px solid rgba(128,128,128,0.45) !important;
  flex-shrink: 0 !important;
}
#${TH_FS_ID} .usb-th-fs-color-in {
  width: 24px !important;
  height: 24px !important;
  padding: 0 !important;
  border-radius: 6px !important;
  border: 1px solid var(--th-fs-border-strong, #CFCBC0) !important;
  background: transparent !important;
  cursor: pointer !important;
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
  color: var(--th-fs-ink, #22211E) !important;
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
  color: var(--th-fs-ink, #22211E) !important;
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
      // 元数据持久化（排序方式、加入先后顺序、全屏垫底色偏好）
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
          if (typeof raw.fsBackdrop === 'string' && raw.fsBackdrop.trim()) TSTATE.fsBackdrop = raw.fsBackdrop.trim();
        }
      }

      async function saveThemeMeta() {
        const payload = {
          sortMode: TSTATE.sortMode,
          orderMap: TSTATE.orderMap,
          nextSeq: TSTATE.nextSeq,
          fsBackdrop: TSTATE.fsBackdrop,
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
      // 颜色解析与全屏防透底实色合成（与仓库 Palette 调色盘共通）
      // =========================================================================
      function parseRgbaLocal(raw) {
        const s = String(raw || '').trim();
        if (!s || s === 'transparent' || s === 'none') return null;
        const hexM = s.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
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

      function formatRgbaString(hex, alpha) {
        const p = parseRgbaLocal(hex) || { r: 255, g: 255, b: 255, a: 1 };
        const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : p.a));
        const aStr = a >= 0.995 ? '1' : String(Math.round(a * 100) / 100);
        return `rgba(${p.r}, ${p.g}, ${p.b}, ${aStr})`;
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
        return 0.2126 * r + 0.7152 * g + 0.722 * 0 + 0.0722 * b;
      }

      function shiftHexLightness(hex, delta) {
        const p = parseRgbaLocal(hex);
        if (!p) return hex;
        const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
        return rgbToHexLocal(clamp255(p.r + delta), clamp255(p.g + delta), clamp255(p.b + delta));
      }

      function flattenToOpaqueHex(rawColor, fallbackHex, isDarkBackdrop = false) {
        const parsed = parseRgbaLocal(rawColor);
        if (!parsed || parsed.a < 0.08) return fallbackHex;
        if (parsed.a >= 0.99) return rgbToHexLocal(parsed.r, parsed.g, parsed.b);
        const base = isDarkBackdrop ? { r: 28, g: 28, b: 32 } : { r: 245, g: 244, b: 240 };
        const a = parsed.a;
        const r = parsed.r * a + base.r * (1 - a);
        const g = parsed.g * a + base.g * (1 - a);
        const b = parsed.b * a + base.b * (1 - a);
        return rgbToHexLocal(r, g, b);
      }

      function resolveOpaquePaletteTheme(customBackdropHex) {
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

        const rawInk = readDrawerVar('--dlb-ink') || (palColors && palColors.textMain) || '#22211E';
        const likelyDark = luminanceLocal(rawInk) > 0.52;

        const defaultBg = likelyDark ? '#1D1D21' : '#F5F4F0';
        const defaultBorder = likelyDark ? '#3E3E47' : '#DDD9CE';
        const defaultBorderStrong = likelyDark ? '#4D4D58' : '#C9C4B7';
        const defaultAccent = likelyDark ? '#E8E6E0' : '#2C2A26';

        const pickSolid = (candidates, fallback) => {
          for (const cand of candidates) {
            const parsed = parseRgbaLocal(cand);
            if (parsed && parsed.a >= 0.08) {
              return flattenToOpaqueHex(cand, fallback, likelyDark);
            }
          }
          return fallback;
        };

        const overrideParsed = customBackdropHex && customBackdropHex !== 'auto' ? parseRgbaLocal(customBackdropHex) : null;
        const bg = overrideParsed
          ? rgbToHexLocal(overrideParsed.r, overrideParsed.g, overrideParsed.b)
          : pickSolid([
            readDrawerVar('--dlb-bg'),
            palColors && palColors.bg,
            blurTintRaw,
          ], defaultBg);

        const bgIsDark = luminanceLocal(bg) < 0.44;
        const card = overrideParsed
          ? (bgIsDark ? shiftHexLightness(bg, 10) : shiftHexLightness(bg, 8))
          : pickSolid([
            readDrawerVar('--dlb-card'),
            palColors && palColors.card,
            blurTintRaw,
          ], bgIsDark ? '#26262C' : '#FFFFFF');

        const surface = overrideParsed
          ? (bgIsDark ? shiftHexLightness(bg, 16) : shiftHexLightness(bg, -9))
          : pickSolid([
            readDrawerVar('--dlb-surface'),
            palColors && palColors.surface,
          ], bgIsDark ? '#2E2E35' : '#EDEBE6');

        const border = overrideParsed
          ? (bgIsDark ? shiftHexLightness(bg, 28) : shiftHexLightness(bg, -24))
          : pickSolid([
            readDrawerVar('--dlb-border'),
            palColors && palColors.border,
          ], bgIsDark ? '#3E3E47' : defaultBorder);

        const borderStrong = overrideParsed
          ? (bgIsDark ? shiftHexLightness(bg, 42) : shiftHexLightness(bg, -40))
          : pickSolid([
            readDrawerVar('--dlb-border-strong'),
            readDrawerVar('--dlb-border'),
            palColors && palColors.border,
          ], bgIsDark ? '#4D4D58' : defaultBorderStrong);

        let ink = pickSolid([
          readDrawerVar('--dlb-ink'),
          palColors && palColors.textMain,
        ], bgIsDark ? '#F1F0EB' : '#22211E');
        const finalInkLum = luminanceLocal(ink);
        if (bgIsDark && finalInkLum < 0.42) ink = '#F1F0EB';
        if (!bgIsDark && finalInkLum > 0.58) ink = '#22211E';

        let inkSub = pickSolid([
          readDrawerVar('--dlb-ink-sub'),
          palColors && palColors.textSub,
        ], bgIsDark ? '#B9B7B0' : '#585650');
        const subLum = luminanceLocal(inkSub);
        if (bgIsDark && subLum < 0.30) inkSub = '#B9B7B0';
        if (!bgIsDark && subLum > 0.72) inkSub = '#585650';

        let accent = pickSolid([
          readDrawerVar('--dlb-accent'),
          palColors && palColors.accent,
        ], bgIsDark ? '#E8E6E0' : defaultAccent);
        const accLum = luminanceLocal(accent);
        if (bgIsDark && accLum < 0.25) accent = '#E8E6E0';
        if (!bgIsDark && accLum > 0.80) accent = '#2C2A26';

        const accentFg = luminanceLocal(accent) > 0.54 ? '#1A1917' : '#FFFFFF';

        return { bg, card, surface, border, borderStrong, ink, inkSub, accent, accentFg };
      }

      function applyOpaqueThemeToFs(wrap, backdropPref) {
        if (!wrap) return;
        const t = resolveOpaquePaletteTheme(backdropPref ?? TSTATE.fsBackdrop);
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
        pairs.forEach(([k, v]) => wrap.style.setProperty(k, v, 'important'));
        wrap.style.setProperty('background', t.bg, 'important');
        wrap.style.setProperty('background-color', t.bg, 'important');
        wrap.style.setProperty('color', t.ink, 'important');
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

        // 1. 同步颜色变量与酒馆原生 ColorPicker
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

        // 2. 同步滑块变量（字体大小、模糊强度、阴影宽度、聊天区宽度）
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

        // 3. 同步 Custom CSS 到 #customCSS 与 <style id="custom-style">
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
          // 优先触发酒馆原生更新按钮，同时更新酒馆内存 themes[] 与后端 themes/*.json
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
      // 全屏 CSS 编辑器弹窗（共通调色盘 + 实色垫底）
      // =========================================================================
      function openCssFullscreenEditor(themeName, initialCss, opts = {}) {
        ensureExtStyle();
        if (typeof closeScriptFullscreenEditor === 'function') closeScriptFullscreenEditor();
        closeCssFullscreenEditor();

        const isCur = themeName === getRawCurrentThemeName();
        const wrap = h('div');
        wrap.id = TH_FS_ID;
        applyOpaqueThemeToFs(wrap, TSTATE.fsBackdrop);

        const head = h('div', 'usb-th-fs-head');
        const titleWrap = h('div', 'usb-th-fs-title-wrap');
        titleWrap.append(
          h('div', 'usb-th-fs-title', `CSS 全屏编辑 · ${themeName}`),
          h('span', 'usb-th-fs-pill', isCur ? '当前使用中' : '非当前主题'),
        );
        const statPill = h('span', 'usb-th-fs-pill');
        head.append(titleWrap, statPill);

        // 垫底色选择栏（跟随仓库调色盘实底，或自定义不透明实色垫底）
        const backdropBar = h('div', 'usb-th-fs-backdrop-bar');
        backdropBar.append(h('span', 'usb-th-fs-backdrop-label', '垫底色'));

        const swButtons = [];
        const customColorIn = h('input', 'usb-th-fs-color-in');
        customColorIn.type = 'color';
        customColorIn.title = '自定义垫底颜色';
        const curSolid = resolveOpaquePaletteTheme(TSTATE.fsBackdrop).bg;
        customColorIn.value = curSolid;

        const refreshBackdropUI = () => {
          swButtons.forEach(({ key, btn }) => {
            btn.classList.toggle('is-active', TSTATE.fsBackdrop === key);
          });
          customColorIn.value = resolveOpaquePaletteTheme(TSTATE.fsBackdrop).bg;
          applyOpaqueThemeToFs(wrap, TSTATE.fsBackdrop);
        };

        FS_BACKDROP_PRESETS.forEach((pr) => {
          const btn = h('button', 'usb-th-fs-sw' + (TSTATE.fsBackdrop === pr.key ? ' is-active' : ''));
          btn.type = 'button';
          if (pr.hex) {
            const dot = h('span', 'usb-th-fs-dot');
            dot.style.background = pr.hex;
            btn.append(dot);
          }
          btn.append(h('span', null, pr.label));
          btn.addEventListener('click', () => {
            TSTATE.fsBackdrop = pr.key;
            refreshBackdropUI();
            saveThemeMeta();
          });
          swButtons.push({ key: pr.key, btn });
          backdropBar.append(btn);
        });

        customColorIn.addEventListener('input', () => {
          TSTATE.fsBackdrop = customColorIn.value.toUpperCase();
          refreshBackdropUI();
        });
        customColorIn.addEventListener('change', () => {
          TSTATE.fsBackdrop = customColorIn.value.toUpperCase();
          refreshBackdropUI();
          saveThemeMeta();
        });
        backdropBar.append(customColorIn);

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

        wrap.append(head, backdropBar, ta, foot);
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
        win.setTimeout(() => { try { ta.focus(); } catch (_) {} }, 30);
      }

      // =========================================================================
      // 主界面结构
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

      // 排序 + 批量选择控制栏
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

      // 分组筛选条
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

      // 批量操作栏（批量模式下显示）
      const batchBar = h('div', 'usb-th-batch-bar');
      batchBar.style.display = 'none';

      const themesList = h('ul', 'usb-theme-list');
      paneThemes.append(themesTop, themesCtrlRow, themesGroupRow, batchBar, themesList);

      function getThemeBoundScriptCount(themeName) {
        const tb = HOST_TH.themeBindings;
        if (!tb || !tb.map || !themeName) return 0;
        const arr = tb.map[themeName];
        return Array.isArray(arr) ? arr.length : 0;
      }

      // =========================================================================
      // 分组赋值（支持单套 & 批量）—— 修复 HOST_TH.themeGroupsData 引用回写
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
      // 管理美化虚拟分组（修复新建 & 删除不生效的引用脱节 Bug）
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
            // 关键修复：先写回宿主 STATE.themeGroupsData 再持久化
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
                // 关键修复：先写回宿主 STATE.themeGroupsData 再持久化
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
      // 展开式主题编辑器面板（CSS 编辑 + 全屏展开 + 酒馆原生变量同步）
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

          // --- 酒馆原生变量编辑区 ---
          const varsWrap = h('div');
          varsWrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

          varsWrap.append(h('div', 'usb-th-vars-sec-title', '文字与界面颜色（保留透明度）'));
          const colorGrid = h('div', 'usb-th-color-grid');
          NATIVE_COLOR_FIELDS.forEach((f) => {
            const item = h('div', 'usb-th-color-item');
            const head = h('div', 'usb-th-color-head');
            head.append(h('span', 'usb-th-color-label', f.label));

            const parsed = parseRgbaLocal(draft[f.key]) || { r: 220, g: 220, b: 220, a: 1 };
            let curHex = rgbToHexLocal(parsed.r, parsed.g, parsed.b);
            let curAlpha = parsed.a;

            const pick = h('input', 'usb-th-color-pick');
            pick.type = 'color';
            pick.value = curHex;

            const alphaRow = h('div', 'usb-th-color-alpha-row');
            const alphaIn = h('input', 'usb-th-color-alpha');
            alphaIn.type = 'range';
            alphaIn.min = '0';
            alphaIn.max = '100';
            alphaIn.step = '1';
            alphaIn.value = String(Math.round(curAlpha * 100));
            const alphaVal = h('span', 'usb-th-color-alpha-val', `${Math.round(curAlpha * 100)}%`);

            const commitColor = () => {
              draft[f.key] = formatRgbaString(curHex, curAlpha);
              alphaVal.textContent = `${Math.round(curAlpha * 100)}%`;
            };
            pick.addEventListener('input', () => {
              curHex = pick.value.toUpperCase();
              commitColor();
            });
            alphaIn.addEventListener('input', () => {
              curAlpha = Number(alphaIn.value) / 100;
              commitColor();
            });

            head.append(pick);
            alphaRow.append(alphaIn, alphaVal);
            item.append(head, alphaRow);
            colorGrid.append(item);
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

          // --- 底部保存 / 还原按钮 ---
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

        // 清理已不存在的选中项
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
          TSTATE.selectedThemes.size,
          TSTATE.expandedTheme,
          gd.groups.length,
          Object.keys(gd.map).length,
          Object.keys(HOST_TH.themeBindings.map || {}).length,
        ].join('|');

        sortSelect.value = TSTATE.sortMode;
        batchToggleBtn.classList.toggle('is-active', TSTATE.batchMode);

        if (!force && themesList.childNodes.length > 0 && lastThemesSig === thSig) return;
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

        // 多种排序支持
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

        // 渲染批量操作栏
        if (TSTATE.batchMode) {
          batchBar.style.display = 'flex';
          batchBar.textContent = '';
          const selectedCount = TSTATE.selectedThemes.size;
          const allVisibleSelected = list.length > 0 && list.every((t) => TSTATE.selectedThemes.has(t));

          const infoEl = h('div', 'usb-th-batch-info', `已选 ${selectedCount} 项`);
          const actsEl = h('div', 'usb-th-batch-acts');

          const selAllBtn = h('button', 'dlb-btn is-sm', allVisibleSelected ? '取消全选' : '全选当前');
          selAllBtn.type = 'button';
          selAllBtn.addEventListener('click', () => {
            if (allVisibleSelected) {
              list.forEach((t) => TSTATE.selectedThemes.delete(t));
            } else {
              list.forEach((t) => TSTATE.selectedThemes.add(t));
            }
            renderThemesPage(true);
          });

          const moveBtn = h('button', 'dlb-btn is-sm is-primary', '加入分组…');
          moveBtn.type = 'button';
          moveBtn.disabled = selectedCount === 0;
          moveBtn.addEventListener('click', () => {
            openThemeGroupAssignPopup(Array.from(TSTATE.selectedThemes));
          });

          const exitBtn = h('button', 'dlb-btn is-sm', '完成');
          exitBtn.type = 'button';
          exitBtn.addEventListener('click', () => {
            TSTATE.batchMode = false;
            TSTATE.selectedThemes.clear();
            renderThemesPage(true);
          });

          actsEl.append(selAllBtn, moveBtn, exitBtn);
          batchBar.append(infoEl, actsEl);
        } else {
          batchBar.style.display = 'none';
        }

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

          if (TSTATE.batchMode) {
            const chk = h('input', 'usb-th-chk');
            chk.type = 'checkbox';
            chk.checked = isSelected;
            chk.addEventListener('click', (e) => e.stopPropagation());
            chk.addEventListener('change', () => {
              if (chk.checked) TSTATE.selectedThemes.add(tName);
              else TSTATE.selectedThemes.delete(tName);
              renderThemesPage(true);
            });
            card.append(chk);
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
              if (TSTATE.selectedThemes.has(tName)) TSTATE.selectedThemes.delete(tName);
              else TSTATE.selectedThemes.add(tName);
              renderThemesPage(true);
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
          if (activeFsOverlay) applyOpaqueThemeToFs(activeFsOverlay, TSTATE.fsBackdrop);
          renderThemesPage(true);
        },
        onThemeStateChanged() {
          lastThemesSig = '';
          if (activeFsOverlay) applyOpaqueThemeToFs(activeFsOverlay, TSTATE.fsBackdrop);
          if (isTabActive('themes')) renderThemesPage(true);
        },
        onThemeBindingsChanged() {
          lastThemesSig = '';
          if (isTabActive('themes')) renderThemesPage(true);
        },
        dispose() {
          closeCssFullscreenEditor();
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('themeGroups', null, null);
          }
        },
      };
    },
  });
})();