// SidebarStudio 扩展模块 · 装饰文案 (Texts)
// 上传至 GitHub 仓库 modules/texts.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'texts',
    tabId: 'texts',
    label: 'Texts',
    zhLabel: '装饰文案',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, toast, ICONS,
        applyTextOverrides, getCurrentThemeName, getThemeCssText,
        openExportThemePopup, persistActiveState, scanThemeTexts, updateDirtyFlag,
      } = api;

      let lastTextsSig = '';
      const M_STATE = {
        get textOverrides() { return api.getTextOverrides(); },
        set textOverrides(v) { api.setTextOverrides(v); },
      };
      const M_UI = {};

  function renderTextsPage(force = false) {
    if (!M_UI.textsList) return;
    const rawCss = getThemeCssText();
    const overrides = M_STATE.textOverrides || {};
    const tSig = `${getCurrentThemeName()}|${rawCss.length}|${Object.keys(overrides).sort().join(',')}`;
    if (!force && M_UI.textsList.childNodes.length > 0 && lastTextsSig === tSig) return;
    lastTextsSig = tSig;
    const scanned = scanThemeTexts(rawCss);
    const editedCount = scanned.filter((f) => Object.prototype.hasOwnProperty.call(overrides, f.key)).length;
    if (M_UI.textsSummary) {
      M_UI.textsSummary.textContent = `${getCurrentThemeName()} · 自动扫描到 ${scanned.length} 处装饰文案（已改 ${editedCount}）`;
    }

    M_UI.textsList.textContent = '';
    if (!scanned.length) {
      M_UI.textsList.append(h('div', 'dlb-empty', '未在当前美化 CSS 中扫描到装饰性文字\n（纯极简或纯图片美化可能不含 CSS 文案）'));
      return;
    }

    const groups = [];
    const byGroup = new Map();
    scanned.forEach((f) => {
      if (!byGroup.has(f.group)) {
        byGroup.set(f.group, []);
        groups.push(f.group);
      }
      byGroup.get(f.group).push(f);
    });

    const frag = doc.createDocumentFragment();
    groups.forEach((gName) => {
      const card = h('div', 'dlb-card');
      card.append(h('div', 'dlb-text-group-title', gName));
      byGroup.get(gName).forEach((f) => {
        const isEdited = Object.prototype.hasOwnProperty.call(overrides, f.key);
        const curVal = isEdited ? overrides[f.key] : f.fallback;

        const row = h('div', 'dlb-text-field');
        const head = h('div', 'dlb-text-head');
        const lbl = h('span', 'dlb-text-label', f.label);
        lbl.title = f.selector || f.varName || f.origText || f.label;
        head.append(lbl);

        const rstBtn = h('button', 'dlb-btn is-sm' + (isEdited ? ' is-danger' : ''));
        rstBtn.type = 'button';
        rstBtn.disabled = !isEdited;
        rstBtn.title = isEdited ? `还原「${f.label}」为默认文案` : '当前为默认文案';
        rstBtn.innerHTML = `${ICONS.reset}<span>还原</span>`;
        rstBtn.style.flex = '0 0 auto';

        const syncRstState = (edited) => {
          rstBtn.disabled = !edited;
          rstBtn.classList.toggle('is-danger', Boolean(edited));
          rstBtn.title = edited ? `还原「${f.label}」为默认文案` : '当前为默认文案';
        };

        const inp = h('textarea', 'dlb-input usb-text-autoarea');
        inp.rows = 1;
        inp.value = curVal;
        inp.placeholder = f.fallback;
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        const autoFitInp = () => {
          inp.style.setProperty('min-height', '0px', 'important');
          inp.style.setProperty('height', '1px', 'important');
          const sh = inp.scrollHeight;
          inp.style.removeProperty('min-height');
          const nextH = sh <= 29 ? 30 : (sh + 2);
          inp.style.setProperty('height', `${nextH}px`, 'important');
        };
        inp.addEventListener('focus', autoFitInp);

        let saveTimer = null;
        inp.addEventListener('input', () => {
          autoFitInp();
          const v = inp.value;
          const edited = v !== f.fallback;
          if (!edited) {
            delete M_STATE.textOverrides[f.key];
          } else {
            M_STATE.textOverrides[f.key] = v;
          }
          syncRstState(edited);
          applyTextOverrides();
          updateDirtyFlag();
          if (M_UI.textsSummary) {
            const cnt = scanned.filter((x) => Object.prototype.hasOwnProperty.call(M_STATE.textOverrides, x.key)).length;
            M_UI.textsSummary.textContent = `${getCurrentThemeName()} · 自动扫描到 ${scanned.length} 处装饰文案（已改 ${cnt}）`;
          }
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => persistActiveState(), 320);
        });

        rstBtn.addEventListener('click', async () => {
          if (!Object.prototype.hasOwnProperty.call(M_STATE.textOverrides, f.key) && inp.value === f.fallback) return;
          delete M_STATE.textOverrides[f.key];
          inp.value = f.fallback;
          autoFitInp();
          syncRstState(false);
          applyTextOverrides();
          updateDirtyFlag();
          await persistActiveState();
          if (M_UI.textsSummary) {
            const cnt = scanned.filter((x) => Object.prototype.hasOwnProperty.call(M_STATE.textOverrides, x.key)).length;
            M_UI.textsSummary.textContent = `${getCurrentThemeName()} · 自动扫描到 ${scanned.length} 处装饰文案（已改 ${cnt}）`;
          }
          toast(`已还原「${f.label}」`, 'info');
        });

        const inputRow = h('div', 'dlb-url-row');
        inputRow.style.marginBottom = '0';
        inputRow.append(inp, rstBtn);
        row.append(head, inputRow);
        card.append(row);
      });
      frag.append(card);
    });
    M_UI.textsList.append(frag);
    win.requestAnimationFrame(() => {
      if (!M_UI.textsList) return;
      const areas = Array.from(M_UI.textsList.querySelectorAll('textarea.usb-text-autoarea'));
      if (!areas.length) return;
      areas.forEach((ta) => {
        ta.style.setProperty('min-height', '0px', 'important');
        ta.style.setProperty('height', '1px', 'important');
      });
      const heights = areas.map((ta) => {
        const sh = ta.scrollHeight;
        return sh <= 29 ? 30 : (sh + 2);
      });
      areas.forEach((ta, idx) => {
        ta.style.removeProperty('min-height');
        ta.style.setProperty('height', `${heights[idx]}px`, 'important');
      });
    });
  }


      // Build pane DOM
    const paneTexts = h('div', 'dlb-pane');
    const textsToolCard = h('div', 'dlb-card');
    const textsTopRow = h('div', 'dlb-chat-row-top');
    textsTopRow.style.marginBottom = '7px';
    const textsSummary = h('div', 'dlb-img-sub', '正在读取主题文案…');
    textsTopRow.append(textsSummary);

    const textsBtnRow = h('div', 'dlb-btn-row');
    const resetAllTextsBtn = h('button', 'dlb-btn is-sm');
    resetAllTextsBtn.type = 'button';
    resetAllTextsBtn.innerHTML = `${ICONS.reset}<span>全部还原</span>`;
    resetAllTextsBtn.addEventListener('click', async () => {
      if (!Object.keys(M_STATE.textOverrides).length) {
        toast('当前没有修改过的装饰文案', 'info');
        return;
      }
      M_STATE.textOverrides = {};
      applyTextOverrides();
      updateDirtyFlag();
      await persistActiveState();
      renderTextsPage();
      toast('已还原全部装饰文案', 'info');
    });
    const exportThemeFromTextsBtn = h('button', 'dlb-btn is-sm is-primary');
    exportThemeFromTextsBtn.type = 'button';
    exportThemeFromTextsBtn.innerHTML = `${ICONS.download}<span>导出美化 (.json)</span>`;
    exportThemeFromTextsBtn.addEventListener('click', () => openExportThemePopup());
    textsBtnRow.append(resetAllTextsBtn, exportThemeFromTextsBtn);
    textsToolCard.append(textsTopRow, textsBtnRow);

    const textsList = h('div');
    textsList.style.display = 'flex';
    textsList.style.flexDirection = 'column';
    textsList.style.gap = '9px';
    paneTexts.append(textsToolCard, textsList);
    M_UI.textsSummary = textsSummary;
    M_UI.textsList = textsList;




      return {
        pane: paneTexts,
        onShow() {
          renderTextsPage(false);
        },
        onRefresh() {
          applyTextOverrides();
          renderTextsPage(true);
          toast('已重新扫描装饰文案', 'info');
        },
        onThemeChanged() {
          renderTextsPage(true);
        },
        onThemeStateChanged() {
          lastTextsSig = '';
          if (api.isTabActive('texts')) renderTextsPage(true);
        },
        onClear() {
          lastTextsSig = '';
          if (M_UI.textsList) M_UI.textsList.textContent = '';
        },
        dispose() {
          lastTextsSig = '';
        },
      };
    },
  });
})();
