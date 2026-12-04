// SidebarStudio 扩展模块 · 小剧场与备忘录 (Memo)
// 上传至 GitHub 仓库 modules/memo.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  const STORAGE_KEY = 'usb_ext_memo_v1';
  const DEFAULT_GROUPS = ['小剧场', '剧情想法', '设定灵感', '随手记'];

  host.registerModule({
    id: 'memo',
    tabId: 'mod_memo',
    label: 'Memo',
    zhLabel: '小剧场备忘',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast, IDB, ICONS, DRAWER_ID,
        showPopup, closePopup, downloadJsonFile, registerStyle,
        isTabActive: hostIsTabActive,
      } = api;

      const isTabActive = typeof hostIsTabActive === 'function' ? hostIsTabActive : () => true;

      const MEMO_CSS = `
#${DRAWER_ID} .usb-memo-top {
  display: flex !important;
  flex-direction: column !important;
  gap: 7px !important;
}
#${DRAWER_ID} .usb-memo-search-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-memo-search-row .dlb-input {
  flex: 1 1 auto !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-tool-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
}
#${DRAWER_ID} .usb-memo-strip {
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  overflow-x: auto !important;
  scrollbar-width: none !important;
  padding-bottom: 1px !important;
}
#${DRAWER_ID} .usb-memo-strip::-webkit-scrollbar {
  display: none !important;
}
#${DRAWER_ID} .usb-memo-chip {
  flex: 0 0 auto !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink-sub) !important;
  border-radius: 999px !important;
  padding: 3px 9px !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease !important;
}
#${DRAWER_ID} .usb-memo-chip.is-active {
  background: var(--dlb-accent) !important;
  border-color: var(--dlb-accent) !important;
  color: var(--dlb-accent-fg, #FFFFFF) !important;
}
#${DRAWER_ID} .usb-memo-chip.is-char {
  border-style: dashed !important;
}
#${DRAWER_ID} .usb-memo-chip.is-char.is-active {
  border-style: solid !important;
}
#${DRAWER_ID} .usb-memo-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
}
#${DRAWER_ID} .usb-memo-card {
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 10px !important;
  padding: 9px 10px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  content-visibility: auto !important;
  contain-intrinsic-size: auto 96px !important;
}
#${DRAWER_ID} .usb-memo-card.is-pinned {
  border-color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-memo-card-head {
  display: flex !important;
  align-items: flex-start !important;
  justify-content: space-between !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-memo-card-title {
  font-size: 12.5px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  line-height: 1.35 !important;
  word-break: break-word !important;
  flex: 1 1 auto !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-pin-tag {
  display: inline-block !important;
  margin-right: 4px !important;
  padding: 0 5px !important;
  border-radius: 4px !important;
  font-size: 9.5px !important;
  line-height: 15px !important;
  font-weight: 700 !important;
  color: var(--dlb-accent) !important;
  background: var(--dlb-accent-soft) !important;
  vertical-align: middle !important;
}
#${DRAWER_ID} .usb-memo-meta {
  display: flex !important;
  align-items: center !important;
  flex-wrap: wrap !important;
  gap: 5px !important;
}
#${DRAWER_ID} .usb-memo-tag {
  font-size: 10px !important;
  font-weight: 600 !important;
  padding: 1px 6px !important;
  border-radius: 5px !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  border: 1px solid var(--dlb-border) !important;
}
#${DRAWER_ID} .usb-memo-tag.is-char {
  color: var(--dlb-accent) !important;
  background: var(--dlb-accent-soft) !important;
  border-color: transparent !important;
}
#${DRAWER_ID} .usb-memo-time {
  font-size: 10px !important;
  color: var(--dlb-ink-muted) !important;
  margin-left: auto !important;
}
#${DRAWER_ID} .usb-memo-body {
  font-size: 12px !important;
  line-height: 1.55 !important;
  color: var(--dlb-ink-sub) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  cursor: pointer !important;
  background: var(--dlb-surface) !important;
  border-radius: 7px !important;
  padding: 7px 8px !important;
}
#${DRAWER_ID} .usb-memo-body.is-clamped {
  display: -webkit-box !important;
  -webkit-line-clamp: 4 !important;
  -webkit-box-orient: vertical !important;
  overflow: hidden !important;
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
  gap: 8px !important;
  width: 100% !important;
}
#${DRAWER_ID} .usb-memo-form-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-memo-form-row > * {
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-memo-textarea {
  width: 100% !important;
  min-height: 160px !important;
  max-height: 46vh !important;
  resize: vertical !important;
  padding: 8px 10px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 12.5px !important;
  line-height: 1.55 !important;
  outline: none !important;
  box-sizing: border-box !important;
}
#${DRAWER_ID} .usb-memo-textarea:focus {
  border-color: var(--dlb-accent) !important;
  background: var(--dlb-card) !important;
}
#${DRAWER_ID} .usb-memo-select {
  flex: 1 1 auto !important;
  height: 30px !important;
  border-radius: 7px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  font-size: 11.5px !important;
  padding: 0 7px !important;
  outline: none !important;
}
#${DRAWER_ID} .usb-memo-grp-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  padding: 6px 8px !important;
  border-radius: 8px !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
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
        expandedIds: new Set(),
      };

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
          if (IDB && typeof IDB.get === 'function') {
            raw = await IDB.get(STORAGE_KEY);
          }
        } catch (_) {}
        if (!raw) {
          try {
            raw = JSON.parse(win.localStorage.getItem(STORAGE_KEY) || 'null');
          } catch (_) {}
        }
        const norm = normalizeStore(raw);
        MSTATE.groups = norm.groups;
        MSTATE.items = norm.items;
        MSTATE.loaded = true;
      }

      async function saveStore() {
        const payload = {
          groups: MSTATE.groups,
          items: MSTATE.items,
        };
        let savedIdb = false;
        try {
          if (IDB && typeof IDB.set === 'function') {
            await IDB.set(STORAGE_KEY, payload);
            savedIdb = true;
          }
        } catch (_) {}
        if (!savedIdb) {
          try {
            win.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
          } catch (_) {}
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
              () => toast('已一键复制文本', 'success'),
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
          toast(ok ? '已一键复制文本' : '复制失败，请长按文本手动复制', ok ? 'success' : 'warning');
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

      const pane = h('div', 'dlb-pane');

      const topCard = h('div', 'dlb-card usb-memo-top');
      const searchRow = h('div', 'usb-memo-search-row');
      const searchIn = h('input', 'dlb-input');
      searchIn.type = 'search';
      searchIn.placeholder = '搜索标题、小剧场正文、分组或角色…';
      searchIn.addEventListener('keydown', (e) => e.stopPropagation());
      searchIn.addEventListener('input', () => {
        MSTATE.search = searchIn.value;
        renderMemoList();
      });

      const addBtn = h('button', 'dlb-btn is-sm is-primary');
      addBtn.type = 'button';
      addBtn.innerHTML = `${ICONS.plus || '+'}<span>记一条</span>`;
      addBtn.addEventListener('click', () => openMemoEditorPopup(null));
      searchRow.append(searchIn, addBtn);

      const toolRow = h('div', 'usb-memo-tool-row');
      const countLbl = h('span', 'dlb-pill', '共 0 条');
      const toolBtns = h('div', 'dlb-btn-row');
      toolBtns.style.width = 'auto';

      const grpMgrBtn = h('button', 'dlb-btn is-sm', '分组管理');
      grpMgrBtn.type = 'button';
      grpMgrBtn.addEventListener('click', () => openGroupsPopup());

      const expBtn = h('button', 'dlb-btn is-sm', '导出');
      expBtn.type = 'button';
      expBtn.title = '导出所有小剧场与备忘为 JSON';
      expBtn.addEventListener('click', () => {
        if (!MSTATE.items.length) {
          toast('暂无可导出的备忘记录', 'warning');
          return;
        }
        downloadJsonFile(
          {
            type: 'usb-memo-backup',
            version: '1.0',
            exportedAt: new Date().toISOString(),
            groups: MSTATE.groups,
            items: MSTATE.items,
          },
          `侧边栏小剧场备忘备份_${new Date().toISOString().slice(0, 10)}.json`
        );
        toast(`已导出 ${MSTATE.items.length} 条备忘`, 'success');
      });

      const impBtn = h('button', 'dlb-btn is-sm', '导入');
      impBtn.type = 'button';
      impBtn.title = '从 JSON 备份导入合并备忘';
      impBtn.addEventListener('click', () => {
        importInput.value = '';
        importInput.click();
      });

      toolBtns.append(grpMgrBtn, expBtn, impBtn);
      toolRow.append(countLbl, toolBtns);

      const charStrip = h('div', 'usb-memo-strip');
      const groupStrip = h('div', 'usb-memo-strip');
      topCard.append(searchRow, toolRow, charStrip, groupStrip);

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
            toast(`已导入 ${added} 条新备忘（重复项已自动跳过）`, 'success');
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
          if (it.charName) {
            charCounts.set(it.charName, (charCounts.get(it.charName) || 0) + 1);
          } else {
            generalCount++;
          }
        });

        const charOptions = [
          { id: 'ALL', label: `全部角色 (${MSTATE.items.length})` },
        ];
        if (curChar) {
          charOptions.push({ id: `CHAR:${curChar}`, label: `当前 · ${curChar} (${charCounts.get(curChar) || 0})` });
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
          const b = h('button', 'usb-memo-chip is-char' + (MSTATE.charFilter === opt.id ? ' is-active' : ''), opt.label);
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
          { id: 'ALL', label: `全部分组 (${MSTATE.items.length})` },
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
          : `显示 ${filtered.length} / ${MSTATE.items.length} 条`;

        listBox.textContent = '';
        if (!filtered.length) {
          listBox.append(
            h(
              'div',
              'dlb-empty',
              MSTATE.items.length
                ? '当前筛选条件下没有记录，试试切换分组或清空搜索词'
                : '还没有备忘或小剧场，点右上角「记一条」随时记录灵感'
            )
          );
          return;
        }

        const frag = doc.createDocumentFragment();
        filtered.forEach((it) => {
          const card = h('div', 'usb-memo-card' + (it.pinned ? ' is-pinned' : ''));
          const head = h('div', 'usb-memo-card-head');
          const titleEl = h('div', 'usb-memo-card-title');
          if (it.pinned) {
            titleEl.append(h('span', 'usb-memo-pin-tag', '置顶'));
          }
          titleEl.append(doc.createTextNode ? doc.createTextNode(it.title) : h('span', '', it.title));
          head.append(titleEl);

          const meta = h('div', 'usb-memo-meta');
          meta.append(h('span', 'usb-memo-tag', it.group));
          if (it.charName) {
            meta.append(h('span', 'usb-memo-tag is-char', `角色 · ${it.charName}`));
          }
          meta.append(h('span', 'usb-memo-time', fmtDateShort(it.updatedAt)));

          const isExpanded = MSTATE.expandedIds.has(it.id);
          const bodyEl = h('div', 'usb-memo-body' + (isExpanded ? '' : ' is-clamped'), it.content || '（无正文）');
          bodyEl.title = isExpanded ? '点击收起' : '点击展开全文';
          bodyEl.addEventListener('click', () => {
            if (MSTATE.expandedIds.has(it.id)) MSTATE.expandedIds.delete(it.id);
            else MSTATE.expandedIds.add(it.id);
            bodyEl.classList.toggle('is-clamped', !MSTATE.expandedIds.has(it.id));
          });

          const acts = h('div', 'usb-memo-acts');
          const copyBtn = h('button', 'dlb-btn is-sm is-primary');
          copyBtn.type = 'button';
          copyBtn.innerHTML = `${ICONS.copy || ''}<span>复制</span>`;
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyTextSafe(it.content || it.title);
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

          acts.append(copyBtn, pinBtn, editBtn, delBtn);
          card.append(head, meta, bodyEl, acts);
          frag.append(card);
        });
        listBox.append(frag);
      }

      function renderAll() {
        renderFilterStrips();
        renderMemoList();
      }

      function openMemoEditorPopup(existing) {
        const isEdit = Boolean(existing);
        const curChar = getCurrentCharName();
        const titleEl = h('div', 'dlb-pop-title', isEdit ? '编辑备忘 / 小剧场' : '新建备忘 / 小剧场');

        const form = h('div', 'usb-memo-form');

        const titleIn = h('input', 'dlb-input');
        titleIn.type = 'text';
        titleIn.placeholder = '标题（留空则自动取正文第一行）';
        titleIn.value = isEdit ? existing.title : '';
        titleIn.addEventListener('keydown', (e) => e.stopPropagation());

        const row1 = h('div', 'usb-memo-form-row');
        const grpSel = h('select', 'usb-memo-select');
        const defaultGrp = isEdit
          ? existing.group
          : (MSTATE.groupFilter !== 'ALL' ? MSTATE.groupFilter : (MSTATE.groups[0] || DEFAULT_GROUPS[0]));
        MSTATE.groups.forEach((g) => {
          const opt = h('option', '', g);
          opt.value = g;
          if (g === defaultGrp) opt.selected = true;
          grpSel.append(opt);
        });

        const charIn = h('input', 'dlb-input');
        charIn.type = 'text';
        charIn.style.flex = '1 1 auto';
        charIn.placeholder = '关联角色（留空=通用）';
        const defaultChar = isEdit
          ? existing.charName
          : (MSTATE.charFilter.startsWith('CHAR:') ? MSTATE.charFilter.slice(5) : (MSTATE.charFilter === 'GENERAL' ? '' : curChar));
        charIn.value = defaultChar || '';
        charIn.addEventListener('keydown', (e) => e.stopPropagation());
        row1.append(grpSel, charIn);

        const rowCharQuick = h('div', 'usb-memo-form-row');
        if (curChar) {
          const bindCurBtn = h('button', 'dlb-btn is-sm', `填当前角色：${curChar}`);
          bindCurBtn.type = 'button';
          bindCurBtn.addEventListener('click', () => { charIn.value = curChar; });
          rowCharQuick.append(bindCurBtn);
        }
        const clearCharBtn = h('button', 'dlb-btn is-sm', '设为通用');
        clearCharBtn.type = 'button';
        clearCharBtn.addEventListener('click', () => { charIn.value = ''; });
        rowCharQuick.append(clearCharBtn);

        const knownChars = getKnownCharNames();
        if (knownChars.length > 0) {
          const pickCharSel = h('select', 'usb-memo-select');
          const ph = h('option', '', '选已有角色…');
          ph.value = '';
          pickCharSel.append(ph);
          knownChars.forEach((cn) => {
            const opt = h('option', '', cn);
            opt.value = cn;
            pickCharSel.append(opt);
          });
          pickCharSel.addEventListener('change', () => {
            if (pickCharSel.value) charIn.value = pickCharSel.value;
            pickCharSel.value = '';
          });
          rowCharQuick.append(pickCharSel);
        }

        const contentTa = h('textarea', 'usb-memo-textarea');
        contentTa.placeholder = '在这里输入小剧场文本、剧情灵感、设定备忘…';
        contentTa.value = isEdit ? existing.content : '';
        contentTa.addEventListener('keydown', (e) => e.stopPropagation());

        const pinRow = h('label', 'usb-memo-form-row');
        pinRow.style.cursor = 'pointer';
        pinRow.style.fontSize = '11.5px';
        pinRow.style.color = 'var(--dlb-ink-sub)';
        const pinCk = h('input');
        pinCk.type = 'checkbox';
        pinCk.checked = isEdit ? Boolean(existing.pinned) : false;
        pinRow.append(pinCk, h('span', '', '置顶显示这条记录'));

        form.append(titleIn, row1, rowCharQuick, contentTa, pinRow);

        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);

        const saveBtn = h('button', 'dlb-btn is-primary', isEdit ? '保存修改' : '保存');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
          const rawTitle = titleIn.value.trim();
          const rawContent = contentTa.value;
          if (!rawTitle && !rawContent.trim()) {
            toast('标题和正文不能同时为空', 'warning');
            return;
          }
          const finalTitle = rawTitle || rawContent.trim().split(/\r?\n/)[0].slice(0, 28) || '未命名备忘';
          const finalGroup = grpSel.value || MSTATE.groups[0] || DEFAULT_GROUPS[0];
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
          toast(isEdit ? '已保存修改' : '已添加备忘', 'success');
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
          MSTATE.expandedIds.delete(item.id);
          await saveStore();
          closePopup();
          renderAll();
          toast('已删除备忘', 'info');
        });
        btns.append(cancelBtn, delBtn);
        showPopup([titleEl, desc, btns]);
      }

      function openGroupsPopup() {
        const titleEl = h('div', 'dlb-pop-title', '备忘录分组管理');
        const wrap = h('div', 'usb-memo-form');

        const addRow = h('div', 'usb-memo-form-row');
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

            const acts = h('div', 'dlb-btn-row');
            acts.style.width = 'auto';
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
            acts.append(delBtn);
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
        if (!MSTATE.loaded) {
          await loadStore();
        }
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
        dispose() {
          MSTATE.expandedIds.clear();
        },
      };
    },
  });
})();
