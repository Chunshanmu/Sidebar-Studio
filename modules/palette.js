// SidebarStudio 扩展模块 · 主题调色 (Palette)
// 上传至 GitHub 仓库 modules/palette.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'palette',
    tabId: 'palette',
    label: 'Palette',
    zhLabel: '主题调色',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, toast, ICONS,
        SMART_THEME_FIELDS, ST_NATIVE_CATEGORIES,
        showPopup, closePopup, openExportThemePopup,
        clamp, getLuminance, hslToHex, cssColorToHex, parseAnyColorToHex,
        parseCssColorRgba, formatColorWithAlpha,
        createHslPickerWidget, generateHarmonyPalette, remapColorToTargetTheme,
        nativePaletteState, hasAnyPaletteOverride, applyPaletteOverrides,
        readNativeThemeColors, syncSidebarThemeColors,
        getThemeCssText, scanThemeColors,
        updateDirtyFlag, persistActiveState, persistUiPrefs,
        getPalette, setPalette,
        getSidebarFixedColor, setSidebarFixedColor,
        getPalHardcodedMode, setPalHardcodedMode,
        getCachedNativeThemeColors,
      } = api;

      const HOST_PAL = {
        get palette() { return typeof getPalette === 'function' ? getPalette() : nativePaletteState(); },
        set palette(v) { if (typeof setPalette === 'function') setPalette(v); },
        get sidebarFixedColor() { return typeof getSidebarFixedColor === 'function' ? Boolean(getSidebarFixedColor()) : false; },
        set sidebarFixedColor(v) { if (typeof setSidebarFixedColor === 'function') setSidebarFixedColor(Boolean(v)); },
        get palHardcodedMode() { return typeof getPalHardcodedMode === 'function' ? getPalHardcodedMode() : 'cluster'; },
        set palHardcodedMode(v) { if (typeof setPalHardcodedMode === 'function') setPalHardcodedMode(v); },
      };

      const PSTATE = {
        palAllExpanded: false,
        palCollapsedCats: new Set(),
        palSelectorCategory: 'ALL',
        palSelectorSearch: '',
      };

      const PUI = {
        palLivePreviewUpdaters: [],
      };

      const panePalette = h('div', 'dlb-pane');

      const palAutoCard = h('div', 'dlb-card');
      const palAutoHead = h('div', 'dlb-img-head');
      palAutoHead.style.marginBottom = '8px';
      palAutoHead.append(h('span', 'dlb-img-title', '全局色系一键换色'));
      const palResetBtn = h('button', 'dlb-btn is-sm');
      palResetBtn.type = 'button';
      palResetBtn.innerHTML = `${ICONS.reset}<span>跟随美化</span>`;
      palResetBtn.addEventListener('click', async () => {
        HOST_PAL.palette = nativePaletteState();
        applyPaletteOverrides();
        syncPalettePageUI();
        updateDirtyFlag();
        await persistActiveState();
        toast('已恢复跟随当前配套美化原色', 'info');
      });
      palAutoHead.append(palResetBtn);

      const palHslWidget = createHslPickerWidget({
        initialHex: hslToHex(HOST_PAL.palette.hue ?? 40, HOST_PAL.palette.sat ?? 16, HOST_PAL.palette.lig ?? 95),
        onLiveChange: ({ h: nh, s: ns, l: nl }) => {
          applyAutoHarmony(nh, ns, nl);
        },
      });
      PUI.palHslWidget = palHslWidget;

      const presetGrid = h('div', 'dlb-preset-grid');
      presetGrid.style.marginTop = '10px';
      const SIMPLE_PRESETS = [
        { name: '跟随美化原色', isNative: true },
        { name: '纯灰纸质', hex: '#EBEBEB' },
        { name: '抹茶青纸', hex: '#EDF2EC' },
        { name: '海盐灰蓝', hex: '#EBF0F5' },
        { name: '樱粉信笺', hex: '#F6ECEE' },
        { name: '燕麦拿铁', hex: '#F3ECE4' },
        { name: '暮夜炭灰', hex: '#1F1F21' },
        { name: '午夜深蓝', hex: '#1B2433' },
      ];
      SIMPLE_PRESETS.forEach((pr) => {
        const btn = h('button', 'dlb-preset-item');
        btn.type = 'button';
        const sw = h('span', 'dlb-preset-swatch');
        if (pr.isNative) {
          sw.style.background = getCachedNativeThemeColors().topbar;
          PUI.nativePresetSwatch = sw;
        } else {
          sw.style.background = pr.hex;
        }
        btn.append(sw, h('span', null, pr.name));
        btn.addEventListener('click', async () => {
          if (pr.isNative) {
            HOST_PAL.palette = nativePaletteState();
            applyPaletteOverrides();
            syncPalettePageUI();
            updateDirtyFlag();
            await persistActiveState();
            toast('已切换为「跟随美化原色」', 'info');
            return;
          }
          palHslWidget.setHex(pr.hex, true);
          toast(`已应用色系「${pr.name}」`, 'success');
        });
        presetGrid.append(btn);
      });

      const palExportRow = h('div', 'dlb-btn-row');
      palExportRow.style.marginTop = '10px';
      const exportThemeFromPalBtn = h('button', 'dlb-btn is-sm is-primary');
      exportThemeFromPalBtn.type = 'button';
      exportThemeFromPalBtn.style.flex = '1';
      exportThemeFromPalBtn.innerHTML = `${ICONS.download}<span>导出美化 (.json)</span>`;
      exportThemeFromPalBtn.addEventListener('click', () => openExportThemePopup());
      palExportRow.append(exportThemeFromPalBtn);

      const palModeBar = h('div', 'usb-pal-mode-bar');
      const palModeSoftBtn = h('button', 'usb-pal-mode-btn' + (!HOST_PAL.palette.rawMode ? ' is-active' : ''), '柔和护眼');
      palModeSoftBtn.type = 'button';
      palModeSoftBtn.title = '保留原美化条纹与层次，气泡保持柔和浅色';
      const palModeRawBtn = h('button', 'usb-pal-mode-btn' + (HOST_PAL.palette.rawMode ? ' is-active' : ''), '原色直出');
      palModeRawBtn.type = 'button';
      palModeRawBtn.title = '不加柔和滤镜，直接按滑块原色调色';
      const setPalRawMode = (raw) => {
        HOST_PAL.palette.rawMode = !!raw;
        palModeSoftBtn.classList.toggle('is-active', !HOST_PAL.palette.rawMode);
        palModeRawBtn.classList.toggle('is-active', HOST_PAL.palette.rawMode);
        if (HOST_PAL.palette.globalShift) {
          applyAutoHarmony(HOST_PAL.palette.hue ?? 40, HOST_PAL.palette.sat ?? 16, HOST_PAL.palette.lig ?? 95);
        } else {
          schedulePalettePersist();
        }
        toast(HOST_PAL.palette.rawMode ? '已切换：原色直出（无滤镜）' : '已切换：柔和护眼（保留层次）', 'info');
      };
      palModeSoftBtn.addEventListener('click', () => setPalRawMode(false));
      palModeRawBtn.addEventListener('click', () => setPalRawMode(true));
      PUI.palModeSoftBtn = palModeSoftBtn;
      PUI.palModeRawBtn = palModeRawBtn;
      palModeBar.append(palModeSoftBtn, palModeRawBtn);

      const palScopeBar = h('div', 'usb-pal-mode-bar');
      const palScopeAllBtn = h('button', 'usb-pal-mode-btn' + (!HOST_PAL.sidebarFixedColor ? ' is-active' : ''), '修改全部（含侧边栏）');
      palScopeAllBtn.type = 'button';
      palScopeAllBtn.title = '默认模式：调色盘同时修改美化与侧边栏配色';
      const palScopeThemeOnlyBtn = h('button', 'usb-pal-mode-btn' + (HOST_PAL.sidebarFixedColor ? ' is-active' : ''), '仅改美化（侧边栏黑白灰）');
      palScopeThemeOnlyBtn.type = 'button';
      palScopeThemeOnlyBtn.title = '只调整美化配色，侧边栏固定保持简约黑白灰，防止配色冲突看不清';
      const setSidebarColorScope = (fixedMono) => {
        HOST_PAL.sidebarFixedColor = Boolean(fixedMono);
        palScopeAllBtn.classList.toggle('is-active', !HOST_PAL.sidebarFixedColor);
        palScopeThemeOnlyBtn.classList.toggle('is-active', HOST_PAL.sidebarFixedColor);
        syncSidebarThemeColors();
        persistUiPrefs();
        toast(
          HOST_PAL.sidebarFixedColor
            ? '已开启：仅改美化，侧边栏固定为简约黑白灰'
            : '已切换：修改全部（美化与侧边栏同步调色）',
          'info'
        );
      };
      palScopeAllBtn.addEventListener('click', () => setSidebarColorScope(false));
      palScopeThemeOnlyBtn.addEventListener('click', () => setSidebarColorScope(true));
      PUI.palScopeAllBtn = palScopeAllBtn;
      PUI.palScopeThemeOnlyBtn = palScopeThemeOnlyBtn;
      palScopeBar.append(palScopeAllBtn, palScopeThemeOnlyBtn);

      palAutoCard.append(palAutoHead, palScopeBar, palModeBar, palHslWidget.el, presetGrid, palExportRow);

      const palDynamicBox = h('div');
      palDynamicBox.style.display = 'flex';
      palDynamicBox.style.flexDirection = 'column';
      palDynamicBox.style.gap = '10px';
      PUI.palDynamicBox = palDynamicBox;
      panePalette.append(palAutoCard, palDynamicBox);

      function syncPalettePageUI() {
        if (!hasAnyPaletteOverride(HOST_PAL.palette)) {
          const native = nativePaletteState();
          HOST_PAL.palette.hue = native.hue;
          HOST_PAL.palette.sat = native.sat;
          HOST_PAL.palette.lig = native.lig;
          HOST_PAL.palette.colors = native.colors;
        } else {
          readNativeThemeColors();
        }
        syncSidebarThemeColors();

        const pal = HOST_PAL.palette;
        if (PUI.palHslWidget) {
          PUI.palHslWidget.setHsl(pal.hue ?? 40, pal.sat ?? 16, pal.lig ?? 95, false);
        }
        if (PUI.palModeSoftBtn && PUI.palModeRawBtn) {
          const isRaw = Boolean(pal.rawMode);
          PUI.palModeSoftBtn.classList.toggle('is-active', !isRaw);
          PUI.palModeRawBtn.classList.toggle('is-active', isRaw);
        }
        if (PUI.palScopeAllBtn && PUI.palScopeThemeOnlyBtn) {
          const fixed = Boolean(HOST_PAL.sidebarFixedColor);
          PUI.palScopeAllBtn.classList.toggle('is-active', !fixed);
          PUI.palScopeThemeOnlyBtn.classList.toggle('is-active', fixed);
        }
        if (PUI.nativePresetSwatch) {
          PUI.nativePresetSwatch.style.background = getCachedNativeThemeColors().topbar || getCachedNativeThemeColors().accent;
        }
        renderUniversalPaletteSections();
      }

      let palettePersistTimer = null;
      function schedulePalettePersist() {
        clearTimeout(palettePersistTimer);
        palettePersistTimer = win.setTimeout(() => {
          updateDirtyFlag();
          persistActiveState();
        }, 280);
      }

      function getLiveSmartThemeHex(varName, nativeHex, pal) {
        if (pal && pal.smartOverrides && pal.smartOverrides[varName]) {
          return parseAnyColorToHex(pal.smartOverrides[varName]) || nativeHex;
        }
        if (pal && pal.enabled && pal.globalShift && pal.colors) {
          const c = pal.colors;
          const map = {
            '--SmartThemeBodyColor': c.textMain,
            '--SmartThemeEmColor': c.textMuted,
            '--SmartThemeQuoteColor': c.accent,
            '--SmartThemeUnderlineColor': c.accent,
            '--SmartThemeFastUIBGColor': c.bg,
            '--SmartThemeChatTintColor': c.bg,
            '--SmartThemeBlurTintColor': c.card,
            '--SmartThemeBotMesBlurTintColor': c.card,
            '--SmartThemeUserMesBlurTintColor': c.topbar,
            '--SmartThemeShadowColor': c.surface,
            '--SmartThemeBorderColor': c.border,
          };
          if (map[varName]) return map[varName].toUpperCase();
        }
        return nativeHex;
      }

      function getLiveRemappedHex(origHex, pal, isTextProp = false, clusterMemberMap = null) {
        const up = String(origHex || '#888888').toUpperCase();
        if (clusterMemberMap && clusterMemberMap.has(up)) {
          return String(clusterMemberMap.get(up)).toUpperCase();
        }
        if (pal && pal.enabled && pal.globalShift) {
          const parsed = parseCssColorRgba(up);
          if (parsed) {
            const sourceIsDark = getLuminance(getCachedNativeThemeColors().bg) < 0.44;
            const remapped = remapColorToTargetTheme(parsed, pal.hue, pal.sat, pal.lig, sourceIsDark, Boolean(pal.rawMode), isTextProp);
            const rHex = parseAnyColorToHex(remapped);
            if (rHex) return rHex.toUpperCase();
          }
        }
        return up;
      }

      function refreshPaletteLivePreviews() {
        if (!Array.isArray(PUI.palLivePreviewUpdaters) || !PUI.palLivePreviewUpdaters.length) return;
        PUI.palLivePreviewUpdaters.forEach((fn) => {
          try { fn(); } catch (_) {}
        });
      }

      function applyAutoHarmony(hue, sat, lig) {
        HOST_PAL.palette.enabled = true;
        HOST_PAL.palette.globalShift = true;
        HOST_PAL.palette.hue = clamp(Math.round(hue), 0, 360);
        HOST_PAL.palette.sat = clamp(Math.round(sat), 0, 100);
        HOST_PAL.palette.lig = clamp(Math.round(lig), 0, 100);
        HOST_PAL.palette.colors = generateHarmonyPalette(HOST_PAL.palette.hue, HOST_PAL.palette.sat, HOST_PAL.palette.lig, Boolean(HOST_PAL.palette.rawMode));
        syncSidebarThemeColors();
        applyPaletteOverrides(true);
        refreshPaletteLivePreviews();
        schedulePalettePersist();
      }

      function openUniversalColorPicker({ title, currentHex, nativeHex, onApply, onReset }) {
        let workingHex = currentHex || nativeHex || '#888888';

        const headRow = h('div', 'dlb-img-head');
        headRow.append(h('div', 'dlb-pop-title', title));
        const resetOneBtn = h('button', 'dlb-btn is-sm', '恢复原色');
        resetOneBtn.type = 'button';
        headRow.append(resetOneBtn);

        const picker = createHslPickerWidget({
          initialHex: workingHex,
          onLiveChange: ({ hex }) => {
            workingHex = hex;
            if (typeof onApply === 'function') onApply(hex, true);
          },
        });

        resetOneBtn.addEventListener('click', () => {
          if (typeof onReset === 'function') onReset();
          closePopup();
        });

        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => {
          if (typeof onApply === 'function') onApply(currentHex, false, true);
          closePopup();
        });

        const okBtn = h('button', 'dlb-btn is-primary', '应用颜色');
        okBtn.type = 'button';
        okBtn.addEventListener('click', async () => {
          if (typeof onApply === 'function') onApply(workingHex, false, false);
          applyPaletteOverrides(false);
          updateDirtyFlag();
          await persistActiveState();
          renderUniversalPaletteSections();
          closePopup();
        });
        btns.append(cancelBtn, okBtn);
        showPopup([headRow, picker.el, btns]);
      }

      function renderUniversalPaletteSections() {
        if (!PUI.palDynamicBox) return;
        PUI.palDynamicBox.textContent = '';
        PUI.palLivePreviewUpdaters = [];

        const origCss = getThemeCssText();
        const scan = scanThemeColors(origCss);
        const pal = HOST_PAL.palette;
        const frag = doc.createDocumentFragment();

        const buildClusterMemberMap = () => {
          const m = new Map();
          const lit = pal.literalOverrides || {};
          if (!Object.keys(lit).length) return m;
          (scan.clusters || []).forEach((cl) => {
            if (lit[cl.key]) cl.members.forEach((mh) => m.set(mh.toUpperCase(), lit[cl.key]));
          });
          for (const [k, v] of Object.entries(lit)) m.set(k.toUpperCase(), v);
          return m;
        };

        if (scan.cssVars.length) {
          const card = h('div', 'dlb-card');
          const head = h('div', 'dlb-img-head');
          head.style.marginBottom = '6px';
          head.append(
            h('span', 'dlb-img-title', `主题色彩变量 (${scan.cssVars.length})`),
            h('span', 'dlb-pill', '自动扫描')
          );
          card.append(head);

          scan.cssVars.forEach((v) => {
            const getCurHex = () => {
              const ov = pal.varOverrides && pal.varOverrides[v.varName];
              if (ov) return parseAnyColorToHex(ov) || v.hex;
              return getLiveRemappedHex(v.hex, pal, v.role === '文字', buildClusterMemberMap());
            };
            const overridden = pal.varOverrides && pal.varOverrides[v.varName];
            const curHex = getCurHex();
            const row = h('div', 'dlb-color-row');
            const info = h('div', 'dlb-color-info');
            info.append(
              h('div', 'dlb-color-name', `${v.varName.replace(/^--/, '')} · ${v.role}`),
              h('div', 'dlb-color-var', v.varName + (overridden ? ' (已改)' : ''))
            );
            const ctrl = h('div', 'dlb-color-ctrl');
            const hexSpan = h('span', 'dlb-hex-code', curHex);
            ctrl.append(hexSpan);
            const sw = h('button', 'dlb-swatch-btn');
            sw.type = 'button';
            sw.style.background = curHex;
            ctrl.append(sw);
            row.append(info, ctrl);
            PUI.palLivePreviewUpdaters.push(() => {
              const next = getCurHex();
              hexSpan.textContent = next;
              sw.style.background = next;
            });
            row.addEventListener('click', () => {
              const prevVal = pal.varOverrides[v.varName];
              openUniversalColorPicker({
                title: `调节 ${v.varName}`,
                currentHex: getCurHex(),
                nativeHex: v.hex,
                onApply: (hex, fast, isCancel) => {
                  if (isCancel) {
                    if (prevVal === undefined) delete pal.varOverrides[v.varName];
                    else pal.varOverrides[v.varName] = prevVal;
                    pal.enabled = hasAnyPaletteOverride(pal);
                    applyPaletteOverrides(false);
                    refreshPaletteLivePreviews();
                    return;
                  }
                  pal.enabled = true;
                  pal.varOverrides[v.varName] = formatColorWithAlpha(hex, v.alpha);
                  applyPaletteOverrides(fast);
                  refreshPaletteLivePreviews();
                },
                onReset: async () => {
                  delete pal.varOverrides[v.varName];
                  pal.enabled = hasAnyPaletteOverride(pal);
                  applyPaletteOverrides(false);
                  updateDirtyFlag();
                  await persistActiveState();
                  renderUniversalPaletteSections();
                  toast(`已还原 ${v.varName}`, 'info');
                },
              });
            });
            card.append(row);
          });
          frag.append(card);
        }

        if (scan.clusters.length || scan.ruleItems.length) {
          const card = h('div', 'dlb-card');
          const isSelectorMode = HOST_PAL.palHardcodedMode === 'selector';
          const litEditCount = Object.keys(pal.literalOverrides || {}).length;
          const ruleEditCount = Object.keys(pal.ruleOverrides || {}).length;

          const head = h('div', 'dlb-img-head');
          head.style.marginBottom = '8px';
          head.append(
            h('span', 'dlb-img-title', isSelectorMode ? `按类名逐项改色 (${scan.ruleItems.length})` : `高频硬编码主色 (${scan.clusters.length})`)
          );
          if ((isSelectorMode && ruleEditCount > 0) || (!isSelectorMode && litEditCount > 0)) {
            const clearBtn = h('button', 'dlb-text-rst', `还原已改 (${isSelectorMode ? ruleEditCount : litEditCount})`);
            clearBtn.type = 'button';
            clearBtn.addEventListener('click', async () => {
              if (isSelectorMode) pal.ruleOverrides = {};
              else pal.literalOverrides = {};
              pal.enabled = hasAnyPaletteOverride(pal);
              applyPaletteOverrides(false);
              updateDirtyFlag();
              await persistActiveState();
              renderUniversalPaletteSections();
              toast(isSelectorMode ? '已还原全部按类名修改的颜色' : '已还原全部色组替换', 'info');
            });
            head.append(clearBtn);
          } else {
            head.append(h('span', 'dlb-pill', isSelectorMode ? '原生类名识别' : '色组聚类'));
          }
          card.append(head);

          const viewModeBar = h('div', 'usb-pal-mode-bar');
          const btnCluster = h('button', 'usb-pal-mode-btn' + (!isSelectorMode ? ' is-active' : ''), `色组聚类 (${scan.clusters.length})`);
          btnCluster.type = 'button';
          btnCluster.title = '把相同或相近的色号合并为一组批量替换';
          const btnSelector = h('button', 'usb-pal-mode-btn' + (isSelectorMode ? ' is-active' : ''), `按类名逐项 (${scan.ruleItems.length})`);
          btnSelector.type = 'button';
          btnSelector.title = '不合并相同色号，按酒馆原生类名与自定义类名逐项列出';
          btnCluster.addEventListener('click', () => {
            if (HOST_PAL.palHardcodedMode === 'cluster') return;
            HOST_PAL.palHardcodedMode = 'cluster';
            persistUiPrefs();
            renderUniversalPaletteSections();
          });
          btnSelector.addEventListener('click', () => {
            if (HOST_PAL.palHardcodedMode === 'selector') return;
            HOST_PAL.palHardcodedMode = 'selector';
            persistUiPrefs();
            renderUniversalPaletteSections();
          });
          viewModeBar.append(btnCluster, btnSelector);
          card.append(viewModeBar);

          if (!isSelectorMode) {

            scan.clusters.forEach((cl) => {
              const getCurHex = () => {
                const ov = pal.literalOverrides && pal.literalOverrides[cl.key];
                if (ov) return ov.toUpperCase();
                return getLiveRemappedHex(cl.hex, pal, cl.role === '文字');
              };
              const overridden = pal.literalOverrides && pal.literalOverrides[cl.key];
              const curHex = getCurHex();
              const row = h('div', 'dlb-color-row');
              const info = h('div', 'dlb-color-info');
              info.append(
                h('div', 'dlb-color-name', `${cl.role}主色 · 出现 ${cl.count} 次`),
                h('div', 'dlb-color-var', `${cl.key}${cl.members.length > 1 ? ` (+${cl.members.length - 1} 相近色)` : ''}${overridden ? ' · 已替换' : ''}`)
              );
              const ctrl = h('div', 'dlb-color-ctrl');
              const hexSpan = h('span', 'dlb-hex-code', curHex);
              ctrl.append(hexSpan);
              const sw = h('button', 'dlb-swatch-btn');
              sw.type = 'button';
              sw.style.background = curHex;
              ctrl.append(sw);
              row.append(info, ctrl);
              PUI.palLivePreviewUpdaters.push(() => {
                const next = getCurHex();
                hexSpan.textContent = next;
                sw.style.background = next;
              });
              row.addEventListener('click', () => {
                const prevVal = pal.literalOverrides[cl.key];
                openUniversalColorPicker({
                  title: `替换${cl.role}色组 (${cl.key})`,
                  currentHex: getCurHex(),
                  nativeHex: cl.hex,
                  onApply: (hex, fast, isCancel) => {
                    if (isCancel) {
                      if (prevVal === undefined) delete pal.literalOverrides[cl.key];
                      else pal.literalOverrides[cl.key] = prevVal;
                      pal.enabled = hasAnyPaletteOverride(pal);
                      applyPaletteOverrides(false);
                      refreshPaletteLivePreviews();
                      return;
                    }
                    pal.enabled = true;
                    pal.literalOverrides[cl.key] = hex;
                    applyPaletteOverrides(fast);
                    refreshPaletteLivePreviews();
                  },
                  onReset: async () => {
                    delete pal.literalOverrides[cl.key];
                    pal.enabled = hasAnyPaletteOverride(pal);
                    applyPaletteOverrides(false);
                    updateDirtyFlag();
                    await persistActiveState();
                    renderUniversalPaletteSections();
                    toast(`已还原色组 ${cl.key}`, 'info');
                  },
                });
              });
              card.append(row);
            });
          } else {

            pal.ruleOverrides = pal.ruleOverrides || {};
            const allItems = scan.ruleItems || [];

            const toolsWrap = h('div', 'usb-pal-sel-tools');
            const searchRow = h('div', 'usb-pal-sel-search-row');
            const selSearchIn = h('input', 'dlb-input');
            selSearchIn.type = 'search';
            selSearchIn.placeholder = '搜索类名、部位（如 输入框）或色号…';
            selSearchIn.value = PSTATE.palSelectorSearch || '';
            selSearchIn.addEventListener('keydown', (e) => e.stopPropagation());

            const expToggleBtn = h('button', 'dlb-btn is-sm', PSTATE.palAllExpanded ? '全收起' : '全展开');
            expToggleBtn.type = 'button';
            expToggleBtn.style.flex = '0 0 auto';

            searchRow.append(selSearchIn, expToggleBtn);

            const catChipsWrap = h('div', 'dlb-chips');
            const listHost = h('div');

            const renderSelectorListBody = () => {
              const kw = String(PSTATE.palSelectorSearch || '').trim().toLowerCase();
              const editedKeys = new Set(Object.keys(pal.ruleOverrides || {}));

              const catCounts = new Map();
              let editedTotal = 0;
              allItems.forEach((it) => {
                catCounts.set(it.categoryId, (catCounts.get(it.categoryId) || 0) + 1);
                if (editedKeys.has(it.key)) editedTotal++;
              });

              if (
                PSTATE.palSelectorCategory !== 'ALL' &&
                PSTATE.palSelectorCategory !== 'EDITED' &&
                !catCounts.has(PSTATE.palSelectorCategory)
              ) {
                PSTATE.palSelectorCategory = 'ALL';
              }
              if (PSTATE.palSelectorCategory === 'EDITED' && editedTotal === 0) {
                PSTATE.palSelectorCategory = 'ALL';
              }

              catChipsWrap.textContent = '';
              const addCatChip = (label, key) => {
                const b = h('button', 'dlb-chip' + (PSTATE.palSelectorCategory === key ? ' is-active' : ''), label);
                b.type = 'button';
                b.addEventListener('click', () => {
                  PSTATE.palSelectorCategory = key;
                  renderSelectorListBody();
                });
                catChipsWrap.append(b);
              };
              addCatChip(`全部 (${allItems.length})`, 'ALL');
              if (editedTotal > 0) addCatChip(`已改 (${editedTotal})`, 'EDITED');
              ST_NATIVE_CATEGORIES.forEach((cat) => {
                const cnt = catCounts.get(cat.id) || 0;
                if (cnt > 0) addCatChip(`${cat.label} (${cnt})`, cat.id);
              });

              const filtered = allItems.filter((it) => {
                if (PSTATE.palSelectorCategory === 'EDITED' && !editedKeys.has(it.key)) return false;
                if (
                  PSTATE.palSelectorCategory !== 'ALL' &&
                  PSTATE.palSelectorCategory !== 'EDITED' &&
                  it.categoryId !== PSTATE.palSelectorCategory
                ) {
                  return false;
                }
                if (!kw) return true;
                const curHex = (pal.ruleOverrides[it.key] || it.hex).toLowerCase();
                return (
                  it.selector.toLowerCase().includes(kw) ||
                  it.nativeLabel.toLowerCase().includes(kw) ||
                  it.categoryLabel.toLowerCase().includes(kw) ||
                  it.prop.toLowerCase().includes(kw) ||
                  it.propRole.toLowerCase().includes(kw) ||
                  it.hex.toLowerCase().includes(kw) ||
                  curHex.includes(kw)
                );
              });

              listHost.textContent = '';
              if (!filtered.length) {
                listHost.append(h('div', 'dlb-empty', kw ? `未找到匹配「${PSTATE.palSelectorSearch.trim()}」的色号条目` : '当前分类下暂无硬编码色号'));
                return;
              }

              const byCat = new Map();
              filtered.forEach((it) => {
                if (!byCat.has(it.categoryId)) byCat.set(it.categoryId, []);
                byCat.get(it.categoryId).push(it);
              });

              const visibleCatIds = ST_NATIVE_CATEGORIES.map((c) => c.id).filter((id) => byCat.has(id));
              const bodyFrag = doc.createDocumentFragment();

              visibleCatIds.forEach((catId, catIdx) => {
                const catMeta = ST_NATIVE_CATEGORIES.find((c) => c.id === catId) || { id: catId, label: '其他', isNative: false };
                const items = byCat.get(catId) || [];
                const catEditedCnt = items.filter((x) => editedKeys.has(x.key)).length;
                const forceExpand = Boolean(kw || PSTATE.palSelectorCategory !== 'ALL' || visibleCatIds.length === 1);
                const isCollapsed = forceExpand
                  ? false
                  : (PSTATE.palCollapsedCats.has(catId) || (!PSTATE.palAllExpanded && catIdx > 0 && !PSTATE.palCollapsedCats.has(`__open_${catId}`)));

                const grp = h('div', 'usb-pal-cat-group' + (isCollapsed ? ' is-collapsed' : ''));
                const grpHead = h('div', 'usb-pal-cat-head');

                const left = h('div', 'usb-pal-cat-left');
                left.append(
                  h('span', 'usb-pal-cat-title', catMeta.label),
                  h('span', 'usb-pal-cat-tag' + (catMeta.isNative ? ' is-native' : ''), catMeta.isNative ? '酒馆原生' : '其他类')
                );

                const right = h('div', 'usb-pal-cat-right');
                const cntTxt = catEditedCnt > 0 ? `${items.length} 项 · 已改 ${catEditedCnt}` : `${items.length} 项`;
                const arrowSpan = h('span', null, isCollapsed ? '▸' : '▾');
                right.append(h('span', null, cntTxt), arrowSpan);

                grpHead.append(left, right);
                grpHead.addEventListener('click', () => {
                  const nowCol = grp.classList.toggle('is-collapsed');
                  arrowSpan.textContent = nowCol ? '▸' : '▾';
                  if (nowCol) {
                    PSTATE.palCollapsedCats.add(catId);
                    PSTATE.palCollapsedCats.delete(`__open_${catId}`);
                  } else {
                    PSTATE.palCollapsedCats.delete(catId);
                    PSTATE.palCollapsedCats.add(`__open_${catId}`);
                  }
                });

                const grpBody = h('div', 'usb-pal-cat-body');
                items.forEach((it) => {
                  const getCurHex = () => {
                    const ov = pal.ruleOverrides && pal.ruleOverrides[it.key];
                    if (ov) return ov.toUpperCase();
                    return getLiveRemappedHex(it.hex, pal, it.prop === 'color' || it.prop === 'svg:color', buildClusterMemberMap());
                  };
                  const overridden = pal.ruleOverrides && pal.ruleOverrides[it.key];
                  const curHex = getCurHex();
                  const row = h('div', 'dlb-color-row');
                  const info = h('div', 'dlb-color-info');
                  const titleStr = `${it.nativeLabel} · ${it.propRole}`;
                  const subStr = `${it.selector} · ${it.prop}${it.atRule ? ` (${it.atRule})` : ''}${overridden ? ' · 已改' : ''}`;
                  const nameEl = h('div', 'dlb-color-name', titleStr);
                  const varEl = h('div', 'usb-pal-sel-var', subStr);
                  varEl.title = `${it.selector} { ${it.prop}: ${it.rawToken} }${it.atRule ? `  [${it.atRule}]` : ''}`;
                  info.append(nameEl, varEl);

                  const ctrl = h('div', 'dlb-color-ctrl');
                  const hexSpan = h('span', 'dlb-hex-code', curHex);
                  ctrl.append(hexSpan);
                  const sw = h('button', 'dlb-swatch-btn');
                  sw.type = 'button';
                  sw.style.background = curHex;
                  ctrl.append(sw);
                  row.append(info, ctrl);
                  PUI.palLivePreviewUpdaters.push(() => {
                    const next = getCurHex();
                    hexSpan.textContent = next;
                    sw.style.background = next;
                  });

                  row.addEventListener('click', () => {
                    const prevVal = pal.ruleOverrides[it.key];
                    openUniversalColorPicker({
                      title: `${it.nativeLabel} · ${it.propRole}`,
                      currentHex: getCurHex(),
                      nativeHex: it.hex,
                      onApply: (hex, fast, isCancel) => {
                        if (isCancel) {
                          if (prevVal === undefined) delete pal.ruleOverrides[it.key];
                          else pal.ruleOverrides[it.key] = prevVal;
                          pal.enabled = hasAnyPaletteOverride(pal);
                          applyPaletteOverrides(false);
                          refreshPaletteLivePreviews();
                          return;
                        }
                        pal.enabled = true;
                        pal.ruleOverrides[it.key] = hex;
                        applyPaletteOverrides(fast);
                        refreshPaletteLivePreviews();
                      },
                      onReset: async () => {
                        delete pal.ruleOverrides[it.key];
                        pal.enabled = hasAnyPaletteOverride(pal);
                        applyPaletteOverrides(false);
                        updateDirtyFlag();
                        await persistActiveState();
                        renderUniversalPaletteSections();
                        toast(`已还原「${it.nativeLabel} · ${it.propRole}」`, 'info');
                      },
                    });
                  });
                  grpBody.append(row);
                });

                grp.append(grpHead, grpBody);
                bodyFrag.append(grp);
              });

              listHost.append(bodyFrag);
            };

            selSearchIn.addEventListener('input', () => {
              PSTATE.palSelectorSearch = selSearchIn.value;
              renderSelectorListBody();
            });
            expToggleBtn.addEventListener('click', () => {
              PSTATE.palAllExpanded = !PSTATE.palAllExpanded;
              PSTATE.palCollapsedCats.clear();
              if (!PSTATE.palAllExpanded) {
                ST_NATIVE_CATEGORIES.forEach((c) => PSTATE.palCollapsedCats.add(c.id));
              }
              expToggleBtn.textContent = PSTATE.palAllExpanded ? '全收起' : '全展开';
              renderSelectorListBody();
            });

            toolsWrap.append(searchRow, catChipsWrap);
            card.append(toolsWrap, listHost);
            renderSelectorListBody();
          }
          frag.append(card);
        }

        const smartCard = h('div', 'dlb-card');
        const sHead = h('div', 'dlb-img-head');
        sHead.style.marginBottom = '6px';
        sHead.append(
          h('span', 'dlb-img-title', '酒馆原生核心色槽'),
          h('span', 'dlb-pill', '全主题兜底')
        );
        smartCard.append(sHead);

        const rootCs = win.getComputedStyle(doc.documentElement);
        SMART_THEME_FIELDS.forEach((sf) => {
          const nativeRaw = rootCs.getPropertyValue(sf.varName).trim();
          const nativeHex = cssColorToHex(nativeRaw) || '#888888';
          const getCurHex = () => getLiveSmartThemeHex(sf.varName, nativeHex, pal);
          const overridden = pal.smartOverrides && pal.smartOverrides[sf.varName];
          const curHex = getCurHex();

          const row = h('div', 'dlb-color-row');
          const info = h('div', 'dlb-color-info');
          info.append(
            h('div', 'dlb-color-name', sf.label),
            h('div', 'dlb-color-var', sf.varName + (overridden ? ' (已改)' : ''))
          );
          const ctrl = h('div', 'dlb-color-ctrl');
          const hexSpan = h('span', 'dlb-hex-code', curHex);
          ctrl.append(hexSpan);
          const sw = h('button', 'dlb-swatch-btn');
          sw.type = 'button';
          sw.style.background = curHex;
          ctrl.append(sw);
          row.append(info, ctrl);
          PUI.palLivePreviewUpdaters.push(() => {
            const next = getCurHex();
            hexSpan.textContent = next;
            sw.style.background = next;
          });
          row.addEventListener('click', () => {
            const prevVal = pal.smartOverrides[sf.varName];
            openUniversalColorPicker({
              title: sf.label,
              currentHex: getCurHex(),
              nativeHex,
              onApply: (hex, fast, isCancel) => {
                if (isCancel) {
                  if (prevVal === undefined) delete pal.smartOverrides[sf.varName];
                  else pal.smartOverrides[sf.varName] = prevVal;
                  pal.enabled = hasAnyPaletteOverride(pal);
                  applyPaletteOverrides(false);
                  refreshPaletteLivePreviews();
                  return;
                }
                pal.enabled = true;
                pal.smartOverrides[sf.varName] = hex;
                applyPaletteOverrides(fast);
                refreshPaletteLivePreviews();
              },
              onReset: async () => {
                delete pal.smartOverrides[sf.varName];
                pal.enabled = hasAnyPaletteOverride(pal);
                applyPaletteOverrides(false);
                updateDirtyFlag();
                await persistActiveState();
                renderUniversalPaletteSections();
                toast(`已还原「${sf.label}」`, 'info');
              },
            });
          });
          smartCard.append(row);
        });
        frag.append(smartCard);

        PUI.palDynamicBox.append(frag);
      }

      return {
        pane: panePalette,
        onShow() {
          syncPalettePageUI();
        },
        onRefresh() {
          applyPaletteOverrides();
          syncPalettePageUI();
          toast('已同步当前美化色板', 'info');
        },
        onThemeChanged() {
          syncPalettePageUI();
        },
        onThemeStateChanged() {
          syncPalettePageUI();
        },
        dispose() {
          try { clearTimeout(palettePersistTimer); } catch (_) {}
          PUI.palLivePreviewUpdaters = [];
        },
      };
    },
  });
})();
