// SidebarStudio 扩展模块 · 正则开关 (Regex)
// 上传至 GitHub 仓库 modules/regex.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'regex',
    tabId: 'regex',
    label: 'Regex',
    zhLabel: '正则开关',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast,
        showPopup, closePopup, closeScriptFullscreenEditor,
        getLoadedPresetNameSafe, loadRegexSidebarStore, saveRegexSidebarStore,
      } = api;

      let disposed = false;
      const M_STATE = {
        regexScope: 'global',
        regexItems: [],
        regexLoading: false,
        regexSearch: '',
        regexFilter: 'all',
        regexSortMode: false,
        regexExpandedUid: '',
        regexDrafts: {},
        regexPresetName: '',
        regexCharName: '',
      };
      const M_UI = {};

  function getRegexHelperApi() {
    const th = win.TavernHelper || window.TavernHelper || {};
    return {
      getTavernRegexes: win.getTavernRegexes || window.getTavernRegexes || th.getTavernRegexes,
      replaceTavernRegexes: win.replaceTavernRegexes || window.replaceTavernRegexes || th.replaceTavernRegexes,
      getPreset: win.getPreset || window.getPreset || th.getPreset,
      getCurrentCharacterName: win.getCurrentCharacterName || window.getCurrentCharacterName || th.getCurrentCharacterName,
    };
  }

  function getRegexActivePresetName() {
    try {
      const loaded = getLoadedPresetNameSafe();
      if (loaded) return String(loaded).trim();
    } catch (_) {}
    try {
      const c = ctx();
      const pm = c?.getPresetManager?.(c?.mainApi) || c?.getPresetManager?.('openai') || c?.getPresetManager?.();
      if (pm && typeof pm.getSelectedPresetName === 'function') {
        const n = pm.getSelectedPresetName();
        if (n) return String(n).trim();
      }
    } catch (_) {}
    return '当前预设';
  }

  function getActiveRealCharacterForRegex(c) {
    if (!c) return null;
    if (c.groupId) return null;
    const cid = c.characterId;
    if (cid === undefined || cid === null || cid === '') return null;
    const numId = Number(cid);
    const ch = Array.isArray(c.characters)
      ? (c.characters[cid] || (!Number.isNaN(numId) ? c.characters[numId] : null))
      : null;
    if (!ch || !ch.name) return null;
    const n2 = String(c.name2 || '').trim();
    if (n2 === 'SillyTavern System' && (!Array.isArray(c.chat) || c.chat.length === 0)) {
      return null;
    }
    return ch;
  }

  function getRegexActiveCharName() {
    try {
      const ch = getActiveRealCharacterForRegex(ctx());
      if (ch && ch.name) return String(ch.name).trim();
    } catch (_) {}
    return '';
  }

  function getRegexBucketKey(scope) {
    if (scope === 'preset') return `preset::${M_STATE.regexPresetName || getRegexActivePresetName()}`;
    if (scope === 'character') return `character::${M_STATE.regexCharName || getRegexActiveCharName()}`;
    return 'global';
  }

  function getRegexBucket(store, scope) {
    const bk = getRegexBucketKey(scope);
    if (!store.buckets[bk] || typeof store.buckets[bk] !== 'object') {
      store.buckets[bk] = { groups: [], assignments: {}, collapsed: {} };
    }
    const b = store.buckets[bk];
    if (!Array.isArray(b.groups)) b.groups = [];
    if (!b.assignments || typeof b.assignments !== 'object') b.assignments = {};
    if (!b.collapsed || typeof b.collapsed !== 'object') b.collapsed = {};
    return b;
  }

  function getSidebarRegexItemGroup(bucket, item) {
    if (!bucket || !item) return '';
    const byId = bucket.assignments[item.id];
    if (typeof byId === 'string' && byId.trim()) return byId.trim();
    const byName = bucket.assignments[`name::${item.script_name}`];
    if (typeof byName === 'string' && byName.trim()) return byName.trim();
    return '';
  }

  function setSidebarRegexItemGroup(store, scope, item, groupName) {
    const bucket = getRegexBucket(store, scope);
    const clean = String(groupName || '').replace(/[\r\n]+/g, ' ').trim();
    if (!clean || clean === '未分组') {
      delete bucket.assignments[item.id];
      delete bucket.assignments[`name::${item.script_name}`];
    } else {
      bucket.assignments[item.id] = clean;
      bucket.assignments[`name::${item.script_name}`] = clean;
      if (!bucket.groups.includes(clean)) bucket.groups.push(clean);
    }
  }

  function normalizeSidebarRegexItem(raw, idx, forcedScope) {
    if (!raw || typeof raw !== 'object') return null;
    const scope = forcedScope === 'scoped' ? 'character' : (forcedScope || (raw.scope === 'scoped' ? 'character' : (raw.scope || 'global')));
    const id = String(raw.id || `rx_${scope}_${idx}_${Date.now()}`);
    const uid = `${scope}::${id}`;

    const hasSrc = raw.source && typeof raw.source === 'object';
    const placement = Array.isArray(raw.placement) ? raw.placement : [];
    const src = hasSrc ? raw.source : {
      user_input: placement.length ? placement.includes(1) : true,
      ai_output: placement.length ? placement.includes(2) : true,
      slash_command: placement.includes(3),
      world_info: placement.includes(5),
      reasoning: placement.includes(6),
    };

    const hasDst = raw.destination && typeof raw.destination === 'object';
    const dst = hasDst ? raw.destination : {
      display: Boolean(raw.markdownOnly ?? true),
      prompt: Boolean(raw.promptOnly ?? false),
    };

    const minD = raw.min_depth ?? raw.minDepth;
    const maxD = raw.max_depth ?? raw.maxDepth;

    return {
      uid,
      id,
      scope,
      script_name: String(raw.script_name ?? raw.scriptName ?? '未命名正则'),
      enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : !Boolean(raw.disabled),
      run_on_edit: Boolean(raw.run_on_edit ?? raw.runOnEdit ?? false),
      find_regex: String(raw.find_regex ?? raw.findRegex ?? ''),
      replace_string: String(raw.replace_string ?? raw.replaceString ?? ''),
      trim_strings: String(
        raw.trim_strings !== undefined
          ? (Array.isArray(raw.trim_strings) ? raw.trim_strings.join('\n') : raw.trim_strings)
          : (Array.isArray(raw.trimStrings) ? raw.trimStrings.join('\n') : (raw.trimStrings ?? ''))
      ),
      source: {
        user_input: Boolean(src.user_input ?? false),
        ai_output: Boolean(src.ai_output ?? true),
        slash_command: Boolean(src.slash_command ?? false),
        world_info: Boolean(src.world_info ?? false),
        reasoning: Boolean(src.reasoning ?? false),
      },
      destination: {
        display: Boolean(dst.display ?? true),
        prompt: Boolean(dst.prompt ?? false),
      },
      min_depth: minD !== null && minD !== undefined && minD !== '' && !Number.isNaN(Number(minD)) ? Number(minD) : null,
      max_depth: maxD !== null && maxD !== undefined && maxD !== '' && !Number.isNaN(Number(maxD)) ? Number(maxD) : null,
      substitute_regex: raw.substitute_regex ?? raw.substituteRegex ?? 0,
    };
  }

  function toSidebarRegexHelperPayload(item) {
    return {
      id: item.id,
      script_name: item.script_name,
      enabled: Boolean(item.enabled),
      run_on_edit: Boolean(item.run_on_edit),
      find_regex: String(item.find_regex ?? ''),
      replace_string: String(item.replace_string ?? ''),
      trim_strings: String(item.trim_strings ?? ''),
      source: {
        user_input: Boolean(item.source.user_input),
        ai_output: Boolean(item.source.ai_output),
        slash_command: Boolean(item.source.slash_command),
        world_info: Boolean(item.source.world_info),
        reasoning: Boolean(item.source.reasoning),
      },
      destination: {
        display: Boolean(item.destination.display),
        prompt: Boolean(item.destination.prompt),
      },
      min_depth: item.min_depth !== null && item.min_depth !== undefined && item.min_depth !== '' && !Number.isNaN(Number(item.min_depth)) ? Number(item.min_depth) : null,
      max_depth: item.max_depth !== null && item.max_depth !== undefined && item.max_depth !== '' && !Number.isNaN(Number(item.max_depth)) ? Number(item.max_depth) : null,
    };
  }

  function toSidebarRegexNativePayload(item) {
    const placement = [];
    if (item.source?.user_input) placement.push(1);
    if (item.source?.ai_output) placement.push(2);
    if (item.source?.slash_command) placement.push(3);
    if (item.source?.world_info) placement.push(5);
    if (item.source?.reasoning) placement.push(6);
    return {
      id: item.id,
      scriptName: item.script_name,
      findRegex: item.find_regex,
      replaceString: item.replace_string,
      trimStrings: item.trim_strings ? String(item.trim_strings).split(/\r?\n/) : [],
      placement,
      disabled: !item.enabled,
      markdownOnly: Boolean(item.destination?.display),
      promptOnly: Boolean(item.destination?.prompt),
      runOnEdit: Boolean(item.run_on_edit),
      substituteRegex: item.substitute_regex ?? 0,
      minDepth: item.min_depth !== null && item.min_depth !== undefined && item.min_depth !== '' && !Number.isNaN(Number(item.min_depth)) ? Number(item.min_depth) : null,
      maxDepth: item.max_depth !== null && item.max_depth !== undefined && item.max_depth !== '' && !Number.isNaN(Number(item.max_depth)) ? Number(item.max_depth) : null,
    };
  }

  function extractActivePresetRegexNativeList(c, api) {
    try {
      const ccs = c?.chatCompletionSettings?.extensions?.regex_scripts;
      if (Array.isArray(ccs)) return ccs;
    } catch (_) {}
    try {
      const oai = win.oai_settings?.extensions?.regex_scripts;
      if (Array.isArray(oai)) return oai;
    } catch (_) {}
    try {
      const pm = c?.getPresetManager?.(c?.mainApi) || c?.getPresetManager?.('openai') || c?.getPresetManager?.();
      if (pm) {
        const sel = typeof pm.getSelectedPresetName === 'function' ? pm.getSelectedPresetName() : null;
        if (sel && typeof pm.getCompletionPresetByName === 'function') {
          const obj = pm.getCompletionPresetByName(sel);
          if (Array.isArray(obj?.extensions?.regex_scripts)) return obj.extensions.regex_scripts;
        }
        if (sel && typeof pm.getPresetSettings === 'function') {
          const obj = pm.getPresetSettings(sel);
          if (Array.isArray(obj?.extensions?.regex_scripts)) return obj.extensions.regex_scripts;
        }
      }
    } catch (_) {}
    try {
      if (typeof api.getPreset === 'function') {
        const inUse = api.getPreset('in_use');
        if (Array.isArray(inUse?.extensions?.regex_scripts)) return inUse.extensions.regex_scripts;
        if (Array.isArray(inUse?.regex_scripts)) return inUse.regex_scripts;
      }
    } catch (_) {}
    return null;
  }

  async function loadSidebarRegexes(preserveDrafts = true) {
    if (M_STATE.regexLoading) return;
    M_STATE.regexLoading = true;
    try {
      const api = getRegexHelperApi();
      const c = ctx();
      M_STATE.regexPresetName = getRegexActivePresetName();
      M_STATE.regexCharName = getRegexActiveCharName();

      const nativePresetRaw = extractActivePresetRegexNativeList(c, api);
      const nativePresetIds = new Set(Array.isArray(nativePresetRaw) ? nativePresetRaw.map((r) => String(r?.id || '')).filter(Boolean) : []);

      let globalRaw = null;
      let presetRaw = null;
      let charRaw = null;

      if (typeof api.getTavernRegexes === 'function') {
        try {
          const res = await api.getTavernRegexes({ type: 'global' });
          if (Array.isArray(res)) {
            globalRaw = res.filter((r) => {
              if (!r) return false;
              if (r.scope === 'character' || r.scope === 'scoped' || r.scope === 'preset') return false;
              const rid = String(r.id || '');
              if (rid && nativePresetIds.has(rid) && !Array.isArray(c?.extensionSettings?.regex)) return false;
              return true;
            });
          }
        } catch (_) {
          try {
            const resL = await api.getTavernRegexes({ scope: 'global', enable_state: 'all' });
            if (Array.isArray(resL)) globalRaw = resL;
          } catch (_) {}
        }
      }
      if (!Array.isArray(globalRaw)) {
        globalRaw = Array.isArray(c?.extensionSettings?.regex) ? c.extensionSettings.regex : [];
      }
      if (Array.isArray(c?.extensionSettings?.regex)) {
        const trueGlobalIds = new Set(c.extensionSettings.regex.map((r) => String(r?.id || '')).filter(Boolean));
        if (trueGlobalIds.size > 0 && globalRaw.length > trueGlobalIds.size) {
          globalRaw = globalRaw.filter((r) => trueGlobalIds.has(String(r?.id || '')));
        }
      }
      const globalIdSet = new Set(globalRaw.map((r) => String(r?.id || '')).filter(Boolean));

      const activeRealChar = getActiveRealCharacterForRegex(c);
      if (!activeRealChar) {

        M_STATE.regexCharName = '';
        charRaw = [];
      } else {
        M_STATE.regexCharName = String(activeRealChar.name || '').trim();
        const cardScripts = activeRealChar?.data?.extensions?.regex_scripts;
        if (Array.isArray(cardScripts)) {
          charRaw = cardScripts;
        } else if (typeof api.getTavernRegexes === 'function') {
          try {
            const res = await api.getTavernRegexes({ type: 'character', name: M_STATE.regexCharName || 'current' });
            if (Array.isArray(res)) {
              const isEcho = res.length > 0 && res.every((r) => r.scope === 'global' || (globalIdSet.has(String(r?.id || '')) && r.scope !== 'character' && r.scope !== 'scoped'));
              if (!isEcho) charRaw = res;
            }
          } catch (_) {}
        }
        if (!Array.isArray(charRaw)) charRaw = [];
      }

      if (typeof api.getTavernRegexes === 'function') {
        try {
          const res = await api.getTavernRegexes({ type: 'preset', name: 'in_use' });
          if (Array.isArray(res)) {
            const isEcho = globalIdSet.size > 0
              && res.length >= globalIdSet.size
              && res.every((r) => r.scope === 'global' || r.scope === 'character' || globalIdSet.has(String(r?.id || '')))
              && (!Array.isArray(nativePresetRaw) || nativePresetRaw.length !== res.length);
            if (!isEcho) presetRaw = res;
          }
        } catch (_) {}
      }
      if ((!Array.isArray(presetRaw) || presetRaw.length === 0) && Array.isArray(nativePresetRaw) && nativePresetRaw.length > 0) {
        presetRaw = nativePresetRaw;
      }
      if (!Array.isArray(presetRaw)) presetRaw = [];

      const normGlobal = globalRaw.map((r, i) => normalizeSidebarRegexItem(r, i, 'global')).filter(Boolean);
      const normPreset = presetRaw.map((r, i) => normalizeSidebarRegexItem(r, i, 'preset')).filter(Boolean);
      const normChar = charRaw.map((r, i) => normalizeSidebarRegexItem(r, i, 'character')).filter(Boolean);

      M_STATE.regexItems = [...normGlobal, ...normPreset, ...normChar];
      if (!preserveDrafts) {
        M_STATE.regexDrafts = {};
      }
    } catch (err) {
      console.warn('[侧边栏-正则] 读取正则列表失败:', err);
    } finally {
      M_STATE.regexLoading = false;
      if (!disposed && api.isTabActive('regex')) renderRegexPage();
    }
  }

  async function saveSidebarRegexScope(scope) {
    const sc = scope === 'scoped' ? 'character' : scope;
    if (!['global', 'preset', 'character'].includes(sc)) return false;
    const api = getRegexHelperApi();
    const c = ctx();
    const scopeItems = M_STATE.regexItems.filter((it) => it.scope === sc);
    const payload = scopeItems.map(toSidebarRegexHelperPayload);
    let savedByHelper = false;

    if (typeof api.replaceTavernRegexes === 'function') {
      try {
        const opt = sc === 'preset'
          ? { type: 'preset', name: 'in_use' }
          : (sc === 'character' ? { type: 'character', name: 'current' } : { type: 'global' });
        await api.replaceTavernRegexes(payload, opt);
        savedByHelper = true;
      } catch (_) {
        if (sc === 'global' || sc === 'character') {
          try {
            await api.replaceTavernRegexes(payload.map((p) => ({ ...p, scope: sc })), { scope: sc });
            savedByHelper = true;
          } catch (_) {}
        }
      }
    }

    const nativeScripts = scopeItems.map(toSidebarRegexNativePayload);
    try {
      if (sc === 'preset') {
        if (c?.chatCompletionSettings) {
          c.chatCompletionSettings.extensions = c.chatCompletionSettings.extensions || {};
          c.chatCompletionSettings.extensions.regex_scripts = nativeScripts;
        }
        if (win.oai_settings && win.oai_settings !== c?.chatCompletionSettings) {
          win.oai_settings.extensions = win.oai_settings.extensions || {};
          win.oai_settings.extensions.regex_scripts = nativeScripts;
        }
        const pm = c?.getPresetManager?.(c?.mainApi) || c?.getPresetManager?.('openai') || c?.getPresetManager?.();
        if (pm && typeof pm.getSelectedPresetName === 'function') {
          const selName = pm.getSelectedPresetName();
          const presetObj = selName && typeof pm.getCompletionPresetByName === 'function' ? pm.getCompletionPresetByName(selName) : null;
          if (presetObj && typeof presetObj === 'object') {
            presetObj.extensions = presetObj.extensions || {};
            presetObj.extensions.regex_scripts = nativeScripts;
          }
        }
        if (!savedByHelper && typeof c?.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      } else if (sc === 'global' && !savedByHelper && c?.extensionSettings) {
        c.extensionSettings.regex = nativeScripts;
        if (typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      } else if (sc === 'character' && !savedByHelper && c?.characters && c.characterId !== undefined) {
        const ch = c.characters[c.characterId];
        if (ch) {
          ch.data = ch.data || {};
          ch.data.extensions = ch.data.extensions || {};
          ch.data.extensions.regex_scripts = nativeScripts;
          if (typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
        }
      }
    } catch (err) {
      console.warn('[侧边栏-正则] 同步写入原生正则异常:', err);
    }

    try {
      if (typeof win.loadRegexScripts === 'function') win.loadRegexScripts();
      else if (typeof c?.loadRegexScripts === 'function') c.loadRegexScripts();
    } catch (_) {}
    return true;
  }

  function openRegexFieldFullscreen(item, fieldKey, fieldTitle, initialVal, onSync) {
    closeScriptFullscreenEditor();
    const wrap = h('div');
    wrap.id = 'usb-script-fs';

    const head = h('div', 'dlb-fs-head');
    head.append(h('div', 'dlb-fs-title', `${item.script_name || '正则'} · ${fieldTitle}`));
    const stat = h('span', 'dlb-fs-tok', `${(initialVal || '').length} 字符`);
    head.append(stat);

    const ta = h('textarea', 'dlb-fs-ta');
    ta.placeholder = `输入${fieldTitle}…`;
    ta.value = initialVal || '';
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeScriptFullscreenEditor();
    });
    ta.addEventListener('input', () => {
      stat.textContent = `${ta.value.length} 字符`;
      if (typeof onSync === 'function') onSync(ta.value);
    });

    const foot = h('div', 'dlb-fs-foot');
    const backBtn = h('button', 'dlb-fs-btn', '返回侧边栏');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeScriptFullscreenEditor);

    const saveBtn = h('button', 'dlb-fs-btn is-primary', '保存正则');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      item[fieldKey] = ta.value;
      const d = M_STATE.regexDrafts[item.uid];
      if (d) d[fieldKey] = ta.value;
      saveBtn.disabled = true;
      await saveSidebarRegexScope(item.scope);
      saveBtn.disabled = false;
      closeScriptFullscreenEditor();
      renderRegexPage();
      toast('已保存正则修改', 'success');
    });

    foot.append(backBtn, saveBtn);
    wrap.append(head, ta, foot);
    doc.body.append(wrap);
    ta.focus();
  }

  function openRegexNewGroupPopup(scope) {
    const store = loadRegexSidebarStore();
    const bucket = getRegexBucket(store, scope);
    const scopeItems = M_STATE.regexItems.filter((it) => it.scope === scope);

    const title = h('div', 'dlb-pop-title', '新建侧边栏正则分组');
    const inp = h('input', 'dlb-input');
    inp.type = 'text';
    inp.placeholder = '输入分组名称（仅在侧边栏生效）…';
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') okBtn.click();
      if (e.key === 'Escape') closePopup();
    });

    const pickTitle = h('div', 'usb-rx-label-row');
    pickTitle.style.marginTop = '8px';
    pickTitle.textContent = '可选：勾选要立即归入此分组的正则';

    const pickList = h('div', 'usb-rx-pick-list');
    const checkedIds = new Set();
    if (!scopeItems.length) {
      const em = h('div', '', '当前分类暂无正则，可直接创建空分组');
      em.style.cssText = 'padding:8px;font-size:11px;color:var(--dlb-ink-sub);';
      pickList.append(em);
    } else {
      scopeItems.forEach((it, idx) => {
        const row = h('label', 'usb-rx-pick-row');
        const cb = h('input');
        cb.type = 'checkbox';
        cb.addEventListener('change', () => {
          if (cb.checked) checkedIds.add(it.id);
          else checkedIds.delete(it.id);
        });
        const curG = getSidebarRegexItemGroup(bucket, it);
        const nameEl = h('span', '', `#${idx + 1} ${it.script_name || '未命名正则'}${curG ? ` [${curG}]` : ''}`);
        nameEl.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        row.append(cb, nameEl);
        pickList.append(row);
      });
    }

    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '创建分组');
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => {
      const gName = inp.value.replace(/[\r\n]+/g, ' ').trim();
      if (!gName || gName === '未分组') {
        toast('请输入有效的分组名称', 'warn');
        return;
      }
      if (!bucket.groups.includes(gName)) bucket.groups.push(gName);
      bucket.collapsed[gName] = false;
      scopeItems.forEach((it) => {
        if (checkedIds.has(it.id)) {
          setSidebarRegexItemGroup(store, scope, it, gName);
        }
      });
      saveRegexSidebarStore(store);
      closePopup();
      renderRegexPage();
      toast(`已创建侧边栏分组「${gName}」`, 'success');
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, inp, pickTitle, pickList, btns]);
    inp.focus();
  }

  function openRegexRenameGroupPopup(scope, oldGroupName) {
    const title = h('div', 'dlb-pop-title', `重命名分组「${oldGroupName}」`);
    const inp = h('input', 'dlb-input');
    inp.type = 'text';
    inp.value = oldGroupName;
    inp.placeholder = '输入新的分组名称…';
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') okBtn.click();
      if (e.key === 'Escape') closePopup();
    });

    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '确定');
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => {
      const nextName = inp.value.replace(/[\r\n]+/g, ' ').trim();
      if (!nextName || nextName === '未分组') {
        toast('请输入有效的分组名称', 'warn');
        return;
      }
      if (nextName === oldGroupName) {
        closePopup();
        return;
      }
      const store = loadRegexSidebarStore();
      const bucket = getRegexBucket(store, scope);
      const idx = bucket.groups.indexOf(oldGroupName);
      if (idx !== -1) {
        if (bucket.groups.includes(nextName)) bucket.groups.splice(idx, 1);
        else bucket.groups[idx] = nextName;
      } else if (!bucket.groups.includes(nextName)) {
        bucket.groups.push(nextName);
      }
      Object.keys(bucket.assignments).forEach((k) => {
        if (bucket.assignments[k] === oldGroupName) bucket.assignments[k] = nextName;
      });
      if (oldGroupName in bucket.collapsed) {
        bucket.collapsed[nextName] = bucket.collapsed[oldGroupName];
        delete bucket.collapsed[oldGroupName];
      }
      saveRegexSidebarStore(store);
      closePopup();
      renderRegexPage();
      toast(`分组已重命名为「${nextName}」`, 'success');
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, inp, btns]);
    inp.focus();
    inp.select();
  }

  function openRegexNewItemPopup(scope, defaultGroup = '') {
    if (scope === 'character' && !getActiveRealCharacterForRegex(ctx())) {
      toast('请先进入一个角色聊天后再新建局部正则', 'warn');
      return;
    }
    const store = loadRegexSidebarStore();
    const bucket = getRegexBucket(store, scope);
    const scopeNames = { global: '全局正则', preset: '预设正则', character: '局部正则' };

    const title = h('div', 'dlb-pop-title', `新建${scopeNames[scope] || '正则'}`);
    const nameInp = h('input', 'dlb-input');
    nameInp.type = 'text';
    nameInp.placeholder = '输入正则名称（例如：隐藏思维链）…';
    nameInp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') okBtn.click();
      if (e.key === 'Escape') closePopup();
    });

    const grpSel = h('select', 'dlb-input');
    grpSel.style.marginTop = '7px';
    const optNone = h('option', '', '不分组（未分组）');
    optNone.value = '';
    grpSel.append(optNone);
    bucket.groups.forEach((g) => {
      const op = h('option', '', `分组：${g}`);
      op.value = g;
      if (g === defaultGroup) op.selected = true;
      grpSel.append(op);
    });

    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '创建并展开');
    okBtn.type = 'button';
    okBtn.addEventListener('click', async () => {
      const name = nameInp.value.trim() || '新正则条目';
      const newId = (win.crypto && typeof win.crypto.randomUUID === 'function')
        ? win.crypto.randomUUID()
        : `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newItem = normalizeSidebarRegexItem({
        id: newId,
        script_name: name,
        enabled: true,
        run_on_edit: false,
        find_regex: '',
        replace_string: '',
        trim_strings: '',
        source: { user_input: false, ai_output: true, slash_command: false, world_info: false, reasoning: false },
        destination: { display: true, prompt: false },
        min_depth: null,
        max_depth: null,
        scope,
      }, M_STATE.regexItems.length, scope);

      let lastScopeIdx = -1;
      M_STATE.regexItems.forEach((it, i) => { if (it.scope === scope) lastScopeIdx = i; });
      if (lastScopeIdx >= 0) M_STATE.regexItems.splice(lastScopeIdx + 1, 0, newItem);
      else M_STATE.regexItems.push(newItem);

      const chosenGroup = grpSel.value || '';
      if (chosenGroup) {
        const s2 = loadRegexSidebarStore();
        setSidebarRegexItemGroup(s2, scope, newItem, chosenGroup);
        const b2 = getRegexBucket(s2, scope);
        b2.collapsed[chosenGroup] = false;
        saveRegexSidebarStore(s2);
      }

      M_STATE.regexExpandedUid = newItem.uid;
      delete M_STATE.regexDrafts[newItem.uid];
      closePopup();
      await saveSidebarRegexScope(scope);
      renderRegexPage();
      toast(`已新建「${name}」`, 'success');
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, nameInp, grpSel, btns]);
    nameInp.focus();
  }

  function buildRegexCardNode(item, scopePos, scopeItems, bucket, allGroupNames) {
    const isExpanded = M_STATE.regexExpandedUid === item.uid;
    const card = h('div', `usb-rx-item${item.enabled ? '' : ' is-disabled'}${isExpanded ? ' is-expanded' : ''}`);

    const head = h('div', 'usb-rx-item-head');
    const left = h('div', 'usb-rx-item-left');
    left.append(
      h('span', 'usb-rx-idx', `#${scopePos + 1}`),
      h('span', 'usb-rx-name', item.script_name || '未命名正则')
    );

    const right = h('div', 'usb-rx-item-right');
    if (M_STATE.regexSortMode) {
      const upBtn = h('button', 'usb-rx-mini-btn', '↑');
      upBtn.type = 'button';
      upBtn.title = '上移';
      upBtn.disabled = scopePos <= 0;
      upBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (scopePos <= 0) return;
        const prevItem = scopeItems[scopePos - 1];
        const gA = M_STATE.regexItems.findIndex((r) => r.uid === item.uid);
        const gB = M_STATE.regexItems.findIndex((r) => r.uid === prevItem.uid);
        if (gA < 0 || gB < 0) return;
        M_STATE.regexItems[gA] = prevItem;
        M_STATE.regexItems[gB] = item;
        const s2 = loadRegexSidebarStore();
        const b2 = getRegexBucket(s2, item.scope);
        const prevG = getSidebarRegexItemGroup(b2, prevItem);
        const curG = getSidebarRegexItemGroup(b2, item);
        if (prevG !== curG) {
          setSidebarRegexItemGroup(s2, item.scope, item, prevG);
          saveRegexSidebarStore(s2);
        }
        await saveSidebarRegexScope(item.scope);
        renderRegexPage();
      });

      const downBtn = h('button', 'usb-rx-mini-btn', '↓');
      downBtn.type = 'button';
      downBtn.title = '下移';
      downBtn.disabled = scopePos >= scopeItems.length - 1;
      downBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (scopePos >= scopeItems.length - 1) return;
        const nextItem = scopeItems[scopePos + 1];
        const gA = M_STATE.regexItems.findIndex((r) => r.uid === item.uid);
        const gB = M_STATE.regexItems.findIndex((r) => r.uid === nextItem.uid);
        if (gA < 0 || gB < 0) return;
        M_STATE.regexItems[gA] = nextItem;
        M_STATE.regexItems[gB] = item;
        const s2 = loadRegexSidebarStore();
        const b2 = getRegexBucket(s2, item.scope);
        const nextG = getSidebarRegexItemGroup(b2, nextItem);
        const curG = getSidebarRegexItemGroup(b2, item);
        if (nextG !== curG) {
          setSidebarRegexItemGroup(s2, item.scope, item, nextG);
          saveRegexSidebarStore(s2);
        }
        await saveSidebarRegexScope(item.scope);
        renderRegexPage();
      });
      right.append(upBtn, downBtn);
    }

    const sw = h('button', `usb-rx-sw${item.enabled ? ' is-on' : ''}`);
    sw.type = 'button';
    sw.title = item.enabled ? '已开启 · 点击关闭' : '已关闭 · 点击开启';
    sw.addEventListener('click', async (e) => {
      e.stopPropagation();
      item.enabled = !item.enabled;
      sw.classList.toggle('is-on', item.enabled);
      card.classList.toggle('is-disabled', !item.enabled);
      await saveSidebarRegexScope(item.scope);
      if (M_STATE.regexFilter !== 'all') renderRegexPage();
      else updateRegexHeaderCounters();
    });
    right.append(sw);

    head.append(left, right);
    head.addEventListener('click', () => {
      M_STATE.regexExpandedUid = isExpanded ? '' : item.uid;
      renderRegexPage();
    });
    card.append(head);

    if (isExpanded) {
      if (!M_STATE.regexDrafts[item.uid]) {
        M_STATE.regexDrafts[item.uid] = {
          script_name: item.script_name,
          group: getSidebarRegexItemGroup(bucket, item),
          find_regex: item.find_regex,
          replace_string: item.replace_string,
          trim_strings: item.trim_strings,
          min_depth: item.min_depth === null || item.min_depth === undefined ? '' : String(item.min_depth),
          max_depth: item.max_depth === null || item.max_depth === undefined ? '' : String(item.max_depth),
          run_on_edit: Boolean(item.run_on_edit),
          source: { ...item.source },
          destination: { ...item.destination },
        };
      }
      const d = M_STATE.regexDrafts[item.uid];
      const body = h('div', 'usb-rx-body');

      const nameF = h('div', 'usb-rx-field');
      nameF.append(h('div', 'usb-rx-label-row', '正则名称'));
      const nameIn = h('input', 'dlb-input');
      nameIn.type = 'text';
      nameIn.value = d.script_name;
      nameIn.addEventListener('keydown', (e) => e.stopPropagation());
      nameIn.addEventListener('input', () => { d.script_name = nameIn.value; });
      nameF.append(nameIn);
      body.append(nameF);

      const grpF = h('div', 'usb-rx-field');
      grpF.append(h('div', 'usb-rx-label-row', '侧边栏分组（不同步酒馆原生）'));
      const grpRow = h('div', 'usb-rx-grid2');
      const grpSel = h('select', 'dlb-input');
      const opNone = h('option', '', '未分组');
      opNone.value = '';
      grpSel.append(opNone);
      allGroupNames.forEach((g) => {
        const op = h('option', '', g);
        op.value = g;
        if (g === d.group) op.selected = true;
        grpSel.append(op);
      });
      const grpIn = h('input', 'dlb-input');
      grpIn.type = 'text';
      grpIn.placeholder = '或输入新分组名…';
      grpIn.value = d.group;
      grpIn.addEventListener('keydown', (e) => e.stopPropagation());
      grpIn.addEventListener('input', () => { d.group = grpIn.value.trim(); });
      grpSel.addEventListener('change', () => {
        d.group = grpSel.value;
        grpIn.value = grpSel.value;
      });
      grpRow.append(grpSel, grpIn);
      grpF.append(grpRow);
      body.append(grpF);

      const findF = h('div', 'usb-rx-field');
      const findLab = h('div', 'usb-rx-label-row');
      findLab.append(h('span', '', '查找正则 (find_regex)'));
      const findFsBtn = h('button', 'usb-rx-mini-btn', '全屏');
      findFsBtn.type = 'button';
      findFsBtn.addEventListener('click', () => {
        openRegexFieldFullscreen(item, 'find_regex', '查找正则', d.find_regex, (val) => {
          d.find_regex = val;
          findTa.value = val;
        });
      });
      findLab.append(findFsBtn);
      const findTa = h('textarea', 'usb-rx-ta');
      findTa.value = d.find_regex;
      findTa.placeholder = '例如：/<thinking>[\\s\\S]*?<\\/thinking>/gm';
      findTa.addEventListener('keydown', (e) => e.stopPropagation());
      findTa.addEventListener('input', () => { d.find_regex = findTa.value; });
      findF.append(findLab, findTa);
      body.append(findF);

      const repF = h('div', 'usb-rx-field');
      const repLab = h('div', 'usb-rx-label-row');
      repLab.append(h('span', '', '替换为 (replace_string)'));
      const repFsBtn = h('button', 'usb-rx-mini-btn', '全屏');
      repFsBtn.type = 'button';
      repFsBtn.addEventListener('click', () => {
        openRegexFieldFullscreen(item, 'replace_string', '替换内容', d.replace_string, (val) => {
          d.replace_string = val;
          repTa.value = val;
        });
      });
      repLab.append(repFsBtn);
      const repTa = h('textarea', 'usb-rx-ta');
      repTa.value = d.replace_string;
      repTa.placeholder = '输入替换后的文本或 HTML…';
      repTa.addEventListener('keydown', (e) => e.stopPropagation());
      repTa.addEventListener('input', () => { d.replace_string = repTa.value; });
      repF.append(repLab, repTa);
      body.append(repF);

      const trimF = h('div', 'usb-rx-field');
      trimF.append(h('div', 'usb-rx-label-row', '修剪字符串 (trim_strings，每行一条)'));
      const trimTa = h('textarea', 'usb-rx-ta');
      trimTa.style.minHeight = '42px';
      trimTa.value = d.trim_strings;
      trimTa.placeholder = '可选，每行一条…';
      trimTa.addEventListener('keydown', (e) => e.stopPropagation());
      trimTa.addEventListener('input', () => { d.trim_strings = trimTa.value; });
      trimF.append(trimTa);
      body.append(trimF);

      const srcF = h('div', 'usb-rx-field');
      srcF.append(h('div', 'usb-rx-label-row', '作用来源'));
      const srcChips = h('div', 'usb-rx-chips');
      [
        ['user_input', '用户输入'],
        ['ai_output', 'AI输出'],
        ['slash_command', '斜杠命令'],
        ['world_info', '世界书'],
        ['reasoning', '思维链'],
      ].forEach(([k, lbl]) => {
        const ch = h('span', `usb-rx-chip${d.source[k] ? ' is-on' : ''}`, lbl);
        ch.addEventListener('click', () => {
          d.source[k] = !d.source[k];
          ch.classList.toggle('is-on', d.source[k]);
        });
        srcChips.append(ch);
      });
      srcF.append(srcChips);
      body.append(srcF);

      const dstF = h('div', 'usb-rx-field');
      dstF.append(h('div', 'usb-rx-label-row', '作用目标与选项'));
      const dstChips = h('div', 'usb-rx-chips');
      [
        ['display', '仅格式显示', 'dst'],
        ['prompt', '仅格式提示词', 'dst'],
        ['run_on_edit', '编辑时运行', 'opt'],
      ].forEach(([k, lbl, kind]) => {
        const isOn = kind === 'dst' ? d.destination[k] : d.run_on_edit;
        const ch = h('span', `usb-rx-chip${isOn ? ' is-on' : ''}`, lbl);
        ch.addEventListener('click', () => {
          if (kind === 'dst') {
            d.destination[k] = !d.destination[k];
            ch.classList.toggle('is-on', d.destination[k]);
          } else {
            d.run_on_edit = !d.run_on_edit;
            ch.classList.toggle('is-on', d.run_on_edit);
          }
        });
        dstChips.append(ch);
      });
      dstF.append(dstChips);
      body.append(dstF);

      const depRow = h('div', 'usb-rx-grid2');
      const minF = h('div', 'usb-rx-field');
      minF.append(h('div', 'usb-rx-label-row', '最小深度'));
      const minIn = h('input', 'dlb-input');
      minIn.type = 'number';
      minIn.placeholder = '不限';
      minIn.value = d.min_depth;
      minIn.addEventListener('keydown', (e) => e.stopPropagation());
      minIn.addEventListener('input', () => { d.min_depth = minIn.value; });
      minF.append(minIn);

      const maxF = h('div', 'usb-rx-field');
      maxF.append(h('div', 'usb-rx-label-row', '最大深度'));
      const maxIn = h('input', 'dlb-input');
      maxIn.type = 'number';
      maxIn.placeholder = '不限';
      maxIn.value = d.max_depth;
      maxIn.addEventListener('keydown', (e) => e.stopPropagation());
      maxIn.addEventListener('input', () => { d.max_depth = maxIn.value; });
      maxF.append(maxIn);
      depRow.append(minF, maxF);
      body.append(depRow);

      const foot = h('div', 'usb-rx-foot-btns');
      const leftActs = h('div');
      leftActs.style.cssText = 'display:flex;gap:5px;';

      const copyBtn = h('button', 'usb-rx-mini-btn', '复制');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', async () => {
        const cloned = JSON.parse(JSON.stringify(item));
        cloned.id = (win.crypto && typeof win.crypto.randomUUID === 'function')
          ? win.crypto.randomUUID()
          : `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        cloned.uid = `${cloned.scope}::${cloned.id}`;
        cloned.script_name = `${cloned.script_name || '未命名正则'} (副本)`;
        const gIdx = M_STATE.regexItems.findIndex((r) => r.uid === item.uid);
        M_STATE.regexItems.splice(gIdx + 1, 0, cloned);
        const s2 = loadRegexSidebarStore();
        const b2 = getRegexBucket(s2, item.scope);
        const curG = getSidebarRegexItemGroup(b2, item);
        if (curG) {
          setSidebarRegexItemGroup(s2, item.scope, cloned, curG);
          saveRegexSidebarStore(s2);
        }
        M_STATE.regexExpandedUid = cloned.uid;
        await saveSidebarRegexScope(item.scope);
        renderRegexPage();
        toast('已复制正则条目', 'success');
      });

      const delBtn = h('button', 'usb-rx-mini-btn is-danger', '删除');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        const t = h('div', 'dlb-pop-title', '删除正则条目');
        const msg = h('div', '', `确定要删除「${item.script_name || '未命名正则'}」吗？`);
        msg.style.cssText = 'font-size:12px;color:var(--dlb-ink-sub);line-height:1.5;';
        const pBtns = h('div', 'dlb-pop-btns');
        const cBtn = h('button', 'dlb-btn', '取消');
        cBtn.type = 'button';
        cBtn.addEventListener('click', closePopup);
        const okD = h('button', 'dlb-btn is-primary', '确认删除');
        okD.type = 'button';
        okD.addEventListener('click', async () => {
          const sc = item.scope;
          const idx = M_STATE.regexItems.findIndex((r) => r.uid === item.uid);
          if (idx >= 0) M_STATE.regexItems.splice(idx, 1);
          delete M_STATE.regexDrafts[item.uid];
          if (M_STATE.regexExpandedUid === item.uid) M_STATE.regexExpandedUid = '';
          closePopup();
          await saveSidebarRegexScope(sc);
          renderRegexPage();
          toast('已删除正则条目', 'info');
        });
        pBtns.append(cBtn, okD);
        showPopup([t, msg, pBtns]);
      });

      leftActs.append(copyBtn, delBtn);

      const saveBtn = h('button', 'dlb-btn is-primary', '保存修改');
      saveBtn.type = 'button';
      saveBtn.style.cssText = 'padding:5px 12px;font-size:11.5px;';
      saveBtn.addEventListener('click', async () => {
        const oldName = item.script_name;
        item.script_name = d.script_name.trim() || '未命名正则';
        item.find_regex = d.find_regex;
        item.replace_string = d.replace_string;
        item.trim_strings = d.trim_strings;
        item.min_depth = d.min_depth !== '' && !Number.isNaN(Number(d.min_depth)) ? Number(d.min_depth) : null;
        item.max_depth = d.max_depth !== '' && !Number.isNaN(Number(d.max_depth)) ? Number(d.max_depth) : null;
        item.run_on_edit = Boolean(d.run_on_edit);
        item.source = { ...d.source };
        item.destination = { ...d.destination };

        const s2 = loadRegexSidebarStore();
        const b2 = getRegexBucket(s2, item.scope);
        if (oldName !== item.script_name) {
          delete b2.assignments[`name::${oldName}`];
        }
        setSidebarRegexItemGroup(s2, item.scope, item, d.group);
        saveRegexSidebarStore(s2);

        saveBtn.disabled = true;
        await saveSidebarRegexScope(item.scope);
        saveBtn.disabled = false;
        delete M_STATE.regexDrafts[item.uid];
        renderRegexPage();
        toast('正则已保存', 'success');
      });

      foot.append(leftActs, saveBtn);
      body.append(foot);
      card.append(body);
    }

    return card;
  }

  function updateRegexHeaderCounters() {
    if (!M_UI.regexScopeBtns) return;
    const gCnt = M_STATE.regexItems.filter((i) => i.scope === 'global').length;
    const pCnt = M_STATE.regexItems.filter((i) => i.scope === 'preset').length;
    const cCnt = M_STATE.regexItems.filter((i) => i.scope === 'character').length;
    if (M_UI.regexScopeBtns.global) {
      M_UI.regexScopeBtns.global.textContent = `全局 (${gCnt})`;
      M_UI.regexScopeBtns.global.classList.toggle('is-active', M_STATE.regexScope === 'global');
    }
    if (M_UI.regexScopeBtns.preset) {
      M_UI.regexScopeBtns.preset.textContent = `预设 (${pCnt})`;
      M_UI.regexScopeBtns.preset.classList.toggle('is-active', M_STATE.regexScope === 'preset');
    }
    if (M_UI.regexScopeBtns.character) {
      M_UI.regexScopeBtns.character.textContent = `局部 (${cCnt})`;
      M_UI.regexScopeBtns.character.classList.toggle('is-active', M_STATE.regexScope === 'character');
    }
    if (M_UI.regexContextBadge) {
      if (M_STATE.regexScope === 'global') {
        M_UI.regexContextBadge.textContent = `全局生效 · 共 ${gCnt} 条`;
      } else if (M_STATE.regexScope === 'preset') {
        M_UI.regexContextBadge.textContent = `当前预设：${M_STATE.regexPresetName || getRegexActivePresetName()}`;
      } else {
        const cn = M_STATE.regexCharName || getRegexActiveCharName();
        M_UI.regexContextBadge.textContent = cn ? `当前角色：${cn}` : '未进入角色聊天（无局部正则）';
      }
    }
  }

  function renderRegexPage() {
    if (!M_UI.regexList) return;
    updateRegexHeaderCounters();

    if (M_UI.regexFilterBtns) {
      Object.entries(M_UI.regexFilterBtns).forEach(([k, btn]) => {
        btn.classList.toggle('is-active', M_STATE.regexFilter === k);
      });
    }
    if (M_UI.regexSortBtn) {
      M_UI.regexSortBtn.classList.toggle('is-active', Boolean(M_STATE.regexSortMode));
      M_UI.regexSortBtn.textContent = M_STATE.regexSortMode ? '完成排序' : '排序';
    }

    M_UI.regexList.textContent = '';
    const scope = M_STATE.regexScope;
    const scopeItems = M_STATE.regexItems.filter((it) => it.scope === scope);
    const store = loadRegexSidebarStore();
    const bucket = getRegexBucket(store, scope);

    const groupOrder = [...bucket.groups];
    scopeItems.forEach((it) => {
      const g = getSidebarRegexItemGroup(bucket, it);
      if (g && !groupOrder.includes(g)) groupOrder.push(g);
    });

    const kw = (M_STATE.regexSearch || '').trim().toLowerCase();
    const matchesFilter = (it, grpName) => {
      if (M_STATE.regexFilter === 'enabled' && !it.enabled) return false;
      if (M_STATE.regexFilter === 'disabled' && it.enabled) return false;
      if (!kw) return true;
      return (
        (grpName && grpName.toLowerCase().includes(kw))
        || (it.script_name || '').toLowerCase().includes(kw)
        || (it.find_regex || '').toLowerCase().includes(kw)
        || (it.replace_string || '').toLowerCase().includes(kw)
      );
    };

    const frag = doc.createDocumentFragment();
    const hasCustomGroups = groupOrder.length > 0;

    if (!scopeItems.length && !hasCustomGroups) {
      const empty = h('div', 'dlb-card');
      empty.style.cssText = 'text-align:center;color:var(--dlb-ink-sub);font-size:12px;padding:22px 12px;';
      empty.textContent = '当前分类暂无正则条目，点击上方「+ 新建」添加';
      frag.append(empty);
      M_UI.regexList.append(frag);
      return;
    }

    let renderedCount = 0;

    if (hasCustomGroups) {

      groupOrder.forEach((gName, gIdx) => {
        const allInGroup = [];
        scopeItems.forEach((it, sPos) => {
          if (getSidebarRegexItemGroup(bucket, it) === gName) {
            allInGroup.push({ item: it, sPos });
          }
        });
        const matched = allInGroup.filter(({ item }) => matchesFilter(item, gName));
        if (kw && !matched.length && !gName.toLowerCase().includes(kw)) return;
        if (M_STATE.regexFilter !== 'all' && !matched.length) return;

        const isCollapsed = kw ? false : Boolean(bucket.collapsed[gName]);
        const grpBox = h('div', `usb-rx-grp${isCollapsed ? ' is-collapsed' : ''}`);
        const grpHead = h('div', 'usb-rx-grp-head');
        const grpLeft = h('div', 'usb-rx-grp-left');
        const enabledInGrp = allInGroup.filter(({ item }) => item.enabled).length;
        grpLeft.append(
          h('span', 'usb-rx-grp-title', gName),
          h('span', 'usb-rx-grp-cnt', `${enabledInGrp}/${allInGroup.length}`)
        );

        const grpActs = h('div', 'usb-rx-grp-actions');
        if (M_STATE.regexSortMode) {
          const gUp = h('button', 'usb-rx-mini-btn', '↑');
          gUp.type = 'button';
          gUp.title = '上移分组';
          gUp.disabled = gIdx <= 0;
          gUp.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (gIdx <= 0) return;
            const s2 = loadRegexSidebarStore();
            const b2 = getRegexBucket(s2, scope);
            const arr = [...groupOrder];
            [arr[gIdx - 1], arr[gIdx]] = [arr[gIdx], arr[gIdx - 1]];
            b2.groups = arr;
            saveRegexSidebarStore(s2);

            const reordered = [];
            arr.forEach((gn) => {
              scopeItems.forEach((it) => { if (getSidebarRegexItemGroup(b2, it) === gn) reordered.push(it); });
            });
            scopeItems.forEach((it) => { if (!getSidebarRegexItemGroup(b2, it)) reordered.push(it); });
            let ptr = 0;
            M_STATE.regexItems = M_STATE.regexItems.map((it) => (it.scope === scope ? reordered[ptr++] : it));
            await saveSidebarRegexScope(scope);
            renderRegexPage();
          });

          const gDown = h('button', 'usb-rx-mini-btn', '↓');
          gDown.type = 'button';
          gDown.title = '下移分组';
          gDown.disabled = gIdx >= groupOrder.length - 1;
          gDown.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (gIdx >= groupOrder.length - 1) return;
            const s2 = loadRegexSidebarStore();
            const b2 = getRegexBucket(s2, scope);
            const arr = [...groupOrder];
            [arr[gIdx + 1], arr[gIdx]] = [arr[gIdx], arr[gIdx + 1]];
            b2.groups = arr;
            saveRegexSidebarStore(s2);
            const reordered = [];
            arr.forEach((gn) => {
              scopeItems.forEach((it) => { if (getSidebarRegexItemGroup(b2, it) === gn) reordered.push(it); });
            });
            scopeItems.forEach((it) => { if (!getSidebarRegexItemGroup(b2, it)) reordered.push(it); });
            let ptr = 0;
            M_STATE.regexItems = M_STATE.regexItems.map((it) => (it.scope === scope ? reordered[ptr++] : it));
            await saveSidebarRegexScope(scope);
            renderRegexPage();
          });
          grpActs.append(gUp, gDown);
        }

        const renameBtn = h('button', 'usb-rx-mini-btn', '改名');
        renameBtn.type = 'button';
        renameBtn.title = '修改分组名称';
        renameBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openRegexRenameGroupPopup(scope, gName);
        });

        const delGrpBtn = h('button', 'usb-rx-mini-btn is-danger', '解散');
        delGrpBtn.type = 'button';
        delGrpBtn.title = '解散此分组（不删除组内正则）';
        delGrpBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const t = h('div', 'dlb-pop-title', `解散分组「${gName}」`);
          const msg = h('div', '', `组内的 ${allInGroup.length} 条正则不会被删除，将回到未分组状态。`);
          msg.style.cssText = 'font-size:12px;color:var(--dlb-ink-sub);line-height:1.5;';
          const pBtns = h('div', 'dlb-pop-btns');
          const cBtn = h('button', 'dlb-btn', '取消');
          cBtn.type = 'button';
          cBtn.addEventListener('click', closePopup);
          const okBtn = h('button', 'dlb-btn is-primary', '确认解散');
          okBtn.type = 'button';
          okBtn.addEventListener('click', () => {
            const s2 = loadRegexSidebarStore();
            const b2 = getRegexBucket(s2, scope);
            b2.groups = b2.groups.filter((x) => x !== gName);
            Object.keys(b2.assignments).forEach((k) => {
              if (b2.assignments[k] === gName) delete b2.assignments[k];
            });
            delete b2.collapsed[gName];
            saveRegexSidebarStore(s2);
            closePopup();
            renderRegexPage();
            toast(`已解散分组「${gName}」`, 'info');
          });
          pBtns.append(cBtn, okBtn);
          showPopup([t, msg, pBtns]);
        });

        grpActs.append(renameBtn, delGrpBtn);

        if (allInGroup.length > 0) {
          const allOn = enabledInGrp === allInGroup.length;
          const gSw = h('button', `usb-rx-sw${allOn ? ' is-on' : ''}`);
          gSw.type = 'button';
          gSw.title = allOn ? '整组已开启 · 点击整组关闭' : '点击整组开启';
          gSw.addEventListener('click', async (e) => {
            e.stopPropagation();
            const nextOn = !allOn;
            allInGroup.forEach(({ item }) => { item.enabled = nextOn; });
            await saveSidebarRegexScope(scope);
            renderRegexPage();
            toast(`已${nextOn ? '开启' : '关闭'}「${gName}」内 ${allInGroup.length} 条正则`, 'info');
          });
          grpActs.append(gSw);
        }

        grpHead.append(grpLeft, grpActs);
        grpHead.addEventListener('click', () => {
          const s2 = loadRegexSidebarStore();
          const b2 = getRegexBucket(s2, scope);
          const nextCol = !grpBox.classList.contains('is-collapsed');
          b2.collapsed[gName] = nextCol;
          saveRegexSidebarStore(s2);
          grpBox.classList.toggle('is-collapsed', nextCol);
        });

        const grpBody = h('div', 'usb-rx-grp-body');
        if (!matched.length) {
          const em = h('div', '', '此分组暂无正则，点击条目展开后可修改所属分组');
          em.style.cssText = 'font-size:11px;color:var(--dlb-ink-sub);text-align:center;padding:8px 4px;';
          grpBody.append(em);
        } else {
          matched.forEach(({ item, sPos }) => {
            grpBody.append(buildRegexCardNode(item, sPos, scopeItems, bucket, groupOrder));
            renderedCount++;
          });
        }

        grpBox.append(grpHead, grpBody);
        frag.append(grpBox);
      });

      const ungrouped = [];
      scopeItems.forEach((it, sPos) => {
        if (!getSidebarRegexItemGroup(bucket, it)) ungrouped.push({ item: it, sPos });
      });
      const matchedUngrouped = ungrouped.filter(({ item }) => matchesFilter(item, '未分组'));
      if (matchedUngrouped.length > 0) {
        const isCol = kw ? false : Boolean(bucket.collapsed['__ungrouped__']);
        const uBox = h('div', `usb-rx-grp${isCol ? ' is-collapsed' : ''}`);
        const uHead = h('div', 'usb-rx-grp-head');
        const uLeft = h('div', 'usb-rx-grp-left');
        const enCnt = ungrouped.filter(({ item }) => item.enabled).length;
        uLeft.append(
          h('span', 'usb-rx-grp-title', '未分组'),
          h('span', 'usb-rx-grp-cnt', `${enCnt}/${ungrouped.length}`)
        );
        uHead.append(uLeft);
        uHead.addEventListener('click', () => {
          const s2 = loadRegexSidebarStore();
          const b2 = getRegexBucket(s2, scope);
          const nextCol = !uBox.classList.contains('is-collapsed');
          b2.collapsed['__ungrouped__'] = nextCol;
          saveRegexSidebarStore(s2);
          uBox.classList.toggle('is-collapsed', nextCol);
        });
        const uBody = h('div', 'usb-rx-grp-body');
        matchedUngrouped.forEach(({ item, sPos }) => {
          uBody.append(buildRegexCardNode(item, sPos, scopeItems, bucket, groupOrder));
          renderedCount++;
        });
        uBox.append(uHead, uBody);
        frag.append(uBox);
      }
    } else {

      const wrap = h('div');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
      scopeItems.forEach((it, sPos) => {
        if (!matchesFilter(it, '')) return;
        wrap.append(buildRegexCardNode(it, sPos, scopeItems, bucket, groupOrder));
        renderedCount++;
      });
      if (renderedCount > 0) frag.append(wrap);
    }

    if (renderedCount === 0 && !hasCustomGroups) {
      const empty = h('div', 'dlb-card');
      empty.style.cssText = 'text-align:center;color:var(--dlb-ink-sub);font-size:12px;padding:22px 12px;';
      empty.textContent = kw ? '没有匹配的正则条目' : '当前筛选条件下暂无正则';
      frag.append(empty);
    }

    M_UI.regexList.append(frag);
  }


      // Build pane DOM
    const paneRegex = h('div', 'dlb-pane');
    const regexToolCard = h('div', 'dlb-card');

    const regexScopeBar = h('div', 'usb-rx-scope-bar');
    const regexScopeBtns = {};
    [
      ['global', '全局 (0)'],
      ['preset', '预设 (0)'],
      ['character', '局部 (0)'],
    ].forEach(([sc, lbl]) => {
      const btn = h('button', `usb-rx-scope-btn${M_STATE.regexScope === sc ? ' is-active' : ''}`, lbl);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        M_STATE.regexScope = sc;
        M_STATE.regexExpandedUid = '';
        renderRegexPage();
      });
      regexScopeBtns[sc] = btn;
      regexScopeBar.append(btn);
    });

    const regexSubRow = h('div', 'usb-rx-subrow');
    const regexContextBadge = h('span', 'usb-rx-context-badge', '全局生效');
    const regexRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
    regexRefreshSm.type = 'button';
    regexRefreshSm.addEventListener('click', () => {
      loadSidebarRegexes(false);
      toast('已刷新正则列表', 'info');
    });
    regexSubRow.append(regexContextBadge, regexRefreshSm);

    const regexSearchIn = h('input', 'dlb-input');
    regexSearchIn.type = 'search';
    regexSearchIn.placeholder = '搜索正则名称、分组、查找或替换内容…';
    regexSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    regexSearchIn.addEventListener('input', () => {
      M_STATE.regexSearch = regexSearchIn.value;
      renderRegexPage();
    });

    const regexActRow = h('div', 'usb-rx-act-row');
    const regexFilterWrap = h('div', 'usb-rx-filter-wrap');
    const regexFilterBtns = {};
    [
      ['all', '全部'],
      ['enabled', '已开'],
      ['disabled', '已关'],
    ].forEach(([fk, flbl]) => {
      const fb = h('button', `usb-rx-flt-btn${M_STATE.regexFilter === fk ? ' is-active' : ''}`, flbl);
      fb.type = 'button';
      fb.addEventListener('click', () => {
        M_STATE.regexFilter = fk;
        renderRegexPage();
      });
      regexFilterBtns[fk] = fb;
      regexFilterWrap.append(fb);
    });

    const regexToolBtns = h('div', 'usb-rx-tool-btns');
    const regexSortBtn = h('button', 'usb-pr-sort-btn', '排序');
    regexSortBtn.type = 'button';
    regexSortBtn.title = '开启/关闭分组与正则条目上下排序';
    regexSortBtn.addEventListener('click', () => {
      M_STATE.regexSortMode = !M_STATE.regexSortMode;
      renderRegexPage();
    });

    const regexNewGrpBtn = h('button', 'usb-pr-sort-btn', '+ 分组');
    regexNewGrpBtn.type = 'button';
    regexNewGrpBtn.title = '新建仅在侧边栏显示的正则分组';
    regexNewGrpBtn.addEventListener('click', () => openRegexNewGroupPopup(M_STATE.regexScope));

    const regexNewBtn = h('button', 'usb-pr-sort-btn', '+ 新建');
    regexNewBtn.type = 'button';
    regexNewBtn.title = '在当前分类新建正则条目';
    regexNewBtn.addEventListener('click', () => openRegexNewItemPopup(M_STATE.regexScope));

    regexToolBtns.append(regexSortBtn, regexNewGrpBtn, regexNewBtn);
    regexActRow.append(regexFilterWrap, regexToolBtns);
    regexToolCard.append(regexScopeBar, regexSubRow, regexSearchIn, regexActRow);

    const regexList = h('div');
    const regexFootNote = h(
      'div',
      'usb-bind-foot-note',
      '分组仅保存在侧边栏内，不同步至酒馆原生正则页 · 预设与局部正则默认读取当前生效项'
    );
    paneRegex.append(regexToolCard, regexList, regexFootNote);

      M_UI.regexScopeBtns = regexScopeBtns;
      M_UI.regexContextBadge = regexContextBadge;
      M_UI.regexFilterBtns = regexFilterBtns;
      M_UI.regexSortBtn = regexSortBtn;
      M_UI.regexList = regexList;

      return {
        pane: paneRegex,
        onShow() {
          loadSidebarRegexes(true);
        },
        onRefresh() {
          loadSidebarRegexes(false);
          toast('已刷新正则列表', 'info');
        },
        onChatChanged() {
          loadSidebarRegexes(true);
        },
        onPresetChanged() {
          loadSidebarRegexes(true);
        },
        onClear() {
          if (M_UI.regexList) M_UI.regexList.textContent = '';
        },
        dispose() {
          disposed = true;
          closeScriptFullscreenEditor();
        },
      };
    },
  });
})();
