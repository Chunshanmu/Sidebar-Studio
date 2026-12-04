// SidebarStudio 扩展模块 · 美化绑定 (Bind)
// 上传至 GitHub 仓库 modules/bind.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'bind',
    tabId: 'bind',
    label: 'Bind',
    zhLabel: '美化绑定',
    version: '1.1',
    mount(api) {
      const {
        h, doc, toast, ICONS, MENU_BARS_ICON, VERSION, drawer,
        downloadJsonFile, closeAllStripPopovers, toggleStripPopover,
        populateStripPopover, registerStripPopover,
        getThemeBindings, normalizeThemeBindings, persistThemeBindings,
        pruneStaleThemeBindings, syncBoundScriptsForTheme,
        getInstalledThemeNames, getRawCurrentThemeName, switchSillyTavernTheme,
        readGlobalScriptCatalog,
      } = api;

      const BSTATE = {
        bindSelectedTheme: '',
        bindScriptSearch: '',
        bindScriptFilter: 'all',
        bindFolderFilter: 'all',
        bindExpandedFolders: new Set(),
        bindThemeDropOpen: false,
        bindThemeSearch: '',
        bindThemeDropFilter: 'all',
      };

      const paneBind = h('div', 'dlb-pane');

      const bindTopCard = h('div', 'dlb-card usb-bind-top');
      const bindCurRow = h('div', 'usb-bind-cur-row');
      const bindCurThemeName = h('span', 'usb-bind-cur-name', '读取当前美化中…');
      const bindCurThemeBadge = h('span', 'dlb-pill', '未绑定脚本');
      bindCurRow.append(bindCurThemeName, bindCurThemeBadge);

      const bindAutoRow = h('div', 'usb-bind-compact-sw');
      const bindAutoLbl = h('span', 'usb-bind-compact-lbl', '切美化时自动启停绑定脚本');
      bindAutoLbl.title = '仅控制已参与绑定的脚本，不干扰其他常驻公共脚本';
      const bindAutoSyncCk = h('input', 'dlb-switch');
      bindAutoSyncCk.type = 'checkbox';
      bindAutoSyncCk.style.transform = 'scale(0.84)';
      bindAutoSyncCk.checked = Boolean(getThemeBindings().autoSync);
      bindAutoSyncCk.addEventListener('change', async () => {
        getThemeBindings().autoSync = bindAutoSyncCk.checked;
        await persistThemeBindings();
        toast(getThemeBindings().autoSync ? '已开启切换美化自动联动脚本' : '已暂停自动联动脚本', 'info');
      });
      bindAutoRow.append(bindAutoLbl, bindAutoSyncCk);

      const bindUnboundRow = h('div', 'usb-bind-compact-sw');
      const bindUnboundLbl = h('span', 'usb-bind-compact-lbl', '未绑定美化时关闭其他美化脚本');
      bindUnboundLbl.title = '防止上一个美化的专属功能脚本继续残留运行';
      const bindDisableUnboundCk = h('input', 'dlb-switch');
      bindDisableUnboundCk.type = 'checkbox';
      bindDisableUnboundCk.style.transform = 'scale(0.84)';
      bindDisableUnboundCk.checked = Boolean(getThemeBindings().disableOnUnbound);
      bindDisableUnboundCk.addEventListener('change', async () => {
        getThemeBindings().disableOnUnbound = bindDisableUnboundCk.checked;
        await persistThemeBindings();
      });
      bindUnboundRow.append(bindUnboundLbl, bindDisableUnboundCk);

      const bindTopBtns = h('div', 'dlb-btn-row');
      const bindSyncNowBtn = h('button', 'dlb-btn is-sm is-primary');
      bindSyncNowBtn.type = 'button';
      bindSyncNowBtn.innerHTML = `${ICONS.refresh}<span>立即同步</span>`;
      bindSyncNowBtn.addEventListener('click', () => {
        syncBoundScriptsForTheme(getRawCurrentThemeName(), { silent: false, force: true });
        renderBindPage();
      });

      const bindImpBtn = h('button', 'dlb-btn is-sm', '导入');
      bindImpBtn.type = 'button';
      bindImpBtn.style.flex = '0 0 auto';
      bindImpBtn.title = '导入主题-脚本绑定配置 (.json)';
      bindImpBtn.addEventListener('click', () => {
        fileBindJsonInput.value = '';
        fileBindJsonInput.click();
      });

      const bindExpBtn = h('button', 'dlb-btn is-sm', '导出');
      bindExpBtn.type = 'button';
      bindExpBtn.style.flex = '0 0 auto';
      bindExpBtn.title = '导出主题-脚本绑定配置 (.json)';
      bindExpBtn.addEventListener('click', () => {
        const count = Object.keys(getThemeBindings().map || {}).length;
        if (!count) {
          toast('暂无可导出的绑定配置', 'warning');
          return;
        }
        downloadJsonFile(
          {
            type: 'usb-theme-bindings-backup',
            version: VERSION,
            exportedAt: new Date().toISOString(),
            themeBindings: normalizeThemeBindings(getThemeBindings()),
          },
          `美化脚本绑定配置_${new Date().toISOString().slice(0, 10)}.json`
        );
        toast(`已导出 ${count} 个美化的脚本绑定配置`, 'success');
      });
      bindTopBtns.append(bindSyncNowBtn, bindImpBtn, bindExpBtn);
      bindTopCard.append(bindCurRow, bindAutoRow, bindUnboundRow, bindTopBtns);

      const bindThemeCard = h('div', 'dlb-card');
      const bindThemeHead = h('div', 'dlb-img-head');
      bindThemeHead.style.marginBottom = '7px';
      bindThemeHead.append(
        h('span', 'dlb-img-title', '选择美化主题'),
        h('span', 'dlb-pill', '可搜索 · 滑选')
      );

      const bindSelRow = h('div', 'usb-bind-sel-row');
      const bindPickerWrap = h('div', 'usb-bind-picker-wrap');
      const bindThemeTrigger = h('button', 'usb-bind-picker-trigger');
      bindThemeTrigger.type = 'button';
      const bindThemeTriggerLabel = h('span', 'usb-bind-picker-label', '选择美化主题…');
      bindThemeTrigger.append(bindThemeTriggerLabel, h('span', 'usb-bind-picker-caret', '▾'));
      bindThemeTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        setBindThemeDropOpen(!BSTATE.bindThemeDropOpen);
      });

      const bindThemeDropdown = h('div', 'usb-bind-dropdown');
      bindThemeDropdown.addEventListener('click', (e) => e.stopPropagation());
      const bindThemeDdFilterChips = h('div', 'dlb-chips');
      const bindThemeDdList = h('div', 'usb-bind-dd-list');
      const bindThemeDdSearchRow = h('div', 'usb-bind-dd-search-row');
      const bindThemeSearchIn = h('input', 'dlb-input');
      bindThemeSearchIn.type = 'search';
      bindThemeSearchIn.placeholder = '搜索美化名称…';
      bindThemeSearchIn.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') setBindThemeDropOpen(false);
      });
      bindThemeSearchIn.addEventListener('input', () => {
        BSTATE.bindThemeSearch = bindThemeSearchIn.value;
        renderBindThemeDropdownList();
      });
      bindThemeDdSearchRow.append(bindThemeSearchIn);
      bindThemeDropdown.append(bindThemeDdFilterChips, bindThemeDdSearchRow, bindThemeDdList);
      bindPickerWrap.append(bindThemeTrigger);

      const bindSwitchThemeBtn = h('button', 'dlb-btn is-sm is-primary', '切换美化');
      bindSwitchThemeBtn.type = 'button';
      bindSwitchThemeBtn.addEventListener('click', () => {
        if (!BSTATE.bindSelectedTheme) return;
        if (switchSillyTavernTheme(BSTATE.bindSelectedTheme)) {
          toast(`已切换美化「${BSTATE.bindSelectedTheme}」`, 'success');
        }
      });
      bindSelRow.append(bindPickerWrap, bindSwitchThemeBtn, bindThemeDropdown);

      const bindQuickRow = h('div', 'usb-hscroll-row');
      bindQuickRow.style.marginTop = '7px';
      const bindQuickMenuBtn = h('button', 'usb-hscroll-menu-btn');
      bindQuickMenuBtn.type = 'button';
      bindQuickMenuBtn.title = '展开已绑定美化列表';
      bindQuickMenuBtn.innerHTML = MENU_BARS_ICON;
      bindQuickMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setBindThemeDropOpen(false);
          toggleStripPopover('bindThemes');
      });
      const bindQuickThemes = h('div', 'usb-hscroll-strip');
      const bindQuickPopover = h('div', 'usb-strip-popover');
      bindQuickPopover.addEventListener('click', (e) => e.stopPropagation());
      bindQuickRow.append(bindQuickMenuBtn, bindQuickThemes, bindQuickPopover);
      bindThemeCard.append(bindThemeHead, bindSelRow, bindQuickRow);

      const bindScriptsCard = h('div', 'dlb-card');
      const bindScriptsHead = h('div', 'dlb-img-head');
      bindScriptsHead.style.marginBottom = '7px';
      const bindSelectedTitle = h('span', 'dlb-img-title', '绑定全局脚本');
      const bindClearOneBtn = h('button', 'dlb-text-rst usb-bind-head-nowrap', '清空绑定');
      bindClearOneBtn.type = 'button';
      bindClearOneBtn.addEventListener('click', async () => {
        const t = BSTATE.bindSelectedTheme;
        if (!t || !getThemeBindings().map[t]) return;
        delete getThemeBindings().map[t];
        await persistThemeBindings();
        if (t === getRawCurrentThemeName() && getThemeBindings().autoSync) {
          syncBoundScriptsForTheme(t, { silent: false, force: false });
        }
        renderBindPage();
        toast(`已清空「${t}」的脚本绑定`, 'info');
      });
      bindScriptsHead.append(bindSelectedTitle, bindClearOneBtn);

      const bindSearchIn = h('input', 'dlb-input');
      bindSearchIn.type = 'search';
      bindSearchIn.placeholder = '搜索全局脚本名称或文件夹…';
      bindSearchIn.style.marginBottom = '7px';
      bindSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
      bindSearchIn.addEventListener('input', () => {
        BSTATE.bindScriptSearch = bindSearchIn.value;
        renderBindPage();
      });

      const bindFolderRow = h('div', 'usb-hscroll-row');
      bindFolderRow.style.marginBottom = '6px';
      const bindFolderMenuBtn = h('button', 'usb-hscroll-menu-btn');
      bindFolderMenuBtn.type = 'button';
      bindFolderMenuBtn.title = '展开脚本分组列表';
      bindFolderMenuBtn.innerHTML = MENU_BARS_ICON;
      bindFolderMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setBindThemeDropOpen(false);
          toggleStripPopover('bindFolders');
      });
      const bindFolderChips = h('div', 'usb-hscroll-strip');
      const bindFolderPopover = h('div', 'usb-strip-popover');
      bindFolderPopover.addEventListener('click', (e) => e.stopPropagation());
      bindFolderRow.append(bindFolderMenuBtn, bindFolderChips, bindFolderPopover);

      const bindFilterChips = h('div', 'dlb-chips');
      bindFilterChips.style.marginBottom = '8px';

      const bindList = h('div');
      const bindFootNote = h(
        'div',
        'usb-bind-foot-note',
        '本侧边栏自身已自动保护排除 · 未被任何美化绑定的公共脚本不会受切换影响'
      );
      bindScriptsCard.append(bindScriptsHead, bindSearchIn, bindFolderRow, bindFilterChips, bindList);
      paneBind.append(bindTopCard, bindThemeCard, bindScriptsCard, bindFootNote);

      const fileBindJsonInput = h('input');
      fileBindJsonInput.type = 'file';
      fileBindJsonInput.accept = '.json,application/json';
      fileBindJsonInput.hidden = true;
      fileBindJsonInput.addEventListener('change', () => {
        const file = fileBindJsonInput.files && fileBindJsonInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            const incoming = parsed.themeBindings || (parsed.map ? parsed : null);
            if (!incoming || typeof incoming.map !== 'object') {
              toast('未识别到有效的美化脚本绑定配置', 'warning');
              return;
            }
            const norm = normalizeThemeBindings(incoming);
            getThemeBindings().autoSync = norm.autoSync;
            getThemeBindings().disableOnUnbound = norm.disableOnUnbound;
            for (const [k, v] of Object.entries(norm.map)) {
              getThemeBindings().map[k] = v;
            }
            await persistThemeBindings();
            if (getThemeBindings().autoSync) {
              syncBoundScriptsForTheme(getRawCurrentThemeName(), { silent: true, force: false });
            }
            renderBindPage();
            toast(`已导入 ${Object.keys(norm.map).length} 个美化的脚本绑定`, 'success');
          } catch (_) {
            toast('绑定 JSON 解析失败', 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
      });
      paneBind.append(fileBindJsonInput);

      function setBindThemeDropOpen(force) {
        const next = typeof force === 'boolean' ? force : !BSTATE.bindThemeDropOpen;
        if (next) closeAllStripPopovers('');
        BSTATE.bindThemeDropOpen = next;
        if (bindThemeTrigger) bindThemeTrigger.classList.toggle('is-open', BSTATE.bindThemeDropOpen);
        if (bindThemeDropdown) bindThemeDropdown.classList.toggle('is-open', BSTATE.bindThemeDropOpen);
        if (BSTATE.bindThemeDropOpen) {
          renderBindThemeDropdownList();
        }
      }

      function renderBindThemeDropdownList() {
        if (!bindThemeDdList || !bindThemeDdFilterChips) return;
        const tb = normalizeThemeBindings(getThemeBindings());
        const curTheme = getRawCurrentThemeName();
        const installedThemes = getInstalledThemeNames();
        const installedSet = new Set(installedThemes);
        const boundThemes = Object.keys(tb.map).filter((k) => Array.isArray(tb.map[k]) && tb.map[k].length > 0);
        const allThemeOptions = [...installedThemes];
        boundThemes.forEach((bt) => {
          if (!installedSet.has(bt)) allThemeOptions.push(bt);
        });

        bindThemeDdFilterChips.textContent = '';
        [
          { id: 'all', label: `全部 (${allThemeOptions.length})` },
          { id: 'bound', label: `已绑定 (${boundThemes.length})` },
        ].forEach((f) => {
          const b = h('button', 'dlb-chip' + (BSTATE.bindThemeDropFilter === f.id ? ' is-active' : ''), f.label);
          b.type = 'button';
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            BSTATE.bindThemeDropFilter = f.id;
            renderBindThemeDropdownList();
          });
          bindThemeDdFilterChips.append(b);
        });

        const kw = String(BSTATE.bindThemeSearch || '').trim().toLowerCase();
        const list = allThemeOptions.filter((tName) => {
          const cnt = Array.isArray(tb.map[tName]) ? tb.map[tName].length : 0;
          if (BSTATE.bindThemeDropFilter === 'bound' && cnt === 0) return false;
          if (!kw) return true;
          return tName.toLowerCase().includes(kw);
        });

        bindThemeDdList.textContent = '';
        if (!list.length) {
          bindThemeDdList.append(h('div', 'dlb-empty', kw ? `未找到包含「${BSTATE.bindThemeSearch.trim()}」的美化` : '暂无可选美化主题'));
          return;
        }

        const frag = doc.createDocumentFragment();
        list.forEach((tName) => {
          const cnt = Array.isArray(tb.map[tName]) ? tb.map[tName].length : 0;
          const isSelected = tName === BSTATE.bindSelectedTheme;
          const btn = h('button', 'usb-bind-dd-item' + (isSelected ? ' is-selected' : ''));
          btn.type = 'button';
          const nameEl = h('span', 'usb-bind-dd-name', tName);
          nameEl.title = tName;
          const tags = h('span', 'usb-bind-dd-tags');
          if (tName === curTheme) tags.append(h('span', 'dlb-pill is-dark', '当前'));
          if (!installedSet.has(tName)) tags.append(h('span', 'dlb-pill', '未安装'));
          if (cnt > 0) tags.append(h('span', 'dlb-pill', `绑 ${cnt}`));
          btn.append(nameEl, tags);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            BSTATE.bindSelectedTheme = tName;
            setBindThemeDropOpen(false);
            renderBindPage();
          });
          frag.append(btn);
        });
        bindThemeDdList.append(frag);
      }

      function renderBindPage() {
        if (!bindList || !bindThemeTriggerLabel) return;
        const rawTb = getThemeBindings();
        const tb = normalizeThemeBindings(rawTb);
        const catalog = readGlobalScriptCatalog({ includeSelf: false });
        pruneStaleThemeBindings(tb, catalog);
        if (rawTb && typeof rawTb === 'object') {
          rawTb.autoSync = tb.autoSync;
          rawTb.disableOnUnbound = tb.disableOnUnbound;
          rawTb.map = tb.map;
        }

        const curTheme = getRawCurrentThemeName();
        const installedThemes = getInstalledThemeNames();
        const installedSet = new Set(installedThemes);
        const boundThemes = Object.keys(tb.map).filter((k) => Array.isArray(tb.map[k]) && tb.map[k].length > 0);
        const allThemeOptions = [...installedThemes];
        boundThemes.forEach((bt) => {
          if (!installedSet.has(bt)) allThemeOptions.push(bt);
        });

        if (!BSTATE.bindSelectedTheme || !allThemeOptions.includes(BSTATE.bindSelectedTheme)) {
          BSTATE.bindSelectedTheme = curTheme || allThemeOptions[0] || '';
        }
        const selTheme = BSTATE.bindSelectedTheme;
        const curBoundIds = Array.isArray(tb.map[curTheme]) ? tb.map[curTheme] : [];
        const selBoundSet = new Set(Array.isArray(tb.map[selTheme]) ? tb.map[selTheme] : []);

        if (bindCurThemeName) bindCurThemeName.textContent = curTheme || '未检测到美化';
        if (bindCurThemeBadge) {
          bindCurThemeBadge.textContent = curBoundIds.length ? `已绑 ${curBoundIds.length} 个脚本` : '未绑定脚本';
          bindCurThemeBadge.classList.toggle('is-dark', curBoundIds.length > 0);
        }
        if (bindAutoSyncCk) bindAutoSyncCk.checked = Boolean(tb.autoSync);
        if (bindDisableUnboundCk) bindDisableUnboundCk.checked = Boolean(tb.disableOnUnbound);

        if (selTheme) {
          const selCnt = selBoundSet.size;
          const suffix = selCnt > 0 ? ` (已绑 ${selCnt})` : '';
          bindThemeTriggerLabel.textContent = `${selTheme}${suffix}`;
          bindThemeTriggerLabel.title = selTheme;
        } else {
          bindThemeTriggerLabel.textContent = '选择美化主题…';
        }
        if (BSTATE.bindThemeDropOpen) renderBindThemeDropdownList();

        if (bindSwitchThemeBtn) {
          const canSwitch = Boolean(selTheme && installedSet.has(selTheme) && selTheme !== curTheme);
          bindSwitchThemeBtn.disabled = !canSwitch;
          bindSwitchThemeBtn.textContent = selTheme === curTheme ? '使用中' : '切换美化';
        }

        if (bindQuickThemes) {
          bindQuickThemes.textContent = '';
          const quickList = [];
          if (curTheme) quickList.push(curTheme);
          boundThemes.forEach((bt) => {
            if (!quickList.includes(bt)) quickList.push(bt);
          });
          const popItems = [];
          quickList.forEach((qt) => {
            const cnt = Array.isArray(tb.map[qt]) ? tb.map[qt].length : 0;
            const label = qt === curTheme ? `当前 · ${qt}` : `${qt} (${cnt})`;
            popItems.push({ key: qt, label: qt, badge: qt === curTheme ? (cnt ? `当前·绑${cnt}` : '当前') : `绑 ${cnt}` });
            const chip = h('button', 'dlb-chip' + (qt === selTheme ? ' is-active' : ''), label);
            chip.type = 'button';
            chip.addEventListener('click', () => {
              BSTATE.bindSelectedTheme = qt;
              setBindThemeDropOpen(false);
              closeAllStripPopovers('');
              renderBindPage();
            });
            bindQuickThemes.append(chip);
          });
          populateStripPopover(bindQuickPopover, popItems, selTheme, (pickedTheme) => {
            BSTATE.bindSelectedTheme = pickedTheme;
            renderBindPage();
          });
        }

        if (bindSelectedTitle) {
          bindSelectedTitle.textContent = selTheme ? `「${selTheme}」(${selBoundSet.size})` : '绑定全局脚本';
          bindSelectedTitle.title = selTheme || '';
        }
        if (bindClearOneBtn) {
          bindClearOneBtn.disabled = selBoundSet.size === 0;
        }

        const validGroupIds = new Set(catalog.groups.map((g) => g.id));
        if (BSTATE.bindFolderFilter !== 'ALL' && !validGroupIds.has(BSTATE.bindFolderFilter)) {
          BSTATE.bindFolderFilter = 'ALL';
        }

        if (bindFolderChips) {
          bindFolderChips.textContent = '';
          const popItems = [{ key: 'ALL', label: '全部分组', badge: String(catalog.allScripts.length) }];
          const addFChip = (label, key) => {
            const b = h('button', 'dlb-chip' + (BSTATE.bindFolderFilter === key ? ' is-active' : ''), label);
            b.type = 'button';
            b.addEventListener('click', () => {
              BSTATE.bindFolderFilter = key;
              closeAllStripPopovers('');
              renderBindPage();
            });
            bindFolderChips.append(b);
          };
          addFChip(`全部分组 (${catalog.allScripts.length})`, 'ALL');
          catalog.groups.forEach((g) => {
            const name = g.isFolder ? g.name : '根目录';
            popItems.push({ key: g.id, label: name, badge: String(g.scripts.length) });
            addFChip(`${name} (${g.scripts.length})`, g.id);
          });
          populateStripPopover(bindFolderPopover, popItems, BSTATE.bindFolderFilter, (pickedKey) => {
            BSTATE.bindFolderFilter = pickedKey;
            renderBindPage();
          });
        }

        const scopeScripts = BSTATE.bindFolderFilter === 'ALL'
          ? catalog.allScripts
          : (catalog.groups.find((g) => g.id === BSTATE.bindFolderFilter)?.scripts || []);

        if (bindFilterChips) {
          const totalCnt = scopeScripts.length;
          const boundCnt = scopeScripts.filter((s) => selBoundSet.has(s.id)).length;
          const onCnt = scopeScripts.filter((s) => s.effectiveEnabled).length;
          bindFilterChips.textContent = '';
          [
            { id: 'all', label: `全部 (${totalCnt})` },
            { id: 'bound', label: `已绑定 (${boundCnt})` },
            { id: 'enabled', label: `运行中 (${onCnt})` },
          ].forEach((f) => {
            const b = h('button', 'dlb-chip' + (BSTATE.bindScriptFilter === f.id ? ' is-active' : ''), f.label);
            b.type = 'button';
            b.addEventListener('click', () => {
              BSTATE.bindScriptFilter = f.id;
              renderBindPage();
            });
            bindFilterChips.append(b);
          });
        }

        const scriptToOtherThemes = new Map();
        for (const [tName, ids] of Object.entries(tb.map)) {
          if (tName === selTheme || !Array.isArray(ids)) continue;
          ids.forEach((sid) => {
            if (!scriptToOtherThemes.has(sid)) scriptToOtherThemes.set(sid, []);
            scriptToOtherThemes.get(sid).push(tName);
          });
        }

        bindList.textContent = '';
        if (!catalog.available) {
          bindList.append(
            h('div', 'dlb-empty', '未检测到酒馆助手脚本管理 API\n请确认已安装最新版酒馆助手 (JS-Slash-Runner) 并在酒馆助手脚本库中运行本侧边栏')
          );
          return;
        }
        if (!selTheme) {
          bindList.append(h('div', 'dlb-empty', '请先在上方选择一个美化主题'));
          return;
        }
        if (!catalog.allScripts.length) {
          bindList.append(h('div', 'dlb-empty', '全局脚本库里暂无其他可绑定的脚本\n（当前侧边栏自身已自动排除保护）'));
          return;
        }

        const kw = String(BSTATE.bindScriptSearch || '').trim().toLowerCase();
        const visibleGroups = BSTATE.bindFolderFilter === 'ALL'
          ? catalog.groups
          : catalog.groups.filter((g) => g.id === BSTATE.bindFolderFilter);
        const frag = doc.createDocumentFragment();
        let shownCount = 0;

        visibleGroups.forEach((grp) => {
          const filteredScripts = grp.scripts.filter((sc) => {
            if (BSTATE.bindScriptFilter === 'bound' && !selBoundSet.has(sc.id)) return false;
            if (BSTATE.bindScriptFilter === 'enabled' && !sc.effectiveEnabled) return false;
            if (!kw) return true;
            return sc.name.toLowerCase().includes(kw) || grp.name.toLowerCase().includes(kw);
          });
          if (!filteredScripts.length) return;
          shownCount += filteredScripts.length;

          const hasAnyFolders = catalog.groups.some((g) => g.isFolder);
          const isCol = hasAnyFolders && !kw && BSTATE.bindFolderFilter === 'ALL' && !BSTATE.bindExpandedFolders.has(grp.id);
          const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
          const hdr = h('div', 'usb-bind-group-hdr');
          const hdrL = h('div', 'usb-bind-group-hdr-l');
          hdrL.append(h('span', 'usb-bind-group-hdr-name', grp.name));
          const hdrR = h('div', 'usb-bind-group-hdr-r');
          hdrR.append(
            h('span', null, grp.isFolder && !grp.folderEnabled ? `${filteredScripts.length} 项 · 未启用` : `${filteredScripts.length} 项`)
          );
          hdr.append(hdrL, hdrR);
          hdr.addEventListener('click', () => {
            const nowCol = box.classList.toggle('is-collapsed');
            if (nowCol) BSTATE.bindExpandedFolders.delete(grp.id);
            else BSTATE.bindExpandedFolders.add(grp.id);
          });

          const body = h('div', 'usb-bind-group-body');
          filteredScripts.forEach((sc) => {
            const isBound = selBoundSet.has(sc.id);
            const row = h('div', 'usb-bind-row' + (isBound ? ' is-bound' : ''));
            const ck = h('input', 'usb-bind-ck');
            ck.type = 'checkbox';
            ck.checked = isBound;

            const info = h('div', 'usb-bind-info');
            info.append(h('div', 'usb-bind-name', sc.name));
            const others = scriptToOtherThemes.get(sc.id) || [];
            const metaParts = [];
            if (others.length) metaParts.push(`也绑于: ${others.slice(0, 2).join('、')}${others.length > 2 ? ` 等${others.length}个` : ''}`);
            else if (isBound) metaParts.push(`已绑定至「${selTheme}」`);
            else metaParts.push('点击勾选绑定');
            info.append(h('div', 'usb-bind-meta', metaParts.join(' · ')));

            const status = h('span', 'usb-bind-status' + (sc.effectiveEnabled ? ' is-on' : ''), sc.effectiveEnabled ? '运行中' : '未启用');

            const toggleBinding = async () => {
              const nextSet = new Set(Array.isArray(getThemeBindings().map[selTheme]) ? getThemeBindings().map[selTheme] : []);
              if (nextSet.has(sc.id)) nextSet.delete(sc.id);
              else nextSet.add(sc.id);
              if (nextSet.size) getThemeBindings().map[selTheme] = [...nextSet];
              else delete getThemeBindings().map[selTheme];
              await persistThemeBindings();
              if (selTheme === getRawCurrentThemeName() && getThemeBindings().autoSync) {
                syncBoundScriptsForTheme(selTheme, { silent: false, force: false });
              }
              renderBindPage();
            };

            ck.addEventListener('click', (e) => e.stopPropagation());
            ck.addEventListener('change', toggleBinding);
            row.addEventListener('click', toggleBinding);

            row.append(ck, info, status);
            body.append(row);
          });

          box.append(hdr, body);
          frag.append(box);
        });

        if (!shownCount) {
          bindList.append(h('div', 'dlb-empty', kw ? `没有找到包含「${BSTATE.bindScriptSearch.trim()}」的脚本` : '当前筛选下没有脚本'));
          return;
        }

        bindList.append(frag);
      }

      if (typeof registerStripPopover === 'function') {
        registerStripPopover('bindThemes', bindQuickMenuBtn, bindQuickPopover);
        registerStripPopover('bindFolders', bindFolderMenuBtn, bindFolderPopover);
      }

      const onDrawerClick = () => {
        if (BSTATE.bindThemeDropOpen) setBindThemeDropOpen(false);
      };
      if (drawer && typeof drawer.addEventListener === 'function') {
        drawer.addEventListener('click', onDrawerClick);
      }

      return {
        pane: paneBind,
        onShow() {
          renderBindPage();
        },
        onRefresh() {
          renderBindPage();
          toast('已刷新美化与脚本列表', 'info');
        },
        onThemeChanged() {
          renderBindPage();
        },
        onThemeStateChanged() {
          renderBindPage();
        },
        onThemeBindingsChanged() {
          renderBindPage();
        },
        onDrawerClose() {
          setBindThemeDropOpen(false);
        },
        dispose() {
          setBindThemeDropOpen(false);
          if (drawer && typeof drawer.removeEventListener === 'function') {
            try { drawer.removeEventListener('click', onDrawerClick); } catch (_) {}
          }
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('bindThemes', null, null);
            registerStripPopover('bindFolders', null, null);
          }
        },
      };
    },
  });
})();