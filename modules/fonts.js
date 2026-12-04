// SidebarStudio 扩展模块 · 字体更换 (Fonts)
// 上传至 GitHub 仓库 modules/fonts.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'fonts',
    tabId: 'fonts',
    label: 'Fonts',
    zhLabel: '字体更换',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, toast, ICONS, VERSION, drawer, scrim,
        FONT_LARGE_WARN_BYTES,
        showPopup, closePopup, downloadJsonFile,
        defaultFontTypo, cloneFontTypo, hasActiveFontTypo, findActiveFontRecord,
        guessFontFormatFromName, sanitizeFontFamilyCss,
        applyFontOverrides, persistFonts, persistActiveState, updateDirtyFlag,
        serializeFontsForExport, mergeImportedFonts, syncRangeTrackPct,
        getFonts, setFonts, getActiveFontId, setActiveFontId,
        getFontScope, setFontScope, getFontTypo, setFontTypo,
        isTabActive: hostIsTabActive,
      } = api;

      const isTabActive = typeof hostIsTabActive === 'function' ? hostIsTabActive : () => true;

      const modCleanups = [];
      function listen(target, ev, fn, opts) {
        if (!target || typeof target.addEventListener !== 'function') return;
        target.addEventListener(ev, fn, opts);
        modCleanups.push(() => {
          try { target.removeEventListener(ev, fn, opts); } catch (_) {}
        });
      }

      const HOST_FONT = {
        get fonts() { return typeof getFonts === 'function' ? getFonts() : []; },
        set fonts(v) { if (typeof setFonts === 'function') setFonts(v); },
        get activeFontId() { return typeof getActiveFontId === 'function' ? getActiveFontId() : ''; },
        set activeFontId(v) { if (typeof setActiveFontId === 'function') setActiveFontId(v); },
        get fontScope() { return typeof getFontScope === 'function' ? getFontScope() : 'all'; },
        set fontScope(v) { if (typeof setFontScope === 'function') setFontScope(v); },
        get fontTypo() { return typeof getFontTypo === 'function' ? getFontTypo() : defaultFontTypo(); },
        set fontTypo(v) { if (typeof setFontTypo === 'function') setFontTypo(v); },
      };

      const FSTATE = {
        fontAddMode: 'url',
        fontAddCollapsed: true,
        fontTypoCollapsed: true,
      };

      const paneFonts = h('div', 'dlb-pane');

      const fontTopCard = h('div', 'dlb-card dlb-font-bar');
      const fontBarTop = h('div', 'dlb-font-bar-top');
      const fontsStatus = h('span', 'dlb-font-bar-name', '跟随美化默认');
      const fontBarActions = h('div', 'dlb-font-bar-actions');
      const fontResetBtn = h('button', 'dlb-btn is-sm', '恢复默认');
      fontResetBtn.type = 'button';
      fontResetBtn.addEventListener('click', async () => {
        if (!HOST_FONT.activeFontId) return;
        HOST_FONT.activeFontId = '';
        updateDirtyFlag();
        applyFontOverrides();
        await persistActiveState();
        renderFontsPage();
        toast('已恢复主题默认字体', 'info');
      });
      const fontImpBtn = h('button', 'dlb-btn is-sm', '导入');
      fontImpBtn.type = 'button';
      fontImpBtn.title = '导入字体库备份 (.json)';
      fontImpBtn.addEventListener('click', () => {
        fileFontJsonInput.value = '';
        fileFontJsonInput.click();
      });
      const fontExpBtn = h('button', 'dlb-btn is-sm', '导出');
      fontExpBtn.type = 'button';
      fontExpBtn.title = '导出字体库数据 (.json)';
      fontExpBtn.addEventListener('click', () => {
        if (!(HOST_FONT.fonts && HOST_FONT.fonts.length)) {
          toast('字体库为空，暂无可导出的数据', 'warning');
          return;
        }
        downloadJsonFile(
          {
            type: 'usb-fonts-backup',
            version: VERSION,
            exportedAt: new Date().toISOString(),
            activeFontId: HOST_FONT.activeFontId || '',
            fontScope: HOST_FONT.fontScope || 'all',
            fontTypo: cloneFontTypo(HOST_FONT.fontTypo),
            fonts: serializeFontsForExport(),
          },
          `通用美化字体库备份_${new Date().toISOString().slice(0, 10)}.json`
        );
        toast(`已导出 ${HOST_FONT.fonts.length} 款字体数据`, 'success');
      });
      fontBarActions.append(fontResetBtn, fontImpBtn, fontExpBtn);
      fontBarTop.append(fontsStatus, fontBarActions);

      const fontBarBottom = h('div', 'dlb-font-bar-bottom');
      const fontScopeSeg = h('div', 'dlb-seg');
      [
        { id: 'all', label: '全局生效' },
        { id: 'chat', label: '仅正文' },
      ].forEach((sc) => {
        const b = h('button', 'dlb-seg-btn' + (HOST_FONT.fontScope === sc.id ? ' is-active' : ''), sc.label);
        b.type = 'button';
        b.dataset.scope = sc.id;
        b.addEventListener('click', async () => {
          HOST_FONT.fontScope = sc.id;
          updateDirtyFlag();
          applyFontOverrides();
          await persistActiveState();
          renderFontsPage();
        });
        fontScopeSeg.append(b);
      });
      const fontHintLine = h('span', 'dlb-font-hint-line', '存浏览器本地 · 长期保留请点导出');
      fontBarBottom.append(fontScopeSeg, fontHintLine);
      fontTopCard.append(fontBarTop, fontBarBottom);

      const fontAddCard = h('div', 'dlb-card dlb-font-add-card');
      const fontAddHead = h('div', 'dlb-font-add-head');
      const fontModeSeg = h('div', 'dlb-seg');
      const fontModeUrlBtn = h('button', 'dlb-seg-btn is-active', '在线链接');
      fontModeUrlBtn.type = 'button';
      const fontModeLocalBtn = h('button', 'dlb-seg-btn', '本地上传');
      fontModeLocalBtn.type = 'button';
      fontModeSeg.append(fontModeUrlBtn, fontModeLocalBtn);

      const fontCollapseBtn = h('button', 'dlb-btn is-sm', '收起');
      fontCollapseBtn.type = 'button';
      fontCollapseBtn.style.flex = '0 0 auto';

      fontModeUrlBtn.addEventListener('click', () => {
        FSTATE.fontAddMode = 'url';
        FSTATE.fontAddCollapsed = false;
        syncFontAddPanelUI();
      });
      fontModeLocalBtn.addEventListener('click', () => {
        FSTATE.fontAddMode = 'local';
        FSTATE.fontAddCollapsed = false;
        syncFontAddPanelUI();
      });
      fontCollapseBtn.addEventListener('click', () => {
        FSTATE.fontAddCollapsed = !FSTATE.fontAddCollapsed;
        syncFontAddPanelUI();
      });
      fontAddHead.append(fontModeSeg, fontCollapseBtn);

      const fontUrlPanel = h('div', 'dlb-font-add-body');
      const fontUrlRow = h('div', 'dlb-url-row');
      const fontUrlIn = h('input', 'dlb-input');
      fontUrlIn.type = 'text';
      fontUrlIn.placeholder = '粘贴 CSS / @import / <link> / 字体直链';
      fontUrlIn.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') parseUrlBtn.click();
      });
      const parseUrlBtn = h('button', 'dlb-btn is-sm', '提取');
      parseUrlBtn.type = 'button';
      fontUrlRow.append(fontUrlIn, parseUrlBtn);

      const fontFieldGrid = h('div', 'dlb-font-field-grid');
      const fontFamIn = h('input', 'dlb-input');
      fontFamIn.type = 'text';
      fontFamIn.placeholder = 'Font Family（自动提取）';
      const fontAliasIn = h('input', 'dlb-input');
      fontAliasIn.type = 'text';
      fontAliasIn.placeholder = '显示名称（可留空）';
      [fontFamIn, fontAliasIn].forEach((el) => el.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') addUrlFontBtn.click();
      }));
      fontFieldGrid.append(fontFamIn, fontAliasIn);

      const doExtractFontName = async (silent) => {
        const parsed = parseFontLinkInput(fontUrlIn.value);
        if (!parsed.url) {
          if (!silent) toast('请先粘贴有效的字体链接或 @import 代码', 'warning');
          return parsed;
        }
        let fam = parsed.extractedFamily;
        if (parsed.sourceType === 'css') {
          parseUrlBtn.disabled = true;
          parseUrlBtn.textContent = '提取中';
          const fetched = await fetchCssFontFamily(parsed.url);
          parseUrlBtn.disabled = false;
          parseUrlBtn.textContent = '提取';
          if (fetched) fam = fetched;
        }
        if (fam) {
          fontFamIn.value = fam;
          if (!fontAliasIn.value.trim()) fontAliasIn.value = fam;
          if (!silent) toast(`已提取字体名：${fam}`, 'success');
        } else if (!silent) {
          toast('未自动识别到 font-family，请手动填写', 'warning');
        }
        return { ...parsed, extractedFamily: fam };
      };
      parseUrlBtn.addEventListener('click', () => { doExtractFontName(false); });
      fontUrlIn.addEventListener('change', () => {
        if (fontUrlIn.value.trim() && !fontFamIn.value.trim()) doExtractFontName(true);
      });

      const addUrlFontBtn = h('button', 'dlb-btn is-primary');
      addUrlFontBtn.type = 'button';
      addUrlFontBtn.innerHTML = `${ICONS.link}<span>添加并使用链接字体</span>`;
      addUrlFontBtn.addEventListener('click', async () => {
        const parsed = parseFontLinkInput(fontUrlIn.value);
        if (!parsed.url || !/^https?:\/\//i.test(parsed.url)) {
          toast('请输入 http:// 或 https:// 开头的字体链接', 'warning');
          return;
        }
        let fam = sanitizeFontFamilyCss(fontFamIn.value.trim());
        if (!fam) {
          const res = await doExtractFontName(true);
          fam = sanitizeFontFamilyCss(res.extractedFamily || '');
        }
        if (!fam) {
          toast('请填写 Font Family 名称', 'warning');
          fontFamIn.focus();
          return;
        }
        const displayName = fontAliasIn.value.trim() || fam;
        const id = `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        HOST_FONT.fonts.unshift({
          id,
          name: displayName,
          fontFamily: fam,
          kind: 'url',
          sourceType: parsed.sourceType,
          url: parsed.url,
          dataUrl: '',
          fileName: '',
          format: parsed.sourceType === 'direct' ? guessFontFormatFromName(parsed.url) : '',
          sizeBytes: 0,
          createdAt: Date.now(),
        });
        HOST_FONT.activeFontId = id;
        fontUrlIn.value = '';
        fontFamIn.value = '';
        fontAliasIn.value = '';
        updateDirtyFlag();
        await persistFonts();
        applyFontOverrides();
        await persistActiveState();
        renderFontsPage();
        toast(`已添加并应用字体「${displayName}」`, 'success');
      });
      fontUrlPanel.append(fontUrlRow, fontFieldGrid, addUrlFontBtn);

      const fontLocalPanel = h('div', 'dlb-font-add-body is-hidden');
      const fontLocalWarn = h(
        'div',
        'dlb-font-warn',
        '提示：本地字体会储存在浏览器中，文件过大（如 >5MB 的完整中文字体包）可能导致加载变慢或卡顿，建议优先用 WOFF2 或在线链接。'
      );
      const localFontNameIn = h('input', 'dlb-input');
      localFontNameIn.type = 'text';
      localFontNameIn.placeholder = '自定义字体名称（留空则使用文件名）';
      localFontNameIn.addEventListener('keydown', (e) => e.stopPropagation());

      const pickLocalFontBtn = h('button', 'dlb-btn is-primary');
      pickLocalFontBtn.type = 'button';
      pickLocalFontBtn.innerHTML = `${ICONS.upload}<span>选择本地字体 (.woff2 / .ttf / .otf)</span>`;
      pickLocalFontBtn.addEventListener('click', () => {
        fileFontInput.value = '';
        fileFontInput.click();
      });
      fontLocalPanel.append(fontLocalWarn, localFontNameIn, pickLocalFontBtn);

      fontAddCard.append(fontAddHead, fontUrlPanel, fontLocalPanel);

      const fontsSecHead = h('div', 'dlb-sec-title');
      const fontsCountSub = h('span', 'dlb-sec-sub', '0 款');
      fontsSecHead.append(h('span', null, '已保存的字体'), fontsCountSub);

      const fontsList = h('div');
      fontsList.style.display = 'flex';
      fontsList.style.flexDirection = 'column';
      fontsList.style.gap = '7px';


      const fontTypoCard = h('div', 'dlb-card usb-typo-card');
      const fontTypoTop = h('div', 'usb-typo-top');
      const fontTypoHeadLeft = h('div', 'usb-typo-head-left');
      const fontTypoTitle = h('span', 'usb-typo-title', '正文排版调节');
      const fontTypoStatePill = h('span', 'usb-typo-state-pill', '默认');
      fontTypoHeadLeft.append(fontTypoTitle, fontTypoStatePill);

      const fontTypoCollapseBtn = h('button', 'dlb-btn is-sm', HOST_FONT.fontTypoCollapsed ? '展开' : '收起');
      fontTypoCollapseBtn.type = 'button';
      fontTypoCollapseBtn.style.flex = '0 0 auto';

      const toggleFontTypoCollapse = () => {
        HOST_FONT.fontTypoCollapsed = !HOST_FONT.fontTypoCollapsed;
        syncFontTypoUI();
      };
      fontTypoCollapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFontTypoCollapse();
      });
      fontTypoTop.addEventListener('click', toggleFontTypoCollapse);
      fontTypoTop.append(fontTypoHeadLeft, fontTypoCollapseBtn);

      const fontTypoBody = h('div', 'usb-typo-body' + (HOST_FONT.fontTypoCollapsed ? ' is-hidden' : ''));
      const fontTypoSubbar = h('div', 'usb-typo-subbar');
      const fontTypoScopeSeg = h('div', 'dlb-seg');
      [
        { id: 'chat', label: '仅正文' },
        { id: 'all', label: '全局' },
      ].forEach((sc) => {
        const b = h('button', 'dlb-seg-btn' + ((HOST_FONT.fontTypo?.scope || 'chat') === sc.id ? ' is-active' : ''), sc.label);
        b.type = 'button';
        b.dataset.tscope = sc.id;
        b.addEventListener('click', async () => {
          HOST_FONT.fontTypo = cloneFontTypo(HOST_FONT.fontTypo);
          HOST_FONT.fontTypo.scope = sc.id;
          updateDirtyFlag();
          applyFontOverrides();
          syncFontTypoUI();
          await persistActiveState();
        });
        fontTypoScopeSeg.append(b);
      });
      const fontTypoResetAllBtn = h('button', 'dlb-btn is-sm', '重置排版');
      fontTypoResetAllBtn.type = 'button';
      fontTypoResetAllBtn.title = '恢复全部排版参数为默认';
      fontTypoResetAllBtn.addEventListener('click', async () => {
        const curScope = HOST_FONT.fontTypo?.scope === 'all' ? 'all' : 'chat';
        HOST_FONT.fontTypo = { ...defaultFontTypo(), scope: curScope };
        updateDirtyFlag();
        applyFontOverrides();
        syncFontTypoUI();
        await persistActiveState();
        toast('已重置排版参数为默认', 'info');
      });
      fontTypoSubbar.append(fontTypoScopeSeg, fontTypoResetAllBtn);

      const fontTypoList = h('div', 'usb-typo-list');
      let typoPersistTimer = null;
      const scheduleTypoPersist = () => {
        clearTimeout(typoPersistTimer);
        typoPersistTimer = win.setTimeout(() => {
          persistActiveState();
        }, 260);
      };

      const TYPO_FIELDS = [
        { key: 'fontSize', label: '字体大小', min: 0, max: 28, step: 0.5, dec: 1, unit: 'px' },
        { key: 'lineHeight', label: '行间距', min: 0, max: 3.0, step: 0.05, dec: 2, unit: '倍' },
        { key: 'paragraphSpacing', label: '段间距', min: 0, max: 36, step: 1, dec: 0, unit: 'px' },
        { key: 'letterSpacing', label: '字间距', min: -2, max: 6, step: 0.1, dec: 1, unit: 'px' },
      ];
      const typoControlRefs = {};

      const commitTypoValue = (field, rawVal, immediatePersist = false) => {
        HOST_FONT.fontTypo = cloneFontTypo(HOST_FONT.fontTypo);
        let n = Number(rawVal);
        if (!Number.isFinite(n)) n = 0;
        n = Math.max(field.min, Math.min(field.max, n));
        n = Number(n.toFixed(field.dec));
        if (Object.is(n, -0)) n = 0;
        HOST_FONT.fontTypo[field.key] = n;
        updateDirtyFlag();
        applyFontOverrides();
        syncFontTypoUI();
        if (immediatePersist) {
          clearTimeout(typoPersistTimer);
          persistActiveState();
        } else {
          scheduleTypoPersist();
        }
      };

      TYPO_FIELDS.forEach((field) => {
        const item = h('div', 'usb-typo-item');
        const rowHead = h('div', 'usb-typo-row-head');
        const labelWrap = h('div', 'usb-typo-label-wrap');
        const labelEl = h('span', 'usb-typo-label', field.label);
        const badgeEl = h('span', 'usb-typo-badge', '默认');
        labelWrap.append(labelEl, badgeEl);

        const ctrl = h('div', 'usb-typo-ctrl');
        const minusBtn = h('button', 'usb-typo-step', '−');
        minusBtn.type = 'button';
        minusBtn.title = `减小${field.label}`;
        const numIn = h('input', 'usb-typo-num');
        numIn.type = 'number';
        numIn.min = String(field.min);
        numIn.max = String(field.max);
        numIn.step = String(field.step);
        numIn.addEventListener('keydown', (e) => e.stopPropagation());
        const plusBtn = h('button', 'usb-typo-step', '+');
        plusBtn.type = 'button';
        plusBtn.title = `增大${field.label}`;
        const unitEl = h('span', 'usb-typo-unit', field.unit);
        const rstBtn = h('button', 'usb-typo-rst');
        rstBtn.type = 'button';
        rstBtn.title = `重置${field.label}`;
        rstBtn.innerHTML = ICONS.reset;

        const rangeIn = h('input', 'usb-typo-range');
        rangeIn.type = 'range';
        rangeIn.min = String(field.min);
        rangeIn.max = String(field.max);
        rangeIn.step = String(field.step);

        const ensureTypoHud = () => {
          let hud = doc.getElementById('usb-typo-drag-hud');
          if (!hud) {
            hud = doc.createElement('div');
            hud.id = 'usb-typo-drag-hud';
            (doc.body || doc.documentElement).appendChild(hud);
          }
          try {
            const cs = win.getComputedStyle(drawer);
            const bg = cs.getPropertyValue('--dlb-accent').trim() || '#2C2A26';
            const fg = cs.getPropertyValue('--dlb-accent-fg').trim() || '#FFFFFF';
            hud.style.background = bg;
            hud.style.color = fg;
          } catch (_) {}
          return hud;
        };
        const updateTypoHudText = (val) => {
          const hud = ensureTypoHud();
          const num = Number(val);
          hud.textContent = (!Number.isFinite(num) || num === 0)
            ? `${field.label} · 跟随默认`
            : `${field.label} · ${Number(num.toFixed(field.dec))}${field.unit}`;
          return hud;
        };
        let isTypoPeeking = false;
        const startTypoPeek = () => {
          if (isTypoPeeking) return;
          isTypoPeeking = true;
          if (drawer) drawer.classList.add('is-peek-transparent');
          if (scrim) scrim.classList.add('is-peek-transparent');
          const hud = updateTypoHudText(rangeIn.value);
          hud.classList.add('is-show');
        };
        const endTypoPeek = () => {
          if (!isTypoPeeking) return;
          isTypoPeeking = false;
          if (drawer) drawer.classList.remove('is-peek-transparent');
          if (scrim) scrim.classList.remove('is-peek-transparent');
          const hud = doc.getElementById('usb-typo-drag-hud');
          if (hud) hud.classList.remove('is-show');
        };
        rangeIn.addEventListener('pointerdown', startTypoPeek);
        rangeIn.addEventListener('touchstart', startTypoPeek, { passive: true });
        rangeIn.addEventListener('pointerup', endTypoPeek);
        rangeIn.addEventListener('pointercancel', endTypoPeek);
        rangeIn.addEventListener('touchend', endTypoPeek);
        rangeIn.addEventListener('touchcancel', endTypoPeek);
        rangeIn.addEventListener('change', endTypoPeek);
        rangeIn.addEventListener('blur', endTypoPeek);
        listen(win, 'pointerup', endTypoPeek);
        listen(win, 'touchend', endTypoPeek);

        minusBtn.addEventListener('click', () => {
          const cur = Number((HOST_FONT.fontTypo && HOST_FONT.fontTypo[field.key]) || 0);
          commitTypoValue(field, cur - field.step, true);
        });
        plusBtn.addEventListener('click', () => {
          const cur = Number((HOST_FONT.fontTypo && HOST_FONT.fontTypo[field.key]) || 0);
          commitTypoValue(field, cur + field.step, true);
        });
        numIn.addEventListener('change', () => commitTypoValue(field, numIn.value, true));
        rangeIn.addEventListener('input', () => {
          commitTypoValue(field, rangeIn.value, false);
          if (isTypoPeeking) updateTypoHudText(rangeIn.value);
        });
        rstBtn.addEventListener('click', () => commitTypoValue(field, 0, true));

        ctrl.append(minusBtn, numIn, plusBtn, unitEl, rstBtn);
        rowHead.append(labelWrap, ctrl);
        item.append(rowHead, rangeIn);
        fontTypoList.append(item);
        typoControlRefs[field.key] = { badgeEl, numIn, rangeIn, rstBtn, field };
      });

      function syncFontTypoUI() {
        const t = cloneFontTypo(HOST_FONT.fontTypo);
        const isCustom = hasActiveFontTypo(t);
        const isCol = Boolean(HOST_FONT.fontTypoCollapsed);
        fontTypoBody.classList.toggle('is-hidden', isCol);
        fontTypoCollapseBtn.textContent = isCol ? '展开' : '收起';
        fontTypoStatePill.textContent = isCustom ? (t.scope === 'all' ? '已调整·全局' : '已调整·正文') : '默认';
        fontTypoStatePill.classList.toggle('is-custom', isCustom);
        fontTypoScopeSeg.querySelectorAll('.dlb-seg-btn').forEach((btn) => {
          btn.classList.toggle('is-active', btn.dataset.tscope === t.scope);
        });
        fontTypoResetAllBtn.disabled = !isCustom;
        TYPO_FIELDS.forEach((f) => {
          const ref = typoControlRefs[f.key];
          if (!ref) return;
          const val = t[f.key];
          const isDefault = val === 0;
          ref.badgeEl.textContent = isDefault ? '默认' : `${val}${f.unit}`;
          ref.badgeEl.classList.toggle('is-custom', !isDefault);
          if (doc.activeElement !== ref.numIn) ref.numIn.value = String(val);
          ref.rangeIn.value = String(val);
          syncRangeTrackPct(ref.rangeIn);
          ref.rstBtn.disabled = isDefault;
        });
      }
      fontTypoBody.append(fontTypoSubbar, fontTypoList);
      fontTypoCard.append(fontTypoTop, fontTypoBody);
      syncFontTypoUI();

      paneFonts.append(fontTopCard, fontTypoCard, fontAddCard, fontsSecHead, fontsList);

      const fileFontInput = h('input');
      fileFontInput.type = 'file';
      fileFontInput.accept = '.woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf,application/font-woff,application/x-font-ttf';
      fileFontInput.hidden = true;
      fileFontInput.addEventListener('change', () => {
        const file = fileFontInput.files && fileFontInput.files[0];
        if (!file) return;
        if (!isFontFileName(file.name) && !(file.type || '').includes('font')) {
          toast('请选择 .woff2 / .ttf / .otf / .woff 格式的字体文件', 'warning');
          return;
        }
        const mb = (file.size / (1024 * 1024)).toFixed(2);
        if (file.size > FONT_LARGE_WARN_BYTES) {
          toast(`字体文件较大（${mb}MB），页面加载可能会变慢或卡顿`, 'warning');
        }
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const dataUrl = String(reader.result || '');
            if (!dataUrl.startsWith('data:')) {
              toast('字体文件读取失败', 'error');
              return;
            }
            const baseName = file.name.replace(/\.(woff2?|ttf|otf)$/i, '').trim() || '本地字体';
            const displayName = localFontNameIn.value.trim() || baseName;
            const id = `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            const fam = sanitizeFontFamilyCss(`UsbLocal_${id}`) || `UsbLocal_${Date.now()}`;
            HOST_FONT.fonts.unshift({
              id,
              name: displayName,
              fontFamily: fam,
              kind: 'local',
              sourceType: 'local',
              url: '',
              dataUrl,
              fileName: file.name,
              format: guessFontFormatFromName(file.name || file.type),
              sizeBytes: file.size,
              createdAt: Date.now(),
            });
            HOST_FONT.activeFontId = id;
            localFontNameIn.value = '';
            updateDirtyFlag();
            await persistFonts();
            applyFontOverrides();
            await persistActiveState();
            renderFontsPage();
            toast(`已上传并应用本地字体「${displayName}」(${mb}MB)`, 'success');
          } catch (_) {
            toast('保存本地字体失败，可能是浏览器存储空间不足', 'error');
          }
        };
        reader.readAsDataURL(file);
      });

      const fileFontJsonInput = h('input');
      fileFontJsonInput.type = 'file';
      fileFontJsonInput.accept = '.json,application/json';
      fileFontJsonInput.hidden = true;
      fileFontJsonInput.addEventListener('change', () => {
        const file = fileFontJsonInput.files && fileFontJsonInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const data = JSON.parse(String(reader.result || '{}'));
            const list = Array.isArray(data.fonts) ? data.fonts : (Array.isArray(data) ? data : []);
            const count = mergeImportedFonts(list);
            if (!count) {
              toast('未识别到有效的字体库数据', 'warning');
              return;
            }
            if (data.activeFontId && HOST_FONT.fonts.some((f) => f.id === data.activeFontId)) {
              HOST_FONT.activeFontId = data.activeFontId;
              if (data.fontScope === 'chat' || data.fontScope === 'all') HOST_FONT.fontScope = data.fontScope;
            }
            if (data.fontTypo && typeof data.fontTypo === 'object') {
              HOST_FONT.fontTypo = cloneFontTypo(data.fontTypo);
            }
            await persistFonts();
            applyFontOverrides();
            await persistActiveState();
            renderFontsPage();
            toast(`已导入 ${count} 款字体`, 'success');
          } catch (_) {
            toast('字体 JSON 解析失败', 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
      });
      paneFonts.append(fileFontInput, fileFontJsonInput);

      function isFontFileName(name) {
        return /\.(woff2?|ttf|otf)$/i.test(String(name || '').trim());
      }

      function normalizeFontUrl(raw) {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/^\/\//.test(s)) return `https:${s}`;
        return s;
      }

      function extractFontNameFromUrlFallback(urlStr) {
        try {
          const u = new URL(urlStr);
          const families = u.searchParams.getAll('family');
          if (families && families.length) {
            const first = String(families[0]).split(':')[0].replace(/\+/g, ' ').trim();
            if (first) return first;
          }
          const segs = u.pathname.split('/').filter(Boolean);
          for (let i = segs.length - 1; i >= 0; i--) {
            const seg = decodeURIComponent(segs[i] || '').trim();
            if (!seg || /^(result\.css|index\.css|style\.css|font\.css|css2?|v\d+)$/i.test(seg)) continue;
            const clean = seg.replace(/\.(css|woff2?|ttf|otf)$/i, '').replace(/[_-]+/g, ' ').trim();
            if (clean) return clean;
          }
        } catch (_) {}
        return '';
      }

      function extractFontFamiliesFromCssText(cssText) {
        const out = [];
        const seen = new Set();
        const re = /font-family\s*:\s*([^;}{]+)/gi;
        let m;
        while ((m = re.exec(String(cssText || ''))) !== null) {
          const parts = String(m[1] || '').split(',');
          for (const p of parts) {
            const cleaned = p.trim().replace(/^['"]+|['"]+$/g, '').trim();
            if (!cleaned) continue;
            if (/^(inherit|initial|unset|sans-serif|serif|monospace|cursive|fantasy|system-ui|-apple-system)$/i.test(cleaned)) continue;
            const key = cleaned.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              out.push(cleaned);
            }
          }
        }
        return out;
      }

      function parseFontLinkInput(rawInput) {
        const raw = String(rawInput || '').trim();
        if (!raw) return { url: '', sourceType: 'css', extractedFamily: '' };
        let url = '';
        let extractedFamily = '';

        const linkHref = raw.match(/href\s*=\s*['"]([^'"]+)['"]/i);
        if (linkHref && linkHref[1]) url = linkHref[1].trim();

        if (!url) {
          const impUrl = raw.match(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)['"]?\s*\)?/i);
          if (impUrl && impUrl[1]) url = impUrl[1].trim();
        }

        if (!url) {
          const anyHttp = raw.match(/(https?:\/\/[^\s'")<>]+|\/\/[^\s'")<>]+)/i);
          if (anyHttp && anyHttp[1]) url = anyHttp[1].trim();
        }

        url = normalizeFontUrl(url);
        const cssFamilies = extractFontFamiliesFromCssText(raw);
        if (cssFamilies.length) extractedFamily = cssFamilies[0];
        if (!extractedFamily && url) extractedFamily = extractFontNameFromUrlFallback(url);

        const isDirect = Boolean(url && /\.(woff2?|ttf|otf)(\?.*|#.*)?$/i.test(url));
        return {
          url,
          sourceType: isDirect ? 'direct' : 'css',
          extractedFamily,
        };
      }

      async function fetchCssFontFamily(cssUrl) {
        try {
          const resp = await win.fetch(cssUrl, { mode: 'cors', credentials: 'omit' });
          if (!resp.ok) return '';
          const txt = await resp.text();
          const families = extractFontFamiliesFromCssText(txt);
          return families[0] || '';
        } catch (_) {
          return '';
        }
      }

      function syncFontAddPanelUI() {
        const isUrl = FSTATE.fontAddMode !== 'local';
        const collapsed = Boolean(FSTATE.fontAddCollapsed);
        if (fontModeUrlBtn) fontModeUrlBtn.classList.toggle('is-active', isUrl);
        if (fontModeLocalBtn) fontModeLocalBtn.classList.toggle('is-active', !isUrl);
        if (fontUrlPanel) fontUrlPanel.classList.toggle('is-hidden', collapsed || !isUrl);
        if (fontLocalPanel) fontLocalPanel.classList.toggle('is-hidden', collapsed || isUrl);
        if (fontCollapseBtn) fontCollapseBtn.textContent = collapsed ? '展开' : '收起';
      }

      function renderFontsPage() {
        if (!fontsList) return;
        const activeRec = findActiveFontRecord();
        if (fontsStatus) {
          fontsStatus.textContent = activeRec
            ? (activeRec.kind === 'local' ? activeRec.name : `${activeRec.name}（${activeRec.fontFamily}）`)
            : '跟随美化默认';
        }
        if (fontResetBtn) {
          fontResetBtn.disabled = !activeRec;
        }
        if (fontScopeSeg) {
          fontScopeSeg.querySelectorAll('.dlb-seg-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.scope === (HOST_FONT.fontScope === 'chat' ? 'chat' : 'all'));
          });
        }
        syncFontAddPanelUI();
        if (typeof syncFontTypoUI === 'function') syncFontTypoUI();

        const list = HOST_FONT.fonts || [];
        if (fontsCountSub) fontsCountSub.textContent = `${list.length} 款`;
        fontsList.textContent = '';

        if (!list.length) {
          fontsList.append(
            h('div', 'dlb-empty', '字体库还是空的\n可在上方切换「在线链接」或「本地上传」添加字体')
          );
          return;
        }

        const frag = doc.createDocumentFragment();
        list.forEach((rec) => {
          const isActive = HOST_FONT.activeFontId === rec.id;
          const card = h('div', 'dlb-card dlb-font-card' + (isActive ? ' is-active' : ''));

          const head = h('div', 'dlb-font-head');
          const nameEl = h('span', 'dlb-font-name', rec.name || rec.fontFamily);
          const badges = h('div', 'dlb-font-badges');
          badges.append(h('span', 'dlb-font-badge', rec.kind === 'local' ? '本地' : '链接'));
          if (rec.kind === 'local' && rec.sizeBytes > 0) {
            const mb = (rec.sizeBytes / (1024 * 1024)).toFixed(2);
            const szBadge = h('span', 'dlb-font-badge' + (rec.sizeBytes > FONT_LARGE_WARN_BYTES ? ' is-warn' : ''), `${mb}MB`);
            badges.append(szBadge);
          }
          if (isActive) badges.append(h('span', 'dlb-font-badge is-using', '使用中'));
          head.append(nameEl, badges);

          const metaText = rec.kind === 'local'
            ? (rec.fileName ? `本地字体 · ${rec.fileName}` : `font-family: ${rec.fontFamily}`)
            : `font-family: ${rec.fontFamily} · ${rec.url}`;
          const metaEl = h('div', 'dlb-font-meta', metaText);
          metaEl.title = metaText;

          const previewEl = h('div', 'dlb-font-preview', '微风轻拂字里行间 · AaBbCc 123456');
          if (isActive) {
            previewEl.style.fontFamily = `"${sanitizeFontFamilyCss(rec.fontFamily)}", var(--dlb-sans)`;
          }

          const actRow = h('div', 'dlb-font-actions');
          const useBtn = h('button', 'dlb-btn is-sm' + (isActive ? '' : ' is-primary'), isActive ? '取消使用' : '应用字体');
          useBtn.type = 'button';
          useBtn.addEventListener('click', async () => {
            HOST_FONT.activeFontId = isActive ? '' : rec.id;
            updateDirtyFlag();
            applyFontOverrides();
            await persistActiveState();
            renderFontsPage();
            toast(isActive ? '已恢复主题默认字体' : `已应用字体「${rec.name}」`, 'success');
          });

          const editBtn = h('button', 'dlb-btn is-sm');
          editBtn.type = 'button';
          editBtn.title = '重命名 / 编辑字体名';
          editBtn.innerHTML = `${ICONS.edit}<span>改名</span>`;
          editBtn.addEventListener('click', () => openEditFontPopup(rec));

          const delBtn = h('button', 'dlb-btn is-sm is-danger');
          delBtn.type = 'button';
          delBtn.title = '删除该字体';
          delBtn.style.flex = '0 0 30px';
          delBtn.innerHTML = ICONS.trash;
          delBtn.addEventListener('click', () => openDeleteFontPopup(rec));

          actRow.append(useBtn, editBtn, delBtn);
          card.append(head, metaEl, previewEl, actRow);
          frag.append(card);
        });
        fontsList.append(frag);
      }

      function openEditFontPopup(rec) {
        const title = h('div', 'dlb-pop-title', '编辑字体名称');
        const desc = h(
          'div',
          'dlb-pop-desc',
          rec.kind === 'url'
            ? '可修改显示名称；若网页字体未生效，请核对 CSS 中的实际 font-family 名称。'
            : '可修改该本地字体在列表中的自定义名称。'
        );
        const nameIn = h('input', 'dlb-input');
        nameIn.type = 'text';
        nameIn.placeholder = '显示名称';
        nameIn.value = rec.name || '';

        const famIn = h('input', 'dlb-input');
        famIn.type = 'text';
        famIn.placeholder = 'font-family 名称';
        famIn.value = rec.fontFamily || '';

        [nameIn, famIn].forEach((el) => el.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') okBtn.click();
          if (e.key === 'Escape') closePopup();
        }));

        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);
        const okBtn = h('button', 'dlb-btn is-primary', '保存');
        okBtn.type = 'button';
        okBtn.addEventListener('click', async () => {
          const cleanName = nameIn.value.trim();
          const cleanFam = sanitizeFontFamilyCss(famIn.value.trim() || cleanName);
          if (!cleanName || !cleanFam) {
            toast('字体名称不能为空', 'warning');
            return;
          }
          rec.name = cleanName;
          rec.fontFamily = cleanFam;
          await persistFonts();
          if (HOST_FONT.activeFontId === rec.id) applyFontOverrides();
          renderFontsPage();
          closePopup();
          toast(`已更新字体「${cleanName}」`, 'success');
        });
        btns.append(cancelBtn, okBtn);
        showPopup(rec.kind === 'url' ? [title, desc, nameIn, famIn, btns] : [title, desc, nameIn, btns]);
      }

      function openDeleteFontPopup(rec) {
        const title = h('div', 'dlb-pop-title', '删除字体');
        const desc = h('div', 'dlb-pop-desc', `确定要从浏览器字体库中删除「${rec.name}」吗？${HOST_FONT.activeFontId === rec.id ? '删除后将自动恢复默认字体。' : ''}`);
        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);
        const okBtn = h('button', 'dlb-btn is-danger', '确认删除');
        okBtn.type = 'button';
        okBtn.addEventListener('click', async () => {
          HOST_FONT.fonts = (HOST_FONT.fonts || []).filter((f) => f && f.id !== rec.id);
          if (HOST_FONT.activeFontId === rec.id) {
            HOST_FONT.activeFontId = '';
            updateDirtyFlag();
            applyFontOverrides();
            await persistActiveState();
          }
          await persistFonts();
          renderFontsPage();
          closePopup();
          toast(`已删除字体「${rec.name}」`, 'info');
        });
        btns.append(cancelBtn, okBtn);
        showPopup([title, desc, btns]);
      }

      return {
        pane: paneFonts,
        onShow() {
          renderFontsPage();
        },
        onRefresh() {
          applyFontOverrides();
          renderFontsPage();
          toast('已刷新字体库', 'info');
        },
        onThemeChanged() {
          renderFontsPage();
        },
        onThemeStateChanged() {
          if (isTabActive('fonts')) renderFontsPage();
        },
        onFontsChanged() {
          renderFontsPage();
        },
        dispose() {
          while (modCleanups.length) {
            try { modCleanups.pop()(); } catch (_) {}
          }
        },
      };
    },
  });
})();
