// SidebarStudio 扩展模块 · API 连接 (API)
// 上传至 GitHub 仓库 modules/api.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'api',
    tabId: 'api',
    label: 'API',
    zhLabel: 'API 连接',
    version: '1.1',
    mount(api) {
      const {
        h, doc, win, ctx, toast, VERSION, MENU_BARS_ICON,
        API_SOURCES, API_QUICK_GROUPS,
        getApiSourceMeta, inferApiGroupFromInfo,
        normalizeApiVault, normalizeApiGroups, getAllApiCustomGroups,
        persistApiVault, downloadJsonFile,
        showPopup, closePopup,
        createCustomSelect, closeAllCustomSelects,
        closeAllStripPopovers, populateStripPopover, startListDragSession,
      } = api;

      const ACTIVE_ID_STORAGE_KEY = 'usb_studio_api_active_id';
      function loadSavedActiveApiId() {
        try {
          return String((win && win.localStorage && win.localStorage.getItem(ACTIVE_ID_STORAGE_KEY)) || '');
        } catch (_) {
          return '';
        }
      }

      let disposed = false;
      const M_STATE = {
        apiActiveId: loadSavedActiveApiId(),
        apiGroupFilter: 'ALL',
        apiSearch: '',
        apiExpandedId: '',
        apiExpandedGroups: new Set(),
        apiSortMode: false,
        get apiVault() { return api.getApiVault(); },
        set apiVault(v) { api.setApiVault(v); },
        get apiGroups() { return api.getApiGroups(); },
        set apiGroups(g) { api.setApiGroups(g); },
      };
      const M_UI = {};

      function saveActiveApiId(id) {
        M_STATE.apiActiveId = String(id || '');
        try {
          if (win && win.localStorage) {
            if (M_STATE.apiActiveId) win.localStorage.setItem(ACTIVE_ID_STORAGE_KEY, M_STATE.apiActiveId);
            else win.localStorage.removeItem(ACTIVE_ID_STORAGE_KEY);
          }
        } catch (_) {}
      }

      function normalizeUrlForCompare(u) {
        return String(u || '').trim().replace(/\/+$/, '');
      }

      function isRecordMatchingLiveBasic(rec, live) {
        if (!rec || !live) return false;
        if (live.source !== rec.source) return false;
        if (rec.model && live.model !== rec.model) return false;
        if (rec.url && normalizeUrlForCompare(live.url) !== normalizeUrlForCompare(rec.url)) return false;
        return true;
      }

      function findMatchedSavedApi(vault, live, activeId) {
        if (!Array.isArray(vault) || !vault.length) return null;
        const basicMatches = vault.filter((rec) => isRecordMatchingLiveBasic(rec, live));
        if (!basicMatches.length) return null;

        let candidates = basicMatches;
        const liveKey = String((live && live.apiKey) || '').trim();
        if (liveKey) {
          const exactKeyMatches = basicMatches.filter((rec) => String(rec.apiKey || '').trim() === liveKey);
          if (exactKeyMatches.length) {
            candidates = exactKeyMatches;
          } else {
            const keylessMatches = basicMatches.filter((rec) => !String(rec.apiKey || '').trim());
            if (keylessMatches.length) {
              candidates = keylessMatches;
            } else {
              return null;
            }
          }
        }

        if (activeId) {
          const hitActive = candidates.find((rec) => rec.id === activeId);
          if (hitActive) return hitActive;
        }

        if (candidates.length === 1) return candidates[0];

        // 多条配置同源/同地址/同模型但密钥不同，且无法通过当前密钥或上次切换记录唯一确定时，
        // 不误判为全部“当前”
        const distinctKeys = new Set(candidates.map((rec) => String(rec.apiKey || '').trim()));
        if (distinctKeys.size > 1) return null;

        return candidates[0];
      }

  function getLiveSillyTavernApiState() {
    const c = ctx();
    const oai = (c && c.chatCompletionSettings) || {};
    const mainApiEl = doc.querySelector('#main_api');
    const srcEl = doc.querySelector('#chat_completion_source');
    const mainApi = (mainApiEl && mainApiEl.value) || (c && c.mainApi) || 'openai';
    const source = (srcEl && srcEl.value) || oai.chat_completion_source || 'custom';
    const meta = getApiSourceMeta(source);

    let url = '';
    if (source === 'custom') {
      const el = doc.querySelector('#custom_api_url_text');
      url = String((el && el.value) || oai.custom_url || '').trim();
    } else {
      const el = doc.querySelector('#openai_reverse_proxy');
      url = String((el && el.value) || oai.reverse_proxy || '').trim();
    }

    let model = '';
    const mEl = meta.modelSel ? doc.querySelector(meta.modelSel) : null;
    if (mEl && mEl.value) model = String(mEl.value).trim();
    if (!model && meta.modelField && oai[meta.modelField]) model = String(oai[meta.modelField]).trim();
    if (!model && source === 'custom') {
      const mSel = doc.querySelector('#model_custom_select');
      if (mSel && mSel.value) model = String(mSel.value).trim();
    }

    let apiKey = '';
    try {
      const keyEl = meta.keySel ? doc.querySelector(meta.keySel) : null;
      if (keyEl && keyEl.value) apiKey = String(keyEl.value).trim();
    } catch (_) {}

    let selectedProfileName = '';
    let selectedProfileId = '';
    try {
      const cm = c && c.extensionSettings && c.extensionSettings.connectionManager;
      if (cm && cm.selectedProfile && Array.isArray(cm.profiles)) {
        const hit = cm.profiles.find((p) => String(p.id) === String(cm.selectedProfile));
        if (hit) {
          selectedProfileId = String(hit.id);
          selectedProfileName = String(hit.name || '');
        }
      }
      if (!selectedProfileName) {
        const pSel = doc.querySelector('#connection_profiles');
        if (pSel && pSel.selectedOptions && pSel.selectedOptions[0] && pSel.value) {
          selectedProfileId = String(pSel.value);
          selectedProfileName = String(pSel.selectedOptions[0].textContent || '').trim();
        }
      }
    } catch (_) {}

    return { mainApi, source, meta, url, model, apiKey, selectedProfileId, selectedProfileName };
  }

  function getNativeConnectionProfiles() {
    const out = [];
    const seen = new Set();
    try {
      const c = ctx();
      const cm = c && c.extensionSettings && c.extensionSettings.connectionManager;
      const list = Array.isArray(cm && cm.profiles) ? cm.profiles : [];
      list.forEach((p) => {
        if (!p || !p.name) return;
        const id = String(p.id || p.name);
        if (seen.has(id)) return;
        seen.add(id);
        out.push({
          id,
          name: String(p.name).trim(),
          api: String(p.api || p.mode || '').trim(),
          model: String(p.model || '').trim(),
          url: String(p['api-url'] || p.api_url || p.proxy || '').trim(),
          isSelected: Boolean(cm.selectedProfile && String(cm.selectedProfile) === id),
        });
      });
    } catch (_) {}

    if (!out.length) {
      try {
        const pSel = doc.querySelector('#connection_profiles');
        if (pSel) {
          Array.from(pSel.options || []).forEach((opt) => {
            const val = String(opt.value || '').trim();
            const label = String(opt.textContent || '').trim();
            if (!val || !label || label === '<None>' || label === 'None' || label === '无') return;
            if (seen.has(val)) return;
            seen.add(val);
            out.push({
              id: val,
              name: label,
              api: '',
              model: '',
              url: '',
              isSelected: opt.selected,
            });
          });
        }
      } catch (_) {}
    }
    return out;
  }

  async function switchNativeConnectionProfile(profile) {
    if (!profile || !profile.name) return false;
    try {
      const c = ctx();
      const cmd = c && c.SlashCommandParser && c.SlashCommandParser.commands && c.SlashCommandParser.commands.profile;
      if (cmd && typeof cmd.callback === 'function') {
        await cmd.callback({}, profile.name);
        saveActiveApiId('');
        toast(`已切换到酒馆原生配置「${profile.name}」`, 'success');
        win.setTimeout(() => { if (!disposed && api.isTabActive('api')) renderApiPage(); }, 260);
        return true;
      }
    } catch (_) {}

    try {
      const pSel = doc.querySelector('#connection_profiles');
      if (pSel) {
        const opts = Array.from(pSel.options || []);
        const hit = opts.find((o) => String(o.value) === String(profile.id) || String(o.textContent || '').trim() === profile.name);
        if (hit) {
          const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
          pSel.value = hit.value;
          hit.selected = true;
          pSel.dispatchEvent(new EventCtor('change', { bubbles: true, cancelable: true }));
          saveActiveApiId('');
          toast(`已切换到酒馆原生配置「${profile.name}」`, 'success');
          win.setTimeout(() => { if (!disposed && api.isTabActive('api')) renderApiPage(); }, 260);
          return true;
        }
      }
    } catch (_) {}

    toast('未能触发酒馆原生连接配置切换，请确认已启用 Connection Profiles 扩展', 'warning');
    return false;
  }

  function dispatchDomValue(el, val) {
    if (!el) return;
    const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
    if (el.tagName === 'SELECT') {
      const opts = Array.from(el.options || []);
      let hit = opts.find((o) => String(o.value) === String(val));
      if (!hit && val) {
        hit = doc.createElement('option');
        hit.value = val;
        hit.textContent = val;
        el.append(hit);
      }
      if (hit) {
        el.value = hit.value;
        hit.selected = true;
      }
      el.dispatchEvent(new EventCtor('change', { bubbles: true, cancelable: true }));
    } else {
      el.value = val;
      el.dispatchEvent(new EventCtor('input', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new EventCtor('change', { bubbles: true, cancelable: true }));
    }
  }

  async function writeSillyTavernSecretKey(secretKey, keySel, rawKey) {
    const clean = String(rawKey || '').trim();
    if (!clean) return;
    let wroteViaCmd = false;
    try {
      const c = ctx();
      const cmd = c && c.SlashCommandParser && c.SlashCommandParser.commands && c.SlashCommandParser.commands['secret-write'];
      if (cmd && typeof cmd.callback === 'function') {
        await cmd.callback({ key: secretKey }, clean);
        wroteViaCmd = true;
      }
    } catch (_) {}

    try {
      const keyEl = keySel ? doc.querySelector(keySel) : null;
      if (keyEl) {
        dispatchDomValue(keyEl, clean);
      }
    } catch (_) {}

    if (!wroteViaCmd) {
      try {
        const c = ctx();
        const headers = (c && typeof c.getRequestHeaders === 'function')
          ? c.getRequestHeaders()
          : { 'Content-Type': 'application/json' };
        await win.fetch('/api/secrets/write', {
          method: 'POST',
          headers,
          body: JSON.stringify({ key: secretKey, value: clean }),
        });
      } catch (_) {}
    }
  }

  async function applySavedApiToSillyTavern(rec) {
    if (!rec) return false;
    const c = ctx();
    const oai = (c && c.chatCompletionSettings) || null;
    const meta = getApiSourceMeta(rec.source);

    try {
      const mainApiEl = doc.querySelector('#main_api');
      if (mainApiEl && mainApiEl.value !== 'openai') {
        dispatchDomValue(mainApiEl, 'openai');
      }
      const srcEl = doc.querySelector('#chat_completion_source');
      if (srcEl && srcEl.value !== meta.value) {
        dispatchDomValue(srcEl, meta.value);
      }
      if (oai) oai.chat_completion_source = meta.value;

      await new Promise((r) => win.setTimeout(r, 90));

      if (rec.url) {
        if (meta.value === 'custom') {
          const urlEl = doc.querySelector('#custom_api_url_text');
          if (urlEl) dispatchDomValue(urlEl, rec.url);
          if (oai) oai.custom_url = rec.url;
        } else {
          const proxyEl = doc.querySelector('#openai_reverse_proxy');
          if (proxyEl) dispatchDomValue(proxyEl, rec.url);
          if (oai) oai.reverse_proxy = rec.url;
        }
      }

      if (rec.apiKey) {
        await writeSillyTavernSecretKey(meta.secretKey, meta.keySel, rec.apiKey);
      }

      if (rec.model) {
        const mEl = meta.modelSel ? doc.querySelector(meta.modelSel) : null;
        if (mEl) dispatchDomValue(mEl, rec.model);
        if (meta.value === 'custom') {
          const customSel = doc.querySelector('#model_custom_select');
          if (customSel) dispatchDomValue(customSel, rec.model);
        }
        if (oai && meta.modelField) oai[meta.modelField] = rec.model;
      }

      if (c && typeof c.saveSettingsDebounced === 'function') {
        c.saveSettingsDebounced();
      } else if (win && typeof win.saveSettingsDebounced === 'function') {
        win.saveSettingsDebounced();
      }

      const connBtn = doc.querySelector('#api_button_openai');
      if (connBtn) {
        win.setTimeout(() => { try { connBtn.click(); } catch (_) {} }, 120);
      }

      saveActiveApiId(rec.id);
      toast(`已切换到 API「${rec.name}」`, 'success');
      win.setTimeout(() => { if (!disposed && api.isTabActive('api')) renderApiPage(); }, 280);
      return true;
    } catch (err) {
      toast(`切换 API 失败：${err && err.message ? err.message : err}`, 'warning');
      return false;
    }
  }

  async function fetchModelsFromEndpoint(rawUrl, apiKey) {
    const base = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new Error('请先填写接口地址 (Endpoint URL)');
    const endpoint = /\/models$/i.test(base) ? base : `${base}/models`;
    const headers = { Accept: 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    const res = await win.fetch(endpoint, { method: 'GET', headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json && json.data) ? json.data : (Array.isArray(json) ? json : []);
    return list
      .map((item) => (typeof item === 'string' ? item : String((item && (item.id || item.name)) || '')))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }

  function openApiGroupsManagerPopup() {
    const titleEl = h('div', 'dlb-pop-title', '管理 API 分组');

    const addRow = h('div', 'usb-api-inline-row');
    const newGrpIn = h('input', 'dlb-input');
    newGrpIn.type = 'text';
    newGrpIn.placeholder = '输入新分组名称（如 Gemini、Claude）…';
    newGrpIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') addBtn.click();
    });
    const addBtn = h('button', 'dlb-btn is-sm is-primary', '+ 新建');
    addBtn.type = 'button';
    addRow.append(newGrpIn, addBtn);

    const listWrap = h('div', 'usb-api-grp-mgr-list');
    let editingGroup = '';

    const renderList = () => {
      listWrap.textContent = '';
      const groups = getAllApiCustomGroups();
      if (!groups.length) {
        listWrap.append(h('div', 'dlb-empty', '暂无自定义分组，可在上方新建'));
        return;
      }
      groups.forEach((gName) => {
        const cnt = M_STATE.apiVault.filter((x) => (x.group || '未分组') === gName).length;
        const row = h('div', 'usb-api-grp-mgr-row');

        if (editingGroup === gName) {
          const editIn = h('input', 'dlb-input');
          editIn.type = 'text';
          editIn.value = gName;
          editIn.style.flex = '1 1 auto';
          editIn.style.minWidth = '0';
          editIn.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') okBtn.click();
            if (e.key === 'Escape') { editingGroup = ''; renderList(); }
          });

          const okBtn = h('button', 'dlb-btn is-sm is-primary', '保存');
          okBtn.type = 'button';
          okBtn.addEventListener('click', async () => {
            const nextName = editIn.value.trim();
            if (!nextName) { toast('分组名称不能为空', 'warning'); return; }
            if (nextName === 'ALL' || nextName === '__native__') { toast('请换一个分组名称', 'warning'); return; }
            if (nextName !== gName) {
              M_STATE.apiGroups = M_STATE.apiGroups.map((g) => (g === gName ? nextName : g));
              if (!M_STATE.apiGroups.includes(nextName)) M_STATE.apiGroups.push(nextName);
              M_STATE.apiVault.forEach((rec) => {
                if ((rec.group || '未分组') === gName) rec.group = nextName;
              });
              if (M_STATE.apiGroupFilter === gName) M_STATE.apiGroupFilter = nextName;
              if (M_STATE.apiExpandedGroups.has(gName)) {
                M_STATE.apiExpandedGroups.delete(gName);
                M_STATE.apiExpandedGroups.add(nextName);
              }
              await persistApiVault();
              renderApiPage();
              toast(`已将分组改名为「${nextName}」`, 'success');
            }
            editingGroup = '';
            renderList();
          });

          const cancelEditBtn = h('button', 'dlb-btn is-sm', '取消');
          cancelEditBtn.type = 'button';
          cancelEditBtn.addEventListener('click', () => {
            editingGroup = '';
            renderList();
          });

          row.append(editIn, okBtn, cancelEditBtn);
          listWrap.append(row);
          return;
        }

        row.append(
          h('span', 'usb-api-grp-mgr-name', gName),
          h('span', 'usb-api-grp-mgr-cnt', `${cnt} 项`)
        );

        const acts = h('div', 'usb-api-card-acts');
        const renBtn = h('button', 'dlb-btn is-sm', '改名');
        renBtn.type = 'button';
        renBtn.addEventListener('click', () => {
          editingGroup = gName;
          renderList();
        });

        const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          M_STATE.apiGroups = M_STATE.apiGroups.filter((g) => g !== gName);
          let moved = 0;
          M_STATE.apiVault.forEach((rec) => {
            if ((rec.group || '未分组') === gName) {
              rec.group = '未分组';
              moved++;
            }
          });
          if (M_STATE.apiGroupFilter === gName) M_STATE.apiGroupFilter = 'ALL';
          M_STATE.apiExpandedGroups.delete(gName);
          await persistApiVault();
          renderApiPage();
          renderList();
          toast(
            moved > 0 ? `已删除分组「${gName}」，组内 ${moved} 条 API 已移至「未分组」` : `已删除分组「${gName}」`,
            'info'
          );
        });

        acts.append(renBtn, delBtn);
        row.append(acts);
        listWrap.append(row);
      });
    };

    addBtn.addEventListener('click', async () => {
      const name = newGrpIn.value.trim();
      if (!name) { toast('请输入新分组名称', 'warning'); return; }
      if (name === 'ALL' || name === '__native__') { toast('请换一个分组名称', 'warning'); return; }
      const existing = getAllApiCustomGroups();
      if (existing.includes(name)) { toast(`分组「${name}」已存在`, 'info'); return; }
      M_STATE.apiGroups.push(name);
      await persistApiVault();
      newGrpIn.value = '';
      renderList();
      renderApiPage();
      toast(`已新建分组「${name}」`, 'success');
    });

    renderList();

    const btnRow = h('div', 'dlb-pop-btns');
    const closeBtn = h('button', 'dlb-btn is-primary', '完成');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', closePopup);
    btnRow.append(closeBtn);

    showPopup([titleEl, addRow, listWrap, btnRow]);
  }

  function openApiEditorPopup(existingRec = null, prefillLive = false) {
    const isEdit = Boolean(existingRec && existingRec.id);
    const live = prefillLive ? getLiveSillyTavernApiState() : null;
    const init = isEdit
      ? { ...existingRec }
      : {
          id: `api_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: live && live.model ? live.model : '',
          group: live ? inferApiGroupFromInfo(live.source, live.model, '') : 'Gemini',
          source: (live && live.source) || 'custom',
          url: (live && live.url) || '',
          apiKey: (live && live.apiKey) || '',
          model: (live && live.model) || '',
          note: '',
        };

    const titleEl = h('div', 'dlb-pop-title', isEdit ? '编辑 API 配置' : '保存新的 API 配置');
    const form = h('div', 'usb-api-pop-form');

    const fName = h('div', 'dlb-lore-field');
    const nameLbl = h('div', 'dlb-lore-lbl');
    nameLbl.append(h('span', null, '配置名称'));
    const readLiveBtn = h('button', 'dlb-text-rst', '读取当前酒馆');
    readLiveBtn.type = 'button';
    nameLbl.append(readLiveBtn);
    const nameIn = h('input', 'dlb-input');
    nameIn.type = 'text';
    nameIn.placeholder = '例如：Gemini 2.5 Pro 官转 / Claude 3.7';
    nameIn.value = init.name;
    nameIn.addEventListener('keydown', (e) => e.stopPropagation());
    fName.append(nameLbl, nameIn);

    const fGrp = h('div', 'dlb-lore-field');
    fGrp.append(h('div', 'dlb-lore-lbl', '分组（可点选或自定义输入）'));
    const grpIn = h('input', 'dlb-input');
    grpIn.type = 'text';
    grpIn.placeholder = '例如：Gemini / Claude / DeepSeek';
    grpIn.value = init.group;
    grpIn.addEventListener('keydown', (e) => e.stopPropagation());
    const grpChips = h('div', 'dlb-chips');
    const existingGroups = [...new Set([...getAllApiCustomGroups(), ...API_QUICK_GROUPS])];
    const renderGrpChips = () => {
      grpChips.textContent = '';
      existingGroups.forEach((gn) => {
        const b = h('button', 'dlb-chip' + (grpIn.value.trim() === gn ? ' is-active' : ''), gn);
        b.type = 'button';
        b.addEventListener('click', () => {
          grpIn.value = gn;
          renderGrpChips();
        });
        grpChips.append(b);
      });
    };
    grpIn.addEventListener('input', renderGrpChips);
    renderGrpChips();
    fGrp.append(grpIn, grpChips);

    const fSrc = h('div', 'dlb-lore-field');
    fSrc.append(h('div', 'dlb-lore-lbl', 'API 来源 (Chat Completion Source)'));
    const srcSel = createCustomSelect({
      options: API_SOURCES.map((s) => ({ value: s.value, label: s.label })),
      value: init.source,
      searchable: false,
      onChange: (v) => {
        if (!grpIn.value.trim() || API_QUICK_GROUPS.includes(grpIn.value.trim())) {
          grpIn.value = inferApiGroupFromInfo(v, modelIn.value, nameIn.value);
          renderGrpChips();
        }
      },
    });
    fSrc.append(srcSel.el);

    const fUrl = h('div', 'dlb-lore-field');
    fUrl.append(h('div', 'dlb-lore-lbl', '接口地址 / 反代 URL（官方直连可留空）'));
    const urlIn = h('input', 'dlb-input');
    urlIn.type = 'text';
    urlIn.placeholder = 'https://your-proxy.example.com/v1';
    urlIn.value = init.url;
    urlIn.addEventListener('keydown', (e) => e.stopPropagation());
    fUrl.append(urlIn);

    const fKey = h('div', 'dlb-lore-field');
    fKey.append(h('div', 'dlb-lore-lbl', 'API Key（留空则沿用酒馆当前密钥）'));
    const keyRow = h('div', 'usb-api-inline-row');
    const keyIn = h('input', 'dlb-input');
    keyIn.type = 'password';
    keyIn.placeholder = 'sk-...';
    keyIn.value = init.apiKey;
    keyIn.addEventListener('keydown', (e) => e.stopPropagation());
    const toggleKeyBtn = h('button', 'dlb-btn is-sm', '显示');
    toggleKeyBtn.type = 'button';
    toggleKeyBtn.addEventListener('click', () => {
      const show = keyIn.type === 'password';
      keyIn.type = show ? 'text' : 'password';
      toggleKeyBtn.textContent = show ? '隐藏' : '显示';
    });
    keyRow.append(keyIn, toggleKeyBtn);
    fKey.append(keyRow);

    const fModel = h('div', 'dlb-lore-field');
    fModel.append(h('div', 'dlb-lore-lbl', '模型 ID (Model)'));
    const modelRow = h('div', 'usb-api-inline-row');
    const modelIn = h('input', 'dlb-input');
    modelIn.type = 'text';
    modelIn.placeholder = '例如：gemini-2.5-pro / claude-3-7-sonnet';
    modelIn.value = init.model;
    modelIn.addEventListener('keydown', (e) => e.stopPropagation());
    const fetchBtn = h('button', 'dlb-btn is-sm', '拉取模型');
    fetchBtn.type = 'button';
    const fetchedWrap = h('div');
    fetchedWrap.style.display = 'none';
    fetchBtn.addEventListener('click', async () => {
      const u = urlIn.value.trim();
      if (!u) {
        toast('请先填写兼容 OpenAI 的接口地址再拉取模型', 'warning');
        return;
      }
      fetchBtn.disabled = true;
      fetchBtn.textContent = '拉取中…';
      try {
        const models = await fetchModelsFromEndpoint(u, keyIn.value.trim());
        if (!models.length) {
          toast('接口未返回可用模型列表', 'info');
        } else {
          fetchedWrap.textContent = '';
          fetchedWrap.style.display = '';
          const picker = createCustomSelect({
            options: models.map((m) => ({ value: m, label: m })),
            value: models.includes(modelIn.value.trim()) ? modelIn.value.trim() : models[0],
            searchable: models.length > 6,
            searchPlaceholder: '搜索模型名称…',
            onChange: (picked) => {
              modelIn.value = picked;
              if (!nameIn.value.trim()) nameIn.value = picked;
            },
          });
          fetchedWrap.append(picker.el);
          toast(`已拉取 ${models.length} 个模型`, 'success');
        }
      } catch (err) {
        toast(`拉取模型失败：${err && err.message ? err.message : err}`, 'warning');
      } finally {
        fetchBtn.disabled = false;
        fetchBtn.textContent = '拉取模型';
      }
    });
    modelRow.append(modelIn, fetchBtn);
    fModel.append(modelRow, fetchedWrap);

    readLiveBtn.addEventListener('click', () => {
      const cur = getLiveSillyTavernApiState();
      srcSel.setValue(cur.source);
      if (cur.url) urlIn.value = cur.url;
      if (cur.apiKey) keyIn.value = cur.apiKey;
      if (cur.model) modelIn.value = cur.model;
      if (!nameIn.value.trim() && cur.model) nameIn.value = cur.model;
      grpIn.value = inferApiGroupFromInfo(cur.source, cur.model, nameIn.value);
      renderGrpChips();
      toast('已读取酒馆当前 API 与模型配置', 'info');
    });

    form.append(fName, fGrp, fSrc, fUrl, fKey, fModel);

    const buildRecord = () => {
      const cleanName = nameIn.value.trim() || modelIn.value.trim();
      if (!cleanName) {
        toast('请至少填写配置名称或模型 ID', 'warning');
        return null;
      }
      return {
        id: init.id,
        name: cleanName,
        group: grpIn.value.trim() || inferApiGroupFromInfo(srcSel.getValue(), modelIn.value, cleanName),
        source: srcSel.getValue() || 'custom',
        url: urlIn.value.trim(),
        apiKey: keyIn.value.trim(),
        model: modelIn.value.trim(),
        note: '',
        updatedAt: Date.now(),
      };
    };

    const saveRecord = async (andSwitch) => {
      const rec = buildRecord();
      if (!rec) return;
      const idx = M_STATE.apiVault.findIndex((x) => x.id === rec.id);
      if (idx >= 0) M_STATE.apiVault[idx] = rec;
      else M_STATE.apiVault.unshift(rec);
      M_STATE.apiExpandedGroups.add(rec.group);
      await persistApiVault();
      closeAllCustomSelects();
      closePopup();
      if (andSwitch) {
        await applySavedApiToSillyTavern(rec);
      } else {
        toast(`已保存 API「${rec.name}」`, 'success');
        renderApiPage();
      }
    };

    const btnRow = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
      closeAllCustomSelects();
      closePopup();
    });
    const saveOnlyBtn = h('button', 'dlb-btn', '仅保存');
    saveOnlyBtn.type = 'button';
    saveOnlyBtn.addEventListener('click', () => saveRecord(false));
    const saveSwitchBtn = h('button', 'dlb-btn is-primary', '保存并切换');
    saveSwitchBtn.type = 'button';
    saveSwitchBtn.addEventListener('click', () => saveRecord(true));
    btnRow.append(cancelBtn, saveOnlyBtn, saveSwitchBtn);

    showPopup([titleEl, form, btnRow]);
  }

  function moveApiGroupOrder(movingName, targetName, position) {
    const groups = getAllApiCustomGroups();
    const mIdx = groups.indexOf(movingName);
    const tIdx = groups.indexOf(targetName);
    if (mIdx < 0 || tIdx < 0 || mIdx === tIdx) return false;
    let ins = mIdx < tIdx ? tIdx - 1 : tIdx;
    if (position === 'after') ins += 1;
    if (ins === mIdx) return false;
    const [item] = groups.splice(mIdx, 1);
    groups.splice(ins, 0, item);
    M_STATE.apiGroups = groups;
    persistApiVault();
    return true;
  }

  function moveApiEntryOrder(movingId, targetId, position, targetGroupName) {
    const mIdx = M_STATE.apiVault.findIndex((x) => x.id === movingId);
    if (mIdx < 0) return false;
    const rec = M_STATE.apiVault[mIdx];
    const groupChanged = Boolean(targetGroupName && (rec.group || '其他') !== targetGroupName);

    let orderChanged = false;
    if (targetId && targetId !== movingId) {
      const tIdx = M_STATE.apiVault.findIndex((x) => x.id === targetId);
      if (tIdx >= 0) {
        let ins = mIdx < tIdx ? tIdx - 1 : tIdx;
        if (position === 'after') ins += 1;
        if (ins !== mIdx) {
          const [moved] = M_STATE.apiVault.splice(mIdx, 1);
          M_STATE.apiVault.splice(ins, 0, moved);
          orderChanged = true;
        }
      }
    }
    if (groupChanged) {
      rec.group = targetGroupName;
      if (!M_STATE.apiGroups.includes(targetGroupName)) M_STATE.apiGroups.push(targetGroupName);
    }
    if (orderChanged || groupChanged) {
      persistApiVault();
      return true;
    }
    return false;
  }

  function renderApiPage() {
    if (!M_UI.apiList) return;
    if (M_UI.apiSortBtn) {
      M_UI.apiSortBtn.classList.toggle('is-active', Boolean(M_STATE.apiSortMode));
      M_UI.apiSortBtn.textContent = M_STATE.apiSortMode ? '完成排序' : '排序';
    }
    const live = getLiveSillyTavernApiState();
    const nativeProfiles = getNativeConnectionProfiles();

    const matchedSaved = findMatchedSavedApi(M_STATE.apiVault, live, M_STATE.apiActiveId);
    if (M_UI.apiCurTitle) {
      const displayCur = (matchedSaved && matchedSaved.name)
        || live.selectedProfileName
        || live.model
        || live.meta.short;
      M_UI.apiCurTitle.textContent = `当前：${displayCur}`;
    }
    if (M_UI.apiCurMeta) {
      const parts = [];
      if (live.model && (!matchedSaved || matchedSaved.name !== live.model)) parts.push(`模型：${live.model}`);
      if (live.url) {
        try { parts.push(new URL(live.url).host); } catch (_) { parts.push(live.url.replace(/^https?:\/\//i, '').slice(0, 36)); }
      }
      if (!parts.length) parts.push(live.meta.label);
      M_UI.apiCurMeta.textContent = parts.join(' · ') || '未检测到已配置的聊天补全 API';
    }

    const customGroups = getAllApiCustomGroups().filter((g) => M_STATE.apiVault.some((x) => (x.group || '其他') === g));
    const allGroupKeys = [];
    if (nativeProfiles.length) allGroupKeys.push({ key: '__native__', label: '酒馆原生配置', count: nativeProfiles.length });
    customGroups.forEach((g) => {
      const cnt = M_STATE.apiVault.filter((x) => (x.group || '其他') === g).length;
      if (cnt > 0) allGroupKeys.push({ key: g, label: g, count: cnt });
    });

    const totalAll = nativeProfiles.length + M_STATE.apiVault.length;
    if (M_STATE.apiGroupFilter !== 'ALL' && !allGroupKeys.some((g) => g.key === M_STATE.apiGroupFilter)) {
      M_STATE.apiGroupFilter = 'ALL';
    }

    if (M_UI.apiGroupRow && M_UI.apiGroupChips) {
      if (allGroupKeys.length > 0) {
        M_UI.apiGroupRow.style.display = '';
        M_UI.apiGroupChips.textContent = '';
        const popItems = [{ key: 'ALL', label: '全部分组', badge: String(totalAll) }];
        const addChip = (label, key) => {
          const b = h('button', 'dlb-chip' + (M_STATE.apiGroupFilter === key ? ' is-active' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            M_STATE.apiGroupFilter = key;
            closeAllStripPopovers('');
            renderApiPage();
          });
          M_UI.apiGroupChips.append(b);
        };
        addChip(`全部分组 (${totalAll})`, 'ALL');
        allGroupKeys.forEach((g) => {
          popItems.push({ key: g.key, label: g.label, badge: String(g.count) });
          addChip(`${g.label} (${g.count})`, g.key);
        });
        populateStripPopover(M_UI.apiGroupPopover, popItems, M_STATE.apiGroupFilter, (pickedKey) => {
          M_STATE.apiGroupFilter = pickedKey;
          renderApiPage();
        });
      } else {
        M_UI.apiGroupRow.style.display = 'none';
      }
    }

    const kw = String(M_STATE.apiSearch || '').trim().toLowerCase();
    M_UI.apiList.textContent = '';

    if (!totalAll) {
      M_UI.apiList.append(
        h('div', 'dlb-empty', '暂未保存任何 API 配置\n点击上方「存当前」或「+ 新增 API」即可按 Gemini / Claude 等分组保存并一键切换')
      );
      return;
    }

    const frag = doc.createDocumentFragment();
    if (M_STATE.apiSortMode) {
      frag.append(
        h('div', 'usb-pr-sort-hint', '排序模式：拖动分组或 API 左侧 ≡ 手柄（支持分组间排序与跨分组拖放）或点 ↑↓ 调序')
      );
    }
    let shownCount = 0;
    const onlyOneGroup = allGroupKeys.length <= 1;

    if (nativeProfiles.length && (M_STATE.apiGroupFilter === 'ALL' || M_STATE.apiGroupFilter === '__native__')) {
      const matchedNative = nativeProfiles.filter((p) => {
        if (!kw) return true;
        return (
          p.name.toLowerCase().includes(kw) ||
          p.api.toLowerCase().includes(kw) ||
          p.model.toLowerCase().includes(kw)
        );
      });
      if (matchedNative.length) {
        shownCount += matchedNative.length;
        const isCol = !kw && !onlyOneGroup && M_STATE.apiGroupFilter === 'ALL' && !M_STATE.apiExpandedGroups.has('__native__');
        const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
        const hdr = h('div', 'usb-bind-group-hdr');
        const hdrL = h('div', 'usb-bind-group-hdr-l');
        hdrL.append(h('span', 'usb-bind-group-hdr-name', '酒馆原生配置'));
        const hdrR = h('div', 'usb-bind-group-hdr-r');
        hdrR.append(h('span', null, `${matchedNative.length} 项`));
        hdr.append(hdrL, hdrR);
        hdr.addEventListener('click', () => {
          const nowCol = box.classList.toggle('is-collapsed');
          if (nowCol) M_STATE.apiExpandedGroups.delete('__native__');
          else M_STATE.apiExpandedGroups.add('__native__');
        });

        const body = h('div', 'usb-bind-group-body');
        matchedNative.forEach((p) => {
          const item = h('div', 'usb-sc-item');
          const row = h('div', 'usb-sc-row');
          const headL = h('div', 'usb-pr-head-l');
          const info = h('div', 'usb-bind-info');
          info.append(h('div', 'usb-bind-name', p.name));
          info.append(h('div', 'usb-bind-meta', p.model || '酒馆 Connection Profile'));
          headL.append(info);

          const acts = h('div', 'usb-api-card-acts');
          const useBtn = h('button', 'usb-api-use-btn' + (p.isSelected ? ' is-active' : ''), p.isSelected ? '使用中' : '切换');
          useBtn.type = 'button';
          useBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            switchNativeConnectionProfile(p);
          });
          acts.append(useBtn);
          row.append(headL, acts);
          item.append(row);
          body.append(item);
        });

        box.append(hdr, body);
        frag.append(box);
      }
    }

    const visibleCustomGroups = M_STATE.apiGroupFilter === 'ALL'
      ? customGroups
      : customGroups.filter((g) => g === M_STATE.apiGroupFilter);

    visibleCustomGroups.forEach((grpName, gOrderIdx) => {
      const itemsInGrp = M_STATE.apiVault.filter((rec) => {
        if ((rec.group || '其他') !== grpName) return false;
        if (!kw) return true;
        return (
          rec.name.toLowerCase().includes(kw) ||
          rec.group.toLowerCase().includes(kw) ||
          rec.model.toLowerCase().includes(kw) ||
          rec.url.toLowerCase().includes(kw) ||
          rec.source.toLowerCase().includes(kw)
        );
      });
      if (!itemsInGrp.length) return;
      shownCount += itemsInGrp.length;

      const hasExp = itemsInGrp.some((x) => x.id === M_STATE.apiExpandedId);
      const isCol = !kw && !onlyOneGroup && M_STATE.apiGroupFilter === 'ALL' && !hasExp && !M_STATE.apiExpandedGroups.has(grpName);
      const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
      box.setAttribute('data-api-grp-box', grpName);

      const hdr = h('div', 'usb-bind-group-hdr');
      hdr.setAttribute('data-api-grp-name', grpName);
      const hdrL = h('div', 'usb-bind-group-hdr-l');
      if (M_STATE.apiSortMode && visibleCustomGroups.length > 1) {
        const gHandle = h('span', 'usb-pr-drag-handle', '≡');
        gHandle.title = '按住拖动调整分组顺序';
        gHandle.addEventListener('click', (e) => e.stopPropagation());
        gHandle.addEventListener('pointerdown', (e) => {
          startListDragSession({
            ev: e,
            containerEl: M_UI.apiList,
            itemEl: box,
            ghostText: `分组：${grpName}`,
            itemSelector: '.usb-bind-group[data-api-grp-box]',
            onDrop: ({ el, pos }) => {
              const targetGrp = el.getAttribute('data-api-grp-box') || '';
              if (!targetGrp || targetGrp === grpName) return false;
              if (moveApiGroupOrder(grpName, targetGrp, pos)) {
                renderApiPage();
                toast('已更新 API 分组顺序', 'success');
                return true;
              }
              return false;
            },
          });
        });
        hdrL.append(gHandle);
      }
      hdrL.append(h('span', 'usb-bind-group-hdr-name', grpName));

      const hdrR = h('div', 'usb-bind-group-hdr-r');
      hdrR.append(h('span', null, `${itemsInGrp.length} 项`));
      if (M_STATE.apiSortMode && visibleCustomGroups.length > 1) {
        const mvWrap = h('div', 'usb-pr-move-btns');
        const upBtn = h('button', 'usb-pr-move-btn', '↑');
        upBtn.type = 'button';
        upBtn.title = '分组上移';
        upBtn.disabled = gOrderIdx <= 0;
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (gOrderIdx <= 0) return;
          if (moveApiGroupOrder(grpName, visibleCustomGroups[gOrderIdx - 1], 'before')) renderApiPage();
        });
        const dnBtn = h('button', 'usb-pr-move-btn', '↓');
        dnBtn.type = 'button';
        dnBtn.title = '分组下移';
        dnBtn.disabled = gOrderIdx >= visibleCustomGroups.length - 1;
        dnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (gOrderIdx >= visibleCustomGroups.length - 1) return;
          if (moveApiGroupOrder(grpName, visibleCustomGroups[gOrderIdx + 1], 'after')) renderApiPage();
        });
        mvWrap.append(upBtn, dnBtn);
        hdrR.append(mvWrap);
      }
      hdr.append(hdrL, hdrR);
      hdr.addEventListener('click', () => {
        const nowCol = box.classList.toggle('is-collapsed');
        if (nowCol) M_STATE.apiExpandedGroups.delete(grpName);
        else M_STATE.apiExpandedGroups.add(grpName);
      });

      const body = h('div', 'usb-bind-group-body');
      itemsInGrp.forEach((rec, idxInGrp) => {
        const meta = getApiSourceMeta(rec.source);
        const isLiveMatch = Boolean(matchedSaved && matchedSaved.id === rec.id);
        const isExp = !M_STATE.apiSortMode && M_STATE.apiExpandedId === rec.id;

        const item = h('div', 'usb-sc-item' + (isExp ? ' is-expanded' : ''));
        item.setAttribute('data-api-id', rec.id);
        item.setAttribute('data-api-grp', grpName);
        const row = h('div', 'usb-sc-row');
        const headL = h('div', 'usb-pr-head-l');

        if (M_STATE.apiSortMode) {
          const handle = h('span', 'usb-pr-drag-handle', '≡');
          handle.title = '按住拖动调整顺序或移入其他分组';
          handle.addEventListener('pointerdown', (e) => {
            startListDragSession({
              ev: e,
              containerEl: M_UI.apiList,
              itemEl: item,
              ghostText: rec.name,
              itemSelector: '.usb-sc-item[data-api-id]',
              headerSelector: '.usb-bind-group-hdr[data-api-grp-name]',
              onDrop: ({ el, type, pos }) => {
                if (type === 'header') {
                  const tGrp = el.getAttribute('data-api-grp-name') || '';
                  if (!tGrp) return false;
                  if (moveApiEntryOrder(rec.id, null, 'after', tGrp)) {
                    M_STATE.apiExpandedGroups.add(tGrp);
                    renderApiPage();
                    toast(`已移入分组「${tGrp}」`, 'success');
                    return true;
                  }
                  return false;
                }
                const tId = el.getAttribute('data-api-id') || '';
                const tGrp = el.getAttribute('data-api-grp') || '';
                if (!tId || tId === rec.id) return false;
                if (moveApiEntryOrder(rec.id, tId, pos, tGrp)) {
                  if (tGrp) M_STATE.apiExpandedGroups.add(tGrp);
                  renderApiPage();
                  toast('已更新 API 顺序', 'success');
                  return true;
                }
                return false;
              },
            });
          });
          headL.append(handle);
        }

        const info = h('div', 'usb-bind-info');
        info.append(h('div', 'usb-bind-name', rec.name));
        const subParts = [];
        if (rec.model) subParts.push(rec.model);
        if (rec.url) {
          try { subParts.push(new URL(rec.url).host); } catch (_) { subParts.push(rec.url.slice(0, 26)); }
        }
        if (rec.apiKey) subParts.push('含密钥');
        info.append(h('div', 'usb-bind-meta', subParts.join(' · ') || meta.label));
        headL.append(info);

        const acts = h('div', 'usb-api-card-acts');
        if (M_STATE.apiSortMode) {
          const mvWrap = h('div', 'usb-pr-move-btns');
          const upBtn = h('button', 'usb-pr-move-btn', '↑');
          upBtn.type = 'button';
          upBtn.title = '上移一位';
          upBtn.disabled = idxInGrp <= 0;
          upBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (idxInGrp <= 0) return;
            if (moveApiEntryOrder(rec.id, itemsInGrp[idxInGrp - 1].id, 'before', grpName)) renderApiPage();
          });
          const dnBtn = h('button', 'usb-pr-move-btn', '↓');
          dnBtn.type = 'button';
          dnBtn.title = '下移一位';
          dnBtn.disabled = idxInGrp >= itemsInGrp.length - 1;
          dnBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (idxInGrp >= itemsInGrp.length - 1) return;
            if (moveApiEntryOrder(rec.id, itemsInGrp[idxInGrp + 1].id, 'after', grpName)) renderApiPage();
          });
          mvWrap.append(upBtn, dnBtn);
          acts.append(mvWrap);
        } else {
          const useBtn = h('button', 'usb-api-use-btn' + (isLiveMatch ? ' is-active' : ''), isLiveMatch ? '当前' : '切换');
          useBtn.type = 'button';
          useBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            applySavedApiToSillyTavern(rec);
          });
          acts.append(useBtn);
        }

        row.append(headL, acts);
        if (!M_STATE.apiSortMode) {
          row.addEventListener('click', () => {
            M_STATE.apiExpandedId = isExp ? '' : rec.id;
            renderApiPage();
          });
        }
        item.append(row);

        if (isExp) {
          const det = h('div', 'usb-api-detail');
          const addLine = (k, v) => {
            if (!v) return;
            const ln = h('div', 'usb-api-detail-line');
            ln.append(h('span', 'usb-api-detail-k', k), h('span', 'usb-api-detail-v', v));
            det.append(ln);
          };
          addLine('来源', meta.label);
          addLine('模型', rec.model || '未指定');
          addLine('地址', rec.url || '默认官方接口');
          addLine('密钥', rec.apiKey ? `${rec.apiKey.slice(0, 6)}••••${rec.apiKey.slice(-4)}` : '沿用酒馆当前密钥');

          const btnRow = h('div', 'dlb-btn-row');
          const editBtn = h('button', 'dlb-btn is-sm', '编辑');
          editBtn.type = 'button';
          editBtn.addEventListener('click', () => openApiEditorPopup(rec, false));

          const copyBtn = h('button', 'dlb-btn is-sm', '复制');
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', async () => {
            const clone = {
              ...rec,
              id: `api_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: `${rec.name} (副本)`,
              updatedAt: Date.now(),
            };
            M_STATE.apiVault.unshift(clone);
            await persistApiVault();
            renderApiPage();
            toast(`已复制「${rec.name}」`, 'info');
          });

          const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => {
            const t = h('div', 'dlb-pop-title', '删除 API 配置');
            const d = h('div', 'dlb-pop-desc', `确定要删除「${rec.name}」吗？不会删除酒馆自身设置。`);
            const br = h('div', 'dlb-pop-btns');
            const cb = h('button', 'dlb-btn', '取消');
            cb.type = 'button';
            cb.addEventListener('click', closePopup);
            const ok = h('button', 'dlb-btn is-danger', '删除');
            ok.type = 'button';
            ok.addEventListener('click', async () => {
              M_STATE.apiVault = M_STATE.apiVault.filter((x) => x.id !== rec.id);
              if (M_STATE.apiExpandedId === rec.id) M_STATE.apiExpandedId = '';
              if (M_STATE.apiActiveId === rec.id) saveActiveApiId('');
              await persistApiVault();
              closePopup();
              renderApiPage();
              toast(`已删除「${rec.name}」`, 'info');
            });
            br.append(cb, ok);
            showPopup([t, d, br]);
          });

          btnRow.append(editBtn, copyBtn, delBtn);
          det.append(btnRow);
          item.append(det);
        }

        body.append(item);
      });

      box.append(hdr, body);
      frag.append(box);
    });

    if (!shownCount) {
      M_UI.apiList.append(h('div', 'dlb-empty', `没有找到包含「${M_STATE.apiSearch.trim()}」的 API 配置`));
      return;
    }

    M_UI.apiList.append(frag);
  }


      // Build pane DOM
    const paneApi = h('div', 'dlb-pane');

    const apiTopCard = h('div', 'dlb-card usb-api-cur-card');
    const apiHeadRow = h('div', 'dlb-img-head');
    const apiCurTitle = h('span', 'dlb-img-title', '当前连接');
    const apiHeadActions = h('div', 'usb-pr-head-actions');
    const apiSortBtn = h('button', 'usb-pr-sort-btn', '排序');
    apiSortBtn.type = 'button';
    apiSortBtn.title = '切换 API 分组与条目排序模式';
    apiSortBtn.addEventListener('click', () => {
      M_STATE.apiSortMode = !M_STATE.apiSortMode;
      if (M_STATE.apiSortMode) M_STATE.apiExpandedId = '';
      renderApiPage();
    });
    const apiRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
    apiRefreshSm.type = 'button';
    apiRefreshSm.addEventListener('click', () => {
      renderApiPage();
      toast('已刷新当前 API 状态', 'info');
    });
    apiHeadActions.append(apiSortBtn, apiRefreshSm);
    apiHeadRow.append(apiCurTitle, apiHeadActions);

    const apiCurMeta = h('div', 'usb-api-cur-meta', '读取当前酒馆 API 中…');
    const apiCurActions = h('div', 'usb-api-cur-actions');
    const apiAddBtn = h('button', 'dlb-btn is-sm is-primary', '+ 新增 API');
    apiAddBtn.type = 'button';
    apiAddBtn.addEventListener('click', () => openApiEditorPopup(null, false));
    const apiSnapBtn = h('button', 'dlb-btn is-sm', '存当前');
    apiSnapBtn.type = 'button';
    apiSnapBtn.title = '读取酒馆当前 API 与模型，快速保存为一条配置';
    apiSnapBtn.addEventListener('click', () => openApiEditorPopup(null, true));
    const apiGrpMgrBtn = h('button', 'dlb-btn is-sm', '分组管理');
    apiGrpMgrBtn.type = 'button';
    apiGrpMgrBtn.title = '新建、重命名或删除 API 分组';
    apiGrpMgrBtn.addEventListener('click', () => openApiGroupsManagerPopup());
    apiCurActions.append(apiAddBtn, apiSnapBtn, apiGrpMgrBtn);
    apiTopCard.append(apiHeadRow, apiCurMeta, apiCurActions);

    const apiToolCard = h('div', 'dlb-card');
    const apiSearchIn = h('input', 'dlb-input');
    apiSearchIn.type = 'search';
    apiSearchIn.placeholder = '搜索 API 名称、模型、分组或地址…';
    apiSearchIn.style.marginBottom = '7px';
    apiSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    apiSearchIn.addEventListener('input', () => {
      M_STATE.apiSearch = apiSearchIn.value;
      renderApiPage();
    });

    const apiGroupRow = h('div', 'usb-hscroll-row');
    apiGroupRow.style.display = 'none';
    const apiGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
    apiGroupMenuBtn.type = 'button';
    apiGroupMenuBtn.title = '展开 API 分组列表';
    apiGroupMenuBtn.innerHTML = MENU_BARS_ICON;
    apiGroupMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.toggleStripPopover('apiGroups');
    });
    const apiGroupChips = h('div', 'usb-hscroll-strip');
    const apiGroupPopover = h('div', 'usb-strip-popover');
    apiGroupPopover.addEventListener('click', (e) => e.stopPropagation());
    apiGroupRow.append(apiGroupMenuBtn, apiGroupChips, apiGroupPopover);
    apiToolCard.append(apiSearchIn, apiGroupRow);

    const apiList = h('div');

    const apiFootRow = h('div', 'usb-api-foot-row');
    const apiFootNote = h('span', 'usb-bind-foot-note', '点击条目可查看详情/编辑 · 密钥仅存于本地浏览器');
    const apiIoBtns = h('div', 'usb-api-card-acts');
    const apiImpBtn = h('button', 'dlb-text-rst', '导入');
    apiImpBtn.type = 'button';
    const apiExpBtn = h('button', 'dlb-text-rst', '导出');
    apiExpBtn.type = 'button';

    const fileApiJsonInput = h('input');
    fileApiJsonInput.type = 'file';
    fileApiJsonInput.accept = '.json,application/json';
    fileApiJsonInput.style.display = 'none';
    apiImpBtn.addEventListener('click', () => {
      fileApiJsonInput.value = '';
      fileApiJsonInput.click();
    });
    fileApiJsonInput.addEventListener('change', () => {
      const f = fileApiJsonInput.files && fileApiJsonInput.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result || '[]'));
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed && parsed.apis) ? parsed.apis : []);
          const norm = normalizeApiVault(arr);
          if (!norm.length) { toast('未在文件中找到有效 API 配置', 'warning'); return; }
          const byId = new Map(M_STATE.apiVault.map((x) => [x.id, x]));
          norm.forEach((x) => byId.set(x.id, x));
          M_STATE.apiVault = [...byId.values()];
          if (Array.isArray(parsed && parsed.groups)) {
            M_STATE.apiGroups = normalizeApiGroups([...M_STATE.apiGroups, ...parsed.groups], M_STATE.apiVault);
          }
          await persistApiVault();
          renderApiPage();
          toast(`已导入 ${norm.length} 条 API 配置`, 'success');
        } catch (_) {
          toast('JSON 解析失败', 'error');
        }
      };
      reader.readAsText(f, 'utf-8');
    });
    apiExpBtn.addEventListener('click', () => {
      if (!M_STATE.apiVault.length && !M_STATE.apiGroups.length) { toast('当前没有可导出的自定义 API 配置', 'info'); return; }
      downloadJsonFile(
        { version: VERSION, exportedAt: new Date().toISOString(), groups: getAllApiCustomGroups(), apis: M_STATE.apiVault },
        `侧边栏API配置备份_${new Date().toISOString().slice(0, 10)}.json`
      );
      toast(`已导出 ${M_STATE.apiVault.length} 条 API 配置`, 'success');
    });
    apiIoBtns.append(apiImpBtn, apiExpBtn);
    apiFootRow.append(apiFootNote, apiIoBtns);
    paneApi.append(apiTopCard, apiToolCard, apiList, apiFootRow, fileApiJsonInput);

      M_UI.apiCurTitle = apiCurTitle;
      M_UI.apiSortBtn = apiSortBtn;
      M_UI.apiCurMeta = apiCurMeta;
      M_UI.apiGroupRow = apiGroupRow;
      M_UI.apiGroupMenuBtn = apiGroupMenuBtn;
      M_UI.apiGroupChips = apiGroupChips;
      M_UI.apiGroupPopover = apiGroupPopover;
      M_UI.apiList = apiList;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('apiGroups', apiGroupMenuBtn, apiGroupPopover);
      }

      return {
        pane: paneApi,
        onShow() {
          renderApiPage();
        },
        onRefresh() {
          renderApiPage();
          toast('已刷新 API 连接列表', 'info');
        },
        onClear() {
          if (M_UI.apiList) M_UI.apiList.textContent = '';
        },
        dispose() {
          disposed = true;
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('apiGroups', null, null);
          }
        },
      };
    },
  });
})();