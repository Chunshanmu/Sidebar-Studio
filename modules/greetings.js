// SidebarStudio 扩展模块 · 开场白跳转 (Greetings)
// 上传至 GitHub 仓库 modules/greetings.js 即可在侧边栏 ≡ 菜单一键加载或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'greetings',
    tabId: 'greetings',
    label: 'Greetings',
    zhLabel: '开场白',
    version: '1.1',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS, MENU_BARS_ICON, DRAWER_ID,
        showPopup, closePopup, registerStyle,
        callScriptApi, hasScriptApi, estimateLoreTokens,
        closeScriptFullscreenEditor, closeAllStripPopovers, populateStripPopover,
      } = api;

      const drawerSelector = DRAWER_ID ? `#${DRAWER_ID}` : '#usb-studio-drawer';
      const GR_STYLE_ID = 'usb-greetings-ext-style';
      const GR_FS_ID = 'usb-gr-fs';

      const DICE_ICON_SM = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>`;
      const DICE_ICON_LG = `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/></svg>`;
      const EYE_ICON = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`;

      const EXT_CSS = `
${drawerSelector} .usb-gr-rand-stage {
  display: flex !important;
  flex-direction: column !important;
  align-items: stretch !important;
  justify-content: center !important;
  min-height: 112px !important;
  padding: 13px 12px !important;
  border-radius: 12px !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
  margin-bottom: 10px !important;
  gap: 8px !important;
}
${drawerSelector} .usb-gr-rand-stage.is-idle {
  align-items: center !important;
  text-align: center !important;
}
${drawerSelector} .usb-gr-rand-idle-ico {
  width: 48px !important;
  height: 48px !important;
  border-radius: 13px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border-strong) !important;
  color: var(--dlb-ink-sub) !important;
}
${drawerSelector} .usb-gr-rand-title {
  font-size: 15px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  line-height: 1.38 !important;
  word-break: break-word !important;
  text-align: center !important;
}
${drawerSelector} .usb-gr-rand-tags {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 5px !important;
}
${drawerSelector} .usb-gr-rand-desc {
  font-size: 12px !important;
  line-height: 1.55 !important;
  color: var(--dlb-ink-sub) !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 8px !important;
  padding: 8px 10px !important;
  max-height: 96px !important;
  overflow-y: auto !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  text-align: left !important;
}
${drawerSelector} .usb-gr-rand-body-box {
  font-size: 12px !important;
  line-height: 1.62 !important;
  color: var(--dlb-ink) !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 9px !important;
  padding: 9px 10px !important;
  max-height: 138px !important;
  overflow-y: auto !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  text-align: left !important;
  user-select: text !important;
  -webkit-overflow-scrolling: touch !important;
}
${drawerSelector} .usb-gr-rand-body-box.is-compact {
  max-height: 82px !important;
  color: var(--dlb-ink-sub) !important;
}
${drawerSelector} .usb-gr-rand-read-btn {
  width: 100% !important;
  height: 32px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border-strong) !important;
  background: var(--dlb-card) !important;
  color: var(--dlb-ink) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 5px !important;
  cursor: pointer !important;
  transition: background-color 0.14s ease, border-color 0.14s ease !important;
}
${drawerSelector} .usb-gr-rand-read-btn:hover {
  background: var(--dlb-surface-hover, var(--dlb-surface)) !important;
  border-color: var(--dlb-accent) !important;
}
${drawerSelector} .usb-gr-rand-stage.is-tick .usb-gr-rand-title {
  opacity: 0.72 !important;
}

#${GR_FS_ID} {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  height: 100dvh !important;
  z-index: 10056 !important;
  background: var(--gr-fs-bg, #F5F4F0) !important;
  color: var(--gr-fs-ink, #22211E) !important;
  font-family: var(--uiFont, var(--mainFontFamily, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif)) !important;
  display: flex !important;
  flex-direction: column !important;
  padding: calc(12px + env(safe-area-inset-top, 0px)) 14px calc(12px + env(safe-area-inset-bottom, 0px)) !important;
  gap: 10px !important;
  box-sizing: border-box !important;
  opacity: 1 !important;
}
#${GR_FS_ID} * {
  box-sizing: border-box !important;
}
#${GR_FS_ID} .usb-gr-fs-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  flex-shrink: 0 !important;
}
#${GR_FS_ID} .usb-gr-fs-title-wrap {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0 !important;
  flex: 1 1 auto !important;
}
#${GR_FS_ID} .usb-gr-fs-title {
  font-family: var(--serifFont, Georgia, serif) !important;
  font-size: 15px !important;
  font-weight: 700 !important;
  color: var(--gr-fs-ink, #22211E) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  min-width: 0 !important;
}
#${GR_FS_ID} .usb-gr-fs-badges {
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  flex-shrink: 0 !important;
}
#${GR_FS_ID} .usb-gr-fs-pill {
  font-size: 10.5px !important;
  font-weight: 600 !important;
  padding: 3px 8px !important;
  border-radius: 999px !important;
  background: var(--gr-fs-surface, #EAE8E2) !important;
  border: 1px solid var(--gr-fs-border, #DCD8CE) !important;
  color: var(--gr-fs-ink-sub, #54524C) !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
#${GR_FS_ID} .usb-gr-fs-desc {
  flex-shrink: 0 !important;
  font-size: 12.5px !important;
  line-height: 1.55 !important;
  color: var(--gr-fs-ink-sub, #54524C) !important;
  background: var(--gr-fs-surface, #EAE8E2) !important;
  border: 1px solid var(--gr-fs-border, #DCD8CE) !important;
  border-radius: 9px !important;
  padding: 8px 11px !important;
  max-height: 92px !important;
  overflow-y: auto !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
#${GR_FS_ID} .usb-gr-fs-body {
  flex: 1 1 auto !important;
  width: 100% !important;
  min-height: 0 !important;
  border-radius: 11px !important;
  border: 1px solid var(--gr-fs-border-strong, #CFCBC0) !important;
  background: var(--gr-fs-card, #FFFFFF) !important;
  color: var(--gr-fs-ink, #22211E) !important;
  font-size: 14px !important;
  line-height: 1.75 !important;
  padding: 14px 15px !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  overflow-wrap: anywhere !important;
  user-select: text !important;
  -webkit-overflow-scrolling: touch !important;
}
#${GR_FS_ID} .usb-gr-fs-ta {
  flex: 1 1 auto !important;
  width: 100% !important;
  min-height: 0 !important;
  height: 100% !important;
  border-radius: 11px !important;
  border: 1px solid var(--gr-fs-border-strong, #CFCBC0) !important;
  background: var(--gr-fs-card, #FFFFFF) !important;
  color: var(--gr-fs-ink, #22211E) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 12.5px !important;
  line-height: 1.6 !important;
  padding: 12px 13px !important;
  resize: none !important;
  outline: none !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  overflow-wrap: anywhere !important;
  tab-size: 2 !important;
  -webkit-overflow-scrolling: touch !important;
}
#${GR_FS_ID} .usb-gr-fs-foot {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 8px !important;
  flex-shrink: 0 !important;
  flex-wrap: wrap !important;
}
#${GR_FS_ID} .usb-gr-fs-btn {
  height: 36px !important;
  padding: 0 15px !important;
  border-radius: 9px !important;
  border: 1px solid var(--gr-fs-border-strong, #CFCBC0) !important;
  background: var(--gr-fs-card, #FFFFFF) !important;
  color: var(--gr-fs-ink, #22211E) !important;
  font-size: 12.5px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 5px !important;
  cursor: pointer !important;
}
#${GR_FS_ID} .usb-gr-fs-btn.is-primary {
  background: var(--gr-fs-accent, #2C2A26) !important;
  color: var(--gr-fs-accent-fg, #FFFFFF) !important;
  border-color: var(--gr-fs-accent, #2C2A26) !important;
}
#${GR_FS_ID} .usb-gr-fs-btn:disabled {
  opacity: 0.55 !important;
  cursor: not-allowed !important;
}
`;

      function ensureExtStyle() {
        if (typeof registerStyle === 'function') {
          registerStyle(GR_STYLE_ID, EXT_CSS);
          return;
        }
        const parent = doc.head || doc.documentElement;
        let st = doc.getElementById(GR_STYLE_ID);
        if (!st) {
          st = doc.createElement('style');
          st.id = GR_STYLE_ID;
          parent.appendChild(st);
        }
        if (st.textContent !== EXT_CSS) st.textContent = EXT_CSS;
      }
      ensureExtStyle();

      let disposed = false;
      const M_STATE = {
        greetingsCharName: '',
        greetingsItems: [],
        greetingsLoading: false,
        greetingsSearch: '',
        greetingsGroupFilter: 'ALL',
        greetingsExpandedIdx: -1,
        greetingsExpandedGroups: new Set(),
        greetingsDrafts: {},
        greetingsRandomPoolKey: 'ALL',
        lastRandomGreetingIdx: -1,
        get gachaAnimEnabled() {
          return typeof api.getUiPref === 'function'
            ? api.getUiPref('greetingsGachaAnimEnabled', true)
            : true;
        },
        set gachaAnimEnabled(val) {
          if (typeof api.setUiPref === 'function') {
            api.setUiPref('greetingsGachaAnimEnabled', Boolean(val));
          }
        },
      };
      const M_UI = {};

      // =========================================================================
      // 调色盘色系读取 + 强制实色防透明安全阀（避免高透明美化下全屏阅读/编辑无底色）
      // =========================================================================
      function parseRgbaLocal(raw) {
        const s = String(raw || '').trim();
        if (!s || s === 'transparent' || s === 'none') return null;
        if (typeof api.parseCssColorRgba === 'function') {
          try {
            const p = api.parseCssColorRgba(s);
            if (p && Number.isFinite(p.r) && Number.isFinite(p.g) && Number.isFinite(p.b)) {
              const a = Number.isFinite(p.a) ? p.a : 1;
              return { r: Math.round(p.r), g: Math.round(p.g), b: Math.round(p.b), a };
            }
          } catch (_) {}
        }
        const hexM = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
        if (hexM) {
          const hStr = hexM[1];
          if (hStr.length === 3 || hStr.length === 4) {
            const r = parseInt(hStr[0] + hStr[0], 16);
            const g = parseInt(hStr[1] + hStr[1], 16);
            const b = parseInt(hStr[2] + hStr[2], 16);
            const a = hStr.length === 4 ? parseInt(hStr[3] + hStr[3], 16) / 255 : 1;
            return { r, g, b, a };
          }
          const r = parseInt(hStr.slice(0, 2), 16);
          const g = parseInt(hStr.slice(2, 4), 16);
          const b = parseInt(hStr.slice(4, 6), 16);
          const a = hStr.length === 8 ? parseInt(hStr.slice(6, 8), 16) / 255 : 1;
          return { r, g, b, a };
        }
        const rgbM = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i);
        if (rgbM) {
          const r = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[1]))));
          const g = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[2]))));
          const b = Math.max(0, Math.min(255, Math.round(parseFloat(rgbM[3]))));
          let a = 1;
          if (rgbM[4] !== undefined) {
            a = parseFloat(rgbM[4]);
            if (rgbM[5] === '%') a /= 100;
          }
          return { r, g, b, a: Math.max(0, Math.min(1, a)) };
        }
        return null;
      }

      function rgbToHexLocal(r, g, b) {
        const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        return `#${to2(r)}${to2(g)}${to2(b)}`.toUpperCase();
      }

      function luminanceLocal(hexOrCss) {
        if (typeof api.getLuminance === 'function') {
          try {
            const p = parseRgbaLocal(hexOrCss);
            if (p) return api.getLuminance(rgbToHexLocal(p.r, p.g, p.b));
          } catch (_) {}
        }
        const p = parseRgbaLocal(hexOrCss);
        if (!p) return 0.9;
        const [r, g, b] = [p.r, p.g, p.b].map((v) => {
          const n = v / 255;
          return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }

      function flattenToOpaqueHex(rawColor, fallbackHex, isDarkBackdrop = false) {
        const parsed = parseRgbaLocal(rawColor);
        if (!parsed || parsed.a < 0.08) return fallbackHex;
        if (parsed.a >= 0.99) return rgbToHexLocal(parsed.r, parsed.g, parsed.b);
        const base = isDarkBackdrop ? { r: 28, g: 28, b: 32 } : { r: 245, g: 244, b: 240 };
        const a = parsed.a;
        const r = parsed.r * a + base.r * (1 - a);
        const g = parsed.g * a + base.g * (1 - a);
        const b = parsed.b * a + base.b * (1 - a);
        return rgbToHexLocal(r, g, b);
      }

      function resolveOpaquePaletteTheme() {
        const drawerEl = api.drawer || (DRAWER_ID ? doc.getElementById(DRAWER_ID) : null);
        const readDrawerVar = (name) => {
          if (!drawerEl) return '';
          const inlineVal = drawerEl.style.getPropertyValue(name).trim();
          if (inlineVal) return inlineVal;
          try {
            return win.getComputedStyle(drawerEl).getPropertyValue(name).trim();
          } catch (_) {
            return '';
          }
        };

        // 1. 从调色盘 / 原生主题缓存读取兜底色系
        let palColors = null;
        try {
          const fixedMono = typeof api.getSidebarFixedColor === 'function' && api.getSidebarFixedColor();
          if (fixedMono) {
            palColors = {
              bg: '#F4F4F5',
              card: '#FFFFFF',
              surface: '#EAEAEF',
              border: '#DFDFE4',
              textMain: '#1E1E22',
              textSub: '#575760',
              textMuted: '#7E7E88',
              accent: '#232327',
            };
          } else {
            const pal = typeof api.getPalette === 'function' ? api.getPalette() : null;
            if (pal && pal.enabled && pal.globalShift && pal.colors) {
              palColors = pal.colors;
            } else if (typeof api.getCachedNativeThemeColors === 'function') {
              palColors = api.getCachedNativeThemeColors();
            }
          }
        } catch (_) {}

        // 2. 读取酒馆抽屉层实色兜底（对应 --SmartThemeBlurTintColor，防止全透美化下无底色）
        let blurTintRaw = '';
        try {
          blurTintRaw = win.getComputedStyle(doc.documentElement).getPropertyValue('--SmartThemeBlurTintColor').trim();
        } catch (_) {}

        const rawInk = readDrawerVar('--dlb-ink') || (palColors && palColors.textMain) || '#22211E';
        const inkLum = luminanceLocal(rawInk);
        // 文字偏亮说明是暗色主题，文字偏暗说明是浅色主题
        const likelyDark = inkLum > 0.52;

        const defaultBg = likelyDark ? '#1D1D21' : '#F5F4F0';
        const defaultCard = likelyDark ? '#26262C' : '#FFFFFF';
        const defaultSurface = likelyDark ? '#2E2E35' : '#EDEBE6';
        const defaultBorder = likelyDark ? '#3E3E47' : '#DDD9CE';
        const defaultBorderStrong = likelyDark ? '#4D4D58' : '#C9C4B7';
        const defaultAccent = likelyDark ? '#E8E6E0' : '#2C2A26';

        // 按优先级采集背景，并强制剥离透明通道转为 100% 实色
        const pickSolid = (candidates, fallback) => {
          for (const cand of candidates) {
            const parsed = parseRgbaLocal(cand);
            if (parsed && parsed.a >= 0.08) {
              return flattenToOpaqueHex(cand, fallback, likelyDark);
            }
          }
          return fallback;
        };

        const bg = pickSolid([
          readDrawerVar('--dlb-bg'),
          palColors && palColors.bg,
          blurTintRaw,
        ], defaultBg);

        const bgIsDark = luminanceLocal(bg) < 0.44;
        const card = pickSolid([
          readDrawerVar('--dlb-card'),
          palColors && palColors.card,
          blurTintRaw,
        ], bgIsDark ? '#26262C' : '#FFFFFF');

        const surface = pickSolid([
          readDrawerVar('--dlb-surface'),
          palColors && palColors.surface,
        ], bgIsDark ? '#2E2E35' : '#EDEBE6');

        const border = pickSolid([
          readDrawerVar('--dlb-border'),
          palColors && palColors.border,
        ], bgIsDark ? '#3E3E47' : defaultBorder);

        const borderStrong = pickSolid([
          readDrawerVar('--dlb-border-strong'),
          readDrawerVar('--dlb-border'),
          palColors && palColors.border,
        ], bgIsDark ? '#4D4D58' : defaultBorderStrong);

        // 校验文字与实色底的对比度，杜绝深底深字 / 浅底浅字
        let ink = pickSolid([
          readDrawerVar('--dlb-ink'),
          palColors && palColors.textMain,
        ], bgIsDark ? '#F1F0EB' : '#22211E');
        const finalInkLum = luminanceLocal(ink);
        if (bgIsDark && finalInkLum < 0.42) ink = '#F1F0EB';
        if (!bgIsDark && finalInkLum > 0.58) ink = '#22211E';

        let inkSub = pickSolid([
          readDrawerVar('--dlb-ink-sub'),
          palColors && palColors.textSub,
        ], bgIsDark ? '#B9B7B0' : '#585650');
        const subLum = luminanceLocal(inkSub);
        if (bgIsDark && subLum < 0.3) inkSub = '#B9B7B0';
        if (!bgIsDark && subLum > 0.72) inkSub = '#585650';

        const accent = pickSolid([
          readDrawerVar('--dlb-accent'),
          palColors && palColors.accent,
        ], bgIsDark ? '#E8E6E0' : defaultAccent);

        const accentFg = luminanceLocal(accent) > 0.54 ? '#1A1917' : '#FFFFFF';

        return {
          bg,
          card,
          surface,
          border,
          borderStrong,
          ink,
          inkSub,
          accent,
          accentFg,
        };
      }

      function applyOpaqueThemeToFs(wrap, theme) {
        const t = theme || resolveOpaquePaletteTheme();
        const pairs = [
          ['--gr-fs-bg', t.bg],
          ['--gr-fs-card', t.card],
          ['--gr-fs-surface', t.surface],
          ['--gr-fs-border', t.border],
          ['--gr-fs-border-strong', t.borderStrong],
          ['--gr-fs-ink', t.ink],
          ['--gr-fs-ink-sub', t.inkSub],
          ['--gr-fs-accent', t.accent],
          ['--gr-fs-accent-fg', t.accentFg],
        ];
        pairs.forEach(([k, v]) => wrap.style.setProperty(k, v, 'important'));
        wrap.style.setProperty('background', t.bg, 'important');
        wrap.style.setProperty('background-color', t.bg, 'important');
        wrap.style.setProperty('color', t.ink, 'important');
      }

      let activeFsKeydownHandler = null;
      function closeGreetingFullscreenOverlay() {
        const prev = doc.getElementById(GR_FS_ID);
        if (prev) prev.remove();
        if (activeFsKeydownHandler) {
          win.removeEventListener('keydown', activeFsKeydownHandler, true);
          activeFsKeydownHandler = null;
        }
      }

      const GR_META_TITLE_RE = /<!--\s*(?:title|t)\s*[:：]\s*([\s\S]*?)\s*-->/i;
      const GR_META_DESC_RE = /<!--\s*(?:description|desc|des|d)\s*[:：]\s*([\s\S]*?)\s*-->/i;
      const GR_META_GROUP_RE = /<!--\s*(?:group|grp|g)\s*[:：]\s*([\s\S]*?)\s*-->/i;

      function parseGreetingMetaAndBody(rawText) {
        const raw = String(rawText ?? '');
        const titleMatch = raw.match(GR_META_TITLE_RE);
        const descMatch = raw.match(GR_META_DESC_RE);
        const groupMatch = raw.match(GR_META_GROUP_RE);

        const title = titleMatch ? titleMatch[1].trim() : '';
        const desc = descMatch ? descMatch[1].trim() : '';
        const group = groupMatch ? groupMatch[1].trim() : '';

        let body = raw
          .replace(/^[ \t]*<!--\s*(?:title|t)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
          .replace(/^[ \t]*<!--\s*(?:description|desc|des|d)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
          .replace(/^[ \t]*<!--\s*(?:group|grp|g)\s*[:：][\s\S]*?-->[ \t]*\r?\n?/gim, '')
          .replace(/<!--\s*(?:title|t)\s*[:：][\s\S]*?-->/gi, '')
          .replace(/<!--\s*(?:description|desc|des|d)\s*[:：][\s\S]*?-->/gi, '')
          .replace(/<!--\s*(?:group|grp|g)\s*[:：][\s\S]*?-->/gi, '');
        body = body.replace(/^\r?\n+/, '');

        return { raw, title, desc, group, body };
      }

      function serializeGreetingMetaAndBody(item) {
        const lines = [];
        const t = String(item.title || '').trim();
        const d = String(item.desc || '').trim();
        const g = String(item.group || '').trim();
        if (t) lines.push(`<!-- title: ${t} -->`);
        if (d) lines.push(`<!-- desc: ${d} -->`);
        if (g) lines.push(`<!-- group: ${g} -->`);
        const cleanBody = String(item.body ?? '');
        if (lines.length) {
          return cleanBody ? `${lines.join('\n')}\n${cleanBody}` : lines.join('\n');
        }
        return cleanBody;
      }

      function buildGreetingPreviewText(item) {
        const d = String(item.desc || '').trim();
        if (d) return d;
        const plain = String(item.body || '')
          .replace(/<!--[\s\S]*?-->/g, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!plain) return '（空开场白）';
        return plain.length > 72 ? `${plain.slice(0, 72)}…` : plain;
      }

      function resolveCurrentGreetingCharName() {
        try {
          if (hasScriptApi('getCurrentCharacterName')) {
            const n = callScriptApi('getCurrentCharacterName');
            if (n) return String(n);
          }
        } catch (_) {}
        try {
          const c = ctx();
          if (c && c.characterId != null && c.characters && c.characters[c.characterId] && c.characters[c.characterId].name) {
            return String(c.characters[c.characterId].name);
          }
          if (c && c.name2) return String(c.name2);
        } catch (_) {}
        return '';
      }

      function getCurrentActiveSwipeId() {
        try {
          const c = ctx();
          if (c && Array.isArray(c.chat) && c.chat.length > 0 && c.chat[0]) {
            const sid = Number(c.chat[0].swipe_id);
            if (Number.isFinite(sid) && sid >= 0) return sid;
          }
        } catch (_) {}
        return -1;
      }

      async function loadCharacterGreetingsData(preserveView = true) {
        const charName = resolveCurrentGreetingCharName();
        if (!charName) {
          M_STATE.greetingsCharName = '';
          M_STATE.greetingsItems = [];
          M_STATE.greetingsDrafts = {};
          M_STATE.greetingsExpandedIdx = -1;
          renderGreetingsPage();
          return;
        }

        const sameChar = preserveView && M_STATE.greetingsCharName === charName;
        M_STATE.greetingsCharName = charName;
        M_STATE.greetingsLoading = true;
        if (!sameChar) {
          M_STATE.greetingsExpandedIdx = -1;
          M_STATE.greetingsDrafts = {};
          M_STATE.greetingsGroupFilter = 'ALL';
          M_STATE.greetingsRandomPoolKey = 'ALL';
          M_STATE.lastRandomGreetingIdx = -1;
          M_STATE.greetingsExpandedGroups.clear();
        }
        renderGreetingsPage();

        try {
          let rawMessages = [];
          if (hasScriptApi('getCharacter')) {
            const charData = await callScriptApi('getCharacter', 'current');
            if (charData && Array.isArray(charData.first_messages) && charData.first_messages.length > 0) {
              rawMessages = [...charData.first_messages];
            } else if (charData) {
              const main = charData.first_mes ?? charData.data?.first_mes ?? '';
              const alts = charData.alternate_greetings ?? charData.data?.alternate_greetings ?? [];
              rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
            }
          } else if (hasScriptApi('getCharData')) {
            const rawChar = callScriptApi('getCharData', charName);
            if (rawChar) {
              const main = rawChar.first_mes ?? rawChar.data?.first_mes ?? '';
              const alts = rawChar.data?.alternate_greetings ?? rawChar.alternate_greetings ?? [];
              rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
            }
          } else {
            const c = ctx();
            const ch = c && c.characterId != null && c.characters ? c.characters[c.characterId] : null;
            if (ch) {
              const main = ch.first_mes ?? ch.data?.first_mes ?? '';
              const alts = ch.data?.alternate_greetings ?? ch.alternate_greetings ?? [];
              rawMessages = [main, ...(Array.isArray(alts) ? alts : [])];
            }
          }

          if (!rawMessages.length) rawMessages = [''];
          M_STATE.greetingsItems = rawMessages.map((msg) => ({
            ...parseGreetingMetaAndBody(msg),
            _modified: false,
          }));
        } catch (err) {
          M_STATE.greetingsItems = [];
          toast(`读取开场白失败：${err && err.message ? err.message : err}`, 'warning');
        } finally {
          M_STATE.greetingsLoading = false;
          renderGreetingsPage();
        }
      }

      async function saveCharacterGreetingsFourLayer(charName, items) {
        const messages = items.map((it) => (it._modified ? serializeGreetingMetaAndBody(it) : String(it.raw ?? serializeGreetingMetaAndBody(it))));
        const validMessages = messages.map((m) => String(m ?? ''));
        if (!validMessages.length) validMessages.push('');
        const mainMes = validMessages[0] ?? '';
        const altMes = validMessages.slice(1);

        let rawChar = null;
        try {
          if (hasScriptApi('getCharData')) {
            rawChar = callScriptApi('getCharData', charName);
          } else {
            const c = ctx();
            if (c && c.characterId != null && c.characters) rawChar = c.characters[c.characterId];
          }
          if (rawChar) {
            rawChar.first_mes = mainMes;
            if (!rawChar.data) rawChar.data = {};
            rawChar.data.first_mes = mainMes;
            rawChar.data.alternate_greetings = altMes;
            if (rawChar.alternate_greetings !== undefined) rawChar.alternate_greetings = altMes;
          }
        } catch (_) {}

        try {
          const jq = win.$ || window.$;
          if (jq && jq('#first_mes').length > 0) {
            jq('#first_mes').val(mainMes).trigger('input').trigger('change');
          } else {
            const firstMesEl = doc.getElementById('first_mes');
            if (firstMesEl) {
              firstMesEl.value = mainMes;
              const EventCtor = (win && typeof win.Event === 'function') ? win.Event : Event;
              firstMesEl.dispatchEvent(new EventCtor('input', { bubbles: true }));
              firstMesEl.dispatchEvent(new EventCtor('change', { bubbles: true }));
            }
          }
        } catch (_) {}

        if (hasScriptApi('getCharacter') && hasScriptApi('replaceCharacter')) {
          const charObj = await callScriptApi('getCharacter', charName);
          if (charObj) {
            charObj.first_messages = validMessages;
            charObj.first_mes = mainMes;
            charObj.alternate_greetings = altMes;
            if (charObj.data) {
              charObj.data.first_mes = mainMes;
              charObj.data.alternate_greetings = altMes;
            }
            await callScriptApi('replaceCharacter', charName, charObj, { render: 'immediate' });
          }
        }

        try {
          const evEmit = window.eventEmit || win.eventEmit;
          const tvEvents = window.tavern_events || win.tavern_events;
          const stObj = window.SillyTavern || win.SillyTavern;
          if (typeof evEmit === 'function' && tvEvents && tvEvents.CHARACTER_EDITED) {
            evEmit(tvEvents.CHARACTER_EDITED, { detail: { id: stObj?.characterId, character: rawChar } });
          }
        } catch (_) {}

        try {
          const builtinObj = window.builtin || win.builtin;
          if (builtinObj && typeof builtinObj.reloadAndRenderChatWithoutEvents === 'function') {
            await builtinObj.reloadAndRenderChatWithoutEvents();
          }
        } catch (_) {}

        items.forEach((it, i) => {
          it.raw = validMessages[i] ?? '';
          it._modified = false;
        });
        return validMessages;
      }

      async function jumpToGreetingSwipe(swipeId, triggerBtn = null) {
        if (triggerBtn) {
          triggerBtn.disabled = true;
        }
        try {
          if (hasScriptApi('setChatMessages')) {
            await callScriptApi('setChatMessages', [{
              message_id: 0,
              swipe_id: swipeId,
            }]);
            toast(`已跳转至第 #${swipeId + 1} 条开场白`, 'success');
            win.setTimeout(() => {
              if (!disposed && api.isTabActive('greetings')) renderGreetingsPage();
            }, 180);
            return true;
          }
          toast('当前环境未挂载 setChatMessages 接口，无法直接跳转', 'warning');
          return false;
        } catch (err) {
          toast(`跳转失败：${err && err.message ? err.message : '请确认当前处于角色聊天第 0 层'}`, 'warning');
          return false;
        } finally {
          if (triggerBtn) {
            triggerBtn.disabled = false;
          }
        }
      }

      async function copyTextSafe(text) {
        const val = String(text ?? '');
        try {
          if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
            await win.navigator.clipboard.writeText(val);
            return true;
          }
        } catch (_) {}
        try {
          const ta = doc.createElement('textarea');
          ta.value = val;
          ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
          doc.body.appendChild(ta);
          ta.select();
          const ok = doc.execCommand('copy');
          ta.remove();
          return Boolean(ok);
        } catch (_) {
          return false;
        }
      }

      // =========================================================================
      // 全屏查看全文（防高透明美化透底 + 严格跟随侧边栏调色盘色系）
      // =========================================================================
      function openGreetingFullscreenViewer(idx, item, opts = {}) {
        ensureExtStyle();
        if (typeof closeScriptFullscreenEditor === 'function') closeScriptFullscreenEditor();
        closeGreetingFullscreenOverlay();

        const titleStr = String(item.title || '').trim();
        const groupStr = String(item.group || '').trim();
        const descStr = String(item.desc || '').trim();
        const bodyStr = String(item.body ?? '');

        const wrap = h('div');
        wrap.id = GR_FS_ID;
        applyOpaqueThemeToFs(wrap);

        const head = h('div', 'usb-gr-fs-head');
        const titleWrap = h('div', 'usb-gr-fs-title-wrap');
        const displayTitle = titleStr || `开场白 #${idx + 1}`;
        titleWrap.append(h('div', 'usb-gr-fs-title', `#${idx + 1} ${displayTitle}`));

        const badges = h('div', 'usb-gr-fs-badges');
        if (groupStr) {
          badges.append(h('span', 'usb-gr-fs-pill', groupStr));
          head.append(titleWrap, badges);
        } else {
          head.append(titleWrap);
        }

        const bodyBox = h('div', 'usb-gr-fs-body');
        bodyBox.textContent = bodyStr || '（该开场白正文为空）';

        const foot = h('div', 'usb-gr-fs-foot');
        const copyBtn = h('button', 'usb-gr-fs-btn');
        copyBtn.type = 'button';
        copyBtn.innerHTML = `${ICONS.copy}<span>复制正文</span>`;
        copyBtn.addEventListener('click', async () => {
          const ok = await copyTextSafe(bodyStr);
          toast(ok ? '已复制开场白正文' : '复制失败，请手动选中复制', ok ? 'success' : 'warning');
        });

        const backBtn = h('button', 'usb-gr-fs-btn', opts.fromRandom ? '返回抽卡' : '返回');
        backBtn.type = 'button';
        backBtn.addEventListener('click', closeGreetingFullscreenOverlay);

        const jumpBtn = h('button', 'usb-gr-fs-btn is-primary');
        jumpBtn.type = 'button';
        jumpBtn.innerHTML = `${ICONS.jump}<span>跳转此开场白</span>`;
        jumpBtn.addEventListener('click', async () => {
          const ok = await jumpToGreetingSwipe(idx, jumpBtn);
          if (ok) {
            closeGreetingFullscreenOverlay();
            if (typeof opts.onJumped === 'function') opts.onJumped();
          }
        });
        foot.append(copyBtn, backBtn, jumpBtn);

        wrap.append(head);
        if (descStr) {
          wrap.append(h('div', 'usb-gr-fs-desc', descStr));
        }
        wrap.append(bodyBox, foot);

        activeFsKeydownHandler = (e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeGreetingFullscreenOverlay();
          }
        };
        win.addEventListener('keydown', activeFsKeydownHandler, true);
        doc.body.append(wrap);
      }

      // =========================================================================
      // 全屏编辑（同样使用防透明实色调色盘容器，规避原 #usb-script-fs 透明底色问题）
      // =========================================================================
      function openGreetingFullscreenEditor(idx, item, onSync) {
        ensureExtStyle();
        if (typeof closeScriptFullscreenEditor === 'function') closeScriptFullscreenEditor();
        closeGreetingFullscreenOverlay();

        const draft = M_STATE.greetingsDrafts[idx] || {
          title: item.title,
          group: item.group,
          desc: item.desc,
          body: item.body,
        };
        M_STATE.greetingsDrafts[idx] = draft;

        const wrap = h('div');
        wrap.id = GR_FS_ID;
        applyOpaqueThemeToFs(wrap);

        const head = h('div', 'usb-gr-fs-head');
        const displayT = (draft.title || '').trim() || `开场白 #${idx + 1}`;
        const titleWrap = h('div', 'usb-gr-fs-title-wrap');
        titleWrap.append(h('div', 'usb-gr-fs-title', `#${idx + 1} ${displayT} · 完整查看与编辑`));
        const stat = h('span', 'usb-gr-fs-pill', `${estimateLoreTokens(draft.body || '')} Tokens`);
        head.append(titleWrap, stat);

        const ta = h('textarea', 'usb-gr-fs-ta');
        ta.placeholder = '输入开场白正文内容…';
        ta.value = draft.body || '';
        ta.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Escape') closeGreetingFullscreenOverlay();
        });
        ta.addEventListener('input', () => {
          draft.body = ta.value;
          stat.textContent = `${estimateLoreTokens(ta.value)} Tokens`;
          if (typeof onSync === 'function') onSync(draft.body);
        });

        const foot = h('div', 'usb-gr-fs-foot');
        const backBtn = h('button', 'usb-gr-fs-btn', '返回侧边栏');
        backBtn.type = 'button';
        backBtn.addEventListener('click', closeGreetingFullscreenOverlay);

        const saveBtn = h('button', 'usb-gr-fs-btn is-primary', '保存修改');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          saveBtn.textContent = '保存中…';
          try {
            item.title = String(draft.title || '').trim();
            item.group = String(draft.group || '').trim();
            item.desc = String(draft.desc || '').trim();
            item.body = String(draft.body ?? '');
            item._modified = true;
            await saveCharacterGreetingsFourLayer(M_STATE.greetingsCharName, M_STATE.greetingsItems);
            delete M_STATE.greetingsDrafts[idx];
            closeGreetingFullscreenOverlay();
            renderGreetingsPage();
            toast(`已保存第 #${idx + 1} 条开场白`, 'success');
          } catch (err) {
            saveBtn.disabled = false;
            saveBtn.textContent = '保存修改';
            toast(`保存失败：${err && err.message ? err.message : err}`, 'warning');
          }
        });
        foot.append(backBtn, saveBtn);

        wrap.append(head, ta, foot);
        activeFsKeydownHandler = (e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeGreetingFullscreenOverlay();
          }
        };
        win.addEventListener('keydown', activeFsKeydownHandler, true);
        doc.body.append(wrap);
      }

      // =========================================================================
      // 随机抽取开场白弹窗（参考 themes.js / friends.js 抽卡交互）
      // =========================================================================
      function buildGreetingPools(items) {
        const allEntries = items.map((item, idx) => ({ item, idx }));
        const grpMap = new Map();
        const ungrouped = [];
        allEntries.forEach((entry) => {
          const gName = String(entry.item.group || '').trim();
          if (gName) {
            if (!grpMap.has(gName)) grpMap.set(gName, []);
            grpMap.get(gName).push(entry);
          } else {
            ungrouped.push(entry);
          }
        });

        const hasAnyGroup = grpMap.size > 0;
        const poolOptions = [{ key: 'ALL', label: '全部开场白', count: allEntries.length }];
        if (hasAnyGroup) {
          for (const [gName, list] of grpMap.entries()) {
            poolOptions.push({ key: gName, label: gName, count: list.length });
          }
          if (ungrouped.length) {
            poolOptions.push({ key: '__ungrouped__', label: '未分组', count: ungrouped.length });
          }
        }

        const getPoolByKey = (key) => {
          if (key === '__ungrouped__') return ungrouped;
          if (key && key !== 'ALL' && grpMap.has(key)) return grpMap.get(key);
          return allEntries;
        };

        return { allEntries, poolOptions, getPoolByKey };
      }

      function openGreetingRandomPopup() {
        const items = M_STATE.greetingsItems || [];
        if (!M_STATE.greetingsCharName || !items.length) {
          toast('当前角色暂无可抽取的开场白', 'warning');
          return;
        }
        if (typeof showPopup !== 'function') {
          toast('当前主脚本版本不支持弹窗组件', 'warning');
          return;
        }
        ensureExtStyle();

        const { poolOptions, getPoolByKey } = buildGreetingPools(items);
        const preferredKey = M_STATE.greetingsRandomPoolKey || M_STATE.greetingsGroupFilter || 'ALL';
        let activePoolKey = poolOptions.some((o) => o.key === preferredKey) ? preferredKey : 'ALL';
        let pickedEntry = null;
        let hasDrawn = false;
        let rollTimer = null;
        let rollToken = 0;

        const cancelActiveRoll = () => {
          rollToken++;
          if (rollTimer) {
            clearTimeout(rollTimer);
            rollTimer = null;
          }
        };

        const head = h('div', 'usb-gacha-head');
        const titleEl = h('div', 'dlb-pop-title', '随机抽取开场白');
        titleEl.style.margin = '0';
        const closeBtn = h('button', 'usb-gacha-close');
        closeBtn.type = 'button';
        closeBtn.title = '关闭';
        closeBtn.innerHTML = ICONS.close;
        closeBtn.addEventListener('click', () => {
          cancelActiveRoll();
          closePopup();
        });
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

        const getActivePoolOpt = () => poolOptions.find((o) => o.key === activePoolKey) || poolOptions[0];

        const syncPoolLabel = () => {
          const opt = getActivePoolOpt();
          poolLabel.textContent = `${opt.label} · ${opt.count} 条`;
        };

        const renderPoolDd = () => {
          poolDd.textContent = '';
          poolOptions.forEach((opt) => {
            const b = h('button', 'usb-gacha-pool-opt' + (opt.key === activePoolKey ? ' is-active' : ''));
            b.type = 'button';
            const nm = h('span', null, opt.label);
            nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            const cnt = h('span', 'usb-gacha-pool-opt-cnt', `${opt.count} 条`);
            b.append(nm, cnt);
            b.addEventListener('click', () => {
              activePoolKey = opt.key;
              M_STATE.greetingsRandomPoolKey = opt.key;
              syncPoolLabel();
              poolDd.classList.remove('is-open');
              if (!hasDrawn) renderIdleState();
            });
            poolDd.append(b);
          });
        };

        poolTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !poolDd.classList.contains('is-open');
          if (willOpen) renderPoolDd();
          poolDd.classList.toggle('is-open', willOpen);
        });
        poolWrap.append(poolTrigger, poolDd);

        const animBtn = h('button', 'usb-gacha-anim-btn' + (M_STATE.gachaAnimEnabled !== false ? ' is-checked' : ''));
        animBtn.type = 'button';
        animBtn.title = '开启或关闭抽取洗牌动画';
        animBtn.append(h('span', null, '动画'), h('span', 'dlb-tabs-menu-toggle'));
        animBtn.addEventListener('click', () => {
          M_STATE.gachaAnimEnabled = !(M_STATE.gachaAnimEnabled !== false);
          animBtn.classList.toggle('is-checked', M_STATE.gachaAnimEnabled);
          if (typeof api.persistUiPrefs === 'function') api.persistUiPrefs();
        });
        toolbar.append(poolWrap, animBtn);

        const stage = h('div', 'usb-gr-rand-stage is-idle');
        stage.addEventListener('click', () => poolDd.classList.remove('is-open'));

        const actRow = h('div', 'usb-gacha-actions');
        const drawBtn = h('button', 'dlb-btn is-primary', '开始抽取');
        drawBtn.type = 'button';
        const jumpBtn = h('button', 'dlb-btn', '立即跳转');
        jumpBtn.type = 'button';
        jumpBtn.disabled = true;
        actRow.append(drawBtn, jumpBtn);

        const renderIdleState = () => {
          cancelActiveRoll();
          pickedEntry = null;
          hasDrawn = false;
          const opt = getActivePoolOpt();
          stage.className = 'usb-gr-rand-stage is-idle';
          stage.textContent = '';

          const ico = h('div', 'usb-gr-rand-idle-ico');
          ico.innerHTML = DICE_ICON_LG;
          const ttl = h('div', 'usb-gr-rand-title', '准备抽取开场白');
          const tags = h('div', 'usb-gr-rand-tags');
          tags.append(h('span', 'usb-gacha-tag', `抽取池：${opt.label} (${opt.count} 条)`));
          stage.append(ico, ttl, tags);

          drawBtn.textContent = '开始抽取';
          drawBtn.classList.add('is-primary');
          drawBtn.disabled = false;
          jumpBtn.classList.remove('is-primary');
          jumpBtn.disabled = true;
        };

        const renderCandidate = (entry, mode) => {
          const { item, idx } = entry;
          const titleStr = String(item.title || '').trim();
          const groupStr = String(item.group || '').trim();
          const descStr = String(item.desc || '').trim();
          const bodyStr = String(item.body ?? '');
          const hasAnyMeta = Boolean(titleStr || groupStr || descStr);

          stage.className = 'usb-gr-rand-stage' + (mode === 'tick' ? ' is-tick' : '');
          stage.textContent = '';

          const displayTitle = titleStr || `开场白 #${idx + 1}`;
          stage.append(h('div', 'usb-gr-rand-title', displayTitle));

          const tags = h('div', 'usb-gr-rand-tags');
          if (mode === 'tick') {
            tags.append(h('span', 'usb-gacha-tag', idx === 0 ? '#1 主开场白' : `#${idx + 1}`));
            if (groupStr) tags.append(h('span', 'usb-gacha-tag', groupStr));
            tags.append(h('span', 'usb-gacha-tag', '命运洗牌中…'));
            stage.append(tags);
            return;
          }

          tags.append(h('span', 'usb-gacha-tag', idx === 0 ? '#1 主开场白' : `#${idx + 1}`));
          if (groupStr) tags.append(h('span', 'usb-gacha-tag', groupStr));
          if (idx === getCurrentActiveSwipeId()) {
            tags.append(h('span', 'usb-gacha-tag', '当前使用中'));
          }
          stage.append(tags);

          if (hasAnyMeta) {
            if (descStr) {
              stage.append(h('div', 'usb-gr-rand-desc', descStr));
            } else {
              const compactBody = h('div', 'usb-gr-rand-body-box is-compact', bodyStr || '（空开场白）');
              stage.append(compactBody);
            }
          } else {
            // 无 group / title / description 时直接展示正文内容
            const directBody = h('div', 'usb-gr-rand-body-box', bodyStr || '（空开场白）');
            stage.append(directBody);
          }

          const readBtn = h('button', 'usb-gr-rand-read-btn');
          readBtn.type = 'button';
          readBtn.innerHTML = `${EYE_ICON}<span>${hasAnyMeta ? '查看正文全文' : '全屏查看全文'}</span>`;
          readBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openGreetingFullscreenViewer(idx, item, {
              fromRandom: true,
              onJumped: () => {
                win.setTimeout(() => {
                  if (!disposed && pickedEntry) renderCandidate(pickedEntry, 'reveal');
                }, 180);
              },
            });
          });
          stage.append(readBtn);
        };

        const buildRollSeq = (pool, finalWinner, count) => {
          const seq = [];
          let prevIdx = M_STATE.lastRandomGreetingIdx;
          for (let i = 0; i < count; i++) {
            let choices = pool.filter((en) => en.idx !== prevIdx);
            if (i === count - 1) {
              const avoidWin = choices.filter((en) => en.idx !== finalWinner.idx);
              if (avoidWin.length) choices = avoidWin;
            }
            if (!choices.length) choices = pool;
            const pick = choices[Math.floor(Math.random() * choices.length)];
            seq.push(pick);
            prevIdx = pick.idx;
          }
          return seq;
        };

        const runRoll = () => {
          cancelActiveRoll();
          const myToken = rollToken;
          const pool = getPoolByKey(activePoolKey);
          if (!pool.length) {
            toast('该分组下暂无可抽取的开场白', 'warning');
            return;
          }
          let candidates = pool;
          if (pool.length > 1 && M_STATE.lastRandomGreetingIdx >= 0) {
            const nonRepeat = pool.filter((en) => en.idx !== M_STATE.lastRandomGreetingIdx);
            if (nonRepeat.length) candidates = nonRepeat;
          }
          pickedEntry = candidates[Math.floor(Math.random() * candidates.length)];
          M_STATE.lastRandomGreetingIdx = pickedEntry.idx;
          hasDrawn = true;

          const finishReveal = () => {
            if (myToken !== rollToken) return;
            renderCandidate(pickedEntry, 'reveal');
            drawBtn.textContent = '再抽一个';
            drawBtn.classList.remove('is-primary');
            drawBtn.disabled = false;
            jumpBtn.classList.add('is-primary');
            jumpBtn.disabled = false;
          };

          if (M_STATE.gachaAnimEnabled === false || pool.length === 1) {
            finishReveal();
            return;
          }

          drawBtn.disabled = true;
          jumpBtn.disabled = true;
          const delays = [50, 56, 64, 76, 92, 114, 145];
          const seq = buildRollSeq(pool, pickedEntry, delays.length);
          let step = 0;
          const stepNext = () => {
            if (myToken !== rollToken) return;
            if (step >= seq.length) {
              rollTimer = null;
              finishReveal();
              return;
            }
            renderCandidate(seq[step], 'tick');
            const waitMs = delays[step] || 80;
            step++;
            rollTimer = win.setTimeout(stepNext, waitMs);
          };
          stepNext();
        };

        drawBtn.addEventListener('click', () => {
          poolDd.classList.remove('is-open');
          runRoll();
        });
        jumpBtn.addEventListener('click', async () => {
          if (!pickedEntry) return;
          cancelActiveRoll();
          const ok = await jumpToGreetingSwipe(pickedEntry.idx, jumpBtn);
          if (ok) {
            win.setTimeout(() => {
              if (!disposed && pickedEntry) renderCandidate(pickedEntry, 'reveal');
            }, 180);
          }
        });

        syncPoolLabel();
        renderIdleState();
        showPopup([head, toolbar, stage, actRow]);
      }

      function renderGreetingsPage() {
        if (!M_UI.greetingsList) return;
        const charName = M_STATE.greetingsCharName;
        const items = M_STATE.greetingsItems || [];
        const activeSwipeId = getCurrentActiveSwipeId();

        if (M_UI.greetingsSummary) {
          if (!charName) M_UI.greetingsSummary.textContent = '未进入角色';
          else if (M_STATE.greetingsLoading) M_UI.greetingsSummary.textContent = `${charName} · 读取中…`;
          else M_UI.greetingsSummary.textContent = `${charName} · 共 ${items.length} 条开场白`;
        }
        if (M_UI.greetingsRandBtn) {
          M_UI.greetingsRandBtn.disabled = !charName || M_STATE.greetingsLoading || !items.length;
        }

        M_UI.greetingsList.textContent = '';
        if (!charName) {
          if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
          M_UI.greetingsList.append(h('div', 'dlb-empty', '当前未进入角色聊天\n请先在酒馆或「Friends」页选择一位角色'));
          return;
        }
        if (M_STATE.greetingsLoading) {
          if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
          M_UI.greetingsList.append(h('div', 'dlb-empty', `正在读取「${charName}」的开场白…`));
          return;
        }
        if (!items.length) {
          if (M_UI.greetingsGroupRow) M_UI.greetingsGroupRow.style.display = 'none';
          M_UI.greetingsList.append(h('div', 'dlb-empty', '当前角色暂无开场白'));
          return;
        }

        const hasAnyGroup = items.some((it) => Boolean(String(it.group || '').trim()));
        const groups = [];
        if (hasAnyGroup) {
          const grpMap = new Map();
          const ungrouped = [];
          items.forEach((item, idx) => {
            const gName = String(item.group || '').trim();
            if (gName) {
              if (!grpMap.has(gName)) grpMap.set(gName, []);
              grpMap.get(gName).push({ item, idx });
            } else {
              ungrouped.push({ item, idx });
            }
          });
          for (const [gName, entries] of grpMap.entries()) {
            groups.push({ id: gName, name: gName, entries });
          }
          if (ungrouped.length) {
            groups.push({ id: '__ungrouped__', name: '未分组', entries: ungrouped });
          }
        } else {
          groups.push({
            id: '__all__',
            name: '全部开场白',
            entries: items.map((item, idx) => ({ item, idx })),
          });
        }

        const validGroupIds = new Set(groups.map((g) => g.id));
        if (M_STATE.greetingsGroupFilter !== 'ALL' && !validGroupIds.has(M_STATE.greetingsGroupFilter)) {
          M_STATE.greetingsGroupFilter = 'ALL';
        }

        if (M_UI.greetingsGroupRow && M_UI.greetingsGroupChips) {
          if (hasAnyGroup && groups.length > 1) {
            M_UI.greetingsGroupRow.style.display = '';
            M_UI.greetingsGroupChips.textContent = '';
            const popItems = [{ key: 'ALL', label: '全部分组', badge: String(items.length) }];
            const addGChip = (label, key) => {
              const b = h('button', 'dlb-chip' + (M_STATE.greetingsGroupFilter === key ? ' is-active' : ''), label);
              b.type = 'button';
              b.addEventListener('click', () => {
                M_STATE.greetingsGroupFilter = key;
                closeAllStripPopovers('');
                renderGreetingsPage();
              });
              M_UI.greetingsGroupChips.append(b);
            };
            addGChip(`全部 (${items.length})`, 'ALL');
            groups.forEach((g) => {
              popItems.push({ key: g.id, label: g.name, badge: String(g.entries.length) });
              addGChip(`${g.name} (${g.entries.length})`, g.id);
            });
            populateStripPopover(M_UI.greetingsGroupPopover, popItems, M_STATE.greetingsGroupFilter, (picked) => {
              M_STATE.greetingsGroupFilter = picked;
              renderGreetingsPage();
            });
          } else {
            M_UI.greetingsGroupRow.style.display = 'none';
          }
        }

        const kw = String(M_STATE.greetingsSearch || '').trim().toLowerCase();
        const visibleGroups = M_STATE.greetingsGroupFilter === 'ALL'
          ? groups
          : groups.filter((g) => g.id === M_STATE.greetingsGroupFilter);

        const buildGreetingRow = ({ item, idx }) => {
          const isCurrent = activeSwipeId === idx;
          const isExp = M_STATE.greetingsExpandedIdx === idx;
          const draft = M_STATE.greetingsDrafts[idx];
          const isDirty = Boolean(
            draft && (
              draft.title !== item.title ||
              draft.group !== item.group ||
              draft.desc !== item.desc ||
              draft.body !== item.body
            )
          );

          const itemEl = h('div', 'usb-gr-item' + (isCurrent ? ' is-current' : '') + (isExp ? ' is-expanded' : ''));
          const row = h('div', 'usb-gr-row');

          const main = h('div', 'usb-gr-main');
          const titleLine = h('div', 'usb-gr-title-line');
          const idxBadge = h('span', 'usb-gr-idx' + (idx === 0 ? ' is-main' : ''), idx === 0 ? '#1 主' : `#${idx + 1}`);
          const displayTitle = String(item.title || '').trim() || `开场白 #${idx + 1}`;
          const titleEl = h('span', 'usb-gr-title', displayTitle);
          titleEl.title = displayTitle;
          titleLine.append(idxBadge, titleEl);
          if (isDirty) titleLine.append(h('span', 'usb-sc-dirty-tag', '未保存'));

          const previewStr = buildGreetingPreviewText(item);
          const descEl = h('div', 'usb-gr-desc', previewStr);
          descEl.title = previewStr;
          main.append(titleLine, descEl);

          const jumpBtn = h('button', 'usb-gr-jump-btn' + (isCurrent ? ' is-current' : ''));
          jumpBtn.type = 'button';
          jumpBtn.title = `跳转到第 #${idx + 1} 条开场白`;
          jumpBtn.innerHTML = isCurrent ? '<span>当前</span>' : `${ICONS.jump}<span>跳转</span>`;
          jumpBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            jumpToGreetingSwipe(idx, jumpBtn);
          });

          row.append(main, jumpBtn);
          row.addEventListener('click', () => {
            M_STATE.greetingsExpandedIdx = isExp ? -1 : idx;
            renderGreetingsPage();
          });
          itemEl.append(row);

          if (isExp) {
            const cur = draft || {
              title: item.title,
              group: item.group,
              desc: item.desc,
              body: item.body,
            };
            const editor = h('div', 'usb-gr-editor');

            const metaGrid = h('div', 'dlb-lore-grid-2');
            const fTitle = h('div', 'dlb-lore-field');
            fTitle.append(h('div', 'dlb-lore-lbl', '标题 (title)'));
            const titleIn = h('input', 'dlb-input');
            titleIn.type = 'text';
            titleIn.placeholder = `留空默认显示 开场白 #${idx + 1}`;
            titleIn.value = cur.title;
            titleIn.addEventListener('keydown', (e) => e.stopPropagation());
            fTitle.append(titleIn);

            const fGroup = h('div', 'dlb-lore-field');
            fGroup.append(h('div', 'dlb-lore-lbl', '分组 (group)'));
            const groupIn = h('input', 'dlb-input');
            groupIn.type = 'text';
            groupIn.placeholder = '留空为未分组…';
            groupIn.value = cur.group;
            groupIn.addEventListener('keydown', (e) => e.stopPropagation());
            fGroup.append(groupIn);
            metaGrid.append(fTitle, fGroup);

            const fDesc = h('div', 'dlb-lore-field');
            fDesc.append(h('div', 'dlb-lore-lbl', '描述 (description / desc)'));
            const descIn = h('input', 'dlb-input');
            descIn.type = 'text';
            descIn.placeholder = '留空时自动截取正文开头预览…';
            descIn.value = cur.desc;
            descIn.addEventListener('keydown', (e) => e.stopPropagation());
            fDesc.append(descIn);

            const bodyLbl = h('div', 'dlb-lore-lbl');
            const tokSpan = h('span', null, `完整内容 · ${estimateLoreTokens(cur.body)} Tokens`);
            const fsBtn = h('button', 'dlb-text-rst');
            fsBtn.type = 'button';
            fsBtn.innerHTML = `${ICONS.expand} 全屏编辑`;
            bodyLbl.append(tokSpan, fsBtn);

            const bodyTa = h('textarea', 'usb-gr-ta');
            bodyTa.placeholder = '输入开场白完整正文…';
            bodyTa.value = cur.body;
            bodyTa.addEventListener('keydown', (e) => e.stopPropagation());

            const actRow = h('div', 'dlb-btn-row');
            const rstBtn = h('button', 'dlb-btn is-sm', '还原');
            rstBtn.type = 'button';
            rstBtn.disabled = !isDirty;

            const saveBtn = h('button', 'dlb-btn is-sm is-primary', '保存修改');
            saveBtn.type = 'button';
            saveBtn.disabled = !isDirty;

            const syncDraft = () => {
              const nextD = {
                title: titleIn.value,
                group: groupIn.value,
                desc: descIn.value,
                body: bodyTa.value,
              };
              const same =
                nextD.title === item.title &&
                nextD.group === item.group &&
                nextD.desc === item.desc &&
                nextD.body === item.body;
              if (same) delete M_STATE.greetingsDrafts[idx];
              else M_STATE.greetingsDrafts[idx] = nextD;
              tokSpan.textContent = `完整内容 · ${estimateLoreTokens(bodyTa.value)} Tokens`;
              saveBtn.disabled = same;
              rstBtn.disabled = same;
            };

            titleIn.addEventListener('input', syncDraft);
            groupIn.addEventListener('input', syncDraft);
            descIn.addEventListener('input', syncDraft);
            bodyTa.addEventListener('input', () => {
              const val = bodyTa.value;
              if (GR_META_TITLE_RE.test(val) || GR_META_DESC_RE.test(val) || GR_META_GROUP_RE.test(val)) {
                const parsed = parseGreetingMetaAndBody(val);
                if (parsed.title) titleIn.value = parsed.title;
                if (parsed.group) groupIn.value = parsed.group;
                if (parsed.desc) descIn.value = parsed.desc;
                bodyTa.value = parsed.body;
              }
              syncDraft();
            });

            fsBtn.addEventListener('click', () => {
              syncDraft();
              openGreetingFullscreenEditor(idx, item, (newBody) => {
                bodyTa.value = newBody;
                syncDraft();
              });
            });

            rstBtn.addEventListener('click', () => {
              delete M_STATE.greetingsDrafts[idx];
              renderGreetingsPage();
              toast('已放弃未保存修改', 'info');
            });

            saveBtn.addEventListener('click', async () => {
              saveBtn.disabled = true;
              saveBtn.textContent = '保存中…';
              try {
                item.title = titleIn.value.trim();
                item.group = groupIn.value.trim();
                item.desc = descIn.value.trim();
                item.body = bodyTa.value;
                item._modified = true;
                await saveCharacterGreetingsFourLayer(M_STATE.greetingsCharName, M_STATE.greetingsItems);
                delete M_STATE.greetingsDrafts[idx];
                if (item.group) M_STATE.greetingsExpandedGroups.add(item.group);
                renderGreetingsPage();
                toast(`已保存第 #${idx + 1} 条开场白`, 'success');
              } catch (err) {
                saveBtn.disabled = false;
                saveBtn.textContent = '保存修改';
                toast(`保存失败：${err && err.message ? err.message : err}`, 'warning');
              }
            });

            actRow.append(rstBtn, saveBtn);
            editor.append(metaGrid, fDesc, bodyLbl, bodyTa, actRow);
            itemEl.append(editor);
          }

          return itemEl;
        };

        const frag = doc.createDocumentFragment();
        let shownCount = 0;

        visibleGroups.forEach((grp) => {
          const filtered = grp.entries.filter(({ item, idx }) => {
            if (!kw) return true;
            return (
              grp.name.toLowerCase().includes(kw) ||
              String(item.title || '').toLowerCase().includes(kw) ||
              String(item.desc || '').toLowerCase().includes(kw) ||
              String(item.body || '').toLowerCase().includes(kw) ||
              String(idx + 1).includes(kw)
            );
          });
          if (!filtered.length) return;
          shownCount += filtered.length;

          if (!hasAnyGroup) {
            const box = h('div', 'usb-bind-group');
            const body = h('div', 'usb-bind-group-body');
            body.style.borderTop = 'none';
            filtered.forEach((entry) => body.append(buildGreetingRow(entry)));
            box.append(body);
            frag.append(box);
            return;
          }

          const hasExpandedChild = filtered.some((en) => en.idx === M_STATE.greetingsExpandedIdx);
          const hasCurrentChild = filtered.some((en) => en.idx === activeSwipeId);
          const isCol = !kw && M_STATE.greetingsGroupFilter === 'ALL' && !hasExpandedChild && !hasCurrentChild && !M_STATE.greetingsExpandedGroups.has(grp.id) && groups.length > 1;
          const box = h('div', 'usb-bind-group' + (isCol ? ' is-collapsed' : ''));
          const hdr = h('div', 'usb-bind-group-hdr');
          const hdrL = h('div', 'usb-bind-group-hdr-l');
          hdrL.append(h('span', 'usb-bind-group-hdr-name', grp.name));
          const hdrR = h('div', 'usb-bind-group-hdr-r');
          hdrR.append(h('span', null, `${filtered.length} 条`));
          hdr.append(hdrL, hdrR);
          hdr.addEventListener('click', () => {
            const nowCol = box.classList.toggle('is-collapsed');
            if (nowCol) M_STATE.greetingsExpandedGroups.delete(grp.id);
            else M_STATE.greetingsExpandedGroups.add(grp.id);
          });

          const body = h('div', 'usb-bind-group-body');
          filtered.forEach((entry) => body.append(buildGreetingRow(entry)));
          box.append(hdr, body);
          frag.append(box);
        });

        if (!shownCount) {
          M_UI.greetingsList.append(h('div', 'dlb-empty', kw ? `没有找到包含「${M_STATE.greetingsSearch.trim()}」的开场白` : '暂无可显示的开场白'));
          return;
        }

        M_UI.greetingsList.append(frag);
      }

      // Build pane DOM
      const paneGreetings = h('div', 'dlb-pane');
      const greetingsToolCard = h('div', 'dlb-card');
      const greetingsHeadRow = h('div', 'dlb-img-head');
      greetingsHeadRow.style.marginBottom = '7px';
      const greetingsSummary = h('span', 'dlb-img-title', '开场白跳转');
      const greetingsRefreshSm = h('button', 'dlb-text-rst usb-bind-head-nowrap', '刷新');
      greetingsRefreshSm.type = 'button';
      greetingsRefreshSm.addEventListener('click', () => {
        loadCharacterGreetingsData(false);
        toast('已刷新开场白列表', 'info');
      });
      greetingsHeadRow.append(greetingsSummary, greetingsRefreshSm);

      const greetingsSearchRow = h('div', 'usb-themes-top');
      const greetingsSearchIn = h('input', 'dlb-input');
      greetingsSearchIn.type = 'search';
      greetingsSearchIn.placeholder = '搜索开场白标题、分组、描述或正文…';
      greetingsSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
      greetingsSearchIn.addEventListener('input', () => {
        M_STATE.greetingsSearch = greetingsSearchIn.value;
        renderGreetingsPage();
      });

      const greetingsRandBtn = h('button', 'usb-friend-gacha-btn');
      greetingsRandBtn.type = 'button';
      greetingsRandBtn.title = '随机抽取一条开场白';
      greetingsRandBtn.innerHTML = `${DICE_ICON_SM}<span>随机</span>`;
      greetingsRandBtn.addEventListener('click', openGreetingRandomPopup);
      greetingsSearchRow.append(greetingsSearchIn, greetingsRandBtn);

      const greetingsGroupRow = h('div', 'usb-hscroll-row');
      greetingsGroupRow.style.marginTop = '7px';
      greetingsGroupRow.style.display = 'none';
      const greetingsGroupMenuBtn = h('button', 'usb-hscroll-menu-btn');
      greetingsGroupMenuBtn.type = 'button';
      greetingsGroupMenuBtn.title = '展开开场白分组列表';
      greetingsGroupMenuBtn.innerHTML = MENU_BARS_ICON;
      greetingsGroupMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        api.toggleStripPopover('greetingsGroups');
      });
      const greetingsGroupChips = h('div', 'usb-hscroll-strip');
      const greetingsGroupPopover = h('div', 'usb-strip-popover');
      greetingsGroupPopover.addEventListener('click', (e) => e.stopPropagation());
      greetingsGroupRow.append(greetingsGroupMenuBtn, greetingsGroupChips, greetingsGroupPopover);
      greetingsToolCard.append(greetingsHeadRow, greetingsSearchRow, greetingsGroupRow);

      const greetingsList = h('div');
      const greetingsFootNote = h(
        'div',
        'usb-bind-foot-note',
        '点右上「随机」抽取开场白 · 点右侧「跳转」瞬切 · 点击条目可完整查看、编辑并保存'
      );
      paneGreetings.append(greetingsToolCard, greetingsList, greetingsFootNote);

      M_UI.greetingsSummary = greetingsSummary;
      M_UI.greetingsRandBtn = greetingsRandBtn;
      M_UI.greetingsGroupRow = greetingsGroupRow;
      M_UI.greetingsGroupMenuBtn = greetingsGroupMenuBtn;
      M_UI.greetingsGroupChips = greetingsGroupChips;
      M_UI.greetingsGroupPopover = greetingsGroupPopover;
      M_UI.greetingsList = greetingsList;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('greetingsGroups', greetingsGroupMenuBtn, greetingsGroupPopover);
      }

      return {
        pane: paneGreetings,
        onShow() {
          loadCharacterGreetingsData(true);
        },
        onRefresh() {
          loadCharacterGreetingsData(false);
          toast('已刷新角色开场白列表', 'info');
        },
        onChatChanged() {
          loadCharacterGreetingsData(false);
        },
        onClear() {
          closeGreetingFullscreenOverlay();
          if (M_UI.greetingsList) M_UI.greetingsList.textContent = '';
          if (M_UI.greetingsGroupChips) M_UI.greetingsGroupChips.textContent = '';
        },
        dispose() {
          disposed = true;
          closeGreetingFullscreenOverlay();
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('greetingsGroups', null, null);
          }
        },
      };
    },
  });
})();
