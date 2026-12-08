// SidebarStudio 扩展模块 · 脚本管理 (Scripts)
// 支持酒馆助手 全局脚本 / 预设绑定脚本 / 角色卡绑定脚本 查看与管理
// 上传至 GitHub 仓库 modules/scripts.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'scripts',
    tabId: 'scripts',
    label: 'Scripts',
    zhLabel: '脚本管理',
    version: '1.4',
    mount(api) {
      const {
        h, doc, win, toast, ICONS, MENU_BARS_ICON,
        showPopup, closePopup,
        callScriptApi, hasScriptApi,
        closeScriptFullscreenEditor, createCustomSelect, startListDragSession,
        closeAllStripPopovers, toggleStripPopover, populateStripPopover, registerStripPopover,
        readGlobalScriptCatalog, isSelfScriptItem,
        getPalette, getCachedNativeThemeColors, getSidebarFixedColor,
        setSyncingThemeScripts: hostSetSyncingThemeScripts,
      } = api;

      const setSyncingThemeScripts = typeof hostSetSyncingThemeScripts === 'function'
        ? hostSetSyncingThemeScripts
        : () => {};

      const SCRIPT_SCOPES = [
        {
          id: 'global',
          label: '全局',
          fullLabel: '全局脚本',
          rootLabel: '全局根目录',
          emptyText: '当前没有全局脚本',
          unavailableText: '无法读取全局脚本列表',
        },
        {
          id: 'preset',
          label: '预设',
          fullLabel: '预设脚本',
          rootLabel: '预设根目录',
          emptyText: '当前预设暂无绑定脚本',
          unavailableText: '当前未检测到激活预设，暂无可读取的预设绑定脚本',
        },
        {
          id: 'character',
          label: '角色卡',
          fullLabel: '角色卡脚本',
          rootLabel: '角色卡根目录',
          emptyText: '当前角色卡暂无绑定脚本',
          unavailableText: '当前未进入角色卡聊天，暂无可读取的角色卡绑定脚本',
        },
      ];

      function getScopeMeta(scopeId) {
        return SCRIPT_SCOPES.find((s) => s.id === scopeId) || SCRIPT_SCOPES[0];
      }

      function getDraftKey(scopeId, scriptId) {
        return `${scopeId}:${scriptId}`;
      }

      function getFolderExpandKey(scopeId, groupId) {
        return `${scopeId}:${groupId}`;
      }

      function blurActiveInput() {
        try {
          const ae = doc && doc.activeElement;
          if (ae && typeof ae.blur === 'function') ae.blur();
          if (win && win.document && win.document !== doc) {
            const wae = win.document.activeElement;
            if (wae && typeof wae.blur === 'function') wae.blur();
          }
        } catch (_) {}
      }

      function toOpaqueRgb(colorStr) {
        if (!colorStr || typeof colorStr !== 'string') return '';
        const s = colorStr.trim();
        if (!s || s === 'transparent') return '';
        const m = s.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)$/i);
        if (m) {
          const a = m[4] === undefined ? 1 : Number(m[4]);
          if (!(a > 0.02)) return '';
          return `rgb(${Math.round(Number(m[1]))}, ${Math.round(Number(m[2]))}, ${Math.round(Number(m[3]))})`;
        }
        if (/^#[0-9a-f]{3,8}$/i.test(s)) {
          if (s.length === 9) {
            const alpha = parseInt(s.slice(7, 9), 16) / 255;
            if (!(alpha > 0.02)) return '';
            return s.slice(0, 7);
          }
          if (s.length === 5) {
            const alpha = parseInt(s[4] + s[4], 16) / 255;
            if (!(alpha > 0.02)) return '';
            return s.slice(0, 4);
          }
          return s;
        }
        return '';
      }

      function resolveFsBackdropColor(fsEl) {
        const isDarkByText = () => {
          try {
            const probe = fsEl || scriptsSummary || paneScripts || doc.body;
            const c = probe && win && typeof win.getComputedStyle === 'function'
              ? win.getComputedStyle(probe).color
              : '';
            const m = c && c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
            if (m) {
              const lum = (0.299 * Number(m[1])) + (0.587 * Number(m[2])) + (0.114 * Number(m[3]));
              return lum > 145;
            }
          } catch (_) {}
          return false;
        };

        try {
          if (typeof getSidebarFixedColor === 'function' && getSidebarFixedColor()) {
            return isDarkByText() ? '#18191d' : '#ffffff';
          }
        } catch (_) {}

        try {
          if (typeof getPalette === 'function') {
            const pal = getPalette();
            if (pal && pal.enabled && pal.globalShift && pal.colors && pal.colors.bg) {
              const solid = toOpaqueRgb(pal.colors.bg);
              if (solid) return solid;
            }
          }
        } catch (_) {}

        try {
          if (win && typeof win.getComputedStyle === 'function') {
            const candidates = [fsEl, paneScripts, scriptsToolCard, doc.documentElement, doc.body];
            for (const el of candidates) {
              if (!el) continue;
              const solid = toOpaqueRgb(win.getComputedStyle(el).backgroundColor);
              if (solid) return solid;
            }
            const rootCs = win.getComputedStyle(doc.documentElement);
            const varNames = ['--dlb-bg', '--usb-bg', '--SmartThemeFastUIBGColor', '--SmartThemeBlurTintColor'];
            for (const vn of varNames) {
              const solid = toOpaqueRgb(rootCs.getPropertyValue(vn));
              if (solid) return solid;
            }
          }
        } catch (_) {}

        try {
          if (typeof getCachedNativeThemeColors === 'function') {
            const native = getCachedNativeThemeColors();
            const solid = toOpaqueRgb(native && (native.bg || native.card));
            if (solid) return solid;
          }
        } catch (_) {}

        return isDarkByText() ? '#18191d' : '#ffffff';
      }

      function syncFsBackdropColor() {
        const base = doc && doc.getElementById('usb-script-fs-base');
        const fsEl = doc && doc.getElementById('usb-script-fs');
        if (!base) return;
        base.style.background = resolveFsBackdropColor(fsEl);
      }

      function normalizeTreesToCatalog(trees, scopeId, opts = {}) {
        const { includeSelf = true, includeEmptyFolders = true } = opts || {};
        const scopeMeta = getScopeMeta(scopeId);
        const groups = [];
        const allScripts = [];
        const rootScripts = [];

        const normalizeScript = (sc, folderEnabled, fallbackIdx) => {
          const isSelf = typeof isSelfScriptItem === 'function' ? Boolean(isSelfScriptItem(sc)) : false;
          if (!includeSelf && isSelf) return null;
          const item = {
            id: String(sc.id || `sc_${scopeId}_${fallbackIdx}`),
            name: String(sc.name || '未命名脚本'),
            content: String(sc.content ?? ''),
            enabled: Boolean(sc.enabled),
            effectiveEnabled: Boolean(sc.enabled) && Boolean(folderEnabled),
            isSelf,
            scope: scopeId,
          };
          allScripts.push(item);
          return item;
        };

        (Array.isArray(trees) ? trees : []).forEach((node, idx) => {
          if (!node || typeof node !== 'object') return;
          if (node.type === 'script') {
            const item = normalizeScript(node, true, `root_${idx}`);
            if (item) rootScripts.push(item);
          } else if (node.type === 'folder') {
            const folderEnabled = node.enabled !== false;
            const rawId = String(node.id || '');
            const folderScripts = [];
            if (Array.isArray(node.scripts)) {
              node.scripts.forEach((sc, subIdx) => {
                if (!sc || typeof sc !== 'object' || sc.type !== 'script') return;
                const item = normalizeScript(sc, folderEnabled, `f${idx}_${subIdx}`);
                if (item) folderScripts.push(item);
              });
            }
            if (includeEmptyFolders || folderScripts.length > 0) {
              groups.push({
                id: rawId ? `folder:${rawId}` : `folder_idx:${idx}`,
                rawId,
                name: String(node.name || '未命名文件夹'),
                isFolder: true,
                folderEnabled,
                hasSelf: folderScripts.some((s) => s.isSelf),
                scripts: folderScripts,
              });
            }
          }
        });

        if (rootScripts.length > 0) {
          groups.unshift({
            id: '__root__',
            rawId: '',
            name: scopeMeta.rootLabel,
            isFolder: false,
            folderEnabled: true,
            hasSelf: rootScripts.some((s) => s.isSelf),
            scripts: rootScripts,
          });
        }

        return {
          available: true,
          scope: scopeId,
          unavailableReason: '',
          groups,
          allScripts,
        };
      }

      function readScriptCatalog(scopeId = 'global', opts = {}) {
        const scope = getScopeMeta(scopeId).id;
        const canDirectRead = typeof hasScriptApi === 'function' && hasScriptApi('getScriptTrees');

        if (canDirectRead) {
          try {
            const trees = callScriptApi('getScriptTrees', { type: scope });
            if (!Array.isArray(trees)) {
              return {
                available: true,
                scope,
                unavailableReason: getScopeMeta(scope).unavailableText,
                groups: [],
                allScripts: [],
              };
            }
            return normalizeTreesToCatalog(trees, scope, opts);
          } catch (err) {
            return {
              available: true,
              scope,
              unavailableReason: getScopeMeta(scope).unavailableText,
              error: err,
              groups: [],
              allScripts: [],
            };
          }
        }

        if (scope === 'global' && typeof readGlobalScriptCatalog === 'function') {
          const fallback = readGlobalScriptCatalog(opts);
          if (fallback && fallback.available) {
            const groups = (fallback.groups || []).map((g) => ({
              ...g,
              scripts: (g.scripts || []).map((s) => ({ ...s, scope: 'global' })),
            }));
            const allScripts = (fallback.allScripts || []).map((s) => ({ ...s, scope: 'global' }));
            return {
              available: true,
              scope: 'global',
              unavailableReason: '',
              groups,
              allScripts,
            };
          }
        }

        return {
          available: false,
          scope,
          unavailableReason: '',
          groups: [],
          allScripts: [],
        };
      }

      const SSTATE = {
        scriptsScope: 'global',
        scriptsSearch: '',
        scriptsStatusFilter: 'all',
        scriptsFolderFilter: 'ALL',
        scriptsExpandedFolders: new Set(),
        scriptsExpandedId: '',
        scriptsDrafts: {},
        scriptsSortMode: false,
      };

      const paneScripts = h('div', 'dlb-pane');

      const scriptsToolCard = h('div', 'dlb-card');
      const scriptsHeadRow = h('div', 'dlb-img-head');
      scriptsHeadRow.style.marginBottom = '7px';
      const scriptsSummary = h('span', 'dlb-img-title', '脚本管理');
      const scriptsHeadActions = h('div', 'usb-pr-head-actions');
      const scriptsFoldersBtn = h('button', 'usb-pr-sort-btn', '文件夹');
      scriptsFoldersBtn.type = 'button';
      scriptsFoldersBtn.title = '新建、重命名或删除当前分类的酒馆助手脚本文件夹';
      scriptsFoldersBtn.addEventListener('click', () => openScriptFoldersManagerPopup());

      const scriptsSortBtn = h('button', 'usb-pr-sort-btn', '排序');
      scriptsSortBtn.type = 'button';
      scriptsSortBtn.title = '切换脚本拖拽排序与跨文件夹移动模式';
      scriptsSortBtn.addEventListener('click', () => {
        SSTATE.scriptsSortMode = !SSTATE.scriptsSortMode;
        if (SSTATE.scriptsSortMode) SSTATE.scriptsExpandedId = '';
        renderScriptsPage();
      });

      const scriptsRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
      scriptsRefreshSm.type = 'button';
      scriptsRefreshSm.addEventListener('click', () => {
        renderScriptsPage();
        toast(`已刷新${getScopeMeta(SSTATE.scriptsScope).fullLabel}列表`, 'info');
      });
      scriptsHeadActions.append(scriptsFoldersBtn, scriptsSortBtn, scriptsRefreshSm);
      scriptsHeadRow.append(scriptsSummary, scriptsHeadActions);

      const scriptsScopeChips = h('div', 'dlb-chips');
      scriptsScopeChips.style.marginBottom = '7px';

      const scriptsSearchIn = h('input', 'dlb-input');
      scriptsSearchIn.type = 'search';
      scriptsSearchIn.placeholder = '搜索脚本名称或文件夹…';
      scriptsSearchIn.style.marginBottom = '7px';
      scriptsSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
      scriptsSearchIn.addEventListener('input', () => {
        SSTATE.scriptsSearch = scriptsSearchIn.value;
        renderScriptsPage();
      });

      const scriptsFolderRow = h('div', 'usb-hscroll-row');
      scriptsFolderRow.style.marginBottom = '6px';
      const scriptsFolderMenuBtn = h('button', 'usb-hscroll-menu-btn');
      scriptsFolderMenuBtn.type = 'button';
      scriptsFolderMenuBtn.title = '展开脚本分组列表';
      scriptsFolderMenuBtn.innerHTML = MENU_BARS_ICON;
      scriptsFolderMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStripPopover('scriptsFolders');
      });
      const scriptsFolderChips = h('div', 'usb-hscroll-strip');
      const scriptsFolderPopover = h('div', 'usb-strip-popover');
      scriptsFolderPopover.addEventListener('click', (e) => e.stopPropagation());
      scriptsFolderRow.append(scriptsFolderMenuBtn, scriptsFolderChips, scriptsFolderPopover);

      const scriptsStatusChips = h('div', 'dlb-chips');
      scriptsToolCard.append(scriptsHeadRow, scriptsScopeChips, scriptsSearchIn, scriptsFolderRow, scriptsStatusChips);

      const scriptsList = h('div');
      const scriptsFootNote = h(
        'div',
        'usb-bind-foot-note',
        '支持切换全局 / 预设 / 角色卡脚本 · 点击任意脚本可展开查看与修改源码 · 右侧开关实时启停'
      );
      paneScripts.append(scriptsToolCard, scriptsList, scriptsFootNote);

      function toggleScriptEnabled(scriptId, nextEnabled, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) {
          toast('当前环境未检测到酒馆助手脚本管理 API', 'warning');
          return false;
        }
        let changedName = '';
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              trees.forEach((node) => {
                if (!node || typeof node !== 'object') return;
                if (node.type === 'script' && String(node.id || '') === String(scriptId)) {
                  if (isSelfScriptItem(node) && !nextEnabled) return;
                  node.enabled = Boolean(nextEnabled);
                  changedName = node.name || '脚本';
                } else if (node.type === 'folder' && Array.isArray(node.scripts)) {
                  node.scripts.forEach((sc) => {
                    if (sc && sc.type === 'script' && String(sc.id || '') === String(scriptId)) {
                      if (isSelfScriptItem(sc) && !nextEnabled) return;
                      sc.enabled = Boolean(nextEnabled);
                      changedName = sc.name || '脚本';
                      if (nextEnabled && node.enabled === false) node.enabled = true;
                    }
                  });
                }
              });
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`切换脚本状态失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (changedName) {
          toast(`${nextEnabled ? '已开启' : '已关闭'}脚本「${changedName}」`, nextEnabled ? 'success' : 'info');
        }
        return true;
      }

      function toggleFolderEnabled(folderRawId, folderName, nextEnabled, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) {
          toast('当前环境未检测到酒馆助手脚本管理 API', 'warning');
          return false;
        }
        let blockedBySelf = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              trees.forEach((node) => {
                if (!node || node.type !== 'folder') return;
                const match = folderRawId ? String(node.id || '') === String(folderRawId) : String(node.name || '') === String(folderName);
                if (!match) return;
                const containsSelf = Array.isArray(node.scripts) && node.scripts.some((sc) => isSelfScriptItem(sc));
                if (containsSelf && !nextEnabled) {
                  blockedBySelf = true;
                  return;
                }
                node.enabled = Boolean(nextEnabled);
              });
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`切换文件夹状态失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (blockedBySelf) {
          toast('该文件夹包含当前侧边栏自身，已自动保护禁止关闭', 'warning');
          return false;
        }
        toast(`${nextEnabled ? '已开启' : '已关闭'}文件夹「${folderName}」`, nextEnabled ? 'success' : 'info');
        return true;
      }

      function saveScriptContent(scriptId, newName, newContent, scope = SSTATE.scriptsScope, opts = {}) {
        const notify = opts.silent ? () => {} : toast;
        if (!hasScriptApi('updateScriptTreesWith')) {
          notify('当前环境未检测到酒馆助手脚本管理 API', 'warning');
          return { ok: false, message: '未检测到酒馆助手脚本管理 API' };
        }
        const cleanName = String(newName || '').trim();
        if (!cleanName) {
          notify('脚本名称不能为空', 'warning');
          return { ok: false, message: '脚本名称不能为空' };
        }
        let found = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              trees.forEach((node) => {
                if (!node || typeof node !== 'object') return;
                if (node.type === 'script' && String(node.id || '') === String(scriptId)) {
                  node.name = cleanName;
                  node.content = String(newContent ?? '');
                  found = true;
                } else if (node.type === 'folder' && Array.isArray(node.scripts)) {
                  node.scripts.forEach((sc) => {
                    if (sc && sc.type === 'script' && String(sc.id || '') === String(scriptId)) {
                      sc.name = cleanName;
                      sc.content = String(newContent ?? '');
                      found = true;
                    }
                  });
                }
              });
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          const msg = `保存脚本失败：${err && err.message ? err.message : err}`;
          notify(msg, 'warning');
          return { ok: false, message: msg };
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (found) {
          delete SSTATE.scriptsDrafts[getDraftKey(scope, scriptId)];
          const msg = `已保存脚本「${cleanName}」`;
          notify(msg, 'success');
          return { ok: true, message: msg };
        }
        const msg = '未找到目标脚本，可能已被删除';
        notify(msg, 'warning');
        return { ok: false, message: msg };
      }

      function createScriptFolder(folderName, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) {
          toast('当前环境未检测到酒馆助手脚本管理 API', 'warning');
          return false;
        }
        const clean = String(folderName || '').trim();
        if (!clean) {
          toast('文件夹名称不能为空', 'warning');
          return false;
        }
        let dup = false;
        let newId = '';
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              const arr = Array.isArray(trees) ? trees : [];
              if (arr.some((n) => n && n.type === 'folder' && String(n.name || '').trim() === clean)) {
                dup = true;
                return arr;
              }
              newId = (win.crypto && typeof win.crypto.randomUUID === 'function')
                ? win.crypto.randomUUID()
                : `folder_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
              arr.push({
                type: 'folder',
                id: newId,
                name: clean,
                enabled: true,
                icon: '',
                color: '',
                scripts: [],
              });
              return arr;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`新建文件夹失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (dup) {
          toast(`文件夹「${clean}」已存在`, 'info');
          return false;
        }
        if (newId) SSTATE.scriptsExpandedFolders.add(getFolderExpandKey(scope, `folder:${newId}`));
        toast(`已新建文件夹「${clean}」（已同步酒馆助手）`, 'success');
        return true;
      }

      function renameScriptFolder(folderRawId, oldName, newName, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) return false;
        const clean = String(newName || '').trim();
        if (!clean) {
          toast('文件夹名称不能为空', 'warning');
          return false;
        }
        let changed = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              trees.forEach((node) => {
                if (!node || node.type !== 'folder') return;
                const match = folderRawId ? String(node.id || '') === String(folderRawId) : String(node.name || '') === String(oldName);
                if (match) {
                  node.name = clean;
                  changed = true;
                }
              });
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`重命名文件夹失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (changed) toast(`已将文件夹改名为「${clean}」`, 'success');
        return changed;
      }

      function deleteScriptFolder(folderRawId, folderName, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) return false;
        let movedCount = 0;
        let removed = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              const next = [];
              trees.forEach((node) => {
                if (node && node.type === 'folder') {
                  const match = folderRawId ? String(node.id || '') === String(folderRawId) : String(node.name || '') === String(folderName);
                  if (match) {
                    removed = true;
                    if (Array.isArray(node.scripts) && node.scripts.length) {
                      movedCount += node.scripts.length;
                      node.scripts.forEach((sc) => next.push(sc));
                    }
                    return;
                  }
                }
                next.push(node);
              });
              return next;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`删除文件夹失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        if (removed) {
          toast(
            movedCount > 0 ? `已删除文件夹「${folderName}」，内含 ${movedCount} 个脚本已移回根目录` : `已删除空文件夹「${folderName}」`,
            'info'
          );
        }
        return removed;
      }

      function moveScriptInTree(scriptId, opts = {}, scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) return false;
        const {
          targetScriptId = '',
          position = 'after',
          targetFolderRawId = '',
          targetFolderName = '',
          toRoot = false,
        } = opts || {};
        const sid = String(scriptId || '');
        if (!sid || (targetScriptId && String(targetScriptId) === sid)) return false;

        let moved = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              let extracted = null;

              for (let i = 0; i < trees.length; i++) {
                const node = trees[i];
                if (!node || typeof node !== 'object') continue;
                if (node.type === 'script' && String(node.id || '') === sid) {
                  extracted = trees.splice(i, 1)[0];
                  break;
                }
                if (node.type === 'folder' && Array.isArray(node.scripts)) {
                  const subIdx = node.scripts.findIndex((sc) => sc && sc.type === 'script' && String(sc.id || '') === sid);
                  if (subIdx >= 0) {
                    extracted = node.scripts.splice(subIdx, 1)[0];
                    break;
                  }
                }
              }
              if (!extracted) return trees;

              const insertIntoArray = (arr, refId) => {
                if (refId) {
                  const idx = arr.findIndex((x) => x && x.type === 'script' && String(x.id || '') === String(refId));
                  if (idx >= 0) {
                    arr.splice(position === 'before' ? idx : idx + 1, 0, extracted);
                    return true;
                  }
                }
                arr.push(extracted);
                return true;
              };

              if (toRoot) {
                moved = insertIntoArray(trees, targetScriptId);
                return trees;
              }

              if (targetFolderRawId || targetFolderName) {
                const folderNode = trees.find((n) =>
                  n && n.type === 'folder' &&
                  (targetFolderRawId ? String(n.id || '') === String(targetFolderRawId) : String(n.name || '') === String(targetFolderName))
                );
                if (folderNode) {
                  if (!Array.isArray(folderNode.scripts)) folderNode.scripts = [];
                  moved = insertIntoArray(folderNode.scripts, targetScriptId);
                  return trees;
                }
              }

              if (targetScriptId) {
                const rootIdx = trees.findIndex((x) => x && x.type === 'script' && String(x.id || '') === String(targetScriptId));
                if (rootIdx >= 0) {
                  trees.splice(position === 'before' ? rootIdx : rootIdx + 1, 0, extracted);
                  moved = true;
                  return trees;
                }
                for (const n of trees) {
                  if (n && n.type === 'folder' && Array.isArray(n.scripts)) {
                    const subIdx = n.scripts.findIndex((x) => x && x.type === 'script' && String(x.id || '') === String(targetScriptId));
                    if (subIdx >= 0) {
                      n.scripts.splice(position === 'before' ? subIdx : subIdx + 1, 0, extracted);
                      moved = true;
                      return trees;
                    }
                  }
                }
              }

              trees.push(extracted);
              moved = true;
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`移动脚本失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        return moved;
      }

      function moveScriptFolderInTree(movingRawId, movingName, targetRawId, targetName, position = 'before', scope = SSTATE.scriptsScope) {
        if (!hasScriptApi('updateScriptTreesWith')) return false;
        const isMatch = (node, rawId, name) =>
          node && node.type === 'folder' &&
          (rawId ? String(node.id || '') === String(rawId) : String(node.name || '') === String(name));

        let moved = false;
        setSyncingThemeScripts(true);
        try {
          callScriptApi(
            'updateScriptTreesWith',
            (trees) => {
              if (!Array.isArray(trees)) return trees;
              const mIdx = trees.findIndex((n) => isMatch(n, movingRawId, movingName));
              const tIdxOrig = trees.findIndex((n) => isMatch(n, targetRawId, targetName));
              if (mIdx < 0 || tIdxOrig < 0 || mIdx === tIdxOrig) return trees;
              let insertIdx = mIdx < tIdxOrig ? tIdxOrig - 1 : tIdxOrig;
              if (position === 'after') insertIdx += 1;
              if (insertIdx === mIdx) return trees;
              const [folderNode] = trees.splice(mIdx, 1);
              trees.splice(insertIdx, 0, folderNode);
              moved = true;
              return trees;
            },
            { type: scope }
          );
        } catch (err) {
          toast(`移动文件夹失败：${err && err.message ? err.message : err}`, 'warning');
          return false;
        } finally {
          win.setTimeout(() => { setSyncingThemeScripts(false); }, 160);
        }
        return moved;
      }

      function openScriptFoldersManagerPopup() {
        const activeScope = SSTATE.scriptsScope;
        const scopeMeta = getScopeMeta(activeScope);
        const titleEl = h('div', 'dlb-pop-title', `管理${scopeMeta.fullLabel}文件夹（同步酒馆助手）`);

        const addRow = h('div', 'usb-api-inline-row');
        const newIn = h('input', 'dlb-input');
        newIn.type = 'text';
        newIn.placeholder = '输入新文件夹名称…';
        newIn.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') addBtn.click();
        });
        const addBtn = h('button', 'dlb-btn is-sm is-primary', '+ 新建');
        addBtn.type = 'button';
        addRow.append(newIn, addBtn);

        const listWrap = h('div', 'usb-api-grp-mgr-list');
        let editingKey = '';

        const renderList = () => {
          listWrap.textContent = '';
          const cat = readScriptCatalog(activeScope, { includeSelf: true, includeEmptyFolders: true });
          if (cat.unavailableReason) {
            listWrap.append(h('div', 'dlb-empty', cat.unavailableReason));
            return;
          }
          const folders = cat.groups.filter((g) => g.isFolder);
          if (!folders.length) {
            listWrap.append(h('div', 'dlb-empty', '暂无文件夹，可在上方新建后把脚本移入'));
            return;
          }
          folders.forEach((f) => {
            const key = f.rawId || f.id;
            const row = h('div', 'usb-api-grp-mgr-row');

            if (editingKey === key) {
              const editIn = h('input', 'dlb-input');
              editIn.type = 'text';
              editIn.value = f.name;
              editIn.style.flex = '1 1 auto';
              editIn.style.minWidth = '0';
              editIn.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') saveBtn.click();
                if (e.key === 'Escape') { editingKey = ''; renderList(); }
              });
              const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存');
              saveBtn.type = 'button';
              saveBtn.addEventListener('click', () => {
                if (renameScriptFolder(f.rawId, f.name, editIn.value, activeScope)) {
                  editingKey = '';
                  renderList();
                  renderScriptsPage();
                }
              });
              const cancelBtn = h('button', 'dlb-btn is-sm', '取消');
              cancelBtn.type = 'button';
              cancelBtn.addEventListener('click', () => {
                editingKey = '';
                renderList();
              });
              row.append(editIn, saveBtn, cancelBtn);
              listWrap.append(row);
              return;
            }

            row.append(
              h('span', 'usb-api-grp-mgr-name', f.name),
              h('span', 'usb-api-grp-mgr-cnt', `${f.scripts.length} 项`)
            );
            const acts = h('div', 'usb-api-card-acts');
            const renBtn = h('button', 'dlb-btn is-sm', '改名');
            renBtn.type = 'button';
            renBtn.addEventListener('click', () => {
              editingKey = key;
              renderList();
            });
            const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
            delBtn.type = 'button';
            delBtn.addEventListener('click', () => {
              if (deleteScriptFolder(f.rawId, f.name, activeScope)) {
                renderList();
                renderScriptsPage();
              }
            });
            acts.append(renBtn, delBtn);
            row.append(acts);
            listWrap.append(row);
          });
        };

        addBtn.addEventListener('click', () => {
          if (createScriptFolder(newIn.value, activeScope)) {
            newIn.value = '';
            renderList();
            renderScriptsPage();
          }
        });

        renderList();

        const btnRow = h('div', 'dlb-pop-btns');
        const closeBtn = h('button', 'dlb-btn is-primary', '完成');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closePopup);
        btnRow.append(closeBtn);

        showPopup([titleEl, addRow, listWrap, btnRow]);
      }

      let fsUnlockTimer = null;
      let fsToastTimer = null;

      function closeLocalScriptFullscreen() {
        if (fsUnlockTimer) {
          win.clearTimeout(fsUnlockTimer);
          fsUnlockTimer = null;
        }
        if (fsToastTimer) {
          win.clearTimeout(fsToastTimer);
          fsToastTimer = null;
        }
        if (typeof closeScriptFullscreenEditor === 'function') {
          try { closeScriptFullscreenEditor(); } catch (_) {}
        }
        const existing = doc && doc.getElementById('usb-script-fs');
        if (existing) existing.remove();
        const existingBase = doc && doc.getElementById('usb-script-fs-base');
        if (existingBase) existingBase.remove();
      }

      function openScriptFullscreenEditor(sc, onSync) {
        blurActiveInput();
        closeLocalScriptFullscreen();

        const scope = sc.scope || SSTATE.scriptsScope;
        const draftKey = getDraftKey(scope, sc.id);
        let workingName = (SSTATE.scriptsDrafts[draftKey] && SSTATE.scriptsDrafts[draftKey].name) || sc.name;
        let workingContent = (SSTATE.scriptsDrafts[draftKey] && SSTATE.scriptsDrafts[draftKey].content !== undefined)
          ? SSTATE.scriptsDrafts[draftKey].content
          : sc.content;

        // 纯色垫底层：放在 #usb-script-fs 之前，仅防止“全透版”等透明美化透底；
        // 前景 #usb-script-fs 与内部控件完全沿用侧边栏主题与 Palette 调色。
        const base = h('div');
        base.id = 'usb-script-fs-base';
        base.style.position = 'fixed';
        base.style.inset = '0';
        base.style.pointerEvents = 'auto';

        const wrap = h('div');
        wrap.id = 'usb-script-fs';

        const head = h('div', 'dlb-fs-head');
        const titleEl = h('div', 'dlb-fs-title', `${workingName || sc.name} · 全屏编辑`);
        const stat = h('span', 'dlb-fs-tok');
        head.append(titleEl, stat);

        const ta = h('textarea', 'dlb-fs-ta');
        ta.spellcheck = false;
        ta.autocomplete = 'off';
        ta.autocorrect = 'off';
        ta.autocapitalize = 'off';
        ta.placeholder = '在此编辑脚本代码…';
        ta.value = workingContent || '';
        ta.readOnly = true;
        ta.setAttribute('inputmode', 'none');

        const foot = h('div', 'dlb-fs-foot');
        const backBtn = h('button', 'dlb-fs-btn', '返回侧边栏');
        backBtn.type = 'button';
        backBtn.addEventListener('click', () => {
          blurActiveInput();
          closeLocalScriptFullscreen();
        });

        const saveBtn = h('button', 'dlb-fs-btn is-primary', '保存修改');
        saveBtn.type = 'button';

        // 全屏内顶部/底部浮动通知条（防止侧边栏原生 toast 被全屏层遮挡）
        const fsNotice = h('div');
        fsNotice.style.position = 'absolute';
        fsNotice.style.left = '50%';
        fsNotice.style.bottom = '74px';
        fsNotice.style.transform = 'translateX(-50%) translateY(6px)';
        fsNotice.style.maxWidth = 'calc(100% - 36px)';
        fsNotice.style.padding = '8px 14px';
        fsNotice.style.borderRadius = '999px';
        fsNotice.style.fontSize = '12.5px';
        fsNotice.style.lineHeight = '1.35';
        fsNotice.style.whiteSpace = 'nowrap';
        fsNotice.style.overflow = 'hidden';
        fsNotice.style.textOverflow = 'ellipsis';
        fsNotice.style.pointerEvents = 'none';
        fsNotice.style.opacity = '0';
        fsNotice.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
        fsNotice.style.zIndex = '10';
        fsNotice.style.boxShadow = '0 4px 14px rgba(0, 0, 0, 0.22)';

        const showFsNotice = (msg, isError = false) => {
          if (fsToastTimer) {
            win.clearTimeout(fsToastTimer);
            fsToastTimer = null;
          }
          fsNotice.textContent = msg;
          fsNotice.style.background = isError ? 'rgba(185, 45, 45, 0.94)' : 'rgba(30, 30, 30, 0.90)';
          fsNotice.style.color = '#ffffff';
          fsNotice.style.opacity = '1';
          fsNotice.style.transform = 'translateX(-50%) translateY(0)';
          fsToastTimer = win.setTimeout(() => {
            fsToastTimer = null;
            fsNotice.style.opacity = '0';
            fsNotice.style.transform = 'translateX(-50%) translateY(6px)';
          }, 2000);
        };

        let justSaved = false;
        const updateFsDirtyState = () => {
          const isDirty = (workingName !== sc.name || workingContent !== sc.content);
          const lineCount = String(workingContent || '').split('\n').length;
          if (isDirty) {
            justSaved = false;
            stat.textContent = `${lineCount} 行 · 未保存`;
            saveBtn.textContent = '保存修改';
            saveBtn.disabled = false;
          } else {
            stat.textContent = `${lineCount} 行`;
            saveBtn.textContent = justSaved ? '✓ 已保存' : '保存修改';
            saveBtn.disabled = true;
          }
        };

        let isOpeningLocked = true;
        ta.addEventListener('focus', () => {
          if (isOpeningLocked) {
            ta.blur();
          }
        });
        ta.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Escape') closeLocalScriptFullscreen();
        });
        ta.addEventListener('input', () => {
          workingContent = ta.value;
          if (workingName === sc.name && workingContent === sc.content) {
            delete SSTATE.scriptsDrafts[draftKey];
          } else {
            SSTATE.scriptsDrafts[draftKey] = { name: workingName, content: workingContent };
          }
          updateFsDirtyState();
          if (typeof onSync === 'function') onSync(workingContent);
        });

        saveBtn.addEventListener('click', () => {
          blurActiveInput();
          const res = saveScriptContent(sc.id, workingName, workingContent, scope, { silent: true });
          if (res.ok) {
            sc.name = String(workingName || '').trim() || sc.name;
            sc.content = String(workingContent ?? '');
            workingName = sc.name;
            workingContent = sc.content;
            justSaved = true;
            titleEl.textContent = `${sc.name} · 全屏编辑`;
            updateFsDirtyState();
            if (typeof onSync === 'function') onSync(sc.content, true);
            renderScriptsPage();
            showFsNotice(`✓ ${res.message}`, false);
          } else {
            showFsNotice(res.message || '保存失败', true);
          }
        });

        updateFsDirtyState();
        foot.append(backBtn, saveBtn);

        wrap.append(head, ta, foot, fsNotice);
        doc.body.append(base, wrap);

        // 同步垫底层层级与主题实色，使其紧贴在 #usb-script-fs 下方
        try {
          const fsCs = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(wrap) : null;
          const fsZ = fsCs && fsCs.zIndex && fsCs.zIndex !== 'auto' ? fsCs.zIndex : '2147483600';
          base.style.zIndex = fsZ;
        } catch (_) {
          base.style.zIndex = '2147483600';
        }
        base.style.background = resolveFsBackdropColor(wrap);

        blurActiveInput();
        fsUnlockTimer = win.setTimeout(() => {
          fsUnlockTimer = null;
          isOpeningLocked = false;
          ta.readOnly = false;
          ta.removeAttribute('inputmode');
        }, 380);
      }

      function buildScriptEditorEl(sc, grp, ctx) {
        const { activeScope, scopeMeta, folderOptionsForSelect, folderGroupsAll, metaEl } = ctx;
        const draftKey = getDraftKey(activeScope, sc.id);
        const draft = SSTATE.scriptsDrafts[draftKey];
        const isDirty = Boolean(draft && (draft.name !== sc.name || draft.content !== sc.content));
        const curDraft = draft || { name: sc.name, content: sc.content };

        const editor = h('div', 'usb-sc-editor');

        const nameLbl = h('div', 'dlb-lore-lbl');
        const nameRightSpan = isDirty
          ? h('span', 'usb-sc-dirty-tag', '未保存')
          : h('span', null, `${curDraft.content.length} 字符`);
        nameLbl.append(h('span', null, '脚本名称'), nameRightSpan);

        const nameIn = h('input', 'dlb-input');
        nameIn.type = 'text';
        nameIn.value = curDraft.name;
        nameIn.addEventListener('keydown', (e) => e.stopPropagation());

        const fFolder = h('div', 'dlb-lore-field');
        fFolder.append(h('div', 'dlb-lore-lbl', '所属文件夹（同步酒馆助手）'));
        const curFolderVal = grp.isFolder ? (grp.rawId || grp.id) : '__root__';
        const folderSel = createCustomSelect({
          options: folderOptionsForSelect,
          value: curFolderVal,
          searchable: folderOptionsForSelect.length > 8,
          onChange: (picked) => {
            if (picked === curFolderVal) return;
            if (picked === '__root__') {
              if (moveScriptInTree(sc.id, { toRoot: true }, activeScope)) {
                toast(`已将「${sc.name}」移至${scopeMeta.rootLabel}`, 'success');
                renderScriptsPage();
              }
            } else {
              const targetF = folderGroupsAll.find((fg) => (fg.rawId || fg.id) === picked);
              if (targetF && moveScriptInTree(sc.id, { targetFolderRawId: targetF.rawId, targetFolderName: targetF.name }, activeScope)) {
                SSTATE.scriptsExpandedFolders.add(getFolderExpandKey(activeScope, targetF.id));
                toast(`已将「${sc.name}」移入文件夹「${targetF.name}」`, 'success');
                renderScriptsPage();
              }
            }
          },
        });
        fFolder.append(folderSel.el);

        const codeLbl = h('div', 'dlb-lore-lbl');
        const lineSpan = h('span', null, `脚本代码 · ${String(curDraft.content || '').split('\n').length} 行`);
        const fsBtn = h('button', 'dlb-text-rst');
        fsBtn.type = 'button';
        fsBtn.innerHTML = `${ICONS.expand} 全屏编辑`;
        codeLbl.append(lineSpan, fsBtn);

        const codeTa = h('textarea', 'usb-sc-code-ta');
        codeTa.spellcheck = false;
        codeTa.value = curDraft.content;
        codeTa.placeholder = '输入 JavaScript 脚本内容…';
        codeTa.addEventListener('keydown', (e) => e.stopPropagation());

        const refreshDirtyUi = () => {
          const dirty = Boolean(SSTATE.scriptsDrafts[draftKey]);
          lineSpan.textContent = `脚本代码 · ${codeTa.value.split('\n').length} 行`;
          saveBtn.disabled = !dirty;
          rstBtn.disabled = !dirty;
          if (dirty) {
            nameRightSpan.className = 'usb-sc-dirty-tag';
            nameRightSpan.textContent = '未保存';
          } else {
            nameRightSpan.className = '';
            nameRightSpan.textContent = `${codeTa.value.length} 字符`;
          }
          if (metaEl) {
            const lineCnt = sc.content ? sc.content.split('\n').length : 0;
            const parts = [];
            if (sc.isSelf) parts.push('当前侧边栏 · 受保护');
            else if (!grp.folderEnabled && sc.enabled) parts.push('所属文件夹未启用');
            else parts.push(sc.effectiveEnabled ? '运行中' : '未运行');
            parts.push(`${lineCnt} 行`);
            if (dirty) parts.push('有未保存修改');
            metaEl.textContent = parts.join(' · ');
          }
        };

        const syncDraft = () => {
          const d = { name: nameIn.value, content: codeTa.value };
          if (d.name === sc.name && d.content === sc.content) delete SSTATE.scriptsDrafts[draftKey];
          else SSTATE.scriptsDrafts[draftKey] = d;
          refreshDirtyUi();
        };
        nameIn.addEventListener('input', syncDraft);
        codeTa.addEventListener('input', syncDraft);

        fsBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          blurActiveInput();
          if (nameIn.value !== sc.name || codeTa.value !== sc.content) {
            SSTATE.scriptsDrafts[draftKey] = { name: nameIn.value, content: codeTa.value };
          }
          openScriptFullscreenEditor(sc, (newCode, wasSaved) => {
            codeTa.value = newCode;
            if (wasSaved) {
              nameIn.value = sc.name;
              delete SSTATE.scriptsDrafts[draftKey];
              refreshDirtyUi();
            } else {
              syncDraft();
            }
          });
        });

        const actRow = h('div', 'dlb-btn-row');
        const rstBtn = h('button', 'dlb-btn is-sm', '还原');
        rstBtn.type = 'button';
        rstBtn.disabled = !isDirty;
        rstBtn.addEventListener('click', () => {
          delete SSTATE.scriptsDrafts[draftKey];
          nameIn.value = sc.name;
          codeTa.value = sc.content;
          refreshDirtyUi();
          toast('已放弃未保存修改', 'info');
        });

        const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存修改');
        saveBtn.type = 'button';
        saveBtn.disabled = !isDirty;
        saveBtn.addEventListener('click', () => {
          const res = saveScriptContent(sc.id, nameIn.value, codeTa.value, activeScope);
          if (res.ok) {
            renderScriptsPage();
          }
        });
        actRow.append(rstBtn, saveBtn);

        editor.append(nameLbl, nameIn, fFolder, codeLbl, codeTa, actRow);
        return editor;
      }

      function toggleScriptExpandInPlace(itemEl, sc, grp, ctx) {
        const alreadyExpanded = itemEl.classList.contains('is-expanded');

        const prevExpanded = scriptsList.querySelectorAll('.usb-sc-item.is-expanded');
        prevExpanded.forEach((el) => {
          el.classList.remove('is-expanded');
          const oldEd = el.querySelector('.usb-sc-editor');
          if (oldEd) oldEd.remove();
        });

        if (alreadyExpanded) {
          SSTATE.scriptsExpandedId = '';
          return;
        }

        SSTATE.scriptsExpandedId = sc.id;
        itemEl.classList.add('is-expanded');
        itemEl.append(buildScriptEditorEl(sc, grp, ctx));
      }

      function renderScriptsPage() {
        if (!scriptsList) return;
        const activeScope = SSTATE.scriptsScope;
        const scopeMeta = getScopeMeta(activeScope);

        if (scriptsSortBtn) {
          scriptsSortBtn.classList.toggle('is-active', Boolean(SSTATE.scriptsSortMode));
          scriptsSortBtn.textContent = SSTATE.scriptsSortMode ? '完成排序' : '排序';
        }

        const catalogsByScope = {};
        SCRIPT_SCOPES.forEach((s) => {
          catalogsByScope[s.id] = readScriptCatalog(s.id, { includeSelf: true, includeEmptyFolders: true });
        });

        const catalog = catalogsByScope[activeScope];
        const anyAvailable = SCRIPT_SCOPES.some((s) => catalogsByScope[s.id].available);

        if (!anyAvailable) {
          if (scriptsSummary) scriptsSummary.textContent = '未检测到酒馆助手脚本 API';
          if (scriptsScopeChips) scriptsScopeChips.textContent = '';
          if (scriptsFolderChips) scriptsFolderChips.textContent = '';
          if (scriptsStatusChips) scriptsStatusChips.textContent = '';
          scriptsList.textContent = '';
          scriptsList.append(
            h('div', 'dlb-empty', '未检测到酒馆助手脚本管理 API\n请确认已安装最新版酒馆助手 (JS-Slash-Runner)')
          );
          return;
        }

        if (scriptsScopeChips) {
          scriptsScopeChips.textContent = '';
          SCRIPT_SCOPES.forEach((scMeta) => {
            const c = catalogsByScope[scMeta.id];
            const cntText = (!c.available || c.unavailableReason) ? '-' : String(c.allScripts.length);
            const b = h(
              'button',
              'dlb-chip' + (activeScope === scMeta.id ? ' is-active' : ''),
              `${scMeta.label} (${cntText})`
            );
            b.type = 'button';
            b.addEventListener('click', () => {
              if (SSTATE.scriptsScope === scMeta.id) return;
              SSTATE.scriptsScope = scMeta.id;
              SSTATE.scriptsFolderFilter = 'ALL';
              SSTATE.scriptsExpandedId = '';
              closeAllStripPopovers('');
              renderScriptsPage();
            });
            scriptsScopeChips.append(b);
          });
        }

        if (!catalog.available || catalog.unavailableReason) {
          if (scriptsSummary) scriptsSummary.textContent = `${scopeMeta.fullLabel} · 暂不可用`;
          if (scriptsFolderChips) scriptsFolderChips.textContent = '';
          if (scriptsStatusChips) scriptsStatusChips.textContent = '';
          scriptsList.textContent = '';
          scriptsList.append(
            h('div', 'dlb-empty', catalog.unavailableReason || '当前环境不支持读取该分类脚本，请确认已更新酒馆助手 (JS-Slash-Runner)')
          );
          return;
        }

        const validGroupIds = new Set(catalog.groups.map((g) => g.id));
        if (SSTATE.scriptsFolderFilter !== 'ALL' && !validGroupIds.has(SSTATE.scriptsFolderFilter)) {
          SSTATE.scriptsFolderFilter = 'ALL';
        }

        const totalAll = catalog.allScripts.length;
        const enabledAll = catalog.allScripts.filter((s) => s.effectiveEnabled).length;
        if (scriptsSummary) {
          scriptsSummary.textContent = `共 ${totalAll} 个${scopeMeta.fullLabel} · 运行中 ${enabledAll} / 未运行 ${totalAll - enabledAll}`;
        }

        if (scriptsFolderChips) {
          scriptsFolderChips.textContent = '';
          const popItems = [{ key: 'ALL', label: '全部分组', badge: String(totalAll) }];
          const addFChip = (label, key) => {
            const b = h('button', 'dlb-chip' + (SSTATE.scriptsFolderFilter === key ? ' is-active' : ''), label);
            b.type = 'button';
            b.addEventListener('click', () => {
              SSTATE.scriptsFolderFilter = key;
              closeAllStripPopovers('');
              renderScriptsPage();
            });
            scriptsFolderChips.append(b);
          };
          addFChip(`全部分组 (${totalAll})`, 'ALL');
          catalog.groups.forEach((g) => {
            const name = g.isFolder ? g.name : '根目录';
            popItems.push({ key: g.id, label: name, badge: String(g.scripts.length) });
            addFChip(`${name} (${g.scripts.length})`, g.id);
          });
          populateStripPopover(scriptsFolderPopover, popItems, SSTATE.scriptsFolderFilter, (pickedKey) => {
            SSTATE.scriptsFolderFilter = pickedKey;
            renderScriptsPage();
          });
        }

        const scopeScripts = SSTATE.scriptsFolderFilter === 'ALL'
          ? catalog.allScripts
          : (catalog.groups.find((g) => g.id === SSTATE.scriptsFolderFilter)?.scripts || []);

        if (scriptsStatusChips) {
          const sTotal = scopeScripts.length;
          const sOn = scopeScripts.filter((s) => s.effectiveEnabled).length;
          const sOff = sTotal - sOn;
          scriptsStatusChips.textContent = '';
          [
            { id: 'all', label: `全部 (${sTotal})` },
            { id: 'enabled', label: `运行中 (${sOn})` },
            { id: 'disabled', label: `未运行 (${sOff})` },
          ].forEach((st) => {
            const b = h('button', 'dlb-chip' + (SSTATE.scriptsStatusFilter === st.id ? ' is-active' : ''), st.label);
            b.type = 'button';
            b.addEventListener('click', () => {
              SSTATE.scriptsStatusFilter = st.id;
              renderScriptsPage();
            });
            scriptsStatusChips.append(b);
          });
        }

        const kw = String(SSTATE.scriptsSearch || '').trim().toLowerCase();
        const visibleGroups = SSTATE.scriptsFolderFilter === 'ALL'
          ? catalog.groups
          : catalog.groups.filter((g) => g.id === SSTATE.scriptsFolderFilter);

        scriptsList.textContent = '';
        const frag = doc.createDocumentFragment();
        if (SSTATE.scriptsSortMode) {
          frag.append(
            h('div', 'usb-pr-sort-hint', '排序模式：拖动文件夹或脚本左侧 ≡ 手柄（支持文件夹间排序与跨文件夹拖放）或点 ↑↓ 调序，实时同步酒馆助手')
          );
        }

        const folderGroupsAll = catalog.groups.filter((g) => g.isFolder);
        const folderOptionsForSelect = [
          { value: '__root__', label: scopeMeta.rootLabel },
          ...folderGroupsAll.map((fg) => ({ value: fg.rawId || fg.id, label: fg.name })),
        ];
        const groupById = new Map(catalog.groups.map((g) => [g.id, g]));

        const scriptNameById = new Map(catalog.allScripts.map((s) => [s.id, s.name]));
        const startScriptItemDrag = (ev, movingScriptId, itemEl) => {
          startListDragSession({
            ev,
            containerEl: scriptsList,
            itemEl,
            ghostText: scriptNameById.get(movingScriptId) || '拖动脚本',
            itemSelector: '.usb-sc-item[data-sc-id]',
            headerSelector: '.usb-bind-group-hdr[data-sc-grp-id]',
            onDrop: ({ el, type, pos }) => {
              if (type === 'header') {
                const gId = el.getAttribute('data-sc-grp-id') || '';
                const grp = groupById.get(gId);
                if (!grp) return false;
                const ok = moveScriptInTree(
                  movingScriptId,
                  grp.isFolder
                    ? { targetFolderRawId: grp.rawId, targetFolderName: grp.name }
                    : { toRoot: true },
                  activeScope
                );
                if (ok) {
                  SSTATE.scriptsExpandedFolders.add(getFolderExpandKey(activeScope, grp.id));
                  renderScriptsPage();
                  toast(`已移入「${grp.name}」`, 'success');
                  return true;
                }
                return false;
              }
              const targetId = el.getAttribute('data-sc-id') || '';
              const targetGrpId = el.getAttribute('data-sc-grp-id') || '';
              const grp = groupById.get(targetGrpId);
              if (!targetId || targetId === movingScriptId) return false;
              const ok = moveScriptInTree(
                movingScriptId,
                {
                  targetScriptId: targetId,
                  position: pos,
                  targetFolderRawId: grp && grp.isFolder ? grp.rawId : '',
                  targetFolderName: grp && grp.isFolder ? grp.name : '',
                  toRoot: Boolean(grp && !grp.isFolder),
                },
                activeScope
              );
              if (ok) {
                if (grp) SSTATE.scriptsExpandedFolders.add(getFolderExpandKey(activeScope, grp.id));
                renderScriptsPage();
                toast('已更新脚本顺序（已同步酒馆助手）', 'success');
                return true;
              }
              return false;
            },
          });
        };

        let shownCount = 0;

        visibleGroups.forEach((grp) => {
          const filtered = grp.scripts.filter((sc) => {
            if (SSTATE.scriptsStatusFilter === 'enabled' && !sc.effectiveEnabled) return false;
            if (SSTATE.scriptsStatusFilter === 'disabled' && sc.effectiveEnabled) return false;
            if (!kw) return true;
            return sc.name.toLowerCase().includes(kw) || grp.name.toLowerCase().includes(kw);
          });
          const showEmptyFolder = grp.isFolder && !kw && SSTATE.scriptsStatusFilter === 'all' && grp.scripts.length === 0;
          if (!filtered.length && !showEmptyFolder) return;
          shownCount += filtered.length || (showEmptyFolder ? 1 : 0);

          const hasAnyFolders = catalog.groups.some((g) => g.isFolder);
          const hasExpandedChild = filtered.some((sc) => sc.id === SSTATE.scriptsExpandedId);
          const expandKey = getFolderExpandKey(activeScope, grp.id);
          const isCol = hasAnyFolders && !kw && SSTATE.scriptsFolderFilter === 'ALL' && !hasExpandedChild && !SSTATE.scriptsExpandedFolders.has(expandKey);
          const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
          if (grp.isFolder) box.setAttribute('data-sc-folder-box', grp.id);
          const hdr = h('div', 'usb-bind-group-hdr');
          hdr.setAttribute('data-sc-grp-id', grp.id);
          const hdrL = h('div', 'usb-bind-group-hdr-l');

          const visibleFolders = visibleGroups.filter((g) => g.isFolder);
          const fOrderIdx = grp.isFolder ? visibleFolders.findIndex((g) => g.id === grp.id) : -1;

          if (SSTATE.scriptsSortMode && grp.isFolder && visibleFolders.length > 1) {
            const fHandle = h('span', 'usb-pr-drag-handle', '≡');
            fHandle.title = '按住拖动调整文件夹顺序';
            fHandle.addEventListener('click', (e) => e.stopPropagation());
            fHandle.addEventListener('pointerdown', (e) => {
              startListDragSession({
                ev: e,
                containerEl: scriptsList,
                itemEl: box,
                ghostText: `文件夹：${grp.name}`,
                itemSelector: '.usb-bind-group[data-sc-folder-box]',
                onDrop: ({ el, pos }) => {
                  const tId = el.getAttribute('data-sc-folder-box') || '';
                  const tGrp = groupById.get(tId);
                  if (!tGrp || !tGrp.isFolder || tGrp.id === grp.id) return false;
                  if (moveScriptFolderInTree(grp.rawId, grp.name, tGrp.rawId, tGrp.name, pos, activeScope)) {
                    renderScriptsPage();
                    toast('已更新文件夹顺序（已同步酒馆助手）', 'success');
                    return true;
                  }
                  return false;
                },
              });
            });
            hdrL.append(fHandle);
          }

          hdrL.append(h('span', 'usb-bind-group-hdr-name', grp.name));

          const hdrR = h('div', 'usb-bind-group-hdr-r');
          hdrR.append(h('span', null, `${filtered.length} 项`));
          if (SSTATE.scriptsSortMode && grp.isFolder && visibleFolders.length > 1) {
            const mvWrap = h('div', 'usb-pr-move-btns');
            const upBtn = h('button', 'usb-pr-move-btn', '↑');
            upBtn.type = 'button';
            upBtn.title = '文件夹上移';
            upBtn.disabled = fOrderIdx <= 0;
            upBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (fOrderIdx <= 0) return;
              const prevF = visibleFolders[fOrderIdx - 1];
              if (moveScriptFolderInTree(grp.rawId, grp.name, prevF.rawId, prevF.name, 'before', activeScope)) {
                renderScriptsPage();
              }
            });
            const dnBtn = h('button', 'usb-pr-move-btn', '↓');
            dnBtn.type = 'button';
            dnBtn.title = '文件夹下移';
            dnBtn.disabled = fOrderIdx < 0 || fOrderIdx >= visibleFolders.length - 1;
            dnBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (fOrderIdx < 0 || fOrderIdx >= visibleFolders.length - 1) return;
              const nextF = visibleFolders[fOrderIdx + 1];
              if (moveScriptFolderInTree(grp.rawId, grp.name, nextF.rawId, nextF.name, 'after', activeScope)) {
                renderScriptsPage();
              }
            });
            mvWrap.append(upBtn, dnBtn);
            hdrR.append(mvWrap);
          } else if (grp.isFolder) {
            const fSw = h('input', 'dlb-switch');
            fSw.type = 'checkbox';
            fSw.checked = Boolean(grp.folderEnabled);
            fSw.style.transform = 'scale(0.8)';
            fSw.title = grp.hasSelf ? '包含当前侧边栏（关闭受保护）' : (grp.folderEnabled ? '点击关闭整个文件夹' : '点击开启整个文件夹');
            fSw.addEventListener('click', (e) => e.stopPropagation());
            fSw.addEventListener('change', () => {
              if (!toggleFolderEnabled(grp.rawId, grp.name, fSw.checked, activeScope)) {
                fSw.checked = Boolean(grp.folderEnabled);
                return;
              }
              renderScriptsPage();
            });
            hdrR.append(fSw);
          }
          hdr.append(hdrL, hdrR);
          hdr.addEventListener('click', () => {
            const nowCol = box.classList.toggle('is-collapsed');
            if (nowCol) SSTATE.scriptsExpandedFolders.delete(expandKey);
            else SSTATE.scriptsExpandedFolders.add(expandKey);
          });

          const body = h('div', 'usb-bind-group-body');
          if (showEmptyFolder) {
            const emptyRow = h('div', 'dlb-empty', SSTATE.scriptsSortMode ? '空文件夹 · 可将脚本拖到上方标题移入' : '空文件夹 · 点开任意脚本可将其移入此文件夹');
            emptyRow.style.padding = '10px 8px';
            body.append(emptyRow);
          }
          filtered.forEach((sc, idxInGrp) => {
            const isExp = !SSTATE.scriptsSortMode && SSTATE.scriptsExpandedId === sc.id;
            const draftKey = getDraftKey(activeScope, sc.id);
            const draft = SSTATE.scriptsDrafts[draftKey];
            const isDirty = Boolean(draft && (draft.name !== sc.name || draft.content !== sc.content));
            const itemEl = h(
              'div',
              'usb-sc-item' + (sc.effectiveEnabled ? '' : ' is-disabled') + (isExp ? ' is-expanded' : '')
            );
            itemEl.setAttribute('data-sc-id', sc.id);
            itemEl.setAttribute('data-sc-grp-id', grp.id);

            const row = h('div', 'usb-sc-row');
            const headL = h('div', 'usb-pr-head-l');
            if (SSTATE.scriptsSortMode) {
              const handle = h('span', 'usb-pr-drag-handle', '≡');
              handle.title = '按住拖动调整顺序或移入文件夹';
              handle.addEventListener('pointerdown', (e) => startScriptItemDrag(e, sc.id, itemEl));
              headL.append(handle);
            }

            const info = h('div', 'usb-bind-info');
            const nameEl = h('div', 'usb-bind-name', sc.name);
            const lineCnt = sc.content ? sc.content.split('\n').length : 0;
            const metaParts = [];
            if (sc.isSelf) metaParts.push('当前侧边栏 · 受保护');
            else if (!grp.folderEnabled && sc.enabled) metaParts.push('所属文件夹未启用');
            else metaParts.push(sc.effectiveEnabled ? '运行中' : '未运行');
            metaParts.push(`${lineCnt} 行`);
            if (isDirty) metaParts.push('有未保存修改');
            const metaEl = h('div', 'usb-bind-meta', metaParts.join(' · '));
            info.append(nameEl, metaEl);
            headL.append(info);

            const right = h('div', 'usb-sc-right');
            if (SSTATE.scriptsSortMode) {
              const mvWrap = h('div', 'usb-pr-move-btns');
              const upBtn = h('button', 'usb-pr-move-btn', '↑');
              upBtn.type = 'button';
              upBtn.title = '上移一位';
              upBtn.disabled = idxInGrp <= 0;
              upBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (idxInGrp <= 0) return;
                const prevSc = filtered[idxInGrp - 1];
                if (moveScriptInTree(sc.id, {
                  targetScriptId: prevSc.id,
                  position: 'before',
                  targetFolderRawId: grp.isFolder ? grp.rawId : '',
                  targetFolderName: grp.isFolder ? grp.name : '',
                  toRoot: !grp.isFolder,
                }, activeScope)) {
                  renderScriptsPage();
                }
              });
              const dnBtn = h('button', 'usb-pr-move-btn', '↓');
              dnBtn.type = 'button';
              dnBtn.title = '下移一位';
              dnBtn.disabled = idxInGrp >= filtered.length - 1;
              dnBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (idxInGrp >= filtered.length - 1) return;
                const nextSc = filtered[idxInGrp + 1];
                if (moveScriptInTree(sc.id, {
                  targetScriptId: nextSc.id,
                  position: 'after',
                  targetFolderRawId: grp.isFolder ? grp.rawId : '',
                  targetFolderName: grp.isFolder ? grp.name : '',
                  toRoot: !grp.isFolder,
                }, activeScope)) {
                  renderScriptsPage();
                }
              });
              mvWrap.append(upBtn, dnBtn);
              right.append(mvWrap);
            } else {
              const sw = h('input', 'dlb-switch');
              sw.type = 'checkbox';
              sw.checked = Boolean(sc.enabled);
              sw.style.transform = 'scale(0.84)';
              if (sc.isSelf) {
                sw.disabled = true;
                sw.title = '当前侧边栏自身已受保护，不可在此关闭';
              } else {
                sw.title = sc.enabled ? '点击关闭脚本' : '点击开启脚本';
              }
              sw.addEventListener('click', (e) => e.stopPropagation());
              sw.addEventListener('change', () => {
                toggleScriptEnabled(sc.id, sw.checked, activeScope);
                renderScriptsPage();
              });
              right.append(sw);
            }
            row.append(headL, right);

            const editorCtx = {
              activeScope,
              scopeMeta,
              folderOptionsForSelect,
              folderGroupsAll,
              metaEl,
            };

            if (!SSTATE.scriptsSortMode) {
              row.addEventListener('click', () => {
                toggleScriptExpandInPlace(itemEl, sc, grp, editorCtx);
              });
            }

            itemEl.append(row);

            if (isExp) {
              itemEl.append(buildScriptEditorEl(sc, grp, editorCtx));
            }

            body.append(itemEl);
          });

          box.append(hdr, body);
          frag.append(box);
        });

        if (!shownCount) {
          const emptyMsg = kw
            ? `没有找到包含「${SSTATE.scriptsSearch.trim()}」的脚本`
            : (totalAll === 0 ? scopeMeta.emptyText : '当前筛选下没有脚本');
          scriptsList.append(h('div', 'dlb-empty', emptyMsg));
          return;
        }

        scriptsList.append(frag);
      }

      if (typeof registerStripPopover === 'function') {
        registerStripPopover('scriptsFolders', scriptsFolderMenuBtn, scriptsFolderPopover);
      }

      return {
        pane: paneScripts,
        onShow() {
          renderScriptsPage();
        },
        onRefresh() {
          renderScriptsPage();
          toast(`已刷新${getScopeMeta(SSTATE.scriptsScope).fullLabel}列表`, 'info');
        },
        onThemeChanged() {
          syncFsBackdropColor();
          renderScriptsPage();
        },
        onDrawerClose() {
          closeLocalScriptFullscreen();
        },
        dispose() {
          closeLocalScriptFullscreen();
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('scriptsFolders', null, null);
          }
        },
      };
    },
  });
})();