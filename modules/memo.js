// SidebarStudio 扩展模块 · 小剧场与备忘录 (Memo)
// 上传至 GitHub 仓库 modules/memo.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  const STORAGE_KEY = 'usb_ext_memo_v1';
  const DEFAULT_GROUPS = ['小剧场', '剧情想法', '设定灵感', '随手记'];
  const FS_OVERLAY_ID = 'usb-memo-fs-overlay';

  host.registerModule({
    id: 'memo',
    tabId: 'mod_memo',
    label: 'Memo',
    zhLabel: '小剧场备忘',
    version: '1.4',
    mount(api) {
      const {
        h, doc, win, ctx, toast, IDB, ICONS, DRAWER_ID, MENU_BARS_ICON, drawer,
        showPopup, closePopup, downloadJsonFile, registerStyle,
        closeAllStripPopovers, toggleStripPopover, populateStripPopover, registerStripPopover,
        isTabActive: hostIsTabActive,
      } = api;

      const isTabActive = typeof hostIsTabActive === 'function' ? hostIsTabActive : () => true;

      const MEMO_CSS = `
#${DRAWER_ID} .usb-memo-head {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  padding: 10px 11px !important;
}
#${DRAWER_ID} .usb-memo-search-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-memo-search-row .dlb-input {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 31px !important;
  font-size: 12px !important;
}
#${DRAWER_ID} .usb-memo-subbar {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding: 0 2px !important;
}
#${DRAWER_ID} .usb-memo-count {
  font-size: 11px !important;
  color: var(--dlb-ink-muted) !important;
  font-weight: 500 !important;
}
#${DRAWER_ID} .usb-memo-ghost-acts {
  display: inline-flex !important;
  align-items: center !important;
  gap: 11px !important;
}
#${DRAWER_ID} .usb-memo-ghost-link {
  border: none !important;
  background: transparent !important;
  padding: 2px 1px !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink-sub) !important;
  cursor: pointer !important;
  transition: color 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-ghost-link:hover {
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-memo-filters {
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  padding-top: 7px !important;
  border-top: 1px solid var(--dlb-divider) !important;
}
#${DRAWER_ID} .usb-memo-filters .usb-strip-popover {
  max-height: 188px !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
}
#${DRAWER_ID} .usb-memo-filters .usb-strip-popover::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-chip {
  flex: 0 0 auto !important;
  border: 1px solid transparent !important;
  background: transparent !important;
  color: var(--dlb-ink-muted) !important;
  border-radius: 7px !important;
  padding: 3px 8px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-chip:hover {
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-memo-chip.is-active {
  background: var(--dlb-surface) !important;
  border-color: var(--dlb-border) !important;
  color: var(--dlb-ink) !important;
  font-weight: 700 !important;
}

#${DRAWER_ID} .usb-memo-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 7px !important;
}
#${DRAWER_ID} .usb-memo-item {
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 10px !important;
  overflow: hidden !important;
  transition: border-color 0.15s ease !important;
  content-visibility: auto !important;
  contain-intrinsic-size: auto 60px !important;
}
#${DRAWER_ID} .usb-memo-item.is-open {
  border-color: var(--dlb-border-strong) !important;
}
#${DRAWER_ID} .usb-memo-row-hdr {
  width: 100% !important;
  border: none !important;
  background: transparent !important;
  padding: 10px 11px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  cursor: pointer !important;
  text-align: left !important;
  font-family: var(--dlb-sans) !important;
  -webkit-tap-highlight-color: transparent !important;
  outline: none !important;
}
#${DRAWER_ID} .usb-memo-row-hdr:hover,
#${DRAWER_ID} .usb-memo-row-hdr:active,
#${DRAWER_ID} .usb-memo-row-hdr:focus {
  background: transparent !important;
}
#${DRAWER_ID} .usb-memo-row-main {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 4px !important;
}
#${DRAWER_ID} .usb-memo-row-top {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-cat-pill {
  flex-shrink: 0 !important;
  font-size: 10px !important;
  font-weight: 600 !important;
  line-height: 17px !important;
  padding: 0 6px !important;
  border-radius: 5px !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
}
#${DRAWER_ID} .usb-memo-pin-dot {
  flex-shrink: 0 !important;
  font-size: 9.5px !important;
  font-weight: 600 !important;
  line-height: 17px !important;
  padding: 0 5px !important;
  border-radius: 5px !important;
  background: var(--dlb-accent-soft) !important;
  color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-memo-title {
  font-size: 12.5px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-row-sub {
  display: flex !important;
  align-items: center !important;
  gap: 7px !important;
  font-size: 10.5px !important;
  color: var(--dlb-ink-muted) !important;
}
#${DRAWER_ID} .usb-memo-char-lbl {
  color: var(--dlb-ink-sub) !important;
  font-weight: 500 !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#${DRAWER_ID} .usb-memo-chev {
  flex-shrink: 0 !important;
  color: var(--dlb-ink-muted) !important;
  font-size: 11px !important;
  line-height: 1 !important;
  transition: transform 0.18s ease !important;
}
#${DRAWER_ID} .usb-memo-item.is-open .usb-memo-chev {
  transform: rotate(180deg) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-memo-drawer {
  display: none !important;
  flex-direction: column !important;
  gap: 8px !important;
  padding: 0 11px 10px !important;
  border-top: 1px solid var(--dlb-divider) !important;
}
#${DRAWER_ID} .usb-memo-item.is-open .usb-memo-drawer {
  display: flex !important;
}
#${DRAWER_ID} .usb-memo-scroll-text {
  margin-top: 6px !important;
  max-height: 190px !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch !important;
  scrollbar-width: none !important;
  background: transparent !important;
  border: none !important;
  padding: 4px 2px 2px !important;
  font-size: 12.5px !important;
  line-height: 1.68 !important;
  color: var(--dlb-ink) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
#${DRAWER_ID} .usb-memo-scroll-text::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-acts {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 5px !important;
  flex-wrap: wrap !important;
  padding-top: 6px !important;
  border-top: 1px solid var(--dlb-divider) !important;
}

#${DRAWER_ID} .usb-memo-form {
  display: flex !important;
  flex-direction: column !important;
  gap: 9px !important;
  width: 100% !important;
}
#${DRAWER_ID} .usb-memo-field-lbl {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  color: var(--dlb-ink-muted) !important;
  margin-bottom: 4px !important;
}
#${DRAWER_ID} .usb-memo-pill-row {
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  width: 100% !important;
}
#${DRAWER_ID} .usb-memo-pill-pick {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  display: flex !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 5px !important;
  overflow-x: auto !important;
  scrollbar-width: none !important;
}
#${DRAWER_ID} .usb-memo-pill-pick::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-pick-btn {
  flex: 0 0 auto !important;
}
#${DRAWER_ID} .usb-memo-grp-dd {
  display: none !important;
  margin-top: 5px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  border-radius: 9px !important;
  background: var(--dlb-card) !important;
  padding: 6px !important;
  flex-direction: column !important;
  gap: 2px !important;
  max-height: 156px !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08) !important;
}
#${DRAWER_ID} .usb-memo-grp-dd::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-grp-dd.is-open {
  display: flex !important;
}
#${DRAWER_ID} .usb-memo-pick-btn {
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink-sub) !important;
  border-radius: 7px !important;
  padding: 4px 10px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  transition: all 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-pick-btn.is-active {
  background: var(--dlb-surface) !important;
  border-color: var(--dlb-ink) !important;
  color: var(--dlb-ink) !important;
  font-weight: 700 !important;
}
#${DRAWER_ID} .usb-memo-char-picker {
  position: relative !important;
  width: 100% !important;
}
#${DRAWER_ID} .usb-memo-char-trigger {
  width: 100% !important;
  height: 32px !important;
  padding: 0 10px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  font-size: 12px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  cursor: pointer !important;
  text-align: left !important;
}
#${DRAWER_ID} .usb-memo-char-trigger:hover {
  border-color: var(--dlb-border-strong) !important;
}
#${DRAWER_ID} .usb-memo-char-dd {
  display: none !important;
  margin-top: 5px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  border-radius: 9px !important;
  background: var(--dlb-card) !important;
  padding: 7px !important;
  flex-direction: column !important;
  gap: 6px !important;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08) !important;
}
#${DRAWER_ID} .usb-memo-char-dd.is-open {
  display: flex !important;
}
#${DRAWER_ID} .usb-memo-char-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 2px !important;
  max-height: 156px !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
}
#${DRAWER_ID} .usb-memo-char-list::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-char-opt {
  width: 100% !important;
  border: none !important;
  background: transparent !important;
  border-radius: 6px !important;
  padding: 6px 8px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  font-size: 11.5px !important;
  color: var(--dlb-ink) !important;
  cursor: pointer !important;
  text-align: left !important;
}
#${DRAWER_ID} .usb-memo-char-opt:hover,
#${DRAWER_ID} .usb-memo-char-opt.is-active {
  background: var(--dlb-surface) !important;
}
#${DRAWER_ID} .usb-memo-char-opt.is-active {
  font-weight: 700 !important;
}
#${DRAWER_ID} .usb-memo-char-badge {
  font-size: 9.5px !important;
  padding: 1px 5px !important;
  border-radius: 4px !important;
  background: var(--dlb-accent-soft) !important;
  color: var(--dlb-accent) !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .usb-memo-form-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-memo-textarea {
  width: 100% !important;
  min-height: 145px !important;
  max-height: 38vh !important;
  resize: vertical !important;
  padding: 9px 10px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 12.5px !important;
  line-height: 1.65 !important;
  outline: none !important;
  box-sizing: border-box !important;
}
#${DRAWER_ID} .usb-memo-textarea:focus {
  border-color: var(--dlb-border-strong) !important;
}
#${DRAWER_ID} .usb-memo-grp-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 5px !important;
  max-height: 230px !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
}
#${DRAWER_ID} .usb-memo-grp-list::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-grp-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  padding: 6px 9px !important;
  border-radius: 8px !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
}
#${DRAWER_ID} .usb-memo-grp-acts {
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .usb-memo-move-btn {
  width: 24px !important;
  height: 24px !important;
  border-radius: 6px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink-sub) !important;
  font-size: 11px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 0 !important;
  cursor: pointer !important;
}
#${DRAWER_ID} .usb-memo-move-btn:hover:not(:disabled) {
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-memo-move-btn:disabled {
  opacity: 0.3 !important;
  cursor: default !important;
}

#${FS_OVERLAY_ID} {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  height: 100dvh !important;
  min-height: 100vh !important;
  min-height: 100dvh !important;
  z-index: 10060 !important;
  background: var(--mfs-bg, #F6F5F1) !important;
  background-color: var(--mfs-bg, #F6F5F1) !important;
  opacity: 1 !important;
  color: var(--mfs-ink, #22211E) !important;
  display: flex !important;
  flex-direction: column !important;
  font-family: var(--mfs-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif) !important;
  padding-top: env(safe-area-inset-top, 0px) !important;
  padding-bottom: env(safe-area-inset-bottom, 0px) !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
#${FS_OVERLAY_ID} * {
  box-sizing: border-box !important;
}
#${FS_OVERLAY_ID} .usb-mfs-bar {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 10px !important;
  height: 44px !important;
  padding: 0 14px !important;
  background: var(--mfs-bg, #F6F5F1) !important;
  border-bottom: 1px solid var(--mfs-divider, #E5E2D9) !important;
  flex-shrink: 0 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-bar-right {
  display: inline-flex !important;
  align-items: center !important;
  gap: 14px !important;
}
#${FS_OVERLAY_ID} .usb-mfs-link {
  border: none !important;
  background: transparent !important;
  padding: 4px 2px !important;
  color: var(--mfs-ink-sub, #54524C) !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: color 0.14s ease !important;
}
#${FS_OVERLAY_ID} .usb-mfs-link:hover {
  color: var(--mfs-ink, #22211E) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-link.is-strong {
  color: var(--mfs-accent, #2C2A26) !important;
  font-weight: 700 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-body {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  height: 100% !important;
  overflow-y: auto !important;
  -webkit-overflow-scrolling: touch !important;
  scrollbar-width: none !important;
  background: var(--mfs-bg, #F6F5F1) !important;
  background-color: var(--mfs-bg, #F6F5F1) !important;
  padding: 16px 18px 28px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 12px !important;
  max-width: 760px !important;
  width: 100% !important;
  margin: 0 auto !important;
}
#${FS_OVERLAY_ID} .usb-mfs-body::-webkit-scrollbar {
  display: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-title {
  font-family: var(--mfs-serif, Georgia, serif) !important;
  font-size: 19px !important;
  font-weight: 700 !important;
  line-height: 1.38 !important;
  color: var(--mfs-ink, #22211E) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-meta {
  display: flex !important;
  align-items: center !important;
  flex-wrap: wrap !important;
  gap: 8px !important;
  font-size: 11.5px !important;
  color: var(--mfs-ink-muted, #8C8981) !important;
  padding-bottom: 10px !important;
  border-bottom: 1px solid var(--mfs-divider, #E5E2D9) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-text {
  font-size: 14.5px !important;
  line-height: 1.85 !important;
  color: var(--mfs-ink, #22211E) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  user-select: text !important;
  -webkit-user-select: text !important;
}
#${FS_OVERLAY_ID} .usb-mfs-input {
  width: 100% !important;
  height: 36px !important;
  padding: 0 11px !important;
  border-radius: 8px !important;
  border: 1px solid var(--mfs-border, #E5E2D9) !important;
  background: var(--mfs-card, #FFFFFF) !important;
  color: var(--mfs-ink, #22211E) !important;
  font-size: 13.5px !important;
  font-weight: 600 !important;
  outline: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-ta {
  flex: 1 1 auto !important;
  min-height: 56vh !important;
  width: 100% !important;
  padding: 12px 13px !important;
  border-radius: 9px !important;
  border: 1px solid var(--mfs-border, #E5E2D9) !important;
  background: var(--mfs-card, #FFFFFF) !important;
  color: var(--mfs-ink, #22211E) !important;
  font-family: inherit !important;
  font-size: 14px !important;
  line-height: 1.78 !important;
  resize: none !important;
  outline: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pills {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
  max-height: 82px !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pills::-webkit-scrollbar {
  display: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pill {
  border: 1px solid var(--mfs-border, #E5E2D9) !important;
  background: var(--mfs-card, #FFFFFF) !important;
  color: var(--mfs-ink-sub, #54524C) !important;
  border-radius: 7px !important;
  padding: 4px 10px !important;
  font-size: 11.5px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pill.is-active {
  background: var(--mfs-surface, #F1EFEA) !important;
  border-color: var(--mfs-ink, #22211E) !important;
  color: var(--mfs-ink, #22211E) !important;
  font-weight: 700 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-foot {
  font-size: 11px !important;
  color: var(--mfs-ink-muted, #8C8981) !important;
  text-align: right !important;
}
`;

      if (typeof registerStyle === 'function') {
        registerStyle('usb-ext-memo-style', MEMO_CSS);
      }

      const MSTATE = {
        loaded: false,
        groups: [...DEFAULT_GROUPS],
        items: [],
        search: '',
        groupFilter: 'ALL',
        charFilter: 'ALL',
        openIds: new Set(),
      };

      function closeFullscreenOverlay() {
        const old = doc.getElementById(FS_OVERLAY_ID);
        if (old) old.remove();
      }

      function isTransparentColorVal(val) {
        const s = String(val || '').trim().toLowerCase();
        if (!s || s === 'transparent' || s === 'none' || s === 'initial' || s === 'inherit') return true;
        const m = s.match(/^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/);
        if (m && parseFloat(m[1]) < 0.85) return true;
        return false;
      }

      function syncOverlayThemeVars(overlay) {
        if (!overlay || !drawer || typeof win.getComputedStyle !== 'function') return;
        try {
          const cs = win.getComputedStyle(drawer);
          const map = [
            ['--dlb-card', '--mfs-card'],
            ['--dlb-surface', '--mfs-surface'],
            ['--dlb-border', '--mfs-border'],
            ['--dlb-divider', '--mfs-divider'],
            ['--dlb-ink', '--mfs-ink'],
            ['--dlb-ink-sub', '--mfs-ink-sub'],
            ['--dlb-ink-muted', '--mfs-ink-muted'],
            ['--dlb-accent', '--mfs-accent'],
            ['--dlb-sans', '--mfs-sans'],
            ['--dlb-serif', '--mfs-serif'],
          ];
          map.forEach(([srcVar, dstVar]) => {
            const v = cs.getPropertyValue(srcVar);
            if (v && v.trim()) overlay.style.setProperty(dstVar, v.trim());
          });
          const candBgs = [
            cs.getPropertyValue('--dlb-bg'),
            cs.backgroundColor,
            cs.getPropertyValue('--dlb-card'),
            '#F6F5F1',
          ];
          let solidBg = '#F6F5F1';
          for (const c of candBgs) {
            if (c && !isTransparentColorVal(c)) {
              solidBg = String(c).trim();
              break;
            }
          }
          overlay.style.setProperty('--mfs-bg', solidBg);
          overlay.style.setProperty('background-color', solidBg, 'important');
        } catch (_) {
          overlay.style.setProperty('--mfs-bg', '#F6F5F1');
          overlay.style.setProperty('background-color', '#F6F5F1', 'important');
        }
      }

      function getCurrentCharName() {
        try {
          const c = typeof ctx === 'function' ? ctx() : null;
          if (!c) return '';
          if (typeof c.name2 === 'string' && c.name2.trim()) return c.name2.trim();
          if (Array.isArray(c.characters) && c.characterId != null && c.characters[c.characterId]) {
            const n = c.characters[c.characterId].name;
            if (typeof n === 'string' && n.trim()) return n.trim();
          }
        } catch (_) {}
        return '';
      }

      function getAllCharNames() {
        const set = new Set();
        const cur = getCurrentCharName();
        if (cur) set.add(cur);
        try {
          const c = typeof ctx === 'function' ? ctx() : null;
          if (c && Array.isArray(c.characters)) {
            c.characters.forEach((ch) => {
              if (ch && typeof ch.name === 'string' && ch.name.trim()) set.add(ch.name.trim());
            });
          }
        } catch (_) {}
        MSTATE.items.forEach((it) => {
          if (it && typeof it.charName === 'string' && it.charName.trim()) set.add(it.charName.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
      }

      function normalizeStore(raw) {
        const groups = [];
        const rawGroups = Array.isArray(raw && raw.groups) ? raw.groups : DEFAULT_GROUPS;
        rawGroups.forEach((g) => {
          const s = String(g || '').trim();
          if (s && !groups.includes(s)) groups.push(s);
        });
        if (!groups.length) groups.push(...DEFAULT_GROUPS);

        const items = [];
        const rawItems = Array.isArray(raw && raw.items) ? raw.items : [];
        rawItems.forEach((it) => {
          if (!it || typeof it !== 'object') return;
          const id = String(it.id || `memo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
          const title = String(it.title || '').trim();
          const content = String(it.content || '');
          if (!title && !content.trim()) return;
          const group = String(it.group || '').trim() || groups[0];
          if (!groups.includes(group)) groups.push(group);
          items.push({
            id,
            title: title || content.trim().split(/\r?\n/)[0].slice(0, 28) || '未命名备忘',
            content,
            group,
            charName: String(it.charName || '').trim(),
            pinned: Boolean(it.pinned),
            createdAt: Number(it.createdAt) || Date.now(),
            updatedAt: Number(it.updatedAt) || Number(it.createdAt) || Date.now(),
          });
        });
        return { groups, items };
      }

      async function loadStore() {
        let raw = null;
        try {
          if (IDB && typeof IDB.get === 'function') raw = await IDB.get(STORAGE_KEY);
        } catch (_) {}
        if (!raw) {
          try { raw = JSON.parse(win.localStorage.getItem(STORAGE_KEY) || 'null'); } catch (_) {}
        }
        const norm = normalizeStore(raw);
        MSTATE.groups = norm.groups;
        MSTATE.items = norm.items;
        MSTATE.loaded = true;
      }

      async function saveStore() {
        const payload = { groups: MSTATE.groups, items: MSTATE.items };
        let savedIdb = false;
        try {
          if (IDB && typeof IDB.set === 'function') {
            await IDB.set(STORAGE_KEY, payload);
            savedIdb = true;
          }
        } catch (_) {}
        if (!savedIdb) {
          try { win.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); } catch (_) {}
        }
      }

      function copyTextSafe(text) {
        const val = String(text || '');
        if (!val) {
          toast('内容为空，无可复制文本', 'warning');
          return;
        }
        try {
          if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
            win.navigator.clipboard.writeText(val).then(
              () => toast('已复制文本', 'success'),
              () => fallbackCopy(val)
            );
            return;
          }
        } catch (_) {}
        fallbackCopy(val);
      }

      function fallbackCopy(val) {
        try {
          const ta = doc.createElement('textarea');
          ta.value = val;
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
          doc.body.appendChild(ta);
          ta.select();
          ta.setSelectionRange(0, val.length);
          const ok = doc.execCommand('copy');
          ta.remove();
          toast(ok ? '已复制文本' : '复制失败，请长按文本手动复制', ok ? 'success' : 'warning');
        } catch (_) {
          toast('复制失败，请长按文本手动复制', 'warning');
        }
      }

      function fmtDateShort(ts) {
        try {
          const d = new Date(Number(ts) || Date.now());
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          const hh = String(d.getHours()).padStart(2, '0');
          const mi = String(d.getMinutes()).padStart(2, '0');
          return `${mm}-${dd} ${hh}:${mi}`;
        } catch (_) {
          return '';
        }
      }

      // --- Main Pane DOM ---
      const pane = h('div', 'dlb-pane');

      const topCard = h('div', 'dlb-card usb-memo-head');
      const searchRow = h('div', 'usb-memo-search-row');
      const searchIn = h('input', 'dlb-input');
      searchIn.type = 'search';
      searchIn.placeholder = '搜索标题、正文、分组或角色…';
      searchIn.addEventListener('keydown', (e) => e.stopPropagation());
      searchIn.addEventListener('input', () => {
        MSTATE.search = searchIn.value;
        renderMemoList();
      });

      const addBtn = h('button', 'dlb-btn is-sm');
      addBtn.type = 'button';
      addBtn.innerHTML = `${ICONS.plus || '+'}<span>新建</span>`;
      addBtn.addEventListener('click', () => openMemoEditorPopup(null));
      searchRow.append(searchIn, addBtn);

      const subBar = h('div', 'usb-memo-subbar');
      const countLbl = h('span', 'usb-memo-count', '共 0 条');
      const ghostActs = h('div', 'usb-memo-ghost-acts');

      const grpMgrBtn = h('button', 'usb-memo-ghost-link', '分组');
      grpMgrBtn.type = 'button';
      grpMgrBtn.addEventListener('click', () => openGroupsPopup());

      const expBtn = h('button', 'usb-memo-ghost-link', '导出');
      expBtn.type = 'button';
      expBtn.addEventListener('click', () => {
        if (!MSTATE.items.length) {
          toast('暂无可导出的备忘记录', 'warning');
          return;
        }
        downloadJsonFile(
          {
            type: 'usb-memo-backup',
            version: '1.2',
            exportedAt: new Date().toISOString(),
            groups: MSTATE.groups,
            items: MSTATE.items,
          },
          `侧边栏小剧场备忘备份_${new Date().toISOString().slice(0, 10)}.json`
        );
        toast(`已导出 ${MSTATE.items.length} 条备忘`, 'success');
      });

      const impBtn = h('button', 'usb-memo-ghost-link', '导入');
      impBtn.type = 'button';
      impBtn.addEventListener('click', () => {
        importInput.value = '';
        importInput.click();
      });

      ghostActs.append(grpMgrBtn, expBtn, impBtn);
      subBar.append(countLbl, ghostActs);

      // Filter rows with ≡ popover toggle (desktop + mobile friendly!)
      const filtersWrap = h('div', 'usb-memo-filters');

      const charRow = h('div', 'usb-hscroll-row');
      const charMenuBtn = h('button', 'usb-hscroll-menu-btn');
      charMenuBtn.type = 'button';
      charMenuBtn.title = '展开角色筛选列表';
      charMenuBtn.innerHTML = MENU_BARS_ICON || '≡';
      charMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof toggleStripPopover === 'function') toggleStripPopover('memoChars');
      });
      const charStrip = h('div', 'usb-hscroll-strip');
      const charPopover = h('div', 'usb-strip-popover');
      charPopover.addEventListener('click', (e) => e.stopPropagation());
      charRow.append(charMenuBtn, charStrip, charPopover);

      const grpRow = h('div', 'usb-hscroll-row');
      const grpMenuBtn = h('button', 'usb-hscroll-menu-btn');
      grpMenuBtn.type = 'button';
      grpMenuBtn.title = '展开分类筛选列表';
      grpMenuBtn.innerHTML = MENU_BARS_ICON || '≡';
      grpMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof toggleStripPopover === 'function') toggleStripPopover('memoGroups');
      });
      const groupStrip = h('div', 'usb-hscroll-strip');
      const grpPopover = h('div', 'usb-strip-popover');
      grpPopover.addEventListener('click', (e) => e.stopPropagation());
      grpRow.append(grpMenuBtn, groupStrip, grpPopover);

      filtersWrap.append(charRow, grpRow);
      topCard.append(searchRow, subBar, filtersWrap);

      if (typeof registerStripPopover === 'function') {
        registerStripPopover('memoChars', charMenuBtn, charPopover);
        registerStripPopover('memoGroups', grpMenuBtn, grpPopover);
      }

      const listBox = h('div', 'usb-memo-list');

      const importInput = h('input');
      importInput.type = 'file';
      importInput.accept = '.json,application/json';
      importInput.hidden = true;
      importInput.addEventListener('change', () => {
        const file = importInput.files && importInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            const norm = normalizeStore(parsed);
            if (!norm.items.length) {
              toast('备份文件中没有有效的备忘记录', 'warning');
              return;
            }
            norm.groups.forEach((g) => {
              if (!MSTATE.groups.includes(g)) MSTATE.groups.push(g);
            });
            const existIds = new Set(MSTATE.items.map((x) => x.id));
            let added = 0;
            norm.items.forEach((it) => {
              if (!existIds.has(it.id)) {
                MSTATE.items.push(it);
                existIds.add(it.id);
                added++;
              }
            });
            await saveStore();
            renderAll();
            toast(`已导入 ${added} 条新备忘（重复项已跳过）`, 'success');
          } catch (_) {
            toast('JSON 备份解析失败', 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
      });

      pane.append(topCard, listBox, importInput);

      function renderFilterStrips() {
        const curChar = getCurrentCharName();
        charStrip.textContent = '';

        const charCounts = new Map();
        let generalCount = 0;
        MSTATE.items.forEach((it) => {
          if (it.charName) charCounts.set(it.charName, (charCounts.get(it.charName) || 0) + 1);
          else generalCount++;
        });

        const charOptions = [{ id: 'ALL', label: '全部角色', count: MSTATE.items.length }];
        if (curChar) {
          charOptions.push({ id: `CHAR:${curChar}`, label: `当前 · ${curChar}`, count: charCounts.get(curChar) || 0 });
        }
        charOptions.push({ id: 'GENERAL', label: '通用', count: generalCount });
        Array.from(charCounts.keys()).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')).forEach((cn) => {
          if (cn === curChar) return;
          charOptions.push({ id: `CHAR:${cn}`, label: cn, count: charCounts.get(cn) });
        });

        if (MSTATE.charFilter !== 'ALL' && MSTATE.charFilter !== 'GENERAL' && !charOptions.some((o) => o.id === MSTATE.charFilter)) {
          MSTATE.charFilter = 'ALL';
        }

        charOptions.forEach((opt) => {
          const txt = opt.id === 'ALL' ? opt.label : `${opt.label} (${opt.count})`;
          const b = h('button', 'usb-memo-chip' + (MSTATE.charFilter === opt.id ? ' is-active' : ''), txt);
          b.type = 'button';
          b.addEventListener('click', () => {
            MSTATE.charFilter = opt.id;
            renderFilterStrips();
            renderMemoList();
          });
          charStrip.append(b);
        });

        if (typeof populateStripPopover === 'function') {
          populateStripPopover(
            charPopover,
            charOptions.map((o) => ({ key: o.id, label: o.label, count: o.count })),
            MSTATE.charFilter,
            (picked) => {
              MSTATE.charFilter = picked;
              if (typeof closeAllStripPopovers === 'function') closeAllStripPopovers('');
              renderFilterStrips();
              renderMemoList();
            }
          );
        }

        groupStrip.textContent = '';
        const grpCounts = new Map();
        MSTATE.items.forEach((it) => {
          grpCounts.set(it.group, (grpCounts.get(it.group) || 0) + 1);
        });

        const grpOptions = [
          { id: 'ALL', label: '全部分组', count: MSTATE.items.length },
          ...MSTATE.groups.map((g) => ({ id: g, label: g, count: grpCounts.get(g) || 0 })),
        ];
        if (MSTATE.groupFilter !== 'ALL' && !MSTATE.groups.includes(MSTATE.groupFilter)) {
          MSTATE.groupFilter = 'ALL';
        }

        grpOptions.forEach((opt) => {
          const txt = opt.id === 'ALL' ? opt.label : `${opt.label} (${opt.count})`;
          const b = h('button', 'usb-memo-chip' + (MSTATE.groupFilter === opt.id ? ' is-active' : ''), txt);
          b.type = 'button';
          b.addEventListener('click', () => {
            MSTATE.groupFilter = opt.id;
            renderFilterStrips();
            renderMemoList();
          });
          groupStrip.append(b);
        });

        if (typeof populateStripPopover === 'function') {
          populateStripPopover(
            grpPopover,
            grpOptions.map((o) => ({ key: o.id, label: o.label, count: o.count })),
            MSTATE.groupFilter,
            (picked) => {
              MSTATE.groupFilter = picked;
              if (typeof closeAllStripPopovers === 'function') closeAllStripPopovers('');
              renderFilterStrips();
              renderMemoList();
            }
          );
        }
      }

      function renderMemoList() {
        const kw = String(MSTATE.search || '').trim().toLowerCase();
        const filtered = MSTATE.items
          .filter((it) => {
            if (MSTATE.groupFilter !== 'ALL' && it.group !== MSTATE.groupFilter) return false;
            if (MSTATE.charFilter === 'GENERAL' && it.charName) return false;
            if (MSTATE.charFilter.startsWith('CHAR:')) {
              const targetChar = MSTATE.charFilter.slice(5);
              if (it.charName !== targetChar) return false;
            }
            if (kw) {
              const hay = `${it.title}\n${it.content}\n${it.group}\n${it.charName}`.toLowerCase();
              if (!hay.includes(kw)) return false;
            }
            return true;
          })
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });

        countLbl.textContent = filtered.length === MSTATE.items.length
          ? `共 ${MSTATE.items.length} 条`
          : `筛选 ${filtered.length} / ${MSTATE.items.length} 条`;

        listBox.textContent = '';
        if (!filtered.length) {
          listBox.append(
            h(
              'div',
              'dlb-empty',
              MSTATE.items.length
                ? '当前筛选下没有记录'
                : '点右上角「新建」随手记录小剧场或灵感'
            )
          );
          return;
        }

        const frag = doc.createDocumentFragment();
        filtered.forEach((it) => {
          const isOpen = MSTATE.openIds.has(it.id);
          const itemEl = h('div', 'usb-memo-item' + (isOpen ? ' is-open' : ''));

          const hdrBtn = h('button', 'usb-memo-row-hdr');
          hdrBtn.type = 'button';

          const mainCol = h('div', 'usb-memo-row-main');
          const topLine = h('div', 'usb-memo-row-top');
          if (it.pinned) topLine.append(h('span', 'usb-memo-pin-dot', '置顶'));
          topLine.append(
            h('span', 'usb-memo-cat-pill', it.group),
            h('span', 'usb-memo-title', it.title)
          );

          const subLine = h('div', 'usb-memo-row-sub');
          if (it.charName) {
            subLine.append(h('span', 'usb-memo-char-lbl', it.charName));
          }
          subLine.append(h('span', '', fmtDateShort(it.updatedAt)));

          mainCol.append(topLine, subLine);
          hdrBtn.append(mainCol);

          hdrBtn.addEventListener('click', () => {
            if (MSTATE.openIds.has(it.id)) MSTATE.openIds.delete(it.id);
            else MSTATE.openIds.add(it.id);
            itemEl.classList.toggle('is-open', MSTATE.openIds.has(it.id));
          });

          const drawerEl = h('div', 'usb-memo-drawer');
          const textEl = h('div', 'usb-memo-scroll-text', it.content || '（无正文）');

          const acts = h('div', 'usb-memo-acts');

          const copyBtn = h('button', 'dlb-btn is-sm', '复制');
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyTextSafe(it.content || it.title);
          });

          const fsBtn = h('button', 'dlb-btn is-sm', '全屏');
          fsBtn.type = 'button';
          fsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openMemoFullscreen(it, 'read');
          });

          const pinBtn = h('button', 'dlb-btn is-sm', it.pinned ? '取消置顶' : '置顶');
          pinBtn.type = 'button';
          pinBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            it.pinned = !it.pinned;
            it.updatedAt = Date.now();
            await saveStore();
            renderMemoList();
            toast(it.pinned ? '已置顶' : '已取消置顶', 'info');
          });

          const editBtn = h('button', 'dlb-btn is-sm', '编辑');
          editBtn.type = 'button';
          editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openMemoEditorPopup(it);
          });

          const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
          delBtn.type = 'button';
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openDeleteMemoPopup(it);
          });

          acts.append(copyBtn, fsBtn, pinBtn, editBtn, delBtn);
          drawerEl.append(textEl, acts);
          itemEl.append(hdrBtn, drawerEl);
          frag.append(itemEl);
        });
        listBox.append(frag);
      }

      function renderAll() {
        renderFilterStrips();
        renderMemoList();
      }

      // --- Searchable Character Dropdown Picker Builder ---
      function createCharDropdownPicker(initialVal) {
        let selectedChar = String(initialVal || '').trim();
        let isOpen = false;
        let searchKw = '';
        const curChar = getCurrentCharName();
        const allChars = getAllCharNames();

        const wrap = h('div', 'usb-memo-char-picker');
        const trigger = h('button', 'usb-memo-char-trigger');
        trigger.type = 'button';
        const trigLabel = h('span', '');
        trigLabel.style.overflow = 'hidden';
        trigLabel.style.textOverflow = 'ellipsis';
        trigLabel.style.whiteSpace = 'nowrap';
        trigger.append(trigLabel);

        const dd = h('div', 'usb-memo-char-dd');
        const sIn = h('input', 'dlb-input');
        sIn.type = 'search';
        sIn.placeholder = '搜索角色名称…';
        sIn.addEventListener('keydown', (e) => e.stopPropagation());

        const listEl = h('div', 'usb-memo-char-list');
        dd.append(sIn, listEl);
        wrap.append(trigger, dd);

        const syncTrigger = () => {
          if (!selectedChar) {
            trigLabel.textContent = '通用（不限角色）';
          } else if (curChar && selectedChar === curChar) {
            trigLabel.textContent = `${selectedChar}（当前角色）`;
          } else {
            trigLabel.textContent = selectedChar;
          }
        };

        const renderOptions = () => {
          listEl.textContent = '';
          const kw = searchKw.trim().toLowerCase();

          const addOpt = (val, label, badge) => {
            const btn = h('button', 'usb-memo-char-opt' + (selectedChar === val ? ' is-active' : ''));
            btn.type = 'button';
            btn.append(h('span', '', label));
            if (badge) btn.append(h('span', 'usb-memo-char-badge', badge));
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              selectedChar = val;
              isOpen = false;
              dd.classList.remove('is-open');
              syncTrigger();
            });
            listEl.append(btn);
          };

          if (!kw || '通用'.includes(kw)) {
            addOpt('', '通用（不限角色）', '');
          }
          if (curChar && (!kw || curChar.toLowerCase().includes(kw) || '当前'.includes(kw))) {
            addOpt(curChar, curChar, '当前角色');
          }
          let matchedOthers = 0;
          allChars.forEach((cn) => {
            if (cn === curChar) return;
            if (kw && !cn.toLowerCase().includes(kw)) return;
            addOpt(cn, cn, '');
            matchedOthers++;
          });
          if (kw && !listEl.childNodes.length) {
            addOpt(searchKw.trim(), `使用自定义角色「${searchKw.trim()}」`, '新建');
          }
        };

        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          isOpen = !isOpen;
          dd.classList.toggle('is-open', isOpen);
          if (isOpen) {
            renderOptions();
          }
        });
        sIn.addEventListener('input', () => {
          searchKw = sIn.value;
          renderOptions();
        });

        syncTrigger();
        return {
          el: wrap,
          getValue: () => selectedChar,
        };
      }

      // --- Fullscreen Read & Edit Overlay (synced to sidebar theme palette!) ---
      function openMemoFullscreen(item, initialMode = 'read') {
        closeFullscreenOverlay();
        let mode = initialMode === 'edit' ? 'edit' : 'read';
        let selectedGrp = item.group || MSTATE.groups[0] || DEFAULT_GROUPS[0];
        let charPicker = null;

        const overlay = h('div');
        overlay.id = FS_OVERLAY_ID;
        syncOverlayThemeVars(overlay);

        const bar = h('div', 'usb-mfs-bar');
        const barRight = h('div', 'usb-mfs-bar-right');
        const body = h('div', 'usb-mfs-body');
        overlay.append(bar, body);

        const renderFs = () => {
          bar.textContent = '';
          barRight.textContent = '';
          body.textContent = '';

          const backBtn = h('button', 'usb-mfs-link', '返回');
          backBtn.type = 'button';
          backBtn.addEventListener('click', closeFullscreenOverlay);
          bar.append(backBtn, barRight);

          if (mode === 'read') {
            const cpBtn = h('button', 'usb-mfs-link', '复制');
            cpBtn.type = 'button';
            cpBtn.addEventListener('click', () => copyTextSafe(item.content || item.title));

            const toEditBtn = h('button', 'usb-mfs-link is-strong', '编辑');
            toEditBtn.type = 'button';
            toEditBtn.addEventListener('click', () => {
              mode = 'edit';
              renderFs();
            });
            barRight.append(cpBtn, toEditBtn);

            body.append(h('div', 'usb-mfs-read-title', item.title));
            const meta = h('div', 'usb-mfs-read-meta');
            meta.append(h('span', '', item.group));
            if (item.charName) meta.append(h('span', '', `· ${item.charName}`));
            meta.append(h('span', '', `· ${(item.content || '').length} 字`));
            meta.append(h('span', '', `· ${fmtDateShort(item.updatedAt)}`));
            body.append(meta, h('div', 'usb-mfs-read-text', item.content || '（无正文）'));
          } else {
            const titleIn = h('input', 'usb-mfs-input');
            titleIn.type = 'text';
            titleIn.placeholder = '标题（留空自动取正文首行）';
            titleIn.value = item.title || '';
            titleIn.addEventListener('keydown', (e) => e.stopPropagation());

            const grpPills = h('div', 'usb-mfs-pills');
            const syncGrpPills = () => {
              grpPills.textContent = '';
              MSTATE.groups.forEach((g) => {
                const pb = h('button', 'usb-mfs-pill' + (selectedGrp === g ? ' is-active' : ''), g);
                pb.type = 'button';
                pb.addEventListener('click', () => {
                  selectedGrp = g;
                  syncGrpPills();
                });
                grpPills.append(pb);
              });
            };
            syncGrpPills();

            const ta = h('textarea', 'usb-mfs-ta');
            ta.placeholder = '在这里输入完整小剧场或备忘内容…';
            ta.value = item.content || '';
            ta.addEventListener('keydown', (e) => e.stopPropagation());

            const foot = h('div', 'usb-mfs-foot', `${(ta.value || '').length} 字`);
            ta.addEventListener('input', () => {
              foot.textContent = `${(ta.value || '').length} 字`;
            });

            const readBtn = h('button', 'usb-mfs-link', '预览');
            readBtn.type = 'button';
            readBtn.addEventListener('click', () => {
              mode = 'read';
              renderFs();
            });

            const saveBtn = h('button', 'usb-mfs-link is-strong', '保存');
            saveBtn.type = 'button';
            saveBtn.addEventListener('click', async () => {
              const rawTitle = titleIn.value.trim();
              const rawContent = ta.value;
              if (!rawTitle && !rawContent.trim()) {
                toast('标题和正文不能同时为空', 'warning');
                return;
              }
              item.title = rawTitle || rawContent.trim().split(/\r?\n/)[0].slice(0, 28) || '未命名备忘';
              item.group = selectedGrp || MSTATE.groups[0] || DEFAULT_GROUPS[0];
              item.content = rawContent;
              item.updatedAt = Date.now();
              await saveStore();
              renderAll();
              toast('已保存修改', 'success');
              mode = 'read';
              renderFs();
            });

            barRight.append(readBtn, saveBtn);
            body.append(titleIn, grpPills, ta, foot);
          }
        };

        renderFs();
        doc.body.append(overlay);
      }

      // --- Popup Quick Editor ---
      function openMemoEditorPopup(existing) {
        const isEdit = Boolean(existing);
        const curChar = getCurrentCharName();
        const titleEl = h('div', 'dlb-pop-title', isEdit ? '编辑备忘' : '新建备忘');

        const form = h('div', 'usb-memo-form');

        const titleIn = h('input', 'dlb-input');
        titleIn.type = 'text';
        titleIn.placeholder = '标题（留空则自动取正文首行）';
        titleIn.value = isEdit ? existing.title : '';
        titleIn.addEventListener('keydown', (e) => e.stopPropagation());

        const grpBox = h('div');
        grpBox.append(h('div', 'usb-memo-field-lbl', '分类'));
        const grpRowPop = h('div', 'usb-memo-pill-row');
        const grpPopMenuBtn = h('button', 'usb-hscroll-menu-btn');
        grpPopMenuBtn.type = 'button';
        grpPopMenuBtn.title = '展开全部分类';
        grpPopMenuBtn.innerHTML = MENU_BARS_ICON || '≡';
        const grpPick = h('div', 'usb-memo-pill-pick');
        const grpDd = h('div', 'usb-memo-grp-dd');
        let grpDdOpen = false;
        let chosenGroup = isEdit
          ? existing.group
          : (MSTATE.groupFilter !== 'ALL' ? MSTATE.groupFilter : (MSTATE.groups[0] || DEFAULT_GROUPS[0]));

        const renderGrpPick = () => {
          grpPick.textContent = '';
          grpDd.textContent = '';
          MSTATE.groups.forEach((g) => {
            const b = h('button', 'usb-memo-pick-btn' + (chosenGroup === g ? ' is-active' : ''), g);
            b.type = 'button';
            b.addEventListener('click', () => {
              chosenGroup = g;
              grpDdOpen = false;
              grpDd.classList.remove('is-open');
              renderGrpPick();
            });
            grpPick.append(b);

            const opt = h('button', 'usb-memo-char-opt' + (chosenGroup === g ? ' is-active' : ''), g);
            opt.type = 'button';
            opt.addEventListener('click', (e) => {
              e.stopPropagation();
              chosenGroup = g;
              grpDdOpen = false;
              grpDd.classList.remove('is-open');
              renderGrpPick();
            });
            grpDd.append(opt);
          });
        };
        grpPopMenuBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          grpDdOpen = !grpDdOpen;
          grpDd.classList.toggle('is-open', grpDdOpen);
        });
        renderGrpPick();
        grpRowPop.append(grpPopMenuBtn, grpPick);
        grpBox.append(grpRowPop, grpDd);

        const defaultChar = isEdit
          ? existing.charName
          : (MSTATE.charFilter.startsWith('CHAR:') ? MSTATE.charFilter.slice(5) : (MSTATE.charFilter === 'GENERAL' ? '' : curChar));
        const charBox = h('div');
        charBox.append(h('div', 'usb-memo-field-lbl', '关联角色'));
        const charPicker = createCharDropdownPicker(defaultChar);
        charBox.append(charPicker.el);

        const contentTa = h('textarea', 'usb-memo-textarea');
        contentTa.placeholder = '输入小剧场正文、剧情想法或灵感…';
        contentTa.value = isEdit ? existing.content : '';
        contentTa.addEventListener('keydown', (e) => e.stopPropagation());

        const pinRow = h('label', 'usb-memo-form-row');
        pinRow.style.cursor = 'pointer';
        pinRow.style.fontSize = '11.5px';
        pinRow.style.color = 'var(--dlb-ink-sub)';
        const pinCk = h('input');
        pinCk.type = 'checkbox';
        pinCk.checked = isEdit ? Boolean(existing.pinned) : false;
        pinRow.append(pinCk, h('span', '', '置顶显示'));

        form.append(titleIn, grpBox, charBox, contentTa, pinRow);

        const btns = h('div', 'dlb-pop-btns');
        if (isEdit) {
          const fsEditBtn = h('button', 'dlb-btn', '全屏编辑');
          fsEditBtn.type = 'button';
          fsEditBtn.addEventListener('click', () => {
            existing.title = titleIn.value.trim() || existing.title;
            existing.group = chosenGroup;
            existing.charName = charPicker.getValue();
            existing.content = contentTa.value;
            existing.pinned = pinCk.checked;
            closePopup();
            openMemoFullscreen(existing, 'edit');
          });
          btns.append(fsEditBtn);
        }

        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);

        const saveBtn = h('button', 'dlb-btn is-primary', '保存');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
          const rawTitle = titleIn.value.trim();
          const rawContent = contentTa.value;
          if (!rawTitle && !rawContent.trim()) {
            toast('标题和正文不能同时为空', 'warning');
            return;
          }
          const finalTitle = rawTitle || rawContent.trim().split(/\r?\n/)[0].slice(0, 28) || '未命名备忘';
          const finalGroup = chosenGroup || MSTATE.groups[0] || DEFAULT_GROUPS[0];
          const finalChar = charPicker.getValue();
          const now = Date.now();
          if (isEdit) {
            existing.title = finalTitle;
            existing.content = rawContent;
            existing.group = finalGroup;
            existing.charName = finalChar;
            existing.pinned = pinCk.checked;
            existing.updatedAt = now;
          } else {
            MSTATE.items.unshift({
              id: `memo_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              title: finalTitle,
              content: rawContent,
              group: finalGroup,
              charName: finalChar,
              pinned: pinCk.checked,
              createdAt: now,
              updatedAt: now,
            });
          }
          await saveStore();
          closePopup();
          renderAll();
          toast(isEdit ? '已保存修改' : '已新建备忘', 'success');
        });
        btns.append(cancelBtn, saveBtn);
        showPopup([titleEl, form, btns]);
      }

      function openDeleteMemoPopup(item) {
        const titleEl = h('div', 'dlb-pop-title', '删除备忘');
        const desc = h('div', 'dlb-pop-desc', `确定要删除「${item.title}」吗？删除后无法恢复。`);
        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);
        const delBtn = h('button', 'dlb-btn is-danger', '确认删除');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          MSTATE.items = MSTATE.items.filter((x) => x.id !== item.id);
          MSTATE.openIds.delete(item.id);
          await saveStore();
          closePopup();
          renderAll();
          toast('已删除备忘', 'info');
        });
        btns.append(cancelBtn, delBtn);
        showPopup([titleEl, desc, btns]);
      }

      // --- Groups Manager Popup (single-row add + ↑↓ reorder + hidden-scrollbar list) ---
      function openGroupsPopup() {
        const titleEl = h('div', 'dlb-pop-title', '分组管理');
        const wrap = h('div', 'usb-memo-form');

        const addRow = h('div', 'usb-memo-form-row');
        addRow.style.flexWrap = 'nowrap';
        const newGrpIn = h('input', 'dlb-input');
        newGrpIn.type = 'text';
        newGrpIn.style.flex = '1 1 auto';
        newGrpIn.style.minWidth = '0';
        newGrpIn.placeholder = '输入新分组名称…';
        newGrpIn.addEventListener('keydown', (e) => e.stopPropagation());
        const addGrpBtn = h('button', 'dlb-btn is-sm is-primary', '新建');
        addGrpBtn.type = 'button';
        addGrpBtn.style.flexShrink = '0';
        addRow.append(newGrpIn, addGrpBtn);

        const listEl = h('div', 'usb-memo-grp-list');

        const moveGroup = async (idx, dir) => {
          const nextIdx = idx + dir;
          if (idx < 0 || nextIdx < 0 || nextIdx >= MSTATE.groups.length) return;
          const tmp = MSTATE.groups[idx];
          MSTATE.groups[idx] = MSTATE.groups[nextIdx];
          MSTATE.groups[nextIdx] = tmp;
          await saveStore();
          redraw();
          renderFilterStrips();
        };

        const redraw = () => {
          listEl.textContent = '';
          MSTATE.groups.forEach((g, idx) => {
            const cnt = MSTATE.items.filter((it) => it.group === g).length;
            const row = h('div', 'usb-memo-grp-row');
            const nameSpan = h('span', '', `${g} (${cnt})`);
            nameSpan.style.fontSize = '12px';
            nameSpan.style.fontWeight = '600';
            nameSpan.style.color = 'var(--dlb-ink)';
            nameSpan.style.overflow = 'hidden';
            nameSpan.style.textOverflow = 'ellipsis';
            nameSpan.style.whiteSpace = 'nowrap';

            const acts = h('div', 'usb-memo-grp-acts');
            const upBtn = h('button', 'usb-memo-move-btn', '↑');
            upBtn.type = 'button';
            upBtn.title = '上移';
            upBtn.disabled = idx === 0;
            upBtn.addEventListener('click', () => moveGroup(idx, -1));

            const downBtn = h('button', 'usb-memo-move-btn', '↓');
            downBtn.type = 'button';
            downBtn.title = '下移';
            downBtn.disabled = idx === MSTATE.groups.length - 1;
            downBtn.addEventListener('click', () => moveGroup(idx, 1));

            const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
            delBtn.type = 'button';
            delBtn.disabled = MSTATE.groups.length <= 1;
            delBtn.addEventListener('click', async () => {
              if (MSTATE.groups.length <= 1) return;
              const fallback = MSTATE.groups.find((x) => x !== g) || DEFAULT_GROUPS[0];
              MSTATE.items.forEach((it) => {
                if (it.group === g) it.group = fallback;
              });
              MSTATE.groups.splice(idx, 1);
              if (MSTATE.groupFilter === g) MSTATE.groupFilter = 'ALL';
              await saveStore();
              redraw();
              renderAll();
              toast(`已删除分组「${g}」，原有条目已移至「${fallback}」`, 'info');
            });
            acts.append(upBtn, downBtn, delBtn);
            row.append(nameSpan, acts);
            listEl.append(row);
          });
        };

        addGrpBtn.addEventListener('click', async () => {
          const name = newGrpIn.value.trim();
          if (!name) return;
          if (MSTATE.groups.includes(name)) {
            toast('该分组已存在', 'warning');
            return;
          }
          MSTATE.groups.push(name);
          newGrpIn.value = '';
          await saveStore();
          redraw();
          renderAll();
          toast(`已新建分组「${name}」`, 'success');
        });

        redraw();
        wrap.append(addRow, listEl);

        const btns = h('div', 'dlb-pop-btns');
        const okBtn = h('button', 'dlb-btn is-primary', '完成');
        okBtn.type = 'button';
        okBtn.addEventListener('click', closePopup);
        btns.append(okBtn);
        showPopup([titleEl, wrap, btns]);
      }

      async function ensureLoadedAndRender() {
        if (!MSTATE.loaded) await loadStore();
        renderAll();
      }

      return {
        pane,
        onShow() {
          ensureLoadedAndRender();
        },
        onRefresh() {
          MSTATE.loaded = false;
          ensureLoadedAndRender();
          toast('已刷新小剧场备忘', 'info');
        },
        onThemeChanged() {
          const fsEl = doc.getElementById(FS_OVERLAY_ID);
          if (fsEl) syncOverlayThemeVars(fsEl);
          if (isTabActive('mod_memo')) renderAll();
        },
        onThemeStateChanged() {
          const fsEl = doc.getElementById(FS_OVERLAY_ID);
          if (fsEl) syncOverlayThemeVars(fsEl);
          if (isTabActive('mod_memo')) renderAll();
        },
        onDrawerClose() {
          closeFullscreenOverlay();
        },
        dispose() {
          closeFullscreenOverlay();
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('memoChars', null, null);
            registerStripPopover('memoGroups', null, null);
          }
          MSTATE.openIds.clear();
        },
      };
    },
  });
})();