// SidebarStudio 扩展模块 · 创意工坊 (Lab)
// 上传至 GitHub 仓库 modules/lab.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'lab',
    tabId: 'lab',
    label: 'Lab',
    zhLabel: '创意工坊',
    version: '1.0',
    mount(api) {
      const {
        h, win, toast, ICONS, LAB_PRESETS,
        clamp, getLuminance, hexToRgba,
        defaultLabState, getActiveLabBaseColors, applyLabOverrides,
        openExportThemePopup, updateDirtyFlag, persistActiveState, syncRangeTrackPct,
        getLab, setLab,
      } = api;

      const HOST_LAB = {
        get lab() { return typeof getLab === 'function' ? getLab() : defaultLabState(); },
        set lab(v) { if (typeof setLab === 'function') setLab(v); },
      };

      const LUI = {
        labControls: null,
      };

      const paneLab = h('div', 'dlb-pane');

      const labWarnCard = h('div', 'usb-lab-warn');
      const labWarnHead = h('div', 'usb-lab-warn-head');
      labWarnHead.append(
        h('span', 'usb-lab-warn-title', '⚠ 实验性功能 · 谨慎使用'),
        h('span', 'usb-lab-beta-tag', '创意工坊')
      );
      labWarnCard.append(
        labWarnHead,
        h(
          'div',
          'usb-lab-warn-desc',
          '液态玻璃与 iOS 磨砂依赖 GPU 实时模糊重绘，在手机端容易导致发热、耗电加快或长对话滑动掉帧。建议按需开启、适当降低模糊度，如感发热请随时一键关闭。'
        )
      );

      const labMainCard = h('div', 'dlb-card');
      const labMainHead = h('div', 'dlb-img-head');
      labMainHead.style.marginBottom = '8px';
      const labMainTitle = h('span', 'dlb-img-title', '材质质感实验');
      const labLoadPill = h('span', 'usb-lab-load-pill is-off', '未开启 · 零额外耗电');
      labMainHead.append(labMainTitle, labLoadPill);

      const labPreviewStage = h('div', 'usb-lab-preview-stage');
      const labPreviewCard = h('div', 'usb-lab-preview-card');
      labPreviewCard.append(
        h('div', 'usb-lab-preview-title', 'Liquid Glass · 实时材质预览'),
        h('div', 'usb-lab-preview-sub', '保留顶栏与装饰图标，纯色美化也能透出通透玻璃感')
      );
      labPreviewStage.append(labPreviewCard);

      const labMasterRow = h('div', 'dlb-switch-row');
      labMasterRow.style.marginTop = '0';
      labMasterRow.style.paddingTop = '0';
      labMasterRow.style.borderTop = 'none';
      labMasterRow.style.marginBottom = '9px';
      const labMasterInfo = h('div');
      labMasterInfo.append(
        h('div', 'dlb-switch-title', '启用玻璃 / 磨砂材质'),
        h('div', 'dlb-switch-desc', '关闭后立即完全还原原美化，不留任何性能开销')
      );
      const labMasterCk = h('input', 'dlb-switch');
      labMasterCk.type = 'checkbox';
      labMasterCk.checked = Boolean(HOST_LAB.lab.enabled);
      labMasterCk.addEventListener('change', () => {
        HOST_LAB.lab.enabled = labMasterCk.checked;
        applyLabOverrides(false);
        syncLabPageUI();
        scheduleLabPersist();
        toast(
          HOST_LAB.lab.enabled
            ? '已开启实验性材质（注意手机发热情况，随时可关）'
            : '已关闭实验性材质，恢复原美化',
          HOST_LAB.lab.enabled ? 'info' : 'success'
        );
      });
      labMasterRow.append(labMasterInfo, labMasterCk);

      const labPresetGrid = h('div', 'dlb-preset-grid');
      const labPresetBtns = {};
      LAB_PRESETS.forEach((pr) => {
        const btn = h('button', 'usb-lab-preset-item');
        btn.type = 'button';
        const sw = h('span', 'usb-lab-preset-sw');
        sw.style.background = pr.swatchBg;
        const txt = h('div', 'usb-lab-preset-txt');
        txt.append(h('span', 'usb-lab-preset-name', pr.name), h('span', 'usb-lab-preset-sub', pr.sub));
        btn.append(sw, txt);
        btn.addEventListener('click', () => {
          HOST_LAB.lab = {
            ...HOST_LAB.lab,
            ...pr.cfg,
            enabled: true,
            presetId: pr.id,
            scope: { ...HOST_LAB.lab.scope },
          };
          applyLabOverrides(false);
          syncLabPageUI();
          scheduleLabPersist();
          toast(`已应用材质预设「${pr.name}」`, 'success');
        });
        labPresetBtns[pr.id] = btn;
        labPresetGrid.append(btn);
      });

      const labMainBtns = h('div', 'dlb-btn-row');
      labMainBtns.style.marginTop = '9px';
      const labResetBtn = h('button', 'dlb-btn is-sm');
      labResetBtn.type = 'button';
      labResetBtn.innerHTML = `${ICONS.reset}<span>一键关闭还原</span>`;
      labResetBtn.addEventListener('click', async () => {
        HOST_LAB.lab = defaultLabState();
        applyLabOverrides(false);
        syncLabPageUI();
        updateDirtyFlag();
        await persistActiveState();
        toast('已关闭创意工坊材质并还原默认参数', 'info');
      });
      const labExportBtn = h('button', 'dlb-btn is-sm is-primary');
      labExportBtn.type = 'button';
      labExportBtn.innerHTML = `${ICONS.download}<span>导出含材质美化</span>`;
      labExportBtn.addEventListener('click', () => openExportThemePopup());
      labMainBtns.append(labResetBtn, labExportBtn);

      labMainCard.append(labMainHead, labPreviewStage, labMasterRow, labPresetGrid, labMainBtns);

      const labTuneCard = h('div', 'dlb-card');
      const labTuneHead = h('div', 'dlb-img-head');
      labTuneHead.style.marginBottom = '8px';
      labTuneHead.append(
        h('span', 'dlb-img-title', '精细质感参数'),
        h('span', 'dlb-pill', '实时生效')
      );

      const labModeBar = h('div', 'usb-pal-mode-bar');
      const labModeBtns = {};
      [
        { id: 'liquid', label: '液态玻璃 (高光折射)' },
        { id: 'ios', label: 'iOS 磨砂 (柔和雾面)' },
      ].forEach((m) => {
        const b = h('button', 'usb-pal-mode-btn', m.label);
        b.type = 'button';
        b.addEventListener('click', () => {
          HOST_LAB.lab.enabled = true;
          HOST_LAB.lab.mode = m.id;
          HOST_LAB.lab.presetId = 'custom';
          applyLabOverrides(false);
          syncLabPageUI();
          scheduleLabPersist();
        });
        labModeBtns[m.id] = b;
        labModeBar.append(b);
      });

      const labTintBar = h('div', 'usb-lab-seg-3');
      const labTintBtns = {};
      [
        { id: 'auto', label: '跟随主题底' },
        { id: 'light', label: '浅白冰透' },
        { id: 'dark', label: '深烟暗玻' },
      ].forEach((tm) => {
        const b = h('button', 'usb-pal-mode-btn', tm.label);
        b.type = 'button';
        b.addEventListener('click', () => {
          HOST_LAB.lab.enabled = true;
          HOST_LAB.lab.tintMode = tm.id;
          HOST_LAB.lab.presetId = 'custom';
          applyLabOverrides(false);
          syncLabPageUI();
          scheduleLabPersist();
        });
        labTintBtns[tm.id] = b;
        labTintBar.append(b);
      });

      const labSliderList = h('div', 'usb-lab-slider-list');
      const labSliders = {};
      const LAB_SLIDER_DEFS = [
        { key: 'blur', label: '模糊度 (Blur · 越低越省电)', min: 0, max: 40, step: 1, format: (v) => `${v}px` },
        { key: 'opacity', label: '底色不透明度 (越低越通透)', min: 8, max: 92, step: 1, format: (v) => `${v}%` },
        { key: 'saturate', label: '色彩饱和度 (iOS 鲜活感)', min: 80, max: 240, step: 5, format: (v) => `${v}%` },
        { key: 'brightness', label: '通透亮度', min: 75, max: 130, step: 1, format: (v) => `${v}%` },
        { key: 'specular', label: '液态高光 / 表面折射感', min: 0, max: 100, step: 1, format: (v) => `${v}%` },
        { key: 'borderOpacity', label: '玻璃边缘高光描边', min: 0, max: 100, step: 1, format: (v) => `${v}%` },
        { key: 'shadowDepth', label: '悬浮立体阴影', min: 0, max: 100, step: 1, format: (v) => `${v}%` },
        { key: 'radius', label: '卡片圆角 (0 = 保持原主题)', min: 0, max: 28, step: 1, format: (v) => (v === 0 ? '原圆角' : `${v}px`) },
      ];
      LAB_SLIDER_DEFS.forEach((def) => {
        const blk = h('div', 'dlb-hsl-slider-block');
        const hd = h('div', 'dlb-hsl-slider-head');
        const valEl = h('span', 'dlb-hsl-val', def.format(HOST_LAB.lab[def.key]));
        hd.append(h('span', null, def.label), valEl);
        const rng = h('input', 'usb-lab-range');
        rng.type = 'range';
        rng.min = String(def.min);
        rng.max = String(def.max);
        rng.step = String(def.step);
        rng.value = String(HOST_LAB.lab[def.key]);
        rng.addEventListener('input', () => {
          HOST_LAB.lab.enabled = true;
          HOST_LAB.lab.presetId = 'custom';
          HOST_LAB.lab[def.key] = Number(rng.value);
          applyLabOverrides(true);
          syncLabPageUI();
          scheduleLabPersist();
        });
        blk.append(hd, rng);
        labSliderList.append(blk);
        labSliders[def.key] = { rng, valEl, format: def.format };
      });

      labTuneCard.append(labTuneHead, labModeBar, labTintBar, labSliderList);

      const labScopeCard = h('div', 'dlb-card');
      const labScopeHead = h('div', 'dlb-img-head');
      labScopeHead.style.marginBottom = '6px';
      labScopeHead.append(
        h('span', 'dlb-img-title', '纯色美化透底 & 生效区域'),
        h('span', 'dlb-pill', '按需减负')
      );
      labScopeCard.append(labScopeHead);

      const addLabToggleRow = (title, desc, checked, onChange) => {
        const row = h('div', 'usb-lab-scope-row');
        const info = h('div');
        info.append(h('div', 'dlb-switch-title', title), h('div', 'dlb-switch-desc', desc));
        const ck = h('input', 'dlb-switch');
        ck.type = 'checkbox';
        ck.checked = Boolean(checked);
        ck.addEventListener('change', () => onChange(ck.checked));
        row.append(info, ck);
        labScopeCard.append(row);
        return ck;
      };

      const labPierceCk = addLabToggleRow(
        '穿透纯色聊天底板',
        '将聊天容器透明化并恢复被隐藏的酒馆壁纸层 (#bg1)',
        HOST_LAB.lab.pierceBg,
        (val) => {
          HOST_LAB.lab.pierceBg = val;
          if (HOST_LAB.lab.enabled) applyLabOverrides(false);
          scheduleLabPersist();
        }
      );
      const labMeshCk = addLabToggleRow(
        '纯色主题柔光氛围底',
        '无壁纸的纯色美化建议开启，按主题色生成柔和光晕凸显玻璃折射',
        HOST_LAB.lab.ambientMesh,
        (val) => {
          HOST_LAB.lab.ambientMesh = val;
          if (HOST_LAB.lab.enabled) applyLabOverrides(false);
          scheduleLabPersist();
        }
      );
      const labSvgBgCk = addLabToggleRow(
        '穿透 SVG 头图与顶栏纯色底',
        '自动将 INS 头图、DAIRY 顶栏中的纯色 SVG/渐变铺底转为半透明玻璃，同时保留原图标与文字',
        HOST_LAB.lab.glassifySvgBg,
        (val) => {
          HOST_LAB.lab.glassifySvgBg = val;
          if (HOST_LAB.lab.enabled) applyLabOverrides(false);
          scheduleLabPersist();
        }
      );

      const labScopeCks = {};
      [
        { key: 'messages', title: '消息卡片 / 聊天气泡', desc: '关闭此项可显著减轻长对话滑动时的手机发热' },
        { key: 'topbar', title: '顶部导航栏', desc: '仅磨砂底色与描边，完整保留主题原有顶栏图标与字标' },
        { key: 'input', title: '底部输入栏与快捷回复', desc: '仅作用于底栏整体容器，避免嵌套重影与破坏隐藏输入框' },
        { key: 'decor', title: '装饰性胶囊 / 引用 / 代码块', desc: '同步柔和化标签胶囊、思维链、代码高亮与悬浮操作菜单' },
        { key: 'drawers', title: '设置抽屉与弹窗菜单', desc: '酒馆原生抽屉、弹窗与魔法棒菜单' },
        { key: 'sidebar', title: '侧边栏自身同步质感', desc: '默认关闭以省电，开启后本侧边栏同步玻璃化' },
      ].forEach((scItem) => {
        labScopeCks[scItem.key] = addLabToggleRow(
          scItem.title,
          scItem.desc,
          HOST_LAB.lab.scope[scItem.key],
          (val) => {
            HOST_LAB.lab.scope[scItem.key] = val;
            if (HOST_LAB.lab.enabled) applyLabOverrides(false);
            syncLabPageUI();
            scheduleLabPersist();
          }
        );
      });

      paneLab.append(labWarnCard, labMainCard, labTuneCard, labScopeCard);
      LUI.labControls = {
        masterCk: labMasterCk,
        resetBtn: labResetBtn,
        statusBadge: labLoadPill,
        previewCard: labPreviewCard,
        modeBtns: labModeBtns,
        tintBtns: labTintBtns,
        presetBtns: labPresetBtns,
        sliders: labSliders,
        pierceCk: labPierceCk,
        meshCk: labMeshCk,
        svgBgCk: labSvgBgCk,
        scopeCks: labScopeCks,
      };

      function estimateLabGpuLoad(lab) {
        if (!lab || !lab.enabled) return { level: 'off', label: '未开启 · 零额外耗电' };
        const sc = lab.scope || {};
        const activeRegions = [sc.messages, sc.topbar, sc.input, sc.drawers, sc.sidebar].filter(Boolean).length;
        const score = (Number(lab.blur) || 0) * 1.4 + activeRegions * 8 + (lab.mode === 'liquid' ? 8 : 2) + (sc.messages ? 10 : 0);
        if (score >= 52 || (Number(lab.blur) >= 22 && sc.messages)) {
          return { level: 'high', label: '高负载 · 手机易发热/掉帧' };
        }
        if (score >= 30) {
          return { level: 'mid', label: '中等负载 · 手机久用可能微热' };
        }
        return { level: 'low', label: '轻负载 · 相对省电' };
      }

      let labPersistTimer = null;
      function scheduleLabPersist() {
        clearTimeout(labPersistTimer);
        labPersistTimer = win.setTimeout(() => {
          updateDirtyFlag();
          persistActiveState();
        }, 260);
      }

      function syncLabPageUI() {
        if (!LUI.labControls) return;
        const lab = HOST_LAB.lab || defaultLabState();
        const c = LUI.labControls;
        if (c.masterCk) c.masterCk.checked = Boolean(lab.enabled);
        if (c.resetBtn) c.resetBtn.disabled = !lab.enabled;
        if (c.statusBadge) {
          const load = estimateLabGpuLoad(lab);
          c.statusBadge.textContent = load.label;
          c.statusBadge.className = 'usb-lab-load-pill is-' + load.level;
        }
        if (c.modeBtns) {
          Object.entries(c.modeBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', lab.mode === k));
        }
        if (c.tintBtns) {
          Object.entries(c.tintBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', lab.tintMode === k));
        }
        if (c.presetBtns) {
          Object.entries(c.presetBtns).forEach(([id, btn]) => btn.classList.toggle('is-active', lab.enabled && lab.presetId === id));
        }
        if (c.sliders) {
          Object.entries(c.sliders).forEach(([key, s]) => {
            const val = Number(lab[key] ?? 0);
            if (s.rng) { s.rng.value = String(val); syncRangeTrackPct(s.rng); }
            if (s.valEl) s.valEl.textContent = s.format(val);
          });
        }
        if (c.pierceCk) c.pierceCk.checked = Boolean(lab.pierceBg);
        if (c.meshCk) c.meshCk.checked = Boolean(lab.ambientMesh);
        if (c.svgBgCk) c.svgBgCk.checked = Boolean(lab.glassifySvgBg);
        if (c.scopeCks && lab.scope) {
          Object.entries(c.scopeCks).forEach(([k, ck]) => { ck.checked = Boolean(lab.scope[k]); });
        }
        if (c.previewCard) {
          const isDark = lab.tintMode === 'dark' || (lab.tintMode === 'auto' && getLuminance(getActiveLabBaseColors().bg || '#F5F4F0') < 0.44);
          const tintHex = lab.tintMode === 'light' ? '#FFFFFF' : (lab.tintMode === 'dark' ? '#1A1C24' : (getActiveLabBaseColors().card || '#FFFFFF'));
          const a = clamp(lab.opacity / 100, 0.08, 0.92);
          const spec = clamp(lab.specular / 100, 0, 1);
          const rim = clamp((lab.borderOpacity / 100) * (isDark ? 0.52 : 0.85), 0, 0.9);
          const sh = clamp(lab.shadowDepth / 100, 0, 1);
          c.previewCard.style.setProperty('background-color', hexToRgba(tintHex, Number(a.toFixed(2))), 'important');
          c.previewCard.style.setProperty(
            'background-image',
            lab.mode === 'liquid'
              ? `linear-gradient(135deg, rgba(255,255,255,${(spec * (isDark ? 0.28 : 0.6)).toFixed(2)}) 0%, rgba(255,255,255,${(spec * 0.06).toFixed(2)}) 48%, rgba(255,255,255,${(spec * 0.24).toFixed(2)}) 100%)`
              : `linear-gradient(180deg, rgba(255,255,255,${(spec * 0.3).toFixed(2)}) 0%, transparent 65%)`,
            'important'
          );
          c.previewCard.style.setProperty('backdrop-filter', `blur(${lab.blur}px) saturate(${lab.saturate}%) brightness(${lab.brightness}%)`, 'important');
          c.previewCard.style.setProperty('-webkit-backdrop-filter', `blur(${lab.blur}px) saturate(${lab.saturate}%) brightness(${lab.brightness}%)`, 'important');
          c.previewCard.style.setProperty('border-color', `rgba(255,255,255,${rim.toFixed(2)})`, 'important');
          c.previewCard.style.setProperty('border-radius', `${lab.radius > 0 ? Math.min(lab.radius, 22) : 10}px`, 'important');
          c.previewCard.style.setProperty('box-shadow', `inset 0 1px 1px rgba(255,255,255,${(spec * 0.8).toFixed(2)}), 0 ${Math.round(4 + sh * 8)}px ${Math.round(10 + sh * 18)}px rgba(0,0,0,${(sh * 0.22).toFixed(2)})`, 'important');
          c.previewCard.style.setProperty('color', isDark ? '#F2F3F7' : '#1E1D1B', 'important');
        }
      }

      return {
        pane: paneLab,
        onShow() {
          syncLabPageUI();
        },
        onRefresh() {
          applyLabOverrides();
          syncLabPageUI();
          toast('已刷新创意工坊材质预览', 'info');
        },
        onThemeChanged() {
          syncLabPageUI();
        },
        onThemeStateChanged() {
          syncLabPageUI();
        },
        dispose() {
          try { clearTimeout(labPersistTimer); } catch (_) {}
        },
      };
    },
  });
})();
