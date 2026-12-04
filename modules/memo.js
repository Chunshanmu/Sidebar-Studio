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
    version: '1.1',
    mount(api) {
      const {
        h, doc, win, ctx, toast, IDB, ICONS, DRAWER_ID,
        showPopup, closePopup, downloadJsonFile, registerStyle,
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
  gap: 10px !important;
}
#${DRAWER_ID} .usb-memo-ghost-link {
  border: none !important;
  background: transparent !important;
  padding: 2px 2px !important;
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
  gap: 5px !important;
  padding-top: 6px !important;
  border-top: 1px solid var(--dlb-divider) !important;
}
#${DRAWER_ID} .usb-memo-strip {
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  overflow-x: auto !important;
  scrollbar-width: none !important;
}
#${DRAWER_ID} .usb-memo-strip::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-chip {
  flex: 0 0 auto !important;
  border: 1px solid transparent !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  border-radius: 7px !important;
  padding: 3px 9px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-chip:hover {
  background: var(--dlb-surface-hover) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-memo-chip.is-active {
  background: var(--dlb-card) !important;
  border-color: var(--dlb-border-strong) !important;
  color: var(--dlb-ink) !important;
  font-weight: 700 !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05) !important;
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
  transition: border-color 0.15s ease, box-shadow 0.15s ease !important;
  content-visibility: auto !important;
  contain-intrinsic-size: auto 62px !important;
}
#${DRAWER_ID} .usb-memo-item.is-open {
  border-color: var(--dlb-border-strong) !important;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.04) !important;
}
#${DRAWER_ID} .usb-memo-item.is-pinned {
  border-left: 3px solid var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-memo-row-hdr {
  width: 100% !important;
  border: none !important;
  background: transparent !important;
  padding: 9px 11px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  cursor: pointer !important;
  text-align: left !important;
  font-family: var(--dlb-sans) !important;
  transition: background-color 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-row-hdr:hover {
  background: var(--dlb-surface) !important;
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
  line-height: 16px !important;
  padding: 0 6px !important;
  border-radius: 5px !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  border: 1px solid var(--dlb-border) !important;
}
#${DRAWER_ID} .usb-memo-pin-dot {
  flex-shrink: 0 !important;
  font-size: 9.5px !important;
  font-weight: 700 !important;
  line-height: 16px !important;
  padding: 0 5px !important;
  border-radius: 4px !important;
  background: var(--dlb-accent-soft) !important;
  color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-memo-title {
  font-size: 12.5px !important;
  font-weight: 650 !important;
  color: var(--dlb-ink) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-row-sub {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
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
  margin-top: 8px !important;
  max-height: 185px !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 8px !important;
  padding: 9px 10px !important;
  font-size: 12px !important;
  line-height: 1.62 !important;
  color: var(--dlb-ink) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
#${DRAWER_ID} .usb-memo-acts {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 5px !important;
  flex-wrap: wrap !important;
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
  margin-bottom: 3px !important;
}
#${DRAWER_ID} .usb-memo-pill-pick {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 5px !important;
}
#${DRAWER_ID} .usb-memo-pick-btn {
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  border-radius: 7px !important;
  padding: 4px 10px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  transition: all 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-pick-btn.is-active {
  background: var(--dlb-accent) !important;
  border-color: var(--dlb-accent) !important;
  color: var(--dlb-accent-fg, #FFFFFF) !important;
  font-weight: 600 !important;
}
#${DRAWER_ID} .usb-memo-form-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
}
#${DRAWER_ID} .usb-memo-textarea {
  width: 100% !important;
  min-height: 150px !important;
  max-height: 40vh !important;
  resize: vertical !important;
  padding: 9px 10px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 12.5px !important;
  line-height: 1.6 !important;
  outline: none !important;
  box-sizing: border-box !important;
}
#${DRAWER_ID} .usb-memo-textarea:focus {
  border-color: var(--dlb-accent) !important;
  background: var(--dlb-card) !important;
}
#${DRAWER_ID} .usb-memo-grp-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  padding: 6px 9px !important;
  border-radius: 8px !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
}

#${FS_OVERLAY_ID} {
  position: fixed !important;
  inset: 0 !important;
  z-index: 10040 !important;
  background: var(--theme-bg, #F6F5F1) !important;
  color: var(--theme-text-main, #22211E) !important;
  display: flex !important;
  flex-direction: column !important;
  font-family: var(--uiFont, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif) !important;
  padding-top: env(safe-area-inset-top, 0px) !important;
  padding-bottom: env(safe-area-inset-bottom, 0px) !important;
  box-sizing: border-box !important;
}
#${FS_OVERLAY_ID} * {
  box-sizing: border-box !important;
}
#${FS_OVERLAY_ID} .usb-mfs-bar {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding: 10px 14px !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  border-bottom: 1px solid var(--theme-border, #E5E2D9) !important;
  flex-shrink: 0 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-bar-left,
#${FS_OVERLAY_ID} .usb-mfs-bar-right {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-bar-title {
  font-size: 13.5px !important;
  font-weight: 700 !important;
  color: var(--theme-text-main, #22211E) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#${FS_OVERLAY_ID} .usb-mfs-btn {
  height: 30px !important;
  padding: 0 11px !important;
  border-radius: 8px !important;
  border: 1px solid var(--theme-border-strong, #D4D0C5) !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  color: var(--theme-text-main, #22211E) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
}
#${FS_OVERLAY_ID} .usb-mfs-btn.is-primary {
  background: var(--theme-accent, #2C2A26) !important;
  border-color: var(--theme-accent, #2C2A26) !important;
  color: var(--theme-accent-fg, #FFFFFF) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-body {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  overflow-y: auto !important;
  -webkit-overflow-scrolling: touch !important;
  padding: 14px 16px 24px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  max-width: 780px !important;
  width: 100% !important;
  margin: 0 auto !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-title {
  font-size: 18px !important;
  font-weight: 700 !important;
  line-height: 1.35 !important;
  color: var(--theme-text-main, #22211E) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-meta {
  display: flex !important;
  align-items: center !important;
  flex-wrap: wrap !important;
  gap: 8px !important;
  font-size: 11.5px !important;
  color: var(--theme-text-muted, #8C8981) !important;
  padding-bottom: 10px !important;
  border-bottom: 1px solid var(--theme-border, #E5E2D9) !important;
}
#${FS_OVERLAY_ID} .usb-mfs-read-text {
  font-size: 14.5px !important;
  line-height: 1.8 !important;
  color: var(--theme-text-main, #22211E) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  user-select: text !important;
  -webkit-user-select: text !important;
}
#${FS_OVERLAY_ID} .usb-mfs-input {
  width: 100% !important;
  height: 36px !important;
  padding: 0 11px !important;
  border-radius: 9px !important;
  border: 1px solid var(--theme-border-strong, #D4D0C5) !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  color: var(--theme-text-main, #22211E) !important;
  font-size: 13.5px !important;
  font-weight: 600 !important;
  outline: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-ta {
  flex: 1 1 auto !important;
  min-height: 55vh !important;
  width: 100% !important;
  padding: 12px 13px !important;
  border-radius: 10px !important;
  border: 1px solid var(--theme-border-strong, #D4D0C5) !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  color: var(--theme-text-main, #22211E) !important;
  font-family: inherit !important;
  font-size: 14px !important;
  line-height: 1.75 !important;
  resize: none !important;
  outline: none !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pills {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pill {
  border: 1px solid var(--theme-border, #E5E2D9) !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  color: var(--theme-text-sub, #54524C) !important;
  border-radius: 7px !important;
  padding: 4px 10px !important;
  font-size: 11.5px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
}
#${FS_OVERLAY_ID} .usb-mfs-pill.is-active {
  background: var(--theme-accent, #2C2A26) !important;
  border-color: var(--theme-accent, #2C2A26) !important;
  color: var(--theme-accent-fg, #FFFFFF) !important;
  font-weight: 600 !important;
}
#${FS_OVERLAY_ID} .usb-mfs-foot {
  font-size: 11px !important;
  color: var(--theme-text-muted, #8C8981) !important;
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

      function getKnownCharNames() {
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
        return Array.from(set);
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
            version: '1.1',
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

      const filtersWrap = h('div', 'usb-memo-filters');
      const charStrip = h('div', 'usb-memo-strip');
      const groupStrip = h('div', 'usb-memo-strip');
      filtersWrap.append(charStrip, groupStrip);

      topCard.append(searchRow, subBar, filtersWrap);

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

        const charOptions = [{ id: 'ALL', label: `全部角色` }];
        if (curChar) {
          charOptions.push({ id: `CHAR:${curChar}`, label: `${curChar} (${charCounts.get(curChar) || 0})` });
        }
        charOptions.push({ id: 'GENERAL', label: `通用 (${generalCount})` });
        Array.from(charCounts.keys()).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')).forEach((cn) => {
          if (cn === curChar) return;
          charOptions.push({ id: `CHAR:${cn}`, label: `${cn} (${charCounts.get(cn)})` });
        });

        if (MSTATE.charFilter !== 'ALL' && MSTATE.charFilter !== 'GENERAL' && !charOptions.some((o) => o.id === MSTATE.charFilter)) {
          MSTATE.charFilter = 'ALL';
        }

        charOptions.forEach((opt) => {
          const b = h('button', 'usb-memo-chip' + (MSTATE.charFilter === opt.id ? ' is-active' : ''), opt.label);
          b.type = 'button';
          b.addEventListener('click', () => {
            MSTATE.charFilter = opt.id;
            renderFilterStrips();
            renderMemoList();
          });
          charStrip.append(b);
        });

        groupStrip.textContent = '';
        const grpCounts = new Map();
        MSTATE.items.forEach((it) => {
          grpCounts.set(it.group, (grpCounts.get(it.group) || 0) + 1);
        });

        const grpOptions = [
          { id: 'ALL', label: `全部分组` },
          ...MSTATE.groups.map((g) => ({ id: g, label: `${g} (${grpCounts.get(g) || 0})` })),
        ];
        if (MSTATE.groupFilter !== 'ALL' && !MSTATE.groups.includes(MSTATE.groupFilter)) {
          MSTATE.groupFilter = 'ALL';
        }

        grpOptions.forEach((opt) => {
          const b = h('button', 'usb-memo-chip' + (MSTATE.groupFilter === opt.id ? ' is-active' : ''), opt.label);
          b.type = 'button';
          b.addEventListener('click', () => {
            MSTATE.groupFilter = opt.id;
            renderFilterStrips();
            renderMemoList();
          });
          groupStrip.append(b);
        });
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
          const itemEl = h('div', 'usb-memo-item' + (it.pinned ? ' is-pinned' : '') + (isOpen ? ' is-open' : ''));

          const hdrBtn = h('button', 'usb-memo-row-hdr');
          hdrBtn.type = 'button';

          const mainCol = h('div', 'usb-memo-row-main');
          const topLine = h('div', 'usb-memo-row-top');
          if (it.pinned) topLine.append(h('span', 'usb-memo-pin-dot', '顶'));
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
          const chev = h('span', 'usb-memo-chev', '▾');
          hdrBtn.append(mainCol, chev);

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

      // --- Fullscreen Read & Edit Overlay ---
      function openMemoFullscreen(item, initialMode = 'read') {
        closeFullscreenOverlay();
        let mode = initialMode === 'edit' ? 'edit' : 'read';
        let selectedGrp = item.group || MSTATE.groups[0] || DEFAULT_GROUPS[0];

        const overlay = h('div');
        overlay.id = FS_OVERLAY_ID;

        const bar = h('div', 'usb-mfs-bar');
        const barLeft = h('div', 'usb-mfs-bar-left');
        const barRight = h('div', 'usb-mfs-bar-right');
        const body = h('div', 'usb-mfs-body');
        bar.append(barLeft, barRight);
        overlay.append(bar, body);

        const renderFs = () => {
          barLeft.textContent = '';
          barRight.textContent = '';
          body.textContent = '';

          const backBtn = h('button', 'usb-mfs-btn', '← 返回');
          backBtn.type = 'button';
          backBtn.addEventListener('click', closeFullscreenOverlay);
          barLeft.append(backBtn, h('span', 'usb-mfs-bar-title', mode === 'edit' ? '全屏编辑' : '全屏阅读'));

          if (mode === 'read') {
            const cpBtn = h('button', 'usb-mfs-btn', '复制');
            cpBtn.type = 'button';
            cpBtn.addEventListener('click', () => copyTextSafe(item.content || item.title));

            const toEditBtn = h('button', 'usb-mfs-btn is-primary', '编辑');
            toEditBtn.type = 'button';
            toEditBtn.addEventListener('click', () => {
              mode = 'edit';
              renderFs();
            });
            barRight.append(cpBtn, toEditBtn);

            body.append(h('div', 'usb-mfs-read-title', item.title));
            const meta = h('div', 'usb-mfs-read-meta');
            meta.append(h('span', '', `分类：${item.group}`));
            if (item.charName) meta.append(h('span', '', `· 角色：${item.charName}`));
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

            const charIn = h('input', 'usb-mfs-input');
            charIn.type = 'text';
            charIn.placeholder = '关联角色（留空=通用）';
            charIn.value = item.charName || '';
            charIn.style.height = '32px';
            charIn.style.fontSize = '12.5px';
            charIn.style.fontWeight = '500';
            charIn.addEventListener('keydown', (e) => e.stopPropagation());

            const ta = h('textarea', 'usb-mfs-ta');
            ta.placeholder = '在这里输入完整小剧场或备忘内容…';
            ta.value = item.content || '';
            ta.addEventListener('keydown', (e) => e.stopPropagation());

            const foot = h('div', 'usb-mfs-foot', `字数：${(ta.value || '').length}`);
            ta.addEventListener('input', () => {
              foot.textContent = `字数：${(ta.value || '').length}`;
            });

            const readBtn = h('button', 'usb-mfs-btn', '预览');
            readBtn.type = 'button';
            readBtn.addEventListener('click', () => {
              mode = 'read';
              renderFs();
            });

            const saveBtn = h('button', 'usb-mfs-btn is-primary', '保存');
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
              item.charName = charIn.value.trim();
              item.content = rawContent;
              item.updatedAt = Date.now();
              await saveStore();
              renderAll();
              toast('已保存修改', 'success');
              mode = 'read';
              renderFs();
            });

            barRight.append(readBtn, saveBtn);
            body.append(titleIn, grpPills, charIn, ta, foot);
          }
        };

        renderFs();
        doc.body.append(overlay);
      }

      // --- Popup Quick Editor (with clean pill group selector, no cramped native <select>!) ---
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

        // Group chip selector (clean wrap, never squished on mobile)
        const grpBox = h('div');
        grpBox.append(h('div', 'usb-memo-field-lbl', '分类'));
        const grpPick = h('div', 'usb-memo-pill-pick');
        let chosenGroup = isEdit
          ? existing.group
          : (MSTATE.groupFilter !== 'ALL' ? MSTATE.groupFilter : (MSTATE.groups[0] || DEFAULT_GROUPS[0]));

        const renderGrpPick = () => {
          grpPick.textContent = '';
          MSTATE.groups.forEach((g) => {
            const b = h('button', 'usb-memo-pick-btn' + (chosenGroup === g ? ' is-active' : ''), g);
            b.type = 'button';
            b.addEventListener('click', () => {
              chosenGroup = g;
              renderGrpPick();
            });
            grpPick.append(b);
          });
        };
        renderGrpPick();
        grpBox.append(grpPick);

        // Character input + quick chips
        const charBox = h('div');
        charBox.append(h('div', 'usb-memo-field-lbl', '关联角色（留空为通用）'));
        const charIn = h('input', 'dlb-input');
        charIn.type = 'text';
        charIn.style.width = '100%';
        charIn.style.marginBottom = '5px';
        charIn.placeholder = '输入角色名，或点下方快捷填入';
        const defaultChar = isEdit
          ? existing.charName
          : (MSTATE.charFilter.startsWith('CHAR:') ? MSTATE.charFilter.slice(5) : (MSTATE.charFilter === 'GENERAL' ? '' : curChar));
        charIn.value = defaultChar || '';
        charIn.addEventListener('keydown', (e) => e.stopPropagation());

        const charQuickRow = h('div', 'usb-memo-form-row');
        if (curChar) {
          const bindCurBtn = h('button', 'dlb-btn is-sm', `当前 · ${curChar}`);
          bindCurBtn.type = 'button';
          bindCurBtn.addEventListener('click', () => { charIn.value = curChar; });
          charQuickRow.append(bindCurBtn);
        }
        const clearCharBtn = h('button', 'dlb-btn is-sm', '设为通用');
        clearCharBtn.type = 'button';
        clearCharBtn.addEventListener('click', () => { charIn.value = ''; });
        charQuickRow.append(clearCharBtn);

        const knownChars = getKnownCharNames().filter((cn) => cn !== curChar).slice(0, 6);
        knownChars.forEach((cn) => {
          const cb = h('button', 'dlb-btn is-sm', cn);
          cb.type = 'button';
          cb.addEventListener('click', () => { charIn.value = cn; });
          charQuickRow.append(cb);
        });
        charBox.append(charIn, charQuickRow);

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
            existing.charName = charIn.value.trim();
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
          const finalChar = charIn.value.trim();
          const now = Date.now();
          if (isEdit) {
            existing.title = finalTitle;
            existing.content = rawContent;
            existing.group = finalGroup;
            existing.charName = finalChar;
            existing.pinned = pinCk.checked;
            existing.updatedAt = now;
          } else {
            const newItem = {
              id: `memo_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              title: finalTitle,
              content: rawContent,
              group: finalGroup,
              charName: finalChar,
              pinned: pinCk.checked,
              createdAt: now,
              updatedAt: now,
            };
            MSTATE.items.unshift(newItem);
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

      function openGroupsPopup() {
        const titleEl = h('div', 'dlb-pop-title', '分组管理');
        const wrap = h('div', 'usb-memo-form');

        const addRow = h('div', 'usb-memo-form-row');
        addRow.style.flexWrap = 'nowrap';
        const newGrpIn = h('input', 'dlb-input');
        newGrpIn.type = 'text';
        newGrpIn.style.flex = '1 1 auto';
        newGrpIn.placeholder = '输入新分组名称…';
        newGrpIn.addEventListener('keydown', (e) => e.stopPropagation());
        const addGrpBtn = h('button', 'dlb-btn is-sm is-primary', '新建');
        addGrpBtn.type = 'button';
        addRow.append(newGrpIn, addGrpBtn);

        const listEl = h('div', 'usb-memo-form');

        const redraw = () => {
          listEl.textContent = '';
          MSTATE.groups.forEach((g, idx) => {
            const cnt = MSTATE.items.filter((it) => it.group === g).length;
            const row = h('div', 'usb-memo-grp-row');
            const nameSpan = h('span', '', `${g} (${cnt})`);
            nameSpan.style.fontSize = '12px';
            nameSpan.style.fontWeight = '600';
            nameSpan.style.color = 'var(--dlb-ink)';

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
            row.append(nameSpan, delBtn);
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
          if (isTabActive('mod_memo')) renderAll();
        },
        onThemeStateChanged() {
          if (isTabActive('mod_memo')) renderAll();
        },
        onDrawerClose() {
          closeFullscreenOverlay();
        },
        dispose() {
          closeFullscreenOverlay();
          MSTATE.openIds.clear();
        },
      };
    },
  });
})();