// SidebarStudio 扩展模块 · 用户人设 (Persona)
// 上传至 GitHub 仓库 modules/persona.js 即可在侧边栏 ≡ 菜单一键加载或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'persona',
    tabId: 'persona',
    label: 'Persona',
    zhLabel: '用户人设',
    version: '1.1',
    mount(api) {
      const {
        h, doc, win, ctx, toast, IDB, ICONS, MENU_BARS_ICON,
        showPopup, closePopup, estimateLoreTokens,
        closeScriptFullscreenEditor, createCustomSelect, closeAllCustomSelects,
        closeAllStripPopovers, populateStripPopover,
      } = api;

      let disposed = false;
      let lastRenderSig = '';
      const M_STATE = {
        personaSearch: '',
        personaGroupFilter: 'ALL',
        personaExpandedId: '',
        _pendingPersonaAvItem: null,
        get personaGroupsData() {
          return api.getPersonaGroups();
        },
        set personaGroupsData(val) {
          api.setPersonaGroups(val);
        },
        get personaLayout() {
          return api.getUiPref('personaLayout', 'list');
        },
        set personaLayout(val) {
          api.setUiPref('personaLayout', val);
        },
      };
      const M_UI = {};

  function getActivePersonaAvatarId() {
    try {
      const selDom = doc.querySelector('#user_avatar_block .avatar-container.selected');
      const domId = selDom && selDom.getAttribute('imgfile');
      if (domId) return String(domId);
    } catch (_) {}
    try {
      if (typeof win.user_avatar === 'string' && win.user_avatar) return win.user_avatar;
    } catch (_) {}
    try {
      const c = ctx();
      if (c && c.chatMetadata && c.chatMetadata.persona) return String(c.chatMetadata.persona);
      const pu = (c && c.powerUserSettings) || win.power_user;
      if (pu && pu.default_persona) return String(pu.default_persona);
    } catch (_) {}
    return '';
  }

  function readNativePersonas() {
    const c = ctx();
    const pu = (c && c.powerUserSettings) || win.power_user || {};
    const personasMap = (pu && pu.personas && typeof pu.personas === 'object') ? pu.personas : {};
    const descsMap = (pu && pu.persona_descriptions && typeof pu.persona_descriptions === 'object') ? pu.persona_descriptions : {};
    const defaultPersona = String(pu.default_persona || '');
    const activeAvatar = getActivePersonaAvatarId();
    const chatLockedPersona = String((c && c.chatMetadata && c.chatMetadata.persona) || '');

    const curCharObj = (c && Array.isArray(c.characters) && c.characterId != null)
      ? c.characters[Number(c.characterId)]
      : null;
    const curCharAvatar = curCharObj ? String(curCharObj.avatar || '') : '';
    const curGroupId = c && c.groupId ? String(c.groupId) : '';

    const keys = new Set([...Object.keys(personasMap), ...Object.keys(descsMap)]);
    const items = [];
    keys.forEach((avatarId) => {
      if (!avatarId) return;
      const name = String(personasMap[avatarId] || avatarId.replace(/\.[^.]+$/, '')).trim();
      const dObj = (descsMap[avatarId] && typeof descsMap[avatarId] === 'object') ? descsMap[avatarId] : {};
      const desc = String(dObj.description || '').trim();
      const title = String(dObj.title || '').trim();
      const conns = Array.isArray(dObj.connections) ? dObj.connections : [];
      const isCharLocked = Boolean(
        (curCharAvatar && conns.some((cn) => cn && cn.type === 'character' && String(cn.id) === curCharAvatar)) ||
        (curGroupId && conns.some((cn) => cn && cn.type === 'group' && String(cn.id) === curGroupId))
      );
      const isChatLocked = Boolean(chatLockedPersona && chatLockedPersona === avatarId);
      const isDefault = Boolean(defaultPersona && defaultPersona === avatarId);
      const thumb = (c && typeof c.getThumbnailUrl === 'function')
        ? c.getThumbnailUrl('persona', avatarId)
        : `/thumbnail?type=persona&file=${encodeURIComponent(avatarId)}`;
      const customGroup = String((M_STATE.personaGroupsData.map && M_STATE.personaGroupsData.map[avatarId]) || '').trim();

      items.push({
        avatarId,
        name,
        title,
        desc,
        thumb,
        fallbackThumb: `/User Avatars/${encodeURIComponent(avatarId)}`,
        isCurrent: Boolean(activeAvatar && activeAvatar === avatarId),
        isDefault,
        isChatLocked,
        isCharLocked,
        isBound: isDefault || isChatLocked || isCharLocked,
        connectionsCount: conns.length,
        group: customGroup,
      });
    });

    items.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.isBound !== b.isBound) return a.isBound ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    return { items, curCharAvatar, curGroupId, curCharName: curCharObj ? curCharObj.name : '' };
  }

  async function switchNativePersona(item) {
    if (!item || !item.avatarId) return false;
    const c = ctx();

    try {
      const domEl = Array.from(doc.querySelectorAll('#user_avatar_block .avatar-container')).find(
        (el) => el.getAttribute('imgfile') === item.avatarId
      );
      if (domEl) {
        domEl.click();
        toast(`已切换人设「${item.name}」`, 'success');
        win.setTimeout(() => { if (!disposed && api.isTabActive('persona')) renderPersonaPage(); }, 220);
        return true;
      }
    } catch (_) {}

    try {
      const cmds = c && c.SlashCommandParser && c.SlashCommandParser.commands;
      const cmd = (cmds && (cmds['persona-set'] || cmds.persona)) || null;
      if (cmd && typeof cmd.callback === 'function') {
        await cmd.callback({ mode: 'lookup' }, item.avatarId);
        toast(`已切换人设「${item.name}」`, 'success');
        win.setTimeout(() => { if (!disposed && api.isTabActive('persona')) renderPersonaPage(); }, 220);
        return true;
      }
    } catch (_) {}

    try {
      if (typeof win.setUserAvatar === 'function') {
        await win.setUserAvatar(item.avatarId);
        toast(`已切换人设「${item.name}」`, 'success');
        win.setTimeout(() => { if (!disposed && api.isTabActive('persona')) renderPersonaPage(); }, 220);
        return true;
      }
    } catch (_) {}

    toast('未能切换人设，请先打开一次酒馆人设管理面板后重试', 'warning');
    return false;
  }

  async function togglePersonaLockNative(item, lockType) {
    const c = ctx();
    const pu = (c && c.powerUserSettings) || win.power_user;
    if (!pu) return;

    if (lockType === 'default') {
      pu.default_persona = pu.default_persona === item.avatarId ? null : item.avatarId;
      if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      toast(pu.default_persona === item.avatarId ? `已将「${item.name}」设为默认人设` : '已取消默认人设', 'success');
      renderPersonaPage();
      return;
    }

    if (lockType === 'chat') {
      if (!c || !c.chatMetadata) {
        toast('当前没有打开任何聊天会话', 'warning');
        return;
      }
      const nextOn = c.chatMetadata.persona !== item.avatarId;
      c.chatMetadata.persona = nextOn ? item.avatarId : null;
      if (nextOn && !item.isCurrent) await switchNativePersona(item);
      if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
      else if (typeof c.saveMetadata === 'function') await c.saveMetadata();
      toast(nextOn ? `已将「${item.name}」锁定到当前聊天` : '已解除当前聊天人设锁定', 'success');
      renderPersonaPage();
      return;
    }

    if (lockType === 'character') {
      const curCharObj = (c && Array.isArray(c.characters) && c.characterId != null)
        ? c.characters[Number(c.characterId)]
        : null;
      const curCharAvatar = curCharObj ? String(curCharObj.avatar || '') : '';
      const curGroupId = c && c.groupId ? String(c.groupId) : '';
      const targetType = curGroupId ? 'group' : (curCharAvatar ? 'character' : '');
      const targetId = curGroupId || curCharAvatar;
      if (!targetType || !targetId) {
        toast('当前未打开角色或群聊，无法绑定', 'warning');
        return;
      }
      if (!pu.persona_descriptions || typeof pu.persona_descriptions !== 'object') pu.persona_descriptions = {};
      if (!pu.persona_descriptions[item.avatarId] || typeof pu.persona_descriptions[item.avatarId] !== 'object') {
        pu.persona_descriptions[item.avatarId] = { description: '', position: 0 };
      }
      const dObj = pu.persona_descriptions[item.avatarId];
      if (!Array.isArray(dObj.connections)) dObj.connections = [];
      const existIdx = dObj.connections.findIndex((cn) => cn && cn.type === targetType && String(cn.id) === targetId);
      let boundNow = false;
      if (existIdx >= 0) {
        dObj.connections.splice(existIdx, 1);
      } else {
        dObj.connections.push({ type: targetType, id: targetId });
        boundNow = true;
      }
      if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      if (boundNow && !item.isCurrent) await switchNativePersona(item);
      toast(boundNow ? `已将「${item.name}」绑定到当前${curGroupId ? '群聊' : '角色'}` : '已解除当前角色绑定', 'success');
      renderPersonaPage();
    }
  }

  const DEFAULT_PERSONA_AVATAR_SVG =
    '<svg class="usb-ps-av-placeholder" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<circle cx="12" cy="8.2" r="4"/>' +
    '<path d="M4.2 20.2c0-3.7 3.5-6.2 7.8-6.2s7.8 2.5 7.8 6.2v.6H4.2v-.6z"/>' +
    '</svg>';
  const failedPersonaAvatars = new Set();
  const loadedPersonaAvatars = new Map();
  const personaAvatarBust = new Map();

  function getPersonaThumbUrl(it) {
    const bust = personaAvatarBust.get(it.avatarId);
    const cached = !bust && loadedPersonaAvatars.get(it.avatarId);
    if (cached) return cached;
    if (bust && it.fallbackThumb) {
      return it.fallbackThumb + (it.fallbackThumb.includes('?') ? '&' : '?') + 't=' + bust;
    }
    const base = it.thumb;
    if (!bust) return base;
    return base + (base.includes('?') ? '&' : '?') + 't=' + bust;
  }

  async function convertImageFileToPngBlob(file) {
    return new Promise((resolve) => {
      try {
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1024;
            let w = img.naturalWidth || img.width || 512;
            let h = img.naturalHeight || img.height || 512;
            if (w > maxDim || h > maxDim) {
              const scale = maxDim / Math.max(w, h);
              w = Math.max(1, Math.round(w * scale));
              h = Math.max(1, Math.round(h * scale));
            }
            const canvas = doc.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx2d = canvas.getContext('2d');
            if (ctx2d) {
              ctx2d.drawImage(img, 0, 0, w, h);
              canvas.toBlob((blob) => {
                URL.revokeObjectURL(objUrl);
                resolve(blob || file);
              }, 'image/png');
              return;
            }
          } catch (_) {}
          URL.revokeObjectURL(objUrl);
          resolve(file);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(file);
        };
        img.src = objUrl;
      } catch (_) {
        resolve(file);
      }
    });
  }

  async function replaceNativePersonaAvatar(item, file) {
    if (!item || !item.avatarId || !file) return false;
    const c = ctx();
    const pu = (c && c.powerUserSettings) || win.power_user;
    const oldId = String(item.avatarId);
    const wasCurrent = Boolean(item.isCurrent || getActivePersonaAvatarId() === oldId);

    try {
      const pngBlob = await convertImageFileToPngBlob(file);
      const canOverwriteInPlace = Boolean(oldId && oldId !== 'user-default.png');
      const fd = new FormData();
      if (canOverwriteInPlace) {

        fd.append('avatar', pngBlob, oldId);
        fd.append('overwrite_name', oldId);
      } else {
        fd.append('avatar', pngBlob, `persona_${Date.now()}.png`);
      }

      const rawHeaders = (c && typeof c.getRequestHeaders === 'function') ? { ...c.getRequestHeaders() } : {};
      delete rawHeaders['Content-Type'];
      delete rawHeaders['content-type'];

      const res = await win.fetch('/api/avatars/upload', {
        method: 'POST',
        headers: rawHeaders,
        body: fd,
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(txt || `HTTP ${res.status}`);
      }
      const dataRes = await res.json().catch(() => ({}));
      const newFile = String((dataRes && (dataRes.path || dataRes.file || dataRes.filename)) || (canOverwriteInPlace ? oldId : '')).trim();
      if (!newFile) {
        throw new Error('酒馆未返回新头像文件名');
      }

      const ts = Date.now();
      failedPersonaAvatars.delete(oldId);
      failedPersonaAvatars.delete(newFile);
      loadedPersonaAvatars.delete(oldId);
      loadedPersonaAvatars.delete(newFile);
      personaAvatarBust.set(newFile, ts);

      if (pu && newFile !== oldId) {
        if (!pu.personas || typeof pu.personas !== 'object') pu.personas = {};
        if (!pu.persona_descriptions || typeof pu.persona_descriptions !== 'object') pu.persona_descriptions = {};

        const origName = Object.prototype.hasOwnProperty.call(pu.personas, oldId) ? pu.personas[oldId] : item.name;
        pu.personas[newFile] = origName;
        if (Object.prototype.hasOwnProperty.call(pu.persona_descriptions, oldId)) {
          pu.persona_descriptions[newFile] = JSON.parse(JSON.stringify(pu.persona_descriptions[oldId]));
        } else {
          pu.persona_descriptions[newFile] = { description: item.desc || '', title: item.title || '', position: 0 };
        }

        if (pu.default_persona === oldId) pu.default_persona = newFile;
        if (c && c.chatMetadata && c.chatMetadata.persona === oldId) {
          c.chatMetadata.persona = newFile;
          if (typeof c.saveMetadata === 'function') await c.saveMetadata();
          else if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
        }
        if (typeof win.saveSettings === 'function') await win.saveSettings();
        else if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      }

      if (M_STATE.personaGroupsData.map && M_STATE.personaGroupsData.map[oldId] && newFile !== oldId) {
        M_STATE.personaGroupsData.map[newFile] = M_STATE.personaGroupsData.map[oldId];
        delete M_STATE.personaGroupsData.map[oldId];
        await api.persistPersonaGroups();
      }
      if (M_STATE.personaExpandedId === oldId) M_STATE.personaExpandedId = newFile;

      const encNew = encodeURIComponent(newFile);
      const freshDirectUrl = `/User Avatars/${encNew}?t=${ts}`;
      let freshThumbUrl = `/thumbnail?type=persona&file=${encNew}&t=${ts}`;
      try {
        const jsonHeaders = (c && typeof c.getRequestHeaders === 'function')
          ? c.getRequestHeaders()
          : { 'Content-Type': 'application/json' };
        await win.fetch('/api/thumbnails/invalidate', {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({ type: 'persona', file: newFile }),
        }).catch(() => {});
        if (c && typeof c.invalidateThumbnail === 'function') {
          await c.invalidateThumbnail('persona', newFile);
        } else if (typeof win.invalidateThumbnail === 'function') {
          await win.invalidateThumbnail('persona', newFile);
        }

        if (c && typeof c.getThumbnailUrl === 'function') {
          const forced = c.getThumbnailUrl('persona', newFile, true);
          if (forced) freshThumbUrl = forced + (forced.includes('?') ? '&' : '?') + 't=' + ts;
        } else if (typeof win.getThumbnailUrl === 'function') {
          const forced = win.getThumbnailUrl('persona', newFile, true);
          if (forced) freshThumbUrl = forced + (forced.includes('?') ? '&' : '?') + 't=' + ts;
        }

        await Promise.allSettled([
          win.fetch(`/User Avatars/${encNew}`, { cache: 'reload' }),
          win.fetch(`/thumbnail?type=persona&file=${encNew}`, { cache: 'reload' }),
        ]);
      } catch (_) {}

      try {
        if (typeof win.getUserAvatars === 'function') {
          await win.getUserAvatars(false);
        }
      } catch (_) {}

      if (wasCurrent) {
        try {
          if (typeof win.setUserAvatar === 'function') {
            await win.setUserAvatar(newFile);
          } else if (newFile !== oldId) {
            const domEl = Array.from(doc.querySelectorAll('#user_avatar_block .avatar-container')).find(
              (el) => el.getAttribute('imgfile') === newFile
            );
            if (domEl) domEl.click();
          }
          if (newFile !== oldId) {
            if (typeof win.saveSettings === 'function') await win.saveSettings();
            else if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
          }
        } catch (_) {}
      }

      const refreshAvatarDomEverywhere = () => {
        try {
          const bustUrl = (rawUrl) => {
            try {
              const u = new URL(rawUrl, win.location.origin);
              u.searchParams.set('t', String(ts));
              return u.pathname + u.search + u.hash;
            } catch (_) {
              return rawUrl + (rawUrl.includes('?') ? '&' : '?') + 't=' + ts;
            }
          };
          const applyInDoc = (rootDoc) => {
            if (!rootDoc) return;

            if (wasCurrent) {
              rootDoc.querySelectorAll('#chat .mes[is_user="true"] .avatar img, #chat .mes[is_user="true"] img.user_avatar').forEach((imgEl) => {
                imgEl.setAttribute('src', freshDirectUrl);
              });
            }

            rootDoc.querySelectorAll('img').forEach((imgEl) => {
              const src = imgEl.getAttribute('src') || '';
              if (!src) return;
              if (src.includes(newFile) || src.includes(encNew) || (oldId && (src.includes(oldId) || src.includes(encodeURIComponent(oldId))))) {
                if (src.includes('/thumbnail')) {
                  imgEl.setAttribute('src', freshDirectUrl);
                } else {
                  imgEl.setAttribute('src', bustUrl(src));
                }
              }
            });

            rootDoc.querySelectorAll('[style*="background"]').forEach((el) => {
              const bg = el.style && el.style.backgroundImage;
              if (bg && (bg.includes(newFile) || bg.includes(encNew))) {
                el.style.backgroundImage = bg.replace(/url\((['"]?)([^)'"]+)\1\)/g, (m, q, uStr) => {
                  if (uStr.includes(newFile) || uStr.includes(encNew)) {
                    const nextU = uStr.includes('/thumbnail') ? freshDirectUrl : bustUrl(uStr);
                    return `url(${q}${nextU}${q})`;
                  }
                  return m;
                });
              }
            });
          };

          applyInDoc(doc);

          doc.querySelectorAll('#chat iframe').forEach((ifr) => {
            try {
              if (ifr.contentDocument) applyInDoc(ifr.contentDocument);
            } catch (_) {}
          });
        } catch (_) {}
      };
      refreshAvatarDomEverywhere();
      win.setTimeout(refreshAvatarDomEverywhere, 280);

      toast(`已更换人设「${item.name}」的头像`, 'success');
      renderPersonaPage();
      return true;
    } catch (err) {
      toast(`更换头像失败：${err && err.message ? err.message : err}`, 'warning');
      return false;
    }
  }

  function openPersonaDescFullscreen(item, curName, curTitle, initialDesc, onSync) {
    closeScriptFullscreenEditor();
    const wrap = h('div');
    wrap.id = 'usb-script-fs';

    const head = h('div', 'dlb-fs-head');
    head.append(h('div', 'dlb-fs-title', `${curName || item.name} · 人设描述编辑`));
    const stat = h('span', 'dlb-fs-tok', `${estimateLoreTokens(initialDesc || '')} Tokens`);
    head.append(stat);

    const ta = h('textarea', 'dlb-fs-ta');
    ta.placeholder = '输入用户人设描述…';
    ta.value = initialDesc || '';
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
      if (saveNativePersonaDetails(item.avatarId, curName || item.name, curTitle, ta.value)) {
        closeScriptFullscreenEditor();
        renderPersonaPage();
      }
    });
    foot.append(backBtn, saveBtn);

    wrap.append(head, ta, foot);
    doc.body.append(wrap);
  }

  async function deleteNativePersona(item) {
    if (!item || !item.avatarId) return false;
    const c = ctx();
    const pu = (c && c.powerUserSettings) || win.power_user;
    if (!pu) {
      toast('未检测到酒馆用户设置对象', 'warning');
      return false;
    }
    const avatarId = item.avatarId;
    try {
      const headers = (c && typeof c.getRequestHeaders === 'function')
        ? c.getRequestHeaders()
        : { 'Content-Type': 'application/json' };
      await win.fetch('/api/avatars/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ avatar: avatarId }),
      });
    } catch (_) {}

    try {
      if (pu.personas && Object.prototype.hasOwnProperty.call(pu.personas, avatarId)) {
        delete pu.personas[avatarId];
      }
      if (pu.persona_descriptions && Object.prototype.hasOwnProperty.call(pu.persona_descriptions, avatarId)) {
        delete pu.persona_descriptions[avatarId];
      }
      if (pu.default_persona === avatarId) {
        pu.default_persona = null;
      }
      if (c && c.chatMetadata && c.chatMetadata.persona === avatarId) {
        c.chatMetadata.persona = null;
        if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
      }
      if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
      if (M_STATE.personaGroupsData.map && Object.prototype.hasOwnProperty.call(M_STATE.personaGroupsData.map, avatarId)) {
        delete M_STATE.personaGroupsData.map[avatarId];
        await api.persistPersonaGroups();
      }

      const domEl = Array.from(doc.querySelectorAll('#user_avatar_block .avatar-container')).find(
        (el) => el.getAttribute('imgfile') === avatarId
      );
      if (domEl) domEl.remove();
      failedPersonaAvatars.delete(avatarId);
      if (M_STATE.personaExpandedId === avatarId) M_STATE.personaExpandedId = '';
      toast(`已删除人设「${item.name}」`, 'info');
      renderPersonaPage();
      return true;
    } catch (err) {
      toast(`删除人设失败：${err && err.message ? err.message : err}`, 'warning');
      return false;
    }
  }

  function saveNativePersonaDetails(avatarId, newName, newTitle, newDesc) {
    const c = ctx();
    const pu = (c && c.powerUserSettings) || win.power_user;
    if (!pu) {
      toast('未检测到酒馆用户设置对象', 'warning');
      return false;
    }
    const cleanName = String(newName || '').trim();
    if (!cleanName) {
      toast('人设名称不能为空', 'warning');
      return false;
    }
    if (!pu.personas || typeof pu.personas !== 'object') pu.personas = {};
    if (!pu.persona_descriptions || typeof pu.persona_descriptions !== 'object') pu.persona_descriptions = {};
    pu.personas[avatarId] = cleanName;
    if (!pu.persona_descriptions[avatarId] || typeof pu.persona_descriptions[avatarId] !== 'object') {
      pu.persona_descriptions[avatarId] = { description: '', position: 0 };
    }
    pu.persona_descriptions[avatarId].title = String(newTitle || '').trim();
    pu.persona_descriptions[avatarId].description = String(newDesc ?? '');
    if (c && typeof c.saveSettingsDebounced === 'function') c.saveSettingsDebounced();
    toast(`已保存人设「${cleanName}」`, 'success');
    return true;
  }

  function openPersonaGroupsManagerPopup() {
    const titleEl = h('div', 'dlb-pop-title', '管理人设分组');

    const addRow = h('div', 'usb-api-inline-row');
    const newIn = h('input', 'dlb-input');
    newIn.type = 'text';
    newIn.placeholder = '输入新分组名称（如 古风、现代、常用）…';
    newIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') addBtn.click();
    });
    const addBtn = h('button', 'dlb-btn is-sm is-primary', '+ 新建');
    addBtn.type = 'button';
    addRow.append(newIn, addBtn);

    const listWrap = h('div', 'usb-api-grp-mgr-list');
    let editingGrp = '';

    const renderList = () => {
      listWrap.textContent = '';
      const groups = M_STATE.personaGroupsData.groups || [];
      if (!groups.length) {
        listWrap.append(h('div', 'dlb-empty', '暂无人设分组，可在上方新建'));
        return;
      }
      groups.forEach((gName, gIdx) => {
        const cnt = Object.values(M_STATE.personaGroupsData.map || {}).filter((v) => v === gName).length;
        const row = h('div', 'usb-api-grp-mgr-row');

        if (editingGrp === gName) {
          const editIn = h('input', 'dlb-input');
          editIn.type = 'text';
          editIn.value = gName;
          editIn.style.flex = '1 1 auto';
          editIn.style.minWidth = '0';
          editIn.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') saveBtn.click();
            if (e.key === 'Escape') { editingGrp = ''; renderList(); }
          });
          const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存');
          saveBtn.type = 'button';
          saveBtn.addEventListener('click', async () => {
            const nextName = editIn.value.trim();
            if (!nextName) { toast('分组名称不能为空', 'warning'); return; }
            if (nextName !== gName) {
              M_STATE.personaGroupsData.groups = M_STATE.personaGroupsData.groups.map((x) => (x === gName ? nextName : x));
              for (const [k, v] of Object.entries(M_STATE.personaGroupsData.map || {})) {
                if (v === gName) M_STATE.personaGroupsData.map[k] = nextName;
              }
              if (M_STATE.personaGroupFilter === gName) M_STATE.personaGroupFilter = nextName;
              await api.persistPersonaGroups();
              renderPersonaPage();
              toast(`已将分组改名为「${nextName}」`, 'success');
            }
            editingGrp = '';
            renderList();
          });
          const cancelBtn = h('button', 'dlb-btn is-sm', '取消');
          cancelBtn.type = 'button';
          cancelBtn.addEventListener('click', () => { editingGrp = ''; renderList(); });
          row.append(editIn, saveBtn, cancelBtn);
          listWrap.append(row);
          return;
        }

        row.append(
          h('span', 'usb-api-grp-mgr-name', gName),
          h('span', 'usb-api-grp-mgr-cnt', `${cnt} 项`)
        );
        const acts = h('div', 'usb-api-card-acts');
        if (groups.length > 1) {
          const upBtn = h('button', 'usb-pr-move-btn', '↑');
          upBtn.type = 'button';
          upBtn.disabled = gIdx <= 0;
          upBtn.addEventListener('click', async () => {
            if (gIdx <= 0) return;
            const arr = M_STATE.personaGroupsData.groups;
            [arr[gIdx - 1], arr[gIdx]] = [arr[gIdx], arr[gIdx - 1]];
            await api.persistPersonaGroups();
            renderList();
            renderPersonaPage();
          });
          const dnBtn = h('button', 'usb-pr-move-btn', '↓');
          dnBtn.type = 'button';
          dnBtn.disabled = gIdx >= groups.length - 1;
          dnBtn.addEventListener('click', async () => {
            if (gIdx >= groups.length - 1) return;
            const arr = M_STATE.personaGroupsData.groups;
            [arr[gIdx + 1], arr[gIdx]] = [arr[gIdx], arr[gIdx + 1]];
            await api.persistPersonaGroups();
            renderList();
            renderPersonaPage();
          });
          acts.append(upBtn, dnBtn);
        }
        const renBtn = h('button', 'dlb-btn is-sm', '改名');
        renBtn.type = 'button';
        renBtn.addEventListener('click', () => { editingGrp = gName; renderList(); });
        const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          M_STATE.personaGroupsData.groups = M_STATE.personaGroupsData.groups.filter((x) => x !== gName);
          for (const [k, v] of Object.entries(M_STATE.personaGroupsData.map || {})) {
            if (v === gName) delete M_STATE.personaGroupsData.map[k];
          }
          if (M_STATE.personaGroupFilter === gName) M_STATE.personaGroupFilter = 'ALL';
          await api.persistPersonaGroups();
          renderList();
          renderPersonaPage();
          toast(`已删除分组「${gName}」`, 'info');
        });
        acts.append(renBtn, delBtn);
        row.append(acts);
        listWrap.append(row);
      });
    };

    addBtn.addEventListener('click', async () => {
      const name = newIn.value.trim();
      if (!name) { toast('请输入新分组名称', 'warning'); return; }
      if ((M_STATE.personaGroupsData.groups || []).includes(name)) { toast(`分组「${name}」已存在`, 'info'); return; }
      M_STATE.personaGroupsData.groups.push(name);
      await api.persistPersonaGroups();
      newIn.value = '';
      renderList();
      renderPersonaPage();
      toast(`已新建人设分组「${name}」`, 'success');
    });

    renderList();
    const btnRow = h('div', 'dlb-pop-btns');
    const doneBtn = h('button', 'dlb-btn is-primary', '完成');
    doneBtn.type = 'button';
    doneBtn.addEventListener('click', closePopup);
    btnRow.append(doneBtn);
    showPopup([titleEl, addRow, listWrap, btnRow]);
  }

  function renderPersonaPage(force = false) {
    if (!M_UI.personaList || !M_UI.personaGroupStrip) return;
    const { items } = readNativePersonas();

    const boundCnt = items.filter((x) => x.isBound).length;
    const ungroupedCnt = items.filter((x) => !x.group).length;
    const customGroups = (M_STATE.personaGroupsData.groups || []).slice();
    const curLayoutSig = M_STATE.personaLayout === 'grid' ? 'grid' : 'list';
    const nextRenderSig = [
      curLayoutSig,
      String(M_STATE.personaSearch || ''),
      String(M_STATE.personaGroupFilter || 'ALL'),
      String(M_STATE.personaExpandedId || ''),
      customGroups.join('|'),
      items.map((it) => `${it.avatarId}\x1f${it.name}\x1f${it.title}\x1f${(it.desc || '').length}\x1f${it.isCurrent?1:0}${it.isDefault?1:0}${it.isCharLocked?1:0}${it.isChatLocked?1:0}\x1f${it.group}\x1f${personaAvatarBust.get(it.avatarId)||0}`).join('\x1e'),
    ].join('\x1d');
    if (!force && M_UI.personaList.childElementCount > 0 && nextRenderSig === lastRenderSig) {
      return;
    }
    lastRenderSig = nextRenderSig;

    const validFilterKeys = new Set(['ALL', '__bound__', '__ungrouped__', ...customGroups]);
    if (!validFilterKeys.has(M_STATE.personaGroupFilter)) M_STATE.personaGroupFilter = 'ALL';

    M_UI.personaGroupStrip.textContent = '';
    const popItems = [];
    const addChip = (label, key, popLabel, badge) => {
      popItems.push({ key, label: popLabel || label, badge: badge || '' });
      const b = h('button', 'dlb-tag-chip' + (M_STATE.personaGroupFilter === key ? ' is-active' : ''), label);
      b.type = 'button';
      b.addEventListener('click', () => {
        M_STATE.personaGroupFilter = M_STATE.personaGroupFilter === key && key !== 'ALL' ? 'ALL' : key;
        closeAllStripPopovers('');
        renderPersonaPage();
      });
      M_UI.personaGroupStrip.append(b);
    };
    addChip(`全部 (${items.length})`, 'ALL', '全部人设', String(items.length));
    if (boundCnt > 0) addChip(`已绑定 (${boundCnt})`, '__bound__', '已绑定 / 默认', String(boundCnt));
    customGroups.forEach((gn) => {
      const cnt = items.filter((x) => x.group === gn).length;
      addChip(`${gn} (${cnt})`, gn, gn, String(cnt));
    });
    if (customGroups.length > 0 && ungroupedCnt > 0) {
      addChip(`未分组 (${ungroupedCnt})`, '__ungrouped__', '未分组', String(ungroupedCnt));
    }
    populateStripPopover(M_UI.personaGroupPopover, popItems, M_STATE.personaGroupFilter, (pickedKey) => {
      M_STATE.personaGroupFilter = pickedKey;
      renderPersonaPage();
    });

    const kw = String(M_STATE.personaSearch || '').trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (M_STATE.personaGroupFilter === '__bound__' && !it.isBound) return false;
      if (M_STATE.personaGroupFilter === '__ungrouped__' && it.group) return false;
      if (M_STATE.personaGroupFilter !== 'ALL' && M_STATE.personaGroupFilter !== '__bound__' && M_STATE.personaGroupFilter !== '__ungrouped__' && it.group !== M_STATE.personaGroupFilter) {
        return false;
      }
      if (!kw) return true;
      return (
        it.name.toLowerCase().includes(kw) ||
        it.title.toLowerCase().includes(kw) ||
        it.desc.toLowerCase().includes(kw) ||
        it.group.toLowerCase().includes(kw)
      );
    });

    const isGrid = M_STATE.personaLayout === 'grid';
    M_UI.personaList.classList.toggle('is-grid', isGrid);
    M_UI.personaList.classList.toggle('is-list', !isGrid);
    if (M_UI.personaLayoutBtn) {
      M_UI.personaLayoutBtn.innerHTML = isGrid ? ICONS.layoutList : ICONS.layoutGrid;
      M_UI.personaLayoutBtn.title = isGrid ? '切换为联系人列表排布' : '切换为网格排布';
    }

    M_UI.personaList.textContent = '';
    if (!filtered.length) {
      M_UI.personaList.append(
        h('div', 'dlb-empty', kw ? `没有找到包含「${M_STATE.personaSearch.trim()}」的人设` : '当前分类下暂无用户人设')
      );
      return;
    }

    const groupOpts = [
      { value: '', label: '未分组' },
      ...customGroups.map((g) => ({ value: g, label: g })),
    ];

    const buildPersonaEditor = (it) => {
      const ed = h('div', 'usb-ps-editor');

      const bindRow = h('div', 'usb-ps-bind-row');
      const mkBind = (label, isOn, onClick) => {
        const b = h('button', 'usb-ps-bind-chip' + (isOn ? ' is-on' : ''), label);
        b.type = 'button';
        b.addEventListener('click', onClick);
        return b;
      };
      const chgAvBtn = h('button', 'usb-ps-bind-chip', '更换头像');
      chgAvBtn.type = 'button';
      chgAvBtn.title = '选择新图片替换此人设头像并同步酒馆';
      chgAvBtn.addEventListener('click', () => {
        M_STATE._pendingPersonaAvItem = it;
        if (M_UI.filePersonaAvInput) {
          M_UI.filePersonaAvInput.value = '';
          M_UI.filePersonaAvInput.click();
        }
      });
      bindRow.append(
        mkBind(it.isCharLocked ? '已绑当前角色' : '绑当前角色', it.isCharLocked, () => togglePersonaLockNative(it, 'character')),
        mkBind(it.isChatLocked ? '已锁当前聊天' : '锁当前聊天', it.isChatLocked, () => togglePersonaLockNative(it, 'chat')),
        mkBind(it.isDefault ? '已设默认' : '设为默认', it.isDefault, () => togglePersonaLockNative(it, 'default')),
        chgAvBtn
      );

      const fGrp = h('div', 'dlb-lore-field');
      fGrp.append(h('div', 'dlb-lore-lbl', '所属分组'));
      const grpSel = createCustomSelect({
        options: groupOpts,
        value: it.group,
        searchable: groupOpts.length > 8,
        onChange: async (picked) => {
          if (picked) M_STATE.personaGroupsData.map[it.avatarId] = picked;
          else delete M_STATE.personaGroupsData.map[it.avatarId];
          await api.persistPersonaGroups();
          renderPersonaPage();
          toast(picked ? `已将「${it.name}」移入分组「${picked}」` : `已将「${it.name}」移出分组`, 'success');
        },
      });
      fGrp.append(grpSel.el);

      const grid2 = h('div', 'dlb-lore-grid-2');
      const fName = h('div', 'dlb-lore-field');
      fName.append(h('div', 'dlb-lore-lbl', '人设名称'));
      const nameIn = h('input', 'dlb-input');
      nameIn.type = 'text';
      nameIn.value = it.name;
      nameIn.addEventListener('keydown', (e) => e.stopPropagation());
      fName.append(nameIn);

      const fTitle = h('div', 'dlb-lore-field');
      fTitle.append(h('div', 'dlb-lore-lbl', '备注标题 (Title)'));
      const titleIn = h('input', 'dlb-input');
      titleIn.type = 'text';
      titleIn.placeholder = '可选备注…';
      titleIn.value = it.title;
      titleIn.addEventListener('keydown', (e) => e.stopPropagation());
      fTitle.append(titleIn);
      grid2.append(fName, fTitle);

      const fDesc = h('div', 'dlb-lore-field');
      const descLbl = h('div', 'dlb-lore-lbl');
      const tokSpan = h('span', null, `人设描述 · ${estimateLoreTokens(it.desc)} Tokens`);
      const fsBtn = h('button', 'dlb-text-rst');
      fsBtn.type = 'button';
      fsBtn.innerHTML = `${ICONS.expand} 全屏编辑`;
      descLbl.append(tokSpan, fsBtn);

      const descTa = h('textarea', 'usb-pr-ta');
      descTa.placeholder = '输入用户人设描述…';
      descTa.value = it.desc;
      descTa.addEventListener('keydown', (e) => e.stopPropagation());
      descTa.addEventListener('input', () => {
        tokSpan.textContent = `人设描述 · ${estimateLoreTokens(descTa.value)} Tokens`;
      });
      fsBtn.addEventListener('click', () => {
        openPersonaDescFullscreen(it, nameIn.value.trim() || it.name, titleIn.value, descTa.value, (newVal) => {
          descTa.value = newVal;
          tokSpan.textContent = `人设描述 · ${estimateLoreTokens(newVal)} Tokens`;
        });
      });
      fDesc.append(descLbl, descTa);

      const actRow = h('div', 'dlb-btn-row');
      const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除人设');
      delBtn.type = 'button';
      delBtn.style.flex = '0 0 auto';
      delBtn.addEventListener('click', () => {
        const t = h('div', 'dlb-pop-title', '删除用户人设');
        const d = h('div', 'dlb-pop-desc', `确定要删除人设「${it.name}」吗？此操作将同步删除酒馆中的该人设，不可撤销。`);
        const br = h('div', 'dlb-pop-btns');
        const cb = h('button', 'dlb-btn', '取消');
        cb.type = 'button';
        cb.addEventListener('click', closePopup);
        const ok = h('button', 'dlb-btn is-danger', '确认删除');
        ok.type = 'button';
        ok.addEventListener('click', async () => {
          closePopup();
          await deleteNativePersona(it);
        });
        br.append(cb, ok);
        showPopup([t, d, br]);
      });
      const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存人设修改');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', () => {
        if (saveNativePersonaDetails(it.avatarId, nameIn.value, titleIn.value, descTa.value)) {
          renderPersonaPage();
        }
      });
      actRow.append(delBtn, saveBtn);

      ed.append(bindRow, fGrp, grid2, fDesc, actRow);
      return ed;
    };

    const wrapById = new Map();
    const frag = doc.createDocumentFragment();
    filtered.forEach((it) => {
      const isExp = M_STATE.personaExpandedId === it.avatarId;
      const wrap = h('div', 'usb-ps-item' + (it.isCurrent ? ' is-current' : '') + (isExp ? ' is-expanded' : ''));
      wrapById.set(it.avatarId, { wrap, item: it });

      const row = h('div', 'usb-ps-row');
      const av = h('div', 'usb-ps-av');
      const avInner = h('div', 'usb-ps-av-inner');
      const canShowImg = Boolean(it.avatarId && !failedPersonaAvatars.has(it.avatarId));
      const alreadyLoaded = canShowImg && loadedPersonaAvatars.has(it.avatarId) && !personaAvatarBust.has(it.avatarId);
      if (!alreadyLoaded) {
        avInner.innerHTML = DEFAULT_PERSONA_AVATAR_SVG;
      }
      if (canShowImg) {
        const resolvedUrl = getPersonaThumbUrl(it);
        const img = h('img');
        img.alt = it.name;
        img.decoding = 'sync';
        if (!alreadyLoaded) {
          img.loading = 'lazy';
        } else {
          img.style.transition = 'none';
          img.classList.add('is-loaded');
        }
        img.onload = () => {
          loadedPersonaAvatars.set(it.avatarId, img.currentSrc || img.src);
          img.classList.add('is-loaded');
        };
        img.onerror = () => {
          if (img.dataset.fb) {
            failedPersonaAvatars.add(it.avatarId);
            loadedPersonaAvatars.delete(it.avatarId);
            img.remove();
            if (!avInner.querySelector('.usb-ps-av-placeholder')) {
              avInner.innerHTML = DEFAULT_PERSONA_AVATAR_SVG;
            }
            return;
          }
          img.dataset.fb = '1';
          const bust = personaAvatarBust.get(it.avatarId);
          img.src = bust ? `${it.fallbackThumb}?t=${bust}` : it.fallbackThumb;
        };
        img.src = resolvedUrl;
        if (img.complete && img.naturalWidth > 0) {
          loadedPersonaAvatars.set(it.avatarId, img.currentSrc || img.src);
          img.style.transition = 'none';
          img.classList.add('is-loaded');
        }
        avInner.append(img);
      }
      av.append(avInner);

      const info = h('div', 'usb-ps-info');
      const nameRow = h('div', 'usb-ps-name-row');
      nameRow.append(h('span', 'usb-ps-name', it.name));
      if (it.isDefault) nameRow.append(h('span', 'usb-ps-badge', '默认'));
      if (it.isCharLocked) nameRow.append(h('span', 'usb-ps-badge is-accent', '绑角色'));
      if (it.isChatLocked) nameRow.append(h('span', 'usb-ps-badge', '锁聊天'));
      info.append(nameRow);

      const subParts = [];
      if (it.group) subParts.push(it.group);
      if (it.title) subParts.push(it.title);
      else if (it.desc) subParts.push(it.desc.replace(/\s+/g, ' ').slice(0, 42));
      else subParts.push('暂无人设描述');
      info.append(h('span', 'dlb-friend-sub', subParts.join(' · ')));

      const switchBtn = h('button', 'usb-contact-msg-btn' + (it.isCurrent ? ' is-active' : ''), it.isCurrent ? '当前' : '切换');
      switchBtn.type = 'button';
      switchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        switchNativePersona(it);
      });

      row.append(av, info, switchBtn);

      row.addEventListener('click', () => {
        closeAllCustomSelects();
        const prevId = M_STATE.personaExpandedId;
        if (prevId && wrapById.has(prevId)) {
          const prevRec = wrapById.get(prevId);
          prevRec.wrap.classList.remove('is-expanded');
          const oldEd = prevRec.wrap.querySelector('.usb-ps-editor');
          if (oldEd) oldEd.remove();
        }
        if (prevId === it.avatarId) {
          M_STATE.personaExpandedId = '';
        } else {
          M_STATE.personaExpandedId = it.avatarId;
          wrap.classList.add('is-expanded');
          wrap.append(buildPersonaEditor(it));
        }
      });
      wrap.append(row);

      if (isExp) {
        wrap.append(buildPersonaEditor(it));
      }

      frag.append(wrap);
    });
    M_UI.personaList.append(frag);
  }


      // Build pane DOM
    const panePersona = h('div', 'dlb-pane');
    const personaTop = h('div', 'dlb-friends-top');
    const personaSearchIn = h('input', 'dlb-input');
    personaSearchIn.type = 'search';
    personaSearchIn.placeholder = '搜索人设名称、描述或分组…';
    personaSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    personaSearchIn.addEventListener('input', () => {
      M_STATE.personaSearch = personaSearchIn.value;
      renderPersonaPage();
    });
    const personaGrpMgrBtn = h('button', 'usb-pr-sort-btn', '分组');
    personaGrpMgrBtn.type = 'button';
    personaGrpMgrBtn.title = '新建、重命名或删除人设分组';
    personaGrpMgrBtn.addEventListener('click', () => openPersonaGroupsManagerPopup());
    const personaLayoutBtn = h('button', 'dlb-layout-btn');
    personaLayoutBtn.type = 'button';
    personaLayoutBtn.innerHTML = M_STATE.personaLayout === 'grid' ? ICONS.layoutList : ICONS.layoutGrid;
    personaLayoutBtn.title = M_STATE.personaLayout === 'grid' ? '切换为联系人列表排布' : '切换为网格排布';
    personaLayoutBtn.addEventListener('click', () => {
      M_STATE.personaLayout = M_STATE.personaLayout === 'grid' ? 'list' : 'grid';
      api.persistUiPrefs();
      renderPersonaPage();
    });
    M_UI.personaLayoutBtn = personaLayoutBtn;
    personaTop.append(personaSearchIn, personaGrpMgrBtn, personaLayoutBtn);

    const personaGroupRow = h('div', 'usb-hscroll-row');
    const personaGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
    personaGroupMenuBtn.type = 'button';
    personaGroupMenuBtn.title = '展开人设分组列表';
    personaGroupMenuBtn.innerHTML = MENU_BARS_ICON;
    personaGroupMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.toggleStripPopover('personaGroups');
    });
    const personaGroupStrip = h('div', 'dlb-tag-strip');
    const personaGroupPopover = h('div', 'usb-strip-popover');
    personaGroupPopover.addEventListener('click', (e) => e.stopPropagation());
    personaGroupRow.append(personaGroupMenuBtn, personaGroupStrip, personaGroupPopover);

    const personaList = h('div', 'usb-ps-list');
    const filePersonaAvInput = h('input');
    filePersonaAvInput.type = 'file';
    filePersonaAvInput.accept = 'image/*';
    filePersonaAvInput.style.display = 'none';
    filePersonaAvInput.addEventListener('change', async () => {
      const f = filePersonaAvInput.files && filePersonaAvInput.files[0];
      const targetItem = M_STATE._pendingPersonaAvItem;
      M_STATE._pendingPersonaAvItem = null;
      if (!f || !targetItem) return;
      await replaceNativePersonaAvatar(targetItem, f);
    });
    M_UI.filePersonaAvInput = filePersonaAvInput;
    panePersona.append(personaTop, personaGroupRow, personaList, filePersonaAvInput);

      M_UI.personaGroupMenuBtn = personaGroupMenuBtn;
      M_UI.personaGroupStrip = personaGroupStrip;
      M_UI.personaGroupPopover = personaGroupPopover;
      M_UI.personaList = personaList;
      M_UI.personaLayoutBtn = personaLayoutBtn;
      M_UI.filePersonaAvInput = filePersonaAvInput;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('personaGroups', personaGroupMenuBtn, personaGroupPopover);
      }

      return {
        pane: panePersona,
        onShow() {
          renderPersonaPage(false);
        },
        onRefresh() {
          lastRenderSig = '';
          renderPersonaPage(true);
          toast('已刷新用户人设列表', 'info');
        },
        onClear() {
          lastRenderSig = '';
          if (M_UI.personaList) M_UI.personaList.textContent = '';
          if (M_UI.personaGroupStrip) M_UI.personaGroupStrip.textContent = '';
        },
        dispose() {
          disposed = true;
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('personaGroups', null, null);
          }
        },
      };
    },
  });
})();
