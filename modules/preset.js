// SidebarStudio 扩展模块 · 预设管理 (Preset)
// 上传至 GitHub 仓库 modules/preset.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'preset',
    tabId: 'preset',
    label: 'Preset',
    zhLabel: '预设管理',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS, DRAWER_ID, MENU_BARS_ICON,
        callScriptApi, hasScriptApi, estimateLoreTokens,
        getPresetSelectEl, getLoadedPresetNameSafe,
        showPopup, closePopup, closeScriptFullscreenEditor,
        createCustomSelect, closeAllStripPopovers, populateStripPopover,
        startListDragSession,
      } = api;

      let disposed = false;
      const M_STATE = {
        presetSelectedName: '',
        presetDropOpen: false,
        presetDropSearch: '',
        presetDropGroupFilter: 'ALL',
        presetPromptSearch: '',
        presetGroupFilter: 'ALL',
        presetStatusFilter: 'all',
        presetExpandedPromptId: '',
        presetExpandedGroups: new Set(),
        presetDrafts: {},
        presetSortMode: false,
      };
      const M_UI = {};

  function getInstalledPresetCatalog() {
    const names = [];
    const seen = new Set();
    const groupByPreset = new Map();
    const pushName = (raw, grpName = '') => {
      const n = String(raw || '').trim();
      if (!n || n === 'in_use') return;
      if (grpName && !groupByPreset.has(n)) groupByPreset.set(n, String(grpName).trim());
      if (seen.has(n)) return;
      seen.add(n);
      names.push(n);
    };

    try {
      const sel = getPresetSelectEl();
      if (sel) {
        Array.from(sel.querySelectorAll('option')).forEach((opt) => {
          const label = String(opt.textContent || opt.value || '').trim();
          const parentGrp = opt.parentElement && opt.parentElement.tagName === 'OPTGROUP'
            ? String(opt.parentElement.label || '').trim()
            : (opt.getAttribute('data-group') || opt.getAttribute('data-folder') || '');
          pushName(label, parentGrp);
        });
      }
    } catch (_) {}

    try {
      if (hasScriptApi('getPresetNames')) {
        const arr = callScriptApi('getPresetNames') || [];
        arr.forEach((n) => pushName(n));
      }
    } catch (_) {}

    try {
      const c = ctx();
      const ext = c && c.extensionSettings ? c.extensionSettings : null;
      if (ext && typeof ext === 'object') {
        for (const [k, v] of Object.entries(ext)) {
          if (!/bai.?bai|toolkit/i.test(k) || !v || typeof v !== 'object') continue;
          const tryExtractListGroups = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            for (const [sk, sv] of Object.entries(obj)) {
              if (!/preset.*group|group.*preset|presetFolders/i.test(sk)) continue;
              if (Array.isArray(sv)) {
                sv.forEach((g) => {
                  if (!g || typeof g !== 'object') return;
                  const gName = String(g.name || g.title || g.label || '').trim();
                  const items = g.presets || g.items || g.names || g.members || [];
                  if (gName && Array.isArray(items)) {
                    items.forEach((pn) => {
                      const clean = String(pn || '').trim();
                      if (clean) groupByPreset.set(clean, gName);
                    });
                  }
                });
              } else if (sv && typeof sv === 'object') {
                for (const [pk, pv] of Object.entries(sv)) {
                  if (typeof pv === 'string' && pv.trim()) {
                    groupByPreset.set(pk.trim(), pv.trim());
                  } else if (pv && typeof pv === 'object' && Array.isArray(pv.presets || pv.items)) {
                    const gName = String(pv.name || pv.title || pk).trim();
                    (pv.presets || pv.items).forEach((pn) => {
                      const clean = String(pn || '').trim();
                      if (clean && gName) groupByPreset.set(clean, gName);
                    });
                  }
                }
              }
            }
          };
          tryExtractListGroups(v);
          if (v.preset && typeof v.preset === 'object') tryExtractListGroups(v.preset);
        }
      }
    } catch (_) {}

    const loaded = getLoadedPresetNameSafe();
    if (loaded) pushName(loaded);

    const groupNames = [...new Set([...groupByPreset.values()].filter(Boolean))];
    return { names, groupByPreset, groupNames, loaded };
  }

  function switchSillyTavernPreset(presetName) {
    const target = String(presetName || '').trim();
    if (!target) return false;
    const loaded = getLoadedPresetNameSafe();
    if (loaded && loaded === target) {
      toast(`当前已在使用预设「${target}」`, 'info');
      return true;
    }

    try {
      const sel = getPresetSelectEl();
      if (sel) {
        const opts = Array.from(sel.options || []);
        const matched = opts.find(
          (o) => String(o.textContent || '').trim() === target || String(o.value || '').trim() === target
        );
        if (matched) {
          const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
          try { sel.focus({ preventScroll: true }); } catch (_) {}
          sel.value = matched.value;
          matched.selected = true;
          sel.dispatchEvent(new EventCtor('input', { bubbles: true, cancelable: true }));
          sel.dispatchEvent(new EventCtor('change', { bubbles: true, cancelable: true }));
          return true;
        }
      }
    } catch (_) {}

    try {
      if (hasScriptApi('loadPreset')) {
        const ok = callScriptApi('loadPreset', target);
        if (ok !== false) return true;
      }
    } catch (_) {}
    toast(`切换预设「${target}」失败`, 'warning');
    return false;
  }

  function getPromptIdSafe(p, idx) {
    const raw = p && (p.identifier ?? p.id);
    if (raw !== undefined && raw !== null && String(raw) !== '') return String(raw);
    return idx != null ? `prompt_${idx}` : '';
  }

  function normalizePresetNameKey(name) {
    return String(name || '').normalize('NFC').trim();
  }

  function getNativePresetManager() {
    try {
      const c = ctx();
      if (c && typeof c.getPresetManager === 'function') {
        return c.getPresetManager('openai') || c.getPresetManager() || null;
      }
    } catch (_) {}
    return null;
  }

  function getLivePresetSettings(manager = getNativePresetManager()) {
    try {
      const c = ctx();
      const live = c && c.chatCompletionSettings;
      if (live && Array.isArray(live.prompts) && Array.isArray(live.prompt_order)) return live;
    } catch (_) {}
    try {
      if (manager && typeof manager.getPresetList === 'function') {
        const s = manager.getPresetList('openai')?.settings;
        if (s && Array.isArray(s.prompts)) return s;
      }
    } catch (_) {}
    try {
      const c = ctx();
      if (c && c.chatCompletionSettings) return c.chatCompletionSettings;
    } catch (_) {}
    return null;
  }

  function resolveStoredNativePreset(presetName, manager = getNativePresetManager()) {
    if (!presetName || !manager || typeof manager.getPresetList !== 'function') return null;
    try {
      const listObj = manager.getPresetList('openai') || {};
      const { presets, preset_names } = listObj;
      if (!presets || !preset_names) return null;
      const entries = Array.isArray(preset_names)
        ? preset_names.map((name, index) => ({ name, index }))
        : Object.entries(preset_names).map(([name, index]) => ({ name, index }));
      const key = normalizePresetNameKey(presetName);
      let entry = entries.find((e) => e.name === presetName)
        || entries.find((e) => normalizePresetNameKey(e.name) === key);
      if (!entry) {
        const sel = getPresetSelectEl();
        const opts = sel ? Array.from(sel.options || []) : [];
        const opt = opts.find((o) => o.textContent === presetName)
          || opts.find((o) => normalizePresetNameKey(o.textContent) === key);
        if (opt) {
          entry = entries.find((e) => String(e.index) === String(opt.value))
            || (Object.prototype.hasOwnProperty.call(presets, opt.value) ? { name: opt.textContent, index: opt.value } : null);
        }
      }
      if (!entry) return null;
      const stored = Object.prototype.hasOwnProperty.call(presets, entry.index) ? presets[entry.index] : null;
      return stored && typeof stored === 'object' ? { stored, name: entry.name, index: entry.index } : null;
    } catch (_) {
      return null;
    }
  }

  function getActivePromptOrderBlock(root) {
    const blocks = Array.isArray(root && root.prompt_order) ? root.prompt_order : [];
    if (!blocks.length) return null;
    return (
      blocks.find((b) => String(b && b.character_id) === '100001' && Array.isArray(b && b.order)) ||
      blocks.find((b) => Array.isArray(b && b.order) && b.order.length > 0) ||
      blocks.find((b) => Array.isArray(b && b.order)) ||
      null
    );
  }

  function getBaibaiRuntimeGrouping(presetName) {
    try {
      const roots = [win, win && win.parent, win && win.top].filter(Boolean);
      const targetKey = normalizePresetNameKey(presetName);
      for (const r of roots) {
        const inst = r.__baiBaiToolkitExtensionInstalled;
        if (!inst || typeof inst !== 'object') continue;
        const rtName = inst.presetPromptGroupRuntimePresetName;
        if (targetKey && rtName && normalizePresetNameKey(rtName) !== targetKey) continue;
        const rt = inst.presetPromptGroupRuntimeState;
        if (rt && typeof rt === 'object' && Array.isArray(rt.groups)) return rt;
      }
    } catch (_) {}
    return null;
  }

  function readPromptPositionSafe(p) {
    if (p && p.position && typeof p.position === 'object') {
      const t = p.position.type === 'in_chat' ? 'in_chat' : 'relative';
      return {
        type: t,
        depth: Number.isFinite(Number(p.position.depth)) ? Number(p.position.depth) : 4,
        order: Number.isFinite(Number(p.position.order)) ? Number(p.position.order) : 100,
      };
    }
    const isInChat = Number(p && p.injection_position) === 1;
    return {
      type: isInChat ? 'in_chat' : 'relative',
      depth: Number.isFinite(Number(p && p.injection_depth)) ? Number(p.injection_depth) : 4,
      order: Number.isFinite(Number(p && p.injection_order)) ? Number(p.injection_order) : 100,
    };
  }

  function writePromptPositionSafe(targetPrompt, posType, depthVal, orderVal) {
    const t = posType === 'in_chat' ? 'in_chat' : 'relative';
    const d = Number.isFinite(Number(depthVal)) ? Number(depthVal) : 4;
    const o = Number.isFinite(Number(orderVal)) ? Number(orderVal) : 100;
    if (targetPrompt.position && typeof targetPrompt.position === 'object') {
      targetPrompt.position.type = t;
      targetPrompt.position.depth = d;
      targetPrompt.position.order = o;
    } else if ('injection_position' in targetPrompt || 'injection_depth' in targetPrompt || 'injection_order' in targetPrompt) {
      targetPrompt.injection_position = t === 'in_chat' ? 1 : 0;
      targetPrompt.injection_depth = d;
      targetPrompt.injection_order = o;
    } else {
      targetPrompt.position = { type: t, depth: d, order: o };
      targetPrompt.injection_position = t === 'in_chat' ? 1 : 0;
      targetPrompt.injection_depth = d;
      targetPrompt.injection_order = o;
    }
    if ('injection_position' in targetPrompt) targetPrompt.injection_position = t === 'in_chat' ? 1 : 0;
    if ('injection_depth' in targetPrompt) targetPrompt.injection_depth = d;
    if ('injection_order' in targetPrompt) targetPrompt.injection_order = o;
  }

  let _presetRenderTimer = null;
  function scheduleNativePromptRender(presetName) {
    if (_presetRenderTimer) {
      win.clearTimeout(_presetRenderTimer);
      _presetRenderTimer = null;
    }
    _presetRenderTimer = win.setTimeout(() => {
      _presetRenderTimer = null;
      if (disposed) return;
      try {
        if (presetName && normalizePresetNameKey(getLoadedPresetNameSafe()) !== normalizePresetNameKey(presetName)) return;
        const c = ctx();
        const cmds = c && c.SlashCommandParser && c.SlashCommandParser.commands;
        if (cmds && cmds['pm-render'] && typeof cmds['pm-render'].callback === 'function') {
          const res = cmds['pm-render'].callback({ refresh: 'false', quiet: 'true' }, '');
          if (res && typeof res.catch === 'function') res.catch(() => {});
          return;
        }
        const pm = c && typeof c.getChatCompletionPromptManager === 'function' ? c.getChatCompletionPromptManager() : null;
        if (pm && typeof pm.render === 'function') {
          const res = pm.render(false);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        }
      } catch (_) {}
    }, 60);
  }

  function saveNativePresetSettings(presetName) {
    try {
      const c = ctx();
      const save = (c && typeof c.saveSettingsDebounced === 'function' && c.saveSettingsDebounced.bind(c))
        || (win && typeof win.saveSettingsDebounced === 'function' && win.saveSettingsDebounced.bind(win))
        || null;
      if (save) save();
    } catch (_) {}
    scheduleNativePromptRender(presetName);
  }

  function syncBaibaiGroupFlag(presetName, groupId, enabled, liveObj) {
    const gid = String(groupId);
    const applyOnGroups = (list) => {
      if (!Array.isArray(list)) return;
      const g = list.find((item) => item && String(item.id) === gid);
      if (g) g.enabled = Boolean(enabled);
    };
    try {
      applyOnGroups(liveObj?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
      const pm = getNativePresetManager();
      const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
      if (mirror && mirror !== liveObj) {
        applyOnGroups(mirror?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
      }
      const c = ctx();
      applyOnGroups(c?.powerUserSettings?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
      applyOnGroups(c?.serviceSettings?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
      const rt = getBaibaiRuntimeGrouping(presetName);
      if (rt) applyOnGroups(rt.groups);
    } catch (_) {}
  }

  function syncBaibaiPromptMembership(presetName, promptId, targetGroupId, removeFromGroup, liveObj) {
    const pid = String(promptId);
    const applyOnGrouping = (grouping) => {
      if (!grouping || typeof grouping !== 'object') return;
      if (!grouping.prompts || typeof grouping.prompts !== 'object' || Array.isArray(grouping.prompts)) {
        grouping.prompts = {};
      }
      const prev = Object.prototype.hasOwnProperty.call(grouping.prompts, pid) ? grouping.prompts[pid] : null;
      if (removeFromGroup || targetGroupId == null || String(targetGroupId) === '') {
        if (prev && typeof prev === 'object') {
          delete prev.groupId;
          if (!Object.keys(prev).length) delete grouping.prompts[pid];
        } else {
          delete grouping.prompts[pid];
        }
      } else {
        const nextObj = (prev && typeof prev === 'object') ? { ...prev, groupId: String(targetGroupId) } : { groupId: String(targetGroupId) };
        grouping.prompts[pid] = nextObj;
      }
    };
    try {
      applyOnGrouping(liveObj?.extensions?.baibaiToolkit?.presetPromptGroups);
      const pm = getNativePresetManager();
      const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
      if (mirror && mirror !== liveObj) {
        applyOnGrouping(mirror?.extensions?.baibaiToolkit?.presetPromptGroups);
      }
      const c = ctx();
      applyOnGrouping(c?.powerUserSettings?.extensions?.baibaiToolkit?.presetPromptGroups);
      applyOnGrouping(c?.serviceSettings?.extensions?.baibaiToolkit?.presetPromptGroups);
      const rt = getBaibaiRuntimeGrouping(presetName);
      if (rt) applyOnGrouping(rt);
    } catch (_) {}
  }

  function ensureBaibaiGroupingContainer(settingsObj) {
    if (!settingsObj || typeof settingsObj !== 'object') return null;
    if (!settingsObj.extensions || typeof settingsObj.extensions !== 'object' || Array.isArray(settingsObj.extensions)) {
      settingsObj.extensions = {};
    }
    if (!settingsObj.extensions.baibaiToolkit || typeof settingsObj.extensions.baibaiToolkit !== 'object' || Array.isArray(settingsObj.extensions.baibaiToolkit)) {
      settingsObj.extensions.baibaiToolkit = {};
    }
    let grouping = settingsObj.extensions.baibaiToolkit.presetPromptGroups;
    if (!grouping || typeof grouping !== 'object' || Array.isArray(grouping)) {
      grouping = { version: 1, groups: [], prompts: {} };
      settingsObj.extensions.baibaiToolkit.presetPromptGroups = grouping;
    }
    if (!Array.isArray(grouping.groups)) grouping.groups = [];
    if (!grouping.prompts || typeof grouping.prompts !== 'object' || Array.isArray(grouping.prompts)) {
      grouping.prompts = {};
    }
    return grouping;
  }

  function mutateBaibaiGroupingSafe(presetName, mutator) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();
    const c = ctx();

    const applyToTargets = (primaryObj, isLiveObj) => {
      const seen = new Set();
      const runOn = (grouping) => {
        if (!grouping || typeof grouping !== 'object' || seen.has(grouping)) return false;
        seen.add(grouping);
        return Boolean(mutator(grouping));
      };
      let changed = false;
      const gMain = ensureBaibaiGroupingContainer(primaryObj);
      if (gMain && runOn(gMain)) changed = true;
      if (isLiveObj) {
        try {
          const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
          if (mirror && mirror !== primaryObj) {
            const gMir = ensureBaibaiGroupingContainer(mirror);
            if (gMir && runOn(gMir)) changed = true;
          }
          if (c?.powerUserSettings?.extensions?.baibaiToolkit?.presetPromptGroups) {
            runOn(c.powerUserSettings.extensions.baibaiToolkit.presetPromptGroups);
          }
          if (c?.serviceSettings?.extensions?.baibaiToolkit?.presetPromptGroups) {
            runOn(c.serviceSettings.extensions.baibaiToolkit.presetPromptGroups);
          }
          const rt = getBaibaiRuntimeGrouping(presetName);
          if (rt) runOn(rt);
        } catch (_) {}
      }
      return changed;
    };

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      if (live && applyToTargets(live, true)) {
        try {
          const resolved = presetName ? resolveStoredNativePreset(presetName, pm) : null;
          if (resolved && resolved.stored && pm && typeof pm.savePreset === 'function') {
            const cloned = JSON.parse(JSON.stringify(resolved.stored));
            if (applyToTargets(cloned, false)) {
              const r = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
              if (r && typeof r.catch === 'function') r.catch(() => {});
              Object.assign(resolved.stored, cloned);
            }
          }
        } catch (_) {}
        saveNativePresetSettings(presetName);
        return true;
      }
    }

    if (presetName && pm && typeof pm.savePreset === 'function') {
      try {
        const resolved = resolveStoredNativePreset(presetName, pm);
        if (resolved && resolved.stored && typeof resolved.stored === 'object') {
          const cloned = JSON.parse(JSON.stringify(resolved.stored));
          if (applyToTargets(cloned, false)) {
            const r = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (r && typeof r.catch === 'function') r.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return true;
          }
        }
      } catch (err) {
        toast(`保存预设分组失败：${err && err.message ? err.message : err}`, 'warning');
      }
    }

    if (hasScriptApi('updatePresetWith') && presetName) {
      try {
        let changed = false;
        callScriptApi('updatePresetWith', isLoaded ? 'in_use' : presetName, (preset) => {
          if (!preset || typeof preset !== 'object') return preset;
          if (applyToTargets(preset, false)) changed = true;
          return preset;
        });
        if (changed) return true;
      } catch (_) {}
    }
    return false;
  }

  function createBaibaiPresetGroupSafe(presetName, groupName, memberPromptIds = []) {
    const cleanName = String(groupName || '').trim();
    if (!cleanName) return '';
    const newGroupId = `ppg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const memberSet = Array.isArray(memberPromptIds) ? memberPromptIds.map((x) => String(x)).filter(Boolean) : [];
    const ok = mutateBaibaiGroupingSafe(presetName, (grouping) => {
      if (!grouping.groups.some((g) => g && String(g.id) === newGroupId)) {
        grouping.groups.push({
          id: newGroupId,
          name: cleanName,
          enabled: true,
          collapsed: false,
        });
      }
      memberSet.forEach((pid) => {
        const prev = Object.prototype.hasOwnProperty.call(grouping.prompts, pid) ? grouping.prompts[pid] : null;
        grouping.prompts[pid] = (prev && typeof prev === 'object')
          ? { ...prev, groupId: newGroupId }
          : { groupId: newGroupId };
      });
      return true;
    });
    return ok ? newGroupId : '';
  }

  function renameBaibaiPresetGroupSafe(presetName, groupId, nextName) {
    const gid = String(groupId || '');
    const cleanName = String(nextName || '').trim();
    if (!gid || !cleanName) return false;
    return mutateBaibaiGroupingSafe(presetName, (grouping) => {
      const g = grouping.groups.find((item) => item && String(item.id) === gid);
      if (!g) return false;
      g.name = cleanName;
      return true;
    });
  }

  function deleteBaibaiPresetGroupSafe(presetName, groupId) {
    const gid = String(groupId || '');
    if (!gid) return false;
    return mutateBaibaiGroupingSafe(presetName, (grouping) => {
      const idx = grouping.groups.findIndex((item) => item && String(item.id) === gid);
      if (idx < 0) return false;
      grouping.groups.splice(idx, 1);
      Object.keys(grouping.prompts || {}).forEach((pid) => {
        const entry = grouping.prompts[pid];
        const entryGid = entry && typeof entry === 'object' ? String(entry.groupId ?? '') : String(entry ?? '');
        if (entryGid === gid) {
          if (entry && typeof entry === 'object') {
            delete entry.groupId;
            if (!Object.keys(entry).length) delete grouping.prompts[pid];
          } else {
            delete grouping.prompts[pid];
          }
        }
      });
      return true;
    });
  }

  function loadPresetModel(presetName) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();

    let rawObj = null;
    let sourceKind = 'none';
    if (isLoaded) {
      rawObj = getLivePresetSettings(pm);
      if (rawObj && Array.isArray(rawObj.prompts)) sourceKind = 'native_live';
    } else if (presetName) {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored && Array.isArray(resolved.stored.prompts)) {
        rawObj = resolved.stored;
        sourceKind = 'native_stored';
      }
    }

    if (!rawObj && hasScriptApi('getPreset') && presetName) {
      try {
        const helperObj = callScriptApi('getPreset', isLoaded ? 'in_use' : presetName);
        if (helperObj && Array.isArray(helperObj.prompts)) {
          rawObj = helperObj;
          sourceKind = 'helper';
        }
      } catch (_) {}
    }

    if (!rawObj || !Array.isArray(rawObj.prompts)) return null;

    const root = Array.isArray(rawObj.prompts) ? rawObj : (rawObj.settings || rawObj);
    const promptsArr = root.prompts || [];
    const byId = new Map();
    promptsArr.forEach((p, idx) => {
      if (!p || typeof p !== 'object') return;
      const id = getPromptIdSafe(p, idx);
      if (id && !byId.has(id)) byId.set(id, p);
    });

    const hasPromptOrder = Array.isArray(root.prompt_order);
    const orderBlock = hasPromptOrder ? getActivePromptOrderBlock(root) : null;
    const orderList = hasPromptOrder ? (orderBlock?.order || []) : promptsArr;

    const rows = [];
    const seenRowIds = new Set();
    orderList.forEach((entry, idx) => {
      const id = getPromptIdSafe(entry, idx);
      if (!id || seenRowIds.has(id)) return;
      const p = byId.get(id);
      if (!p) return;
      seenRowIds.add(id);
      const enabled = typeof entry.enabled === 'boolean' ? entry.enabled : Boolean(p.enabled);
      rows.push({ id, p, entry, orderIndex: rows.length, enabled });
    });

    const ext = rawObj.extensions || root.extensions || {};
    const storedResolved = (isLoaded && presetName) ? resolveStoredNativePreset(presetName, pm) : null;
    const storedGrouping = storedResolved?.stored?.extensions?.baibaiToolkit?.presetPromptGroups || null;
    const rtGrouping = isLoaded ? getBaibaiRuntimeGrouping(presetName) : null;
    const extGrouping = ext && ext.baibaiToolkit && ext.baibaiToolkit.presetPromptGroups;
    let grouping = (extGrouping && Array.isArray(extGrouping.groups) && extGrouping.groups.length)
      ? extGrouping
      : (rtGrouping && Array.isArray(rtGrouping.groups) ? rtGrouping : extGrouping);
    if (isLoaded && grouping && Array.isArray(grouping.groups) && grouping.groups.length) {
      const hasStoredGroups = Boolean(storedGrouping && Array.isArray(storedGrouping.groups) && storedGrouping.groups.length);
      if (!hasStoredGroups && storedResolved && storedResolved.stored) {
        const membersObj = (grouping.prompts && typeof grouping.prompts === 'object') ? grouping.prompts : {};
        const rowIdSet = new Set(rows.map((r) => r.id));
        const hasAnyOverlap = Object.keys(membersObj).some((pid) => rowIdSet.has(pid));
        if (!hasAnyOverlap && Object.keys(membersObj).length > 0) {
          grouping = null;
        }
      }
    }

    const groups = [];
    const assigned = new Set();
    const groupIds = new Set();

    if (grouping && Array.isArray(grouping.groups) && grouping.groups.length) {
      const members = (grouping.prompts && typeof grouping.prompts === 'object' && !Array.isArray(grouping.prompts))
        ? grouping.prompts
        : {};
      const membersByGroup = new Map();
      rows.forEach((row) => {
        if (!Object.prototype.hasOwnProperty.call(members, row.id)) return;
        const mObj = members[row.id];
        const gid = mObj && typeof mObj === 'object' ? String(mObj.groupId ?? '') : String(mObj ?? '');
        if (!gid) return;
        if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
        membersByGroup.get(gid).push(row);
      });

      grouping.groups.forEach((g, gIdx) => {
        if (!g || typeof g !== 'object' || Array.isArray(g) || g.id == null) return;
        const gid = String(g.id);
        if (!gid || groupIds.has(gid)) return;
        const items = (membersByGroup.get(gid) || []).filter((r) => !assigned.has(r.id));
        groupIds.add(gid);
        items.forEach((r) => assigned.add(r.id));
        groups.push({
          id: gid,
          name: String(g.name || gid).trim(),
          prompts: items,
          baibai: true,
          enabled: g.enabled !== false,
          _baibaiIdx: gIdx,
        });
      });
    }

    if (!groups.length && Array.isArray(ext && ext.entryGrouping)) {
      const rowIndex = new Map(rows.map((r, i) => [r.id, i]));
      ext.entryGrouping.forEach((g) => {
        if (!g || typeof g !== 'object' || Array.isArray(g) || g.id == null) return;
        const gid = String(g.id);
        if (!gid || groupIds.has(gid)) return;
        const a = rowIndex.has(String(g.startIdentifier)) ? rowIndex.get(String(g.startIdentifier)) : -1;
        const b = rowIndex.has(String(g.endIdentifier)) ? rowIndex.get(String(g.endIdentifier)) : -1;
        if (a < 0 || b < a) return;
        const exclusive = String(g.mode || 'inclusive').toLowerCase() === 'exclusive';
        const sliced = rows.slice(exclusive ? a + 1 : a, exclusive ? b : b + 1).filter((r) => !assigned.has(r.id));
        if (sliced.length) {
          groupIds.add(gid);
          sliced.forEach((r) => assigned.add(r.id));
          groups.push({
            id: gid,
            name: String(g.name || gid).trim(),
            prompts: sliced,
            baibai: false,
            isRange: true,
            exclusive,
            moveIds: exclusive
              ? [rows[a].id, ...sliced.map((r) => r.id), rows[b].id]
              : sliced.map((r) => r.id),
            enabled: true,
          });
        }
      });
    }

    groups.sort((a, b) => {
      const ao = a.prompts.length ? a.prompts[0].orderIndex : (1e9 + (a._baibaiIdx || 0));
      const bo = b.prompts.length ? b.prompts[0].orderIndex : (1e9 + (b._baibaiIdx || 0));
      return ao - bo;
    });

    const hasGroups = groups.length > 0;
    if (hasGroups) {
      const unassigned = rows.filter((r) => !assigned.has(r.id));
      if (unassigned.length) {
        groups.push({
          id: '__ungrouped__',
          name: '未分组',
          prompts: unassigned,
          baibai: false,
          isUngrouped: true,
          enabled: true,
        });
      }
    } else {
      groups.push({
        id: '__all__',
        name: '全部条目',
        prompts: rows,
        baibai: false,
        enabled: true,
      });
    }

    const groupByPromptId = new Map();
    groups.forEach((g) => g.prompts.forEach((r) => groupByPromptId.set(r.id, g)));

    return {
      presetName,
      isLoaded,
      sourceKind,
      rawObj,
      rows,
      hasGroups,
      groups,
      groupByPromptId,
      hasBaibaiGroups: groups.some((g) => g.baibai),
    };
  }

  function updatePresetPromptSafe(presetName, promptId, mutator) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pid = String(promptId);
    const pm = getNativePresetManager();

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      if (live && Array.isArray(live.prompts)) {
        let found = false;
        const applyTarget = (settingsObj) => {
          if (!settingsObj || !Array.isArray(settingsObj.prompts)) return false;
          let hit = false;
          for (let i = 0; i < settingsObj.prompts.length; i++) {
            const item = settingsObj.prompts[i];
            if (getPromptIdSafe(item, i) === pid) {
              mutator(item, settingsObj);
              hit = true;
              break;
            }
          }
          if (hit && Array.isArray(settingsObj.prompt_order)) {
            const updatedPrompt = settingsObj.prompts.find((p, i) => getPromptIdSafe(p, i) === pid);
            if (updatedPrompt && typeof updatedPrompt.enabled === 'boolean') {
              settingsObj.prompt_order.forEach((b) => {
                if (!Array.isArray(b && b.order)) return;
                const ent = b.order.find((e) => getPromptIdSafe(e) === pid);
                if (ent) ent.enabled = updatedPrompt.enabled;
              });
            }
          }
          return hit;
        };
        found = applyTarget(live);
        const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
        if (mirror && mirror !== live) applyTarget(mirror);
        if (found) {
          saveNativePresetSettings(presetName);
          return true;
        }
      }
    } else if (presetName && pm && typeof pm.savePreset === 'function') {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored && Array.isArray(resolved.stored.prompts)) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        let found = false;
        for (let i = 0; i < cloned.prompts.length; i++) {
          const item = cloned.prompts[i];
          if (getPromptIdSafe(item, i) === pid) {
            mutator(item, cloned);
            found = true;
            break;
          }
        }
        if (found) {
          const updatedPrompt = cloned.prompts.find((p, i) => getPromptIdSafe(p, i) === pid);
          if (updatedPrompt && typeof updatedPrompt.enabled === 'boolean' && Array.isArray(cloned.prompt_order)) {
            cloned.prompt_order.forEach((b) => {
              if (!Array.isArray(b && b.order)) return;
              const ent = b.order.find((e) => getPromptIdSafe(e) === pid);
              if (ent) ent.enabled = updatedPrompt.enabled;
            });
          }
          try {
            const res = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (res && typeof res.catch === 'function') res.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return true;
          } catch (_) {}
        }
      }
    }

    if (!hasScriptApi('updatePresetWith')) {
      toast('当前环境未检测到预设保存接口', 'warning');
      return false;
    }
    const target = isLoaded ? 'in_use' : presetName;
    if (!target) return false;
    let found = false;
    try {
      callScriptApi('updatePresetWith', target, (preset) => {
        if (!preset || !Array.isArray(preset.prompts)) return preset;
        for (let i = 0; i < preset.prompts.length; i++) {
          const item = preset.prompts[i];
          if (getPromptIdSafe(item, i) === pid) {
            mutator(item, preset);
            found = true;
            break;
          }
        }
        return preset;
      });
      return found;
    } catch (err) {
      toast(`保存预设失败：${err && err.message ? err.message : err}`, 'warning');
      return false;
    }
  }

  function generatePresetPromptId(existingIds = new Set()) {
    for (let i = 0; i < 6; i++) {
      let cand = '';
      try {
        if (win.crypto && typeof win.crypto.randomUUID === 'function') {
          cand = win.crypto.randomUUID();
        }
      } catch (_) {}
      if (!cand) {
        cand = `usb_prompt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      }
      if (!existingIds.has(cand)) return cand;
    }
    return `usb_prompt_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  }

  function createPresetPromptSafe(presetName, opts = {}) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();
    const {
      name = '新条目',
      role = 'system',
      content = '',
      enabled = true,
      posType = 'relative',
      depth = 4,
      order = 100,
      afterPromptId = '',
      baibaiGroupId = '',
      sourcePrompt = null,
    } = opts || {};

    const buildPromptObj = (newId) => {
      const base = sourcePrompt && typeof sourcePrompt === 'object'
        ? JSON.parse(JSON.stringify(sourcePrompt))
        : {};
      delete base.id;
      const t = posType === 'in_chat' ? 'in_chat' : 'relative';
      const d = Number.isFinite(Number(depth)) ? Number(depth) : 4;
      const o = Number.isFinite(Number(order)) ? Number(order) : 100;
      const obj = {
        ...base,
        identifier: newId,
        name: String(name || '新条目').trim() || '新条目',
        system_prompt: false,
        marker: false,
        enabled: Boolean(enabled),
        role: role || 'system',
        content: String(content ?? ''),
        injection_position: t === 'in_chat' ? 1 : 0,
        injection_depth: d,
        injection_order: o,
        forbid_overrides: Boolean(base.forbid_overrides),
      };
      if (obj.position && typeof obj.position === 'object') {
        obj.position = { type: t, depth: d, order: o };
      }
      return obj;
    };

    const insertIntoSettings = (settingsObj, newId) => {
      if (!settingsObj || !Array.isArray(settingsObj.prompts)) return false;
      const newPrompt = buildPromptObj(newId);
      if (afterPromptId) {
        const pIdx = settingsObj.prompts.findIndex((p, i) => getPromptIdSafe(p, i) === String(afterPromptId));
        if (pIdx >= 0) settingsObj.prompts.splice(pIdx + 1, 0, newPrompt);
        else settingsObj.prompts.push(newPrompt);
      } else {
        settingsObj.prompts.unshift(newPrompt);
      }

      if (Array.isArray(settingsObj.prompt_order)) {
        const orderEntry = { identifier: newId, enabled: Boolean(enabled) };
        let insertedAny = false;
        settingsObj.prompt_order.forEach((b) => {
          if (!b || !Array.isArray(b.order)) return;
          if (b.order.some((e) => getPromptIdSafe(e) === newId)) return;
          if (afterPromptId) {
            const idx = b.order.findIndex((e) => getPromptIdSafe(e) === String(afterPromptId));
            if (idx >= 0) {
              b.order.splice(idx + 1, 0, { ...orderEntry });
              insertedAny = true;
              return;
            }
          }
          b.order.unshift({ ...orderEntry });
          insertedAny = true;
        });
        if (!insertedAny && settingsObj.prompt_order.length === 0) {
          settingsObj.prompt_order.push({ character_id: 100001, order: [orderEntry] });
        }
      }
      return true;
    };

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      if (live && Array.isArray(live.prompts)) {
        const existingIds = new Set(live.prompts.map((p, i) => getPromptIdSafe(p, i)));
        const newId = generatePresetPromptId(existingIds);
        if (insertIntoSettings(live, newId)) {
          const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
          if (mirror && mirror !== live) insertIntoSettings(mirror, newId);
          if (baibaiGroupId) {
            syncBaibaiPromptMembership(presetName, newId, baibaiGroupId, false, live);
          }
          saveNativePresetSettings(presetName);
          return newId;
        }
      }
    } else if (presetName && pm && typeof pm.savePreset === 'function') {

      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored && Array.isArray(resolved.stored.prompts)) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        const existingIds = new Set(cloned.prompts.map((p, i) => getPromptIdSafe(p, i)));
        const newId = generatePresetPromptId(existingIds);
        if (insertIntoSettings(cloned, newId)) {
          if (baibaiGroupId && cloned?.extensions?.baibaiToolkit?.presetPromptGroups) {
            const grouping = cloned.extensions.baibaiToolkit.presetPromptGroups;
            if (!grouping.prompts || typeof grouping.prompts !== 'object') grouping.prompts = {};
            grouping.prompts[newId] = { groupId: String(baibaiGroupId) };
          }
          try {
            const res = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (res && typeof res.catch === 'function') res.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return newId;
          } catch (_) {}
        }
      }
    }

    if (hasScriptApi('updatePresetWith') && presetName) {
      let createdId = '';
      try {
        callScriptApi('updatePresetWith', isLoaded ? 'in_use' : presetName, (preset) => {
          if (!preset || !Array.isArray(preset.prompts)) return preset;
          const existingIds = new Set(preset.prompts.map((p, i) => getPromptIdSafe(p, i)));
          const newId = generatePresetPromptId(existingIds);
          const obj = buildPromptObj(newId);
          obj.id = newId;
          obj.position = { type: posType === 'in_chat' ? 'in_chat' : 'relative', depth: Number(depth) || 4, order: Number(order) || 100 };
          if (afterPromptId) {
            const idx = preset.prompts.findIndex((p, i) => getPromptIdSafe(p, i) === String(afterPromptId));
            if (idx >= 0) preset.prompts.splice(idx + 1, 0, obj);
            else preset.prompts.push(obj);
          } else {
            preset.prompts.unshift(obj);
          }
          createdId = newId;
          return preset;
        });
        if (createdId) return createdId;
      } catch (err) {
        toast(`新建条目失败：${err && err.message ? err.message : err}`, 'warning');
      }
    }
    return '';
  }

  function deletePresetPromptSafe(presetName, promptId) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pid = String(promptId);
    const pm = getNativePresetManager();

    const removeFromSettings = (settingsObj) => {
      if (!settingsObj || !Array.isArray(settingsObj.prompts)) return false;
      const beforeLen = settingsObj.prompts.length;
      settingsObj.prompts = settingsObj.prompts.filter((p, i) => getPromptIdSafe(p, i) !== pid);
      if (Array.isArray(settingsObj.prompt_order)) {
        settingsObj.prompt_order.forEach((b) => {
          if (b && Array.isArray(b.order)) {
            b.order = b.order.filter((e) => getPromptIdSafe(e) !== pid);
          }
        });
      }
      return settingsObj.prompts.length < beforeLen;
    };

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      if (live && removeFromSettings(live)) {
        const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
        if (mirror && mirror !== live) removeFromSettings(mirror);
        syncBaibaiPromptMembership(presetName, pid, null, true, live);
        saveNativePresetSettings(presetName);
        return true;
      }
    } else if (presetName && pm && typeof pm.savePreset === 'function') {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored && Array.isArray(resolved.stored.prompts)) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        if (removeFromSettings(cloned)) {
          if (cloned?.extensions?.baibaiToolkit?.presetPromptGroups?.prompts) {
            delete cloned.extensions.baibaiToolkit.presetPromptGroups.prompts[pid];
          }
          try {
            const res = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (res && typeof res.catch === 'function') res.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return true;
          } catch (_) {}
        }
      }
    }

    if (hasScriptApi('updatePresetWith') && presetName) {
      let deleted = false;
      try {
        callScriptApi('updatePresetWith', isLoaded ? 'in_use' : presetName, (preset) => {
          if (!preset || !Array.isArray(preset.prompts)) return preset;
          const prevLen = preset.prompts.length;
          preset.prompts = preset.prompts.filter((p, i) => getPromptIdSafe(p, i) !== pid);
          deleted = preset.prompts.length < prevLen;
          return preset;
        });
        return deleted;
      } catch (err) {
        toast(`删除条目失败：${err && err.message ? err.message : err}`, 'warning');
      }
    }
    return false;
  }

  function togglePresetGroupEnabledSafe(presetName, grp, nextEnabled) {
    const idSet = new Set(grp.prompts.map((x) => x.id));
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();
    const on = Boolean(nextEnabled);

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      if (live && Array.isArray(live.prompts)) {
        const applyAll = (settingsObj) => {
          if (!settingsObj || !Array.isArray(settingsObj.prompts)) return;
          settingsObj.prompts.forEach((item, i) => {
            if (idSet.has(getPromptIdSafe(item, i))) item.enabled = on;
          });
          if (Array.isArray(settingsObj.prompt_order)) {
            settingsObj.prompt_order.forEach((b) => {
              if (!Array.isArray(b && b.order)) return;
              b.order.forEach((ent) => {
                if (idSet.has(getPromptIdSafe(ent))) ent.enabled = on;
              });
            });
          }
        };
        applyAll(live);
        const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
        if (mirror && mirror !== live) applyAll(mirror);
        if (grp.baibai && on) {
          syncBaibaiGroupFlag(presetName, grp.id, true, live);
        }
        saveNativePresetSettings(presetName);
        return true;
      }
    } else if (presetName && pm && typeof pm.savePreset === 'function') {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored && Array.isArray(resolved.stored.prompts)) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        cloned.prompts.forEach((item, i) => {
          if (idSet.has(getPromptIdSafe(item, i))) item.enabled = on;
        });
        if (Array.isArray(cloned.prompt_order)) {
          cloned.prompt_order.forEach((b) => {
            if (!Array.isArray(b && b.order)) return;
            b.order.forEach((ent) => {
              if (idSet.has(getPromptIdSafe(ent))) ent.enabled = on;
            });
          });
        }
        if (grp.baibai && on && Array.isArray(cloned?.extensions?.baibaiToolkit?.presetPromptGroups?.groups)) {
          const g = cloned.extensions.baibaiToolkit.presetPromptGroups.groups.find((x) => String(x?.id) === String(grp.id));
          if (g) g.enabled = true;
        }
        try {
          const res = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
          if (res && typeof res.catch === 'function') res.catch(() => {});
          Object.assign(resolved.stored, cloned);
          return true;
        } catch (_) {}
      }
    }

    if (!hasScriptApi('updatePresetWith')) {
      toast('当前环境未检测到预设修改接口', 'warning');
      return false;
    }
    const target = isLoaded ? 'in_use' : presetName;
    if (!target) return false;
    try {
      callScriptApi('updatePresetWith', target, (preset) => {
        if (!preset || !Array.isArray(preset.prompts)) return preset;
        preset.prompts.forEach((item, i) => {
          if (idSet.has(getPromptIdSafe(item, i))) item.enabled = on;
        });
        return preset;
      });
      return true;
    } catch (err) {
      toast(`批量开关失败：${err && err.message ? err.message : err}`, 'warning');
      return false;
    }
  }

  function validateRangeGroupingAfterReorder(settingsObj, oldOrder, newOrder) {
    const ranges = settingsObj?.extensions?.entryGrouping;
    if (!Array.isArray(ranges) || !ranges.length) return { ok: true };
    const oldIds = oldOrder.map((e) => getPromptIdSafe(e));
    const newIds = newOrder.map((e) => getPromptIdSafe(e));
    for (const g of ranges) {
      if (!g || typeof g !== 'object') continue;
      const sId = String(g.startIdentifier ?? '');
      const eId = String(g.endIdentifier ?? '');
      const oa = oldIds.indexOf(sId);
      const ob = oldIds.indexOf(eId);
      if (oa < 0 || ob < oa) continue;
      const exclusive = String(g.mode || 'inclusive').toLowerCase() === 'exclusive';
      const oldMembers = new Set(oldIds.slice(exclusive ? oa + 1 : oa, exclusive ? ob : ob + 1));
      const na = newIds.indexOf(sId);
      const nb = newIds.indexOf(eId);
      if (na < 0 || nb < na) {
        return { ok: false, message: `目标位置会打乱范围分组「${g.name || g.id}」的起止边界` };
      }
      const newMembers = new Set(newIds.slice(exclusive ? na + 1 : na, exclusive ? nb : nb + 1));
      if (oldMembers.size !== newMembers.size || [...oldMembers].some((id) => !newMembers.has(id))) {
        return { ok: false, message: `目标位置会改变范围分组「${g.name || g.id}」的成员，请在组内调整` };
      }
    }
    return { ok: true };
  }

  function reorderOrderArrayBatch(orderArr, movingIds, targetId, position) {
    const idSet = new Set((movingIds || []).map(String).filter(Boolean));
    const tId = targetId != null ? String(targetId) : null;
    if (!Array.isArray(orderArr) || !idSet.size || (tId && idSet.has(tId))) return null;
    const movingItems = orderArr.filter((e) => idSet.has(getPromptIdSafe(e)));
    if (!movingItems.length) return null;
    const rest = orderArr.filter((e) => !idSet.has(getPromptIdSafe(e)));
    let insertIdx = rest.length;
    if (tId) {
      const tIdx = rest.findIndex((e) => getPromptIdSafe(e) === tId);
      if (tIdx < 0) return null;
      insertIdx = position === 'after' ? tIdx + 1 : tIdx;
    }
    rest.splice(insertIdx, 0, ...movingItems);
    const unchanged = rest.length === orderArr.length && rest.every((e, i) => getPromptIdSafe(e) === getPromptIdSafe(orderArr[i]));
    return unchanged ? null : rest;
  }

  function applyPresetGroupMove(presetName, movingGrp, targetGrp, position) {
    if (!movingGrp || !targetGrp || movingGrp.id === targetGrp.id) return false;
    const movingIds = Array.isArray(movingGrp.moveIds) && movingGrp.moveIds.length
      ? movingGrp.moveIds
      : (movingGrp.prompts || []).map((r) => r.id);
    const targetIds = Array.isArray(targetGrp.moveIds) && targetGrp.moveIds.length
      ? targetGrp.moveIds
      : (targetGrp.prompts || []).map((r) => r.id);
    if (!movingIds.length || !targetIds.length) return false;
    const anchorId = position === 'after' ? targetIds[targetIds.length - 1] : targetIds[0];

    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();

    const syncBaibaiGroupOrder = (settingsObj, isLiveObj) => {
      const reorderList = (list) => {
        if (!Array.isArray(list)) return;
        const mIdx = list.findIndex((g) => g && String(g.id) === String(movingGrp.id));
        const tIdx = list.findIndex((g) => g && String(g.id) === String(targetGrp.id));
        if (mIdx < 0 || tIdx < 0 || mIdx === tIdx) return;
        let ins = mIdx < tIdx ? tIdx - 1 : tIdx;
        if (position === 'after') ins += 1;
        if (ins === mIdx) return;
        const [item] = list.splice(mIdx, 1);
        list.splice(ins, 0, item);
      };
      reorderList(settingsObj?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
      if (isLiveObj) {
        const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
        if (mirror && mirror !== settingsObj) reorderList(mirror?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
        const c = ctx();
        reorderList(c?.powerUserSettings?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
        reorderList(c?.serviceSettings?.extensions?.baibaiToolkit?.presetPromptGroups?.groups);
        const rt = getBaibaiRuntimeGrouping(presetName);
        if (rt) reorderList(rt.groups);
      }
    };

    const mutateSettings = (settingsObj, isLiveObj) => {
      if (!settingsObj || !Array.isArray(settingsObj.prompt_order)) return { ok: false };
      const activeBlock = getActivePromptOrderBlock(settingsObj);
      if (!activeBlock || !Array.isArray(activeBlock.order)) return { ok: false };
      const preview = reorderOrderArrayBatch(activeBlock.order, movingIds, anchorId, position);
      if (!preview) return { ok: false };
      const chk = validateRangeGroupingAfterReorder(settingsObj, activeBlock.order, preview);
      if (!chk.ok) return { ok: false, message: chk.message };

      const seenOrders = new Set();
      const applyBlocks = (blocks) => {
        if (!Array.isArray(blocks)) return;
        blocks.forEach((b) => {
          if (!b || !Array.isArray(b.order) || seenOrders.has(b.order)) return;
          seenOrders.add(b.order);
          const next = reorderOrderArrayBatch(b.order, movingIds, anchorId, position);
          if (next) b.order.splice(0, b.order.length, ...next);
        });
      };
      applyBlocks(settingsObj.prompt_order);
      if (isLiveObj) {
        const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
        if (mirror && mirror !== settingsObj && Array.isArray(mirror.prompt_order)) applyBlocks(mirror.prompt_order);
      }
      if (movingGrp.baibai && targetGrp.baibai) syncBaibaiGroupOrder(settingsObj, isLiveObj);
      return { ok: true };
    };

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      const res = mutateSettings(live, true);
      if (res.ok) {
        saveNativePresetSettings(presetName);
        return true;
      }
      if (res.message) toast(res.message, 'warning');
      return false;
    }

    if (presetName && pm && typeof pm.savePreset === 'function') {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        const res = mutateSettings(cloned, false);
        if (res.ok) {
          try {
            const p = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (p && typeof p.catch === 'function') p.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return true;
          } catch (err) {
            toast(`保存分组排序失败：${err && err.message ? err.message : err}`, 'warning');
            return false;
          }
        }
        if (res.message) toast(res.message, 'warning');
        return false;
      }
    }
    return false;
  }

  function reorderOrderArray(orderArr, movingId, targetId, position) {
    const mId = String(movingId);
    const tId = targetId != null ? String(targetId) : null;
    if (!Array.isArray(orderArr) || !mId || mId === tId) return null;
    const movingIdx = orderArr.findIndex((e) => getPromptIdSafe(e) === mId);
    if (movingIdx < 0) return null;
    const movingItem = orderArr[movingIdx];
    const rest = orderArr.filter((_, i) => i !== movingIdx);
    let insertIdx = rest.length;
    if (tId) {
      const tIdx = rest.findIndex((e) => getPromptIdSafe(e) === tId);
      if (tIdx < 0) return null;
      insertIdx = position === 'after' ? tIdx + 1 : tIdx;
    }
    rest.splice(insertIdx, 0, movingItem);
    const unchanged = rest.length === orderArr.length && rest.every((e, i) => getPromptIdSafe(e) === getPromptIdSafe(orderArr[i]));
    return unchanged ? null : rest;
  }

  function applyPresetEntryMove(presetName, movingId, targetId, position, targetGroupObj) {
    const loaded = getLoadedPresetNameSafe();
    const isLoaded = Boolean(presetName && normalizePresetNameKey(presetName) === normalizePresetNameKey(loaded));
    const pm = getNativePresetManager();
    const mId = String(movingId);

    const mutateSettings = (settingsObj, isLiveObj) => {
      if (!settingsObj || !Array.isArray(settingsObj.prompt_order)) return { ok: false, reason: 'no_order' };
      const activeBlock = getActivePromptOrderBlock(settingsObj);
      if (!activeBlock || !Array.isArray(activeBlock.order)) return { ok: false, reason: 'no_block' };

      const preview = reorderOrderArray(activeBlock.order, mId, targetId, position);
      const hasBaibai = Boolean(settingsObj?.extensions?.baibaiToolkit?.presetPromptGroups?.groups?.length);
      const wantGroupChange = hasBaibai && targetGroupObj && (targetGroupObj.baibai || targetGroupObj.isUngrouped);

      if (!preview && !wantGroupChange) return { ok: false, reason: 'unchanged' };
      if (preview) {
        const chk = validateRangeGroupingAfterReorder(settingsObj, activeBlock.order, preview);
        if (!chk.ok) return { ok: false, reason: 'range', message: chk.message };

        const seenOrders = new Set();
        const applyOrderList = (blocks) => {
          if (!Array.isArray(blocks)) return;
          blocks.forEach((b) => {
            if (!b || !Array.isArray(b.order) || seenOrders.has(b.order)) return;
            seenOrders.add(b.order);
            const next = reorderOrderArray(b.order, mId, targetId, position);
            if (next) b.order.splice(0, b.order.length, ...next);
          });
        };
        applyOrderList(settingsObj.prompt_order);
        if (isLiveObj) {
          const mirror = pm && typeof pm.getPresetList === 'function' ? pm.getPresetList('openai')?.settings : null;
          if (mirror && mirror !== settingsObj && Array.isArray(mirror.prompt_order)) {
            applyOrderList(mirror.prompt_order);
          }
        }
      }

      if (wantGroupChange) {
        if (isLiveObj) {
          syncBaibaiPromptMembership(
            presetName,
            mId,
            targetGroupObj.baibai ? targetGroupObj.id : null,
            Boolean(targetGroupObj.isUngrouped),
            settingsObj
          );
        } else {
          const grouping = settingsObj.extensions.baibaiToolkit.presetPromptGroups;
          if (!grouping.prompts || typeof grouping.prompts !== 'object') grouping.prompts = {};
          if (targetGroupObj.isUngrouped) {
            if (grouping.prompts[mId] && typeof grouping.prompts[mId] === 'object') {
              delete grouping.prompts[mId].groupId;
              if (!Object.keys(grouping.prompts[mId]).length) delete grouping.prompts[mId];
            } else {
              delete grouping.prompts[mId];
            }
          } else if (targetGroupObj.baibai) {
            grouping.prompts[mId] = { ...(grouping.prompts[mId] || {}), groupId: String(targetGroupObj.id) };
          }
        }
      }
      return { ok: true };
    };

    if (isLoaded) {
      const live = getLivePresetSettings(pm);
      const res = mutateSettings(live, true);
      if (res.ok) {
        saveNativePresetSettings(presetName);
        return true;
      }
      if (res.message) toast(res.message, 'warning');
      return false;
    }

    if (presetName && pm && typeof pm.savePreset === 'function') {
      const resolved = resolveStoredNativePreset(presetName, pm);
      if (resolved && resolved.stored) {
        const cloned = JSON.parse(JSON.stringify(resolved.stored));
        const res = mutateSettings(cloned, false);
        if (res.ok) {
          try {
            const p = pm.savePreset(resolved.name, cloned, { skipUpdate: true });
            if (p && typeof p.catch === 'function') p.catch(() => {});
            Object.assign(resolved.stored, cloned);
            return true;
          } catch (err) {
            toast(`保存排序失败：${err && err.message ? err.message : err}`, 'warning');
            return false;
          }
        }
        if (res.message) toast(res.message, 'warning');
        return false;
      }
    }

    if (hasScriptApi('updatePresetWith') && presetName) {
      let moved = false;
      try {
        callScriptApi('updatePresetWith', isLoaded ? 'in_use' : presetName, (preset) => {
          if (!preset || !Array.isArray(preset.prompts)) return preset;
          const next = reorderOrderArray(preset.prompts, mId, targetId, position);
          if (next) {
            preset.prompts = next;
            moved = true;
          }
          return preset;
        });
        return moved;
      } catch (err) {
        toast(`调整顺序失败：${err && err.message ? err.message : err}`, 'warning');
        return false;
      }
    }
    return false;
  }

  function openPresetPromptFullscreen(presetName, promptId, promptTitle, initialContent, onSync) {
    closeScriptFullscreenEditor();
    const wrap = h('div');
    wrap.id = 'usb-script-fs';

    const head = h('div', 'dlb-fs-head');
    head.append(h('div', 'dlb-fs-title', `${promptTitle || '预设条目'} · 正文编辑`));
    const stat = h('span', 'dlb-fs-tok', `${estimateLoreTokens(initialContent || '')} Tokens`);
    head.append(stat);

    const ta = h('textarea', 'dlb-fs-ta');
    ta.placeholder = '输入预设条目正文…';
    ta.value = initialContent || '';
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeScriptFullscreenEditor();
    });
    ta.addEventListener('input', () => {
      stat.textContent = `${estimateLoreTokens(ta.value)} Tokens`;
      if (typeof onSync === 'function') onSync(ta.value);
    });

    const foot = h('div', 'dlb-fs-foot');
    const backBtn = h('button', 'dlb-fs-btn', '返回侧边栏');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeScriptFullscreenEditor);

    const saveBtn = h('button', 'dlb-fs-btn is-primary', '保存修改');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      const draftKey = `${presetName}::${promptId}`;
      const d = M_STATE.presetDrafts[draftKey];
      const ok = updatePresetPromptSafe(presetName, promptId, (item) => {
        if (d) {
          if (typeof d.name === 'string' && d.name.trim()) item.name = d.name.trim();
          if (d.role) item.role = d.role;
          writePromptPositionSafe(item, d.posType, d.depth, d.order);
        }
        item.content = ta.value;
      });
      if (ok) {
        delete M_STATE.presetDrafts[draftKey];
        closeScriptFullscreenEditor();
        renderPresetPage();
        toast(`已保存条目「${(d && d.name) || promptTitle}」`, 'success');
      }
    });
    foot.append(backBtn, saveBtn);

    wrap.append(head, ta, foot);
    doc.body.append(wrap);
  }

  function setPresetDropOpen(force) {
    const next = typeof force === 'boolean' ? force : !M_STATE.presetDropOpen;
    if (next) closeAllStripPopovers('');
    M_STATE.presetDropOpen = next;
    if (M_UI.presetTrigger) M_UI.presetTrigger.classList.toggle('is-open', next);
    if (M_UI.presetDropdown) M_UI.presetDropdown.classList.toggle('is-open', next);
    if (next) {
      renderPresetDropdownList();
    }
  }

  function renderPresetDropdownList() {
    if (!M_UI.presetDdList || !M_UI.presetDdGroupChips) return;
    const cat = getInstalledPresetCatalog();
    if (M_STATE.presetDropGroupFilter !== 'ALL' && !cat.groupNames.includes(M_STATE.presetDropGroupFilter)) {
      M_STATE.presetDropGroupFilter = 'ALL';
    }

    M_UI.presetDdGroupChips.textContent = '';
    if (cat.groupNames.length > 0) {
      M_UI.presetDdGroupChips.style.display = '';
      const mkChip = (label, key) => {
        const b = h('button', 'dlb-chip' + (M_STATE.presetDropGroupFilter === key ? ' is-active' : ''), label);
        b.type = 'button';
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          M_STATE.presetDropGroupFilter = key;
          renderPresetDropdownList();
        });
        M_UI.presetDdGroupChips.append(b);
      };
      mkChip(`全部 (${cat.names.length})`, 'ALL');
      cat.groupNames.forEach((gn) => {
        const cnt = cat.names.filter((n) => cat.groupByPreset.get(n) === gn).length;
        if (cnt > 0) mkChip(`${gn} (${cnt})`, gn);
      });
    } else {
      M_UI.presetDdGroupChips.style.display = 'none';
    }

    if (M_UI.presetDdSearchRow) {
      const showSearch = cat.names.length > 6 || Boolean(String(M_STATE.presetDropSearch || '').trim());
      M_UI.presetDdSearchRow.style.display = showSearch ? '' : 'none';
    }
    const kw = String(M_STATE.presetDropSearch || '').trim().toLowerCase();
    const list = cat.names.filter((n) => {
      if (M_STATE.presetDropGroupFilter !== 'ALL' && cat.groupByPreset.get(n) !== M_STATE.presetDropGroupFilter) return false;
      if (!kw) return true;
      const g = (cat.groupByPreset.get(n) || '').toLowerCase();
      return n.toLowerCase().includes(kw) || g.includes(kw);
    });

    M_UI.presetDdList.textContent = '';
    if (!list.length) {
      M_UI.presetDdList.append(h('div', 'dlb-empty', kw ? `未找到包含「${M_STATE.presetDropSearch.trim()}」的预设` : '暂无可选预设'));
      return;
    }

    const frag = doc.createDocumentFragment();
    list.forEach((pName) => {
      const isSel = pName === M_STATE.presetSelectedName;
      const btn = h('button', 'usb-bind-dd-item' + (isSel ? ' is-selected' : ''));
      btn.type = 'button';
      const nameEl = h('span', 'usb-bind-dd-name', pName);
      nameEl.title = pName;
      const tags = h('span', 'usb-bind-dd-tags');
      const grp = cat.groupByPreset.get(pName);
      if (grp) tags.append(h('span', 'dlb-pill', grp));
      if (pName === cat.loaded) tags.append(h('span', 'dlb-pill is-dark', '当前'));
      const delBtn = h('button', 'usb-dd-act-btn is-del', '删');
      delBtn.type = 'button';
      delBtn.title = `删除预设「${pName}」`;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setPresetDropOpen(false);
        confirmDeleteSinglePreset(pName);
      });
      tags.append(delBtn);

      btn.append(nameEl, tags);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        M_STATE.presetSelectedName = pName;
        M_STATE.presetGroupFilter = 'ALL';
        M_STATE.presetExpandedPromptId = '';
        M_STATE.presetExpandedGroups.clear();
        setPresetDropOpen(false);
        renderPresetPage();
      });
      frag.append(btn);
    });
    M_UI.presetDdList.append(frag);
  }

  async function deletePresetByNameSafe(presetName) {
    const target = String(presetName || '').trim();
    if (!target) return false;
    const c = ctx();
    const pm = (c && typeof c.getPresetManager === 'function') ? (c.getPresetManager(c.mainApi) || c.getPresetManager('openai') || c.getPresetManager()) : null;
    try {
      if (hasScriptApi('deletePreset')) {
        await callScriptApi('deletePreset', target);
        return true;
      }
    } catch (_) {}
    try {
      if (pm && typeof pm.deletePreset === 'function') {
        await pm.deletePreset(target);
        return true;
      }
    } catch (_) {}
    try {
      const headers = (c && typeof c.getRequestHeaders === 'function')
        ? c.getRequestHeaders()
        : { 'Content-Type': 'application/json' };
      const apiId = (pm && pm.apiId) || (c && c.mainApi) || 'openai';
      const res = await win.fetch('/api/presets/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: target, apiId }),
      });
      if (res.ok) {
        if (pm && typeof pm.updateList === 'function') await pm.updateList();
        else if (typeof win.updatePresetList === 'function') await win.updatePresetList();
        else {
          const sel = getPresetSelectEl();
          if (sel) {
            Array.from(sel.options || []).forEach((o) => {
              if (String(o.textContent || o.value || '').trim() === target) o.remove();
            });
          }
        }
        return true;
      }
    } catch (_) {}
    return false;
  }

  function confirmDeleteSinglePreset(presetName) {
    const title = h('div', 'dlb-pop-title', '删除预设');
    const msg = h('div', '', `确定要永久删除预设「${presetName}」吗？此操作不可撤销。`);
    msg.style.cssText = 'font-size:12px;color:var(--dlb-ink-sub);line-height:1.5;';
    const btns = h('div', 'dlb-pop-btns');
    const cancelBtn = h('button', 'dlb-btn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '确认删除');
    okBtn.type = 'button';
    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      const ok = await deletePresetByNameSafe(presetName);
      closePopup();
      if (ok) {
        if (M_STATE.presetSelectedName === presetName) M_STATE.presetSelectedName = '';
        renderPresetPage();
        toast(`已删除预设「${presetName}」`, 'success');
      } else {
        toast(`删除预设「${presetName}」失败`, 'warning');
      }
    });
    btns.append(cancelBtn, okBtn);
    showPopup([title, msg, btns]);
  }

  function openDeletePresetsPopup() {
    const cat = getInstalledPresetCatalog();
    const allNames = cat.names || [];
    if (!allNames.length) {
      toast('当前没有可删除的预设', 'info');
      return;
    }
    const selected = new Set();
    const title = h('div', 'dlb-pop-title', '批量删除预设');
    const searchIn = h('input', 'dlb-input');
    searchIn.type = 'search';
    searchIn.placeholder = '搜索要删除的预设名称…';
    searchIn.addEventListener('keydown', (e) => e.stopPropagation());

    const listBox = h('div', 'usb-multi-del-list');
    const syncBtn = () => {
      okBtn.disabled = selected.size === 0;
      okBtn.textContent = selected.size ? `删除所选 (${selected.size})` : '请选择预设';
    };
    const renderRows = () => {
      listBox.textContent = '';
      const kw = searchIn.value.trim().toLowerCase();
      const filtered = kw ? allNames.filter((n) => n.toLowerCase().includes(kw)) : allNames;
      if (!filtered.length) {
        listBox.append(h('div', 'dlb-empty', '无匹配预设'));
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
        const nm = h('span', 'usb-multi-del-name', name + (name === cat.loaded ? ' (当前)' : ''));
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
    const okBtn = h('button', 'dlb-btn is-primary', '请选择预设');
    okBtn.type = 'button';
    okBtn.disabled = true;
    okBtn.addEventListener('click', async () => {
      const targets = Array.from(selected);
      if (!targets.length) return;
      okBtn.disabled = true;
      okBtn.textContent = '删除中…';
      let done = 0;
      for (const n of targets) {
        if (await deletePresetByNameSafe(n)) {
          done++;
          if (M_STATE.presetSelectedName === n) M_STATE.presetSelectedName = '';
        }
      }
      closePopup();
      renderPresetPage();
      toast(`已删除 ${done}/${targets.length} 个预设`, done > 0 ? 'success' : 'warning');
    });
    btns.append(selAllBtn, cancelBtn, okBtn);
    renderRows();
    showPopup([title, searchIn, listBox, btns]);
  }

  function openPresetNewGroupPopup(presetName) {
    if (!presetName) {
      toast('请先选择一个预设', 'warning');
      return;
    }
    const model = loadPresetModel(presetName);
    const allRows = model ? model.rows : [];
    const title = h('div', 'dlb-pop-title', '新建预设条目分组（与柏宝箱互通）');
    const inp = h('input', 'dlb-input');
    inp.type = 'text';
    inp.placeholder = '输入新分组名称…';
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') okBtn.click();
      if (e.key === 'Escape') closePopup();
    });

    const pickTitle = h('div', 'usb-rx-label-row');
    pickTitle.style.marginTop = '8px';
    pickTitle.textContent = '可选：勾选要立即归入此分组的条目';

    const pickList = h('div', 'usb-rx-pick-list');
    const checkedIds = new Set();
    if (!allRows.length) {
      const em = h('div', '', '当前预设暂无条目，可直接创建空分组');
      em.style.cssText = 'padding:8px;font-size:11px;color:var(--dlb-ink-sub);';
      pickList.append(em);
    } else {
      allRows.forEach((r) => {
        const row = h('label', 'usb-rx-pick-row');
        const cb = h('input');
        cb.type = 'checkbox';
        cb.addEventListener('change', () => {
          if (cb.checked) checkedIds.add(r.id);
          else checkedIds.delete(r.id);
        });
        const nm = h('span', 'usb-rx-pick-name', String(r.p?.name || r.id));
        const curGrp = model.groupByPromptId && model.groupByPromptId.get(r.id);
        const tag = h('span', 'usb-rx-pick-tag', curGrp && curGrp.baibai ? curGrp.name : '未分组');
        row.append(cb, nm, tag);
        pickList.append(row);
      });
    }

    const pBtns = h('div', 'dlb-pop-btns');
    const cBtn = h('button', 'dlb-btn', '取消');
    cBtn.type = 'button';
    cBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '确认创建');
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => {
      const name = inp.value.trim();
      if (!name) {
        toast('请输入分组名称', 'warning');
        return;
      }
      const newGid = createBaibaiPresetGroupSafe(presetName, name, Array.from(checkedIds));
      if (newGid) {
        M_STATE.presetExpandedGroups.add(newGid);
        closePopup();
        renderPresetPage();
        toast(`已新建分组「${name}」（已同步柏宝箱）`, 'success');
      } else {
        toast('新建分组失败', 'warning');
      }
    });
    pBtns.append(cBtn, okBtn);
    showPopup([title, inp, pickTitle, pickList, pBtns]);
    win.setTimeout(() => inp.focus(), 40);
  }

  function openPresetRenameGroupPopup(presetName, grp) {
    const title = h('div', 'dlb-pop-title', '重命名预设分组');
    const inp = h('input', 'dlb-input');
    inp.type = 'text';
    inp.value = String(grp.name || '');
    inp.placeholder = '输入新的分组名称…';
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') okBtn.click();
      if (e.key === 'Escape') closePopup();
    });
    const pBtns = h('div', 'dlb-pop-btns');
    const cBtn = h('button', 'dlb-btn', '取消');
    cBtn.type = 'button';
    cBtn.addEventListener('click', closePopup);
    const okBtn = h('button', 'dlb-btn is-primary', '保存名称');
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => {
      const name = inp.value.trim();
      if (!name) {
        toast('请输入分组名称', 'warning');
        return;
      }
      if (renameBaibaiPresetGroupSafe(presetName, grp.id, name)) {
        closePopup();
        renderPresetPage();
        toast(`已重命名为「${name}」`, 'success');
      } else {
        toast('重命名失败', 'warning');
      }
    });
    pBtns.append(cBtn, okBtn);
    showPopup([title, inp, pBtns]);
    win.setTimeout(() => { inp.focus(); inp.select(); }, 40);
  }

  function renderPresetPage() {
    if (!M_UI.presetList || !M_UI.presetTriggerLabel) return;
    const cat = getInstalledPresetCatalog();
    if (!M_STATE.presetSelectedName || !cat.names.includes(M_STATE.presetSelectedName)) {
      M_STATE.presetSelectedName = cat.loaded || cat.names[0] || '';
    }
    const selName = M_STATE.presetSelectedName;
    const isLoaded = Boolean(selName && normalizePresetNameKey(selName) === normalizePresetNameKey(cat.loaded));

    M_UI.presetTriggerLabel.textContent = selName || '选择预设…';
    M_UI.presetTriggerLabel.title = selName || '';
    if (M_STATE.presetDropOpen) renderPresetDropdownList();

    if (M_UI.presetSwitchBtn) {
      M_UI.presetSwitchBtn.disabled = !selName || isLoaded;
      M_UI.presetSwitchBtn.textContent = isLoaded ? '使用中' : '切换预设';
    }
    if (M_UI.presetSortBtn) {
      M_UI.presetSortBtn.classList.toggle('is-active', Boolean(M_STATE.presetSortMode));
      M_UI.presetSortBtn.textContent = M_STATE.presetSortMode ? '完成排序' : '排序';
    }

    const model = selName ? loadPresetModel(selName) : null;
    if (!model) {
      if (M_UI.presetSummary) M_UI.presetSummary.textContent = selName ? '未能读取预设数据' : '请选择一个预设';
      if (M_UI.presetGroupRow) M_UI.presetGroupRow.style.setProperty('display', 'none', 'important');
      if (M_UI.presetGroupChips) M_UI.presetGroupChips.textContent = '';
      M_UI.presetList.textContent = '';
      M_UI.presetList.append(h('div', 'dlb-empty', '未能读取到预设内容，请先选择或切换一个预设'));
      return;
    }

    const rows = model.rows;
    const enabledTotal = rows.filter((r) => Boolean(r.enabled)).length;
    if (M_UI.presetSummary) {
      M_UI.presetSummary.textContent = `${isLoaded ? '当前生效 · ' : ''}已开启 ${enabledTotal} / 共 ${rows.length} 条`;
    }

    const validGroupIds = new Set(model.groups.map((g) => g.id));
    if (M_STATE.presetGroupFilter !== 'ALL' && !validGroupIds.has(M_STATE.presetGroupFilter)) {
      M_STATE.presetGroupFilter = 'ALL';
    }

    if (M_UI.presetGroupRow && M_UI.presetGroupChips) {
      if (model.hasGroups && (model.groups.length > 1 || model.hasBaibaiGroups)) {
        M_UI.presetGroupRow.style.removeProperty('display');
        M_UI.presetGroupChips.textContent = '';
        const popItems = [{ key: 'ALL', label: '全部分组', badge: String(rows.length) }];
        const addGChip = (label, key) => {
          const b = h('button', 'dlb-chip' + (M_STATE.presetGroupFilter === key ? ' is-active' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            M_STATE.presetGroupFilter = key;
            closeAllStripPopovers('');
            renderPresetPage();
          });
          M_UI.presetGroupChips.append(b);
        };
        addGChip(`全部分组 (${rows.length})`, 'ALL');
        model.groups.forEach((g) => {
          const onCnt = g.prompts.filter((r) => r.enabled).length;
          popItems.push({ key: g.id, label: g.name, badge: `${onCnt}/${g.prompts.length}` });
          addGChip(`${g.name} (${onCnt}/${g.prompts.length})`, g.id);
        });
        populateStripPopover(M_UI.presetGroupPopover, popItems, M_STATE.presetGroupFilter, (pickedKey) => {
          M_STATE.presetGroupFilter = pickedKey;
          renderPresetPage();
        });
      } else {
        M_UI.presetGroupRow.style.setProperty('display', 'none', 'important');
        M_UI.presetGroupChips.textContent = '';
      }
    }

    const scopeItems = M_STATE.presetGroupFilter === 'ALL'
      ? model.groups.flatMap((g) => g.prompts)
      : (model.groups.find((g) => g.id === M_STATE.presetGroupFilter)?.prompts || []);

    if (M_UI.presetStatusChips) {
      const sTotal = scopeItems.length;
      const sOn = scopeItems.filter((r) => Boolean(r.enabled)).length;
      M_UI.presetStatusChips.textContent = '';
      [
        { id: 'all', label: `全部 (${sTotal})` },
        { id: 'enabled', label: `已开启 (${sOn})` },
        { id: 'disabled', label: `已关闭 (${sTotal - sOn})` },
      ].forEach((st) => {
        const b = h('button', 'dlb-chip' + (M_STATE.presetStatusFilter === st.id ? ' is-active' : ''), st.label);
        b.type = 'button';
        b.addEventListener('click', () => {
          M_STATE.presetStatusFilter = st.id;
          renderPresetPage();
        });
        M_UI.presetStatusChips.append(b);
      });
    }

    M_UI.presetList.textContent = '';

    const kw = String(M_STATE.presetPromptSearch || '').trim().toLowerCase();
    const visibleGroups = M_STATE.presetGroupFilter === 'ALL'
      ? model.groups
      : model.groups.filter((g) => g.id === M_STATE.presetGroupFilter);
    const groupById = new Map(model.groups.map((g) => [g.id, g]));

    const frag = doc.createDocumentFragment();
    if (M_STATE.presetSortMode) {
      const hint = h(
        'div',
        'usb-pr-sort-hint',
        model.hasBaibaiGroups
          ? '排序模式：拖动分组或条目左侧 ≡ 手柄（支持分组间排序与跨分组拖放）或点 ↑↓ 微调顺序，实时生效'
          : '排序模式：拖动分组或条目左侧 ≡ 手柄或点 ↑↓ 调整顺序，实时生效'
      );
      frag.append(hint);
    }

    let shownCount = 0;

    const promptNameById = new Map(rows.map((r) => [r.id, String((r.p && r.p.name) || r.id)]));
    const startPresetItemDrag = (ev, movingId, itemEl) => {
      startListDragSession({
        ev,
        containerEl: M_UI.presetList,
        itemEl,
        ghostText: promptNameById.get(movingId) || '拖动条目',
        itemSelector: '.usb-sc-item[data-pr-id]',
        headerSelector: model.hasBaibaiGroups ? '.usb-bind-group-hdr[data-pr-grp-id]' : '',
        onDrop: ({ el, type, pos }) => {
          if (type === 'header') {
            const targetGrpId = el.getAttribute('data-pr-grp-id') || '';
            const targetGrp = groupById.get(targetGrpId) || null;
            if (!targetGrp || (!targetGrp.baibai && !targetGrp.isUngrouped)) return false;
            const lastInGrp = targetGrp.prompts && targetGrp.prompts.length
              ? targetGrp.prompts[targetGrp.prompts.length - 1].id
              : null;
            const targetAnchor = lastInGrp && lastInGrp !== movingId ? lastInGrp : null;
            const ok = applyPresetEntryMove(selName, movingId, targetAnchor, 'after', targetGrp);
            if (ok) {
              if (targetGrp.id !== '__all__') M_STATE.presetExpandedGroups.add(targetGrp.id);
              renderPresetPage();
              toast(`已移入分组「${targetGrp.name}」`, 'success');
              return true;
            }
            return false;
          }
          const targetId = el.getAttribute('data-pr-id');
          const targetGrpId = el.getAttribute('data-pr-grp-id') || '';
          const targetGrp = groupById.get(targetGrpId) || null;
          if (!targetId || targetId === movingId) return false;
          const ok = applyPresetEntryMove(selName, movingId, targetId, pos, targetGrp);
          if (ok) {
            if (targetGrp && targetGrp.id !== '__all__') M_STATE.presetExpandedGroups.add(targetGrp.id);
            renderPresetPage();
            toast('已更新条目顺序', 'success');
            return true;
          }
          return false;
        },
      });
    };

    const renderPromptItem = (rowObj, grpObj, idxInGrp, listInGrp) => {
      const { p, id, enabled } = rowObj;
      const isExp = !M_STATE.presetSortMode && M_STATE.presetExpandedPromptId === id;
      const draftKey = `${selName}::${id}`;
      const draft = M_STATE.presetDrafts[draftKey];
      const pos = readPromptPositionSafe(p);
      const origRole = String(p.role || 'system');
      const origName = String(p.name || id);
      const origContent = typeof p.content === 'string' ? p.content : '';
      const isMarker = Boolean(p.marker);
      const isDirty = Boolean(
        draft && (
          draft.name !== origName ||
          draft.role !== origRole ||
          draft.posType !== pos.type ||
          Number(draft.depth) !== pos.depth ||
          Number(draft.order) !== pos.order ||
          draft.content !== origContent
        )
      );

      const itemEl = h(
        'div',
        'usb-sc-item' + (enabled ? '' : ' is-disabled') + (isExp ? ' is-expanded' : '')
      );
      itemEl.setAttribute('data-pr-id', id);
      itemEl.setAttribute('data-pr-grp-id', grpObj ? grpObj.id : '');

      const row = h('div', 'usb-sc-row');
      const headL = h('div', 'usb-pr-head-l');

      if (M_STATE.presetSortMode) {
        const handle = h('span', 'usb-pr-drag-handle', '≡');
        handle.title = '按住拖动调整顺序';
        handle.addEventListener('pointerdown', (e) => startPresetItemDrag(e, id, itemEl));
        headL.append(handle);
      }

      const roleTag = isMarker ? '占位' : (origRole === 'user' ? 'USER' : (origRole === 'assistant' ? 'AI' : 'SYS'));
      headL.append(h('span', 'usb-pr-role-pill', roleTag));

      const info = h('div', 'usb-bind-info');
      info.append(h('div', 'usb-bind-name', origName));
      const metaParts = [];
      metaParts.push(pos.type === 'in_chat' ? `@D ${pos.depth}` : '相对位置');
      if (!isMarker) metaParts.push(`${estimateLoreTokens(origContent)} Tok`);
      if (isDirty) metaParts.push('未保存');
      info.append(h('div', 'usb-bind-meta', metaParts.join(' · ')));
      headL.append(info);

      const right = h('div', 'usb-sc-right');
      if (M_STATE.presetSortMode) {
        const mvWrap = h('div', 'usb-pr-move-btns');
        const upBtn = h('button', 'usb-pr-move-btn', '↑');
        upBtn.type = 'button';
        upBtn.title = '上移一位';
        upBtn.disabled = idxInGrp <= 0;
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idxInGrp <= 0) return;
          const prevItem = listInGrp[idxInGrp - 1];
          if (applyPresetEntryMove(selName, id, prevItem.id, 'before', grpObj)) {
            renderPresetPage();
          }
        });

        const dnBtn = h('button', 'usb-pr-move-btn', '↓');
        dnBtn.type = 'button';
        dnBtn.title = '下移一位';
        dnBtn.disabled = idxInGrp >= listInGrp.length - 1;
        dnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idxInGrp >= listInGrp.length - 1) return;
          const nextItem = listInGrp[idxInGrp + 1];
          if (applyPresetEntryMove(selName, id, nextItem.id, 'after', grpObj)) {
            renderPresetPage();
          }
        });
        mvWrap.append(upBtn, dnBtn);
        right.append(mvWrap);
      } else {
        const sw = h('input', 'dlb-switch');
        sw.type = 'checkbox';
        sw.checked = Boolean(enabled);
        sw.style.transform = 'scale(0.84)';
        sw.title = enabled ? '点击关闭此条目' : '点击开启此条目';
        sw.addEventListener('click', (e) => e.stopPropagation());
        sw.addEventListener('change', () => {
          const ok = updatePresetPromptSafe(selName, id, (target) => {
            target.enabled = sw.checked;
          });
          if (ok) {
            toast(`${sw.checked ? '已开启' : '已关闭'}「${origName}」`, sw.checked ? 'success' : 'info');
            renderPresetPage();
          } else {
            sw.checked = Boolean(enabled);
          }
        });
        right.append(sw);

        if (!isMarker) {
          const copyBtn = h('button', 'dlb-lore-act-btn');
          copyBtn.type = 'button';
          copyBtn.title = '复制条目';
          copyBtn.innerHTML = ICONS.copy;
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const newId = createPresetPromptSafe(selName, {
              name: origName ? `${origName} (副本)` : '新条目 (副本)',
              role: origRole,
              content: origContent,
              enabled: Boolean(enabled),
              posType: pos.type,
              depth: pos.depth,
              order: pos.order,
              afterPromptId: id,
              baibaiGroupId: grpObj && grpObj.baibai ? grpObj.id : '',
              sourcePrompt: p,
            });
            if (newId) {
              if (grpObj && grpObj.id !== '__all__') M_STATE.presetExpandedGroups.add(grpObj.id);
              M_STATE.presetExpandedPromptId = newId;
              renderPresetPage();
              toast(`已复制条目「${origName}」`, 'success');
            } else {
              toast('复制预设条目失败', 'warning');
            }
          });
          right.append(copyBtn);
        }

        if (!isMarker && !p.system_prompt) {
          const delBtn = h('button', 'dlb-lore-act-btn');
          delBtn.type = 'button';
          delBtn.title = '删除条目';
          delBtn.innerHTML = ICONS.trash;
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const t = h('div', 'dlb-pop-title', '删除预设条目');
            const d = h('div', 'dlb-pop-desc', `确定要删除预设条目「${origName}」吗？此操作将实时同步到当前预设。`);
            const bRow = h('div', 'dlb-pop-btns');
            const cBtn = h('button', 'dlb-btn', '取消');
            cBtn.type = 'button';
            cBtn.addEventListener('click', closePopup);
            const okBtn = h('button', 'dlb-btn is-danger', '删除');
            okBtn.type = 'button';
            okBtn.addEventListener('click', () => {
              closePopup();
              if (deletePresetPromptSafe(selName, id)) {
                delete M_STATE.presetDrafts[draftKey];
                if (M_STATE.presetExpandedPromptId === id) M_STATE.presetExpandedPromptId = '';
                renderPresetPage();
                toast(`已删除条目「${origName}」`, 'info');
              } else {
                toast('删除预设条目失败', 'warning');
              }
            });
            bRow.append(cBtn, okBtn);
            showPopup([t, d, bRow]);
          });
          right.append(delBtn);
        }
      }

      row.append(headL, right);
      if (!M_STATE.presetSortMode) {
        row.addEventListener('click', () => {
          M_STATE.presetExpandedPromptId = isExp ? '' : id;
          renderPresetPage();
        });
      }
      itemEl.append(row);

      if (isExp) {
        const cur = draft || {
          name: origName,
          role: origRole,
          posType: pos.type,
          depth: pos.depth,
          order: pos.order,
          content: origContent,
        };
        const editor = h('div', 'usb-sc-editor');

        const row1 = h('div', 'dlb-lore-grid-2');
        const fName = h('div', 'dlb-lore-field');
        fName.append(h('div', 'dlb-lore-lbl', '条目名称'));
        const nameIn = h('input', 'dlb-input');
        nameIn.type = 'text';
        nameIn.value = cur.name;
        nameIn.addEventListener('keydown', (e) => e.stopPropagation());
        fName.append(nameIn);

        let triggerSyncDraft = () => {};
        const fRole = h('div', 'dlb-lore-field');
        fRole.append(h('div', 'dlb-lore-lbl', '角色 (Role)'));
        const roleSel = createCustomSelect({
          options: [
            { value: 'system', label: 'System' },
            { value: 'user', label: 'User' },
            { value: 'assistant', label: 'Assistant' },
          ],
          value: cur.role,
          searchable: false,
          onChange: () => triggerSyncDraft(),
        });
        fRole.append(roleSel.el);
        row1.append(fName, fRole);

        const rowPos = h('div', 'dlb-lore-grid-2');
        const fPos = h('div', 'dlb-lore-field');
        fPos.append(h('div', 'dlb-lore-lbl', '注入位置'));
        const posSel = createCustomSelect({
          options: [
            { value: 'relative', label: '相对位置 (Relative)' },
            { value: 'in_chat', label: '聊天中 (@D 深度)' },
          ],
          value: cur.posType,
          searchable: false,
          onChange: () => triggerSyncDraft(),
        });
        fPos.append(posSel.el);

        const fDepth = h('div', 'dlb-lore-field');
        fDepth.append(h('div', 'dlb-lore-lbl', '深度 / 权重'));
        const doRow = h('div', 'dlb-lore-grid-2');
        const depthIn = h('input', 'dlb-input');
        depthIn.type = 'number';
        depthIn.value = String(cur.depth);
        depthIn.disabled = cur.posType !== 'in_chat';
        depthIn.title = '注入深度 (Depth)';
        depthIn.addEventListener('keydown', (e) => e.stopPropagation());

        const orderIn = h('input', 'dlb-input');
        orderIn.type = 'number';
        orderIn.value = String(cur.order);
        orderIn.title = '排序权重 (Order)';
        orderIn.addEventListener('keydown', (e) => e.stopPropagation());
        doRow.append(depthIn, orderIn);
        fDepth.append(doRow);
        rowPos.append(fPos, fDepth);

        const contLbl = h('div', 'dlb-lore-lbl');
        const tokSpan = h('span', null, isMarker ? '系统占位条目（无正文）' : `正文 · ${estimateLoreTokens(cur.content)} Tokens`);
        const fsBtn = h('button', 'dlb-text-rst');
        fsBtn.type = 'button';
        fsBtn.innerHTML = `${ICONS.expand} 全屏编辑`;
        if (isMarker) fsBtn.style.display = 'none';
        contLbl.append(tokSpan, fsBtn);

        const contTa = h('textarea', 'usb-pr-ta');
        contTa.placeholder = '输入预设提示词内容…';
        contTa.value = cur.content;
        if (isMarker) contTa.style.display = 'none';
        contTa.addEventListener('keydown', (e) => e.stopPropagation());

        const actRow = h('div', 'dlb-btn-row');
        const rstBtn = h('button', 'dlb-btn is-sm', '还原');
        rstBtn.type = 'button';
        rstBtn.disabled = !isDirty;

        const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存修改');
        saveBtn.type = 'button';
        saveBtn.disabled = !isDirty;

        const syncDraft = () => {
          depthIn.disabled = posSel.getValue() !== 'in_chat';
          const nextD = {
            name: nameIn.value,
            role: roleSel.getValue(),
            posType: posSel.getValue(),
            depth: Number(depthIn.value) || 0,
            order: Number(orderIn.value) || 0,
            content: contTa.value,
          };
          const same =
            nextD.name === origName &&
            nextD.role === origRole &&
            nextD.posType === pos.type &&
            nextD.depth === pos.depth &&
            nextD.order === pos.order &&
            nextD.content === origContent;
          if (same) delete M_STATE.presetDrafts[draftKey];
          else M_STATE.presetDrafts[draftKey] = nextD;
          if (!isMarker) tokSpan.textContent = `正文 · ${estimateLoreTokens(contTa.value)} Tokens`;
          saveBtn.disabled = same;
          rstBtn.disabled = same;
        };
        triggerSyncDraft = syncDraft;

        nameIn.addEventListener('input', syncDraft);
        depthIn.addEventListener('input', syncDraft);
        orderIn.addEventListener('input', syncDraft);
        contTa.addEventListener('input', syncDraft);

        fsBtn.addEventListener('click', () => {
          syncDraft();
          openPresetPromptFullscreen(selName, id, nameIn.value || origName, contTa.value, (newVal) => {
            contTa.value = newVal;
            syncDraft();
          });
        });

        rstBtn.addEventListener('click', () => {
          delete M_STATE.presetDrafts[draftKey];
          renderPresetPage();
          toast('已放弃未保存修改', 'info');
        });

        saveBtn.addEventListener('click', () => {
          const cleanName = nameIn.value.trim();
          if (!cleanName) {
            toast('条目名称不能为空', 'warning');
            return;
          }
          const ok = updatePresetPromptSafe(selName, id, (target) => {
            target.name = cleanName;
            target.role = roleSel.getValue();
            writePromptPositionSafe(target, posSel.getValue(), Number(depthIn.value) || 0, Number(orderIn.value) || 0);
            if (!isMarker) target.content = contTa.value;
          });
          if (ok) {
            delete M_STATE.presetDrafts[draftKey];
            renderPresetPage();
            toast(`已保存条目「${cleanName}」`, 'success');
          }
        });

        actRow.append(rstBtn, saveBtn);
        editor.append(row1, rowPos, contLbl, contTa, actRow);
        itemEl.append(editor);
      }

      return itemEl;
    };

    visibleGroups.forEach((grp) => {
      const filtered = grp.prompts.filter((r) => {
        if (M_STATE.presetStatusFilter === 'enabled' && !r.enabled) return false;
        if (M_STATE.presetStatusFilter === 'disabled' && r.enabled) return false;
        if (!kw) return true;
        return (
          String(r.p.name || '').toLowerCase().includes(kw) ||
          r.id.toLowerCase().includes(kw) ||
          String(r.p.content || '').toLowerCase().includes(kw)
        );
      });
      const keepEmptyBaibai = Boolean(grp.baibai && !kw && M_STATE.presetStatusFilter === 'all');
      if (!filtered.length && !keepEmptyBaibai) return;
      shownCount += filtered.length || (keepEmptyBaibai ? 1 : 0);

      if (!model.hasGroups || (model.groups.length <= 1 && !model.hasBaibaiGroups)) {
        const box = h('div', 'usb-bind-group');
        const body = h('div', 'usb-bind-group-body');
        body.style.borderTop = 'none';
        filtered.forEach((it, idx) => body.append(renderPromptItem(it, grp, idx, filtered)));
        box.append(body);
        frag.append(box);
        return;
      }

      const hasExpandedChild = filtered.some((it) => it.id === M_STATE.presetExpandedPromptId);
      const isCol = !kw && M_STATE.presetGroupFilter === 'ALL' && !hasExpandedChild && !M_STATE.presetExpandedGroups.has(grp.id);
      const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
      const isSortableGroup = !grp.isUngrouped && grp.id !== '__all__';
      if (isSortableGroup) box.setAttribute('data-pr-grp-box', grp.id);

      const sortableGroups = visibleGroups.filter((g) => !g.isUngrouped && g.id !== '__all__');
      const gOrderIdx = isSortableGroup ? sortableGroups.findIndex((g) => g.id === grp.id) : -1;

      const hdr = h('div', 'usb-bind-group-hdr');
      if (grp.baibai || grp.isUngrouped) hdr.setAttribute('data-pr-grp-id', grp.id);
      const hdrL = h('div', 'usb-bind-group-hdr-l');

      if (M_STATE.presetSortMode && isSortableGroup && sortableGroups.length > 1) {
        const gHandle = h('span', 'usb-pr-drag-handle', '≡');
        gHandle.title = '按住拖动调整分组顺序';
        gHandle.addEventListener('click', (e) => e.stopPropagation());
        gHandle.addEventListener('pointerdown', (e) => {
          startListDragSession({
            ev: e,
            containerEl: M_UI.presetList,
            itemEl: box,
            ghostText: `分组：${grp.name}`,
            itemSelector: '.usb-bind-group[data-pr-grp-box]',
            onDrop: ({ el, pos }) => {
              const tId = el.getAttribute('data-pr-grp-box') || '';
              const tGrp = groupById.get(tId);
              if (!tGrp || tGrp.id === grp.id) return false;
              if (applyPresetGroupMove(selName, grp, tGrp, pos)) {
                renderPresetPage();
                toast('已更新分组顺序', 'success');
                return true;
              }
              return false;
            },
          });
        });
        hdrL.append(gHandle);
      }

      hdrL.append(h('span', 'usb-bind-group-hdr-name', grp.name));

      const hdrR = h('div', 'usb-bind-group-hdr-r');
      const onCountInGrp = filtered.filter((r) => Boolean(r.enabled)).length;
      const allOnInGrp = filtered.length > 0 && onCountInGrp === filtered.length;
      const anyOnInGrp = onCountInGrp > 0;
      hdrR.append(h('span', null, `${onCountInGrp}/${filtered.length}`));
      if (!M_STATE.presetSortMode && grp.baibai) {
        const rnBtn = h('button', 'usb-rx-mini-btn', '改名');
        rnBtn.type = 'button';
        rnBtn.title = '重命名预设分组（同步柏宝箱）';
        rnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openPresetRenameGroupPopup(selName, grp);
        });
        const delBtn = h('button', 'usb-rx-mini-btn is-danger', '解散');
        delBtn.type = 'button';
        delBtn.title = '解散此分组（不删除组内条目，同步柏宝箱）';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const t = h('div', 'dlb-pop-title', `解散分组「${grp.name}」`);
          const msg = h('div', '', `组内的 ${grp.prompts.length} 条预设条目不会被删除，将回到未分组状态，并同步更新柏宝箱分组。`);
          msg.style.cssText = 'font-size:12px;color:var(--dlb-ink-sub);line-height:1.5;';
          const pBtns = h('div', 'dlb-pop-btns');
          const cBtn = h('button', 'dlb-btn', '取消');
          cBtn.type = 'button';
          cBtn.addEventListener('click', closePopup);
          const okBtn = h('button', 'dlb-btn is-primary', '确认解散');
          okBtn.type = 'button';
          okBtn.addEventListener('click', () => {
            if (deleteBaibaiPresetGroupSafe(selName, grp.id)) {
              if (M_STATE.presetGroupFilter === grp.id) M_STATE.presetGroupFilter = 'ALL';
              M_STATE.presetExpandedGroups.delete(grp.id);
              closePopup();
              renderPresetPage();
              toast(`已解散分组「${grp.name}」`, 'info');
            } else {
              toast('解散分组失败', 'warning');
            }
          });
          pBtns.append(cBtn, okBtn);
          showPopup([t, msg, pBtns]);
        });
        hdrR.append(rnBtn, delBtn);
      }

      if (M_STATE.presetSortMode && isSortableGroup && sortableGroups.length > 1) {
        const mvWrap = h('div', 'usb-pr-move-btns');
        const upBtn = h('button', 'usb-pr-move-btn', '↑');
        upBtn.type = 'button';
        upBtn.title = '分组上移';
        upBtn.disabled = gOrderIdx <= 0;
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (gOrderIdx <= 0) return;
          if (applyPresetGroupMove(selName, grp, sortableGroups[gOrderIdx - 1], 'before')) {
            renderPresetPage();
          }
        });
        const dnBtn = h('button', 'usb-pr-move-btn', '↓');
        dnBtn.type = 'button';
        dnBtn.title = '分组下移';
        dnBtn.disabled = gOrderIdx < 0 || gOrderIdx >= sortableGroups.length - 1;
        dnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (gOrderIdx < 0 || gOrderIdx >= sortableGroups.length - 1) return;
          if (applyPresetGroupMove(selName, grp, sortableGroups[gOrderIdx + 1], 'after')) {
            renderPresetPage();
          }
        });
        mvWrap.append(upBtn, dnBtn);
        hdrR.append(mvWrap);
      } else {
        const grpSw = h('input', 'dlb-switch');
        grpSw.type = 'checkbox';
        grpSw.checked = anyOnInGrp;
        grpSw.style.transform = 'scale(0.8)';
        grpSw.title = allOnInGrp ? '点击关闭本组全部条目' : '点击开启本组全部条目';
        grpSw.addEventListener('click', (e) => e.stopPropagation());
        grpSw.addEventListener('change', () => {
          togglePresetGroupEnabledSafe(selName, grp, grpSw.checked);
          toast(`${grpSw.checked ? '已开启' : '已关闭'}分组「${grp.name}」`, grpSw.checked ? 'success' : 'info');
          renderPresetPage();
        });
        hdrR.append(grpSw);
      }
      hdr.append(hdrL, hdrR);
      hdr.addEventListener('click', () => {
        const nowCol = box.classList.toggle('is-collapsed');
        if (nowCol) M_STATE.presetExpandedGroups.delete(grp.id);
        else M_STATE.presetExpandedGroups.add(grp.id);
      });

      const body = h('div', 'usb-bind-group-body');
      if (!filtered.length && keepEmptyBaibai) {
        const emptyTip = h('div', '', '空分组 · 点上方「排序」可拖入条目，或筛选本组后点「+ 新建」');
        emptyTip.style.cssText = 'padding:10px 12px;font-size:11px;color:var(--dlb-ink-muted);';
        body.append(emptyTip);
      } else {
        filtered.forEach((it, idx) => body.append(renderPromptItem(it, grp, idx, filtered)));
      }
      box.append(hdr, body);
      frag.append(box);
    });

    if (!shownCount) {
      M_UI.presetList.append(h('div', 'dlb-empty', kw ? `没有找到包含「${M_STATE.presetPromptSearch.trim()}」的预设条目` : '当前筛选下暂无预设条目'));
      return;
    }

    M_UI.presetList.append(frag);
  }


      // Build pane DOM
    const panePreset = h('div', 'dlb-pane');

    const presetTopCard = h('div', 'dlb-card');
    const presetHeadRow = h('div', 'dlb-img-head');
    presetHeadRow.style.marginBottom = '7px';
    const presetSummary = h('span', 'dlb-img-title', '预设管理');
    const presetHeadActions = h('div', 'usb-pr-head-actions');
    const presetAddBtn = h('button', 'dlb-btn is-sm is-primary');
    presetAddBtn.type = 'button';
    presetAddBtn.title = '在当前预设新建条目';
    presetAddBtn.innerHTML = `${ICONS.plus}<span>新建</span>`;
    presetAddBtn.addEventListener('click', () => {
      const selName = M_STATE.presetSelectedName;
      if (!selName) {
        toast('请先选择一个预设', 'warning');
        return;
      }
      const model = loadPresetModel(selName);
      let targetBaibaiGroupId = '';
      let afterPromptId = '';
      if (model && M_STATE.presetGroupFilter !== 'ALL') {
        const activeGrp = model.groups.find((g) => g.id === M_STATE.presetGroupFilter);
        if (activeGrp && activeGrp.baibai) {
          targetBaibaiGroupId = activeGrp.id;
          if (activeGrp.prompts.length) {
            afterPromptId = activeGrp.prompts[activeGrp.prompts.length - 1].id;
          }
        }
      }
      const newId = createPresetPromptSafe(selName, {
        name: '新条目',
        role: 'system',
        content: '',
        enabled: true,
        posType: 'relative',
        depth: 4,
        order: 100,
        afterPromptId,
        baibaiGroupId: targetBaibaiGroupId,
      });
      if (newId) {
        M_STATE.presetSortMode = false;
        if (M_STATE.presetStatusFilter === 'disabled') M_STATE.presetStatusFilter = 'all';
        if (targetBaibaiGroupId) M_STATE.presetExpandedGroups.add(targetBaibaiGroupId);
        M_STATE.presetExpandedPromptId = newId;
        renderPresetPage();
        toast('已新建预设条目', 'success');
      } else {
        toast('新建预设条目失败', 'warning');
      }
    });
    const presetSortBtn = h('button', 'usb-pr-sort-btn', '排序');
    presetSortBtn.type = 'button';
    presetSortBtn.title = '切换条目拖拽 / 上下移动排序模式';
    presetSortBtn.addEventListener('click', () => {
      M_STATE.presetSortMode = !M_STATE.presetSortMode;
      if (M_STATE.presetSortMode) M_STATE.presetExpandedPromptId = '';
      renderPresetPage();
    });
    const presetRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
    presetRefreshSm.type = 'button';
    presetRefreshSm.addEventListener('click', () => {
      renderPresetPage();
      toast('已刷新预设列表', 'info');
    });
    const presetDelBatchBtn = h('button', 'usb-pr-sort-btn', '删预设');
    presetDelBatchBtn.type = 'button';
    presetDelBatchBtn.title = '单选或多选批量删除预设';
    presetDelBatchBtn.addEventListener('click', () => openDeletePresetsPopup());
    presetHeadActions.append(presetAddBtn, presetDelBatchBtn, presetSortBtn, presetRefreshSm);
    presetHeadRow.append(presetSummary, presetHeadActions);

    const presetSelRow = h('div', 'usb-bind-sel-row');
    const presetPickerWrap = h('div', 'usb-bind-picker-wrap');
    const presetTrigger = h('button', 'usb-bind-picker-trigger');
    presetTrigger.type = 'button';
    const presetTriggerLabel = h('span', 'usb-bind-picker-label', '选择预设…');
    presetTrigger.append(presetTriggerLabel, h('span', 'usb-bind-picker-caret', '▾'));
    presetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setPresetDropOpen(!M_STATE.presetDropOpen);
    });
    presetPickerWrap.append(presetTrigger);

    const presetDropdown = h('div', 'usb-bind-dropdown');
    presetDropdown.addEventListener('click', (e) => e.stopPropagation());
    const presetDdGroupChips = h('div', 'dlb-chips');
    const presetDdSearchRow = h('div', 'usb-bind-dd-search-row');
    const presetDropSearchIn = h('input', 'dlb-input');
    presetDropSearchIn.type = 'search';
    presetDropSearchIn.placeholder = '搜索预设名称或分组…';
    presetDropSearchIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') setPresetDropOpen(false);
    });
    presetDropSearchIn.addEventListener('input', () => {
      M_STATE.presetDropSearch = presetDropSearchIn.value;
      renderPresetDropdownList();
    });
    presetDdSearchRow.append(presetDropSearchIn);
    const presetDdList = h('div', 'usb-bind-dd-list');
    presetDropdown.append(presetDdGroupChips, presetDdSearchRow, presetDdList);

    const presetSwitchBtn = h('button', 'dlb-btn is-sm is-primary', '切换预设');
    presetSwitchBtn.type = 'button';
    presetSwitchBtn.addEventListener('click', () => {
      if (!M_STATE.presetSelectedName) return;
      if (switchSillyTavernPreset(M_STATE.presetSelectedName)) {
        toast(`已切换预设「${M_STATE.presetSelectedName}」`, 'success');
        win.setTimeout(() => {
          if (!disposed && api.isTabActive('preset')) renderPresetPage();
        }, 320);
      }
    });
    presetSelRow.append(presetPickerWrap, presetSwitchBtn, presetDropdown);
    presetTopCard.append(presetHeadRow, presetSelRow);

    const presetToolCard = h('div', 'dlb-card');
    const presetSearchIn = h('input', 'dlb-input');
    presetSearchIn.type = 'search';
    presetSearchIn.placeholder = '搜索预设条目名称、ID 或正文…';
    presetSearchIn.style.marginBottom = '7px';
    presetSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    presetSearchIn.addEventListener('input', () => {
      M_STATE.presetPromptSearch = presetSearchIn.value;
      renderPresetPage();
    });

    const presetGroupRow = h('div', 'usb-hscroll-row');
    presetGroupRow.style.marginBottom = '6px';
    presetGroupRow.style.setProperty('display', 'none', 'important');
    const presetGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
    presetGroupMenuBtn.type = 'button';
    presetGroupMenuBtn.title = '展开预设分组列表';
    presetGroupMenuBtn.innerHTML = MENU_BARS_ICON;
    presetGroupMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.toggleStripPopover('presetGroups');
    });
    const presetGroupChips = h('div', 'usb-hscroll-strip');
    const presetGroupPopover = h('div', 'usb-strip-popover');
    presetGroupPopover.addEventListener('click', (e) => e.stopPropagation());
    presetGroupRow.append(presetGroupMenuBtn, presetGroupChips, presetGroupPopover);

    const presetStatusBar = h('div', 'usb-rx-act-row');
    const presetStatusChips = h('div', 'dlb-chips');
    const presetNewGrpBtn = h('button', 'usb-pr-sort-btn', '+ 分组');
    presetNewGrpBtn.type = 'button';
    presetNewGrpBtn.title = '新建预设条目分组（与柏宝箱互通）';
    presetNewGrpBtn.addEventListener('click', () => openPresetNewGroupPopup(M_STATE.presetSelectedName));
    presetStatusBar.append(presetStatusChips, presetNewGrpBtn);
    presetToolCard.append(presetSearchIn, presetGroupRow, presetStatusBar);

    const presetList = h('div');
    const presetFootNote = h(
      'div',
      'usb-bind-foot-note',
      '右侧开关实时生效 · 点击条目编辑内容 · 点右上角「排序」可调顺序'
    );
    panePreset.append(presetTopCard, presetToolCard, presetList, presetFootNote);

      M_UI.presetSummary = presetSummary;
      M_UI.presetSortBtn = presetSortBtn;
      M_UI.presetTrigger = presetTrigger;
      M_UI.presetTriggerLabel = presetTriggerLabel;
      M_UI.presetDropdown = presetDropdown;
      M_UI.presetDdGroupChips = presetDdGroupChips;
      M_UI.presetDdSearchRow = presetDdSearchRow;
      M_UI.presetDropSearchIn = presetDropSearchIn;
      M_UI.presetDdList = presetDdList;
      M_UI.presetSwitchBtn = presetSwitchBtn;
      M_UI.presetGroupRow = presetGroupRow;
      M_UI.presetGroupMenuBtn = presetGroupMenuBtn;
      M_UI.presetGroupChips = presetGroupChips;
      M_UI.presetGroupPopover = presetGroupPopover;
      M_UI.presetStatusChips = presetStatusChips;
      M_UI.presetList = presetList;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('presetGroups', presetGroupMenuBtn, presetGroupPopover);
      }

      const hostDrawerEl = api.drawer || (DRAWER_ID && doc.getElementById(DRAWER_ID));
      const onHostDrawerClick = () => {
        if (M_STATE.presetDropOpen) setPresetDropOpen(false);
      };
      if (hostDrawerEl && typeof hostDrawerEl.addEventListener === 'function') {
        hostDrawerEl.addEventListener('click', onHostDrawerClick);
      }

      return {
        pane: panePreset,
        onShow() {
          renderPresetPage();
        },
        onRefresh() {
          renderPresetPage();
          toast('已刷新预设列表与条目', 'info');
        },
        onPresetChanged() {
          const loaded = getLoadedPresetNameSafe();
          if (loaded) M_STATE.presetSelectedName = loaded;
          renderPresetPage();
        },
        onDrawerClose() {
          setPresetDropOpen(false);
        },
        onClear() {
          if (M_UI.presetList) M_UI.presetList.textContent = '';
          setPresetDropOpen(false);
        },
        dispose() {
          disposed = true;
          setPresetDropOpen(false);
          closeScriptFullscreenEditor();
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('presetGroups', null, null);
          }
          if (hostDrawerEl && typeof hostDrawerEl.removeEventListener === 'function') {
            hostDrawerEl.removeEventListener('click', onHostDrawerClick);
          }
        },
      };
    },
  });
})();
