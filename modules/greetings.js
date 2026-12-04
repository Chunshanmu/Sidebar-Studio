// SidebarStudio 扩展模块 · 开场白跳转 (Greetings)
// 上传至 GitHub 仓库 modules/greetings.js 即可在侧边栏 ≡ 菜单一键加载或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'greetings',
    tabId: 'greetings',
    label: 'Greetings',
    zhLabel: '开场白',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS, MENU_BARS_ICON,
        callScriptApi, hasScriptApi, estimateLoreTokens,
        closeScriptFullscreenEditor, closeAllStripPopovers, populateStripPopover,
      } = api;

      let disposed = false;
      const M_STATE = {
        greetingsCharName: '',
        greetingsItems: [],
        greetingsLoading: false,
        greetingsSearch: '',
        greetingsGroupFilter: 'ALL',
        greetingsExpandedIdx: -1,
        greetingsExpandedGroups: new Set(),
        greetingsDrafts: {},
      };
      const M_UI = {};

  const GR_META_TITLE_RE = /<!--\s*(?:title|t)\s*[:：]\s*([\s\S]*?)\s*-->/i;
  const GR_META_DESC_RE = /<!--\s*(?:description|desc|des|d)\s*[:：]\s*([\s\S]*?)\s*-->/i;
  const GR_META_GROUP_RE = /<!--\s*(?:group|grp|g)\s*[:：]\s*([\s\S]*?)\s*-->/i;

  function parseGreetingMetaAndBody(rawText) {
    const raw = String(rawText ?? '');
    const titleMatch = raw.match(GR_META_TITLE_RE);
    const descMatch = raw.match(GR_META_DESC_RE);
    const groupMatch = raw.match(GR_META_GROUP_RE);

    const title = titleMatch ? titleMatch[1].trim() : '';
    const desc = descMatch ? descMatch[1].trim() : '';
    const group = groupMatch ? groupMatch[1].trim() : '';

    let body = raw
      .replace(/^[ \t]*<!--\s*(?:title|t)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
      .replace(/^[ \t]*<!--\s*(?:description|desc|des|d)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
      .replace(/^[ \t]*<!--\s*(?:group|grp|g)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
      .replace(/<!--\s*(?:title|t)\s*[:：][\s\S]*?-->/gi, '')
      .replace(/<!--\s*(?:description|desc|des|d)\s*[:：][\s\S]*?-->/gi, '')
      .replace(/<!--\s*(?:group|grp|g)\s*[:：][\s\S]*?-->/gi, '');
    body = body.replace(/^\r?\n+/, '');

    return { raw, title, desc, group, body };
  }

  function serializeGreetingMetaAndBody(item) {
    const lines = [];
    const t = String(item.title || '').trim();
    const d = String(item.desc || '').trim();
    const g = String(item.group || '').trim();
    if (t) lines.push(`<!-- title: ${t} -->`);
    if (d) lines.push(`<!-- desc: ${d} -->`);
    if (g) lines.push(`<!-- group: ${g} -->`);
    const cleanBody = String(item.body ?? '');
    if (lines.length) {
      return cleanBody ? `${lines.join('\n')}\n${cleanBody}` : lines.join('\n');
    }
    return cleanBody;
  }

  function buildGreetingPreviewText(item) {
    const d = String(item.desc || '').trim();
    if (d) return d;
    const plain = String(item.body || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!plain) return '（空开场白）';
    return plain.length > 72 ? `${plain.slice(0, 72)}…` : plain;
  }

  function resolveCurrentGreetingCharName() {
    try {
      if (hasScriptApi('getCurrentCharacterName')) {
        const n = callScriptApi('getCurrentCharacterName');
        if (n) return String(n);
      }
    } catch (_) {}
    try {
      const c = ctx();
      if (c && c.characterId != null && c.characters && c.characters[c.characterId] && c.characters[c.characterId].name) {
        return String(c.characters[c.characterId].name);
      }
      if (c && c.name2) return String(c.name2);
    } catch (_) {}
    return '';
  }

  function getCurrentActiveSwipeId() {
    try {
      const c = ctx();
      if (c && Array.isArray(c.chat) && c.chat.length > 0 && c.chat[0]) {
        const sid = Number(c.chat[0].swipe_id);
        if (Number.isFinite(sid) && sid >= 0) return sid;
      }
    } catch (_) {}
    return -1;
  }

  async function loadCharacterGreetingsData(preserveView = true) {
    const charName = resolveCurrentGreetingCharName();
    if (!charName) {
      M_STATE.greetingsCharName = '';
      M_STATE.greetingsItems = [];
      M_STATE.greetingsDrafts = {};
      M_STATE.greetingsExpandedIdx = -1;
      renderGreetingsPage();
      return;
    }

    const sameChar = preserveView && M_STATE.greetingsCharName === charName;
    M_STATE.greetingsCharName = charName;
    M_STATE.greetingsLoading = true;
    if (!sameChar) {
      M_STATE.greetingsExpandedIdx = -1;
      M_STATE.greetingsDrafts = {};
      M_STATE.greetingsGroupFilter = 'ALL';
      M_STATE.greetingsExpandedGroups.clear();
    }
    renderGreetingsPage();

    try {
      let rawMessages = [];
      if (hasScriptApi('getCharacter')) {
        const charData = await callScriptApi('getCharacter', 'current');
        if (charData && Array.isArray(charData.first_messages) && charData.first_messages.length > 0) {
          rawMessages = [...charData.first_messages];
        } else if (charData) {
          const main = charData.first_mes ?? charData.data?.first_mes ?? '';
          const alts = charData.alternate_greetings ?? charData.data?.alternate_greetings ?? [];
          rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
        }
      } else if (hasScriptApi('getCharData')) {
        const rawChar = callScriptApi('getCharData', charName);
        if (rawChar) {
          const main = rawChar.first_mes ?? rawChar.data?.first_mes ?? '';
          const alts = rawChar.data?.alternate_greetings ?? rawChar.alternate_greetings ?? [];
          rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
        }
      } else {
        const c = ctx();
        const ch = c && c.characterId != null && c.characters ? c.characters[c.characterId] : null;
        if (ch) {
          const main = ch.first_mes ?? ch.data?.first_mes ?? '';
          const alts = ch.data?.alternate_greetings ?? ch.alternate_greetings ?? [];
          rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
        }
      }

      if (!rawMessages.length) rawMessages = [''];
      M_STATE.greetingsItems = rawMessages.map((msg) => ({
        ...parseGreetingMetaAndBody(msg),
        _modified: false,
      }));
    } catch (err) {
      M_STATE.greetingsItems = [];
      toast(`读取开场白失败：${err && err.message ? err.message : err}`, 'warning');
    } finally {
      M_STATE.greetingsLoading = false;
      renderGreetingsPage();
    }
  }

  async function saveCharacterGreetingsFourLayer(charName, items) {
    const messages = items.map((it) => (it._modified ? serializeGreetingMetaAndBody(it) : String(it.raw ?? serializeGreetingMetaAndBody(it))));
    const validMessages = messages.map((m) => String(m ?? ''));
    if (!validMessages.length) validMessages.push('');
    const mainMes = validMessages[0] ?? '';
    const altMes = validMessages.slice(1);

    let rawChar = null;
    try {
      if (hasScriptApi('getCharData')) {
        rawChar = callScriptApi('getCharData', charName);
      } else {
        const c = ctx();
        if (c && c.characterId != null && c.characters) rawChar = c.characters[c.characterId];
      }
      if (rawChar) {
        rawChar.first_mes = mainMes;
        if (!rawChar.data) rawChar.data = {};
        rawChar.data.first_mes = mainMes;
        rawChar.data.alternate_greetings = altMes;
        if (rawChar.alternate_greetings !== undefined) rawChar.alternate_greetings = altMes;
      }
    } catch (_) {}

    try {
      const jq = win.$ || window.$;
      if (jq && jq('#first_mes').length > 0) {
        jq('#first_mes').val(mainMes).trigger('input').trigger('change');
      } else {
        const firstMesEl = doc.getElementById('first_mes');
        if (firstMesEl) {
          firstMesEl.value = mainMes;
          const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
          firstMesEl.dispatchEvent(new EventCtor('input', { bubbles: true }));
          firstMesEl.dispatchEvent(new EventCtor('change', { bubbles: true }));
        }
      }
    } catch (_) {}

    if (hasScriptApi('getCharacter') && hasScriptApi('replaceCharacter')) {
      const charObj = await callScriptApi('getCharacter', charName);
      if (charObj) {
        charObj.first_messages = validMessages;
        charObj.first_mes = mainMes;
        charObj.alternate_greetings = altMes;
        if (charObj.data) {
          charObj.data.first_mes = mainMes;
          charObj.data.alternate_greetings = altMes;
        }
        await callScriptApi('replaceCharacter', charName, charObj, { render: 'immediate' });
      }
    }

    try {
      const evEmit = window.eventEmit || win.eventEmit;
      const tvEvents = window.tavern_events || win.tavern_events;
      const stObj = window.SillyTavern || win.SillyTavern;
      if (typeof evEmit === 'function' && tvEvents && tvEvents.CHARACTER_EDITED) {
        evEmit(tvEvents.CHARACTER_EDITED, { detail: { id: stObj?.characterId, character: rawChar } });
      }
    } catch (_) {}

    try {
      const builtinObj = window.builtin || win.builtin;
      if (builtinObj && typeof builtinObj.reloadAndRenderChatWithoutEvents === 'function') {
        await builtinObj.reloadAndRenderChatWithoutEvents();
      }
    } catch (_) {}

    items.forEach((it, i) => {
      it.raw = validMessages[i] ?? '';
      it._modified = false;
    });
    return validMessages;
  }

  async function jumpToGreetingSwipe(swipeId, triggerBtn = null) {
    if (triggerBtn) {
      triggerBtn.disabled = true;
    }
    try {
      if (hasScriptApi('setChatMessages')) {
        await callScriptApi('setChatMessages', [{
          message_id: 0,
          swipe_id: swipeId,
        }]);
        toast(`已跳转至第 #${swipeId + 1} 条开场白`, 'success');
        win.setTimeout(() => {
          if (!disposed && api.isTabActive('greetings')) renderGreetingsPage();
        }, 180);
        return true;
      }
      toast('当前环境未挂载 setChatMessages 接口，无法直接跳转', 'warning');
      return false;
    } catch (err) {
      toast(`跳转失败：${err && err.message ? err.message : '请确认当前处于角色聊天第 0 层'}`, 'warning');
      return false;
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
      }
    }
  }

  function openGreetingFullscreenEditor(idx, item, onSync) {
    closeScriptFullscreenEditor();
    const draft = M_STATE.greetingsDrafts[idx] || {
      title: item.title,
      group: item.group,
      desc: item.desc,
      body: item.body,
    };
    M_STATE.greetingsDrafts[idx] = draft;

    const wrap = h('div');
    wrap.id = 'usb-script-fs';

    const head = h('div', 'dlb-fs-head');
    const displayT = (draft.title || '').trim() || `开场白 #${idx + 1}`;
    head.append(h('div', 'dlb-fs-title', `#${idx + 1} ${displayT} · 完整查看与编辑`));
    const stat = h('span', 'dlb-fs-tok', `${estimateLoreTokens(draft.body || '')} Tokens`);
    head.append(stat);

    const ta = h('textarea', 'dlb-fs-ta');
    ta.placeholder = '输入开场白正文内容…';
    ta.value = draft.body || '';
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeScriptFullscreenEditor();
    });
    ta.addEventListener('input', () => {
      draft.body = ta.value;
      stat.textContent = `${estimateLoreTokens(ta.value)} Tokens`;
      if (typeof onSync === 'function') onSync(draft.body);
    });

    const foot = h('div', 'dlb-fs-foot');
    const backBtn = h('button', 'dlb-fs-btn', '返回侧边栏');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeScriptFullscreenEditor);

    const saveBtn = h('button', 'dlb-fs-btn is-primary', '保存修改');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = '保存中…';
      try {
        item.title = String(draft.title || '').trim();
        item.group = String(draft.group || '').trim();
        item.desc = String(draft.desc || '').trim();
        item.body = String(draft.body ?? '');
        item._modified = true;
        await saveCharacterGreetingsFourLayer(M_STATE.greetingsCharName, M_STATE.greetingsItems);
        delete M_STATE.greetingsDrafts[idx];
        closeScriptFullscreenEditor();
        renderGreetingsPage();
        toast(`已保存第 #${idx + 1} 条开场白`, 'success');
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = '保存修改';
        toast(`保存失败：${err && err.message ? err.message : err}`, 'warning');
      }
    });
    foot.append(backBtn, saveBtn);

    wrap.append(head, ta, foot);
    doc.body.append(wrap);
  }

  function renderGreetingsPage() {
    if (!M_UI.greetingsList) return;
    const charName = M_STATE.greetingsCharName;
    const items = M_STATE.greetingsItems || [];
    const activeSwipeId = getCurrentActiveSwipeId();

    if (M_UI.greetingsSummary) {
      if (!charName) M_UI.greetingsSummary.textContent = '未进入角色';
      else if (M_STATE.greetingsLoading) M_UI.greetingsSummary.textContent = `${charName} · 读取中…`;
      else M_UI.greetingsSummary.textContent = `${charName} · 共 ${items.length} 条开场白`;
    }

    M_UI.greetingsList.textContent = '';
    if (!charName) {
      if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
      M_UI.greetingsList.append(h('div', 'dlb-empty', '当前未进入角色聊天\n请先在酒馆或「Friends」页选择一位角色'));
      return;
    }
    if (M_STATE.greetingsLoading) {
      if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
      M_UI.greetingsList.append(h('div', 'dlb-empty', `正在读取「${charName}」的开场白…`));
      return;
    }
    if (!items.length) {
      if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
      M_UI.greetingsList.append(h('div', 'dlb-empty', '当前角色暂无开场白'));
      return;
    }

    const hasAnyGroup = items.some((it) => Boolean(String(it.group || '').trim()));
    const groups = [];
    if (hasAnyGroup) {
      const grpMap = new Map();
      const ungrouped = [];
      items.forEach((item, idx) => {
        const gName = String(item.group || '').trim();
        if (gName) {
          if (!grpMap.has(gName)) grpMap.set(gName, []);
          grpMap.get(gName).push({ item, idx });
        } else {
          ungrouped.push({ item, idx });
        }
      });
      for (const [gName, entries] of grpMap.entries()) {
        groups.push({ id: gName, name: gName, entries });
      }
      if (ungrouped.length) {
        groups.push({ id: '__ungrouped__', name: '未分组', entries: ungrouped });
      }
    } else {
      groups.push({
        id: '__all__',
        name: '全部开场白',
        entries: items.map((item, idx) => ({ item, idx })),
      });
    }

    const validGroupIds = new Set(groups.map((g) => g.id));
    if (M_STATE.greetingsGroupFilter !== 'ALL' && !validGroupIds.has(M_STATE.greetingsGroupFilter)) {
      M_STATE.greetingsGroupFilter = 'ALL';
    }

    if (M_UI.greetingsGroupRow && M_UI.greetingsGroupChips) {
      if (hasAnyGroup && groups.length > 1) {
        M_UI.greetingsGroupRow.style.display = '';
        M_UI.greetingsGroupChips.textContent = '';
        const popItems = [{ key: 'ALL', label: '全部分组', badge: String(items.length) }];
        const addGChip = (label, key) => {
          const b = h('button', 'dlb-chip' + (M_STATE.greetingsGroupFilter === key ? ' is-active' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            M_STATE.greetingsGroupFilter = key;
            closeAllStripPopovers('');
            renderGreetingsPage();
          });
          M_UI.greetingsGroupChips.append(b);
        };
        addGChip(`全部 (${items.length})`, 'ALL');
        groups.forEach((g) => {
          popItems.push({ key: g.id, label: g.name, badge: String(g.entries.length) });
          addGChip(`${g.name} (${g.entries.length})`, g.id);
        });
        populateStripPopover(M_UI.greetingsGroupPopover, popItems, M_STATE.greetingsGroupFilter, (picked) => {
          M_STATE.greetingsGroupFilter = picked;
          renderGreetingsPage();
        });
      } else {
        M_UI.greetingsGroupRow.style.display = 'none';
      }
    }

    const kw = String(M_STATE.greetingsSearch || '').trim().toLowerCase();
    const visibleGroups = M_STATE.greetingsGroupFilter === 'ALL'
      ? groups
      : groups.filter((g) => g.id === M_STATE.greetingsGroupFilter);

    const buildGreetingRow = ({ item, idx }) => {
      const isCurrent = activeSwipeId === idx;
      const isExp = M_STATE.greetingsExpandedIdx === idx;
      const draft = M_STATE.greetingsDrafts[idx];
      const isDirty = Boolean(
        draft && (
          draft.title !== item.title ||
          draft.group !== item.group ||
          draft.desc !== item.desc ||
          draft.body !== item.body
        )
      );

      const itemEl = h('div', 'usb-gr-item' + (isCurrent ? ' is-current' : '') + (isExp ? ' is-expanded' : ''));
      const row = h('div', 'usb-gr-row');

      const main = h('div', 'usb-gr-main');
      const titleLine = h('div', 'usb-gr-title-line');
      const idxBadge = h('span', 'usb-gr-idx' + (idx === 0 ? ' is-main' : ''), idx === 0 ? '#1 主' : `#${idx + 1}`);
      const displayTitle = String(item.title || '').trim() || `开场白 #${idx + 1}`;
      const titleEl = h('span', 'usb-gr-title', displayTitle);
      titleEl.title = displayTitle;
      titleLine.append(idxBadge, titleEl);
      if (isDirty) titleLine.append(h('span', 'usb-sc-dirty-tag', '未保存'));

      const previewStr = buildGreetingPreviewText(item);
      const descEl = h('div', 'usb-gr-desc', previewStr);
      descEl.title = previewStr;
      main.append(titleLine, descEl);

      const jumpBtn = h('button', 'usb-gr-jump-btn' + (isCurrent ? ' is-current' : ''));
      jumpBtn.type = 'button';
      jumpBtn.title = `跳转到第 #${idx + 1} 条开场白`;
      jumpBtn.innerHTML = isCurrent ? '<span>当前</span>' : `${ICONS.jump}<span>跳转</span>`;
      jumpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpToGreetingSwipe(idx, jumpBtn);
      });

      row.append(main, jumpBtn);
      row.addEventListener('click', () => {
        M_STATE.greetingsExpandedIdx = isExp ? -1 : idx;
        renderGreetingsPage();
      });
      itemEl.append(row);

      if (isExp) {
        const cur = draft || {
          title: item.title,
          group: item.group,
          desc: item.desc,
          body: item.body,
        };
        const editor = h('div', 'usb-gr-editor');

        const metaGrid = h('div', 'dlb-lore-grid-2');
        const fTitle = h('div', 'dlb-lore-field');
        fTitle.append(h('div', 'dlb-lore-lbl', '标题 (title)'));
        const titleIn = h('input', 'dlb-input');
        titleIn.type = 'text';
        titleIn.placeholder = `留空默认显示 开场白 #${idx + 1}`;
        titleIn.value = cur.title;
        titleIn.addEventListener('keydown', (e) => e.stopPropagation());
        fTitle.append(titleIn);

        const fGroup = h('div', 'dlb-lore-field');
        fGroup.append(h('div', 'dlb-lore-lbl', '分组 (group)'));
        const groupIn = h('input', 'dlb-input');
        groupIn.type = 'text';
        groupIn.placeholder = '留空为未分组…';
        groupIn.value = cur.group;
        groupIn.addEventListener('keydown', (e) => e.stopPropagation());
        fGroup.append(groupIn);
        metaGrid.append(fTitle, fGroup);

        const fDesc = h('div', 'dlb-lore-field');
        fDesc.append(h('div', 'dlb-lore-lbl', '描述 (description / desc)'));
        const descIn = h('input', 'dlb-input');
        descIn.type = 'text';
        descIn.placeholder = '留空时自动截取正文开头预览…';
        descIn.value = cur.desc;
        descIn.addEventListener('keydown', (e) => e.stopPropagation());
        fDesc.append(descIn);

        const bodyLbl = h('div', 'dlb-lore-lbl');
        const tokSpan = h('span', null, `完整内容 · ${estimateLoreTokens(cur.body)} Tokens`);
        const fsBtn = h('button', 'dlb-text-rst');
        fsBtn.type = 'button';
        fsBtn.innerHTML = `${ICONS.expand} 全屏编辑`;
        bodyLbl.append(tokSpan, fsBtn);

        const bodyTa = h('textarea', 'usb-gr-ta');
        bodyTa.placeholder = '输入开场白完整正文…';
        bodyTa.value = cur.body;
        bodyTa.addEventListener('keydown', (e) => e.stopPropagation());

        const actRow = h('div', 'dlb-btn-row');
        const rstBtn = h('button', 'dlb-btn is-sm', '还原');
        rstBtn.type = 'button';
        rstBtn.disabled = !isDirty;

        const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存修改');
        saveBtn.type = 'button';
        saveBtn.disabled = !isDirty;

        const syncDraft = () => {
          const nextD = {
            title: titleIn.value,
            group: groupIn.value,
            desc: descIn.value,
            body: bodyTa.value,
          };
          const same =
            nextD.title === item.title &&
            nextD.group === item.group &&
            nextD.desc === item.desc &&
            nextD.body === item.body;
          if (same) delete M_STATE.greetingsDrafts[idx];
          else M_STATE.greetingsDrafts[idx] = nextD;
          tokSpan.textContent = `完整内容 · ${estimateLoreTokens(bodyTa.value)} Tokens`;
          saveBtn.disabled = same;
          rstBtn.disabled = same;
        };

        titleIn.addEventListener('input', syncDraft);
        groupIn.addEventListener('input', syncDraft);
        descIn.addEventListener('input', syncDraft);
        bodyTa.addEventListener('input', () => {
          const val = bodyTa.value;
          if (GR_META_TITLE_RE.test(val) || GR_META_DESC_RE.test(val) || GR_META_GROUP_RE.test(val)) {
            const parsed = parseGreetingMetaAndBody(val);
            if (parsed.title) titleIn.value = parsed.title;
            if (parsed.group) groupIn.value = parsed.group;
            if (parsed.desc) descIn.value = parsed.desc;
            bodyTa.value = parsed.body;
          }
          syncDraft();
        });

        fsBtn.addEventListener('click', () => {
          syncDraft();
          openGreetingFullscreenEditor(idx, item, (newBody) => {
            bodyTa.value = newBody;
            syncDraft();
          });
        });

        rstBtn.addEventListener('click', () => {
          delete M_STATE.greetingsDrafts[idx];
          renderGreetingsPage();
          toast('已放弃未保存修改', 'info');
        });

        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          saveBtn.textContent = '保存中…';
          try {
            item.title = titleIn.value.trim();
            item.group = groupIn.value.trim();
            item.desc = descIn.value.trim();
            item.body = bodyTa.value;
            item._modified = true;
            await saveCharacterGreetingsFourLayer(M_STATE.greetingsCharName, M_STATE.greetingsItems);
            delete M_STATE.greetingsDrafts[idx];
            if (item.group) M_STATE.greetingsExpandedGroups.add(item.group);
            renderGreetingsPage();
            toast(`已保存第 #${idx + 1} 条开场白`, 'success');
          } catch (err) {
            saveBtn.disabled = false;
            saveBtn.textContent = '保存修改';
            toast(`保存失败：${err && err.message ? err.message : err}`, 'warning');
          }
        });

        actRow.append(rstBtn, saveBtn);
        editor.append(metaGrid, fDesc, bodyLbl, bodyTa, actRow);
        itemEl.append(editor);
      }

      return itemEl;
    };

    const frag = doc.createDocumentFragment();
    let shownCount = 0;

    visibleGroups.forEach((grp) => {
      const filtered = grp.entries.filter(({ item, idx }) => {
        if (!kw) return true;
        return (
          grp.name.toLowerCase().includes(kw) ||
          String(item.title || '').toLowerCase().includes(kw) ||
          String(item.desc || '').toLowerCase().includes(kw) ||
          String(item.body || '').toLowerCase().includes(kw) ||
          String(idx + 1).includes(kw)
        );
      });
      if (!filtered.length) return;
      shownCount += filtered.length;

      if (!hasAnyGroup) {
        const box = h('div', 'usb-bind-group');
        const body = h('div', 'usb-bind-group-body');
        body.style.borderTop = 'none';
        filtered.forEach((entry) => body.append(buildGreetingRow(entry)));
        box.append(body);
        frag.append(box);
        return;
      }

      const hasExpandedChild = filtered.some((en) => en.idx === M_STATE.greetingsExpandedIdx);
      const hasCurrentChild = filtered.some((en) => en.idx === activeSwipeId);
      const isCol = !kw && M_STATE.greetingsGroupFilter === 'ALL' && !hasExpandedChild && !hasCurrentChild && !M_STATE.greetingsExpandedGroups.has(grp.id) && groups.length > 1;
      const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
      const hdr = h('div', 'usb-bind-group-hdr');
      const hdrL = h('div', 'usb-bind-group-hdr-l');
      hdrL.append(h('span', 'usb-bind-group-hdr-name', grp.name));
      const hdrR = h('div', 'usb-bind-group-hdr-r');
      hdrR.append(h('span', null, `${filtered.length} 条`));
      hdr.append(hdrL, hdrR);
      hdr.addEventListener('click', () => {
        const nowCol = box.classList.toggle('is-collapsed');
        if (nowCol) M_STATE.greetingsExpandedGroups.delete(grp.id);
        else M_STATE.greetingsExpandedGroups.add(grp.id);
      });

      const body = h('div', 'usb-bind-group-body');
      filtered.forEach((entry) => body.append(buildGreetingRow(entry)));
      box.append(hdr, body);
      frag.append(box);
    });

    if (!shownCount) {
      M_UI.greetingsList.append(h('div', 'dlb-empty', kw ? `没有找到包含「${M_STATE.greetingsSearch.trim()}」的开场白` : '暂无可显示的开场白'));
      return;
    }

    M_UI.greetingsList.append(frag);
  }


      // Build pane DOM
    const paneGreetings = h('div', 'dlb-pane');
    const greetingsToolCard = h('div', 'dlb-card');
    const greetingsHeadRow = h('div', 'dlb-img-head');
    greetingsHeadRow.style.marginBottom = '7px';
    const greetingsSummary = h('span', 'dlb-img-title', '开场白跳转');
    const greetingsRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
    greetingsRefreshSm.type = 'button';
    greetingsRefreshSm.addEventListener('click', () => {
      loadCharacterGreetingsData(false);
      toast('已刷新开场白列表', 'info');
    });
    greetingsHeadRow.append(greetingsSummary, greetingsRefreshSm);

    const greetingsSearchIn = h('input', 'dlb-input');
    greetingsSearchIn.type = 'search';
    greetingsSearchIn.placeholder = '搜索开场白标题、分组、描述或正文…';
    greetingsSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    greetingsSearchIn.addEventListener('input', () => {
      M_STATE.greetingsSearch = greetingsSearchIn.value;
      renderGreetingsPage();
    });

    const greetingsGroupRow = h('div', 'usb-hscroll-row');
    greetingsGroupRow.style.marginTop = '7px';
    greetingsGroupRow.style.display = 'none';
    const greetingsGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
    greetingsGroupMenuBtn.type = 'button';
    greetingsGroupMenuBtn.title = '展开开场白分组列表';
    greetingsGroupMenuBtn.innerHTML = MENU_BARS_ICON;
    greetingsGroupMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.toggleStripPopover('greetingsGroups');
    });
    const greetingsGroupChips = h('div', 'usb-hscroll-strip');
    const greetingsGroupPopover = h('div', 'usb-strip-popover');
    greetingsGroupPopover.addEventListener('click', (e) => e.stopPropagation());
    greetingsGroupRow.append(greetingsGroupMenuBtn, greetingsGroupChips, greetingsGroupPopover);
    greetingsToolCard.append(greetingsHeadRow, greetingsSearchIn, greetingsGroupRow);

    const greetingsList = h('div');
    const greetingsFootNote = h(
      'div',
      'usb-bind-foot-note',
      '点右侧「跳转」瞬切开场白 · 点击条目可完整查看、编辑并保存'
    );
    paneGreetings.append(greetingsToolCard, greetingsList, greetingsFootNote);

      M_UI.greetingsSummary = greetingsSummary;
      M_UI.greetingsGroupRow = greetingsGroupRow;
      M_UI.greetingsGroupMenuBtn = greetingsGroupMenuBtn;
      M_UI.greetingsGroupChips = greetingsGroupChips;
      M_UI.greetingsGroupPopover = greetingsGroupPopover;
      M_UI.greetingsList = greetingsList;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('greetingsGroups', greetingsGroupMenuBtn, greetingsGroupPopover);
      }

      return {
        pane: paneGreetings,
        onShow() {
          loadCharacterGreetingsData(true);
        },
        onRefresh() {
          loadCharacterGreetingsData(false);
          toast('已刷新角色开场白列表', 'info');
        },
        onChatChanged() {
          loadCharacterGreetingsData(false);
        },
        onClear() {
          if (M_UI.greetingsList) M_UI.greetingsList.textContent = '';
          if (M_UI.greetingsGroupChips) M_UI.greetingsGroupChips.textContent = '';
        },
        dispose() {
          disposed = true;
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('greetingsGroups', null, null);
          }
        },
      };
    },
  });
})();
