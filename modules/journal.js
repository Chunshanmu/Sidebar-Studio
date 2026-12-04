// SidebarStudio 扩展模块 · 会话记录 (Journal)
// 上传至 GitHub 仓库 modules/journal.js 即可在侧边栏 ≡ 菜单一键加载或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'journal',
    tabId: 'journal',
    label: 'Journal',
    zhLabel: '会话记录',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS,
        showPopup, closePopup, toggleDrawer,
      } = api;

      const KEY_ALIAS = 'usb-chat-aliases';
      const KEY_PINS = 'usb-chat-pins';

      const M_STATE = {
        chatFilter: '',
        chats: [],
        chatsLoading: false,
        openActionChatId: null,
      };
      const M_UI = {};

  function stripJsonl(name) {
    return String(name || '').replace(/\.jsonl$/i, '');
  }

  function loadJsonLS(key) {
    try { return JSON.parse(win.localStorage.getItem(key) || '{}') || {}; } catch (_) { return {}; }
  }

  function saveJsonLS(key, obj) {
    try { win.localStorage.setItem(key, JSON.stringify(obj)); } catch (_) {}
  }

  function loadAliases() {
    return loadJsonLS(KEY_ALIAS);
  }

  function saveAlias(chatId, title) {
    const map = loadAliases();
    if (title) map[chatId] = title;
    else delete map[chatId];
    saveJsonLS(KEY_ALIAS, map);
  }

  function loadPins() {
    return loadJsonLS(KEY_PINS);
  }

  function togglePin(chatId) {
    const pins = loadPins();
    if (pins[chatId]) delete pins[chatId];
    else pins[chatId] = Date.now();
    saveJsonLS(KEY_PINS, pins);
  }

  function parseTimestampMs(raw) {
    if (!raw) return 0;
    if (typeof raw === 'number' && isFinite(raw)) return raw;
    const s = String(raw).trim();
    if (!s) return 0;
    const m = s.match(/(\d{4})[-_/](\d{1,2})[-_/](\d{1,2})\s*@?\s*(\d{1,2})h\s*(\d{1,2})m(?:\s*(\d{1,2})s)?/i);
    if (m) {
      const dt = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
      if (!isNaN(dt.getTime())) return dt.getTime();
    }
    const direct = Date.parse(s);
    if (!isNaN(direct)) return direct;
    const norm = Date.parse(s.replace(/(\d)(am|pm)\b/i, '$1 $2'));
    return !isNaN(norm) ? norm : 0;
  }

  function formatTimeShort(rawDate, fallback) {
    const ms = parseTimestampMs(rawDate) || parseTimestampMs(fallback);
    if (ms > 0) {
      const d = new Date(ms);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    return rawDate ? String(rawDate).slice(0, 16) : '';
  }

  function parseChatDisplay(rawFileName, charName) {
    const cleanId = stripJsonl(rawFileName);
    const aliases = loadAliases();
    const isBranch = /branch|分支|checkpoint|备份/i.test(cleanId);
    if (aliases[cleanId]) return { title: aliases[cleanId], isBranch, rawId: cleanId };
    let rest = cleanId;
    if (charName && rest.toLowerCase().startsWith(charName.toLowerCase())) {
      rest = rest.slice(charName.length).replace(/^\s*[-_—–:]+\s*/, '');
    }
    const tm = rest.match(/^(\d{4})[-_](\d{1,2})[-_](\d{1,2})\s*@?\s*(\d{1,2})h\s*(\d{1,2})m/i);
    if (tm) {
      return {
        title: `新对话 · ${String(tm[2]).padStart(2, '0')}/${String(tm[3]).padStart(2, '0')} ${String(tm[4]).padStart(2, '0')}:${String(tm[5]).padStart(2, '0')}`,
        isBranch,
        rawId: cleanId,
      };
    }
    return { title: rest || cleanId, isBranch, rawId: cleanId };
  }

  async function fetchCharacterChats() {
    const c = ctx();
    if (!c) return [];
    if (c.characterId != null && c.characters && c.characters[c.characterId]) {
      const ch = c.characters[c.characterId];
      try {
        const headers = c.getRequestHeaders ? c.getRequestHeaders() : { 'Content-Type': 'application/json' };
        const resp = await win.fetch('/api/characters/chats', {
          method: 'POST',
          headers,
          body: JSON.stringify({ avatar_url: ch.avatar }),
        });
        if (!resp.ok) return [];
        const data = await resp.json();
        const arr = Array.isArray(data) ? data : Object.values(data || {});
        return arr
          .filter((x) => x && x.file_name)
          .map((x) => ({
            fileName: x.file_name,
            chatId: stripJsonl(x.file_name),
            fileSize: x.file_size || '',
            items: x.chat_items != null ? x.chat_items : '',
            lastMes: x.last_mes || '',
          }));
      } catch (_) {
        return [];
      }
    }
    if (c.groupId && Array.isArray(c.groups)) {
      const grp = c.groups.find((g) => g.id === c.groupId);
      if (grp && Array.isArray(grp.chats)) {
        return grp.chats.map((cid) => ({
          fileName: cid,
          chatId: stripJsonl(cid),
          fileSize: '',
          items: '',
          lastMes: '',
        }));
      }
    }
    return [];
  }

  async function switchToChat(chatId) {
    const c = ctx();
    if (!c) return;
    const currentId = c.getCurrentChatId ? stripJsonl(c.getCurrentChatId()) : '';
    if (currentId === chatId) {
      toggleDrawer(false);
      return;
    }
    try {
      if (c.groupId && typeof c.openGroupChat === 'function') {
        await c.openGroupChat(c.groupId, chatId);
      } else if (typeof c.openCharacterChat === 'function') {
        await c.openCharacterChat(chatId);
      } else if (typeof c.executeSlashCommandsWithOptions === 'function') {
        await c.executeSlashCommandsWithOptions(`/chat-switch ${chatId}`);
      }
      toggleDrawer(false);
    } catch (_) {
      toast('切换会话失败', 'warning');
    }
  }

  function startNewChat() {
    const nativeBtn = doc.getElementById('option_start_new_chat');
    if (nativeBtn) {
      nativeBtn.click();
      toggleDrawer(false);
      return;
    }
    const c = ctx();
    if (c && typeof c.startNewChat === 'function') {
      c.startNewChat();
      toggleDrawer(false);
    }
  }

  function openNativeChatManager() {
    toggleDrawer(false);
    const nativeBtn = doc.getElementById('option_select_chat');
    if (nativeBtn) nativeBtn.click();
  }

  async function renameChat(item, rawNewName) {
    const trimmed = String(rawNewName || '').trim();
    if (!trimmed) {
      saveAlias(item.chatId, '');
      renderChatList();
      return;
    }
    const safeBase = trimmed.replace(/[\\/:*?"<>|]/g, '_').trim() || '新对话';
    const c = ctx();
    const ch = c && c.characterId != null && c.characters ? c.characters[c.characterId] : null;
    if (c && ch && safeBase !== item.chatId) {
      try {
        const headers = c.getRequestHeaders ? c.getRequestHeaders() : { 'Content-Type': 'application/json' };
        const origFile = item.fileName.endsWith('.jsonl') ? item.fileName : `${item.fileName}.jsonl`;
        const resp = await win.fetch('/api/chats/rename', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            is_group: Boolean(c.groupId),
            avatar_url: ch.avatar,
            original_file: origFile,
            renamed_file: `${safeBase}.jsonl`,
          }),
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          const finalId = stripJsonl(data.sanitizedFileName || safeBase);
          const pins = loadPins();
          if (pins[item.chatId]) {
            pins[finalId] = pins[item.chatId];
            delete pins[item.chatId];
            saveJsonLS(KEY_PINS, pins);
          }
          saveAlias(item.chatId, '');
          if (trimmed !== finalId) saveAlias(finalId, trimmed);
          if (item.isActive) {
            ch.chat = finalId;
            if (c.chatMetadata) c.chatMetadata.chat_id_hash = finalId;
            if (c.saveSettingsDebounced) c.saveSettingsDebounced();
          }
          toast('会话已重命名', 'success');
          await refreshChats();
          return;
        }
      } catch (_) {}
    }
    saveAlias(item.chatId, trimmed);
    toast('已保存本地会话别名', 'info');
    renderChatList();
  }

  async function deleteChat(item) {
    const c = ctx();
    if (!c || c.characterId == null) return;
    const ch = c.characters && c.characters[c.characterId];
    if (!ch) return;
    try {
      const headers = c.getRequestHeaders ? c.getRequestHeaders() : { 'Content-Type': 'application/json' };
      const fileWithExt = item.fileName.endsWith('.jsonl') ? item.fileName : `${item.fileName}.jsonl`;
      const resp = await win.fetch('/api/chats/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ chatfile: fileWithExt, avatar_url: ch.avatar }),
      });
      if (resp.ok) {
        saveAlias(item.chatId, '');
        const pins = loadPins();
        if (pins[item.chatId]) {
          delete pins[item.chatId];
          saveJsonLS(KEY_PINS, pins);
        }
        toast('已删除会话', 'info');
        await refreshChats();
      } else {
        toast('删除失败', 'warning');
      }
    } catch (_) {
      toast('删除请求异常', 'warning');
    }
  }

  function renderCharHeader() {
    const c = ctx();
    if (!M_UI.charName) return;
    if (c && c.characterId != null && c.characters && c.characters[c.characterId]) {
      const ch = c.characters[c.characterId];
      const thumb = c.getThumbnailUrl
        ? c.getThumbnailUrl('avatar', ch.avatar)
        : `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`;
      if (M_UI.charImg.getAttribute('src') !== thumb) M_UI.charImg.src = thumb;
      M_UI.charAvatarWrap.style.display = '';
      M_UI.charName.textContent = ch.name || '未命名角色';
      M_UI.charSub.textContent = `${M_STATE.chats.length} 篇历史记录`;
      M_UI.newChatBtn.disabled = false;
    } else if (c && c.groupId && Array.isArray(c.groups)) {
      const grp = c.groups.find((g) => g.id === c.groupId);
      M_UI.charAvatarWrap.style.display = 'none';
      M_UI.charName.textContent = (grp && grp.name) || '群聊会话';
      M_UI.charSub.textContent = `${M_STATE.chats.length} 个群聊记录`;
      M_UI.newChatBtn.disabled = false;
    } else {
      M_UI.charAvatarWrap.style.display = 'none';
      M_UI.charName.textContent = '未进入角色';
      M_UI.charSub.textContent = '可先在 Friends 页选择好友';
      M_UI.newChatBtn.disabled = true;
    }
  }

  function renderChatList() {
    if (!M_UI.chatList) return;
    M_UI.chatList.textContent = '';
    const c = ctx();
    if (!c || (c.characterId == null && !c.groupId)) {
      M_UI.chatList.append(h('li', 'dlb-empty', '当前处于欢迎页\n请先在「Friends」页选择一位好友开始聊天'));
      return;
    }
    if (M_STATE.chatsLoading) {
      M_UI.chatList.append(h('li', 'dlb-empty', '正在读取会话记录…'));
      return;
    }

    const chName = c.characters && c.characters[c.characterId] ? c.characters[c.characterId].name : '';
    const currentId = c.getCurrentChatId ? stripJsonl(c.getCurrentChatId()) : '';
    const pins = loadPins();
    const q = M_STATE.chatFilter.trim().toLowerCase();

    const enriched = M_STATE.chats.map((it) => {
      const info = parseChatDisplay(it.fileName, chName);
      const pinTime = pins[it.chatId] || 0;
      const isActive = it.chatId === currentId;
      const lastTimeMs = parseTimestampMs(it.lastMes) || parseTimestampMs(it.fileName);
      return {
        ...it,
        displayTitle: info.title,
        isBranch: info.isBranch,
        isActive,
        isPinned: pinTime > 0,
        pinTime,
        lastTimeMs,
      };
    });

    enriched.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.isPinned && b.isPinned) return b.pinTime - a.pinTime;
      if (b.lastTimeMs !== a.lastTimeMs) return b.lastTimeMs - a.lastTimeMs;
      return String(b.chatId).localeCompare(String(a.chatId));
    });

    const filtered = q
      ? enriched.filter((it) => it.displayTitle.toLowerCase().includes(q) || it.chatId.toLowerCase().includes(q))
      : enriched;

    if (!filtered.length) {
      M_UI.chatList.append(h('li', 'dlb-empty', q ? '没有匹配的会话记录' : '暂无历史会话'));
      return;
    }

    const frag = doc.createDocumentFragment();
    filtered.forEach((it) => {
      const isActionsOpen = M_STATE.openActionChatId === it.chatId;
      const cls =
        'dlb-chat-item' +
        (it.isActive ? ' is-active' : '') +
        (it.isPinned ? ' is-pinned' : '') +
        (isActionsOpen ? ' is-actions-open' : '');
      const li = h('li', cls);

      const topRow = h('div', 'dlb-chat-row-top');
      const titleWrap = h('div', 'dlb-chat-title-wrap');
      if (it.isActive) titleWrap.append(h('span', 'dlb-pill is-dark', '当前'));
      if (it.isBranch) titleWrap.append(h('span', 'dlb-pill', '分支'));
      titleWrap.append(h('span', 'dlb-chat-title', it.displayTitle));

      const moreBtn = h('button', 'dlb-chat-more');
      moreBtn.type = 'button';
      moreBtn.title = '置顶 / 重命名 / 删除';
      moreBtn.innerHTML = ICONS.more;
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        M_STATE.openActionChatId = M_STATE.openActionChatId === it.chatId ? null : it.chatId;
        renderChatList();
      });
      topRow.append(titleWrap, moreBtn);

      const metaRow = h('div', 'dlb-chat-meta');
      metaRow.append(
        h('span', null, it.items !== '' ? `${it.items} 条消息` : '会话记录'),
        h('span', null, formatTimeShort(it.lastMes, it.fileName) || it.fileSize || '')
      );

      const actRow = h('div', 'dlb-chat-actions');
      const pinBtn = h('button', 'dlb-btn is-sm', it.isPinned ? '取消置顶' : '置顶');
      pinBtn.type = 'button';
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePin(it.chatId);
        M_STATE.openActionChatId = null;
        renderChatList();
      });

      const renBtn = h('button', 'dlb-btn is-sm', '重命名');
      renBtn.type = 'button';
      renBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        M_STATE.openActionChatId = null;
        renderChatList();
        openRenameChatPopup(it);
      });

      const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
      delBtn.type = 'button';
      delBtn.disabled = it.isActive;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (it.isActive) return;
        M_STATE.openActionChatId = null;
        renderChatList();
        openDeleteChatPopup(it);
      });

      actRow.append(pinBtn, renBtn, delBtn);
      li.append(topRow, metaRow, actRow);

      li.addEventListener('click', () => {
        if (M_STATE.openActionChatId === it.chatId) {
          M_STATE.openActionChatId = null;
          renderChatList();
          return;
        }
        switchToChat(it.chatId);
      });

      li.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        M_STATE.openActionChatId = M_STATE.openActionChatId === it.chatId ? null : it.chatId;
        renderChatList();
      });

      frag.append(li);
    });
    M_UI.chatList.append(frag);
  }

  async function refreshChats() {
    M_STATE.chatsLoading = true;
    renderCharHeader();
    renderChatList();
    M_STATE.chats = await fetchCharacterChats();
    M_STATE.chatsLoading = false;
    renderCharHeader();
    renderChatList();
  }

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


  function openRenameChatPopup(item) {
    const title = h('div', 'dlb-pop-title', '重命名会话');
    const inp = h('input', 'dlb-input');
    inp.type = 'text';
    inp.value = loadAliases()[item.chatId] || item.displayTitle;
    inp.placeholder = '输入新会话标题（留空恢复默认）';
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') saveBtn.click();
      if (e.key === 'Escape') closePopup();
    });

    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const saveBtn = h('button', 'dlb-btn is-primary', '保存');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      await renameChat(item, inp.value);
      closePopup();
    });
    btns.append(cancelBtn, saveBtn);
    showPopup([title, inp, btns]);
  }

  function openDeleteChatPopup(item) {
    const title = h('div', 'dlb-pop-title', '删除会话');
    const desc = h('div', 'dlb-pop-desc', `确定要永久删除「${item.displayTitle}」吗？此操作无法撤销。`);
    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-danger', '确认删除');
    okBtn.type = 'button';
    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      await deleteChat(item);
      closePopup();
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, desc, btns]);
  }


      // Build pane DOM
    const paneJournal = h('div', 'dlb-pane');
    const charCard = h('div', 'dlb-card dlb-char-head');
    const charAvatarWrap = h('div', 'dlb-char-avatar');
    const charImg = h('img');
    charImg.alt = '';
    charAvatarWrap.append(charImg);
    const charMeta = h('div', 'dlb-char-meta');
    const charName = h('div', 'dlb-char-name', '加载中…');
    const charSub = h('div', 'dlb-char-sub', '会话记录');
    charMeta.append(charName, charSub);
    const newChatBtn = h('button', 'dlb-btn is-primary');
    newChatBtn.type = 'button';
    newChatBtn.innerHTML = `${ICONS.plus}<span>新建</span>`;
    newChatBtn.addEventListener('click', startNewChat);
    charCard.append(charAvatarWrap, charMeta, newChatBtn);

    const searchIn = h('input', 'dlb-input');
    searchIn.type = 'text';
    searchIn.placeholder = '搜索会话标题或分支…';
    searchIn.addEventListener('keydown', (e) => e.stopPropagation());
    searchIn.addEventListener('input', () => {
      M_STATE.chatFilter = searchIn.value;
      renderChatList();
    });

    const chatList = h('ul', 'dlb-chat-list');
    const nativeBtn = h('button', 'dlb-foot-link', '打开原生聊天记录管理');
    nativeBtn.type = 'button';
    nativeBtn.addEventListener('click', openNativeChatManager);
    paneJournal.append(charCard, searchIn, chatList, nativeBtn);

      M_UI.charAvatarWrap = charAvatarWrap;
      M_UI.charImg = charImg;
      M_UI.charName = charName;
      M_UI.charSub = charSub;
      M_UI.newChatBtn = newChatBtn;
      M_UI.chatList = chatList;

      return {
        pane: paneJournal,
        onShow() {
          refreshChats();
        },
        onRefresh() {
          refreshChats();
          toast('已刷新会话列表', 'info');
        },
        onChatChanged() {
          refreshChats();
        },
        onDrawerClose() {
          M_STATE.openActionChatId = null;
        },
        onClear() {
          if (M_UI.chatList) M_UI.chatList.textContent = '';
        },
        dispose() {
          M_STATE.openActionChatId = null;
        },
      };
    },
  });
})();
