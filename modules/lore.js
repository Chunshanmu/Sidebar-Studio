// SidebarStudio 扩展模块 · 世界书 (Lore)
// 上传至 GitHub 仓库 modules/lore.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'lore',
    tabId: 'lore',
    label: 'Lore',
    zhLabel: '世界书',
    version: '1.2',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS, DRAWER_ID,
        showPopup, closePopup, estimateLoreTokens,
        createCustomSelect, startListDragSession,
      } = api;

      const M_STATE = {
        loreBooks: [],
        loreBookName: '',
        loreEntries: [],
        loreDirty: false,
        loreSearch: '',
        loreFilter: 'all',
        loreSortMode: false,
        loreAllExpanded: false,
        loreReplaceOpen: false,
        loreMatchRefs: [],
        loreMatchIdx: 0,
      };
      const M_UI = {};

  const LORE_POSITIONS = [
    { value: 'before_character_definition', label: '角色定义之前' },
    { value: 'after_character_definition', label: '角色定义之后' },
    { value: 'before_example_messages', label: '示例消息之前 (↑EM)' },
    { value: 'after_example_messages', label: '示例消息之后 (↓EM)' },
    { value: 'before_author_note', label: '作者注释之前' },
    { value: 'after_author_note', label: '作者注释之后' },
    { value: 'at_depth_as_system', label: '@D [系统]指定深度' },
    { value: 'at_depth_as_user', label: '@D [用户]指定深度' },
    { value: 'at_depth_as_assistant', label: '@D [AI]指定深度' },
    { value: 'outlet', label: 'Outlet' },
  ];
  const LORE_STRATEGIES = [
    { value: 'constant', label: '常驻 (Constant)' },
    { value: 'selective', label: '条件激活 (Selective)' },
    { value: 'vectorized', label: '向量化 (Vectorized)' },
  ];

  const calcLoreTokens = typeof estimateLoreTokens === 'function'
    ? estimateLoreTokens
    : function fallbackEstimateLoreTokens(text) {
        if (!text) return 0;
        const str = String(text);
        if (!str.trim()) return 0;
        let cjk = 0;
        for (const ch of str) {
          const code = ch.charCodeAt(0);
          if ((code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3400 && code <= 0x4DBF)) cjk++;
        }
        const rest = Math.ceil((str.length - cjk) / 3.8);
        return Math.max(1, Math.round(cjk * 1.15) + rest);
      };

  function resolveLoreApi(fnName) {
    if (api && typeof api.hasScriptApi === 'function' && typeof api.callScriptApi === 'function') {
      try {
        if (api.hasScriptApi(fnName)) return (...args) => api.callScriptApi(fnName, ...args);
      } catch (_) {}
    }
    if (typeof window[fnName] === 'function') return window[fnName].bind(window);
    if (window.TavernHelper && typeof window.TavernHelper[fnName] === 'function') {
      return window.TavernHelper[fnName].bind(window.TavernHelper);
    }
    if (win && win.TavernHelper && typeof win.TavernHelper[fnName] === 'function') {
      return win.TavernHelper[fnName].bind(win.TavernHelper);
    }
    if (win && typeof win[fnName] === 'function') return win[fnName].bind(win);
    try {
      if (window.parent && window.parent.TavernHelper && typeof window.parent.TavernHelper[fnName] === 'function') {
        return window.parent.TavernHelper[fnName].bind(window.parent.TavernHelper);
      }
      if (window.parent && typeof window.parent[fnName] === 'function') {
        return window.parent[fnName].bind(window.parent);
      }
    } catch (_) {}
    return null;
  }
  function callLoreApi(fnName, ...args) {
    const fn = resolveLoreApi(fnName);
    if (fn) return fn(...args);
    throw new Error(`未找到酒馆助手世界书 API: ${fnName}`);
  }
  function hasLoreApi(fnName) {
    return Boolean(resolveLoreApi(fnName));
  }
  function isLoreDepthPos(v) {
    return v === 'at_depth_as_system' || v === 'at_depth_as_user' || v === 'at_depth_as_assistant' || v === 'at_depth';
  }

  function reindexLoreUids() {
    M_STATE.loreEntries.forEach((e, i) => { e.uid = i; });
  }
  function syncLoreStatusBar() {
    if (!M_UI.loreStatus || !M_UI.loreSaveBtn) return;
    M_UI.loreSaveBtn.disabled = !M_STATE.loreBookName;
    if (M_STATE.loreDirty) {
      M_UI.loreStatus.textContent = '有未保存改动';
      M_UI.loreStatus.classList.add('is-dirty');
    } else {
      M_UI.loreStatus.textContent = M_STATE.loreBookName ? `已加载：${M_STATE.loreBookName}` : '请选择世界书';
      M_UI.loreStatus.classList.remove('is-dirty');
    }
  }
  function getGlobalLorebooksSafe() {
    const out = [];
    const seen = new Set();
    const add = (n) => {
      const s = String(n || '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    };
    try {
      if (hasLoreApi('getGlobalWorldbookNames')) {
        const list = callLoreApi('getGlobalWorldbookNames');
        if (Array.isArray(list)) list.forEach(add);
      }
    } catch (_) {}
    try {
      const sel = doc.getElementById('world_info');
      if (sel && sel.selectedOptions) {
        Array.from(sel.selectedOptions).forEach((op) => add(op.textContent || op.value));
      }
    } catch (_) {}
    return out;
  }

  async function setGlobalLorebooksSafe(nextList) {
    const cleanList = Array.from(new Set((nextList || []).map((x) => String(x || '').trim()).filter(Boolean)));
    let applied = false;
    try {
      if (hasLoreApi('rebindGlobalWorldbooks')) {
        await callLoreApi('rebindGlobalWorldbooks', cleanList);
        applied = true;
      }
    } catch (_) {}

    try {
      const sel = doc.getElementById('world_info');
      if (sel) {
        const targetSet = new Set(cleanList);
        Array.from(sel.options || []).forEach((op) => {
          const name = String(op.textContent || op.value || '').trim();
          op.selected = targetSet.has(name) || targetSet.has(String(op.value || '').trim());
        });
        const jq = win.jQuery || win.$;
        if (typeof jq === 'function') {
          jq(sel).trigger('change');
        } else {
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        applied = true;
      }
    } catch (_) {}
    if (!applied) {
      try {
        const c = ctx();
        if (c && c.worldInfo && Array.isArray(c.worldInfo.globalSelect)) {
          c.worldInfo.globalSelect = cleanList;
          if (typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
          applied = true;
        }
      } catch (_) {}
    }
    const gSet = new Set(cleanList);
    M_STATE.loreBooks.forEach((b) => { b.isGlobal = gSet.has(b.name); });
    renderLoreGlobalBar();
    return applied;
  }

  async function toggleGlobalLorebook(bookName) {
    const cur = getGlobalLorebooksSafe();
    const exists = cur.includes(bookName);
    const next = exists ? cur.filter((x) => x !== bookName) : [...cur, bookName];
    const ok = await setGlobalLorebooksSafe(next);
    if (ok) {
      toast(exists ? `已取消挂载全局世界书「${bookName}」` : `已挂载全局世界书「${bookName}」`, 'success');
    } else {
      toast('切换全局世界书失败', 'warning');
    }
  }

  function renderLoreGlobalBar() {
    if (!M_UI.loreGlobalBar) return;
    M_UI.loreGlobalBar.textContent = '';
    const globals = getGlobalLorebooksSafe();

    if (Array.isArray(M_UI.loreRow1Btns)) {
      M_UI.loreRow1Btns.forEach((b) => M_UI.loreGlobalBar.append(b));
    }

    const mgrBtn = h('button', 'usb-pr-sort-btn', `全局书 (${globals.length})`);
    mgrBtn.type = 'button';
    mgrBtn.title = '选择要挂载的全局世界书（支持多选）';
    mgrBtn.addEventListener('click', () => openGlobalLorebooksPopup());
    M_UI.loreGlobalBar.append(mgrBtn);

    globals.forEach((gName) => {
      const chip = h('span', 'usb-lore-gchip');
      chip.title = `点击取消挂载全局世界书「${gName}」`;
      chip.append(
        h('span', 'usb-lore-gchip-name', gName),
        h('span', 'usb-lore-gchip-x', '×')
      );
      chip.addEventListener('click', () => toggleGlobalLorebook(gName));
      M_UI.loreGlobalBar.append(chip);
    });
  }

  function openGlobalLorebooksPopup() {
    const allNames = M_STATE.loreBooks.map((b) => b.name);
    if (!allNames.length) {
      toast('当前没有可用的世界书', 'info');
      return;
    }
    const selected = new Set(getGlobalLorebooksSafe());
    const title = h('div', 'dlb-pop-title', '挂载全局世界书');
    const searchIn = h('input', 'dlb-input');
    searchIn.type = 'search';
    searchIn.placeholder = '搜索世界书名称…';
    searchIn.addEventListener('keydown', (e) => e.stopPropagation());

    const listBox = h('div', 'usb-multi-del-list');
    const renderRows = () => {
      listBox.textContent = '';
      const kw = searchIn.value.trim().toLowerCase();
      const filtered = kw ? allNames.filter((n) => n.toLowerCase().includes(kw)) : allNames;
      if (!filtered.length) {
        listBox.append(h('div', 'dlb-empty', '无匹配世界书'));
        return;
      }
      filtered.forEach((name) => {
        const row = h('label', 'usb-multi-del-row');
        const cb = h('input');
        cb.type = 'checkbox';
        cb.checked = selected.has(name);
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(name);
          else selected.delete(name);
          okBtn.textContent = `应用全局挂载 (${selected.size})`;
        });
        const nm = h('span', 'usb-multi-del-name', name);
        row.append(cb, nm);
        listBox.append(row);
      });
    };
    searchIn.addEventListener('input', renderRows);

    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', `应用全局挂载 (${selected.size})`);
    okBtn.type = 'button';
    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      await setGlobalLorebooksSafe(Array.from(selected));
      closePopup();
      if (M_UI.loreDropdown && M_UI.loreDropdown.classList.contains('is-open')) {
        renderLoreBookDropdown(M_UI.loreDdSearchIn ? M_UI.loreDdSearchIn.value : '');
      }
      toast(`已更新全局世界书挂载（共 ${selected.size} 本）`, 'success');
    });
    btns.append(cancelBtn, okBtn);
    renderRows();
    showPopup([title, searchIn, listBox, btns]);
  }

  async function deleteLorebookByNameSafe(bookName) {
    const target = String(bookName || '').trim();
    if (!target) return false;
    const c = ctx();
    try {
      if (hasLoreApi('deleteWorldbook')) {
        await callLoreApi('deleteWorldbook', target);
        return true;
      }
    } catch (_) {}
    try {
      if (typeof win.deleteWorldInfo === 'function') {
        await win.deleteWorldInfo(target);
        return true;
      }
    } catch (_) {}
    try {
      const headers = (c && typeof c.getRequestHeaders === 'function')
        ? c.getRequestHeaders()
        : { 'Content-Type': 'application/json' };
      const res = await win.fetch('/api/worldinfo/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: target }),
      });
      if (res.ok) {
        if (typeof win.updateWorldInfoList === 'function') await win.updateWorldInfoList();
        return true;
      }
    } catch (_) {}
    return false;
  }

  function confirmDeleteSingleLorebook(bookName) {
    const title = h('div', 'dlb-pop-title', '删除世界书');
    const msg = h('div', '', `确定要永久删除世界书「${bookName}」吗？此操作不可撤销。`);
    msg.style.cssText = 'font-size:12px;color:var(--dlb-ink-sub);line-height:1.5;';
    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '确认删除');
    okBtn.type = 'button';
    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      const ok = await deleteLorebookByNameSafe(bookName);
      closePopup();
      if (ok) {
        if (M_STATE.loreBookName === bookName) M_STATE.loreBookName = '';
        await loadLoreBookList(true);
        toast(`已删除世界书「${bookName}」`, 'success');
      } else {
        toast(`删除世界书「${bookName}」失败`, 'warning');
      }
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, msg, btns]);
  }

  function openDeleteLorebooksPopup() {
    const allNames = M_STATE.loreBooks.map((b) => b.name);
    if (!allNames.length) {
      toast('当前没有可删除的世界书', 'info');
      return;
    }
    const selected = new Set();
    const title = h('div', 'dlb-pop-title', '批量删除世界书');
    const searchIn = h('input', 'dlb-input');
    searchIn.type = 'search';
    searchIn.placeholder = '搜索要删除的世界书…';
    searchIn.addEventListener('keydown', (e) => e.stopPropagation());

    const listBox = h('div', 'usb-multi-del-list');
    const syncBtn = () => {
      okBtn.disabled = selected.size === 0;
      okBtn.textContent = selected.size ? `删除所选 (${selected.size})` : '请选择世界书';
    };
    const renderRows = () => {
      listBox.textContent = '';
      const kw = searchIn.value.trim().toLowerCase();
      const filtered = kw ? allNames.filter((n) => n.toLowerCase().includes(kw)) : allNames;
      if (!filtered.length) {
        listBox.append(h('div', 'dlb-empty', '无匹配世界书'));
        return;
      }
      filtered.forEach((name) => {
        const row = h('label', 'usb-multi-del-row');
        const cb = h('input');
        cb.type = 'checkbox';
        cb.checked = selected.has(name);
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(name);
          else selected.delete(name);
          syncBtn();
        });
        const nm = h('span', 'usb-multi-del-name', name);
        row.append(cb, nm);
        listBox.append(row);
      });
    };
    searchIn.addEventListener('input', renderRows);

    const btns = h('div', 'dlb-pop-btns');
    const selAllBtn = h('button', 'dlb-btn', '全选');
    selAllBtn.type = 'button';
    selAllBtn.addEventListener('click', () => {
      if (selected.size === allNames.length) selected.clear();
      else allNames.forEach((n) => selected.add(n));
      selAllBtn.textContent = selected.size === allNames.length ? '全不选' : '全选';
      renderRows();
      syncBtn();
    });
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '请选择世界书');
    okBtn.type = 'button';
    okBtn.disabled = true;
    okBtn.addEventListener('click', async () => {
      const targets = Array.from(selected);
      if (!targets.length) return;
      okBtn.disabled = true;
      okBtn.textContent = '删除中…';
      let done = 0;
      for (const n of targets) {
        if (await deleteLorebookByNameSafe(n)) {
          done++;
          if (M_STATE.loreBookName === n) M_STATE.loreBookName = '';
        }
      }
      closePopup();
      await loadLoreBookList(true);
      toast(`已删除 ${done}/${targets.length} 本世界书`, done > 0 ? 'success' : 'warning');
    });
    btns.append(selAllBtn, cancelBtn, okBtn);
    renderRows();
    showPopup([title, searchIn, listBox, btns]);
  }

  function syncLoreBookTriggerLabel() {
    if (M_UI.loreBookTriggerLabel) {
      M_UI.loreBookTriggerLabel.textContent = M_STATE.loreBookName || '选择世界书…';
    }
  }

  function renderLoreBookDropdown(filterText = '') {
    if (!M_UI.loreDropdown || !M_UI.loreDdList) return;
    const kw = String(filterText || '').trim().toLowerCase();
    const list = kw ? M_STATE.loreBooks.filter((b) => b.name.toLowerCase().includes(kw)) : M_STATE.loreBooks;
    M_UI.loreDdList.textContent = '';
    if (!list.length) {
      M_UI.loreDdList.append(h('div', 'dlb-empty', '无匹配世界书'));
      M_UI.loreDropdown.classList.add('is-open');
      return;
    }
    list.forEach((b) => {
      const btn = h('div', 'dlb-lore-dd-item' + (b.name === M_STATE.loreBookName ? ' is-selected' : ''));
      btn.style.cursor = 'pointer';
      const nameEl = h('span', 'dlb-lore-dd-name', b.name);
      const right = h('span');
      right.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;';
      if (b.isChar) right.append(h('span', 'dlb-pill', '角色'));

      const gBtn = h('button', `usb-dd-act-btn${b.isGlobal ? ' is-on' : ''}`, b.isGlobal ? '全局✓' : '设全局');
      gBtn.type = 'button';
      gBtn.title = b.isGlobal ? '点击取消全局世界书挂载' : '点击挂载为全局世界书';
      gBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await toggleGlobalLorebook(b.name);
        renderLoreBookDropdown(M_UI.loreDdSearchIn ? M_UI.loreDdSearchIn.value : '');
      });

      const delBtn = h('button', 'usb-dd-act-btn is-del', '删');
      delBtn.type = 'button';
      delBtn.title = `删除世界书「${b.name}」`;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        M_UI.loreDropdown.classList.remove('is-open');
        confirmDeleteSingleLorebook(b.name);
      });

      right.append(gBtn, delBtn);
      btn.append(nameEl, right);
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        M_UI.loreDropdown.classList.remove('is-open');
        if (b.name !== M_STATE.loreBookName) {
          await selectLoreBook(b.name);
        } else {
          syncLoreBookTriggerLabel();
        }
      });
      M_UI.loreDdList.append(btn);
    });
    M_UI.loreDropdown.classList.add('is-open');
  }
  async function loadLoreBookList(preserve = true) {
    if (!M_UI.loreList) return;
    if (!hasLoreApi('getWorldbookNames')) {
      M_UI.loreList.textContent = '';
      M_UI.loreList.append(h('div', 'dlb-empty', '当前环境未检测到酒馆助手世界书 API'));
      return;
    }
    try {
      const rawNames = await callLoreApi('getWorldbookNames');
      const names = Array.isArray(rawNames) ? rawNames : [];
      const globalSet = new Set();
      const charSet = new Set();
      let primaryCharBook = '';
      try {
        const gNames = await callLoreApi('getGlobalWorldbookNames');
        if (Array.isArray(gNames)) gNames.forEach((g) => globalSet.add(g));
      } catch (_) {}
      try {
        const cb = await callLoreApi('getCharWorldbookNames', 'current');
        if (cb) {
          if (cb.primary) { primaryCharBook = cb.primary; charSet.add(cb.primary); }
          (cb.additional || []).forEach((a) => charSet.add(a));
        }
      } catch (_) {}

      M_STATE.loreBooks = names.map((name) => ({
        name,
        isChar: charSet.has(name),
        isGlobal: globalSet.has(name),
      })).sort((a, b) => {
        if (a.isChar !== b.isChar) return a.isChar ? -1 : 1;
        if (a.isGlobal !== b.isGlobal) return a.isGlobal ? -1 : 1;
        return a.name.localeCompare(b.name, 'zh-CN');
      });

      const target = (preserve && M_STATE.loreBookName && names.includes(M_STATE.loreBookName))
        ? M_STATE.loreBookName
        : (primaryCharBook || (M_STATE.loreBooks[0] && M_STATE.loreBooks[0].name) || '');

      renderLoreGlobalBar();
      if (target) {
        await selectLoreBook(target);
      } else {
        M_STATE.loreBookName = '';
        M_STATE.loreEntries = [];
        M_STATE.loreDirty = false;
        syncLoreBookTriggerLabel();
        syncLoreStatusBar();
        renderLoreEntries();
      }
    } catch (err) {
      M_UI.loreList.textContent = '';
      M_UI.loreList.append(h('div', 'dlb-empty', `读取世界书失败：${err.message || err}`));
    }
  }
  async function selectLoreBook(bookName) {
    if (!bookName) return;
    M_STATE.loreBookName = bookName;
    syncLoreBookTriggerLabel();
    if (M_UI.loreList) {
      M_UI.loreList.textContent = '';
      M_UI.loreList.append(h('div', 'dlb-empty', `正在加载「${bookName}」…`));
    }
    try {
      const raw = await callLoreApi('getWorldbook', bookName);
      const copied = JSON.parse(JSON.stringify(raw || []));
      copied.sort((a, b) => (Number(a.uid) || 0) - (Number(b.uid) || 0));
      copied.forEach((it) => { it._expanded = false; });
      M_STATE.loreEntries = copied;
      M_STATE.loreDirty = false;
      M_STATE.loreAllExpanded = false;
      syncLoreStatusBar();
      renderLoreEntries();
    } catch (err) {
      if (M_UI.loreList) {
        M_UI.loreList.textContent = '';
        M_UI.loreList.append(h('div', 'dlb-empty', `加载失败：${err.message || err}`));
      }
    }
  }
  async function saveLoreBook() {
    if (!M_STATE.loreBookName) return;
    if (M_UI.loreSaveBtn) {
      M_UI.loreSaveBtn.disabled = true;
      M_UI.loreSaveBtn.textContent = '保存中…';
    }
    try {
      reindexLoreUids();
      const clean = M_STATE.loreEntries.map(({ _expanded, ...rest }) => rest);
      if (hasLoreApi('replaceWorldbook')) {
        await callLoreApi('replaceWorldbook', M_STATE.loreBookName, clean);
      } else if (hasLoreApi('updateWorldbookWith')) {
        await callLoreApi('updateWorldbookWith', M_STATE.loreBookName, () => clean);
      } else {
        await callLoreApi('createOrReplaceWorldbook', M_STATE.loreBookName, clean);
      }
      M_STATE.loreDirty = false;
      syncLoreStatusBar();
      toast(`已保存世界书「${M_STATE.loreBookName}」`, 'success');
    } catch (err) {
      toast(`保存失败：${err.message || err}`, 'warning');
    } finally {
      if (M_UI.loreSaveBtn) {
        M_UI.loreSaveBtn.textContent = '保存修改';
        M_UI.loreSaveBtn.disabled = !M_STATE.loreBookName;
      }
    }
  }
  function closeLoreFullscreenEditor() {
    const prev = doc.getElementById('usb-lore-fs');
    if (prev) prev.remove();
  }

  function openLoreFullscreenEditor(entry, onSync) {
    closeLoreFullscreenEditor();
    const wrap = h('div');
    wrap.id = 'usb-lore-fs';

    const head = h('div', 'dlb-fs-head');
    head.append(h('div', 'dlb-fs-title', `${entry.name || '未命名条目'} · 正文全屏编辑`));
    const tok = h('span', 'dlb-fs-tok', `${calcLoreTokens(entry.content || '')} Tokens`);
    head.append(tok);

    const ta = h('textarea', 'dlb-fs-ta');
    ta.placeholder = '在此输入世界书条目正文…';
    ta.value = entry.content || '';
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeLoreFullscreenEditor();
    });
    ta.addEventListener('input', () => {
      entry.content = ta.value;
      tok.textContent = `${calcLoreTokens(entry.content)} Tokens`;
      M_STATE.loreDirty = true;
      syncLoreStatusBar();
      if (typeof onSync === 'function') onSync(entry.content);
    });

    const foot = h('div', 'dlb-fs-foot');
    const backBtn = h('button', 'dlb-fs-btn', '完成返回');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeLoreFullscreenEditor);
    const saveBtn = h('button', 'dlb-fs-btn is-primary', '保存修改');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = '保存中…';
      await saveLoreBook();
      closeLoreFullscreenEditor();
    });
    foot.append(backBtn, saveBtn);

    wrap.append(head, ta, foot);
    doc.body.append(wrap);
  }
  function updateLoreSnipEl(snipEl, contentStr, pos, len) {
    if (!snipEl || pos < 0) return;
    snipEl.textContent = '';
    const s0 = Math.max(0, pos - 20);
    const s1 = Math.min(contentStr.length, pos + len + 26);
    const prefix = (s0 > 0 ? '…' : '') + contentStr.slice(s0, pos);
    const hit = contentStr.slice(pos, pos + len);
    const suffix = contentStr.slice(pos + len, s1) + (s1 < contentStr.length ? '…' : '');
    const mark = h('mark', null, hit);
    snipEl.append(doc.createTextNode(prefix), mark, doc.createTextNode(suffix));
  }

  function scrollLoreTextareaToPos(ta, pos, len, shouldFocus) {
    if (!ta || pos < 0) return;
    try {
      const before = (ta.value || '').slice(0, pos);
      const linesBefore = before.split('\n').length - 1;
      const totalLines = Math.max(1, (ta.value || '').split('\n').length);
      if (ta.scrollHeight > ta.clientHeight) {
        ta.scrollTop = Math.max(0, Math.round((linesBefore / totalLines) * ta.scrollHeight - ta.clientHeight * 0.3));
      }
      if (shouldFocus) {
        ta.focus();
        ta.setSelectionRange(pos, pos + len);
      }
    } catch (_) {}
  }

  function jumpToLoreMatch(idx, shouldFocus) {
    if (!M_STATE.loreMatchRefs.length) return;
    const total = M_STATE.loreMatchRefs.length;
    M_STATE.loreMatchIdx = ((idx % total) + total) % total;
    M_STATE.loreMatchRefs.forEach((r) => {
      if (r.snipEl) r.snipEl.classList.remove('is-active');
    });
    const ref = M_STATE.loreMatchRefs[M_STATE.loreMatchIdx];
    if (ref.card) ref.card.classList.add('is-expanded');
    const targetEl = (ref.snipEl && ref.entry && ref.pos >= 0) ? ref.snipEl : ref.card;
    if (ref.snipEl && ref.entry && ref.pos >= 0) {
      updateLoreSnipEl(ref.snipEl, String(ref.entry.content || ''), ref.pos, ref.len);
      ref.snipEl.classList.add('is-active');
    }
    if (targetEl && M_UI.loreList) {
      try {
        const listRect = M_UI.loreList.getBoundingClientRect();
        const elRect = targetEl.getBoundingClientRect();
        const alreadyVisible = elRect.top >= listRect.top + 8 && elRect.bottom <= listRect.bottom - 8;
        if (!alreadyVisible) {
          const nextTop = M_UI.loreList.scrollTop + (elRect.top - listRect.top) - Math.max(16, (listRect.height - elRect.height) * 0.25);
          M_UI.loreList.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
        }
      } catch (_) {}
    }
    if (ref.ta && ref.pos >= 0) {
      win.setTimeout(() => scrollLoreTextareaToPos(ref.ta, ref.pos, ref.len, !!shouldFocus), 30);
    }
    if (M_UI.loreMatchCnt) {
      M_UI.loreMatchCnt.textContent = `匹配 ${M_STATE.loreMatchIdx + 1} / ${total}`;
    }
  }

  function renderLoreEntries() {
    if (!M_UI.loreList || !M_UI.loreFilterChips) return;
    const total = M_STATE.loreEntries.length;
    const enabledCnt = M_STATE.loreEntries.filter((e) => Boolean(e.enabled)).length;
    const disabledCnt = total - enabledCnt;

    M_UI.loreFilterChips.textContent = '';
    const mkChip = (label, key) => {
      const b = h('button', 'dlb-chip' + (M_STATE.loreFilter === key ? ' is-active' : ''), label);
      b.type = 'button';
      b.addEventListener('click', () => {
        M_STATE.loreFilter = key;
        renderLoreEntries();
      });
      return b;
    };
    M_UI.loreFilterChips.append(
      mkChip(`全部 (${total})`, 'all'),
      mkChip(`已开启 (${enabledCnt})`, 'enabled'),
      mkChip(`已关闭 (${disabledCnt})`, 'disabled')
    );

    M_STATE.loreMatchRefs = [];
    M_STATE.loreMatchIdx = 0;
    const kwRaw = M_STATE.loreSearch.trim();
    const kw = kwRaw.toLowerCase();
    const visible = M_STATE.loreEntries
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (M_STATE.loreFilter === 'enabled' && !entry.enabled) return false;
        if (M_STATE.loreFilter === 'disabled' && entry.enabled) return false;
        if (!kw) return true;
        return (
          (entry.name || '').toLowerCase().includes(kw) ||
          (entry.content || '').toLowerCase().includes(kw) ||
          (entry.strategy?.keys || []).some((k) => String(k).toLowerCase().includes(kw)) ||
          String(entry.uid).includes(kw)
        );
      });

    if (M_UI.loreSortBtn) {
      M_UI.loreSortBtn.classList.toggle('is-active', Boolean(M_STATE.loreSortMode));
      M_UI.loreSortBtn.textContent = M_STATE.loreSortMode ? '完成排序' : '排序';
    }

    M_UI.loreList.textContent = '';
    if (!M_STATE.loreBookName) {
      if (M_UI.loreMatchBar) M_UI.loreMatchBar.classList.remove('is-open');
      M_UI.loreList.append(h('div', 'dlb-empty', '请先在上方选择一本世界书'));
      return;
    }
    if (!visible.length) {
      if (M_UI.loreMatchBar) M_UI.loreMatchBar.classList.remove('is-open');
      M_UI.loreList.append(h('div', 'dlb-empty', kw ? `没有找到包含「${kwRaw}」的条目` : '当前分类下暂无世界书条目'));
      return;
    }

    const moveLoreEntryTo = (fromIdx, targetIdx, position) => {
      if (fromIdx === targetIdx || fromIdx < 0 || targetIdx < 0) return false;
      if (fromIdx >= M_STATE.loreEntries.length || targetIdx >= M_STATE.loreEntries.length) return false;
      let insertIdx = fromIdx < targetIdx ? targetIdx - 1 : targetIdx;
      if (position === 'after') insertIdx += 1;
      if (insertIdx === fromIdx) return false;
      const [moved] = M_STATE.loreEntries.splice(fromIdx, 1);
      M_STATE.loreEntries.splice(insertIdx, 0, moved);
      reindexLoreUids();
      M_STATE.loreDirty = true;
      syncLoreStatusBar();
      renderLoreEntries();
      return true;
    };

    const startLoreItemDrag = (ev, movingIdx, cardEl) => {
      const movingEntry = M_STATE.loreEntries[movingIdx];
      startListDragSession({
        ev,
        containerEl: M_UI.loreList,
        itemEl: cardEl,
        ghostText: (movingEntry && movingEntry.name) || `#${movingIdx}`,
        itemSelector: '.dlb-lore-card[data-lore-idx]',
        onDrop: ({ el, pos }) => {
          const targetIdx = Number(el.getAttribute('data-lore-idx'));
          if (!Number.isFinite(targetIdx) || targetIdx === movingIdx) return false;
          return moveLoreEntryTo(movingIdx, targetIdx, pos);
        },
      });
    };

    const frag = doc.createDocumentFragment();
    if (M_STATE.loreSortMode) {
      frag.append(
        h('div', 'usb-pr-sort-hint', '排序模式：拖动左侧 ≡ 手柄或点 ↑↓ 调整条目顺序，调整后点击「保存修改」生效')
      );
    }

    visible.forEach(({ entry, idx }, visPos) => {
      entry.strategy = entry.strategy || { type: 'selective', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' };
      entry.position = entry.position || { type: 'before_character_definition', role: 'system', depth: 4, order: 100 };

      const shouldExpand = M_STATE.loreSortMode ? false : (kw ? true : Boolean(entry._expanded));
      const card = h('div', 'dlb-lore-card' + (entry.enabled ? '' : ' is-disabled') + (shouldExpand ? ' is-expanded' : ''));
      card.setAttribute('data-lore-idx', String(idx));

      const head = h('div', 'dlb-lore-head');
      const headL = h('div', 'dlb-lore-head-l');
      if (M_STATE.loreSortMode) {
        const handle = h('span', 'usb-pr-drag-handle', '≡');
        handle.title = '按住拖动调整顺序';
        handle.addEventListener('pointerdown', (e) => startLoreItemDrag(e, idx, card));
        headL.append(handle);
      }
      headL.append(h('span', 'dlb-lore-uid', `#${entry.uid ?? idx}`));
      const titleEl = h('span', 'dlb-lore-title', entry.name || '(未命名条目)');
      headL.append(titleEl);

      const acts = h('div', 'dlb-lore-acts');
      if (M_STATE.loreSortMode) {
        const mvWrap = h('div', 'usb-pr-move-btns');
        const upBtn = h('button', 'usb-pr-move-btn', '↑');
        upBtn.type = 'button';
        upBtn.title = '上移一位';
        upBtn.disabled = visPos <= 0;
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (visPos <= 0) return;
          moveLoreEntryTo(idx, visible[visPos - 1].idx, 'before');
        });
        const dnBtn = h('button', 'usb-pr-move-btn', '↓');
        dnBtn.type = 'button';
        dnBtn.title = '下移一位';
        dnBtn.disabled = visPos >= visible.length - 1;
        dnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (visPos >= visible.length - 1) return;
          moveLoreEntryTo(idx, visible[visPos + 1].idx, 'after');
        });
        mvWrap.append(upBtn, dnBtn);
        acts.append(mvWrap);
      } else {
        const quickCk = h('input', 'dlb-switch');
        quickCk.type = 'checkbox';
        quickCk.checked = Boolean(entry.enabled);
        quickCk.style.transform = 'scale(0.82)';
        quickCk.title = entry.enabled ? '已开启（点击关闭）' : '已关闭（点击开启）';
        quickCk.addEventListener('click', (e) => e.stopPropagation());
        quickCk.addEventListener('change', () => {
          entry.enabled = quickCk.checked;
          card.classList.toggle('is-disabled', !entry.enabled);
          M_STATE.loreDirty = true;
          syncLoreStatusBar();
          if (M_STATE.loreFilter !== 'all') renderLoreEntries();
        });

        const mkAct = (iconHtml, title, fn, disabled = false) => {
          const b = h('button', 'dlb-lore-act-btn');
          b.type = 'button';
          b.title = title;
          b.disabled = disabled;
          b.innerHTML = iconHtml;
          b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
          return b;
        };
        const copyBtn = mkAct(ICONS.copy, '复制条目', () => {
          const clone = JSON.parse(JSON.stringify(entry));
          clone.name = clone.name ? `${clone.name} (副本)` : '新条目 (副本)';
          clone._expanded = true;
          M_STATE.loreEntries.splice(idx + 1, 0, clone);
          reindexLoreUids();
          M_STATE.loreDirty = true;
          syncLoreStatusBar();
          renderLoreEntries();
          toast('已复制条目', 'info');
        });
        const delBtn = mkAct(ICONS.trash, '删除条目', () => {
          const t = h('div', 'dlb-pop-title', '删除世界书条目');
          const d = h('div', 'dlb-pop-desc', `确定要删除「${entry.name || '未命名条目'}」吗？保存后生效。`);
          const bRow = h('div', 'dlb-pop-btns');
          const cBtn = h('button', 'dlb-btn', '取消');
          cBtn.type = 'button';
          cBtn.addEventListener('click', closePopup);
          const okBtn = h('button', 'dlb-btn is-danger', '删除');
          okBtn.type = 'button';
          okBtn.addEventListener('click', () => {
            M_STATE.loreEntries.splice(idx, 1);
            reindexLoreUids();
            M_STATE.loreDirty = true;
            syncLoreStatusBar();
            closePopup();
            renderLoreEntries();
          });
          bRow.append(cBtn, okBtn);
          showPopup([t, d, bRow]);
        });

        acts.append(quickCk, copyBtn, delBtn);
      }

      head.append(headL, acts);
      if (!M_STATE.loreSortMode) {
        head.addEventListener('click', () => {
          const nextExp = !card.classList.contains('is-expanded');
          entry._expanded = nextExp;
          card.classList.toggle('is-expanded', nextExp);
        });
      }

      const body = h('div', 'dlb-lore-body');

      const row1 = h('div', 'dlb-lore-grid-2');
      const fName = h('div', 'dlb-lore-field');
      fName.append(h('div', 'dlb-lore-lbl', '条目名称'));
      const nameIn = h('input', 'dlb-input');
      nameIn.type = 'text';
      nameIn.value = entry.name || '';
      nameIn.addEventListener('keydown', (e) => e.stopPropagation());
      nameIn.addEventListener('input', () => {
        entry.name = nameIn.value;
        titleEl.textContent = entry.name || '(未命名条目)';
        M_STATE.loreDirty = true;
        syncLoreStatusBar();
      });
      fName.append(nameIn);

      const fStrat = h('div', 'dlb-lore-field');
      fStrat.append(h('div', 'dlb-lore-lbl', '激活策略'));
      const stratSel = createCustomSelect({
        options: LORE_STRATEGIES,
        value: entry.strategy.type || 'selective',
        searchable: false,
        onChange: (v) => {
          entry.strategy.type = v;
          M_STATE.loreDirty = true;
          syncLoreStatusBar();
        },
      });
      fStrat.append(stratSel.el);
      row1.append(fName, fStrat);

      const fKeys = h('div', 'dlb-lore-field');
      fKeys.append(h('div', 'dlb-lore-lbl', '触发关键词（英文逗号分隔）'));
      const keysIn = h('input', 'dlb-input');
      keysIn.type = 'text';
      keysIn.placeholder = '关键词1, 关键词2…';
      keysIn.value = (entry.strategy.keys || []).join(', ');
      keysIn.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          const v = keysIn.value.trim();
          if (v && !/[,，]$/.test(v)) keysIn.value = v + ', ';
          entry.strategy.keys = keysIn.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
          M_STATE.loreDirty = true;
          syncLoreStatusBar();
        }
      });
      keysIn.addEventListener('input', () => {
        entry.strategy.keys = keysIn.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
        M_STATE.loreDirty = true;
        syncLoreStatusBar();
      });
      fKeys.append(keysIn);

      let posVal = entry.position.type || 'before_character_definition';
      if (posVal === 'at_depth') posVal = `at_depth_as_${entry.position.role || 'system'}`;
      const fPos = h('div', 'dlb-lore-field');
      fPos.append(h('div', 'dlb-lore-lbl', '注入锚点'));

      const rowDO = h('div', 'dlb-lore-grid-2');
      const fDepth = h('div', 'dlb-lore-field');
      fDepth.append(h('div', 'dlb-lore-lbl', '深度 (Depth)'));
      const depthIn = h('input', 'dlb-input');
      depthIn.type = 'number';
      depthIn.value = String(entry.position.depth ?? 4);
      depthIn.disabled = !isLoreDepthPos(posVal);
      depthIn.addEventListener('keydown', (e) => e.stopPropagation());
      depthIn.addEventListener('input', () => {
        entry.position.depth = Number(depthIn.value) || 0;
        M_STATE.loreDirty = true;
        syncLoreStatusBar();
      });
      fDepth.append(depthIn);

      const posSel = createCustomSelect({
        options: LORE_POSITIONS,
        value: posVal,
        searchable: false,
        onChange: (v) => {
          if (v.startsWith('at_depth_as_')) {
            entry.position.type = 'at_depth';
            entry.position.role = v.replace('at_depth_as_', '');
          } else {
            entry.position.type = v;
          }
          depthIn.disabled = !isLoreDepthPos(v);
          M_STATE.loreDirty = true;
          syncLoreStatusBar();
        },
      });
      fPos.append(posSel.el);

      const fOrder = h('div', 'dlb-lore-field');
      fOrder.append(h('div', 'dlb-lore-lbl', '权重 (Order)'));
      const orderIn = h('input', 'dlb-input');
      orderIn.type = 'number';
      orderIn.value = String(entry.position.order ?? 100);
      orderIn.addEventListener('keydown', (e) => e.stopPropagation());
      orderIn.addEventListener('input', () => {
        entry.position.order = Number(orderIn.value) || 0;
        M_STATE.loreDirty = true;
        syncLoreStatusBar();
      });
      fOrder.append(orderIn);
      rowDO.append(fDepth, fOrder);

      const fCont = h('div', 'dlb-lore-field');
      const contLbl = h('div', 'dlb-lore-lbl');
      const tokSpan = h('span', null, `正文 · ${calcLoreTokens(entry.content || '')} Tokens`);
      const fsBtn = h('button', 'dlb-text-rst');
      fsBtn.type = 'button';
      fsBtn.innerHTML = `${ICONS.expand} 全屏`;
      contLbl.append(tokSpan, fsBtn);

      const contTa = h('textarea', 'dlb-textarea');
      contTa.placeholder = '输入世界书条目正文…';
      contTa.value = entry.content || '';
      contTa.addEventListener('keydown', (e) => e.stopPropagation());
      contTa.addEventListener('input', () => {
        entry.content = contTa.value;
        tokSpan.textContent = `正文 · ${calcLoreTokens(entry.content)} Tokens`;
        M_STATE.loreDirty = true;
        syncLoreStatusBar();
      });
      fsBtn.addEventListener('click', () => {
        openLoreFullscreenEditor(entry, (newVal) => {
          contTa.value = newVal;
          tokSpan.textContent = `正文 · ${calcLoreTokens(newVal)} Tokens`;
        });
      });
      let snipEl = null;
      if (kw) {
        const contentStr = String(entry.content || '');
        const lowerStr = contentStr.toLowerCase();
        let pos = lowerStr.indexOf(kw);
        if (pos >= 0) {
          snipEl = h('div', 'dlb-lore-snip');
          snipEl.title = '点击定位到正文编辑';
          const allPos = [];
          while (pos >= 0 && allPos.length < 60) {
            allPos.push(pos);
            M_STATE.loreMatchRefs.push({ card, ta: contTa, entry, snipEl, pos, len: kwRaw.length });
            pos = lowerStr.indexOf(kw, pos + Math.max(1, kw.length));
          }
          updateLoreSnipEl(snipEl, contentStr, allPos[0], kwRaw.length);
          snipEl.addEventListener('click', () => {
            const cur = M_STATE.loreMatchRefs[M_STATE.loreMatchIdx];
            const usePos = (cur && cur.entry === entry && cur.pos >= 0) ? cur.pos : allPos[0];
            scrollLoreTextareaToPos(contTa, usePos, kwRaw.length, true);
          });
        } else {
          M_STATE.loreMatchRefs.push({ card, ta: contTa, entry, snipEl: null, pos: -1, len: 0 });
        }
      }

      if (snipEl) fCont.append(contLbl, snipEl, contTa);
      else fCont.append(contLbl, contTa);

      body.append(row1, fKeys, fPos, rowDO, fCont);
      card.append(head, body);
      frag.append(card);
    });
    M_UI.loreList.append(frag);

    if (M_UI.loreMatchBar) {
      if (kw && M_STATE.loreMatchRefs.length) {
        M_UI.loreMatchBar.classList.add('is-open');
        if (M_UI.loreMatchCnt) M_UI.loreMatchCnt.textContent = `匹配 1 / ${M_STATE.loreMatchRefs.length}`;
        win.setTimeout(() => {
          const first = M_STATE.loreMatchRefs[0];
          if (first && first.ta && first.pos >= 0) {
            scrollLoreTextareaToPos(first.ta, first.pos, first.len, false);
          }
        }, 40);
      } else {
        M_UI.loreMatchBar.classList.remove('is-open');
      }
    }
  }


      // Build pane DOM
    const paneLore = h('div', 'dlb-pane is-lore-pane');

    const loreToolCard = h('div', 'dlb-card');
    const loreRow1 = h('div', 'dlb-lore-row');
    loreRow1.style.marginBottom = '6px';
    const loreBookWrap = h('div', 'dlb-lore-book-wrap');
    loreBookWrap.style.width = '100%';
    const loreBookTrigger = h('button', 'usb-bind-picker-trigger');
    loreBookTrigger.type = 'button';
    const loreBookTriggerLabel = h('span', 'usb-bind-picker-label', '选择世界书…');
    loreBookTrigger.append(loreBookTriggerLabel, h('span', 'usb-bind-picker-caret', '▾'));

    const loreDropdown = h('div', 'dlb-lore-dropdown');
    loreDropdown.addEventListener('click', (e) => e.stopPropagation());
    const loreDdSearchWrap = h('div', 'usb-lore-dd-search');
    const loreDdSearchIn = h('input', 'dlb-input');
    loreDdSearchIn.type = 'search';
    loreDdSearchIn.placeholder = '搜索世界书…';
    loreDdSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    loreDdSearchIn.addEventListener('input', () => renderLoreBookDropdown(loreDdSearchIn.value));
    loreDdSearchWrap.append(loreDdSearchIn);
    const loreDdList = h('div', 'usb-lore-dd-list');
    loreDropdown.append(loreDdSearchWrap, loreDdList);

    loreBookTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !loreDropdown.classList.contains('is-open');
      if (willOpen) {
        loreDdSearchIn.value = '';
        renderLoreBookDropdown('');
      } else {
        loreDropdown.classList.remove('is-open');
      }
    });
    const hostDrawerEl = api.drawer || (DRAWER_ID && doc.getElementById(DRAWER_ID));
    const onHostDrawerClick = () => {
      if (loreDropdown.classList.contains('is-open')) {
        loreDropdown.classList.remove('is-open');
      }
    };
    if (hostDrawerEl && typeof hostDrawerEl.addEventListener === 'function') {
      hostDrawerEl.addEventListener('click', onHostDrawerClick);
    }
    loreBookWrap.append(loreBookTrigger, loreDropdown);
    loreRow1.append(loreBookWrap);

    const loreAddBtn = h('button', 'dlb-btn is-sm is-primary');
    loreAddBtn.type = 'button';
    loreAddBtn.innerHTML = `${ICONS.plus}<span>新建</span>`;
    loreAddBtn.addEventListener('click', () => {
      if (!M_STATE.loreBookName) { toast('请先选择一本世界书', 'warning'); return; }
      M_STATE.loreEntries.unshift({
        uid: 0,
        name: '新条目',
        content: '',
        enabled: true,
        _expanded: true,
        strategy: { type: 'selective', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
        position: { type: 'before_character_definition', role: 'system', depth: 4, order: 100 },
      });
      reindexLoreUids();
      if (M_STATE.loreFilter === 'disabled') M_STATE.loreFilter = 'all';
      M_STATE.loreDirty = true;
      syncLoreStatusBar();
      renderLoreEntries();
    });
    const loreDelBooksBtn = h('button', 'dlb-btn is-sm', '删书');
    loreDelBooksBtn.type = 'button';
    loreDelBooksBtn.title = '单选或多选批量删除世界书';
    loreDelBooksBtn.addEventListener('click', () => openDeleteLorebooksPopup());

    const loreGlobalBar = h('div', 'usb-lore-global-bar');
    M_UI.loreGlobalBar = loreGlobalBar;
    M_UI.loreRow1Btns = [loreAddBtn, loreDelBooksBtn];
    renderLoreGlobalBar();

    const loreRow2 = h('div', 'dlb-lore-row');
    const loreSearchIn = h('input', 'dlb-input');
    loreSearchIn.type = 'search';
    loreSearchIn.placeholder = '搜索条目名称、关键词或正文…';
    const doLoreSearch = () => {
      M_STATE.loreSearch = loreSearchIn.value;
      if (loreRepFindIn && doc.activeElement !== loreRepFindIn) loreRepFindIn.value = loreSearchIn.value;
      renderLoreEntries();
    };
    loreSearchIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        loreSearchIn.blur();
        doLoreSearch();
        if (M_STATE.loreMatchRefs.length) jumpToLoreMatch(0, false);
      }
    });
    loreSearchIn.addEventListener('input', doLoreSearch);
    loreSearchIn.addEventListener('change', doLoreSearch);
    loreSearchIn.addEventListener('compositionend', doLoreSearch);

    const loreRepToggle = h('button', 'dlb-btn is-sm', '查找替换');
    loreRepToggle.type = 'button';
    loreRepToggle.addEventListener('click', () => {
      M_STATE.loreReplaceOpen = !M_STATE.loreReplaceOpen;
      if (M_STATE.loreReplaceOpen && !loreRepFindIn.value && loreSearchIn.value) {
        loreRepFindIn.value = loreSearchIn.value;
      }
      loreRepBar.classList.toggle('is-open', M_STATE.loreReplaceOpen);
      loreRepToggle.classList.toggle('is-primary', M_STATE.loreReplaceOpen);
    });
    loreRow2.append(loreSearchIn, loreRepToggle);

    const loreMatchBar = h('div', 'dlb-lore-matchbar');
    const loreMatchCnt = h('span', null, '');
    const loreMatchBtns = h('div', 'dlb-lore-row');
    const lorePrevBtn = h('button', 'dlb-btn is-sm', '上一个');
    lorePrevBtn.type = 'button';
    lorePrevBtn.addEventListener('click', () => {
      if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
      jumpToLoreMatch(M_STATE.loreMatchIdx - 1, false);
    });
    const loreNextBtn = h('button', 'dlb-btn is-sm is-primary', '下一个');
    loreNextBtn.type = 'button';
    loreNextBtn.addEventListener('click', () => {
      if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
      jumpToLoreMatch(M_STATE.loreMatchIdx + 1, false);
    });
    loreMatchBtns.append(lorePrevBtn, loreNextBtn);
    loreMatchBar.append(loreMatchCnt, loreMatchBtns);
    M_UI.loreMatchBar = loreMatchBar;
    M_UI.loreMatchCnt = loreMatchCnt;

    const loreRepBar = h('div', 'dlb-lore-replace-bar');
    const loreRepFindIn = h('input', 'dlb-input');
    loreRepFindIn.type = 'text';
    loreRepFindIn.placeholder = '查找文本…';
    loreRepFindIn.addEventListener('keydown', (e) => e.stopPropagation());
    loreRepFindIn.addEventListener('input', () => {
      M_STATE.loreSearch = loreRepFindIn.value;
      loreSearchIn.value = loreRepFindIn.value;
      renderLoreEntries();
    });
    const loreRepIn = h('input', 'dlb-input');
    loreRepIn.type = 'text';
    loreRepIn.placeholder = '替换为…';
    loreRepIn.addEventListener('keydown', (e) => e.stopPropagation());

    const loreRepBtns = h('div', 'dlb-lore-grid-2');
    const loreRepOneBtn = h('button', 'dlb-btn is-sm', '替换当前');
    loreRepOneBtn.type = 'button';
    loreRepOneBtn.addEventListener('click', () => {
      const kw = loreRepFindIn.value;
      if (!kw) { toast('请先输入要查找的词', 'warning'); return; }
      if (M_STATE.loreSearch !== kw) {
        M_STATE.loreSearch = kw;
        loreSearchIn.value = kw;
        renderLoreEntries();
      }
      const ref = M_STATE.loreMatchRefs[M_STATE.loreMatchIdx];
      if (!ref || !ref.entry || ref.pos < 0) {
        toast('当前未定位到可替换的正文匹配项', 'info');
        return;
      }
      const curStr = String(ref.entry.content || '');
      ref.entry.content = curStr.slice(0, ref.pos) + loreRepIn.value + curStr.slice(ref.pos + ref.len);
      M_STATE.loreDirty = true;
      syncLoreStatusBar();
      const keepIdx = M_STATE.loreMatchIdx;
      renderLoreEntries();
      if (M_STATE.loreMatchRefs.length) {
        jumpToLoreMatch(Math.min(keepIdx, M_STATE.loreMatchRefs.length - 1), false);
      }
      toast('已替换当前 1 处，请记得点击保存修改', 'success');
    });

    const loreRepAllBtn = h('button', 'dlb-btn is-sm is-primary', '全部替换');
    loreRepAllBtn.type = 'button';
    loreRepAllBtn.addEventListener('click', () => {
      const kw = loreRepFindIn.value;
      if (!kw) { toast('请先输入要查找的词', 'warning'); return; }
      const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(esc, 'gi');
      let count = 0;
      const rep = loreRepIn.value;
      M_STATE.loreEntries.forEach((en) => {
        if (en.content) {
          const m = en.content.match(re);
          if (m) { count += m.length; en.content = en.content.replace(re, () => rep); }
        }
      });
      if (!count) { toast('未找到可替换的内容', 'info'); return; }
      M_STATE.loreDirty = true;
      syncLoreStatusBar();
      renderLoreEntries();
      toast(`已全部替换 ${count} 处，请点击保存修改`, 'success');
    });
    loreRepBtns.append(loreRepOneBtn, loreRepAllBtn);
    loreRepBar.append(loreRepFindIn, loreRepIn, loreRepBtns);

    loreToolCard.append(loreRow1, loreGlobalBar, loreRow2, loreMatchBar, loreRepBar);

    const loreFilterRow = h('div', 'dlb-lore-row');
    loreFilterRow.style.justifyContent = 'space-between';
    const loreFilterChips = h('div', 'dlb-chips');
    const loreHeadActions = h('div', 'usb-pr-head-actions');
    const loreSortBtn = h('button', 'usb-pr-sort-btn', '排序');
    loreSortBtn.type = 'button';
    loreSortBtn.title = '切换世界书条目拖拽 / 上下移动排序模式';
    loreSortBtn.addEventListener('click', () => {
      M_STATE.loreSortMode = !M_STATE.loreSortMode;
      renderLoreEntries();
    });
    const loreExpAllBtn = h('button', 'dlb-text-rst', '全展开');
    loreExpAllBtn.type = 'button';
    loreExpAllBtn.addEventListener('click', () => {
      M_STATE.loreSortMode = false;
      M_STATE.loreAllExpanded = !M_STATE.loreAllExpanded;
      M_STATE.loreEntries.forEach((e) => { e._expanded = M_STATE.loreAllExpanded; });
      loreExpAllBtn.textContent = M_STATE.loreAllExpanded ? '全收起' : '全展开';
      renderLoreEntries();
    });
    loreHeadActions.append(loreSortBtn, loreExpAllBtn);
    loreFilterRow.append(loreFilterChips, loreHeadActions);

    const loreSaveBar = h('div', 'dlb-lore-savebar');
    const loreStatus = h('span', 'dlb-lore-status', '请选择世界书');
    const loreSaveBtn = h('button', 'dlb-btn is-sm is-primary', '保存修改');
    loreSaveBtn.type = 'button';
    loreSaveBtn.disabled = true;
    loreSaveBtn.addEventListener('click', () => saveLoreBook());
    loreSaveBar.append(loreStatus, loreSaveBtn);

    const loreList = h('div', 'dlb-lore-list');
    paneLore.append(loreToolCard, loreFilterRow, loreSaveBar, loreList);
    M_UI.loreBookTriggerLabel = loreBookTriggerLabel;
    M_UI.loreDdSearchIn = loreDdSearchIn;
    M_UI.loreDdList = loreDdList;
    M_UI.loreDropdown = loreDropdown;
    M_UI.loreFilterChips = loreFilterChips;
    M_UI.loreStatus = loreStatus;
    M_UI.loreSaveBtn = loreSaveBtn;
    M_UI.loreSortBtn = loreSortBtn;
    M_UI.loreList = loreList;


      return {
        pane: paneLore,
        onShow() {
          renderLoreGlobalBar();
          if (!M_STATE.loreBooks.length) loadLoreBookList(true);
          else renderLoreEntries();
        },
        onRefresh() {
          loadLoreBookList(true);
          toast('已刷新世界书列表', 'info');
        },
        onDrawerClose() {
          if (M_UI.loreDropdown) M_UI.loreDropdown.classList.remove('is-open');
        },
        onClear() {
          if (M_UI.loreList) M_UI.loreList.textContent = '';
          if (M_UI.loreDropdown) M_UI.loreDropdown.classList.remove('is-open');
        },
        dispose() {
          closeLoreFullscreenEditor();
          if (hostDrawerEl && typeof hostDrawerEl.removeEventListener === 'function') {
            hostDrawerEl.removeEventListener('click', onHostDrawerClick);
          }
        },
      };
    },
  });
})();