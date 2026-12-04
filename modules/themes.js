// SidebarStudio 扩展模块 · 美化主题 (Themes)
// 上传至 GitHub 仓库 modules/themes.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'themes',
    tabId: 'themes',
    label: 'Themes',
    zhLabel: '美化主题',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, toast, ICONS, MENU_BARS_ICON,
        showPopup, closePopup,
        closeAllStripPopovers, toggleStripPopover, populateStripPopover, registerStripPopover,
        getInstalledThemeNames, getRawCurrentThemeName, switchSillyTavernTheme,
        getThemeBindings, setThemeBindings, normalizeThemeBindings,
        getThemeGroups, setThemeGroups, persistThemeGroups, normalizeThemeGroupsData,
        isTabActive: hostIsTabActive,
      } = api;

      const isTabActive = typeof hostIsTabActive === 'function' ? hostIsTabActive : () => true;
      const persistThemeGroupsData = typeof persistThemeGroups === 'function' ? persistThemeGroups : async () => {};

      const HOST_TH = {
        get themeGroupsData() { return typeof getThemeGroups === 'function' ? getThemeGroups() : { groups: [], map: {} }; },
        set themeGroupsData(val) { if (typeof setThemeGroups === 'function') setThemeGroups(val); },
        get themeBindings() { return typeof getThemeBindings === 'function' ? getThemeBindings() : { autoSync: true, disableOnUnbound: true, map: {} }; },
        set themeBindings(val) {
          if (typeof setThemeBindings === 'function') {
            setThemeBindings(val);
          } else if (typeof getThemeBindings === 'function') {
            const cur = getThemeBindings();
            if (cur && val && typeof cur === 'object' && typeof val === 'object') {
              cur.autoSync = Boolean(val.autoSync);
              cur.disableOnUnbound = Boolean(val.disableOnUnbound);
              cur.map = val.map && typeof val.map === 'object' ? val.map : {};
            }
          }
        },
      };

      const TSTATE = {
        themeGroupFilter: 'ALL',
        themeSearchFilter: '',
        themeRandomPoolKey: 'ALL',
        lastRandomTheme: '',
      };
      let lastThemesSig = '';

      const paneThemes = h('div', 'dlb-pane');
      const themesTop = h('div', 'usb-themes-top');
      const themeSearchIn = h('input', 'dlb-input');
      themeSearchIn.type = 'search';
      themeSearchIn.autocomplete = 'off';
      themeSearchIn.placeholder = '搜索美化名称或分组…';
      themeSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
      themeSearchIn.addEventListener('input', () => {
        TSTATE.themeSearchFilter = themeSearchIn.value;
        renderThemesPage();
      });
      const themeRandBtn = h('button', 'usb-friend-gacha-btn');
      themeRandBtn.type = 'button';
      themeRandBtn.title = '随机抽取一套美化';
      themeRandBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg><span>随机</span>`;
      themeRandBtn.addEventListener('click', openThemeRandomPopup);

      const themeGrpMgrBtn = h('button', 'dlb-layout-btn');
      themeGrpMgrBtn.type = 'button';
      themeGrpMgrBtn.title = '管理美化虚拟分组';
      themeGrpMgrBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`;
      themeGrpMgrBtn.addEventListener('click', openThemeGroupsManagerPopup);
      themesTop.append(themeSearchIn, themeRandBtn, themeGrpMgrBtn);

      const themesGroupRow = h('div', 'usb-hscroll-row');
      const themesGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
      themesGroupMenuBtn.type = 'button';
      themesGroupMenuBtn.title = '展开美化分组下拉列表';
      themesGroupMenuBtn.innerHTML = MENU_BARS_ICON;
      themesGroupMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStripPopover('themeGroups');
      });
      const themesGroupStrip = h('div', 'dlb-tag-strip');
      const themesGroupPopover = h('div', 'usb-strip-popover');
      themesGroupPopover.addEventListener('click', (e) => e.stopPropagation());
      themesGroupRow.append(themesGroupMenuBtn, themesGroupStrip, themesGroupPopover);

      const themesList = h('ul', 'usb-theme-list');
      paneThemes.append(themesTop, themesGroupRow, themesList);

      function getThemeBoundScriptCount(themeName) {
        const tb = HOST_TH.themeBindings;
        if (!tb || !tb.map || !themeName) return 0;
        const arr = tb.map[themeName];
        return Array.isArray(arr) ? arr.length : 0;
      }

      function openThemeGroupAssignPopup(themeName) {
        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;
        const curGrp = gd.map[themeName] || '';

        const title = h('div', 'dlb-pop-title', `设置分组 · ${themeName}`);
        const listWrap = h('div', 'usb-gacha-pool-dd is-open');
        listWrap.style.cssText = 'position:static !important;display:flex !important;max-height:180px !important;box-shadow:none !important;margin-bottom:8px !important;';

        const assignTo = async (grp) => {
          if (!grp) delete HOST_TH.themeGroupsData.map[themeName];
          else {
            if (!HOST_TH.themeGroupsData.groups.includes(grp)) HOST_TH.themeGroupsData.groups.push(grp);
            HOST_TH.themeGroupsData.map[themeName] = grp;
          }
          await persistThemeGroupsData();
          closePopup();
          renderThemesPage(true);
          toast(grp ? `已将「${themeName}」归入「${grp}」` : `已将「${themeName}」移至未分组`, 'success');
        };

        const ungroupedBtn = h('button', 'usb-gacha-pool-opt' + (!curGrp ? ' is-active' : ''), '未分组');
        ungroupedBtn.type = 'button';
        ungroupedBtn.addEventListener('click', () => assignTo(''));
        listWrap.append(ungroupedBtn);

        gd.groups.forEach((gName) => {
          const b = h('button', 'usb-gacha-pool-opt' + (curGrp === gName ? ' is-active' : ''), gName);
          b.type = 'button';
          b.addEventListener('click', () => assignTo(gName));
          listWrap.append(b);
        });

        const newRow = h('div', 'dlb-url-row');
        newRow.style.marginBottom = '10px';
        const newIn = h('input', 'dlb-input');
        newIn.type = 'text';
        newIn.placeholder = '输入新分组名称并归入…';
        newIn.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') addBtn.click();
        });
        const addBtn = h('button', 'dlb-btn is-sm is-primary', '新建并归入');
        addBtn.type = 'button';
        addBtn.style.flex = '0 0 auto';
        addBtn.addEventListener('click', () => {
          const name = newIn.value.trim();
          if (!name) { toast('请输入分组名称', 'warning'); return; }
          assignTo(name);
        });
        newRow.append(newIn, addBtn);

        const btns = h('div', 'dlb-pop-btns');
        const closeBtn = h('button', 'dlb-btn', '关闭');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', closePopup);
        btns.append(closeBtn);
        showPopup([title, listWrap, newRow, btns]);
      }

      function openThemeGroupsManagerPopup() {
        const renderMgr = () => {
          const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
          HOST_TH.themeGroupsData = gd;
          const title = h('div', 'dlb-pop-title', '管理美化虚拟分组');
          const addRow = h('div', 'dlb-url-row');
          addRow.style.marginBottom = '8px';
          const addIn = h('input', 'dlb-input');
          addIn.type = 'text';
          addIn.placeholder = '新建美化分组名称…';
          addIn.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') addBtn.click();
          });
          const addBtn = h('button', 'dlb-btn is-sm is-primary', '新建');
          addBtn.type = 'button';
          addBtn.style.flex = '0 0 auto';
          addBtn.addEventListener('click', async () => {
            const name = addIn.value.trim();
            if (!name) return;
            if (gd.groups.includes(name)) { toast('该分组已存在', 'warning'); return; }
            gd.groups.push(name);
            await persistThemeGroupsData();
            renderThemesPage(true);
            renderMgr();
          });
          addRow.append(addIn, addBtn);

          const listBox = h('div', 'usb-theme-list');
          listBox.style.cssText = 'max-height:210px !important;overflow-y:auto !important;margin-bottom:10px !important;';
          if (!gd.groups.length) {
            listBox.append(h('div', 'dlb-empty', '暂无自定义分组，可在上方新建'));
          } else {
            gd.groups.forEach((gName) => {
              const row = h('div', 'usb-theme-card');
              const cnt = Object.values(gd.map).filter((v) => v === gName).length;
              const left = h('div', 'usb-theme-meta');
              left.append(h('div', 'usb-theme-name', `${gName} (${cnt})`));
              const delBtn = h('button', 'dlb-btn is-sm is-danger', '删除');
              delBtn.type = 'button';
              delBtn.addEventListener('click', async () => {
                gd.groups = gd.groups.filter((x) => x !== gName);
                for (const [k, v] of Object.entries(gd.map)) {
                  if (v === gName) delete gd.map[k];
                }
                if (TSTATE.themeGroupFilter === gName) TSTATE.themeGroupFilter = 'ALL';
                await persistThemeGroupsData();
                renderThemesPage(true);
                renderMgr();
                toast(`已删除分组「${gName}」`, 'info');
              });
              row.append(left, delBtn);
              listBox.append(row);
            });
          }

          const btns = h('div', 'dlb-pop-btns');
          const okBtn = h('button', 'dlb-btn is-primary', '完成');
          okBtn.type = 'button';
          okBtn.addEventListener('click', closePopup);
          btns.append(okBtn);
          showPopup([title, addRow, listBox, btns]);
        };
        renderMgr();
      }

      let isThemeSwitchingNow = false;
      function applyThemeFromThemesPage(themeName) {
        if (isThemeSwitchingNow) return;
        isThemeSwitchingNow = true;
        win.setTimeout(() => { isThemeSwitchingNow = false; }, 900);
        const runSwitch = () => {
          const ok = switchSillyTavernTheme(themeName);
          if (!ok) { isThemeSwitchingNow = false; return; }
          const bindCnt = getThemeBoundScriptCount(themeName);
          const autoSync = Boolean(HOST_TH.themeBindings && HOST_TH.themeBindings.autoSync);
          if (bindCnt > 0) {
            if (autoSync) {
              toast(`已切换美化「${themeName}」，稍后自动同步绑定的 ${bindCnt} 个脚本`, 'success');
            } else {
              toast(`已切换美化「${themeName}」（该美化绑有 ${bindCnt} 个脚本，可在 Bind 页同步）`, 'info');
            }
          } else {
            toast(`已切换美化「${themeName}」`, 'success');
          }
          win.setTimeout(() => {
            if (isTabActive('themes')) renderThemesPage();
          }, 420);
        };
        win.requestAnimationFrame(() => win.setTimeout(runSwitch, 40));
      }

      function openThemeRandomPopup() {
        const installed = getInstalledThemeNames();
        if (!installed.length) {
          toast('未检测到可用的酒馆美化主题', 'warning');
          return;
        }
        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;
        const ungroupedCnt = installed.filter((t) => !gd.map[t]).length;

        const poolOptions = [{ key: 'ALL', label: '全部美化', count: installed.length }];
        if (ungroupedCnt > 0) poolOptions.push({ key: 'UNGROUPED', label: '未分组', count: ungroupedCnt });
        gd.groups.forEach((gName) => {
          const cnt = installed.filter((t) => gd.map[t] === gName).length;
          if (cnt > 0) poolOptions.push({ key: gName, label: gName, count: cnt });
        });

        const pref = TSTATE.themeRandomPoolKey || TSTATE.themeGroupFilter || 'ALL';
        let activeKey = poolOptions.some((o) => o.key === pref) ? pref : 'ALL';
        let pickedTheme = '';

        const getPool = (key) => {
          if (key === 'UNGROUPED') return installed.filter((t) => !gd.map[t]);
          if (key && key !== 'ALL') {
            const sub = installed.filter((t) => gd.map[t] === key);
            if (sub.length) return sub;
          }
          return installed;
        };

        const head = h('div', 'usb-gacha-head');
        const titleEl = h('div', 'dlb-pop-title', '随机抽取美化');
        titleEl.style.margin = '0';
        const closeBtn = h('button', 'usb-gacha-close');
        closeBtn.type = 'button';
        closeBtn.title = '关闭';
        closeBtn.innerHTML = ICONS.close;
        closeBtn.addEventListener('click', closePopup);
        head.append(titleEl, closeBtn);

        const toolbar = h('div', 'usb-gacha-toolbar');
        const poolWrap = h('div', 'usb-gacha-pool-wrap');
        const poolTrigger = h('button', 'usb-gacha-pool-trigger');
        poolTrigger.type = 'button';
        const poolLabel = h('span', 'usb-gacha-pool-label');
        const poolCaret = h('span', 'usb-gacha-pool-caret', '▾');
        poolTrigger.append(poolLabel, poolCaret);

        const poolDd = h('div', 'usb-gacha-pool-dd');
        poolDd.addEventListener('click', (e) => e.stopPropagation());

        const syncLabel = () => {
          const opt = poolOptions.find((o) => o.key === activeKey) || poolOptions[0];
          poolLabel.textContent = `${opt.label} · ${opt.count} 套`;
        };
        const renderDd = () => {
          poolDd.textContent = '';
          poolOptions.forEach((opt) => {
            const b = h('button', 'usb-gacha-pool-opt' + (opt.key === activeKey ? ' is-active' : ''));
            b.type = 'button';
            const nm = h('span', null, opt.label);
            nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            const cnt = h('span', 'usb-gacha-pool-opt-cnt', `${opt.count} 套`);
            b.append(nm, cnt);
            b.addEventListener('click', () => {
              activeKey = opt.key;
              TSTATE.themeRandomPoolKey = opt.key;
              syncLabel();
              poolDd.classList.remove('is-open');
              if (!pickedTheme) renderIdle();
            });
            poolDd.append(b);
          });
        };
        poolTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !poolDd.classList.contains('is-open');
          if (willOpen) renderDd();
          poolDd.classList.toggle('is-open', willOpen);
        });
        poolWrap.append(poolTrigger, poolDd);
        toolbar.append(poolWrap);

        const stage = h('div', 'usb-theme-rand-stage');
        stage.addEventListener('click', () => poolDd.classList.remove('is-open'));
        const nameEl = h('div', 'usb-theme-rand-name', '点击开始抽取美化');
        const tagsEl = h('div', 'usb-gacha-tags');
        stage.append(nameEl, tagsEl);

        const actRow = h('div', 'usb-gacha-actions');
        const drawBtn = h('button', 'dlb-btn is-primary', '开始抽取');
        drawBtn.type = 'button';
        const applyBtn = h('button', 'dlb-btn', '立即切换');
        applyBtn.type = 'button';
        applyBtn.disabled = true;
        actRow.append(drawBtn, applyBtn);

        const renderIdle = () => {
          pickedTheme = '';
          const opt = poolOptions.find((o) => o.key === activeKey) || poolOptions[0];
          nameEl.textContent = '准备抽取美化';
          tagsEl.textContent = '';
          tagsEl.append(h('span', 'usb-gacha-tag', `美化池：${opt.label} (${opt.count} 套)`));
          drawBtn.textContent = '开始抽取';
          drawBtn.classList.add('is-primary');
          applyBtn.classList.remove('is-primary');
          applyBtn.disabled = true;
        };

        const doDraw = () => {
          poolDd.classList.remove('is-open');
          const pool = getPool(activeKey);
          if (!pool.length) { toast('该分组下暂无美化', 'warning'); return; }
          let cands = pool;
          if (pool.length > 1 && TSTATE.lastRandomTheme) {
            const diff = pool.filter((t) => t !== TSTATE.lastRandomTheme);
            if (diff.length) cands = diff;
          }
          pickedTheme = cands[Math.floor(Math.random() * cands.length)];
          TSTATE.lastRandomTheme = pickedTheme;
          nameEl.textContent = pickedTheme;
          tagsEl.textContent = '';
          const gName = gd.map[pickedTheme] || '未分组';
          tagsEl.append(h('span', 'usb-gacha-tag', gName));
          const bindCnt = getThemeBoundScriptCount(pickedTheme);
          if (bindCnt > 0) {
            const autoSync = Boolean(HOST_TH.themeBindings && HOST_TH.themeBindings.autoSync);
            tagsEl.append(h('span', 'usb-gacha-tag', `已绑 ${bindCnt} 个脚本${autoSync ? ' · 自动同步' : ''}`));
          }
          if (pickedTheme === getRawCurrentThemeName()) {
            tagsEl.append(h('span', 'usb-gacha-tag', '当前使用中'));
          }
          drawBtn.textContent = '再抽一个';
          drawBtn.classList.remove('is-primary');
          applyBtn.classList.add('is-primary');
          applyBtn.disabled = false;
        };

        drawBtn.addEventListener('click', doDraw);
        applyBtn.addEventListener('click', () => {
          if (!pickedTheme) return;
          closePopup();
          applyThemeFromThemesPage(pickedTheme);
        });

        syncLabel();
        renderIdle();
        showPopup([head, toolbar, stage, actRow]);
      }

      function renderThemesPage(force = false) {
        if (!themesList || !themesGroupStrip) return;
        HOST_TH.themeBindings = normalizeThemeBindings(HOST_TH.themeBindings);

        const installed = getInstalledThemeNames();
        const curTheme = getRawCurrentThemeName();
        const gd = normalizeThemeGroupsData(HOST_TH.themeGroupsData);
        HOST_TH.themeGroupsData = gd;
        const thSig = `${curTheme}|${installed.length}|${TSTATE.themeGroupFilter}|${TSTATE.themeSearchFilter}|${gd.groups.length}|${Object.keys(gd.map).length}|${Object.keys(HOST_TH.themeBindings.map || {}).length}`;
        if (!force && themesList.childNodes.length > 0 && lastThemesSig === thSig) return;
        lastThemesSig = thSig;

        const ungroupedCount = installed.filter((t) => !gd.map[t]).length;
        const groupCounts = new Map();
        gd.groups.forEach((g) => groupCounts.set(g, 0));
        installed.forEach((t) => {
          const g = gd.map[t];
          if (g && groupCounts.has(g)) groupCounts.set(g, groupCounts.get(g) + 1);
        });

        if (TSTATE.themeGroupFilter !== 'ALL' && TSTATE.themeGroupFilter !== 'UNGROUPED' && !gd.groups.includes(TSTATE.themeGroupFilter)) {
          TSTATE.themeGroupFilter = 'ALL';
        }

        themesGroupStrip.textContent = '';
        const popItems = [];
        const addChip = (label, key, popName, popBadge) => {
          popItems.push({ key, label: popName || label, badge: popBadge });
          const b = h('button', 'dlb-tag-chip' + (TSTATE.themeGroupFilter === key ? ' is-active' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            TSTATE.themeGroupFilter = (TSTATE.themeGroupFilter === key && key !== 'ALL') ? 'ALL' : key;
            closeAllStripPopovers('');
            renderThemesPage();
          });
          themesGroupStrip.append(b);
        };
        addChip(`全部 · ${installed.length}`, 'ALL', '全部美化', String(installed.length));
        if (ungroupedCount > 0) addChip(`未分组 · ${ungroupedCount}`, 'UNGROUPED', '未分组', String(ungroupedCount));
        gd.groups.forEach((gName) => {
          const cnt = groupCounts.get(gName) || 0;
          addChip(`${gName} · ${cnt}`, gName, gName, String(cnt));
        });
        populateStripPopover(themesGroupPopover, popItems, TSTATE.themeGroupFilter, (pickedKey) => {
          TSTATE.themeGroupFilter = pickedKey;
          renderThemesPage();
        });

        const q = (TSTATE.themeSearchFilter || '').trim().toLowerCase();
        let list = installed.slice();
        if (TSTATE.themeGroupFilter === 'UNGROUPED') {
          list = list.filter((t) => !gd.map[t]);
        } else if (TSTATE.themeGroupFilter !== 'ALL') {
          list = list.filter((t) => gd.map[t] === TSTATE.themeGroupFilter);
        }
        if (q) {
          list = list.filter((t) => t.toLowerCase().includes(q) || String(gd.map[t] || '').toLowerCase().includes(q));
        }

        list.sort((a, b) => {
          if (a === curTheme) return -1;
          if (b === curTheme) return 1;
          return 0;
        });

        themesList.textContent = '';
        if (!list.length) {
          themesList.append(h('div', 'dlb-empty', q ? '没有匹配的美化主题' : '当前分组下暂无美化主题'));
          return;
        }

        const frag = doc.createDocumentFragment();
        list.forEach((tName) => {
          const isCur = tName === curTheme;
          const gName = gd.map[tName] || '';
          const bindCnt = getThemeBoundScriptCount(tName);

          const li = h('li', 'usb-theme-card' + (isCur ? ' is-current' : ''));
          const meta = h('div', 'usb-theme-meta');
          meta.append(h('div', 'usb-theme-name', tName));

          const badges = h('div', 'usb-theme-badges');
          if (isCur) badges.append(h('span', 'usb-theme-pill is-cur', '使用中'));
          if (gName) badges.append(h('span', 'usb-theme-pill', gName));
          if (bindCnt > 0) badges.append(h('span', 'usb-theme-pill is-bind', `绑 ${bindCnt} 脚本`));
          if (badges.childNodes.length) meta.append(badges);

          const acts = h('div', 'usb-theme-acts');
          const grpBtn = h('button', 'usb-theme-grp-btn');
          grpBtn.type = 'button';
          grpBtn.title = '设置虚拟分组';
          grpBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
          grpBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openThemeGroupAssignPopup(tName);
          });

          const useBtn = h('button', 'dlb-btn is-sm' + (isCur ? '' : ' is-primary'), isCur ? '当前' : '切换');
          useBtn.type = 'button';
          useBtn.disabled = isCur;
          useBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            applyThemeFromThemesPage(tName);
          });

          acts.append(grpBtn, useBtn);
          li.append(meta, acts);
          frag.append(li);
        });
        themesList.append(frag);
      }

      if (typeof registerStripPopover === 'function') {
        registerStripPopover('themeGroups', themesGroupMenuBtn, themesGroupPopover);
      }

      return {
        pane: paneThemes,
        onShow() {
          renderThemesPage(false);
        },
        onRefresh() {
          lastThemesSig = '';
          renderThemesPage(true);
          toast('已刷新美化主题列表', 'info');
        },
        onThemeChanged() {
          lastThemesSig = '';
          renderThemesPage(true);
        },
        onThemeStateChanged() {
          lastThemesSig = '';
          if (isTabActive('themes')) renderThemesPage(true);
        },
        onThemeBindingsChanged() {
          lastThemesSig = '';
          if (isTabActive('themes')) renderThemesPage(true);
        },
        dispose() {
          if (typeof registerStripPopover === 'function') {
            registerStripPopover('themeGroups', null, null);
          }
        },
      };
    },
  });
})();
