// SidebarStudio 扩展模块 · 音乐播放 (Music)
// 上传至 GitHub 仓库 modules/music.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'music',
    tabId: 'music',
    label: 'Music',
    zhLabel: '音乐播放',
    version: '1.1',
    mount(api) {
      const {
        h, doc, win, toast, IDB, ICONS, DRAWER_ID,
        showPopup, closePopup, toggleDrawer, downloadJsonFile,
        switchTab, registerStyle, isTabActive, isDrawerOpen,
      } = api;

      let modDead = false;
      const modCleanups = [];
      function listen(target, ev, fn, opts) {
        if (!target || typeof target.addEventListener !== 'function') return;
        target.addEventListener(ev, fn, opts);
        modCleanups.push(() => {
          try { target.removeEventListener(ev, fn, opts); } catch (_) {}
        });
      }

      function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
      }

      function hexToRgb(hex) {
        const clean = String(hex || '').replace('#', '').trim();
        const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
        if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 140, g: 133, b: 119 };
        return {
          r: parseInt(full.slice(0, 2), 16),
          g: parseInt(full.slice(2, 4), 16),
          b: parseInt(full.slice(4, 6), 16),
        };
      }

      function rgbToHex(r, g, b) {
        const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
      }

      function parseAnyColorToHex(raw) {
        const s = String(raw || '').trim();
        if (!s) return null;
        const hexM = s.match(/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/);
        if (hexM) {
          const code = hexM[1];
          const full = code.length === 3 ? code.split('').map((c) => c + c).join('') : code;
          return `#${full.toUpperCase()}`;
        }
        const rgbM = s.match(/^(?:rgba?\s*\(\s*)?(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,\s/]\s*[\d.]+%?)?\s*\)?$/i);
        if (rgbM) {
          const r = parseInt(rgbM[1], 10);
          const g = parseInt(rgbM[2], 10);
          const b = parseInt(rgbM[3], 10);
          if (r <= 255 && g <= 255 && b <= 255) return rgbToHex(r, g, b);
        }
        return null;
      }

      function rgbToHsv(r0, g0, b0) {
        const r = r0 / 255;
        const g = g0 / 255;
        const b = b0 / 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const d = max - min;
        let hDeg = 0;
        if (d !== 0) {
          if (max === r) hDeg = ((g - b) / d + (g < b ? 6 : 0)) * 60;
          else if (max === g) hDeg = ((b - r) / d + 2) * 60;
          else hDeg = ((r - g) / d + 4) * 60;
        }
        const s = max === 0 ? 0 : d / max;
        const v = max;
        return { h: hDeg, s, v };
      }

      function hsvToRgb(hDeg, s, v) {
        const c = v * s;
        const hh = (((hDeg % 360) + 360) % 360) / 60;
        const x = c * (1 - Math.abs((hh % 2) - 1));
        let r = 0, g = 0, b = 0;
        if (hh < 1) { r = c; g = x; }
        else if (hh < 2) { r = x; g = c; }
        else if (hh < 3) { g = c; b = x; }
        else if (hh < 4) { g = x; b = c; }
        else if (hh < 5) { r = x; b = c; }
        else { r = c; b = x; }
        const m = v - c;
        return {
          r: Math.round((r + m) * 255),
          g: Math.round((g + m) * 255),
          b: Math.round((b + m) * 255),
        };
      }

      function getLuminance(hex) {
        const { r, g, b } = hexToRgb(hex);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      }

      function isBlobOrFile(val) {
        if (!val || typeof val !== 'object') return false;
        if (typeof Blob !== 'undefined' && val instanceof Blob) return true;
        if (win && typeof win.Blob !== 'undefined' && val instanceof win.Blob) return true;
        const tag = Object.prototype.toString.call(val);
        if (tag === '[object Blob]' || tag === '[object File]') return true;
        return typeof val.size === 'number' && typeof val.slice === 'function';
      }

      const MUSIC_CSS = `
#${DRAWER_ID} .dlb-pane.is-music-pane {
  overflow: hidden !important;
  padding: 0 !important;
  gap: 0 !important;
  display: none !important;
  flex-direction: column !important;
}
#${DRAWER_ID} .dlb-pane.is-music-pane.is-active {
  display: flex !important;
}

#${DRAWER_ID} .dlb-m-webbar {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding: 8px 13px 7px !important;
  flex-shrink: 0 !important;
  border-bottom: 1px solid var(--dlb-divider) !important;
  background: var(--dlb-bg) !important;
}
#${DRAWER_ID} .dlb-m-acc-link {
  border: none !important;
  background: transparent !important;
  padding: 2px 4px 2px 0 !important;
  color: var(--dlb-ink) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 12.5px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 7px !important;
  cursor: pointer !important;
  min-width: 0 !important;
  max-width: 68% !important;
  transition: opacity 0.15s ease !important;
}
#${DRAWER_ID} .dlb-m-acc-link:hover {
  opacity: 0.78 !important;
}
#${DRAWER_ID} .dlb-m-acc-av {
  width: 24px !important;
  height: 24px !important;
  border-radius: 50% !important;
  background: var(--dlb-surface-hover) !important;
  color: var(--dlb-ink-sub) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  overflow: hidden !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-acc-av img {
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  display: block !important;
}
#${DRAWER_ID} .dlb-m-acc-txt {
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#${DRAWER_ID} .dlb-m-acc-chev {
  color: var(--dlb-ink-muted) !important;
  display: inline-flex !important;
  align-items: center !important;
  flex-shrink: 0 !important;
  margin-left: -2px !important;
}
#${DRAWER_ID} .dlb-m-fl-toggle {
  border: none !important;
  background: transparent !important;
  padding: 3px 4px !important;
  color: var(--dlb-ink-muted) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  transition: color 0.16s ease !important;
}
#${DRAWER_ID} .dlb-m-fl-toggle:hover {
  color: var(--dlb-ink-sub) !important;
}
#${DRAWER_ID} .dlb-m-fl-toggle.is-on {
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .dlb-m-fl-dot-ind {
  width: 6px !important;
  height: 6px !important;
  border-radius: 50% !important;
  background: var(--dlb-border-strong) !important;
  transition: background-color 0.16s ease !important;
}
#${DRAWER_ID} .dlb-m-fl-toggle.is-on .dlb-m-fl-dot-ind {
  background: var(--dlb-accent) !important;
}

#${DRAWER_ID} .dlb-m-stage {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  position: relative !important;
  display: flex !important;
  flex-direction: column !important;
  overflow: hidden !important;
}
#${DRAWER_ID} .dlb-m-view {
  display: none !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch !important;
  padding: 12px 14px 12px !important;
  gap: 10px !important;
}
#${DRAWER_ID} .dlb-m-view.is-active {
  display: flex !important;
}
#${DRAWER_ID} .dlb-m-view.is-now-view {
  overflow: hidden !important;
  padding: 10px 16px 10px !important;
  justify-content: space-between !important;
  gap: 0 !important;
}

#${DRAWER_ID} .dlb-m-now-body {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  position: relative !important;
}
#${DRAWER_ID} .dlb-m-cover-stage {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  justify-content: space-between !important;
  align-items: center !important;
  padding: 4px 0 8px !important;
  gap: 10px !important;
}
#${DRAWER_ID} .dlb-m-view.is-lyrics-mode .dlb-m-cover-stage {
  display: none !important;
}
#${DRAWER_ID} .dlb-m-big-art-wrap {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  width: 100% !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 6px 0 !important;
}
#${DRAWER_ID} .dlb-m-big-art {
  width: 72% !important;
  max-width: 232px !important;
  max-height: 100% !important;
  aspect-ratio: 1 / 1 !important;
  border-radius: 16px !important;
  overflow: hidden !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.11), 0 2px 6px rgba(0, 0, 0, 0.05) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  color: var(--dlb-ink-muted) !important;
  cursor: pointer !important;
  transform: scale(0.94) !important;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.45s ease !important;
}
#${DRAWER_ID} .is-music-playing .dlb-m-big-art {
  transform: scale(1) !important;
  box-shadow: 0 18px 38px rgba(0, 0, 0, 0.15), 0 4px 10px rgba(0, 0, 0, 0.06) !important;
}
#${DRAWER_ID} .dlb-m-big-art:active { transform: scale(0.96) !important; }
#${DRAWER_ID} .dlb-m-big-art img { width: 100% !important; height: 100% !important; object-fit: cover !important; display: none !important; }
#${DRAWER_ID} .dlb-m-big-art.has-img img { display: block !important; }
#${DRAWER_ID} .dlb-m-big-art.has-img .dlb-m-art-fb { display: none !important; }

#${DRAWER_ID} .dlb-m-big-meta {
  width: 100% !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-big-titles {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 2px !important;
}
#${DRAWER_ID} .dlb-m-big-song {
  font-family: var(--dlb-serif) !important;
  font-size: 17px !important;
  font-weight: 700 !important;
  line-height: 1.28 !important;
  color: var(--dlb-ink) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#${DRAWER_ID} .dlb-m-big-artist {
  font-size: 12px !important;
  font-weight: 500 !important;
  color: var(--dlb-ink-sub) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  cursor: pointer !important;
  align-self: flex-start !important;
  max-width: 100% !important;
}
#${DRAWER_ID} .dlb-m-big-artist:hover {
  color: var(--dlb-ink) !important;
  text-decoration: underline !important;
  text-underline-offset: 2px !important;
}
#${DRAWER_ID} .dlb-m-big-lrc-one {
  font-size: 10.5px !important;
  color: var(--dlb-ink-muted) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  margin-top: 2px !important;
  cursor: pointer !important;
}

#${DRAWER_ID} .dlb-m-ghost-btn {
  width: 30px !important;
  height: 30px !important;
  border-radius: 7px !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-muted) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
  transition: color 0.15s ease, transform 0.12s ease !important;
}
#${DRAWER_ID} .dlb-m-ghost-btn:hover {
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .dlb-m-ghost-btn:active {
  transform: scale(0.88) !important;
}
#${DRAWER_ID} .dlb-m-ghost-btn.is-active {
  color: var(--dlb-accent) !important;
}

#${DRAWER_ID} .dlb-m-lyrics-stage {
  display: none !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
  gap: 6px !important;
}
#${DRAWER_ID} .dlb-m-view.is-lyrics-mode .dlb-m-lyrics-stage { display: flex !important; }
#${DRAWER_ID} .dlb-m-small-hdr {
  display: flex !important;
  align-items: center !important;
  gap: 10px !important;
  padding: 4px 0 8px !important;
  border-bottom: 1px solid var(--dlb-divider) !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-small-art {
  width: 42px !important;
  height: 42px !important;
  border-radius: 9px !important;
  overflow: hidden !important;
  flex-shrink: 0 !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  color: var(--dlb-ink-muted) !important;
  cursor: pointer !important;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08) !important;
}
#${DRAWER_ID} .dlb-m-small-art img { width: 100% !important; height: 100% !important; object-fit: cover !important; display: none !important; }
#${DRAWER_ID} .dlb-m-small-art.has-img img { display: block !important; }
#${DRAWER_ID} .dlb-m-small-art.has-img .dlb-m-art-fb { display: none !important; }
#${DRAWER_ID} .dlb-m-small-meta { flex: 1 1 auto !important; min-width: 0 !important; cursor: pointer !important; }
#${DRAWER_ID} .dlb-m-small-song {
  font-family: var(--dlb-serif) !important;
  font-size: 13.5px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#${DRAWER_ID} .dlb-m-small-artist {
  font-size: 11px !important;
  color: var(--dlb-ink-sub) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  margin-top: 1px !important;
}
#${DRAWER_ID} .dlb-m-lyrics-scroll {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  padding: 46px 4px 72px !important;
  scroll-behavior: smooth !important;
  -webkit-overflow-scrolling: touch !important;
  mask-image: linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%) !important;
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%) !important;
}
#${DRAWER_ID} .dlb-m-lrc-line {
  padding: 8px 6px !important;
  border-radius: 10px !important;
  cursor: pointer !important;
  color: var(--dlb-ink-muted) !important;
  opacity: 0.56 !important;
  font-size: 15px !important;
  font-weight: 600 !important;
  line-height: 1.42 !important;
  word-break: break-word !important;
  transform-origin: left center !important;
  transform: scale(0.97) !important;
  transition: color 0.28s ease, opacity 0.28s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1) !important;
}
#${DRAWER_ID} .dlb-m-lrc-line:hover { opacity: 0.88 !important; color: var(--dlb-ink-sub) !important; }
#${DRAWER_ID} .dlb-m-lrc-line.is-active {
  color: var(--dlb-ink) !important;
  opacity: 1 !important;
  font-size: 16.5px !important;
  font-weight: 700 !important;
  transform: scale(1.01) !important;
}
#${DRAWER_ID} .dlb-m-lrc-trans {
  font-size: 12px !important;
  font-weight: 500 !important;
  line-height: 1.42 !important;
  color: var(--dlb-ink-muted) !important;
  margin-top: 3px !important;
}
#${DRAWER_ID} .dlb-m-lrc-line.is-active .dlb-m-lrc-trans { color: var(--dlb-ink-sub) !important; }
#${DRAWER_ID} .dlb-m-lrc-empty {
  height: 100% !important;
  min-height: 140px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: center !important;
  font-size: 12px !important;
  color: var(--dlb-ink-muted) !important;
}

#${DRAWER_ID} .dlb-m-now-controls {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  padding-top: 8px !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-prog-row { display: flex !important; align-items: center !important; gap: 8px !important; width: 100% !important; }
#${DRAWER_ID} .dlb-m-time { font-size: 10px !important; font-weight: 600 !important; font-variant-numeric: tabular-nums !important; color: var(--dlb-ink-muted) !important; min-width: 30px !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-time.is-right { text-align: right !important; }
#${DRAWER_ID} .dlb-m-prog-wrap { flex: 1 1 auto !important; height: 18px !important; display: flex !important; align-items: center !important; cursor: pointer !important; touch-action: none !important; }
#${DRAWER_ID} .dlb-m-prog-track { width: 100% !important; height: 4px !important; border-radius: 999px !important; background: var(--dlb-surface-hover) !important; overflow: hidden !important; transition: height 0.15s ease !important; }
#${DRAWER_ID} .dlb-m-prog-wrap:hover .dlb-m-prog-track { height: 6px !important; }
#${DRAWER_ID} .dlb-m-prog-fill { height: 100% !important; width: 0% !important; background: var(--dlb-accent) !important; border-radius: 999px !important; }
#${DRAWER_ID} .dlb-m-transport { display: flex !important; align-items: center !important; justify-content: space-between !important; padding: 2px 6px 4px !important; }
#${DRAWER_ID} .dlb-m-ctrl {
  width: 36px !important;
  height: 36px !important;
  border-radius: 8px !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-sub) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  transition: color 0.14s ease, transform 0.12s ease !important;
}
#${DRAWER_ID} .dlb-m-ctrl:hover { color: var(--dlb-ink) !important; }
#${DRAWER_ID} .dlb-m-ctrl:active { transform: scale(0.86) !important; }
#${DRAWER_ID} .dlb-m-ctrl.is-active { color: var(--dlb-accent) !important; }
#${DRAWER_ID} .dlb-m-ctrl.is-play {
  width: 42px !important;
  height: 42px !important;
  background: transparent !important;
  color: var(--dlb-ink) !important;
  box-shadow: none !important;
}
#${DRAWER_ID} .dlb-m-ctrl.is-play svg { width: 26px !important; height: 26px !important; }

#${DRAWER_ID} .dlb-m-browser-search {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  height: 34px !important;
  padding: 0 6px 0 11px !important;
  border-radius: 999px !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border-strong) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03) !important;
  flex-shrink: 0 !important;
  transition: border-color 0.16s ease, box-shadow 0.16s ease !important;
}
#${DRAWER_ID} .dlb-m-browser-search:focus-within {
  border-color: var(--dlb-accent) !important;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06) !important;
}
#${DRAWER_ID} .dlb-m-bs-ico {
  color: var(--dlb-ink-muted) !important;
  display: inline-flex !important;
  align-items: center !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-bs-input {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 100% !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 12px !important;
  outline: none !important;
  padding: 0 !important;
}
#${DRAWER_ID} .dlb-m-bs-input::placeholder { color: var(--dlb-ink-muted) !important; }
#${DRAWER_ID} .dlb-m-bs-go {
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-sub) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  padding: 0 8px !important;
  height: 24px !important;
  border-radius: 999px !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
  transition: background-color 0.14s ease, color 0.14s ease !important;
}
#${DRAWER_ID} .dlb-m-bs-go:hover {
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .dlb-m-search-meta {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding: 0 2px 4px !important;
  border-bottom: 1px solid var(--dlb-divider) !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-src-links {
  display: inline-flex !important;
  align-items: center !important;
  gap: 10px !important;
}
#${DRAWER_ID} .dlb-m-src-link {
  border: none !important;
  background: transparent !important;
  padding: 2px 0 !important;
  font-family: var(--dlb-sans) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  color: var(--dlb-ink-muted) !important;
  cursor: pointer !important;
  position: relative !important;
  transition: color 0.15s ease !important;
}
#${DRAWER_ID} .dlb-m-src-link:hover { color: var(--dlb-ink-sub) !important; }
#${DRAWER_ID} .dlb-m-src-link.is-active {
  color: var(--dlb-ink) !important;
  font-weight: 700 !important;
}
#${DRAWER_ID} .dlb-m-src-link.is-active::after {
  content: "" !important;
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: -5px !important;
  height: 1.5px !important;
  border-radius: 99px !important;
  background: var(--dlb-accent) !important;
}
#${DRAWER_ID} .dlb-m-sel-inline {
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-sub) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 10.5px !important;
  font-weight: 600 !important;
  max-width: 96px !important;
  outline: none !important;
  cursor: pointer !important;
  text-align: right !important;
}

#${DRAWER_ID} .dlb-m-minibar {
  display: flex !important;
  align-items: center !important;
  gap: 9px !important;
  margin: 0 11px 6px !important;
  padding: 6px 8px 6px 6px !important;
  border-radius: 12px !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.05) !important;
  flex-shrink: 0 !important;
  cursor: pointer !important;
}
#${DRAWER_ID} .dlb-m-minibar.is-hidden { display: none !important; }
#${DRAWER_ID} .dlb-m-mini-art {
  width: 34px !important;
  height: 34px !important;
  border-radius: 7px !important;
  overflow: hidden !important;
  flex-shrink: 0 !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  color: var(--dlb-ink-muted) !important;
}
#${DRAWER_ID} .dlb-m-mini-art img { width: 100% !important; height: 100% !important; object-fit: cover !important; display: none !important; }
#${DRAWER_ID} .dlb-m-mini-art.has-img img { display: block !important; }
#${DRAWER_ID} .dlb-m-mini-art.has-img .dlb-m-art-fb { display: none !important; }
#${DRAWER_ID} .dlb-m-mini-info { flex: 1 1 auto !important; min-width: 0 !important; }
#${DRAWER_ID} .dlb-m-mini-title { font-size: 12px !important; font-weight: 700 !important; color: var(--dlb-ink) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-mini-sub { font-size: 10px !important; color: var(--dlb-ink-muted) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-mini-btn {
  width: 28px !important;
  height: 28px !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
  padding: 0 !important;
  transition: opacity 0.14s ease, transform 0.12s ease !important;
}
#${DRAWER_ID} .dlb-m-mini-btn:hover { opacity: 0.72 !important; }
#${DRAWER_ID} .dlb-m-mini-btn:active { transform: scale(0.86) !important; }

#${DRAWER_ID} .dlb-m-bottom-nav {
  display: grid !important;
  grid-template-columns: repeat(4, 1fr) !important;
  padding: 5px 8px calc(7px + env(safe-area-inset-bottom, 0px)) !important;
  border-top: 1px solid var(--dlb-divider) !important;
  background: var(--dlb-bg) !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-bnav-btn {
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-muted) !important;
  font-family: var(--dlb-sans) !important;
  font-size: 9.5px !important;
  font-weight: 600 !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 2px !important;
  padding: 4px 0 !important;
  cursor: pointer !important;
  transition: color 0.16s ease !important;
}
#${DRAWER_ID} .dlb-m-bnav-btn:hover { color: var(--dlb-ink-sub) !important; }
#${DRAWER_ID} .dlb-m-bnav-btn.is-active { color: var(--dlb-ink) !important; }

#${DRAWER_ID} .dlb-m-eq { display: inline-flex !important; align-items: flex-end !important; gap: 1.8px !important; width: 11px !important; height: 11px !important; margin-right: 5px !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-eq i { display: block !important; width: 2.2px !important; height: 11px !important; border-radius: 99px !important; background: var(--dlb-accent) !important; transform-origin: bottom center !important; animation: dlbMusicEq 0.85s ease-in-out infinite !important; animation-play-state: paused !important; }
#${DRAWER_ID} .dlb-m-eq i:nth-child(1) { transform: scaleY(0.45); animation-delay: 0s !important; }
#${DRAWER_ID} .dlb-m-eq i:nth-child(2) { transform: scaleY(0.9); animation-delay: 0.2s !important; }
#${DRAWER_ID} .dlb-m-eq i:nth-child(3) { transform: scaleY(0.62); animation-delay: 0.4s !important; }
#${DRAWER_ID} .is-music-playing .dlb-m-eq i { animation-play-state: running !important; }
@keyframes dlbMusicEq { 0%, 100% { transform: scaleY(0.32); opacity: 0.7; } 50% { transform: scaleY(1); opacity: 1; } }

#${DRAWER_ID} .dlb-m-row { display: flex !important; align-items: center !important; gap: 6px !important; }
#${DRAWER_ID} .dlb-m-row .dlb-input { flex: 1 1 auto !important; min-width: 0 !important; }
#${DRAWER_ID} .dlb-m-underline-tabs { display: flex !important; align-items: center !important; gap: 14px !important; border-bottom: 1px solid var(--dlb-divider) !important; padding: 0 2px !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-utab { position: relative !important; border: none !important; background: transparent !important; color: var(--dlb-ink-muted) !important; font-family: var(--dlb-sans) !important; font-size: 12px !important; font-weight: 600 !important; padding: 4px 2px 8px !important; cursor: pointer !important; transition: color 0.16s ease !important; }
#${DRAWER_ID} .dlb-m-utab:hover { color: var(--dlb-ink-sub) !important; }
#${DRAWER_ID} .dlb-m-utab.is-active { color: var(--dlb-ink) !important; font-weight: 700 !important; }
#${DRAWER_ID} .dlb-m-utab.is-active::after { content: "" !important; position: absolute !important; left: 0 !important; right: 0 !important; bottom: -1px !important; height: 2px !important; border-radius: 99px !important; background: var(--dlb-accent) !important; }

#${DRAWER_ID} .dlb-m-group { border-bottom: 1px solid var(--dlb-divider) !important; padding: 3px 0 !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-group:last-child { border-bottom: none !important; }
#${DRAWER_ID} .dlb-m-group-hdr { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; padding: 8px 4px !important; border-radius: 8px !important; cursor: pointer !important; user-select: none !important; transition: background-color 0.14s ease !important; }
#${DRAWER_ID} .dlb-m-group-hdr:hover { background: var(--dlb-surface) !important; }
#${DRAWER_ID} .dlb-m-group-title-wrap { flex: 1 1 auto !important; min-width: 0 !important; display: flex !important; flex-direction: column !important; gap: 1px !important; }
#${DRAWER_ID} .dlb-m-group-title { display: flex !important; align-items: center !important; gap: 5px !important; font-size: 12.5px !important; font-weight: 700 !important; color: var(--dlb-ink) !important; min-width: 0 !important; }
#${DRAWER_ID} .dlb-m-group-name { white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-group-cnt { font-size: 10.5px !important; font-weight: 500 !important; color: var(--dlb-ink-muted) !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-group-sub { font-size: 10.5px !important; color: var(--dlb-ink-muted) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-group-body { display: flex !important; flex-direction: column !important; padding: 2px 0 4px 6px !important; }
#${DRAWER_ID} .dlb-m-group-body.is-collapsed { display: none !important; }

#${DRAWER_ID} .dlb-m-song-row { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; padding: 8px 6px !important; border-radius: 8px !important; border-bottom: 1px solid var(--dlb-divider) !important; cursor: pointer !important; transition: background-color 0.14s ease !important; }
#${DRAWER_ID} .dlb-m-song-row:last-child { border-bottom: none !important; }
#${DRAWER_ID} .dlb-m-song-row:hover, #${DRAWER_ID} .dlb-m-song-row.is-current { background: var(--dlb-surface) !important; }
#${DRAWER_ID} .dlb-m-song-row.is-flash { animation: dlbMusicFlash 1.2s ease !important; }
@keyframes dlbMusicFlash { 0%, 100% { background: var(--dlb-surface); } 35% { background: var(--dlb-surface-hover); } }
#${DRAWER_ID} .dlb-m-song-info { flex: 1 1 auto !important; min-width: 0 !important; }
#${DRAWER_ID} .dlb-m-song-title { display: flex !important; align-items: center !important; font-size: 12px !important; font-weight: 500 !important; color: var(--dlb-ink) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-song-title > span:last-child { white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }
#${DRAWER_ID} .dlb-m-song-row.is-current .dlb-m-song-title { font-weight: 700 !important; }
#${DRAWER_ID} .dlb-m-song-sub { font-size: 10.5px !important; color: var(--dlb-ink-muted) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; margin-top: 1px !important; }
#${DRAWER_ID} .dlb-m-artist-link { cursor: pointer !important; }
#${DRAWER_ID} .dlb-m-artist-link:hover { color: var(--dlb-ink) !important; text-decoration: underline !important; }
#${DRAWER_ID} .dlb-m-acts { display: inline-flex !important; align-items: center !important; gap: 2px !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-icon-btn { width: 24px !important; height: 24px !important; border: none !important; border-radius: 6px !important; background: transparent !important; color: var(--dlb-ink-muted) !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; cursor: pointer !important; padding: 0 !important; flex-shrink: 0 !important; transition: color 0.14s ease !important; }
#${DRAWER_ID} .dlb-m-icon-btn:hover { color: var(--dlb-ink) !important; }

#${DRAWER_ID} .dlb-m-subhdr { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; padding-bottom: 8px !important; border-bottom: 1px solid var(--dlb-divider) !important; flex-shrink: 0 !important; }
#${DRAWER_ID} .dlb-m-subhdr-title { font-family: var(--dlb-serif) !important; font-size: 14px !important; font-weight: 700 !important; color: var(--dlb-ink) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; min-width: 0 !important; flex: 1 1 auto !important; }
#${DRAWER_ID} .dlb-m-sec-hdr { font-size: 10.5px !important; font-weight: 700 !important; color: var(--dlb-ink-muted) !important; padding: 4px 2px 2px !important; }
#${DRAWER_ID} .dlb-m-acc-card { display: flex !important; flex-direction: column !important; align-items: center !important; text-align: center !important; gap: 10px !important; padding: 16px 12px !important; }
#${DRAWER_ID} .dlb-m-avatar { width: 58px !important; height: 58px !important; border-radius: 50% !important; object-fit: cover !important; border: 1.5px solid var(--dlb-border-strong) !important; }
#${DRAWER_ID} .dlb-m-qr-box { width: 142px !important; height: 142px !important; border-radius: 12px !important; background: #FFFFFF !important; border: 1px solid var(--dlb-border) !important; padding: 8px !important; display: flex !important; align-items: center !important; justify-content: center !important; }
#${DRAWER_ID} .dlb-m-qr-box img { width: 100% !important; height: 100% !important; object-fit: contain !important; }
#${DRAWER_ID} .dlb-m-login-form { width: 100% !important; display: flex !important; flex-direction: column !important; gap: 7px !important; text-align: left !important; }

#usb-float-lyrics {
  position: fixed !important;
  contain: layout style !important;
  top: 62px;
  top: max(62px, env(safe-area-inset-top, 0px) + 20px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 9996 !important;
  width: 90vw !important;
  max-width: 376px !important;
  padding: 6px 14px !important;
  border-radius: 18px !important;
  background: transparent !important;
  border: 1px solid transparent !important;
  box-shadow: none !important;
  display: none !important;
  flex-direction: column !important;
  align-items: center !important;
  text-align: center !important;
  gap: 2px !important;
  cursor: grab !important;
  touch-action: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
  font-family: var(--uiFont, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif) !important;
  transition: padding 0.22s ease, background-color 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease !important;
}
#usb-float-lyrics.is-visible { display: flex !important; }
#usb-float-lyrics.is-dragging { transition: none !important; cursor: grabbing !important; }
#usb-float-lyrics.is-panel-open {
  padding: 11px 14px 11px !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  border-color: var(--theme-border-strong, var(--theme-border, #E5E2D9)) !important;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14) !important;
  gap: 8px !important;
}
#usb-float-lyrics .dlb-fl-top { width: 100% !important; display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 8px !important; }
#usb-float-lyrics .dlb-fl-corner {
  width: 26px !important;
  height: 26px !important;
  border: none !important;
  background: transparent !important;
  color: var(--theme-text-muted, #8C8981) !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
}
#usb-float-lyrics.is-panel-open .dlb-fl-corner { display: inline-flex !important; }
#usb-float-lyrics .dlb-fl-corner:hover { color: var(--theme-text-main, #22211E) !important; }
#usb-float-lyrics .dlb-fl-text { flex: 1 1 auto !important; min-width: 0 !important; display: flex !important; flex-direction: column !important; align-items: center !important; gap: 2px !important; touch-action: none !important; }
#usb-float-lyrics .dlb-fl-main {
  width: 100% !important;
  font-size: var(--dlb-fl-size, 15px) !important;
  font-weight: 700 !important;
  line-height: 1.35 !important;
  color: var(--dlb-fl-color, var(--theme-text-main, #22211E)) !important;
  text-shadow: var(--dlb-fl-shadow, 0 1px 4px rgba(255, 255, 255, 0.85)) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#usb-float-lyrics.is-panel-open .dlb-fl-main { text-shadow: none !important; }
#usb-float-lyrics .dlb-fl-trans {
  width: 100% !important;
  font-size: calc(var(--dlb-fl-size, 15px) * 0.78) !important;
  font-weight: 500 !important;
  line-height: 1.3 !important;
  color: var(--dlb-fl-color, var(--theme-text-sub, #54524C)) !important;
  opacity: 0.8 !important;
  text-shadow: var(--dlb-fl-shadow, 0 1px 4px rgba(255, 255, 255, 0.85)) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#usb-float-lyrics.is-panel-open .dlb-fl-trans { text-shadow: none !important; }
#usb-float-lyrics .dlb-fl-trans:empty { display: none !important; }
#usb-float-lyrics .dlb-fl-ctrls { display: none !important; flex-direction: column !important; gap: 8px !important; width: 100% !important; }
#usb-float-lyrics.is-panel-open .dlb-fl-ctrls { display: flex !important; }
#usb-float-lyrics .dlb-fl-transp { display: flex !important; align-items: center !important; justify-content: center !important; gap: 28px !important; }
#usb-float-lyrics .dlb-fl-btn {
  width: 34px !important;
  height: 34px !important;
  border: none !important;
  background: transparent !important;
  color: var(--theme-text-main, #22211E) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  transition: opacity 0.14s ease, transform 0.12s ease !important;
}
#usb-float-lyrics .dlb-fl-btn:hover { opacity: 0.72 !important; }
#usb-float-lyrics .dlb-fl-btn:active { transform: scale(0.86) !important; }
#usb-float-lyrics .dlb-fl-btn.is-play svg { width: 22px !important; height: 22px !important; }
#usb-float-lyrics .dlb-fl-style {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  padding-top: 7px !important;
  border-top: 1px solid var(--theme-divider, var(--theme-border, #E5E2D9)) !important;
}
#usb-float-lyrics .dlb-fl-dots { display: inline-flex !important; align-items: center !important; gap: 7px !important; }
#usb-float-lyrics .dlb-fl-dot {
  width: 17px !important;
  height: 17px !important;
  border-radius: 50% !important;
  border: 1.5px solid var(--theme-border-strong, rgba(128, 128, 128, 0.35)) !important;
  cursor: pointer !important;
  transition: transform 0.14s ease, border-color 0.14s ease !important;
}
#usb-float-lyrics .dlb-fl-dot.is-active {
  border-color: var(--theme-accent, #2C2A26) !important;
  box-shadow: 0 0 0 1.5px var(--theme-card-bg, #FFFFFF), 0 0 0 3px var(--theme-accent, #2C2A26) !important;
}
#usb-float-lyrics .dlb-fl-auto-btn {
  border: none !important;
  background: transparent !important;
  color: var(--theme-text-muted, #8C8981) !important;
  font-size: 10.5px !important;
  font-weight: 600 !important;
  padding: 2px 5px !important;
  border-radius: 6px !important;
  cursor: pointer !important;
}
#usb-float-lyrics .dlb-fl-auto-btn.is-active {
  color: var(--theme-text-main, #22211E) !important;
  background: var(--theme-surface, rgba(128, 128, 128, 0.1)) !important;
}
#usb-float-lyrics .dlb-fl-pal-btn {
  width: 24px !important;
  height: 24px !important;
  border: none !important;
  background: transparent !important;
  color: var(--theme-text-sub, #54524C) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
}
#usb-float-lyrics .dlb-fl-pal-btn:hover { color: var(--theme-text-main, #22211E) !important; }
#usb-float-lyrics .dlb-fl-sz-btn {
  border: none !important;
  background: transparent !important;
  color: var(--theme-text-sub, #54524C) !important;
  font-size: 11.5px !important;
  font-weight: 700 !important;
  padding: 2px 6px !important;
  border-radius: 6px !important;
  cursor: pointer !important;
}
#usb-float-lyrics .dlb-fl-sz-btn:hover { color: var(--theme-text-main, #22211E) !important; }

#usb-fl-color-modal {
  position: fixed !important;
  inset: 0 !important;
  z-index: 10020 !important;
  background: rgba(0, 0, 0, 0.28) !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 16px !important;
  font-family: var(--uiFont, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif) !important;
}
#usb-fl-color-modal.is-open { display: flex !important; }
#usb-fl-color-modal .dlb-flcp-card {
  width: 90vw !important;
  max-width: 296px !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  border: 1px solid var(--theme-border-strong, var(--theme-border, #E5E2D9)) !important;
  border-radius: 14px !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18) !important;
  padding: 13px 14px 14px !important;
  color: var(--theme-text-main, #22211E) !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  box-sizing: border-box !important;
}
#usb-fl-color-modal * { box-sizing: border-box !important; }
#usb-fl-color-modal .dlb-flcp-hdr { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 8px !important; }
#usb-fl-color-modal .dlb-flcp-title { font-family: var(--serifFont, Georgia, serif) !important; font-size: 14px !important; font-weight: 700 !important; color: var(--theme-text-main, #22211E) !important; }
#usb-fl-color-modal .dlb-flcp-sv {
  position: relative !important;
  width: 100% !important;
  height: 124px !important;
  border-radius: 9px !important;
  overflow: hidden !important;
  cursor: crosshair !important;
  touch-action: none !important;
  border: 1px solid var(--theme-border, #E5E2D9) !important;
}
#usb-fl-color-modal .dlb-flcp-sv-w { position: absolute !important; inset: 0 !important; background: linear-gradient(90deg, #FFFFFF, rgba(255, 255, 255, 0)) !important; pointer-events: none !important; }
#usb-fl-color-modal .dlb-flcp-sv-b { position: absolute !important; inset: 0 !important; background: linear-gradient(0deg, #000000, rgba(0, 0, 0, 0)) !important; pointer-events: none !important; }
#usb-fl-color-modal .dlb-flcp-cur {
  position: absolute !important;
  width: 14px !important;
  height: 14px !important;
  border-radius: 50% !important;
  border: 2px solid #FFFFFF !important;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.45) !important;
  transform: translate(-50%, -50%) !important;
  pointer-events: none !important;
}
#usb-fl-color-modal .dlb-flcp-hue-row { display: flex !important; align-items: center !important; gap: 9px !important; }
#usb-fl-color-modal .dlb-flcp-sw { width: 24px !important; height: 24px !important; border-radius: 50% !important; border: 1.5px solid var(--theme-border-strong, #D0CDC5) !important; flex-shrink: 0 !important; }
#usb-fl-color-modal .dlb-flcp-hue {
  flex: 1 1 auto !important;
  -webkit-appearance: none !important;
  appearance: none !important;
  height: 9px !important;
  border-radius: 999px !important;
  background: linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%) !important;
  outline: none !important;
  cursor: pointer !important;
}
#usb-fl-color-modal .dlb-flcp-hue::-webkit-slider-thumb {
  -webkit-appearance: none !important;
  appearance: none !important;
  width: 16px !important;
  height: 16px !important;
  border-radius: 50% !important;
  background: #FFFFFF !important;
  border: 2px solid var(--theme-accent, #2C2A26) !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25) !important;
}
#usb-fl-color-modal .dlb-flcp-preview {
  padding: 8px 10px !important;
  border-radius: 8px !important;
  background: var(--theme-surface, #F2F0EB) !important;
  border: 1px solid var(--theme-border, #E5E2D9) !important;
  text-align: center !important;
  font-size: 13px !important;
  font-weight: 700 !important;
}
#usb-fl-color-modal .dlb-flcp-row { display: flex !important; align-items: center !important; gap: 7px !important; }
#usb-fl-color-modal .dlb-flcp-in {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 30px !important;
  padding: 0 9px !important;
  border-radius: 8px !important;
  border: 1px solid var(--theme-border-strong, #D0CDC5) !important;
  background: var(--theme-bg, #F5F4F0) !important;
  color: var(--theme-text-main, #22211E) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important;
  font-size: 11.5px !important;
  outline: none !important;
}
#usb-fl-color-modal .dlb-flcp-btn {
  height: 30px !important;
  padding: 0 11px !important;
  border-radius: 8px !important;
  border: 1px solid var(--theme-border-strong, #D0CDC5) !important;
  background: var(--theme-card-bg, #FFFFFF) !important;
  color: var(--theme-text-main, #22211E) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
}
#usb-fl-color-modal .dlb-flcp-btn.is-primary {
  background: var(--theme-accent, #2C2A26) !important;
  color: var(--theme-accent-fg, #FFFFFF) !important;
  border-color: var(--theme-accent, #2C2A26) !important;
}

@media (min-width: 640px) and (max-width: 1023px) {
  #usb-float-lyrics {
    max-width: 410px !important;
  }
}
@media (min-width: 1024px) {
  #usb-float-lyrics {
    max-width: 440px !important;
  }
}

#${DRAWER_ID} .dlb-m-pl-toolbar {
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-pl-toolbar .dlb-m-row .dlb-btn {
  min-width: 68px !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .dlb-m-local-import-btn {
  width: 100% !important;
  height: 32px !important;
  justify-content: center !important;
  gap: 6px !important;
  border-style: dashed !important;
}
#${DRAWER_ID} .dlb-m-local-tag {
  display: inline-block !important;
  margin-left: 5px !important;
  padding: 0 5px !important;
  border-radius: 4px !important;
  font-size: 9.5px !important;
  line-height: 15px !important;
  font-weight: 600 !important;
  color: var(--dlb-accent) !important;
  background: var(--dlb-accent-soft) !important;
  vertical-align: middle !important;
}

#${DRAWER_ID} .dlb-m-song-row {
  content-visibility: auto !important;
  contain-intrinsic-size: auto 54px !important;
}
`;
      if (typeof registerStyle === 'function') {
        registerStyle('usb-ext-music-style', MUSIC_CSS);
      }

      try {
        if (doc.head && !doc.querySelector('meta[name="referrer"]')) {
          const metaRef = doc.createElement('meta');
          metaRef.name = 'referrer';
          metaRef.content = 'no-referrer';
          metaRef.id = 'usb-music-no-referrer';
          doc.head.appendChild(metaRef);
        }
      } catch (_) {}

      const M_CFG = {
        NETEASE_API_BASES: [
          'https://api-enhanced-ten.vercel.app',
          'https://netease-cloud-music-api-gamma-orpin.vercel.app',
        ],
        NETEASE_REAL_IP: '116.25.146.177',
        QQ_OPEN_API: 'https://tang.api.s01s.cn/music_open_api.php',
        QQ_FALLBACK_APIS: {
          VKEYS_LINK: 'https://api.vkeys.cn/music/tencent/song/link',
          VKEYS_LYRIC: 'https://api.vkeys.cn/v2/music/tencent/lyric',
          HK0CC: 'https://api.hk0.cc/api/qqmusic',
          CHKSZ: 'https://api.chksz.com/api/qq_music',
          XUNHUISI: 'https://api.xunhuisi.store/API/QQMusic/Song.php',
          YUTANG: 'https://api.yutangxiaowu.cn/api/v1/qqmusic/music',
          LPZ: 'https://lpz.chatc.vip/apiqq.php',
          MIKUS_METING: 'https://meting.mikus.ink/api',
        },
        API_GD_LIST: [
          'https://music-api.gdstudio.org/api.php',
          'https://music-api.gdstudio.xyz/api.php',
        ],
        API_GD: 'https://music-api.gdstudio.org/api.php',
        API_VKEYS: 'https://api.vkeys.cn/v2/music',
        BILI_NAV_API: 'https://api.bilibili.com/x/web-interface/nav',
        BILI_WBI_SEARCH_API: 'https://api.bilibili.com/x/web-interface/wbi/search/type',
        BILI_APP_SEARCH_API: 'https://app.bilibili.com/x/v2/search',
        BILI_AUDIO_SEARCH_API: 'https://api.bilibili.com/audio/music-service-c/s',
        BILI_AUDIO_URL_API: 'https://www.bilibili.com/audio/music-service-c/web/url',
        BILI_VIEW_API: 'https://api.bilibili.com/x/web-interface/view',
        BILI_PLAYURL_API: 'https://api.bilibili.com/x/player/playurl',
        BILI_RSSHUB_BASES: ['https://rsshub.app', 'https://rsshub.rssforever.com'],
        BILI_52VMY_SEARCH_API: 'https://api.52vmy.cn/api/query/bilibili/video',
        BILI_BPARSE_API: 'https://api.injahow.cn/bparse/',
        BILI_MIR6_API: 'https://api.mir6.com/api/bzjiexi',
        CORS_PROXIES: [
          (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
          (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
          (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
        ],
        METING_APIS: [
          'https://api.qijieya.cn/meting/',
          'https://api.i-meto.com/meting/api',
          'https://api.injahow.cn/meting/',
          'https://api.amarea.cn/meting/',
          'https://api.moeyao.cn/meting/',
        ],
        NETEASE_TIMEOUT_MS: 5000,
        KEYS: {
          COOKIE: 'st_am_net_cookie',
          USER: 'st_am_net_user',
          CUSTOM_API: 'st_am_net_custom_api_v1',
          PLAYLIST: 'st_am_playlists_v1',
          GROUPS_ORDER: 'st_am_groups_order_v1',
          CUR_IDX: 'st_am_cur_index_v1',
          PLAYING_GROUP: 'st_am_playing_group_v1',
          MODE: 'st_am_play_mode_v1',
          FAVS: 'st_am_favorites_v1',
          SEARCH_SRC: 'st_am_search_src_v1',
          DAILY_HISTORY: 'st_am_daily_history_v1',
          DAILY_HISTORY_DELETED: 'st_am_daily_history_deleted_v1',
          FLOAT_CFG: 'usb_music_float_cfg_v1',
        },
      };

      const M_DEFAULT_PLAYLIST = [
        {
          title: 'Chasing Pavements',
          artist: 'Adele',
          id: '16435049',
          source: 'netease',
          apiType: 'netease',
          cover: 'https://p2.music.126.net/6y-UleORITEDbvrOLV0Q8A==/5639395138885805.jpg',
          src: null,
          playlistName: '默认歌单',
        },
        {
          title: 'Rolling in the Deep',
          artist: 'Adele',
          id: '16431842',
          source: 'netease',
          apiType: 'netease',
          cover: 'https://p1.music.126.net/1g3s5c6k9p0q2r4t6u8w0y==/109951165432109876.jpg',
          src: null,
          playlistName: '默认歌单',
        },
        {
          title: 'Manchild',
          artist: 'Sabrina Carpenter',
          src: 'https://www.image2url.com/r2/default/audio/1786023382019-6ca49f72-25bd-4fa3-a373-337ef5dc9d15.mp3',
          cover: '',
          playlistName: '默认歌单',
        },
        {
          title: 'Espresso',
          artist: 'Sabrina Carpenter',
          src: 'https://www.image2url.com/r2/default/audio/1786023250217-11d64d7c-b785-4739-8f0a-f98bd5afc9c7.mp3',
          cover: '',
          playlistName: '默认歌单',
        },
      ];

      const M_ICONS = {
        note: `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
        noteSm: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
        play: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7.5 5.25c0-.96 1.05-1.55 1.87-1.04l10.5 6.75c.75.48.75 1.6 0 2.08l-10.5 6.75c-.82.51-1.87-.08-1.87-1.04V5.25z"/></svg>`,
        pause: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6.5" y="4.5" width="4.2" height="15" rx="1.6"/><rect x="13.3" y="4.5" width="4.2" height="15" rx="1.6"/></svg>`,
        prev: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M11.8 12.68a.85.85 0 0 1 0-1.36l7.85-5.72c.58-.42 1.35 0 1.35.68v11.44c0 .68-.77 1.1-1.35.68l-7.85-5.72zM3.3 12.68a.85.85 0 0 1 0-1.36l7.85-5.72c.58-.42 1.35 0 1.35.68v11.44c0 .68-.77 1.1-1.35.68L3.3 12.68z"/></svg>`,
        next: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12.2 11.32a.85.85 0 0 1 0 1.36l-7.85 5.72c-.58.42-1.35 0-1.35-.68V6.28c0-.68.77-1.1 1.35-.68l7.85 5.72zm8.5 0a.85.85 0 0 1 0 1.36l-7.85 5.72c-.58.42-1.35 0-1.35-.68V6.28c0-.68.77-1.1 1.35-.68l7.85 5.72z"/></svg>`,
        starOutline: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
        starFilled: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
        starSm: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
        shuffle: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
        repeat: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
        repeatOne: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1.5v4.5"/></svg>`,
        sourceSwitch: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
        lyrics: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="8" y1="8.5" x2="16" y2="8.5"/><line x1="8" y1="12" x2="13" y2="12"/></svg>`,
        disc: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/></svg>`,
        list: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4.2" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="18" r="1.1" fill="currentColor" stroke="none"/></svg>`,
        search: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`,
        cloud: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>`,
        user: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
        palette: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".9" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".9" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".9" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-1 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>`,
        locate: `<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>`,
        folderPlus: `<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
      };

      const EQ_HTML = `<span class="dlb-m-eq" title="正在播放"><i></i><i></i><i></i></span>`;

      const MS = {
        view: 'now',
        prevMainView: 'now',
        nowMode: 'cover',
        cloudMode: 'user',
        searchSource: 'netease',
        playlist: [],
        currentIndex: 0,
        playingGroup: '默认歌单',
        onlineQueue: null,
        isPlayingOnlineQueue: false,
        expandedOnlinePlaylists: new Set(),
        onlinePlaylistTracksCache: new Map(),
        onlinePlaylistPagerCache: new Map(),
        userCloudPlaylistsCache: [],
        subArtistsCache: [],
        subArtistIds: new Set(),
        subArtistsLoaded: false,
        currentArtistView: null,
        playMode: 'all',
        favorites: new Set(),
        collapsedGroups: new Set(),
        customGroups: ['默认歌单', '我的最爱'],
        activeTargetGroup: '默认歌单',
        userCookie: '',
        userInfo: null,
        customApiBase: '',
        activeNeteaseNodeIdx: 0,
        qrTimer: null,
        lyrics: [],
        lyricNodes: [],
        lastActiveLyricNode: null,
        currentLyricIdx: -1,
        userScrollingLyrics: false,
        userScrollTimer: null,
        isDraggingProgress: false,
        isResolvingTrack: false,
        consecutiveFailures: 0,
        loadToken: 0,
        sourceSearchToken: 0,
        prewarmedForToken: -1,
        prewarmedNextIndex: null,
        floatCfg: { enabled: false, size: 15, colorMode: 'auto', color: '#22211E', top: null },
        inited: false,
      };

      const qqDetailCache = new Map();
      const biliDetailCache = new Map();
      let biliWbiKeyCache = null;

      function normalizeCustomApiBase(raw) {
        let s = String(raw || '').trim().replace(/\/+$/, '');
        if (!s) return '';
        if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
        return s;
      }

      function readStoredCustomApi() {
        const keys = [M_CFG.KEYS.CUSTOM_API, 'st_music_custom_netease_api', 'netease_custom_api_base'];
        for (const k of keys) {
          try {
            const v = win.localStorage.getItem(k);
            if (v && v.trim()) return normalizeCustomApiBase(v);
          } catch (_) {}
        }
        return '';
      }

      function saveStoredCustomApi(raw) {
        const clean = normalizeCustomApiBase(raw);
        MS.customApiBase = clean;
        const keys = [M_CFG.KEYS.CUSTOM_API, 'st_music_custom_netease_api', 'netease_custom_api_base'];
        keys.forEach((k) => {
          try {
            if (clean) win.localStorage.setItem(k, clean);
            else win.localStorage.removeItem(k);
          } catch (_) {}
        });
        return clean;
      }

      try {
        MS.userCookie = win.localStorage.getItem(M_CFG.KEYS.COOKIE) || '';
        MS.userInfo = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.USER) || 'null');
        MS.customApiBase = readStoredCustomApi();
        const savedList = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.PLAYLIST) || 'null');
        MS.playlist = Array.isArray(savedList) && savedList.length > 0 ? savedList : M_DEFAULT_PLAYLIST.slice();

        const savedGroups = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.GROUPS_ORDER) || 'null');
        if (Array.isArray(savedGroups) && savedGroups.length > 0) MS.customGroups = savedGroups;
        MS.playlist.forEach((s) => {
          const g = s.playlistName || '默认歌单';
          if (!MS.customGroups.includes(g)) MS.customGroups.push(g);
        });
        MS.customGroups.forEach((g) => MS.collapsedGroups.add(g));

        MS.currentIndex = Math.min(
          parseInt(win.localStorage.getItem(M_CFG.KEYS.CUR_IDX) || '0', 10) || 0,
          Math.max(0, MS.playlist.length - 1)
        );
        const savedGroup = win.localStorage.getItem(M_CFG.KEYS.PLAYING_GROUP);
        MS.playingGroup = savedGroup || MS.playlist[MS.currentIndex]?.playlistName || '默认歌单';

        const savedMode = win.localStorage.getItem(M_CFG.KEYS.MODE);
        if (['all', 'one', 'shuffle'].includes(savedMode)) MS.playMode = savedMode;
        const savedFavs = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.FAVS) || '[]');
        if (Array.isArray(savedFavs)) MS.favorites = new Set(savedFavs);
        const savedSrc = win.localStorage.getItem(M_CFG.KEYS.SEARCH_SRC);
        if (['netease', 'qq', 'bilibili', 'all'].includes(savedSrc)) MS.searchSource = savedSrc;
        const savedFl = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.FLOAT_CFG) || 'null');
        if (savedFl && typeof savedFl === 'object') MS.floatCfg = { ...MS.floatCfg, ...savedFl };
      } catch (_) {
        MS.playlist = M_DEFAULT_PLAYLIST.slice();
        MS.customGroups.forEach((g) => MS.collapsedGroups.add(g));
      }

      const LOCAL_MUSIC_GROUP = '本地音乐';
      const localAudioUrlMap = new Map();

      function isLocalAudioSong(song) {
        return Boolean(song && (song.isLocalFile || song.apiType === 'local' || song.source === 'local'));
      }

      function cleanMusicSearchKw(song) {
        if (!song) return '';
        const title = String(song.title || '').trim();
        const rawArtist = String(song.artist || '').trim();
        const artist = (!rawArtist || rawArtist === '本地音频' || rawArtist === '未知歌手') ? '' : rawArtist;
        return `${title} ${artist}`.trim();
      }

      async function removeLocalAudioAsset(song) {
        if (!song || !song.localAudioKey) return;
        const key = song.localAudioKey;
        const cachedUrl = localAudioUrlMap.get(key);
        if (cachedUrl) {
          try { URL.revokeObjectURL(cachedUrl); } catch (_) {}
          localAudioUrlMap.delete(key);
        }
        const stillUsed = MS.playlist.some((s) => s && s !== song && s.localAudioKey === key);
        if (!stillUsed) {
          try { await IDB.del(key); } catch (_) {}
        }
      }

      function saveMusicState() {
        try {
          const cleanPlaylist = (MS.playlist || []).map((s) => {
            if (!s || typeof s !== 'object') return s;
            if (typeof s.src === 'string' && s.src.startsWith('blob:')) {
              return { ...s, src: null };
            }
            return s;
          });
          win.localStorage.setItem(M_CFG.KEYS.PLAYLIST, JSON.stringify(cleanPlaylist));
          win.localStorage.setItem(M_CFG.KEYS.GROUPS_ORDER, JSON.stringify(MS.customGroups));
          win.localStorage.setItem(M_CFG.KEYS.CUR_IDX, String(MS.currentIndex));
          win.localStorage.setItem(M_CFG.KEYS.PLAYING_GROUP, MS.playingGroup || '默认歌单');
          win.localStorage.setItem(M_CFG.KEYS.MODE, MS.playMode);
          win.localStorage.setItem(M_CFG.KEYS.FAVS, JSON.stringify([...MS.favorites]));
          win.localStorage.setItem(M_CFG.KEYS.SEARCH_SRC, MS.searchSource);
        } catch (_) {}
      }

      function saveFloatCfg() {
        try { win.localStorage.setItem(M_CFG.KEYS.FLOAT_CFG, JSON.stringify(MS.floatCfg)); } catch (_) {}
      }

      function escHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      }

      function fmtTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
      }

      function getCurrentSong() {
        if (MS.isPlayingOnlineQueue && MS.onlineQueue && Array.isArray(MS.onlineQueue.tracks)) {
          return MS.onlineQueue.tracks[MS.onlineQueue.currentIndex] || null;
        }
        return MS.playlist[MS.currentIndex] || null;
      }

      function isSameSong(a, b) {
        if (!a || !b) return false;
        if (a === b) return true;
        if (a.id && b.id && String(a.id) === String(b.id) && (a.source || 'netease') === (b.source || 'netease')) return true;
        if (a.src && b.src && a.src === b.src) return true;
        return false;
      }

      function getSongKey(song) {
        return song ? `${song.source || 'local'}:${song.id || song.src || song.title}` : '';
      }

      function normalizeMediaUrl(u) {
        let s = String(u || '').trim();
        if (s.startsWith('//')) s = 'https:' + s;
        if (!/^https?:\/\//i.test(s)) return '';
        if (s.startsWith('http://') && (win.location?.protocol === 'https:' || /qqmusic\.qq\.com|gtimg\.cn|y\.qq\.com|126\.net|hdslb\.com|bilivideo\.com/i.test(s))) {
          return 'https://' + s.slice(7);
        }
        return s;
      }

      function stripHtmlTags(str) {
        return String(str || '')
          .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').trim();
      }

      const audio = doc.createElement('audio');
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      audio.preload = 'auto';
      audio.volume = 0.9;
      audio.style.display = 'none';
      doc.body.appendChild(audio);

      ['usb-float-lyrics', 'usb-fl-color-modal'].forEach((id) => {
        const old = doc.getElementById(id);
        if (old) old.remove();
      });

      const floatEl = h('div');
      floatEl.id = 'usb-float-lyrics';
      floatEl.innerHTML = `
        <div class="dlb-fl-top">
          <button type="button" class="dlb-fl-corner" data-fl="open" title="打开音乐页面">${ICONS.expand}</button>
          <div class="dlb-fl-text" data-fl="wrap" title="单击展开控制栏 · 按住上下拖动">
            <div class="dlb-fl-main" data-fl="main">Music</div>
            <div class="dlb-fl-trans" data-fl="trans"></div>
          </div>
          <button type="button" class="dlb-fl-corner" data-fl="close" title="关闭悬浮歌词">${ICONS.close}</button>
        </div>
        <div class="dlb-fl-ctrls">
          <div class="dlb-fl-transp">
            <button type="button" class="dlb-fl-btn" data-fl="prev" title="上一首">${M_ICONS.prev}</button>
            <button type="button" class="dlb-fl-btn is-play" data-fl="play" title="播放/暂停">${M_ICONS.play}</button>
            <button type="button" class="dlb-fl-btn" data-fl="next" title="下一首">${M_ICONS.next}</button>
          </div>
          <div class="dlb-fl-style">
            <div class="dlb-fl-dots" data-fl="dots">
              <button type="button" class="dlb-fl-auto-btn" data-fl="auto" title="默认跟随当前主题配色">主题</button>
              <span class="dlb-fl-dot" data-flc="#22211E" style="background:#22211E;" title="炭墨黑"></span>
              <span class="dlb-fl-dot" data-flc="#F7F7F9" style="background:#F7F7F9;" title="柔白"></span>
              <span class="dlb-fl-dot" data-flc="#B57B84" style="background:#B57B84;" title="樱粉"></span>
              <span class="dlb-fl-dot" data-flc="#5C7494" style="background:#5C7494;" title="雾蓝"></span>
              <button type="button" class="dlb-fl-pal-btn" data-fl="palette" title="打开调色板自定义悬浮歌词颜色">${M_ICONS.palette}</button>
            </div>
            <div>
              <button type="button" class="dlb-fl-sz-btn" data-fl="dec" title="缩小字号">T-</button>
              <button type="button" class="dlb-fl-sz-btn" data-fl="inc" title="放大字号">T+</button>
            </div>
          </div>
        </div>
      `;
      doc.body.appendChild(floatEl);

      const flColorModal = h('div');
      flColorModal.id = 'usb-fl-color-modal';
      flColorModal.innerHTML = `
        <div class="dlb-flcp-card">
          <div class="dlb-flcp-hdr">
            <span class="dlb-flcp-title">悬浮歌词调色板</span>
            <button type="button" class="dlb-flcp-btn" data-cp="auto" style="height:24px;padding:0 8px;font-size:10px;">跟随主题</button>
          </div>
          <div class="dlb-flcp-sv" data-cp="sv">
            <div class="dlb-flcp-sv-w"></div>
            <div class="dlb-flcp-sv-b"></div>
            <div class="dlb-flcp-cur" data-cp="cur"></div>
          </div>
          <div class="dlb-flcp-hue-row">
            <div class="dlb-flcp-sw" data-cp="sw"></div>
            <input type="range" class="dlb-flcp-hue" data-cp="hue" min="0" max="360" step="1" value="0">
          </div>
          <div class="dlb-flcp-preview" data-cp="prev">那次季候风 吹得那样空</div>
          <div class="dlb-flcp-row">
            <input type="text" class="dlb-flcp-in" data-cp="in" placeholder="#22211E 或 rgb(34,33,30)" spellcheck="false">
            <button type="button" class="dlb-flcp-btn is-primary" data-cp="ok">完成</button>
          </div>
        </div>
      `;
      doc.body.appendChild(flColorModal);

      const flq = (k) => floatEl.querySelector(`[data-fl="${k}"]`);
      const cpq = (k) => flColorModal.querySelector(`[data-cp="${k}"]`);
      let cpH = 0, cpS = 0, cpV = 0.15, cpDragging = false;

      function getActiveThemeTextHex() {
        if (typeof api.getActiveThemeTextHex === 'function') {
          try {
            const c = api.getActiveThemeTextHex();
            if (c) return c;
          } catch (_) {}
        }
        return '#22211E';
      }

      function applyFloatAppearance() {
        const cfg = MS.floatCfg;
        floatEl.classList.toggle('is-visible', Boolean(cfg.enabled));
        if (!cfg.enabled) floatEl.classList.remove('is-panel-open');
        const sz = clamp(Number(cfg.size) || 15, 12, 24);
        const isAuto = cfg.colorMode !== 'custom';
        const effectiveHex = isAuto ? getActiveThemeTextHex() : (cfg.color || '#22211E');
        const isLightText = getLuminance(effectiveHex) > 0.55;

        floatEl.style.setProperty('--dlb-fl-size', `${sz}px`);
        if (isAuto) {
          floatEl.style.removeProperty('--dlb-fl-color');
        } else {
          floatEl.style.setProperty('--dlb-fl-color', effectiveHex);
        }
        floatEl.style.setProperty('--dlb-fl-shadow', isLightText ? '0 1px 4px rgba(0,0,0,0.45)' : '0 1px 4px rgba(255,255,255,0.85)');
        if (typeof cfg.top === 'number' && Number.isFinite(cfg.top)) {
          floatEl.style.setProperty('top', `${clamp(cfg.top, 8, Math.max(80, (win.innerHeight || 640) - 56))}px`, 'important');
        }
        if (typeof cfg.left === 'number' && Number.isFinite(cfg.left)) {
          const vw = win.innerWidth || 380;
          const w = floatEl.offsetWidth || Math.min(376, vw * 0.9);
          floatEl.style.setProperty('left', `${clamp(cfg.left, 8, Math.max(8, vw - w - 8))}px`, 'important');
          floatEl.style.setProperty('transform', 'none', 'important');
        }
        flq('auto').classList.toggle('is-active', isAuto);
        floatEl.querySelectorAll('.dlb-fl-dot').forEach((d) => {
          d.classList.toggle('is-active', !isAuto && (d.getAttribute('data-flc') || '').toUpperCase() === effectiveHex.toUpperCase());
        });
        if (btnFloatToggle) btnFloatToggle.classList.toggle('is-on', Boolean(cfg.enabled));
      }

      function updateCpVisual(updateInput = true) {
        const rgb = hsvToRgb(cpH, cpS, cpV);
        const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
        cpq('sv').style.background = `hsl(${cpH}, 100%, 50%)`;
        cpq('cur').style.left = `${(cpS * 100).toFixed(1)}%`;
        cpq('cur').style.top = `${((1 - cpV) * 100).toFixed(1)}%`;
        cpq('hue').value = String(Math.round(cpH));
        cpq('sw').style.background = hex;
        cpq('prev').style.color = hex;
        if (updateInput) cpq('in').value = hex;
        MS.floatCfg.colorMode = 'custom';
        MS.floatCfg.color = hex;
        applyFloatAppearance();
      }

      function openFloatColorModal() {
        const curHex = MS.floatCfg.colorMode === 'custom' ? (MS.floatCfg.color || '#22211E') : getActiveThemeTextHex();
        const rgb = hexToRgb(curHex);
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        cpH = hsv.h; cpS = hsv.s; cpV = hsv.v;
        cpq('prev').textContent = flq('main').textContent || '那次季候风 吹得那样空';
        flColorModal.classList.add('is-open');
        updateCpVisual(true);
      }

      function closeFloatColorModal() {
        flColorModal.classList.remove('is-open');
        saveFloatCfg();
      }

      const handleSv = (x, y) => {
        const r = cpq('sv').getBoundingClientRect();
        if (!r.width || !r.height) return;
        cpS = clamp((x - r.left) / r.width, 0, 1);
        cpV = clamp(1 - (y - r.top) / r.height, 0, 1);
        updateCpVisual(true);
      };
      cpq('sv').addEventListener('pointerdown', (e) => { e.stopPropagation(); cpDragging = true; cpq('sv').setPointerCapture(e.pointerId); handleSv(e.clientX, e.clientY); });
      cpq('sv').addEventListener('pointermove', (e) => { if (cpDragging) handleSv(e.clientX, e.clientY); });
      cpq('sv').addEventListener('pointerup', () => { cpDragging = false; saveFloatCfg(); });
      cpq('sv').addEventListener('pointercancel', () => { cpDragging = false; });
      cpq('hue').addEventListener('input', () => { cpH = Number(cpq('hue').value) || 0; updateCpVisual(true); });
      cpq('hue').addEventListener('change', saveFloatCfg);
      cpq('in').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') closeFloatColorModal(); });
      cpq('in').addEventListener('input', () => {
        const parsed = parseAnyColorToHex(cpq('in').value);
        if (parsed) { const rgb = hexToRgb(parsed); const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b); cpH = hsv.h; cpS = hsv.s; cpV = hsv.v; updateCpVisual(false); }
      });
      cpq('auto').addEventListener('click', () => {
        MS.floatCfg.colorMode = 'auto';
        saveFloatCfg();
        applyFloatAppearance();
        closeFloatColorModal();
        toast('悬浮歌词已恢复跟随主题配色', 'info');
      });
      cpq('ok').addEventListener('click', closeFloatColorModal);
      flColorModal.addEventListener('click', (e) => { if (e.target === flColorModal) closeFloatColorModal(); });

      function updateFloatLyricsText(mainTxt, transTxt = '') {
        flq('main').textContent = mainTxt || 'Music';
        flq('trans').textContent = transTxt || '';
      }

      let flDragging = false, flMoved = false, flSkipClick = false;
      let flPointerId = null, flStartX = 0, flStartY = 0, flInitLeft = 0, flInitTop = 62, flRectW = 300, flRectH = 56;
      floatEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.target.closest('.dlb-fl-dot')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const rect = floatEl.getBoundingClientRect();
        flDragging = true;
        flMoved = false;
        flPointerId = e.pointerId;
        flStartX = e.clientX;
        flStartY = e.clientY;
        flInitLeft = rect.left;
        flInitTop = rect.top;
        flRectW = rect.width || 300;
        flRectH = rect.height || 56;
        floatEl.classList.add('is-dragging');
        try { floatEl.setPointerCapture(e.pointerId); } catch (_) {}
      });
      const onFlMove = (e) => {
        if (!flDragging) return;
        if (flPointerId !== null && e.pointerId !== undefined && e.pointerId !== flPointerId) return;
        const dx = e.clientX - flStartX;
        const dy = e.clientY - flStartY;
        if (!flMoved && Math.hypot(dx, dy) > 5) flMoved = true;
        if (flMoved) {
          const vw = win.innerWidth || doc.documentElement.clientWidth || 380;
          const vh = win.innerHeight || doc.documentElement.clientHeight || 640;
          const nx = clamp(flInitLeft + dx, 8, Math.max(8, vw - flRectW - 8));
          const ny = clamp(flInitTop + dy, 8, Math.max(8, vh - Math.max(48, flRectH) - 8));
          floatEl.style.setProperty('left', `${Math.round(nx)}px`, 'important');
          floatEl.style.setProperty('top', `${Math.round(ny)}px`, 'important');
          floatEl.style.setProperty('transform', 'none', 'important');
        }
      };
      const onFlUp = (e) => {
        if (!flDragging) return;
        if (flPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== flPointerId) return;
        flDragging = false;
        floatEl.classList.remove('is-dragging');
        try { if (flPointerId !== null) floatEl.releasePointerCapture(flPointerId); } catch (_) {}
        flPointerId = null;
        if (flMoved) {
          flSkipClick = true;
          win.setTimeout(() => { flSkipClick = false; }, 120);
          const r = floatEl.getBoundingClientRect();
          MS.floatCfg.top = Math.round(r.top);
          MS.floatCfg.left = Math.round(r.left);
          saveFloatCfg();
        }
        flMoved = false;
      };
      floatEl.addEventListener('pointermove', onFlMove);
      floatEl.addEventListener('pointerup', onFlUp);
      floatEl.addEventListener('pointercancel', onFlUp);
      listen(doc, 'pointermove', onFlMove);
      listen(doc, 'pointerup', onFlUp);
      listen(doc, 'pointercancel', onFlUp);
      flq('wrap').addEventListener('click', (e) => {
        e.stopPropagation();
        if (flSkipClick) { flSkipClick = false; return; }
        floatEl.classList.toggle('is-panel-open');
      });
      listen(doc, 'pointerdown', (e) => {
        if (!floatEl.classList.contains('is-panel-open')) return;
        if (flColorModal.classList.contains('is-open')) return;
        if (floatEl.contains(e.target) || flColorModal.contains(e.target)) return;
        floatEl.classList.remove('is-panel-open');
      });
      flq('open').addEventListener('click', (e) => {
        e.stopPropagation(); floatEl.classList.remove('is-panel-open');
        if (typeof isDrawerOpen === 'function' ? !isDrawerOpen() : true) {
          if (typeof toggleDrawer === 'function') toggleDrawer(true);
        }
        if (typeof switchTab === 'function') switchTab('music');
        setView('now');
      });
      flq('close').addEventListener('click', (e) => {
        e.stopPropagation(); MS.floatCfg.enabled = false; saveFloatCfg(); applyFloatAppearance(); toast('已关闭悬浮歌词', 'info');
      });
      flq('prev').addEventListener('click', (e) => { e.stopPropagation(); playPrev(); });
      flq('play').addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
      flq('next').addEventListener('click', (e) => { e.stopPropagation(); playNext(false); });
      flq('auto').addEventListener('click', (e) => { e.stopPropagation(); MS.floatCfg.colorMode = 'auto'; saveFloatCfg(); applyFloatAppearance(); });
      flq('palette').addEventListener('click', (e) => { e.stopPropagation(); openFloatColorModal(); });
      flq('dec').addEventListener('click', (e) => { e.stopPropagation(); MS.floatCfg.size = clamp((Number(MS.floatCfg.size) || 15) - 1, 12, 24); saveFloatCfg(); applyFloatAppearance(); });
      flq('inc').addEventListener('click', (e) => { e.stopPropagation(); MS.floatCfg.size = clamp((Number(MS.floatCfg.size) || 15) + 1, 12, 24); saveFloatCfg(); applyFloatAppearance(); });
      floatEl.querySelectorAll('.dlb-fl-dot').forEach((d) => {
        d.addEventListener('click', (e) => {
          e.stopPropagation();
          MS.floatCfg.colorMode = 'custom';
          MS.floatCfg.color = d.getAttribute('data-flc') || '#22211E';
          saveFloatCfg(); applyFloatAppearance();
        });
      });

      function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
        return new Promise((resolve, reject) => {
          const timer = win.setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs);
          win.fetch(url, options).then(
            (res) => { clearTimeout(timer); resolve(res); },
            (err) => { clearTimeout(timer); reject(err); }
          );
        });
      }

      async function fetchJSON(url, timeoutMs = 4500) {
        try { const r = await fetchWithTimeout(url, {}, timeoutMs); return r.ok ? await r.json() : null; } catch (_) { return null; }
      }

      function getNeteaseApiCandidates() {
        const list = [];
        const custom = normalizeCustomApiBase(MS.customApiBase || readStoredCustomApi());
        if (custom) list.push(custom);
        const defaults = M_CFG.NETEASE_API_BASES || [];
        const startIdx = Number.isInteger(MS.activeNeteaseNodeIdx) ? (MS.activeNeteaseNodeIdx % Math.max(1, defaults.length)) : 0;
        for (let i = 0; i < defaults.length; i++) {
          const base = normalizeCustomApiBase(defaults[(startIdx + i) % defaults.length]);
          if (base && !list.includes(base)) list.push(base);
        }
        return list;
      }

      async function fetchGdJson(queryStr, timeoutMs = 4200) {
        const bases = Array.isArray(M_CFG.API_GD_LIST) && M_CFG.API_GD_LIST.length ? M_CFG.API_GD_LIST : [M_CFG.API_GD];
        const q = String(queryStr || '').replace(/^\?/, '');
        for (const base of bases) {
          try {
            const j = await fetchJSON(`${base}?${q}`, timeoutMs);
            if (j && (Array.isArray(j) ? j.length > 0 : (j.url || j.lyric || j.tlyric || Object.keys(j).length > 0))) {
              return j;
            }
          } catch (_) {}
        }
        return null;
      }

      async function neteaseApiFetch(endpoint, useTimestamp = true, timeoutMs = 6000) {
        const candidates = getNeteaseApiCandidates();
        const buildUrl = (base) => {
          let u = base + endpoint;
          const addParam = (k, v) => { u += (u.includes('?') ? '&' : '?') + k + '=' + encodeURIComponent(v); };
          addParam('realIP', M_CFG.NETEASE_REAL_IP || '116.25.146.177');
          addParam('noCookie', 'true');
          if (useTimestamp) addParam('timestamp', String(Date.now()));
          return u;
        };
        const hasCookie = Boolean(MS.userCookie && MS.userCookie.trim());
        let lastErr = null;
        for (let i = 0; i < candidates.length; i++) {
          const base = candidates[i];
          const url = buildUrl(base);
          const fetchOpts = hasCookie
            ? {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                body: 'cookie=' + encodeURIComponent(MS.userCookie),
              }
            : { method: 'GET', credentials: 'omit' };
          try {
            const r = await fetchWithTimeout(url, fetchOpts, timeoutMs);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const data = await r.json();
            if (data && typeof data === 'object') {
              const defIdx = M_CFG.NETEASE_API_BASES.indexOf(base);
              if (defIdx >= 0) MS.activeNeteaseNodeIdx = defIdx;
              return data;
            }
            throw new Error('EMPTY_JSON');
          } catch (err) {
            lastErr = err;
          }
        }
        if (!hasCookie && candidates.length) {
          const fallbackUrl = buildUrl(candidates[0]);
          for (const proxyFn of M_CFG.CORS_PROXIES) {
            try {
              const pr = await fetchWithTimeout(proxyFn(fallbackUrl), { credentials: 'omit' }, timeoutMs);
              if (!pr.ok) continue;
              const data = await pr.json();
              if (data && typeof data === 'object') return data;
            } catch (err) {
              lastErr = err;
            }
          }
        }
        throw lastErr || new Error('NETEASE_API_FAILED');
      }

      function fetchJsonp(url, timeoutMs = 5500) {
        return new Promise((resolve) => {
          const cbName = `__dlbBiliJp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
          let finished = false;
          const script = doc.createElement('script');
          const sep = url.includes('?') ? '&' : '?';
          const cleanup = () => {
            clearTimeout(timer);
            try { delete win[cbName]; } catch (_) { win[cbName] = undefined; }
            try { if (script.parentNode) script.parentNode.removeChild(script); } catch (_) {}
          };
          const timer = win.setTimeout(() => { if (!finished) { finished = true; cleanup(); resolve(null); } }, timeoutMs);
          win[cbName] = (payload) => { if (!finished) { finished = true; cleanup(); resolve(payload || null); } };
          script.src = `${url}${sep}jsonp=jsonp&callback=${cbName}`;
          script.async = true; script.referrerPolicy = 'no-referrer';
          script.onerror = () => { if (!finished) { finished = true; cleanup(); resolve(null); } };
          (doc.head || doc.documentElement).appendChild(script);
        });
      }

      function md5Hex(str) {
        const utf8 = unescape(encodeURIComponent(str)), len = utf8.length, words = [];
        for (let i = 0; i < len; i++) words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << ((i % 4) * 8);
        words[len >> 2] |= 0x80 << ((len % 4) * 8);
        words[(((len + 8) >> 6) + 1) * 16 - 2] = len * 8;
        let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476;
        const s = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
        const k = [];
        for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
        for (let i = 0; i < words.length; i += 16) {
          let aa = a, bb = b, cc = c, dd = d;
          for (let j = 0; j < 64; j++) {
            let f, g;
            if (j < 16) { f = (b & c) | (~b & d); g = j; }
            else if (j < 32) { f = (d & b) | (~d & c); g = (5 * j + 1) % 16; }
            else if (j < 48) { f = b ^ c ^ d; g = (3 * j + 5) % 16; }
            else { f = c ^ (b | ~d); g = (7 * j) % 16; }
            const tmp = d; d = c; c = b;
            const sum = (a + f + k[j] + (words[i + g] || 0)) >>> 0;
            b = (b + ((sum << s[j]) | (sum >>> (32 - s[j])))) >>> 0; a = tmp;
          }
          a = (a + aa) >>> 0; b = (b + bb) >>> 0; c = (c + cc) >>> 0; d = (d + dd) >>> 0;
        }
        const toHex = (n) => [0, 8, 16, 24].map((sh) => ((n >>> sh) & 0xff).toString(16).padStart(2, '0')).join('');
        return toHex(a) + toHex(b) + toHex(c) + toHex(d);
      }

      const BILI_WBI_MIXIN = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52];

      async function bilibiliApiFetch(url, timeoutMs = 5500) {
        try { const jp = await fetchJsonp(url, timeoutMs); if (jp && jp.code === 0 && jp.data) return jp; } catch (_) {}
        for (const fn of [() => fetchWithTimeout(url, { credentials: 'include' }, timeoutMs), () => fetchWithTimeout(url, { credentials: 'omit' }, timeoutMs), ...M_CFG.CORS_PROXIES.map((p) => () => fetchWithTimeout(p(url), {}, timeoutMs))]) {
          try { const r = await fn(); if (!r || !r.ok) continue; const t = await r.text(); if (!t?.trim()) continue; const j = JSON.parse(t); if (j && j.code === 0 && j.data) return j; } catch (_) {}
        }
        return null;
      }

      async function getBiliMixinKey() {
        if (biliWbiKeyCache && (Date.now() - biliWbiKeyCache.ts) < 30 * 60 * 1000) return biliWbiKeyCache.key;
        const nav = await bilibiliApiFetch(M_CFG.BILI_NAV_API, 5000);
        const ik = (nav?.data?.wbi_img?.img_url || '').split('/').pop().split('.')[0] || '';
        const sk = (nav?.data?.wbi_img?.sub_url || '').split('/').pop().split('.')[0] || '';
        if (!ik || !sk) return '';
        const mk = BILI_WBI_MIXIN.map((i) => (ik + sk)[i] || '').join('').slice(0, 32);
        biliWbiKeyCache = { key: mk, ts: Date.now() };
        return mk;
      }

      async function buildBiliWbiQuery(paramsObj) {
        const mk = await getBiliMixinKey();
        const params = { ...paramsObj, wts: Math.round(Date.now() / 1000) };
        const q = Object.keys(params).sort().map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k] ?? '').replace(/[!'()*]/g, ''))}`).join('&');
        return mk ? `${q}&w_rid=${md5Hex(q + mk)}` : q;
      }

      function collectBilibiliDashAudioUrls(playData) {
        const dash = playData?.dash, urls = [];
        const push = (u) => { const n = normalizeMediaUrl(u); if (n && !urls.includes(n)) urls.push(n); };
        const normT = (raw) => (!raw ? [] : (Array.isArray(raw) ? raw : [raw])).filter((a) => a && typeof a === 'object' && (a.baseUrl || a.base_url || a.backupUrl || a.backup_url)).sort((a, b) => ((b.bandwidth || 0) - (a.bandwidth || 0)) || ((b.filesize || 0) - (a.filesize || 0)));
        [...normT(dash?.audio), ...normT(dash?.flac?.audio), ...normT(dash?.dolby?.audio)].forEach((t) => { push(t.baseUrl || t.base_url); const bk = t.backupUrl || t.backup_url; if (Array.isArray(bk)) bk.forEach(push); else if (typeof bk === 'string') push(bk); });
        if (Array.isArray(playData?.durl)) playData.durl.forEach((d) => { push(d?.url); if (Array.isArray(d?.backup_url)) d.backup_url.forEach(push); });
        return urls;
      }

      async function searchBilibiliAudio(kw, limit = 15) {
        const cleanKw = String(kw || '').trim(); if (!cleanKw) return [];
        const bvM = cleanKw.match(/BV[0-9A-Za-z]{10}/i), avM = !bvM && cleanKw.match(/(?:^|\/|\b)av(\d{4,})/i);
        if (bvM || avM) {
          const d = (await bilibiliApiFetch(`${M_CFG.BILI_VIEW_API}?${bvM ? `bvid=${encodeURIComponent(bvM[0])}` : `aid=${encodeURIComponent(avM[1])}`}`, 6000))?.data;
          if (d) {
            const rb = d.bvid || (bvM ? bvM[0] : ''), ra = String(d.aid || (avM ? avM[1] : '')), rt = stripHtmlTags(d.title || rb || `av${ra}`), au = stripHtmlTags(d.owner?.name || 'B站UP主'), cov = normalizeMediaUrl(d.pic || '');
            const pages = Array.isArray(d.pages) && d.pages.length ? d.pages : [{ cid: d.cid, part: rt, duration: d.duration, page: 1 }];
            return pages.slice(0, limit).map((p, idx) => { const pt = stripHtmlTags(p.part || ''), cs = String(p.cid || d.cid || ''); return { title: pages.length > 1 && pt && pt !== rt ? `${rt} - ${pt}` : rt, artist: au, id: cs ? `${rb || ('av' + ra)}_${cs}` : (rb || `av${ra}`), bvid: rb, aid: ra, cid: cs, biliPage: p.page || (idx + 1), source: 'bilibili', apiType: 'bilibili', cover: cov, durationText: p.duration ? fmtTime(p.duration) : '', badge: 'B站音频' }; });
          }
        }
        const [wbiR, appR, azR, rssR, vmyR] = await Promise.allSettled([
          (async () => { const res = await bilibiliApiFetch(`${M_CFG.BILI_WBI_SEARCH_API}?${await buildBiliWbiQuery({ search_type: 'video', keyword: cleanKw, page: 1, page_size: limit })}`, 5500); return (res?.data?.result || []).slice(0, limit).map((x) => x?.bvid ? { title: stripHtmlTags(x.title || '未知B站视频'), artist: stripHtmlTags(x.author || 'B站UP主'), id: String(x.bvid).trim(), bvid: String(x.bvid).trim(), aid: String(x.aid || ''), cid: '', biliPage: 1, source: 'bilibili', apiType: 'bilibili', cover: normalizeMediaUrl(x.pic || ''), durationText: String(x.duration || '').trim(), badge: 'B站音频' } : null).filter(Boolean); })(),
          (async () => { const res = await bilibiliApiFetch(`${M_CFG.BILI_APP_SEARCH_API}?${new URLSearchParams({ keyword: cleanKw, pn: '1', ps: String(limit), platform: 'ios', build: '10000' }).toString()}`, 5500); return (res?.data?.items?.archive || res?.data?.item || []).filter((x) => x && typeof x === 'object' && (!x.goto || x.goto === 'av')).slice(0, limit).map((x) => { const bv = String(x.bvid || x.uri || x.link || '').match(/BV[0-9A-Za-z]{10}/i)?.[0] || '', ai = String(x.param || x.aid || '').replace(/\D/g, ''); return (bv || ai) ? { title: stripHtmlTags(x.title || '未知B站视频'), artist: stripHtmlTags(x.author || 'B站UP主'), id: bv || `av${ai}`, bvid: bv, aid: ai, cid: '', biliPage: 1, source: 'bilibili', apiType: 'bilibili', cover: normalizeMediaUrl(x.cover || x.pic || ''), durationText: String(x.duration || '').trim(), badge: 'B站音频' } : null; }).filter(Boolean); })(),
          (async () => { const res = await bilibiliApiFetch(`${M_CFG.BILI_AUDIO_SEARCH_API}?page=1&pagesize=${Math.min(limit, 8)}&search_type=music&keyword=${encodeURIComponent(cleanKw)}`, 5500); return (res?.data?.result || []).slice(0, 8).map((x) => x?.id ? { title: stripHtmlTags(x.title || '未知B站音频'), artist: stripHtmlTags(x.author || x.up_name || 'B站UP主'), id: `au${x.id}`, auSid: String(x.id), bvid: '', aid: '', cid: '', source: 'bilibili', apiType: 'bilibili', cover: normalizeMediaUrl(x.cover || ''), durationText: x.duration ? fmtTime(x.duration) : '', badge: 'B站音频区' } : null).filter(Boolean); })(),
          (async () => { for (const base of M_CFG.BILI_RSSHUB_BASES) { const f = await fetchJSON(`${base}/bilibili/vsearch/${encodeURIComponent(cleanKw)}/totalrank/1?format=json`, 4500); if (f?.items?.length) { const m = f.items.slice(0, limit).map((it) => { const l = String(it.url || it.id || ''), b = l.match(/BV[0-9A-Za-z]{10}/i), a = !b && l.match(/av(\d{4,})/i); if (!b && !a) return null; const im = String(it.content_html || '').match(/<img[^>]+src=["']([^"']+)["']/i); return { title: stripHtmlTags(it.title || '未知B站视频'), artist: stripHtmlTags(it.authors?.[0]?.name || it.author?.name || 'B站UP主'), id: b ? b[0] : `av${a[1]}`, bvid: b ? b[0] : '', aid: a ? a[1] : '', cid: '', biliPage: 1, source: 'bilibili', apiType: 'bilibili', cover: normalizeMediaUrl(it.image || (im ? im[1] : '')), durationText: '', badge: 'B站音频' }; }).filter(Boolean); if (m.length) return m; } } return []; })(),
          (async () => { const j = await fetchJSON(`${M_CFG.BILI_52VMY_SEARCH_API}?msg=${encodeURIComponent(cleanKw)}`, 4500); if (!j) return []; const arr = Array.isArray(j) ? j : (Array.isArray(j.data) ? j.data : (j.title ? [j] : [])); return arr.slice(0, Math.min(limit, 8)).map((it, i) => { const t = stripHtmlTags(it?.title || it?.name || ''); if (!t) return null; const bv = String(it.bvid || it.bv || it.link || it.url || '').match(/BV[0-9A-Za-z]{10}/i)?.[0] || '', nv = it.n || (i + 1); return { title: t, artist: stripHtmlTags(it.user || it.author || it.up || 'B站UP主'), id: bv || `vmy_${encodeURIComponent(cleanKw).slice(0, 24)}_${nv}`, bvid: bv, aid: '', cid: '', vmyMsg: cleanKw, vmyN: nv, directPlayUrl: normalizeMediaUrl(it.url || it.video_url || it.audio_url || ''), source: 'bilibili', apiType: 'bilibili', cover: normalizeMediaUrl(it.img_url || it.pic || it.cover || ''), durationText: String(it.duration || '').trim(), badge: 'B站音频' }; }).filter(Boolean); })(),
        ]);
        const out = [], seen = new Set();
        [wbiR, appR, rssR, azR, vmyR].forEach((r) => { if (r.status === 'fulfilled' && Array.isArray(r.value)) for (const it of r.value) { const k = it.bvid || it.auSid || it.aid || it.id || it.title; if (k && !seen.has(k)) { seen.add(k); out.push(it); } } });
        return out.slice(0, limit);
      }

      async function fetchBilibiliAudioDetail(song) {
        let bvid = String(song?.bvid || (String(song?.id || '').match(/BV[0-9A-Za-z]{10}/i)?.[0]) || '').trim();
        const aid = String(song?.aid || (String(song?.id || '').match(/^av(\d+)/i)?.[1]) || '').trim();
        const auSid = String(song?.auSid || (String(song?.id || '').match(/^au(\d+)/i)?.[1]) || '').trim();
        let cid = String(song?.cid || '').trim();
        const pageNum = Math.max(1, parseInt(song?.biliPage || '1', 10) || 1);
        let cover = song?.cover || '';
        const ck = auSid ? `au:${auSid}` : (bvid ? `${bvid}:${cid || 'p' + pageNum}` : (aid ? `av${aid}:${cid || 'p' + pageNum}` : String(song?.id || '')));
        const cached = ck ? biliDetailCache.get(ck) : null;
        if (cached && cached.src && (Date.now() - cached.ts) < 20 * 60 * 1000) return cached;
        const sources = [];
        const push = (u) => { const n = normalizeMediaUrl(u); if (n && !sources.includes(n)) sources.push(n); };

        if (auSid) {
          ((await bilibiliApiFetch(`${M_CFG.BILI_AUDIO_URL_API}?sid=${encodeURIComponent(auSid)}&privilege=2&quality=2`, 6000))?.data?.cdns || []).forEach(push);
          if (sources.length) { const r = { src: sources[0], sources, cid: '', bvid: '', cover, ts: Date.now() }; biliDetailCache.set(ck, r); return r; }
          return null;
        }
        if (!bvid && !aid && song?.vmyMsg) {
          if (song.directPlayUrl) push(song.directPlayUrl);
          const one = await fetchJSON(`${M_CFG.BILI_52VMY_SEARCH_API}?msg=${encodeURIComponent(song.vmyMsg)}&n=${song.vmyN || 1}`, 5500);
          if (one?.url) push(one.url);
          if (!cover && one?.img_url) cover = normalizeMediaUrl(one.img_url);
          if (sources.length) { const r = { src: sources[0], sources, cid: '', bvid: '', cover, ts: Date.now() }; if (ck) biliDetailCache.set(ck, r); return r; }
          return null;
        }
        if (!bvid && !aid) return null;
        if (!cid || !bvid) {
          const vd = (await bilibiliApiFetch(`${M_CFG.BILI_VIEW_API}?${bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`}`, 5500))?.data;
          if (vd) { if (!bvid && vd.bvid) bvid = vd.bvid; const ps = Array.isArray(vd.pages) ? vd.pages : []; if (!cid) cid = String((ps[pageNum - 1] || ps[0])?.cid || vd.cid || '').trim(); if (!cover && vd.pic) cover = normalizeMediaUrl(vd.pic); }
        }
        const [off, bp, m6] = await Promise.allSettled([
          (async () => { if (!cid || (!bvid && !aid)) return []; const ip = bvid ? `bvid=${encodeURIComponent(bvid)}` : `avid=${encodeURIComponent(aid)}`; const [h5, ds] = await Promise.allSettled([bilibiliApiFetch(`${M_CFG.BILI_PLAYURL_API}?${ip}&cid=${encodeURIComponent(cid)}&qn=16&fnval=1&platform=html5&high_quality=1`, 5500), bilibiliApiFetch(`${M_CFG.BILI_PLAYURL_API}?fnval=16&${ip}&cid=${encodeURIComponent(cid)}`, 5500)]); const u = []; if (h5.status === 'fulfilled' && h5.value?.data) collectBilibiliDashAudioUrls(h5.value.data).forEach((x) => u.push(x)); if (ds.status === 'fulfilled' && ds.value?.data) collectBilibiliDashAudioUrls(ds.value.data).forEach((x) => u.push(x)); return u; })(),
          (async () => { const qi = bvid ? `bv=${encodeURIComponent(bvid)}` : `av=${encodeURIComponent(aid)}`; const u = []; const [ds, mp] = await Promise.allSettled([fetchJSON(`${M_CFG.BILI_BPARSE_API}?${qi}&p=${pageNum}&format=dash&otype=json`, 5500), fetchJSON(`${M_CFG.BILI_BPARSE_API}?${qi}&p=${pageNum}&format=mp4&otype=json`, 5500)]); if (ds.status === 'fulfilled' && ds.value) { const dv = ds.value; if (typeof dv.audio === 'string') u.push(dv.audio); if (Array.isArray(dv.audio)) dv.audio.forEach((a) => u.push(typeof a === 'string' ? a : (a?.url || a?.baseUrl || a?.base_url))); if (dv.url) u.push(dv.url); if (dv.data?.dash) collectBilibiliDashAudioUrls(dv.data).forEach((x) => u.push(x)); } if (mp.status === 'fulfilled' && mp.value) { if (mp.value.url) u.push(mp.value.url); if (mp.value.data?.url) u.push(mp.value.data.url); } return u; })(),
          (async () => { if (!bvid) return []; const u = []; const m = await fetchJSON(`${M_CFG.BILI_MIR6_API}?url=${encodeURIComponent('https://www.bilibili.com/video/' + bvid)}&type=json`, 5500); if (m) { if (!cover && (m.imgurl || m.pic)) cover = normalizeMediaUrl(m.imgurl || m.pic); if (Array.isArray(m.data)) { const t = m.data[pageNum - 1] || m.data[0]; if (t?.audio_url) u.push(t.audio_url); if (t?.video_url) u.push(t.video_url); if (t?.url) u.push(t.url); } else if (m.url) u.push(m.url); } return u; })(),
        ]);
        if (off.status === 'fulfilled') off.value.forEach(push);
        if (bp.status === 'fulfilled') bp.value.forEach(push);
        if (m6.status === 'fulfilled') m6.value.forEach(push);
        if (song?.directPlayUrl) push(song.directPlayUrl);
        if (!sources.length) return null;
        const r = { src: sources[0], sources, cid, bvid, cover, ts: Date.now() };
        if (ck) biliDetailCache.set(ck, r);
        return r;
      }

      function collectQQPlayUrls(d) {
        if (!d || typeof d !== 'object') return [];
        const out = [];
        [d.song_play_url_hq, d.song_play_url_standard, d.song_play_url, d.song_play_url_fq, d.song_play_url_sq, d.song_play_url_pq, d.music_url, d.play_url, d.music, d.url].forEach((it) => { const n = normalizeMediaUrl(it); if (n && !out.includes(n)) out.push(n); });
        return out;
      }

      function buildQQOfficialCover(m) { const c = String(m || '').trim(); return c ? `https://y.gtimg.cn/music/photo_new/T002R800x800M000${c}.jpg` : ''; }

      async function fetchQQLyricFallback(mid, lid) {
        const id = String(lid || mid || '').trim(); if (!id) return '';
        try { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.VKEYS_LYRIC}?mid=${encodeURIComponent(mid || id)}`, 3500); const l = String(j?.data?.lrc || j?.data?.lyric || '').trim(); if (l && l !== 'NULL' && l.includes('[')) return l; } catch (_) {}
        try { const j = await fetchGdJson(`types=lyric&source=tencent&id=${encodeURIComponent(id)}`, 3500); const l = String(j?.lyric || j?.tlyric || '').trim(); if (l && l.includes('[')) return l; } catch (_) {}
        for (const b of [M_CFG.QQ_FALLBACK_APIS.MIKUS_METING, ...M_CFG.METING_APIS].slice(0, 3)) { try { const r = await fetchWithTimeout(`${b}${b.includes('?') ? '&' : '?'}server=tencent&type=lrc&id=${encodeURIComponent(mid || id)}`, {}, 3000); if (r.ok) { const t = (await r.text() || '').trim(); if (t && t.includes('[') && !t.startsWith('<')) return t; } } catch (_) {} }
        return '';
      }

      async function searchQQMusicOpenApi(kw, limit = 15) {
        const cleanKw = String(kw || '').trim(); if (!cleanKw) return [];
        try {
          const r = await fetchWithTimeout(`${M_CFG.QQ_OPEN_API}?msg=${encodeURIComponent(cleanKw)}&type=json`, {}, 3500);
          if (r.ok) {
            const j = JSON.parse((await r.text()) || '[]'), arr = Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);
            const m = arr.slice(0, limit).map((x) => { const mid = String(x?.song_mid || x?.mid || x?.songmid || '').trim(); return mid ? { title: String(x.song_title || x.title || x.name || '未知曲目').trim(), artist: Array.isArray(x.singer_name) ? x.singer_name.join(' / ') : String(x.singer_name || x.singer || x.artist || '未知歌手').trim(), id: mid, qqMid: mid, qqKey: cleanKw, source: 'qq_open', apiType: 'qq_open', cover: normalizeMediaUrl(x.album_pic || x.singer_pic || x.pic || buildQQOfficialCover(x.album_mid || x.albummid)), badge: 'QQ音源' } : null; }).filter(Boolean);
            if (m.length) return m;
          }
        } catch (_) {}
        try {
          const gd = await fetchGdJson(`types=search&source=tencent&count=${Math.min(20, limit)}&name=${encodeURIComponent(cleanKw)}`, 4500);
          if (Array.isArray(gd) && gd.length) { const m = gd.slice(0, limit).map((x) => { const mid = String(x?.id || x?.mid || '').trim(); return mid ? { title: String(x.name || '未知曲目').trim(), artist: Array.isArray(x.artist) ? x.artist.join(' / ') : String(x.artist || '未知歌手').trim(), album: String(x.album || '').trim(), id: mid, qqMid: mid, qqPicId: String(x.pic_id || '').trim(), qqLyricId: String(x.lyric_id || mid).trim(), qqKey: cleanKw, source: 'qq_open', apiType: 'qq_open', cover: normalizeMediaUrl(x.pic || buildQQOfficialCover(x.pic_id)), badge: 'QQ音源' } : null; }).filter(Boolean); if (m.length) return m; }
        } catch (_) {}
        try {
          const arr = (await fetchJSON(`${M_CFG.API_VKEYS}/tencent?word=${encodeURIComponent(cleanKw)}&num=${Math.min(20, limit)}`, 4500))?.data || [];
          if (arr.length) { const m = arr.slice(0, limit).map((x) => { const mid = String(x?.mid || x?.songmid || x?.id || '').trim(); return mid ? { title: String(x.song || x.title || x.name || '未知曲目').trim(), artist: String(x.singer || x.artist || '未知歌手').trim(), album: String(x.album || '').trim(), id: mid, qqMid: mid, vkId: x.id != null ? String(x.id) : '', qqKey: cleanKw, source: 'qq_open', apiType: 'qq_open', cover: normalizeMediaUrl(x.cover || x.pic || ''), badge: 'QQ音源' } : null; }).filter(Boolean); if (m.length) return m; }
        } catch (_) {}
        try {
          const u = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=${Math.min(20, limit)}&w=${encodeURIComponent(cleanKw)}&format=json`;
          for (const p of M_CFG.CORS_PROXIES) { const list = (await fetchJSON(p(u), 4500))?.data?.song?.list; if (Array.isArray(list) && list.length) { const m = list.slice(0, limit).map((x) => { const mid = String(x.songmid || x.mid || '').trim(); return mid ? { title: String(x.songname || x.name || '未知曲目').trim(), artist: (Array.isArray(x.singer) ? x.singer.map((s) => s?.name).filter(Boolean).join(' / ') : '') || '未知歌手', album: String(x.albumname || '').trim(), id: mid, qqMid: mid, qqKey: cleanKw, source: 'qq_open', apiType: 'qq_open', cover: buildQQOfficialCover(x.albummid), badge: 'QQ音源' } : null; }).filter(Boolean); if (m.length) return m; } }
        } catch (_) {}
        return [];
      }

      async function fetchQQTrackOpenApiDetail(song) {
        const mid = String(song.qqMid || song.id || '').trim(); if (!mid) return null;
        if (qqDetailCache.has(mid)) return qqDetailCache.get(mid);
        const primaryMsg = String(song.qqKey || [song.title, song.artist].filter(Boolean).join(' ') || mid).trim();
        const finalize = async (sources, cover, lyric) => {
          const valid = (sources || []).map((u) => normalizeMediaUrl(u)).filter(Boolean); if (!valid.length) return null;
          let cov = normalizeMediaUrl(cover || song.cover || '');
          if (!cov && song.qqPicId) { const pj = await fetchGdJson(`types=pic&source=tencent&id=${encodeURIComponent(song.qqPicId)}&size=500`, 3000); if (pj?.url) cov = normalizeMediaUrl(pj.url); }
          const lrc = String(lyric || '').trim() || await fetchQQLyricFallback(mid, song.qqLyricId || mid);
          const r = { src: valid[0], sources: [...new Set(valid)], cover: cov, lyric: lrc }; qqDetailCache.set(mid, r); return r;
        };
        try { const r = await fetchWithTimeout(`${M_CFG.QQ_OPEN_API}?msg=${encodeURIComponent(primaryMsg)}&type=json&mid=${encodeURIComponent(mid)}`, {}, 3500); if (r.ok) { const j = JSON.parse((await r.text()) || '{}'), d = (j && typeof j.data === 'object' && !Array.isArray(j.data)) ? j.data : j, s = collectQQPlayUrls(d); if (s.length) return await finalize(s, d.album_pic || d.singer_pic || d.pic || '', d.song_lyric || d.lyric || d.lrc || ''); } } catch (_) {}
        for (const q of [8, 6, 4]) { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.VKEYS_LINK}?mid=${encodeURIComponent(mid)}&quality=${q}`, 4000); const u = normalizeMediaUrl(j?.data?.url || j?.url || ''); if (u) return await finalize([u], j?.data?.cover || '', ''); }
        try { const j = await fetchJSON(`${M_CFG.API_VKEYS}/tencent?${song.vkId ? `id=${encodeURIComponent(song.vkId)}` : `mid=${encodeURIComponent(mid)}`}`, 4000); const u = normalizeMediaUrl(j?.data?.url || ''); if (u) return await finalize([u], j?.data?.cover || '', ''); } catch (_) {}
        for (const br of [320, 128]) { const j = await fetchGdJson(`types=url&source=tencent&id=${encodeURIComponent(mid)}&br=${br}`, 4200); const u = normalizeMediaUrl(j?.url || ''); if (u) return await finalize([u], '', ''); }
        for (const fn of [
          async () => { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.HK0CC}?mid=${encodeURIComponent(mid)}`, 4000); const d = (j && typeof j.data === 'object' && !Array.isArray(j.data)) ? j.data : j, u = collectQQPlayUrls(d); return u.length ? { urls: u, cover: d?.album_pic || '', lyric: d?.song_lyric || '' } : null; },
          async () => { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.CHKSZ}?mid=${encodeURIComponent(mid)}&size=320`, 4000); const u = normalizeMediaUrl(j?.url || j?.data?.url || ''); return u ? { urls: [u], cover: j?.cover || '', lyric: j?.lyric || '' } : null; },
          async () => { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.XUNHUISI}?mid=${encodeURIComponent(mid)}&type=json`, 4000); const u = normalizeMediaUrl(j?.music_url || j?.url || ''); return u ? { urls: [u], cover: j?.cover || '', lyric: j?.lyric || '' } : null; },
          async () => { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.YUTANG}?songmid=${encodeURIComponent(mid)}`, 4000); const u = normalizeMediaUrl(j?.url || ''); return u ? { urls: [u], cover: '', lyric: j?.lyric || '' } : null; },
          async () => { const j = await fetchJSON(`${M_CFG.QQ_FALLBACK_APIS.LPZ}?songmid=${encodeURIComponent(mid)}&type=json&br=1`, 4000); const u = normalizeMediaUrl(j?.data?.music_url || j?.music_url || ''); return u ? { urls: [u], cover: j?.data?.cover || '', lyric: String(j?.data?.lyric || '').replace(/\\n/g, '\n') } : null; },
        ]) { try { const h = await fn(); if (h?.urls?.length) return await finalize(h.urls, h.cover, h.lyric); } catch (_) {} }
        return await finalize([M_CFG.QQ_FALLBACK_APIS.MIKUS_METING, ...M_CFG.METING_APIS].map((b) => `${b}${b.includes('?') ? '&' : '?'}server=tencent&type=url&id=${encodeURIComponent(mid)}`), '', '');
      }

      function parseSingleLrcMap(raw) {
        const items = [], timeReg = /\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
        for (const line of String(raw || '').split(/\r?\n/)) {
          const text = line.replace(/\[\d{1,3}:\d{1,2}(?:\.\d{1,3})?\]/g, '').trim();
          if (!text || /^\/\/$/.test(text)) continue;
          let m; timeReg.lastIndex = 0;
          while ((m = timeReg.exec(line)) !== null) items.push({ time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + (m[3] ? parseInt(m[3].padEnd(3, '0'), 10) : 0) / 1000, text });
        }
        items.sort((a, b) => a.time - b.time);
        return items;
      }

      function parseBilingualLrc(rawOrig, rawTrans) {
        const orig = parseSingleLrcMap(rawOrig); if (!orig.length) return [];
        const trans = parseSingleLrcMap(rawTrans);
        if (trans.length) {
          return orig.map((o) => { let best = '', md = 0.65; for (const t of trans) { const d = Math.abs(t.time - o.time); if (d < md) { md = d; best = t.text; } } return { time: o.time, text: o.text, trans: best && best !== o.text ? best : '' }; });
        }
        const merged = [];
        for (const it of orig) {
          const last = merged[merged.length - 1];
          if (last && Math.abs(last.time - it.time) < 0.08 && !last.trans && last.text !== it.text) last.trans = it.text;
          else if (it.text.includes(' / ') && /[\u4e00-\u9fa5]/.test(it.text)) { const p = it.text.split(' / '); merged.push(p.length === 2 && !/[\u4e00-\u9fa5]/.test(p[0]) ? { time: it.time, text: p[0].trim(), trans: p[1].trim() } : { time: it.time, text: it.text, trans: '' }); }
          else merged.push({ time: it.time, text: it.text, trans: '' });
        }
        return merged;
      }

      const pane = h('div', 'dlb-pane is-music-pane');

      const webBar = h('div', 'dlb-m-webbar');
      webBar.innerHTML = `
        <button type="button" class="dlb-m-acc-link" data-m="accLink" title="网易云扫码登录、自定义 API 与歌单备份">
          <span class="dlb-m-acc-av" data-m="accAv">${M_ICONS.user}</span>
          <span class="dlb-m-acc-txt" data-m="accTxt">登录网易云</span>
          <span class="dlb-m-acc-chev">${ICONS.arrowRight}</span>
        </button>
        <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
          <button type="button" class="dlb-m-fl-toggle" data-m="topApiGuideBtn" title="查看 3 分钟免费自建网易云 API 教程">${ICONS.help}<span>自建API</span></button>
          <button type="button" class="dlb-m-fl-toggle" data-m="floatToggle" title="开启 / 关闭桌面悬浮歌词">
            <span class="dlb-m-fl-dot-ind"></span>
            <span>悬浮词</span>
          </button>
        </div>
      `;

      const stage = h('div', 'dlb-m-stage');
      stage.innerHTML = `
        <!-- 视图 A：正在播放（默认大封面，点击封面/歌词图标切换为小封面+双语歌词） -->
        <div class="dlb-m-view is-now-view is-active" data-v="now">
          <div class="dlb-m-now-body">
            <div class="dlb-m-cover-stage">
              <div class="dlb-m-big-art-wrap">
                <div class="dlb-m-big-art" data-m="bigArt" title="点击切换双语歌词">
                  <img data-m="bigImg" alt="">
                  <span class="dlb-m-art-fb">${M_ICONS.note}</span>
                </div>
              </div>
              <div class="dlb-m-big-meta">
                <div class="dlb-m-big-titles">
                  <div class="dlb-m-big-song" data-m="bigSong">未选择曲目</div>
                  <div class="dlb-m-big-artist" data-m="bigArtist" title="点击查看歌手全部歌曲">Music</div>
                  <div class="dlb-m-big-lrc-one" data-m="bigLrcOne" title="点击展开双语歌词">点击封面切换歌词视图</div>
                </div>
                <div class="dlb-m-acts" style="gap:4px;">
                  <button type="button" class="dlb-m-ghost-btn" data-m="bigFavBtn" title="收藏歌曲">${M_ICONS.starOutline}</button>
                  <button type="button" class="dlb-m-ghost-btn" data-m="toLrcBtn" title="切换歌词视图">${M_ICONS.lyrics}</button>
                </div>
              </div>
            </div>

            <div class="dlb-m-lyrics-stage">
              <div class="dlb-m-small-hdr">
                <div class="dlb-m-small-art" data-m="smallArt" title="点击回到大封面">
                  <img data-m="smallImg" alt="">
                  <span class="dlb-m-art-fb">${M_ICONS.noteSm}</span>
                </div>
                <div class="dlb-m-small-meta" data-m="smallMeta" title="点击回到大封面">
                  <div class="dlb-m-small-song" data-m="smallSong">未选择曲目</div>
                  <div class="dlb-m-small-artist" data-m="smallArtist">Music</div>
                </div>
                <button type="button" class="dlb-m-ghost-btn" data-m="smallFavBtn" title="收藏歌曲">${M_ICONS.starOutline}</button>
                <button type="button" class="dlb-m-ghost-btn is-active" data-m="toCoverBtn" title="切回大封面">${M_ICONS.lyrics}</button>
              </div>
              <div class="dlb-m-lyrics-scroll" data-m="lyricsScroll">
                <div class="dlb-m-lrc-empty">暂无歌词 · 点击任意歌词行可跳转播放</div>
              </div>
            </div>
          </div>

          <div class="dlb-m-now-controls">
            <div class="dlb-m-prog-row">
              <span class="dlb-m-time" data-m="curTime">0:00</span>
              <div class="dlb-m-prog-wrap" data-m="progWrap">
                <div class="dlb-m-prog-track"><div class="dlb-m-prog-fill" data-m="progFill"></div></div>
              </div>
              <span class="dlb-m-time is-right" data-m="remTime">-0:00</span>
            </div>
            <div class="dlb-m-transport">
              <button type="button" class="dlb-m-ctrl" data-m="modeBtn" title="切换播放模式">${M_ICONS.repeat}</button>
              <button type="button" class="dlb-m-ctrl" data-m="prevBtn" title="上一首">${M_ICONS.prev}</button>
              <button type="button" class="dlb-m-ctrl is-play" data-m="playBtn" title="播放 / 暂停">${M_ICONS.play}</button>
              <button type="button" class="dlb-m-ctrl" data-m="nextBtn" title="下一首">${M_ICONS.next}</button>
              <button type="button" class="dlb-m-ctrl" data-m="sourceBtn" title="切换当前歌曲音源">${M_ICONS.sourceSwitch}</button>
            </div>
          </div>
        </div>

        <!-- 视图 B：我的歌单 -->
        <div class="dlb-m-view" data-v="playlists">
          <div class="dlb-m-pl-toolbar">
            <div class="dlb-m-row">
              <input type="text" class="dlb-input" data-m="newPlIn" placeholder="新建歌单名称…">
              <button type="button" class="dlb-btn is-sm" data-m="newPlBtn">${M_ICONS.folderPlus}<span>新建</span></button>
            </div>
            <div class="dlb-m-row">
              <input type="text" class="dlb-input" data-m="directUrlIn" placeholder="粘贴直链 / 网易云ID / B站BV号…">
              <button type="button" class="dlb-btn is-sm" data-m="directUrlBtn">${ICONS.plus}<span>添加</span></button>
            </div>
            <button type="button" class="dlb-btn is-sm dlb-m-local-import-btn" data-m="localImportBtn" title="导入本地音频文件至「本地音乐」歌单">${ICONS.upload}<span>导入本地音乐（存入本地音乐歌单）</span></button>
            <input type="file" data-m="localAudioIn" accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus" multiple style="display:none;">
          </div>
          <div data-m="plGroups" style="display:flex;flex-direction:column;"></div>
        </div>

        <!-- 视图 C：浏览器风一体化搜歌 -->
        <div class="dlb-m-view" data-v="search">
          <div class="dlb-m-browser-search">
            <span class="dlb-m-bs-ico">${M_ICONS.search}</span>
            <input type="search" class="dlb-m-bs-input" data-m="searchIn" placeholder="搜索歌名、歌手或 B站BV号…">
            <button type="button" class="dlb-m-bs-go" data-m="searchBtn">搜索</button>
          </div>
          <div class="dlb-m-search-meta">
            <div class="dlb-m-src-links" data-m="srcSwitch">
              <button type="button" class="dlb-m-src-link ${MS.searchSource === 'netease' ? 'is-active' : ''}" data-src="netease">网易云</button>
              <button type="button" class="dlb-m-src-link ${MS.searchSource === 'qq' ? 'is-active' : ''}" data-src="qq">QQ</button>
              <button type="button" class="dlb-m-src-link ${MS.searchSource === 'bilibili' ? 'is-active' : ''}" data-src="bilibili">B站</button>
              <button type="button" class="dlb-m-src-link ${MS.searchSource === 'all' ? 'is-active' : ''}" data-src="all">聚合</button>
            </div>
            <select class="dlb-m-sel-inline" data-m="targetGroupSel" title="搜索结果存入歌单"></select>
          </div>
          <div data-m="searchResults" style="display:flex;flex-direction:column;">
            <div class="dlb-empty">输入关键词按回车搜索 · 支持网易云 / QQ / B站 / 聚合</div>
          </div>
        </div>

        <!-- 视图 D：云端与日推 -->
        <div class="dlb-m-view" data-v="cloud">
          <div class="dlb-m-row" style="justify-content:space-between;flex-shrink:0;">
            <div class="dlb-m-underline-tabs" data-m="cloudSwitch" style="border-bottom:none;">
              <button type="button" class="dlb-m-utab is-active" data-cm="user">云歌单</button>
              <button type="button" class="dlb-m-utab" data-cm="daily">每日推荐</button>
              <button type="button" class="dlb-m-utab" data-cm="artists">收藏歌手</button>
            </div>
            <button type="button" class="dlb-m-icon-btn" data-m="cloudRefreshBtn" title="刷新">${ICONS.refresh}</button>
          </div>
          <div class="dlb-m-row" data-m="uidRow" style="flex-shrink:0;">
            <input type="text" class="dlb-input" data-m="uidIn" placeholder="输入任意网易云 UID 读取公开歌单…">
            <button type="button" class="dlb-btn is-sm" data-m="uidFetchBtn">读取</button>
          </div>
          <div data-m="cloudBody" style="display:flex;flex-direction:column;"></div>
        </div>

        <!-- 视图 E：网易云账号登录与备份 -->
        <div class="dlb-m-view" data-v="account">
          <div class="dlb-m-subhdr">
            <span class="dlb-m-subhdr-title">网易云账号与备份</span>
            <button type="button" class="dlb-btn is-sm" data-m="accCloseBtn">返回</button>
          </div>
          <input type="file" data-m="backupFileIn" accept=".json,application/json" style="display:none;">
          <div data-m="accountBody" style="display:flex;flex-direction:column;gap:9px;"></div>
        </div>

        <!-- 视图 F：换源 -->
        <div class="dlb-m-view" data-v="sources">
          <div class="dlb-m-subhdr">
            <span class="dlb-m-subhdr-title">切换音源渠道</span>
            <div class="dlb-m-acts">
              <button type="button" class="dlb-btn is-sm" data-m="srcRefreshBtn">重搜</button>
              <button type="button" class="dlb-btn is-sm" data-m="srcCloseBtn">返回</button>
            </div>
          </div>
          <div data-m="srcBody" style="display:flex;flex-direction:column;gap:6px;"></div>
        </div>

        <!-- 视图 G：收藏至歌单 -->
        <div class="dlb-m-view" data-v="collect">
          <div class="dlb-m-subhdr">
            <span class="dlb-m-subhdr-title" data-m="collectTitle">收藏歌曲</span>
            <button type="button" class="dlb-btn is-sm" data-m="collectCloseBtn">返回</button>
          </div>
          <div data-m="collectBody" style="display:flex;flex-direction:column;gap:6px;"></div>
        </div>

        <!-- 视图 H：歌手全部歌曲 -->
        <div class="dlb-m-view" data-v="artist">
          <div class="dlb-m-subhdr">
            <span class="dlb-m-subhdr-title" data-m="artistTitle">歌手歌曲</span>
            <div class="dlb-m-acts" style="gap:4px;">
              <button type="button" class="dlb-btn is-sm is-primary" data-aorder="hot">热门</button>
              <button type="button" class="dlb-btn is-sm" data-aorder="time">最新</button>
              <button type="button" class="dlb-btn is-sm" data-m="artistSubBtn">收藏</button>
              <button type="button" class="dlb-btn is-sm" data-m="artistCloseBtn">返回</button>
            </div>
          </div>
          <div data-m="artistBody" style="display:flex;flex-direction:column;gap:6px;"></div>
        </div>
      `;

      const miniBar = h('div', 'dlb-m-minibar is-hidden');
      miniBar.innerHTML = `
        <div class="dlb-m-mini-art" data-m="miniArt">
          <img data-m="miniImg" alt="">
          <span class="dlb-m-art-fb">${M_ICONS.noteSm}</span>
        </div>
        <div class="dlb-m-mini-info">
          <div class="dlb-m-mini-title" data-m="miniTitle">未选择曲目</div>
          <div class="dlb-m-mini-sub" data-m="miniSub">Music</div>
        </div>
        <button type="button" class="dlb-m-mini-btn" data-m="miniPlayBtn" title="播放/暂停">${M_ICONS.play}</button>
        <button type="button" class="dlb-m-mini-btn" data-m="miniNextBtn" title="下一首">${M_ICONS.next}</button>
      `;

      const bottomNav = h('div', 'dlb-m-bottom-nav');
      bottomNav.innerHTML = `
        <button type="button" class="dlb-m-bnav-btn is-active" data-nav="now">${M_ICONS.disc}<span>播放</span></button>
        <button type="button" class="dlb-m-bnav-btn" data-nav="playlists">${M_ICONS.list}<span>歌单</span></button>
        <button type="button" class="dlb-m-bnav-btn" data-nav="search">${M_ICONS.search}<span>搜歌</span></button>
        <button type="button" class="dlb-m-bnav-btn" data-nav="cloud">${M_ICONS.cloud}<span>云端</span></button>
      `;

      pane.append(webBar, stage, miniBar, bottomNav);

      const mq = (name) => pane.querySelector(`[data-m="${name}"]`);
      const nowViewEl = stage.querySelector('[data-v="now"]');
      const btnFloatToggle = mq('floatToggle');
      const btnAccLink = mq('accLink');
      const elAccAv = mq('accAv');
      const elAccTxt = mq('accTxt');
      const elBigArt = mq('bigArt'), elBigImg = mq('bigImg');
      const elSmallArt = mq('smallArt'), elSmallImg = mq('smallImg');
      const elMiniArt = mq('miniArt'), elMiniImg = mq('miniImg');
      const elBigSong = mq('bigSong'), elBigArtist = mq('bigArtist'), elBigLrcOne = mq('bigLrcOne');
      const elSmallSong = mq('smallSong'), elSmallArtist = mq('smallArtist');
      const elMiniTitle = mq('miniTitle'), elMiniSub = mq('miniSub');
      const btnBigFav = mq('bigFavBtn'), btnSmallFav = mq('smallFavBtn');
      const elCurTime = mq('curTime'), elRemTime = mq('remTime'), elProgWrap = mq('progWrap'), elProgFill = mq('progFill');
      const btnMode = mq('modeBtn'), btnPrev = mq('prevBtn'), btnPlay = mq('playBtn'), btnNext = mq('nextBtn'), btnSource = mq('sourceBtn');
      const btnMiniPlay = mq('miniPlayBtn'), btnMiniNext = mq('miniNextBtn');
      const elLyricsScroll = mq('lyricsScroll');
      const elTargetGroupSel = mq('targetGroupSel');

      pane.querySelectorAll('input').forEach((inp) => inp.addEventListener('keydown', (e) => e.stopPropagation()));

      function updateAccountHeaderUI() {
        if (MS.userInfo && MS.userCookie) {
          if (MS.userInfo.avatarUrl) elAccAv.innerHTML = `<img src="${escHtml(MS.userInfo.avatarUrl)}" alt="">`;
          else elAccAv.innerHTML = M_ICONS.user;
          elAccTxt.textContent = MS.userInfo.nickname || '已登录';
        } else {
          elAccAv.innerHTML = M_ICONS.user;
          elAccTxt.textContent = '登录网易云';
        }
      }

      function setNowMode(mode) {
        MS.nowMode = mode === 'lyrics' ? 'lyrics' : 'cover';
        nowViewEl.classList.toggle('is-lyrics-mode', MS.nowMode === 'lyrics');
        if (MS.nowMode === 'lyrics') win.setTimeout(() => scrollToActiveLyric(true), 50);
      }

      function setView(v) {
        if (['now', 'playlists', 'search', 'cloud'].includes(v)) MS.prevMainView = v;
        MS.view = v;
        if (v !== 'account' && MS.qrTimer) clearInterval(MS.qrTimer);

        stage.querySelectorAll('.dlb-m-view').forEach((el) => el.classList.toggle('is-active', el.getAttribute('data-v') === v));
        bottomNav.querySelectorAll('.dlb-m-bnav-btn').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-nav') === v));
        miniBar.classList.toggle('is-hidden', v === 'now');
        btnSource.classList.toggle('is-active', v === 'sources');

        if (v === 'now' && MS.nowMode === 'lyrics') win.setTimeout(() => scrollToActiveLyric(true), 60);
        else if (v === 'playlists') renderPlaylistGroups();
        else if (v === 'search') updateTargetGroupSelect();
        else if (v === 'cloud') renderCloudModeView();
        else if (v === 'account') renderAccountView();
        else if (v === 'sources') openSourceSwitcher();
      }

      btnFloatToggle.addEventListener('click', () => {
        MS.floatCfg.enabled = !MS.floatCfg.enabled;
        saveFloatCfg(); applyFloatAppearance();
        toast(MS.floatCfg.enabled ? '已开启悬浮歌词（单击可展开控制与调色板）' : '已关闭悬浮歌词', 'info');
      });
      mq('topApiGuideBtn')?.addEventListener('click', () => openSelfHostApiGuidePopup());
      btnAccLink.addEventListener('click', () => {
        if (MS.view === 'account') setView(MS.prevMainView || 'now');
        else setView('account');
      });
      mq('accCloseBtn').addEventListener('click', () => setView(MS.prevMainView || 'now'));

      bottomNav.querySelectorAll('.dlb-m-bnav-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const target = b.getAttribute('data-nav');
          if (target === 'now' && MS.view === 'now') setNowMode(MS.nowMode === 'cover' ? 'lyrics' : 'cover');
          else setView(target);
        });
      });

      elBigArt.addEventListener('click', () => setNowMode('lyrics'));
      elBigLrcOne.addEventListener('click', () => setNowMode('lyrics'));
      mq('toLrcBtn').addEventListener('click', () => setNowMode('lyrics'));
      elSmallArt.addEventListener('click', () => setNowMode('cover'));
      mq('smallMeta').addEventListener('click', () => setNowMode('cover'));
      mq('toCoverBtn').addEventListener('click', () => setNowMode('cover'));

      miniBar.addEventListener('click', (e) => { if (!e.target.closest('button')) setView('now'); });
      btnMiniPlay.addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
      btnMiniNext.addEventListener('click', (e) => { e.stopPropagation(); playNext(false); });

      function updateCoverImg(coverUrl) {
        const cleanUrl = normalizeMediaUrl(coverUrl);
        [[elBigArt, elBigImg], [elSmallArt, elSmallImg], [elMiniArt, elMiniImg]].forEach(([wrap, img]) => {
          if (cleanUrl) {
            if (img.getAttribute('src') !== cleanUrl) img.src = cleanUrl;
            img.onload = () => wrap.classList.add('has-img');
            img.onerror = () => wrap.classList.remove('has-img');
            wrap.classList.add('has-img');
          } else { img.removeAttribute('src'); wrap.classList.remove('has-img'); }
        });
      }

      function syncMediaSession(song, isPlaying) {
        try {
          const ms = win.navigator && win.navigator.mediaSession; if (!ms) return;
          ms.playbackState = isPlaying ? 'playing' : 'paused';
          if (song && typeof win.MediaMetadata === 'function') {
            const artUrl = normalizeMediaUrl(song.cover || '');
            ms.metadata = new win.MediaMetadata({ title: song.title || 'Music', artist: song.artist || '未知歌手', album: song.playlistName || 'Studio Music', artwork: artUrl ? [{ src: artUrl, sizes: '512x512', type: 'image/jpeg' }] : [] });
          }
        } catch (_) {}
      }

      (function bindMediaSession() {
        try {
          const ms = win.navigator && win.navigator.mediaSession;
          if (!ms || typeof ms.setActionHandler !== 'function') return;
          const bind = (a, fn) => { try { ms.setActionHandler(a, fn); } catch (_) {} };
          bind('play', () => { if (audio.paused) togglePlay(); });
          bind('pause', () => { if (!audio.paused) audio.pause(); });
          bind('previoustrack', () => playPrev());
          bind('nexttrack', () => playNext(false));
          bind('seekto', (d) => { if (d && typeof d.seekTime === 'number' && isFinite(audio.duration)) { audio.currentTime = clamp(d.seekTime, 0, audio.duration); syncLyricsByTime(audio.currentTime, true); } });
        } catch (_) {}
      })();

      function resetProgressUI() { elProgFill.style.width = '0%'; elCurTime.textContent = '0:00'; elRemTime.textContent = '-0:00'; }

      function updatePlayerUI() {
        const song = getCurrentSong();
        const isPlaying = !audio.paused && !!audio.getAttribute('src') && !MS.isResolvingTrack;
        pane.classList.toggle('is-music-playing', isPlaying);
        const iconHtml = isPlaying ? M_ICONS.pause : M_ICONS.play;
        btnPlay.innerHTML = iconHtml; btnMiniPlay.innerHTML = iconHtml; flq('play').innerHTML = iconHtml;

        const t = song ? song.title : '未选择曲目', a = song ? (song.artist || '未知歌手') : 'Music';
        elBigSong.textContent = t; elBigArtist.textContent = a;
        elSmallSong.textContent = t; elSmallArtist.textContent = a;
        elMiniTitle.textContent = t; elMiniSub.textContent = a;
        updateCoverImg(song ? song.cover : '');

        const isFav = song && MS.favorites.has(getSongKey(song));
        const favSvg = isFav ? M_ICONS.starFilled : M_ICONS.starOutline;
        [btnBigFav, btnSmallFav].forEach((b) => { b.innerHTML = favSvg; b.classList.toggle('is-active', Boolean(isFav)); });

        if (MS.playMode === 'shuffle') { btnMode.innerHTML = M_ICONS.shuffle; btnMode.title = '随机播放'; }
        else if (MS.playMode === 'one') { btnMode.innerHTML = M_ICONS.repeatOne; btnMode.title = '单曲循环'; }
        else { btnMode.innerHTML = M_ICONS.repeat; btnMode.title = '顺序播放'; }
        syncMediaSession(song, isPlaying);
      }

      async function fetchTrackCoverAndLyrics(song, token) {
        MS.lyrics = []; MS.currentLyricIdx = -1; renderLyricsDOM();
        if (!song || song.source === 'bilibili' || song.apiType === 'bilibili') return;
        let rawLrc = song.lrcTextRaw || '', rawTrans = '';
        if ((song.apiType === 'qq_open' || song.source === 'qq_open') && !rawLrc) {
          try { const qd = await fetchQQTrackOpenApiDetail(song); if (token === MS.loadToken && qd) { if (qd.cover && !song.cover) { song.cover = qd.cover; updateCoverImg(song.cover); } if (qd.lyric) { rawLrc = qd.lyric; song.lrcTextRaw = qd.lyric; } } } catch (_) {}
        }
        if (!song.cover && song.id && (song.source === 'netease' || !song.source)) {
          try { const det = await neteaseApiFetch(`/song/detail?ids=${song.id}`, false); if (token === MS.loadToken && det?.songs?.[0]?.al?.picUrl) { song.cover = det.songs[0].al.picUrl; saveMusicState(); updateCoverImg(song.cover); } } catch (_) {}
        }
        if (song.id && (song.source === 'netease' || !song.source)) {
          try { const ld = await neteaseApiFetch(`/lyric?id=${song.id}`, false); if (!rawLrc && ld?.lrc?.lyric) rawLrc = ld.lrc.lyric; if (ld?.tlyric?.lyric) rawTrans = ld.tlyric.lyric; } catch (_) {}
        }
        let matchedNetId = '';
        if ((!rawLrc || !rawTrans || !song.cover) && song.title) {
          const kw = cleanMusicSearchKw(song);
          if (kw) {
            try {
              const sr = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=2`, false);
              const firstHit = sr?.result?.songs?.[0];
              if (firstHit?.id) {
                matchedNetId = String(firstHit.id);
                if (!song.cover && firstHit.al?.picUrl) { song.cover = firstHit.al.picUrl; saveMusicState(); updateCoverImg(song.cover); }
                const ld = await neteaseApiFetch(`/lyric?id=${matchedNetId}`, false);
                if (!rawLrc && ld?.lrc?.lyric) rawLrc = ld.lrc.lyric;
                if (!rawTrans && ld?.tlyric?.lyric) rawTrans = ld.tlyric.lyric;
              }
            } catch (_) {}
            if ((!rawLrc || !song.cover) && typeof searchNeteaseWithFallback === 'function') {
              try {
                const hits = await searchNeteaseWithFallback(kw, 2);
                const h0 = hits?.[0];
                if (h0) {
                  if (!song.cover && h0.cover) { song.cover = h0.cover; saveMusicState(); updateCoverImg(song.cover); }
                  if (!matchedNetId && h0.id && (h0.source === 'netease' || !h0.source)) {
                    matchedNetId = String(h0.id);
                    if (!rawLrc) {
                      const ld = await neteaseApiFetch(`/lyric?id=${matchedNetId}`, false).catch(() => null);
                      if (ld?.lrc?.lyric) rawLrc = ld.lrc.lyric;
                      if (!rawTrans && ld?.tlyric?.lyric) rawTrans = ld.tlyric.lyric;
                    }
                  }
                }
              } catch (_) {}
            }
          }
        }
        const lrcMetingId = matchedNetId || (!isLocalAudioSong(song) && song.id && song.source !== 'qq_open' ? String(song.id) : '');
        const lrcMetingSrc = matchedNetId ? 'netease' : (song.source || 'netease');
        if (!rawLrc && lrcMetingId) {
          for (const api of M_CFG.METING_APIS) { try { const r = await fetchWithTimeout(`${api}?server=${lrcMetingSrc}&type=lrc&id=${lrcMetingId}`, {}, 3500); if (r.ok) { const txt = await r.text(); if (txt && txt.includes('[')) { rawLrc = txt; break; } } } catch (_) {} }
        }
        if (token !== MS.loadToken) return;
        MS.lyrics = parseBilingualLrc(rawLrc, rawTrans);
        renderLyricsDOM(); syncLyricsByTime(audio.currentTime || 0, true);
      }

      function renderLyricsDOM() {
        elLyricsScroll.textContent = ''; MS.lyricNodes = []; MS.lastActiveLyricNode = null;
        const song = getCurrentSong();
        if (!MS.lyrics.length) {
          const isBili = song && (song.source === 'bilibili' || song.apiType === 'bilibili');
          elLyricsScroll.append(h('div', 'dlb-m-lrc-empty', isBili ? 'B站纯音频 · 不自动匹配歌词' : (MS.isResolvingTrack ? '正在加载歌词…' : (song ? '纯音乐 / 暂无滚动歌词' : '尚未播放曲目'))));
          if (!MS.isResolvingTrack) {
            elBigLrcOne.textContent = song ? '点击封面切换歌词视图' : '点击下方歌单或搜歌开始播放';
            updateFloatLyricsText(song ? `${song.title} — ${song.artist || '未知歌手'}` : 'Music', '');
          }
          return;
        }
        const frag = doc.createDocumentFragment();
        MS.lyrics.forEach((item) => {
          const div = h('div', 'dlb-m-lrc-line');
          div.append(h('div', null, item.text));
          if (item.trans) div.append(h('div', 'dlb-m-lrc-trans', item.trans));
          div.addEventListener('click', () => {
            if (audio.getAttribute('src') && !MS.isResolvingTrack) { audio.currentTime = item.time; if (audio.paused) audio.play().catch(() => {}); }
            MS.userScrollingLyrics = false; syncLyricsByTime(item.time, true);
          });
          MS.lyricNodes.push(div); frag.append(div);
        });
        elLyricsScroll.append(frag);
      }

      function scrollToActiveLyric(instant = false) {
        if (!(typeof isTabActive === 'function' ? isTabActive('music') : true) || MS.view !== 'now' || MS.nowMode !== 'lyrics') return;
        const activeEl = MS.lastActiveLyricNode; if (!activeEl) return;
        elLyricsScroll.scrollTo({ top: Math.max(0, activeEl.offsetTop - elLyricsScroll.clientHeight * 0.36 + activeEl.clientHeight / 2), behavior: instant ? 'auto' : 'smooth' });
      }

      function syncLyricsByTime(currentTime, forceScroll = false) {
        if (MS.isResolvingTrack) return;
        const song = getCurrentSong();
        if (!MS.lyrics.length) { if (song) updateFloatLyricsText(`${song.title} — ${song.artist || '未知歌手'}`, ''); return; }
        let activeIdx = -1;
        for (let i = 0; i < MS.lyrics.length; i++) { if (MS.lyrics[i].time <= currentTime + 0.18) activeIdx = i; else break; }
        if (activeIdx < 0) activeIdx = 0;
        if (activeIdx !== MS.currentLyricIdx || forceScroll) {
          MS.currentLyricIdx = activeIdx;
          const curItem = MS.lyrics[activeIdx];
          if (curItem) {
            elBigLrcOne.textContent = curItem.trans ? `${curItem.text} · ${curItem.trans}` : curItem.text;
            updateFloatLyricsText(curItem.text, curItem.trans || '');
          }
          const nextNode = MS.lyricNodes[activeIdx] || null;
          if (MS.lastActiveLyricNode && MS.lastActiveLyricNode !== nextNode) MS.lastActiveLyricNode.classList.remove('is-active');
          if (nextNode) nextNode.classList.add('is-active');
          MS.lastActiveLyricNode = nextNode;
          if ((!MS.userScrollingLyrics || forceScroll) && (typeof isTabActive === 'function' ? isTabActive('music') : true) && MS.view === 'now' && MS.nowMode === 'lyrics') scrollToActiveLyric(false);
        }
      }

      const onUserLrcInteract = () => { MS.userScrollingLyrics = true; clearTimeout(MS.userScrollTimer); MS.userScrollTimer = win.setTimeout(() => { MS.userScrollingLyrics = false; scrollToActiveLyric(false); }, 3200); };
      elLyricsScroll.addEventListener('wheel', onUserLrcInteract, { passive: true });
      elLyricsScroll.addEventListener('touchstart', onUserLrcInteract, { passive: true });
      elLyricsScroll.addEventListener('pointerdown', onUserLrcInteract);

      function getActivePlayingGroupIndices() {
        if (!MS.playlist.length) return [];
        const tg = MS.playingGroup || MS.playlist[MS.currentIndex]?.playlistName || '默认歌单';
        const idxList = [];
        MS.playlist.forEach((s, i) => { if ((s.playlistName || '默认歌单') === tg) idxList.push(i); });
        return idxList.length ? idxList : MS.playlist.map((_, i) => i);
      }

      async function searchNeteaseWithFallback(kw, limit = 12) {
        const cleanKw = String(kw || '').trim();
        if (!cleanKw) return [];
        try {
          const res = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(cleanKw)}&limit=${limit}`, false, 5200);
          const list = (res?.result?.songs || []).map((s) => ({
            title: s.name,
            artist: (s.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
            artistId: s.ar?.[0]?.id ? String(s.ar[0].id) : '',
            artists: (s.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
            album: s.al?.name ? `《${s.al.name}》` : '网易云曲库',
            id: String(s.id),
            origNeteaseId: String(s.id),
            source: 'netease',
            apiType: 'netease',
            cover: s.al?.picUrl || '',
            badge: '网易云',
          }));
          if (list.length) return list;
        } catch (_) {}

        try {
          const vk = await fetchJSON(`${M_CFG.API_VKEYS}/netease?word=${encodeURIComponent(cleanKw)}&num=${limit}`, 4500);
          const arr = Array.isArray(vk?.data) ? vk.data : [];
          const list = arr.slice(0, limit).map((it) => {
            const sid = String(it?.id || '').trim();
            return sid ? {
              title: String(it.song || it.name || '未知曲目').trim(),
              artist: String(it.singer || it.artist || '未知歌手').trim(),
              album: it.album ? `《${it.album}》` : 'VKeys 网易云',
              id: sid,
              origNeteaseId: sid,
              source: 'netease',
              apiType: 'netease',
              cover: normalizeMediaUrl(it.cover || it.pic || ''),
              badge: '网易云·VKeys',
            } : null;
          }).filter(Boolean);
          if (list.length) return list;
        } catch (_) {}

        try {
          const gd = await fetchGdJson(`types=search&source=netease&count=${limit}&name=${encodeURIComponent(cleanKw)}`, 4500);
          if (Array.isArray(gd) && gd.length) {
            const list = gd.slice(0, limit).map((it) => {
              const sid = String(it?.id || '').trim();
              return sid ? {
                title: String(it.name || '未知曲目').trim(),
                artist: Array.isArray(it.artist) ? it.artist.join(' / ') : String(it.artist || '未知歌手').trim(),
                album: it.album ? `《${it.album}》` : 'GD 网易云',
                id: sid,
                origNeteaseId: sid,
                source: 'netease',
                apiType: 'netease',
                cover: normalizeMediaUrl(it.pic || ''),
                badge: '网易云·GD',
              } : null;
            }).filter(Boolean);
            if (list.length) return list;
          }
        } catch (_) {}

        return [];
      }

      async function tryResolveNetease(song, token, timeoutMs = M_CFG.NETEASE_TIMEOUT_MS, allowMeting = false) {
        if (!song.id) return null;
        const t0 = Date.now();
        for (const lv of ['exhigh', 'standard']) {
          if (token !== MS.loadToken) return null;
          try {
            const it = (await neteaseApiFetch(`/song/url/v1?id=${song.id}&level=${lv}`, true, Math.max(1500, timeoutMs - (Date.now() - t0))))?.data?.[0];
            if (it?.url) { if (it.freeTrialInfo && !allowMeting) break; return normalizeMediaUrl(it.url); }
          } catch (_) { if (Date.now() - t0 >= timeoutMs) break; }
        }
        if (token !== MS.loadToken) return null;

        // 兜底 1：VKeys 网易云按 ID 解析
        try {
          const vk = await fetchJSON(`${M_CFG.API_VKEYS}/netease?id=${encodeURIComponent(song.id)}`, 4000);
          const u = normalizeMediaUrl(vk?.data?.url || vk?.url || '');
          if (u) {
            if (!song.cover && vk?.data?.cover) song.cover = normalizeMediaUrl(vk.data.cover);
            return u;
          }
        } catch (_) {}
        if (token !== MS.loadToken) return null;

        // 兜底 2：GD Studio 新旧域名按 ID 解析
        for (const br of [320, 128]) {
          if (token !== MS.loadToken) return null;
          try {
            const gd = await fetchGdJson(`types=url&source=netease&id=${encodeURIComponent(song.id)}&br=${br}`, 4000);
            const u = normalizeMediaUrl(gd?.url || '');
            if (u) return u;
          } catch (_) {}
        }
        if (token !== MS.loadToken) return null;

        // 兜底 3：Meting 多节点按 ID 解析
        for (const api of M_CFG.METING_APIS) {
          if (token !== MS.loadToken) return null;
          try {
            const sep = api.includes('?') ? '&' : '?';
            const r = await fetchWithTimeout(`${api}${sep}server=netease&type=song&id=${encodeURIComponent(song.id)}`, { credentials: 'omit' }, 3600);
            if (r.ok) {
              const a = await r.json();
              const u = normalizeMediaUrl(Array.isArray(a) ? a?.[0]?.url : a?.url);
              if (u) return u;
            }
          } catch (_) {}
        }

        if (allowMeting) {
          return `https://music.163.com/song/media/outer/url?id=${song.id}.mp3`;
        }
        return null;
      }

      async function tryResolveFallback(song, token) {
        const kw = `${song.title} ${song.artist || ''}`.trim(); if (!kw) return null;
        try {
          const vkNet = (await fetchJSON(`${M_CFG.API_VKEYS}/netease?word=${encodeURIComponent(kw)}&num=2`, 3800))?.data?.[0];
          if (vkNet?.id && token === MS.loadToken) {
            const u = await fetchJSON(`${M_CFG.API_VKEYS}/netease?id=${encodeURIComponent(vkNet.id)}`, 3800);
            if (u?.data?.url) return { url: normalizeMediaUrl(u.data.url), backups: [], cover: normalizeMediaUrl(vkNet.cover || '') };
          }
        } catch (_) {}
        try {
          const gd = await fetchGdJson(`types=search&count=3&source=netease&name=${encodeURIComponent(kw)}`, 3800);
          if (gd?.[0]?.id && token === MS.loadToken) {
            const u = await fetchGdJson(`types=url&id=${encodeURIComponent(gd[0].id)}&source=netease&br=320`, 3800);
            if (u?.url) return { url: normalizeMediaUrl(u.url), backups: [], cover: '' };
          }
        } catch (_) {}
        try { const qm = await searchQQMusicOpenApi(kw, 3); if (qm.length && token === MS.loadToken) { const qi = await fetchQQTrackOpenApiDetail(qm[0]); if (qi?.src) return { url: qi.src, backups: qi.sources || [qi.src], cover: qi.cover || '' }; } } catch (_) {}
        try { const vk = (await fetchJSON(`${M_CFG.API_VKEYS}/tencent?word=${encodeURIComponent(kw)}`, 3800))?.data?.[0]; if (vk?.id && token === MS.loadToken) { const u = await fetchJSON(`${M_CFG.API_VKEYS}/tencent?id=${vk.id}`, 3800); if (u?.data?.url) return { url: normalizeMediaUrl(u.data.url), backups: [], cover: vk.cover || '' }; } } catch (_) {}
        return null;
      }

      function handleTrackLoadFailure(failedSong) {
        MS.isResolvingTrack = false; if (failedSong) failedSong.src = null;
        MS.consecutiveFailures = (MS.consecutiveFailures || 0) + 1; updatePlayerUI();
        const qLen = MS.isPlayingOnlineQueue && MS.onlineQueue ? MS.onlineQueue.tracks.length : getActivePlayingGroupIndices().length;
        if (qLen > 1 && MS.consecutiveFailures < qLen) {
          toast(`「${failedSong ? failedSong.title : '当前歌曲'}」加载失败，自动下一首`, 'warning');
          const nt = MS.loadToken; win.setTimeout(() => { if (nt === MS.loadToken && !modDead) playNext(true); }, 1100);
        } else {
          MS.consecutiveFailures = 0; elBigLrcOne.textContent = '音源加载失败，可点右下换源按钮手动切换';
          toast(`「${failedSong ? failedSong.title : '当前歌曲'}」暂无可用音源`, 'warning');
        }
      }

      async function loadSongObject(song, autoPlay = false, options = {}) {
        if (!song || modDead) { updatePlayerUI(); return; }
        const forceCur = Boolean(options.forceCurrentSource), token = ++MS.loadToken;
        MS.isResolvingTrack = true;
        try { if (!autoPlay) { audio.pause(); audio.currentTime = 0; } } catch (_) {}

        const isLocal = isLocalAudioSong(song);
        const isBili = !isLocal && (song.apiType === 'bilibili' || song.source === 'bilibili');
        resetProgressUI(); updatePlayerUI();
        elBigLrcOne.textContent = isLocal
          ? '正在加载本地音频…'
          : (forceCur ? '正在按所选渠道加载音源…' : (isBili ? '正在从 B站提取纯音频流…' : '正在加载音源…'));

        if (MS.view === 'playlists') renderPlaylistGroups();
        if (MS.view === 'cloud') refreshCloudPlayingIndicators();
        if (MS.view === 'artist') renderArtistSongsDOM();
        fetchTrackCoverAndLyrics(song, token);

        let resolvedUrl = null, candidateUrls = [], usedFallback = false;
        if (isLocal) {
          try {
            const key = song.localAudioKey;
            if (key) {
              let objUrl = localAudioUrlMap.get(key) || '';
              if (!objUrl) {
                const blob = await IDB.get(key);
                if (blob && isBlobOrFile(blob)) {
                  objUrl = URL.createObjectURL(blob);
                  localAudioUrlMap.set(key, objUrl);
                }
              }
              if (objUrl) {
                resolvedUrl = objUrl;
                candidateUrls = [objUrl];
              }
            }
          } catch (_) {}
          if (token !== MS.loadToken || modDead) return;
          if (!resolvedUrl) {
            MS.isResolvingTrack = false;
            updatePlayerUI();
            toast('本地音频文件缺失，请重新导入或点击换源按钮切换在线渠道', 'warning');
            return;
          }
        } else {
          const isBiliExp = isBili && (!song.srcFetchedAt || (Date.now() - song.srcFetchedAt) > 20 * 60 * 1000);
          if (song.src && /^https?:\/\//i.test(song.src) && !isBiliExp) {
            resolvedUrl = song.src; candidateUrls = Array.isArray(song.backupUrls) && song.backupUrls.length ? song.backupUrls : [song.src];
          } else {
            try {
              if (isBili) { const bd = await fetchBilibiliAudioDetail(song); if (bd?.src) { resolvedUrl = bd.src; candidateUrls = bd.sources || [bd.src]; if (bd.bvid) song.bvid = bd.bvid; song.cid = bd.cid || song.cid || ''; song.srcFetchedAt = Date.now(); if (bd.cover && !song.cover) { song.cover = bd.cover; updateCoverImg(song.cover); } } }
              else if (song.apiType === 'qq_open' || song.source === 'qq_open') { const qd = await fetchQQTrackOpenApiDetail(song); if (qd?.src) { resolvedUrl = qd.src; candidateUrls = qd.sources || [qd.src]; if (qd.cover && !song.cover) { song.cover = qd.cover; updateCoverImg(song.cover); } } }
              else if (song.apiType === 'gd' && song.id) { const gd = await fetchGdJson(`types=url&id=${encodeURIComponent(song.id)}&source=${song.source || 'netease'}&br=320`, 6000); if (gd?.url) resolvedUrl = normalizeMediaUrl(gd.url); }
              else if (song.apiType === 'vkeys' && song.id) { const vkSrc = song.source === 'netease' ? 'netease' : 'tencent'; const vk = await fetchJSON(`${M_CFG.API_VKEYS}/${vkSrc}?id=${encodeURIComponent(song.id)}`, 6000); if (vk?.data?.url) resolvedUrl = normalizeMediaUrl(vk.data.url); }
              else {
                resolvedUrl = await tryResolveNetease(song, token, forceCur ? 15000 : M_CFG.NETEASE_TIMEOUT_MS, forceCur);
                if (!resolvedUrl && !forceCur && token === MS.loadToken) {
                  elBigLrcOne.textContent = '网易云受限，正在匹配备用音源…';
                  const fb = await tryResolveFallback(song, token);
                  if (fb?.url) { resolvedUrl = fb.url; candidateUrls = fb.backups || []; if (!song.cover && fb.cover) { song.cover = fb.cover; updateCoverImg(song.cover); } usedFallback = true; }
                }
              }
            } catch (_) {}
          }
        }

        if (token !== MS.loadToken || modDead) return;
        if (!resolvedUrl) { if (forceCur) { MS.isResolvingTrack = false; updatePlayerUI(); toast('该渠道版本无法播放', 'warning'); return; } handleTrackLoadFailure(song); return; }
        if (usedFallback) toast('已从备用渠道匹配音源', 'info');

        song.src = resolvedUrl; if (candidateUrls.length) song.backupUrls = candidateUrls;
        resetProgressUI(); audio.src = resolvedUrl;
        if (!autoPlay) { MS.isResolvingTrack = false; audio.load(); syncLyricsByTime(0, true); updatePlayerUI(); return; }

        await new Promise((resolve) => {
          let settled = false, backupIdx = 0;
          const cleanup = () => { clearTimeout(tid); audio.removeEventListener('playing', finishStart); audio.removeEventListener('canplay', finishStart); audio.removeEventListener('error', onError); };
          const tid = win.setTimeout(async () => {
            if (settled) return;
            if (!forceCur && !isLocal && !isBili && !usedFallback && token === MS.loadToken) { const fb = await tryResolveFallback(song, token); if (fb?.url && token === MS.loadToken && !settled) { usedFallback = true; song.src = fb.url; audio.src = fb.url; audio.load(); audio.play().catch(() => {}); return; } }
            settled = true; cleanup();
            if (token === MS.loadToken) { if (forceCur) { MS.isResolvingTrack = false; updatePlayerUI(); toast('所选音源缓冲超时', 'warning'); } else handleTrackLoadFailure(song); }
            resolve();
          }, forceCur ? 14000 : 8000);
          const finishStart = () => {
            if (settled) return; settled = true; cleanup();
            if (token !== MS.loadToken) { resolve(); return; }
            MS.isResolvingTrack = false; MS.consecutiveFailures = 0; resetProgressUI(); syncLyricsByTime(0, true);
            if (audio.paused) audio.play().catch(() => toast('请点击播放按钮开始播放', 'info'));
            updatePlayerUI(); if (MS.view === 'playlists') renderPlaylistGroups(); if (MS.view === 'cloud') refreshCloudPlayingIndicators();
            resolve();
          };
          const onError = async () => {
            if (settled) return;
            const bks = song.backupUrls || [];
            if (backupIdx + 1 < bks.length && token === MS.loadToken) { backupIdx++; audio.src = bks[backupIdx]; audio.load(); audio.play().catch(() => {}); return; }
            if (!forceCur && !isLocal && !isBili && !usedFallback && token === MS.loadToken) { usedFallback = true; const fb = await tryResolveFallback(song, token); if (fb?.url && token === MS.loadToken && !settled) { song.src = fb.url; audio.src = fb.url; audio.load(); audio.play().catch(() => {}); return; } }
            settled = true; cleanup();
            if (token === MS.loadToken) { if (forceCur) { MS.isResolvingTrack = false; updatePlayerUI(); toast('该渠道音频流不可用', 'warning'); } else handleTrackLoadFailure(song); }
            resolve();
          };
          audio.addEventListener('playing', finishStart, { once: true });
          audio.addEventListener('canplay', finishStart, { once: true });
          audio.addEventListener('error', onError);
          audio.load(); audio.play().catch(() => {});
        });
      }

      async function loadTrack(index, autoPlay = false, options = {}) {
        if (!MS.playlist.length) { updatePlayerUI(); return; }
        MS.isPlayingOnlineQueue = false;
        MS.currentIndex = (index + MS.playlist.length) % MS.playlist.length;
        const s = MS.playlist[MS.currentIndex]; if (s?.playlistName) MS.playingGroup = s.playlistName;
        saveMusicState(); await loadSongObject(s, autoPlay, options);
      }

      async function playOnlineTrack(queueId, queueName, tracks, trackIdx) {
        if (!Array.isArray(tracks) || !tracks.length) return;
        const safeIdx = (trackIdx + tracks.length) % tracks.length;
        MS.isPlayingOnlineQueue = true; MS.onlineQueue = { id: queueId, name: queueName, tracks, currentIndex: safeIdx };
        MS.consecutiveFailures = 0; await loadSongObject(tracks[safeIdx], true);
      }

      function togglePlay() {
        const song = getCurrentSong();
        if (!song && !MS.playlist.length) { setView('search'); toast('请先搜索或添加歌曲', 'info'); return; }
        if (MS.isResolvingTrack) { toast('正在加载音源…', 'info'); return; }
        if (audio.paused) {
          if (!audio.getAttribute('src')) { if (MS.isPlayingOnlineQueue && MS.onlineQueue) loadSongObject(song, true); else loadTrack(MS.currentIndex, true); }
          else audio.play().catch(() => loadSongObject(song, true));
        } else audio.pause();
      }

      function playNext(isAutoEnd = false) {
        if (isAutoEnd && MS.playMode === 'one' && MS.consecutiveFailures === 0) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
        if (MS.isPlayingOnlineQueue && MS.onlineQueue?.tracks.length) {
          const tracks = MS.onlineQueue.tracks;
          let nextIdx = MS.playMode === 'shuffle' && tracks.length > 1
            ? ((MS.prewarmedNextIndex !== null && MS.prewarmedNextIndex < tracks.length && MS.prewarmedNextIndex !== MS.onlineQueue.currentIndex) ? MS.prewarmedNextIndex : (() => { let n; do { n = Math.floor(Math.random() * tracks.length); } while (n === MS.onlineQueue.currentIndex); return n; })())
            : (MS.onlineQueue.currentIndex + 1) % tracks.length;
          MS.prewarmedNextIndex = null; MS.onlineQueue.currentIndex = nextIdx; loadSongObject(tracks[nextIdx], true); return;
        }
        if (!MS.playlist.length) return;
        const gq = getActivePlayingGroupIndices(); if (!gq.length) return;
        const pos = gq.indexOf(MS.currentIndex);
        const nextIdx = MS.playMode === 'shuffle' && gq.length > 1
          ? ((MS.prewarmedNextIndex !== null && gq.includes(MS.prewarmedNextIndex) && MS.prewarmedNextIndex !== MS.currentIndex) ? MS.prewarmedNextIndex : (() => { let rp; do { rp = Math.floor(Math.random() * gq.length); } while (gq[rp] === MS.currentIndex); return gq[rp]; })())
          : gq[pos >= 0 ? (pos + 1) % gq.length : 0];
        MS.prewarmedNextIndex = null; loadTrack(nextIdx, true);
      }

      function playPrev() {
        if (!MS.isResolvingTrack && audio.currentTime > 4) { audio.currentTime = 0; return; }
        if (MS.isPlayingOnlineQueue && MS.onlineQueue?.tracks.length) {
          const tracks = MS.onlineQueue.tracks;
          const prevIdx = MS.playMode === 'shuffle' && tracks.length > 1 ? (() => { let p; do { p = Math.floor(Math.random() * tracks.length); } while (p === MS.onlineQueue.currentIndex); return p; })() : (MS.onlineQueue.currentIndex - 1 + tracks.length) % tracks.length;
          MS.onlineQueue.currentIndex = prevIdx; loadSongObject(tracks[prevIdx], true); return;
        }
        if (!MS.playlist.length) return;
        const gq = getActivePlayingGroupIndices(); if (!gq.length) return;
        const pos = gq.indexOf(MS.currentIndex);
        const prevIdx = MS.playMode === 'shuffle' && gq.length > 1 ? (() => { let rp; do { rp = Math.floor(Math.random() * gq.length); } while (gq[rp] === MS.currentIndex); return gq[rp]; })() : gq[pos >= 0 ? (pos - 1 + gq.length) % gq.length : 0];
        loadTrack(prevIdx, true);
      }

      async function preResolveNextUrl() {
        try {
          let nextSong = null; MS.prewarmedNextIndex = null;
          if (MS.isPlayingOnlineQueue && MS.onlineQueue?.tracks.length > 1) {
            const tracks = MS.onlineQueue.tracks;
            const idx = MS.playMode === 'shuffle' ? (() => { let n; do { n = Math.floor(Math.random() * tracks.length); } while (n === MS.onlineQueue.currentIndex); MS.prewarmedNextIndex = n; return n; })() : (MS.onlineQueue.currentIndex + 1) % tracks.length;
            nextSong = tracks[idx];
          } else if (MS.playlist.length > 1) {
            const gq = getActivePlayingGroupIndices(), pos = gq.indexOf(MS.currentIndex);
            if (gq.length > 1 && pos >= 0) nextSong = MS.playMode === 'shuffle' ? (() => { let rp; do { rp = Math.floor(Math.random() * gq.length); } while (gq[rp] === MS.currentIndex); MS.prewarmedNextIndex = gq[rp]; return MS.playlist[gq[rp]]; })() : MS.playlist[gq[(pos + 1) % gq.length]];
          }
          if (!nextSong) return;
          const snap = MS.loadToken, isBili = nextSong.apiType === 'bilibili' || nextSong.source === 'bilibili', isExp = isBili && (!nextSong.srcFetchedAt || (Date.now() - nextSong.srcFetchedAt) > 20 * 60 * 1000);
          if (!nextSong.src || !/^https?:\/\//i.test(nextSong.src) || isExp) {
            if (isBili) { const d = await fetchBilibiliAudioDetail(nextSong); if (d?.src) { nextSong.src = d.src; nextSong.srcFetchedAt = Date.now(); if (d.sources?.length) nextSong.backupUrls = d.sources; } }
            else if (nextSong.apiType === 'qq_open' || nextSong.source === 'qq_open') { const d = await fetchQQTrackOpenApiDetail(nextSong); if (d?.src) { nextSong.src = d.src; if (d.sources?.length) nextSong.backupUrls = d.sources; } }
            else if (nextSong.id && (nextSong.source === 'netease' || !nextSong.source)) { const u = await tryResolveNetease(nextSong, snap, 4500, false); if (u) nextSong.src = u; }
          }
        } catch (_) {}
      }

      audio.addEventListener('play', () => { if (!MS.isResolvingTrack) { MS.consecutiveFailures = 0; updatePlayerUI(); } });
      audio.addEventListener('pause', () => updatePlayerUI());
      audio.addEventListener('ended', () => { if (!MS.isResolvingTrack) playNext(true); });
      audio.addEventListener('timeupdate', () => {
        if (MS.isDraggingProgress || MS.isResolvingTrack || !audio.getAttribute('src')) return;
        const cur = audio.currentTime || 0, dur = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        if (dur > 25 && (dur - cur) <= 20 && MS.playMode !== 'one' && MS.prewarmedForToken !== MS.loadToken) { MS.prewarmedForToken = MS.loadToken; preResolveNextUrl(); }
        if ((typeof isTabActive === 'function' ? isTabActive('music') : true) && MS.view === 'now') {
          elProgFill.style.width = `${(dur ? Math.min(100, (cur / dur) * 100) : 0).toFixed(2)}%`;
          elCurTime.textContent = fmtTime(cur); elRemTime.textContent = '-' + fmtTime(Math.max(0, dur - cur));
        }
        if (MS.floatCfg.enabled || ((typeof isTabActive === 'function' ? isTabActive('music') : true) && MS.view === 'now')) syncLyricsByTime(cur, false);
      });

      const calcProg = (x) => { const r = elProgWrap.getBoundingClientRect(); return r.width ? clamp((x - r.left) / r.width, 0, 1) : 0; };
      elProgWrap.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (MS.isResolvingTrack || !audio.getAttribute('src')) return; MS.isDraggingProgress = true; elProgWrap.setPointerCapture(e.pointerId); elProgFill.style.width = `${(calcProg(e.clientX) * 100).toFixed(2)}%`; });
      elProgWrap.addEventListener('pointermove', (e) => { if (!MS.isDraggingProgress) return; const r = calcProg(e.clientX); elProgFill.style.width = `${(r * 100).toFixed(2)}%`; if (isFinite(audio.duration)) elCurTime.textContent = fmtTime(r * audio.duration); });
      elProgWrap.addEventListener('pointerup', (e) => { if (!MS.isDraggingProgress) return; MS.isDraggingProgress = false; const r = calcProg(e.clientX); if (!MS.isResolvingTrack && isFinite(audio.duration) && audio.duration > 0) { audio.currentTime = r * audio.duration; syncLyricsByTime(audio.currentTime, true); } });
      elProgWrap.addEventListener('pointercancel', () => { MS.isDraggingProgress = false; });

      btnPlay.addEventListener('click', togglePlay);
      btnPrev.addEventListener('click', playPrev);
      btnNext.addEventListener('click', () => playNext(false));
      btnBigFav.addEventListener('click', () => openCollectPicker(getCurrentSong()));
      btnSmallFav.addEventListener('click', () => openCollectPicker(getCurrentSong()));
      elBigArtist.addEventListener('click', () => { const s = getCurrentSong(); if (s) openArtistPageForSong(s); });
      btnMode.addEventListener('click', () => {
        const order = ['all', 'shuffle', 'one'];
        MS.playMode = order[(order.indexOf(MS.playMode) + 1) % order.length];
        saveMusicState(); updatePlayerUI();
        toast(MS.playMode === 'shuffle' ? '已切换：随机播放' : (MS.playMode === 'one' ? '已切换：单曲循环' : '已切换：顺序播放'), 'info');
      });
      btnSource.addEventListener('click', () => { if (MS.view === 'sources') setView(MS.prevMainView || 'now'); else setView('sources'); });

      function syncCustomGroups() {
        const seen = new Set(), ordered = [];
        MS.customGroups.forEach((g) => { if (g && !seen.has(g)) { seen.add(g); ordered.push(g); } });
        MS.playlist.forEach((s) => { const g = s.playlistName || '默认歌单'; if (!seen.has(g)) { seen.add(g); ordered.push(g); } });
        if (!ordered.length) ordered.push('默认歌单');
        MS.customGroups = ordered;
      }

      function updateTargetGroupSelect() {
        syncCustomGroups();
        if (!MS.customGroups.includes(MS.activeTargetGroup)) MS.activeTargetGroup = MS.customGroups[0] || '默认歌单';
        elTargetGroupSel.textContent = '';
        MS.customGroups.forEach((g) => { const o = h('option', null, g); o.value = g; if (g === MS.activeTargetGroup) o.selected = true; elTargetGroupSel.append(o); });
      }
      elTargetGroupSel.addEventListener('change', () => { MS.activeTargetGroup = elTargetGroupSel.value || '默认歌单'; });

      function moveGroupOrder(gName, dir) {
        syncCustomGroups();
        const idx = MS.customGroups.indexOf(gName), tIdx = idx + dir;
        if (idx < 0 || tIdx < 0 || tIdx >= MS.customGroups.length) return;
        [MS.customGroups[idx], MS.customGroups[tIdx]] = [MS.customGroups[tIdx], MS.customGroups[idx]];
        saveMusicState(); renderPlaylistGroups();
      }

      function moveSongOrder(globalIdx, dir) {
        const song = MS.playlist[globalIdx]; if (!song) return;
        const gName = song.playlistName || '默认歌单', indices = [];
        MS.playlist.forEach((s, i) => { if ((s.playlistName || '默认歌单') === gName) indices.push(i); });
        const pos = indices.indexOf(globalIdx), tPos = pos + dir;
        if (pos < 0 || tPos < 0 || tPos >= indices.length) return;
        const swapIdx = indices[tPos], curRef = MS.playlist[MS.currentIndex];
        [MS.playlist[globalIdx], MS.playlist[swapIdx]] = [MS.playlist[swapIdx], MS.playlist[globalIdx]];
        if (curRef) { const ni = MS.playlist.indexOf(curRef); if (ni >= 0) MS.currentIndex = ni; }
        saveMusicState(); renderPlaylistGroups();
      }

      function renderPlaylistGroups() {
        updateTargetGroupSelect();
        const box = mq('plGroups'); if (!box) return;
        const groupsMap = {};
        MS.customGroups.forEach((g) => { groupsMap[g] = []; });
        MS.playlist.forEach((song, idx) => { const g = song.playlistName || '默认歌单'; if (!groupsMap[g]) groupsMap[g] = []; groupsMap[g].push({ song, idx }); });
        const groupNames = MS.customGroups.filter((g) => g in groupsMap);
        if (!groupNames.length) { box.innerHTML = `<div class="dlb-empty">暂无歌单，请在上方新建</div>`; return; }

        const activeSong = getCurrentSong();
        let primaryGroup = null;
        if (!MS.isPlayingOnlineQueue && MS.playingGroup && groupNames.includes(MS.playingGroup) && (groupsMap[MS.playingGroup] || []).some(({ idx }) => idx === MS.currentIndex)) primaryGroup = MS.playingGroup;
        if (!primaryGroup && activeSong) {
          for (const g of groupNames) { if ((groupsMap[g] || []).some(({ song, idx }) => (!MS.isPlayingOnlineQueue && idx === MS.currentIndex) || isSameSong(song, activeSong))) { primaryGroup = g; break; } }
        }

        box.innerHTML = groupNames.map((gName, gIdx) => {
          const items = groupsMap[gName] || [], isCol = MS.collapsedGroups.has(gName), isAct = primaryGroup === gName;
          let marked = false;
          const rowsHtml = items.length ? items.map(({ song, idx }, oIdx) => {
            let isCur = false;
            if (isAct && !marked) {
              if (!MS.isPlayingOnlineQueue && idx === MS.currentIndex) { isCur = true; marked = true; }
              else if (activeSong && isSameSong(song, activeSong)) { isCur = true; marked = true; }
            }
            return `
              <div class="dlb-m-song-row ${isCur ? 'is-current' : ''}" data-idx="${idx}">
                <div class="dlb-m-song-info">
                  <div class="dlb-m-song-title">${isCur ? EQ_HTML : ''}<span>${String(oIdx + 1).padStart(2, '0')}. ${escHtml(song.title)}${isLocalAudioSong(song) ? '<em class="dlb-m-local-tag">本地</em>' : ''}</span></div>
                  <div class="dlb-m-song-sub"><span class="dlb-m-artist-link" data-aidx="${idx}">${escHtml(song.artist || '未知歌手')}</span></div>
                </div>
                <div class="dlb-m-acts">
                  <button type="button" class="dlb-m-icon-btn" data-collect="${idx}" title="收藏">${M_ICONS.starSm}</button>
                  <button type="button" class="dlb-m-icon-btn" data-sup="${idx}" title="上移" ${oIdx === 0 ? 'style="opacity:0.2;pointer-events:none;"' : ''}>${ICONS.up}</button>
                  <button type="button" class="dlb-m-icon-btn" data-sdn="${idx}" title="下移" ${oIdx === items.length - 1 ? 'style="opacity:0.2;pointer-events:none;"' : ''}>${ICONS.down}</button>
                  <button type="button" class="dlb-m-icon-btn" data-sdel="${idx}" title="移除">${ICONS.trash}</button>
                </div>
              </div>
            `;
          }).join('') : `<div style="padding:10px 6px;font-size:10.5px;color:var(--dlb-ink-muted);">空歌单 · 可在「搜歌」中添加曲目</div>`;

          return `
            <div class="dlb-m-group">
              <div class="dlb-m-group-hdr" data-grp="${escHtml(gName)}">
                <div class="dlb-m-group-title-wrap">
                  <div class="dlb-m-group-title">
                    ${isAct ? EQ_HTML : ''}
                    <span class="dlb-m-group-name">${escHtml(gName)}</span>
                    <span class="dlb-m-group-cnt">(${items.length})</span>
                    ${isAct ? `<button type="button" class="dlb-m-icon-btn" data-locgrp="${escHtml(gName)}" title="定位当前歌曲">${M_ICONS.locate}</button>` : ''}
                  </div>
                </div>
                <div class="dlb-m-acts">
                  <button type="button" class="dlb-m-icon-btn" data-gup="${escHtml(gName)}" title="上移歌单" ${gIdx === 0 ? 'style="opacity:0.2;pointer-events:none;"' : ''}>${ICONS.up}</button>
                  <button type="button" class="dlb-m-icon-btn" data-gdn="${escHtml(gName)}" title="下移歌单" ${gIdx === groupNames.length - 1 ? 'style="opacity:0.2;pointer-events:none;"' : ''}>${ICONS.down}</button>
                  <button type="button" class="dlb-m-icon-btn" data-gdel="${escHtml(gName)}" title="删除歌单">${ICONS.trash}</button>
                </div>
              </div>
              <div class="dlb-m-group-body ${isCol ? 'is-collapsed' : ''}">${rowsHtml}</div>
            </div>
          `;
        }).join('');

        box.querySelectorAll('[data-locgrp]').forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation();
          const g = b.getAttribute('data-locgrp');
          if (MS.collapsedGroups.has(g)) { MS.collapsedGroups.delete(g); renderPlaylistGroups(); }
          win.setTimeout(() => { const r = box.querySelector('.dlb-m-song-row.is-current'); if (r) { r.scrollIntoView({ behavior: 'smooth', block: 'center' }); r.classList.remove('is-flash'); void r.offsetWidth; r.classList.add('is-flash'); } }, 40);
        }));
        box.querySelectorAll('.dlb-m-group-hdr').forEach((hdr) => hdr.addEventListener('click', (e) => {
          if (e.target.closest('.dlb-m-acts') || e.target.closest('[data-locgrp]')) return;
          const g = hdr.getAttribute('data-grp');
          if (MS.collapsedGroups.has(g)) MS.collapsedGroups.delete(g); else MS.collapsedGroups.add(g);
          renderPlaylistGroups();
        }));
        box.querySelectorAll('[data-gup]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveGroupOrder(b.getAttribute('data-gup'), -1); }));
        box.querySelectorAll('[data-gdn]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveGroupOrder(b.getAttribute('data-gdn'), 1); }));
        box.querySelectorAll('[data-gdel]').forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation();
          const gName = b.getAttribute('data-gdel'), wasPlaying = !MS.isPlayingOnlineQueue && MS.playingGroup === gName, curRef = MS.playlist[MS.currentIndex];
          const removedSongs = MS.playlist.filter((s) => (s.playlistName || '默认歌单') === gName);
          MS.playlist = MS.playlist.filter((s) => (s.playlistName || '默认歌单') !== gName);
          removedSongs.forEach((rs) => { if (rs && rs.localAudioKey) removeLocalAudioAsset(rs); });
          MS.customGroups = MS.customGroups.filter((g) => g !== gName); MS.collapsedGroups.delete(gName); syncCustomGroups();
          if (!wasPlaying && curRef) { const ni = MS.playlist.indexOf(curRef); if (ni >= 0) MS.currentIndex = ni; }
          else { MS.currentIndex = 0; MS.playingGroup = MS.playlist[0]?.playlistName || MS.customGroups[0] || '默认歌单'; if (!MS.playlist.length) { try { audio.pause(); audio.removeAttribute('src'); } catch (_) {} resetProgressUI(); } }
          saveMusicState(); renderPlaylistGroups(); updatePlayerUI(); toast(`已删除歌单「${gName}」`, 'info');
        }));
        box.querySelectorAll('[data-collect]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const s = MS.playlist[parseInt(b.getAttribute('data-collect'), 10)]; if (s) openCollectPicker(s); }));
        box.querySelectorAll('[data-sup]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveSongOrder(parseInt(b.getAttribute('data-sup'), 10), -1); }));
        box.querySelectorAll('[data-sdn]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveSongOrder(parseInt(b.getAttribute('data-sdn'), 10), 1); }));
        box.querySelectorAll('[data-aidx]').forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); const s = MS.playlist[parseInt(el.getAttribute('data-aidx'), 10)]; if (s) openArtistPageForSong(s); }));
        box.querySelectorAll('[data-sdel]').forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = parseInt(b.getAttribute('data-sdel'), 10), isDelCur = !MS.isPlayingOnlineQueue && idx === MS.currentIndex, curRef = MS.playlist[MS.currentIndex], wasPlaying = !audio.paused;
          const [removedSong] = MS.playlist.splice(idx, 1);
          if (removedSong && removedSong.localAudioKey) removeLocalAudioAsset(removedSong);
          if (!isDelCur && curRef) { const ni = MS.playlist.indexOf(curRef); if (ni >= 0) MS.currentIndex = ni; saveMusicState(); renderPlaylistGroups(); updatePlayerUI(); }
          else {
            const gq = getActivePlayingGroupIndices();
            if (gq.length) { MS.currentIndex = gq[0]; saveMusicState(); renderPlaylistGroups(); loadTrack(MS.currentIndex, wasPlaying); }
            else if (MS.playlist.length) { MS.currentIndex = 0; MS.playingGroup = MS.playlist[0].playlistName || '默认歌单'; saveMusicState(); renderPlaylistGroups(); loadTrack(0, wasPlaying); }
            else { MS.currentIndex = 0; try { audio.pause(); audio.removeAttribute('src'); } catch (_) {} resetProgressUI(); saveMusicState(); renderPlaylistGroups(); updatePlayerUI(); }
          }
          toast('已移除歌曲', 'info');
        }));
        box.querySelectorAll('.dlb-m-song-row').forEach((row) => row.addEventListener('click', (e) => {
          if (e.target.closest('.dlb-m-acts') || e.target.closest('.dlb-m-artist-link')) return;
          const idx = parseInt(row.getAttribute('data-idx'), 10);
          if (MS.playlist[idx]) MS.playingGroup = MS.playlist[idx].playlistName || '默认歌单';
          MS.consecutiveFailures = 0; loadTrack(idx, true);
        }));
      }

      mq('newPlBtn').addEventListener('click', () => {
        const inp = mq('newPlIn'), name = inp.value.trim();
        if (!name) { toast('请输入歌单名称', 'warning'); return; }
        if (!MS.customGroups.includes(name)) { MS.customGroups.push(name); MS.collapsedGroups.add(name); }
        MS.activeTargetGroup = name; inp.value = '';
        saveMusicState(); renderPlaylistGroups(); toast(`已创建歌单「${name}」`, 'success');
      });

      const localImportBtn = mq('localImportBtn');
      const localAudioIn = mq('localAudioIn');
      if (localImportBtn && localAudioIn) {
        localImportBtn.addEventListener('click', () => {
          localAudioIn.value = '';
          localAudioIn.click();
        });
        localAudioIn.addEventListener('change', async () => {
          const files = Array.from(localAudioIn.files || []).filter(Boolean);
          if (!files.length) return;
          let importedCount = 0;
          if (!MS.customGroups.includes(LOCAL_MUSIC_GROUP)) {
            MS.customGroups.unshift(LOCAL_MUSIC_GROUP);
          }
          MS.collapsedGroups.delete(LOCAL_MUSIC_GROUP);
          for (const file of files) {
            try {
              const baseName = String(file.name || '本地音频').replace(/\.[^.]+$/, '').trim() || '本地音频';
              let artist = '本地音频';
              let title = baseName;
              const dashIdx = baseName.indexOf(' - ');
              if (dashIdx > 0 && dashIdx < baseName.length - 3) {
                artist = baseName.slice(0, dashIdx).trim() || '本地音频';
                title = baseName.slice(dashIdx + 3).trim() || baseName;
              }
              const localId = `loc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
              const localAudioKey = `usb_local_audio_${localId}`;
              await IDB.set(localAudioKey, file);
              MS.playlist.push({
                id: localId,
                title,
                artist,
                source: 'local',
                apiType: 'local',
                isLocalFile: true,
                localAudioKey,
                localFileName: file.name,
                playlistName: LOCAL_MUSIC_GROUP,
                isCustom: true,
                cover: '',
                src: null,
              });
              importedCount++;
            } catch (_) {}
          }
          localAudioIn.value = '';
          if (importedCount > 0) {
            saveMusicState();
            renderPlaylistGroups();
            updatePlayerUI();
            toast(`已导入 ${importedCount} 首本地音乐至「${LOCAL_MUSIC_GROUP}」`, 'success');
          } else {
            toast('导入本地音乐失败，请检查音频格式或浏览器存储空间', 'warning');
          }
        });
      }

      mq('directUrlBtn').addEventListener('click', async () => {
        const inp = mq('directUrlIn'), raw = inp.value.trim(); if (!raw) return;
        inp.value = '';
        const targetGroup = MS.activeTargetGroup || '默认歌单';
        const bvM = raw.match(/BV[0-9A-Za-z]{10}/i), avM = !bvM && raw.match(/(?:^|\/|\b)av(\d{4,})/i), idM = !bvM && !avM && (raw.match(/^\d{5,}$/) || raw.match(/id=(\d+)/));
        if (bvM || avM) {
          let bvid = bvM ? bvM[0] : '', aid = avM ? avM[1] : '';
          const pM = raw.match(/[?&]p=(\d+)/i), pageNum = pM ? Math.max(1, parseInt(pM[1], 10) || 1) : 1;
          toast(`正在解析 B站 ${bvid || ('av' + aid)}…`, 'info');
          let title = `B站音频 ${bvid || ('av' + aid)}`, artist = 'B站UP主', cover = '', cid = '';
          const vd = (await bilibiliApiFetch(`${M_CFG.BILI_VIEW_API}?${bvM ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`}`, 6000))?.data;
          if (vd) {
            if (vd.bvid) bvid = vd.bvid; if (vd.aid) aid = String(vd.aid);
            const rootT = stripHtmlTags(vd.title || title), pages = Array.isArray(vd.pages) ? vd.pages : [], cp = pages[pageNum - 1] || pages[0];
            cid = String(cp?.cid || vd.cid || '');
            const pt = stripHtmlTags(cp?.part || '');
            title = pages.length > 1 && pt && pt !== rootT ? `${rootT} - ${pt}` : rootT;
            artist = stripHtmlTags(vd.owner?.name || artist); cover = normalizeMediaUrl(vd.pic || '');
          }
          MS.playlist.push({ title, artist, id: cid ? `${bvid || ('av' + aid)}_${cid}` : (bvid || `av${aid}`), bvid, aid, cid, biliPage: pageNum, source: 'bilibili', apiType: 'bilibili', cover, src: null, srcFetchedAt: 0, playlistName: targetGroup, isCustom: true });
          MS.playingGroup = targetGroup; saveMusicState(); renderPlaylistGroups(); MS.consecutiveFailures = 0; loadTrack(MS.playlist.length - 1, true);
          toast(`已添加 B站音频「${title}」`, 'success');
        } else if (idM) {
          const sid = idM[1] || idM[0];
          let title = `网易云单曲 #${sid}`, artist = '未知歌手', cover = '';
          try { const d = (await neteaseApiFetch(`/song/detail?ids=${sid}`, false))?.songs?.[0]; if (d) { title = d.name || title; artist = (d.ar || []).map((a) => a.name).join(' / ') || artist; cover = d.al?.picUrl || ''; } } catch (_) {}
          MS.playlist.push({ title, artist, id: sid, origNeteaseId: sid, source: 'netease', cover, src: null, playlistName: targetGroup, isCustom: true });
          MS.playingGroup = targetGroup; saveMusicState(); renderPlaylistGroups(); MS.consecutiveFailures = 0; loadTrack(MS.playlist.length - 1, true);
          toast(`已添加「${title}」`, 'success');
        } else if (/^https?:\/\//i.test(raw)) {
          const name = decodeURIComponent(raw.split('/').pop().split('?')[0]).replace(/\.[a-z0-9]{2,4}$/i, '') || '外部直链音频';
          MS.playlist.push({ title: name, artist: '直链音源', src: raw, cover: '', playlistName: targetGroup, isCustom: true });
          MS.playingGroup = targetGroup; saveMusicState(); renderPlaylistGroups(); MS.consecutiveFailures = 0; loadTrack(MS.playlist.length - 1, true);
          toast(`已添加直链音频至「${targetGroup}」`, 'success');
        } else toast('请输入有效的音频直链、网易云 ID 或 B站 BV号', 'warning');
      });

      mq('srcSwitch').querySelectorAll('.dlb-m-src-link').forEach((btn) => btn.addEventListener('click', () => {
        MS.searchSource = btn.getAttribute('data-src') || 'netease'; saveMusicState();
        mq('srcSwitch').querySelectorAll('.dlb-m-src-link').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-src') === MS.searchSource));
        if (mq('searchIn').value.trim()) executeSearch();
      }));

      async function executeSearch() {
        const kw = mq('searchIn').value.trim(); if (!kw) return;
        const box = mq('searchResults');
        box.innerHTML = `<div class="dlb-empty">正在检索「${escHtml(kw)}」…</div>`;
        const results = [], tasks = [];
        if (MS.searchSource === 'netease' || MS.searchSource === 'all') {
          tasks.push((async () => {
            const list = await searchNeteaseWithFallback(kw, MS.searchSource === 'all' ? 6 : 12);
            list.forEach((s) => results.push(s));
          })());
        }
        if (MS.searchSource === 'qq' || MS.searchSource === 'all') tasks.push((async () => { (await searchQQMusicOpenApi(kw, MS.searchSource === 'all' ? 6 : 12)).forEach((x) => results.push(x)); })());
        if (MS.searchSource === 'bilibili' || MS.searchSource === 'all') tasks.push((async () => { (await searchBilibiliAudio(kw, MS.searchSource === 'all' ? 6 : 15)).forEach((x) => results.push(x)); })());
        await Promise.allSettled(tasks);
        if (!results.length && MS.searchSource === 'netease') { (await searchQQMusicOpenApi(kw, 10)).forEach((x) => results.push(x)); if (results.length) toast('网易云超时，已自动展示 QQ 源结果', 'info'); }

        const seen = new Set(), unique = results.filter((r) => { const k = `${r.source}:${r.id}`; if (seen.has(k)) return false; seen.add(k); return true; });
        if (!unique.length) { box.innerHTML = `<div class="dlb-empty">未找到相关结果，可切换上方音源重试</div>`; return; }

        box.innerHTML = unique.slice(0, 20).map((it, i) => `
          <div class="dlb-m-song-row" data-ridx="${i}">
            <div class="dlb-m-song-info">
              <div class="dlb-m-song-title"><span>${escHtml(it.title)}</span></div>
              <div class="dlb-m-song-sub">[${escHtml(it.badge)}] <span class="dlb-m-artist-link" data-ra="${i}">${escHtml(it.artist)}</span>${it.durationText ? ` · ${escHtml(it.durationText)}` : ''}</div>
            </div>
            <div class="dlb-m-acts">
              <button type="button" class="dlb-m-icon-btn" data-rc="${i}" title="收藏至歌单">${M_ICONS.starSm}</button>
            </div>
          </div>
        `).join('');

        box.querySelectorAll('[data-rc]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const p = unique[parseInt(b.getAttribute('data-rc'), 10)]; if (p) openCollectPicker(p); }));
        box.querySelectorAll('[data-ra]').forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); const p = unique[parseInt(el.getAttribute('data-ra'), 10)]; if (p) openArtistPageForSong(p); }));
        box.querySelectorAll('.dlb-m-song-row').forEach((row) => row.addEventListener('click', (e) => {
          if (e.target.closest('[data-rc]') || e.target.closest('[data-ra]')) return;
          const p = unique[parseInt(row.getAttribute('data-ridx'), 10)]; if (!p) return;
          const g = MS.activeTargetGroup || '默认歌单';
          MS.playlist.push({ ...p, origNeteaseId: p.origNeteaseId || (p.source === 'netease' ? p.id : ''), src: null, srcFetchedAt: 0, playlistName: g, isCustom: true });
          MS.playingGroup = g; saveMusicState(); MS.consecutiveFailures = 0; loadTrack(MS.playlist.length - 1, true);
          toast(`已加入「${g}」并播放`, 'success');
        }));
      }
      mq('searchBtn').addEventListener('click', executeSearch);
      mq('searchIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') executeSearch(); });

      mq('cloudSwitch').querySelectorAll('.dlb-m-utab').forEach((b) => b.addEventListener('click', () => { MS.cloudMode = b.getAttribute('data-cm') || 'user'; renderCloudModeView(); }));

      function renderCloudModeView() {
        mq('cloudSwitch').querySelectorAll('.dlb-m-utab').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-cm') === MS.cloudMode));
        mq('uidRow').style.display = MS.cloudMode === 'user' ? 'flex' : 'none';
        if (MS.cloudMode === 'daily') loadDailyRecommendations();
        else if (MS.cloudMode === 'artists') loadSubscribedArtists(false);
        else loadCloudPlaylists(mq('uidIn').value.trim() || MS.userInfo?.userId);
      }

      mq('cloudRefreshBtn').addEventListener('click', () => {
        MS.onlinePlaylistTracksCache.clear(); MS.onlinePlaylistPagerCache.clear();
        if (MS.cloudMode === 'daily') loadDailyRecommendations();
        else if (MS.cloudMode === 'artists') { MS.subArtistsLoaded = false; loadSubscribedArtists(true); }
        else loadCloudPlaylists(mq('uidIn').value.trim() || MS.userInfo?.userId);
      });
      mq('uidFetchBtn').addEventListener('click', () => { const u = mq('uidIn').value.trim(); if (!u) { toast('请输入网易云 UID', 'warning'); return; } loadCloudPlaylists(u); });

      function refreshCloudPlayingIndicators() {
        const box = mq('cloudBody'); if (!box || MS.cloudMode === 'artists') return;
        const activeSong = getCurrentSong(), hdrs = [...box.querySelectorAll('.dlb-m-online-hdr')];
        let primaryQid = null;
        if (MS.isPlayingOnlineQueue && MS.onlineQueue?.id && hdrs.some((x) => x.getAttribute('data-qid') === String(MS.onlineQueue.id))) primaryQid = String(MS.onlineQueue.id);
        if (!primaryQid && activeSong) { for (const x of hdrs) { const q = x.getAttribute('data-qid'); if ((MS.onlinePlaylistTracksCache.get(q) || []).some((t) => isSameSong(t, activeSong))) { primaryQid = q; break; } } }
        const marked = new Set();
        box.querySelectorAll('.dlb-m-online-row').forEach((row) => {
          const q = row.getAttribute('data-qid'), si = parseInt(row.getAttribute('data-sidx'), 10), ts = MS.onlinePlaylistTracksCache.get(q) || [];
          let isCur = false;
          if (primaryQid && q === primaryQid && activeSong && !marked.has(q)) {
            isCur = (MS.isPlayingOnlineQueue && String(MS.onlineQueue?.id) === q) ? MS.onlineQueue?.currentIndex === si : isSameSong(ts[si], activeSong);
            if (isCur) marked.add(q);
          }
          row.classList.toggle('is-current', isCur);
          const slot = row.querySelector('.dlb-m-eq-slot'); if (slot) slot.innerHTML = isCur ? EQ_HTML : '';
        });
        hdrs.forEach((hdr) => { const slot = hdr.querySelector('.dlb-m-pl-eq-slot'); if (slot) slot.innerHTML = (primaryQid && hdr.getAttribute('data-qid') === primaryQid) ? EQ_HTML : ''; });
      }

      function getLocalDailyHistoryMap() { try { const r = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.DAILY_HISTORY) || '{}'); return r && typeof r === 'object' ? r : {}; } catch (_) { return {}; } }
      function getDeletedDailyDates() { try { const a = JSON.parse(win.localStorage.getItem(M_CFG.KEYS.DAILY_HISTORY_DELETED) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch (_) { return new Set(); } }
      function deleteLocalDailyHistory(dk) { if (!dk) return; try { const m = getLocalDailyHistoryMap(); if (dk in m) { delete m[dk]; win.localStorage.setItem(M_CFG.KEYS.DAILY_HISTORY, JSON.stringify(m)); } const d = getDeletedDailyDates(); d.add(String(dk)); win.localStorage.setItem(M_CFG.KEYS.DAILY_HISTORY_DELETED, JSON.stringify([...d].sort((a, b) => b.localeCompare(a)).slice(0, 30))); } catch (_) {} }
      function saveLocalDailyHistory(dk, tracks) { if (!dk || !Array.isArray(tracks) || !tracks.length) return; try { const m = getLocalDailyHistoryMap(); m[dk] = tracks.map((t) => ({ ...t, src: null, playlistName: `历史日推 · ${dk}` })); Object.keys(m).sort((a, b) => b.localeCompare(a)).slice(14).forEach((k) => delete m[k]); win.localStorage.setItem(M_CFG.KEYS.DAILY_HISTORY, JSON.stringify(m)); } catch (_) {} }

      const ONLINE_PL_PAGE_SIZE = 80;

      async function loadOnlineTracksPage(qId, rawId, plName, options = {}) {
        const append = Boolean(options.append);
        const totalHint = Number(options.totalCount) || 0;
        const existing = MS.onlinePlaylistTracksCache.get(qId) || [];

        if (!append && MS.onlinePlaylistTracksCache.has(qId)) {
          return { tracks: existing, pager: MS.onlinePlaylistPagerCache.get(qId) || { offset: existing.length, total: totalHint, hasMore: false, loading: false }, ok: true };
        }

        if (String(qId).startsWith('history_daily_')) {
          const ds = String(rawId || String(qId).replace('history_daily_', '')).trim();
          const saved = Array.isArray(getLocalDailyHistoryMap()[ds]) ? getLocalDailyHistoryMap()[ds] : [];
          let mapped = [];
          try { const res = await neteaseApiFetch(`/history/recommend/songs/detail?date=${encodeURIComponent(ds)}`, true); mapped = (res?.data?.songs || res?.data?.dailySongs || res?.songs || []).map((it) => ({ title: it.name || '未知歌曲', artist: (it.ar || []).map((a) => a.name).join(' / ') || '未知歌手', artistId: it.ar?.[0]?.id ? String(it.ar[0].id) : '', id: String(it.id), origNeteaseId: String(it.id), source: 'netease', apiType: 'netease', cover: it.al?.picUrl || '', src: null, playlistName: plName || `历史日推 · ${ds}` })); } catch (_) {}
          const fin = saved.length > mapped.length ? saved : mapped;
          const pager = { offset: fin.length, total: fin.length, hasMore: false, loading: false };
          if (fin.length) MS.onlinePlaylistTracksCache.set(qId, fin);
          MS.onlinePlaylistPagerCache.set(qId, pager);
          return { tracks: fin, pager, ok: true };
        }

        if (!rawId) {
          const pager = { offset: existing.length, total: existing.length, hasMore: false, loading: false };
          MS.onlinePlaylistPagerCache.set(qId, pager);
          return { tracks: existing, pager, ok: true };
        }

        const prevPager = MS.onlinePlaylistPagerCache.get(qId) || { offset: 0, total: totalHint, hasMore: true, loading: false };
        if (totalHint > 0 && !prevPager.total) prevPager.total = totalHint;
        if (prevPager.loading) return { tracks: existing, pager: prevPager, ok: true };

        const offset = append ? prevPager.offset : 0;
        prevPager.loading = true;
        MS.onlinePlaylistPagerCache.set(qId, prevPager);

        try {
          const res = await neteaseApiFetch(`/playlist/track/all?id=${encodeURIComponent(rawId)}&limit=${ONLINE_PL_PAGE_SIZE}&offset=${offset}`);
          const rawSongs = Array.isArray(res?.songs) ? res.songs : [];
          const mapped = rawSongs.map((it) => ({
            title: it.name || '未知歌曲',
            artist: (it.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
            artistId: it.ar?.[0]?.id ? String(it.ar[0].id) : '',
            id: String(it.id),
            origNeteaseId: String(it.id),
            source: 'netease',
            apiType: 'netease',
            cover: it.al?.picUrl || '',
            src: null,
            playlistName: plName,
          }));

          const merged = append ? existing.slice() : [];
          const seenIds = new Set(merged.map((t) => String(t.id || '')));
          for (const item of mapped) {
            if (!item.id || !seenIds.has(item.id)) {
              if (item.id) seenIds.add(item.id);
              merged.push(item);
            }
          }

          const nextOffset = offset + rawSongs.length;
          const total = prevPager.total || totalHint || 0;
          const hasMore = rawSongs.length >= ONLINE_PL_PAGE_SIZE && (total <= 0 || merged.length < total);
          const nextPager = { offset: nextOffset, total, hasMore, loading: false };

          if (merged.length) MS.onlinePlaylistTracksCache.set(qId, merged);
          MS.onlinePlaylistPagerCache.set(qId, nextPager);

          if (MS.isPlayingOnlineQueue && MS.onlineQueue && String(MS.onlineQueue.id) === String(qId)) {
            MS.onlineQueue.tracks = merged;
          }
          return { tracks: merged, pager: nextPager, ok: true };
        } catch (_) {
          prevPager.loading = false;
          MS.onlinePlaylistPagerCache.set(qId, prevPager);
          return { tracks: existing, pager: prevPager, ok: false };
        }
      }

      async function ensureOnlineTracksLoaded(qId, rawId, plName, totalCount = 0) {
        const res = await loadOnlineTracksPage(qId, rawId, plName, { append: false, totalCount });
        return res.tracks;
      }

      async function populateOnlineTracksDOM(qId, rawId, plName, totalCount = 0) {
        const box = pane.querySelector(`[data-osongs="${CSS.escape(qId)}"]`); if (!box) return;
        const scrollParent = box.closest('.dlb-m-view');
        const prevScrollTop = scrollParent ? scrollParent.scrollTop : 0;
        if (!MS.onlinePlaylistTracksCache.has(qId)) box.innerHTML = `<div style="padding:10px 6px;font-size:11px;color:var(--dlb-ink-muted);">正在展开「${escHtml(plName)}」…</div>`;
        const { tracks, pager } = await loadOnlineTracksPage(qId, rawId, plName, { append: false, totalCount });
        if (!tracks.length) { box.innerHTML = `<div style="padding:10px 6px;font-size:11px;color:var(--dlb-ink-muted);">未能读取到曲目</div>`; return; }
        const activeSong = getCurrentSong();
        const rowsHtml = tracks.map((s, si) => {
          const isCur = Boolean(activeSong && ((MS.isPlayingOnlineQueue && MS.onlineQueue?.id === qId && MS.onlineQueue?.currentIndex === si) || isSameSong(s, activeSong)));
          return `
            <div class="dlb-m-song-row dlb-m-online-row ${isCur ? 'is-current' : ''}" data-qid="${escHtml(qId)}" data-sidx="${si}">
              <div class="dlb-m-song-info">
                <div class="dlb-m-song-title"><span class="dlb-m-eq-slot">${isCur ? EQ_HTML : ''}</span><span>${String(si + 1).padStart(2, '0')}. ${escHtml(s.title)}</span></div>
                <div class="dlb-m-song-sub"><span class="dlb-m-artist-link" data-oa="${si}">${escHtml(s.artist || '未知歌手')}</span></div>
              </div>
              <button type="button" class="dlb-m-icon-btn" data-oc="${si}" title="收藏">${M_ICONS.starSm}</button>
            </div>
          `;
        }).join('');
        let footerHtml = '';
        if (pager && pager.hasMore) {
          const progressText = pager.total > 0 ? `已加载 ${tracks.length} / ${pager.total} 首` : `已加载 ${tracks.length} 首`;
          footerHtml = `<div style="display:flex;justify-content:center;padding:8px 0 4px;"><button type="button" class="dlb-btn is-sm" data-oloadmore="${escHtml(qId)}">加载更多（${progressText}）</button></div>`;
        } else if (tracks.length > ONLINE_PL_PAGE_SIZE) {
          footerHtml = `<div style="padding:8px 6px 4px;text-align:center;font-size:10.5px;color:var(--dlb-ink-muted);">已加载全部 ${tracks.length} 首歌曲</div>`;
        }
        box.innerHTML = rowsHtml + footerHtml;
        if (scrollParent && prevScrollTop > 0) scrollParent.scrollTop = prevScrollTop;
        box.querySelectorAll('[data-oa]').forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); const t = tracks[parseInt(el.getAttribute('data-oa'), 10)]; if (t) openArtistPageForSong(t); }));
        box.querySelectorAll('[data-oc]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const t = tracks[parseInt(b.getAttribute('data-oc'), 10)]; if (t) openCollectPicker(t); }));
        box.querySelectorAll('.dlb-m-online-row').forEach((row) => row.addEventListener('click', (e) => { if (!e.target.closest('[data-oc]') && !e.target.closest('[data-oa]')) playOnlineTrack(qId, plName, tracks, parseInt(row.getAttribute('data-sidx'), 10)); }));
        const moreBtn = box.querySelector('[data-oloadmore]');
        if (moreBtn) {
          moreBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (moreBtn.disabled) return;
            moreBtn.disabled = true;
            moreBtn.textContent = '正在加载更多…';
            const res = await loadOnlineTracksPage(qId, rawId, plName, { append: true, totalCount: pager?.total || totalCount });
            if (!res.ok) {
              toast('加载更多失败，请稍后重试', 'warning');
            }
            await populateOnlineTracksDOM(qId, rawId, plName, pager?.total || totalCount);
          });
        }
        refreshCloudPlayingIndicators();
      }

      function renderOnlinePlaylists(box, items, bannerHtml = '') {
        if (!items.length) { box.innerHTML = bannerHtml + `<div class="dlb-empty">暂无歌单数据</div>`; return; }
        box.innerHTML = bannerHtml + items.map((pl) => {
          const qId = String(pl.qId), isExp = MS.expandedOnlinePlaylists.has(qId);
          return `
            <div class="dlb-m-group">
              <div class="dlb-m-group-hdr dlb-m-online-hdr" data-qid="${escHtml(qId)}" data-plid="${escHtml(pl.rawId || '')}" data-plname="${escHtml(pl.name)}" data-plcount="${Number(pl.trackCount) || 0}">
                <div class="dlb-m-group-title-wrap">
                  <div class="dlb-m-group-title">
                    <span class="dlb-m-pl-eq-slot"></span>
                    <span class="dlb-m-group-name">${escHtml(pl.name)}</span>
                    ${pl.trackCount ? `<span class="dlb-m-group-cnt">(${pl.trackCount})</span>` : ''}
                  </div>
                  ${pl.sub ? `<div class="dlb-m-group-sub">${escHtml(pl.sub)}</div>` : ''}
                </div>
                <div class="dlb-m-acts">
                  ${pl.deletableHistoryDate ? `<button type="button" class="dlb-m-icon-btn" data-delhist="${escHtml(pl.deletableHistoryDate)}" data-hqid="${escHtml(qId)}" title="删除历史日推">${ICONS.trash}</button>` : ''}
                  <button type="button" class="dlb-m-icon-btn" data-impq="${escHtml(qId)}" data-impid="${escHtml(pl.rawId || '')}" data-impname="${escHtml(pl.name)}" data-impcount="${Number(pl.trackCount) || 0}" title="导入已加载曲目至本地">${ICONS.download}</button>
                </div>
              </div>
              <div class="dlb-m-group-body ${isExp ? '' : 'is-collapsed'}" data-osongs="${escHtml(qId)}"></div>
            </div>
          `;
        }).join('');
        items.forEach((pl) => { if (MS.expandedOnlinePlaylists.has(String(pl.qId))) populateOnlineTracksDOM(String(pl.qId), pl.rawId, pl.name, pl.trackCount || 0); });
        box.querySelectorAll('[data-delhist]').forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation(); deleteLocalDailyHistory(b.getAttribute('data-delhist'));
          const hqid = b.getAttribute('data-hqid');
          MS.onlinePlaylistTracksCache.delete(hqid); MS.onlinePlaylistPagerCache.delete(hqid); MS.expandedOnlinePlaylists.delete(hqid);
          toast('已删除历史日推', 'info'); loadDailyRecommendations();
        }));
        box.querySelectorAll('.dlb-m-online-hdr').forEach((hdr) => hdr.addEventListener('click', async (e) => {
          if (e.target.closest('.dlb-m-acts')) return;
          const qId = hdr.getAttribute('data-qid'), body = hdr.nextElementSibling;
          const totalCount = parseInt(hdr.getAttribute('data-plcount') || '0', 10) || 0;
          if (MS.expandedOnlinePlaylists.has(qId)) { MS.expandedOnlinePlaylists.delete(qId); body?.classList.add('is-collapsed'); }
          else { MS.expandedOnlinePlaylists.add(qId); body?.classList.remove('is-collapsed'); await populateOnlineTracksDOM(qId, hdr.getAttribute('data-plid'), hdr.getAttribute('data-plname'), totalCount); }
        }));
        box.querySelectorAll('[data-impq]').forEach((b) => b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const qId = b.getAttribute('data-impq'), pname = b.getAttribute('data-impname') || '云端歌单';
          const totalCount = parseInt(b.getAttribute('data-impcount') || '0', 10) || 0;
          toast(`正在导入「${pname}」…`, 'info');
          const tracks = await ensureOnlineTracksLoaded(qId, b.getAttribute('data-impid'), pname, totalCount);
          if (!tracks.length) { toast('该歌单为空或受权限保护', 'warning'); return; }
          if (!MS.customGroups.includes(pname)) { MS.customGroups.push(pname); MS.collapsedGroups.add(pname); }
          const curRef = MS.playlist[MS.currentIndex];
          MS.playlist = MS.playlist.filter((s) => s.playlistName !== pname);
          tracks.forEach((t) => MS.playlist.push({ ...t, playlistName: pname, isCustom: true }));
          if (curRef) { const ni = MS.playlist.indexOf(curRef); if (ni >= 0) MS.currentIndex = ni; }
          saveMusicState();
          const pager = MS.onlinePlaylistPagerCache.get(qId);
          toast(pager?.hasMore ? `已导入当前已加载的 ${tracks.length} 首歌曲至「${pname}」` : `已导入 ${tracks.length} 首歌曲至「${pname}」`, 'success');
        }));
        refreshCloudPlayingIndicators();
      }

      async function loadCloudPlaylists(uid) {
        const box = mq('cloudBody'); if (!box) return;
        if (!uid) { box.innerHTML = `<div class="dlb-empty">点击左上角「登录网易云」、输入 UID，或切换到「每日推荐」直接听歌</div>`; return; }
        box.innerHTML = `<div class="dlb-empty">正在读取 UID ${escHtml(uid)} 的云端歌单…</div>`;
        try {
          const playlists = (await neteaseApiFetch(`/user/playlist?uid=${uid}`))?.playlist || [];
          if (MS.userInfo && String(uid) === String(MS.userInfo.userId)) MS.userCloudPlaylistsCache = playlists;
          renderOnlinePlaylists(box, playlists.map((pl) => ({ qId: `user_pl_${pl.id}`, rawId: String(pl.id), name: pl.name, trackCount: pl.trackCount || 0, sub: `${pl.trackCount || 0} 首 · 点击展开在线听歌` })));
        } catch (_) { box.innerHTML = `<div class="dlb-empty">获取云歌单超时，请稍后重试</div>`; }
      }

      async function loadDailyRecommendations() {
        const box = mq('cloudBody'); if (!box) return;
        box.innerHTML = `<div class="dlb-empty">正在获取网易云每日推荐…</div>`;
        let dailySongs = [], historyDates = []; const items = [];
        if (MS.userCookie) {
          try {
            const [sRes, hRes, rRes] = await Promise.allSettled([neteaseApiFetch('/recommend/songs', true), neteaseApiFetch('/history/recommend/songs', true), neteaseApiFetch('/recommend/resource', true)]);
            if (sRes.status === 'fulfilled' && Array.isArray(sRes.value?.data?.dailySongs)) dailySongs = sRes.value.data.dailySongs;
            if (hRes.status === 'fulfilled') historyDates = hRes.value?.data?.dates || hRes.value?.dates || [];
            if (rRes.status === 'fulfilled' && Array.isArray(rRes.value?.recommend)) rRes.value.recommend.forEach((p) => items.push({ qId: `daily_pl_${p.id}`, rawId: String(p.id), name: p.name, trackCount: p.trackCount || 0, sub: p.copywriter || '猜你喜欢' }));
          } catch (_) {}
        }
        if (items.length < 5) {
          try { ((await neteaseApiFetch('/personalized?limit=10', false))?.result || []).forEach((p) => { if (!items.some((x) => String(x.rawId) === String(p.id))) items.push({ qId: `daily_pl_${p.id}`, rawId: String(p.id), name: p.name, trackCount: p.trackCount || 0, sub: '网易云精选推荐' }); }); } catch (_) {}
        }
        const localMap = getLocalDailyHistoryMap(), dt = new Date(), todayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`, delDates = getDeletedDailyDates();
        if (dailySongs.length) {
          const mapped = dailySongs.map((it) => ({ title: it.name || '未知歌曲', artist: (it.ar || []).map((a) => a.name).join(' / ') || '未知歌手', artistId: it.ar?.[0]?.id ? String(it.ar[0].id) : '', id: String(it.id), origNeteaseId: String(it.id), source: 'netease', apiType: 'netease', cover: it.al?.picUrl || '', src: null, playlistName: '今日每日推荐歌曲' }));
          MS.onlinePlaylistTracksCache.set('daily_songs_today', mapped); saveLocalDailyHistory(todayKey, mapped);
          const hist = [...new Set([...historyDates, ...Object.keys(localMap).filter((d) => d !== todayKey)])].filter((d) => !delDates.has(String(d))).sort((a, b) => b.localeCompare(a)).slice(0, 14);
          items.unshift(...hist.map((d) => ({ qId: `history_daily_${d}`, rawId: String(d), deletableHistoryDate: String(d), name: `历史日推 · ${d}`, trackCount: Array.isArray(localMap[d]) ? localMap[d].length : 0, sub: Array.isArray(localMap[d]) ? `已本地留存 ${localMap[d].length} 首` : '历史每日推荐' })));
          items.unshift({ qId: 'daily_songs_today', rawId: '', name: '今日每日推荐歌曲', trackCount: mapped.length, sub: '每日 6:00 更新 · 点击展开收听' });
        }
        renderOnlinePlaylists(box, items, !MS.userCookie ? `<div class="dlb-notice" style="margin-bottom:6px;">点击左上角「登录网易云」可解锁专属今日日推与历史日推。</div>` : '');
      }

      async function ensureSubArtistsLoaded(force = false) {
        if (!MS.userCookie) { MS.subArtistsCache = []; MS.subArtistIds = new Set(); MS.subArtistsLoaded = false; return []; }
        if (MS.subArtistsLoaded && !force) return MS.subArtistsCache;
        try { const res = await neteaseApiFetch('/artist/sublist?limit=100', true); MS.subArtistsCache = Array.isArray(res?.data) ? res.data : []; MS.subArtistIds = new Set(MS.subArtistsCache.map((a) => String(a.id))); MS.subArtistsLoaded = true; } catch (_) {}
        return MS.subArtistsCache;
      }

      async function toggleSubscribeArtist(id, name) {
        if (!id) return;
        if (!MS.userCookie) { toast('请先点击左上角登录网易云账号', 'warning'); return; }
        const idStr = String(id), tVal = MS.subArtistIds.has(idStr) ? 0 : 1;
        try {
          const res = await neteaseApiFetch(`/artist/sub?id=${encodeURIComponent(idStr)}&t=${tVal}`, true);
          if ((res?.code || res?.body?.code) === 200) {
            if (tVal === 1) { MS.subArtistIds.add(idStr); if (!MS.subArtistsCache.some((a) => String(a.id) === idStr)) MS.subArtistsCache.unshift({ id: idStr, name: name || '歌手', musicSize: 0 }); toast(`已收藏歌手「${name}」`, 'success'); }
            else { MS.subArtistIds.delete(idStr); MS.subArtistsCache = MS.subArtistsCache.filter((a) => String(a.id) !== idStr); toast(`已取消收藏「${name}」`, 'info'); }
            updateArtistSubBtn(); if (MS.view === 'cloud' && MS.cloudMode === 'artists') renderSubscribedArtistsDOM();
          } else toast('操作失败', 'warning');
        } catch (_) { toast('同步失败', 'warning'); }
      }

      function updateArtistSubBtn() { const b = mq('artistSubBtn'), cur = MS.currentArtistView; if (!b || !cur) return; const isS = MS.subArtistIds.has(String(cur.id)); b.textContent = isS ? '已收藏' : '收藏'; b.classList.toggle('is-primary', isS); }

      function renderSubscribedArtistsDOM() {
        const box = mq('cloudBody'); if (!box) return;
        if (!MS.subArtistsCache.length) { box.innerHTML = `<div class="dlb-empty">暂无收藏歌手 · 点击歌曲歌手名即可进入歌手页收藏</div>`; return; }
        box.innerHTML = MS.subArtistsCache.map((ar) => `<div class="dlb-m-song-row" data-subaid="${escHtml(ar.id)}" data-subaname="${escHtml(ar.name || '未知歌手')}"><div class="dlb-m-song-info"><div class="dlb-m-song-title"><span>${escHtml(ar.name || '未知歌手')}</span></div><div class="dlb-m-song-sub">${ar.musicSize ? `${ar.musicSize} 首单曲` : '点击查看全部歌曲'}${ar.albumSize ? ` · ${ar.albumSize} 张专辑` : ''}</div></div><button type="button" class="dlb-btn is-sm" data-unsub="${escHtml(ar.id)}" data-unsubname="${escHtml(ar.name || '')}">已收藏</button></div>`).join('');
        box.querySelectorAll('[data-unsub]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toggleSubscribeArtist(b.getAttribute('data-unsub'), b.getAttribute('data-unsubname')); }));
        box.querySelectorAll('[data-subaid]').forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('[data-unsub]')) openArtistPageById(r.getAttribute('data-subaid'), r.getAttribute('data-subaname')); }));
      }

      async function loadSubscribedArtists(force) {
        const box = mq('cloudBody'); if (!box) return;
        if (!MS.userCookie) { box.innerHTML = `<div class="dlb-empty">点击左上角「登录网易云」以同步收藏歌手</div>`; return; }
        box.innerHTML = `<div class="dlb-empty">正在读取收藏歌手…</div>`;
        await ensureSubArtistsLoaded(force); renderSubscribedArtistsDOM();
      }

      async function resolveArtistInfoFromSong(song) {
        if (!song) return null;
        if (song.artistId && /^\d+$/.test(String(song.artistId))) return { id: String(song.artistId), name: (song.artists?.[0]?.name || String(song.artist || '').split(/\s*[/、,&]\s*/)[0] || '未知歌手').trim() };
        const netId = song.origNeteaseId || ((song.source === 'netease' || !song.source) && /^\d+$/.test(String(song.id || '')) ? String(song.id) : '');
        if (netId) { try { const ar0 = (await neteaseApiFetch(`/song/detail?ids=${netId}`, false))?.songs?.[0]?.ar?.[0]; if (ar0?.id) { song.artistId = String(ar0.id); return { id: String(ar0.id), name: ar0.name || song.artist }; } } catch (_) {} }
        const primary = String(song.artist || '').split(/\s*[/、,&]\s*/)[0].trim();
        if (!primary || ['未知歌手', '直链音源', 'Music'].includes(primary)) return null;
        try { const ar0 = (await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(primary)}&type=100&limit=3`, false))?.result?.artists?.[0]; if (ar0?.id) return { id: String(ar0.id), name: ar0.name || primary }; } catch (_) {}
        return null;
      }

      async function openArtistPageForSong(song) {
        const primary = String(song?.artist || '').split(/\s*[/、,&]\s*/)[0].trim();
        if (!primary || ['未知歌手', '直链音源', 'Music'].includes(primary)) { toast('该曲目暂无歌手信息', 'info'); return; }
        setView('artist'); mq('artistTitle').textContent = primary;
        mq('artistBody').innerHTML = `<div class="dlb-empty">正在匹配歌手「${escHtml(primary)}」…</div>`;
        const info = await resolveArtistInfoFromSong(song);
        if (!info?.id) { mq('artistBody').innerHTML = `<div class="dlb-empty">未在网易云找到歌手「${escHtml(primary)}」</div>`; return; }
        await openArtistPageById(info.id, info.name);
      }

      async function openArtistPageById(id, name, order = 'hot') {
        setView('artist');
        MS.currentArtistView = { id: String(id), name: name || '歌手', order: order === 'time' ? 'time' : 'hot', offset: 0, more: false, tracks: [] };
        mq('artistTitle').textContent = MS.currentArtistView.name;
        pane.querySelectorAll('[data-aorder]').forEach((b) => b.classList.toggle('is-primary', b.getAttribute('data-aorder') === MS.currentArtistView.order));
        updateArtistSubBtn();
        if (MS.userCookie && !MS.subArtistsLoaded) ensureSubArtistsLoaded(false).then(updateArtistSubBtn);
        await fetchArtistSongsPage(false);
      }

      function renderArtistSongsDOM() {
        const body = mq('artistBody'), cur = MS.currentArtistView; if (!body || !cur) return;
        if (!cur.tracks.length) { body.innerHTML = `<div class="dlb-empty">暂未读取到歌曲</div>`; return; }
        const activeSong = getCurrentSong(), qId = `artist_${cur.id}_${cur.order}`;
        body.innerHTML = cur.tracks.map((s, i) => {
          const isCur = Boolean(activeSong && ((MS.isPlayingOnlineQueue && MS.onlineQueue?.id === qId && MS.onlineQueue?.currentIndex === i) || isSameSong(s, activeSong)));
          return `<div class="dlb-m-song-row ${isCur ? 'is-current' : ''}" data-asidx="${i}"><div class="dlb-m-song-info"><div class="dlb-m-song-title">${isCur ? EQ_HTML : ''}<span>${String(i + 1).padStart(2, '0')}. ${escHtml(s.title)}</span></div><div class="dlb-m-song-sub">${escHtml(s.albumName ? `《${s.albumName}》` : (s.artist || cur.name))}</div></div><button type="button" class="dlb-m-icon-btn" data-asc="${i}" title="收藏">${M_ICONS.starSm}</button></div>`;
        }).join('') + (cur.more ? `<button type="button" class="dlb-btn" data-m="artistMoreBtn" style="align-self:center;margin-top:6px;">加载更多歌曲…</button>` : '');
        body.querySelectorAll('[data-asc]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const t = cur.tracks[parseInt(b.getAttribute('data-asc'), 10)]; if (t) openCollectPicker(t); }));
        body.querySelectorAll('[data-asidx]').forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('[data-asc]')) { playOnlineTrack(qId, `${cur.name} · 全部歌曲`, cur.tracks, parseInt(r.getAttribute('data-asidx'), 10)); win.setTimeout(renderArtistSongsDOM, 40); } }));
        const mb = body.querySelector('[data-m="artistMoreBtn"]'); if (mb) mb.addEventListener('click', () => fetchArtistSongsPage(true));
      }

      async function fetchArtistSongsPage(append = false) {
        const cur = MS.currentArtistView, body = mq('artistBody'); if (!cur || !body) return;
        const offset = append ? cur.offset : 0;
        if (!append) body.innerHTML = `<div class="dlb-empty">正在加载「${escHtml(cur.name)}」的歌曲…</div>`;
        try {
          const res = await neteaseApiFetch(`/artist/songs?id=${encodeURIComponent(cur.id)}&order=${cur.order}&limit=50&offset=${offset}`, false);
          if (!MS.currentArtistView || MS.currentArtistView.id !== cur.id || MS.currentArtistView.order !== cur.order) return;
          const mapped = (res?.songs || []).map((it) => ({ title: it.name || '未知歌曲', artist: (it.ar || []).map((a) => a.name).join(' / ') || cur.name, artistId: cur.id, albumName: it.al?.name || '', id: String(it.id), origNeteaseId: String(it.id), source: 'netease', apiType: 'netease', cover: it.al?.picUrl || '', src: null, playlistName: `${cur.name} · 全部歌曲` }));
          cur.tracks = append ? cur.tracks.concat(mapped) : mapped;
          cur.offset = offset + mapped.length; cur.more = Boolean(res?.more) && mapped.length > 0;
          renderArtistSongsDOM();
        } catch (_) { if (!append) body.innerHTML = `<div class="dlb-empty">读取歌手歌曲超时</div>`; else toast('加载更多失败', 'warning'); }
      }
      pane.querySelectorAll('[data-aorder]').forEach((b) => b.addEventListener('click', () => { if (MS.currentArtistView && MS.currentArtistView.order !== b.getAttribute('data-aorder')) openArtistPageById(MS.currentArtistView.id, MS.currentArtistView.name, b.getAttribute('data-aorder')); }));
      mq('artistSubBtn').addEventListener('click', () => { if (MS.currentArtistView) toggleSubscribeArtist(MS.currentArtistView.id, MS.currentArtistView.name); });
      mq('artistCloseBtn').addEventListener('click', () => setView(MS.prevMainView || 'now'));

      async function openSourceSwitcher() {
        const body = mq('srcBody'), song = getCurrentSong();
        if (!song) { body.innerHTML = `<div class="dlb-empty">当前尚未选择曲目</div>`; return; }
        const sToken = ++MS.sourceSearchToken, kw = cleanMusicSearchKw(song) || String(song.title || '').trim();
        body.innerHTML = `<div class="dlb-empty">正在跨渠道检索「${escHtml(song.title)}」…</div>`;
        const locC = [], netC = [], othC = [];
        if (song.localAudioKey) {
          locC.push({
            title: song.title,
            artist: song.artist || '本地音频',
            album: song.localFileName ? `本地原文件 · ${song.localFileName}` : '本地导入原文件',
            id: song.id || song.localAudioKey,
            source: 'local',
            apiType: 'local',
            isLocalFile: true,
            localAudioKey: song.localAudioKey,
            cover: song.cover || '',
            badge: '本地原文件',
          });
        }
        const origId = song.origNeteaseId || (!isLocalAudioSong(song) && (song.source === 'netease' || !song.source) && song.id ? String(song.id) : '');
        if (origId) netC.push({ title: song.title, artist: song.artist || '未知歌手', album: '当前绑定网易云原版', id: origId, source: 'netease', apiType: 'netease', cover: song.cover || '', badge: '网易云原版' });
        await Promise.allSettled([
          (async () => { (await searchNeteaseWithFallback(kw, 6)).forEach((s) => { if (!netC.some((x) => x.id === s.id)) netC.push(s); }); })(),
          (async () => { (await searchQQMusicOpenApi(kw, 5)).forEach((x) => othC.push({ ...x, album: 'QQ音乐渠道', badge: 'QQ音源' })); })(),
          (async () => { (await searchBilibiliAudio(kw, 4)).forEach((x) => othC.push({ ...x, album: x.durationText ? `B站纯音频 · ${x.durationText}` : 'B站纯音频', badge: x.badge || 'B站音频' })); })(),
          (async () => { const gd = await fetchGdJson(`types=search&count=4&source=netease&name=${encodeURIComponent(kw)}`, 4500); if (Array.isArray(gd)) gd.forEach((it) => othC.push({ title: it.name, artist: Array.isArray(it.artist) ? it.artist.join(' / ') : (it.artist || '未知歌手'), album: it.album ? `《${it.album}》` : 'GD渠道', id: String(it.id), source: 'netease', apiType: 'gd', cover: '', badge: 'GD渠道' })); })(),
          (async () => { const vk = await fetchJSON(`${M_CFG.API_VKEYS}/tencent?word=${encodeURIComponent(kw)}`, 4500); (vk?.data || []).slice(0, 4).forEach((it) => othC.push({ title: it.song, artist: it.singer || '未知歌手', album: it.album ? `《${it.album}》` : 'Vkeys渠道', id: String(it.id), source: 'tencent', apiType: 'vkeys', cover: it.cover || '', badge: 'Vkeys' })); })(),
        ]);
        if (sToken !== MS.sourceSearchToken) return;
        const renderL = (arr, cls) => arr.length ? arr.map((c, i) => `<div class="dlb-m-song-row ${cls}" data-ci="${i}"><div class="dlb-m-song-info"><div class="dlb-m-song-title"><span>[${escHtml(c.badge)}] ${escHtml(c.title)} — ${escHtml(c.artist)}</span></div><div class="dlb-m-song-sub">${escHtml(c.album || '')}</div></div></div>`).join('') : `<div style="padding:10px 4px;font-size:11px;color:var(--dlb-ink-muted);">暂无候选版本</div>`;
        const locSecHtml = locC.length ? `<div class="dlb-m-sec-hdr">本地音频原文件</div>${renderL(locC, 'dlb-m-clocsrc')}<div class="dlb-m-sec-hdr" style="margin-top:6px;">网易云曲库</div>` : `<div class="dlb-m-sec-hdr">网易云曲库</div>`;
        body.innerHTML = `${locSecHtml}${renderL(netC, 'dlb-m-cnet')}<div class="dlb-m-sec-hdr" style="margin-top:6px;">跨平台音源 (QQ / B站 / GD / Vkeys)</div>${renderL(othC, 'dlb-m-coth')}`;
        const applyCand = (c) => {
          const cur = getCurrentSong(); if (!cur || !c) return;
          if (c.isLocalFile) {
            cur.isLocalFile = true;
            cur.source = 'local';
            cur.apiType = 'local';
            cur.src = null;
            cur.backupUrls = [];
            saveMusicState(); updatePlayerUI(); toast(`已切回 [本地原文件] ${cur.title}`, 'success');
            setView(MS.prevMainView || 'now'); loadSongObject(cur, true, { forceCurrentSource: true });
            return;
          }
          cur.isLocalFile = false;
          cur.origNeteaseId = c.source === 'netease' && c.id ? String(c.id) : '';
          if (c.title) cur.title = c.title; if (c.artist) cur.artist = c.artist;
          Object.assign(cur, { id: c.id, qqMid: c.qqMid || '', qqKey: c.qqKey || '', qqPicId: c.qqPicId || '', qqLyricId: c.qqLyricId || '', vkId: c.vkId || '', bvid: c.bvid || '', aid: c.aid || '', auSid: c.auSid || '', cid: c.cid || '', biliPage: c.biliPage || 1, vmyMsg: c.vmyMsg || '', vmyN: c.vmyN || 0, directPlayUrl: c.directPlayUrl || '', srcFetchedAt: 0, source: c.source, apiType: c.apiType, src: null, backupUrls: [], lrcTextRaw: '' });
          if (c.cover) cur.cover = c.cover;
          MS.lyrics = []; MS.currentLyricIdx = -1;
          saveMusicState(); updatePlayerUI(); toast(`已切换为 [${c.badge}] ${cur.title}`, 'success');
          setView(MS.prevMainView || 'now'); loadSongObject(cur, true, { forceCurrentSource: true });
        };
        body.querySelectorAll('.dlb-m-clocsrc').forEach((r) => r.addEventListener('click', () => applyCand(locC[parseInt(r.getAttribute('data-ci'), 10)])));
        body.querySelectorAll('.dlb-m-cnet').forEach((r) => r.addEventListener('click', () => applyCand(netC[parseInt(r.getAttribute('data-ci'), 10)])));
        body.querySelectorAll('.dlb-m-coth').forEach((r) => r.addEventListener('click', () => applyCand(othC[parseInt(r.getAttribute('data-ci'), 10)])));
      }
      mq('srcRefreshBtn').addEventListener('click', openSourceSwitcher);
      mq('srcCloseBtn').addEventListener('click', () => setView(MS.prevMainView || 'now'));

      async function openCollectPicker(song) {
        if (!song) { toast('当前没有可收藏的歌曲', 'info'); return; }
        setView('collect'); mq('collectTitle').textContent = `收藏「${song.title}」`;
        const body = mq('collectBody'); syncCustomGroups();
        const localHtml = MS.customGroups.map((g) => `<div class="dlb-m-song-row dlb-m-cloc" data-g="${escHtml(g)}"><div class="dlb-m-song-info"><div class="dlb-m-song-title"><span>${escHtml(g)}</span></div></div><span class="dlb-m-group-cnt">${MS.playlist.filter((s) => (s.playlistName || '默认歌单') === g).length} 首 · 加入</span></div>`).join('');
        body.innerHTML = `<div class="dlb-m-sec-hdr">网易云 APP 云端歌单</div><div data-m="colNetBox"><div style="padding:10px 4px;font-size:11px;color:var(--dlb-ink-muted);">${MS.userCookie && MS.userInfo?.userId ? '正在读取云歌单…' : '点击左上角登录网易云后即可同步收藏至 APP 歌单'}</div></div><div class="dlb-m-sec-hdr" style="margin-top:6px;">本地播放器歌单</div><div>${localHtml}</div>`;
        body.querySelectorAll('.dlb-m-cloc').forEach((row) => row.addEventListener('click', () => {
          const g = row.getAttribute('data-g') || '默认歌单', key = getSongKey(song);
          MS.favorites.add(key);
          const exists = MS.playlist.some((s) => (s.playlistName || '默认歌单') === g && getSongKey(s) === key);
          if (!exists) MS.playlist.push({ ...song, playlistName: g, isCustom: true });
          saveMusicState(); updatePlayerUI(); setView(MS.prevMainView || 'now');
          toast(exists ? `已在「${g}」中` : `已收藏至本地「${g}」`, 'success');
        }));
        if (MS.userCookie && MS.userInfo?.userId) {
          const netBox = body.querySelector('[data-m="colNetBox"]');
          try {
            if (!MS.userCloudPlaylistsCache.length) MS.userCloudPlaylistsCache = (await neteaseApiFetch(`/user/playlist?uid=${MS.userInfo.userId}`))?.playlist || [];
            const mine = MS.userCloudPlaylistsCache.filter((p) => String(p.userId) === String(MS.userInfo.userId) || p.specialType === 5);
            const lists = mine.length ? mine : MS.userCloudPlaylistsCache;
            if (!lists.length) { netBox.innerHTML = `<div style="padding:10px 4px;font-size:11px;color:var(--dlb-ink-muted);">未读取到云歌单</div>`; return; }
            netBox.innerHTML = lists.map((pl) => `<div class="dlb-m-song-row dlb-m-cnetpl" data-pid="${escHtml(pl.id)}" data-pname="${escHtml(pl.name)}" data-sp="${pl.specialType || 0}"><div class="dlb-m-song-info"><div class="dlb-m-song-title"><span>${escHtml(pl.name)}</span></div></div><span class="dlb-m-group-cnt">${pl.trackCount || 0} 首 · 收藏</span></div>`).join('');
            netBox.querySelectorAll('.dlb-m-cnetpl').forEach((row) => row.addEventListener('click', async () => {
              const pid = row.getAttribute('data-pid'), pname = row.getAttribute('data-pname'), isLike = row.getAttribute('data-sp') === '5';
              let netId = song.origNeteaseId || ((song.source === 'netease' || !song.source) && /^\d+$/.test(String(song.id || '')) ? String(song.id) : '');
              if (!netId) { try { netId = String((await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(`${song.title} ${song.artist || ''}`)}&limit=1`, false))?.result?.songs?.[0]?.id || ''); } catch (_) {} }
              if (!netId) { toast('未匹配到网易云 ID，建议收藏至本地歌单', 'warning'); return; }
              try {
                const res = await neteaseApiFetch(`/playlist/tracks?op=add&pid=${pid}&tracks=${netId}`, true);
                if (isLike) { try { await neteaseApiFetch(`/like?id=${netId}&like=true`, true); } catch (_) {} }
                const code = res?.body?.code || res?.code;
                if (code === 200 || res?.status === 200) { MS.favorites.add(getSongKey(song)); saveMusicState(); updatePlayerUI(); toast(`已收藏至网易云「${pname}」`, 'success'); }
                else if (code === 502) toast(`歌曲已在「${pname}」中`, 'info');
                else toast(res?.body?.message || '已发送收藏请求', 'info');
                setView(MS.prevMainView || 'now');
              } catch (_) { toast('同步至网易云失败', 'warning'); }
            }));
          } catch (_) { netBox.innerHTML = `<div style="padding:10px 4px;font-size:11px;color:var(--dlb-ink-muted);">读取云歌单失败</div>`; }
        }
      }
      mq('collectCloseBtn').addEventListener('click', () => setView(MS.prevMainView || 'now'));

      function exportMusicBackup() {
        downloadJsonFile({ format: 'st-apple-music-island-backup', version: 1, exportedAt: new Date().toISOString(), playlist: MS.playlist, customGroups: MS.customGroups, favorites: [...MS.favorites], playMode: MS.playMode, searchSource: MS.searchSource, playingGroup: MS.playingGroup }, `侧边栏音乐歌单备份_${new Date().toISOString().slice(0, 10)}.json`);
        toast(`已导出 ${MS.playlist.length} 首歌曲备份（不含登录信息）`, 'success');
      }

      function importMusicBackup(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const p = JSON.parse(String(reader.result || '{}'));
            if (!p || (!Array.isArray(p.playlist) && !Array.isArray(p.customGroups))) throw new Error('BAD');
            if (Array.isArray(p.playlist) && p.playlist.length) MS.playlist = p.playlist.filter((x) => x && typeof x === 'object' && (x.title || x.id || x.src));
            if (Array.isArray(p.customGroups) && p.customGroups.length) MS.customGroups = p.customGroups.filter((g) => typeof g === 'string' && g.trim());
            syncCustomGroups(); MS.collapsedGroups.clear(); MS.customGroups.forEach((g) => MS.collapsedGroups.add(g));
            if (Array.isArray(p.favorites)) MS.favorites = new Set(p.favorites.filter((x) => typeof x === 'string'));
            if (['all', 'one', 'shuffle'].includes(p.playMode)) MS.playMode = p.playMode;
            if (['netease', 'qq', 'bilibili', 'all'].includes(p.searchSource)) MS.searchSource = p.searchSource;
            MS.playingGroup = MS.customGroups.includes(p.playingGroup) ? p.playingGroup : (MS.playlist[0]?.playlistName || '默认歌单');
            MS.currentIndex = Math.min(MS.currentIndex, Math.max(0, MS.playlist.length - 1));
            saveMusicState(); updatePlayerUI(); toast(`导入成功：已恢复 ${MS.playlist.length} 首歌曲`, 'success');
          } catch (_) { toast('导入失败：请选择有效的音乐备份 JSON', 'warning'); }
        };
        reader.readAsText(file, 'utf-8');
      }
      mq('backupFileIn').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) importMusicBackup(f); e.target.value = ''; });

      async function fetchNeteaseProfile() {
        try {
          const acc = await neteaseApiFetch('/user/account'), uid = acc?.account?.id || acc?.profile?.userId;
          if (uid) {
            const det = await neteaseApiFetch(`/user/detail?uid=${uid}`);
            MS.userInfo = { userId: uid, nickname: det?.profile?.nickname || acc?.profile?.nickname || '网易云用户', avatarUrl: det?.profile?.avatarUrl || acc?.profile?.avatarUrl || '' };
            win.localStorage.setItem(M_CFG.KEYS.USER, JSON.stringify(MS.userInfo));
          }
        } catch (_) {}
      }

      async function completeLogin(cookieStr, fallbackUser = null, isGuest = false) {
        MS.userCookie = cookieStr || '';
        try { win.localStorage.setItem(M_CFG.KEYS.COOKIE, MS.userCookie); } catch (_) {}
        if (isGuest) { MS.userInfo = { userId: fallbackUser?.userId || 0, nickname: '网易云游客', avatarUrl: '', isGuest: true }; try { win.localStorage.setItem(M_CFG.KEYS.USER, JSON.stringify(MS.userInfo)); } catch (_) {} }
        else { await fetchNeteaseProfile(); if (!MS.userInfo && fallbackUser) { MS.userInfo = fallbackUser; try { win.localStorage.setItem(M_CFG.KEYS.USER, JSON.stringify(MS.userInfo)); } catch (_) {} } }
        updateAccountHeaderUI(); renderAccountView();
        toast(isGuest ? '已进入网易云游客模式' : '网易云音乐登录成功', 'success');
      }

      async function startQrLogin(box) {
        if (MS.qrTimer) clearInterval(MS.qrTimer);
        const qrImg = box.querySelector('[data-m="qrImg"]'), qrSt = box.querySelector('[data-m="qrStatus"]');
        if (!qrImg || !qrSt) return;
        try {
          qrSt.textContent = '正在获取二维码…';
          const unikey = (await neteaseApiFetch('/login/qr/key'))?.data?.unikey; if (!unikey) throw new Error('NO_KEY');
          const qrimg = (await neteaseApiFetch(`/login/qr/create?key=${unikey}&qrimg=true`))?.data?.qrimg; if (!qrimg) throw new Error('NO_IMG');
          qrImg.src = qrimg; qrSt.textContent = '请用网易云音乐 APP 扫码确认';
          MS.qrTimer = win.setInterval(async () => {
            if (modDead) { clearInterval(MS.qrTimer); return; }
            try {
              const chk = await neteaseApiFetch(`/login/qr/check?key=${unikey}`); if (!chk) return;
              if (chk.code === 800) { qrSt.textContent = '二维码已过期，请点击刷新'; clearInterval(MS.qrTimer); }
              else if (chk.code === 802) qrSt.textContent = '已扫码，请在手机确认授权…';
              else if (chk.code === 803) { clearInterval(MS.qrTimer); await completeLogin(chk.cookie || chk.data?.cookie || '', null, false); }
            } catch (_) {}
          }, 3000);
        } catch (_) { qrSt.textContent = '二维码获取失败，请点击刷新重试'; }
      }

      function copyPlainTextSafe(txt, okMsg) {
        const val = String(txt || '');
        if (!val) return;
        try {
          if (win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) {
            win.navigator.clipboard.writeText(val).then(() => toast(okMsg || '已复制', 'success')).catch(() => {});
            return;
          }
        } catch (_) {}
        try {
          const ta = doc.createElement('textarea');
          ta.value = val;
          ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
          doc.body.appendChild(ta);
          ta.select();
          doc.execCommand('copy');
          ta.remove();
          toast(okMsg || '已复制', 'success');
        } catch (_) {}
      }

      function openSelfHostApiGuidePopup() {
        const title = h('div', 'dlb-pop-title', '3 分钟免费自建网易云 API 教程');
        const body = h('div', 'usb-help-scroll');
        body.innerHTML = `
          <div class="usb-help-hero">
            <div class="usb-help-hero-t">为什么要自己建一个专属接口？</div>
            <div class="usb-help-hero-s">默认自带双公共节点自动切换，但用的人多时可能触及免费额度导致搜歌失败或二维码刷不出来。用 Vercel 免费部署自己的专属接口只需约 3 分钟，不花钱且额度独享，更稳更安全。</div>
          </div>

          <div class="usb-help-sec">
            <div class="usb-help-sec-head"><span class="usb-help-badge">准备</span><span class="usb-help-sec-title">两个免费账号（手机 / 电脑通用）</span></div>
            <ul class="usb-help-ul">
              <li><span class="usb-help-em">GitHub 账号：</span><span class="usb-help-kbd">https://github.com</span></li>
              <li><span class="usb-help-em">Vercel 免费个人版：</span><span class="usb-help-kbd">https://vercel.com</span></li>
              <li>若打不开 GitHub 或 Vercel，部署时请先开启网络代理；部署完成后日常听歌更顺畅。</li>
            </ul>
          </div>

          <div class="usb-help-sec">
            <div class="usb-help-sec-head"><span class="usb-help-badge">步骤 1~3</span><span class="usb-help-sec-title">Fork 仓库并授权 Vercel</span></div>
            <ul class="usb-help-ul">
              <li><span class="usb-help-em">1. 登录 GitHub：</span>打开 github.com 登录你的账号。</li>
              <li><span class="usb-help-em">2. Fork 接口仓库：</span>打开 <span class="usb-help-kbd">NeteaseCloudMusicApiEnhanced/api-enhanced</span>，点右上角 <strong>Fork</strong> → 绿色 <strong>Create fork</strong>。</li>
              <li><span class="usb-help-em">3. 登录 Vercel：</span>打开 vercel.com，账户类型选 <strong>Hobby</strong>（免费个人版），选 <strong>Continue with GitHub</strong> 授权。</li>
            </ul>
            <div class="dlb-btn-row" style="margin-top:7px;">
              <button type="button" class="dlb-btn is-sm" data-guide-copy="https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced">${ICONS.copy}<span>复制仓库地址</span></button>
              <button type="button" class="dlb-btn is-sm" data-guide-copy="https://vercel.com">${ICONS.copy}<span>复制 Vercel 网址</span></button>
            </div>
          </div>

          <div class="usb-help-sec">
            <div class="usb-help-sec-head"><span class="usb-help-badge">步骤 4~6</span><span class="usb-help-sec-title">一键部署并测试</span></div>
            <ul class="usb-help-ul">
              <li><span class="usb-help-em">4. 导入项目：</span>在 Vercel 点 <strong>Add New... → Project</strong>，找到刚 Fork 的 <strong>api-enhanced</strong> 点 <strong>Import</strong>（若没看到，点 Adjust GitHub App Permissions 授权）。</li>
              <li><span class="usb-help-em">5. 开始部署：</span>Framework Preset 保持 <strong>Other</strong>，其余全都不改，直接点 <strong>Deploy</strong>，等 30 秒～2 分钟。</li>
              <li><span class="usb-help-em">6. 获取并测试：</span>进入项目在 <strong>Domains</strong> 复制类似 <span class="usb-help-kbd">https://xxx.vercel.app</span> 的地址；浏览器访问 <span class="usb-help-kbd">你的地址/login/qr/key</span>，返回含 <strong>unikey</strong> 即成功！</li>
            </ul>
          </div>

          <div class="usb-help-sec">
            <div class="usb-help-sec-head"><span class="usb-help-badge">可选</span><span class="usb-help-sec-title">自定义好记的域名</span></div>
            <ul class="usb-help-ul">
              <li>进入 Vercel 项目 → <strong>Settings → Domains</strong> → 点域名右侧 <strong>Edit</strong>，修改为仅含小写字母/数字/短横线且以 <span class="usb-help-kbd">.vercel.app</span> 结尾的新域名；弹窗建议选 <strong>Remove old domain</strong> 删除旧域名。</li>
            </ul>
          </div>

          <div class="usb-help-sec">
            <div class="usb-help-sec-head"><span class="usb-help-badge">填写</span><span class="usb-help-sec-title">填入本侧边栏并生效</span></div>
            <ul class="usb-help-ul">
              <li>回到本页「自定义网易云 API 地址」输入框，粘贴 <span class="usb-help-kbd">https://你的域名.vercel.app</span>（末尾不要加多余路径），点 <strong>保存接口</strong> 即可立即生效。</li>
              <li>同浏览器内与其他修复版音乐插件共用配置；清空或点「恢复默认」可随时切回双公共节点。</li>
            </ul>
          </div>

          <div class="usb-help-privacy">
            <strong>安全提醒：</strong>请勿把你自建的接口域名公开分享到群里或写进公开脚本，避免被他人蹭光免费额度；若怀疑被占用，可在 Vercel 更换新域名并删除旧域名。
          </div>
        `;
        body.querySelectorAll('[data-guide-copy]').forEach((btn) => {
          btn.addEventListener('click', () => copyPlainTextSafe(btn.getAttribute('data-guide-copy'), '网址已复制到剪贴板'));
        });
        const btns = h('div', 'dlb-pop-btns');
        const okBtn = h('button', 'dlb-btn is-primary', '我知道了');
        okBtn.type = 'button';
        okBtn.addEventListener('click', closePopup);
        btns.append(okBtn);
        showPopup([title, body, btns]);
      }

      function renderAccountView() {
        if (MS.qrTimer) clearInterval(MS.qrTimer);
        const box = mq('accountBody'); if (!box) return;
        const curCustomApi = MS.customApiBase || readStoredCustomApi();
        const apiStatusText = curCustomApi
          ? `当前优先：自定义节点（${curCustomApi}）`
          : '当前默认：双公共节点自动切换（api-enhanced-ten / netease-cloud-music-api-gamma-orpin）';
        const customApiHtml = `
          <div class="dlb-card" style="display:flex;flex-direction:column;gap:7px;">
            <div class="dlb-img-head">
              <span class="dlb-img-title">自定义网易云 API 地址</span>
              <button type="button" class="dlb-text-rst" data-m="openApiGuideBtn">${ICONS.help} 自建教程</button>
            </div>
            <div style="font-size:10.5px;color:var(--dlb-ink-muted);line-height:1.45;word-break:break-all;" data-m="apiStatusDesc">${escHtml(apiStatusText)}</div>
            <input type="url" class="dlb-input" data-m="customApiIn" value="${escHtml(curCustomApi)}" placeholder="https://你的域名.vercel.app（留空用公共节点）" spellcheck="false">
            <div class="dlb-btn-row">
              <button type="button" class="dlb-btn is-sm is-primary" data-m="saveCustomApiBtn">保存接口</button>
              <button type="button" class="dlb-btn is-sm" data-m="testCustomApiBtn">测试连接</button>
              <button type="button" class="dlb-btn is-sm" data-m="resetCustomApiBtn">恢复默认</button>
            </div>
          </div>
        `;
        const backupHtml = `
          <div class="dlb-card" style="display:flex;flex-direction:column;gap:7px;">
            <div class="dlb-img-title">歌单数据备份</div>
            <div style="font-size:10.5px;color:var(--dlb-ink-muted);">导出或恢复本地歌单与收藏（不含网易云登录凭证）</div>
            <div class="dlb-btn-row">
              <button type="button" class="dlb-btn is-sm" data-m="expMusicBtn">${ICONS.download}<span>导出备份</span></button>
              <button type="button" class="dlb-btn is-sm" data-m="impMusicBtn">${ICONS.upload}<span>导入备份</span></button>
            </div>
          </div>
        `;
        const privacyNoteHtml = `<div style="font-size:10.5px;color:var(--dlb-ink-muted);line-height:1.5;text-align:center;padding-top:6px;margin-top:2px;border-top:1px dashed var(--dlb-divider);width:100%;">登录信息仅储存在你自己的浏览器本地，不会给到插件制作者。</div>`;
        if (MS.userInfo && MS.userCookie) {
          box.innerHTML = `<div class="dlb-card dlb-m-acc-card">${MS.userInfo.avatarUrl ? `<img class="dlb-m-avatar" src="${escHtml(MS.userInfo.avatarUrl)}" alt="">` : ''}<div style="font-family:var(--dlb-serif);font-size:15.5px;font-weight:700;color:var(--dlb-ink);">${escHtml(MS.userInfo.nickname || '网易云用户')}</div><div style="font-size:10.5px;color:var(--dlb-ink-muted);">UID: ${escHtml(MS.userInfo.userId)} · 已与网易云 APP 互通</div><div class="dlb-btn-row" style="width:100%;"><button type="button" class="dlb-btn is-sm" data-m="goCloudBtn">我的云歌单</button><button type="button" class="dlb-btn is-sm" data-m="goDailyBtn">每日推荐</button><button type="button" class="dlb-btn is-sm is-danger" data-m="logoutBtn">退出</button></div>${privacyNoteHtml}</div>${customApiHtml}${backupHtml}`;
          box.querySelector('[data-m="goCloudBtn"]').addEventListener('click', () => { MS.cloudMode = 'user'; setView('cloud'); });
          box.querySelector('[data-m="goDailyBtn"]').addEventListener('click', () => { MS.cloudMode = 'daily'; setView('cloud'); });
          box.querySelector('[data-m="logoutBtn"]').addEventListener('click', async () => {
            try { await neteaseApiFetch('/logout'); } catch (_) {}
            MS.userCookie = ''; MS.userInfo = null; MS.userCloudPlaylistsCache = []; MS.subArtistsCache = []; MS.subArtistIds = new Set(); MS.subArtistsLoaded = false;
            try { win.localStorage.removeItem(M_CFG.KEYS.COOKIE); win.localStorage.removeItem(M_CFG.KEYS.USER); } catch (_) {}
            updateAccountHeaderUI(); renderAccountView(); toast('已退出网易云登录', 'info');
          });
        } else {
          box.innerHTML = `<div class="dlb-card dlb-m-acc-card"><div class="dlb-img-title" style="font-size:13px;">网易云音乐扫码登录</div><div class="dlb-m-qr-box"><img data-m="qrImg" alt="二维码"></div><div data-m="qrStatus" style="font-size:11px;color:var(--dlb-ink-muted);">正在获取登录二维码…</div><div class="dlb-btn-row" style="width:100%;"><button type="button" class="dlb-btn is-sm" data-m="qrReloadBtn">刷新二维码</button><button type="button" class="dlb-btn is-sm" data-m="qrGuideBtn">如何自建 API？</button></div>${privacyNoteHtml}</div>${customApiHtml}${backupHtml}`;
          box.querySelector('[data-m="qrReloadBtn"]').addEventListener('click', () => startQrLogin(box));
          box.querySelector('[data-m="qrGuideBtn"]').addEventListener('click', openSelfHostApiGuidePopup);
          startQrLogin(box);
        }

        const apiIn = box.querySelector('[data-m="customApiIn"]');
        if (apiIn) apiIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') box.querySelector('[data-m="saveCustomApiBtn"]')?.click(); });
        box.querySelector('[data-m="openApiGuideBtn"]')?.addEventListener('click', openSelfHostApiGuidePopup);
        box.querySelector('[data-m="saveCustomApiBtn"]')?.addEventListener('click', () => {
          const saved = saveStoredCustomApi(apiIn ? apiIn.value : '');
          toast(saved ? `已保存自定义接口：${saved}` : '已清空自定义接口，恢复默认双公共节点', 'success');
          renderAccountView();
        });
        box.querySelector('[data-m="resetCustomApiBtn"]')?.addEventListener('click', () => {
          saveStoredCustomApi('');
          toast('已恢复默认双公共节点自动切换', 'info');
          renderAccountView();
        });
        box.querySelector('[data-m="testCustomApiBtn"]')?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          const testBase = normalizeCustomApiBase(apiIn ? apiIn.value : '') || getNeteaseApiCandidates()[0];
          if (!testBase) return;
          btn.disabled = true;
          btn.textContent = '测试中…';
          try {
            const testUrl = `${testBase}/login/qr/key?realIP=${encodeURIComponent(M_CFG.NETEASE_REAL_IP)}&noCookie=true&timestamp=${Date.now()}`;
            const r = await fetchWithTimeout(testUrl, { method: 'GET', credentials: 'omit' }, 6000);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json();
            if (j?.data?.unikey) toast(`接口连接正常：${testBase}`, 'success');
            else throw new Error('返回格式异常');
          } catch (err) {
            toast(`接口连接失败（${err?.message || '超时'}），可更换节点或查看自建教程`, 'warning');
          } finally {
            btn.disabled = false;
            btn.textContent = '测试连接';
          }
        });

        box.querySelector('[data-m="expMusicBtn"]').addEventListener('click', exportMusicBackup);
        box.querySelector('[data-m="impMusicBtn"]').addEventListener('click', () => mq('backupFileIn').click());
      }

      function ensureInit() {
        updateAccountHeaderUI();
        applyFloatAppearance();
        if (MS.inited) {
          updatePlayerUI();
          if (MS.view === 'now' && MS.nowMode === 'lyrics') scrollToActiveLyric(true);
          else if (MS.view === 'playlists') renderPlaylistGroups();
          return;
        }
        MS.inited = true;
        updateTargetGroupSelect();
        renderPlaylistGroups();
        loadTrack(MS.currentIndex, false);
      }

      function refreshCurrentView() {
        if (MS.view === 'now') { const s = getCurrentSong(); if (s) fetchTrackCoverAndLyrics(s, MS.loadToken); }
        else if (MS.view === 'playlists') renderPlaylistGroups();
        else if (MS.view === 'cloud') { MS.onlinePlaylistTracksCache.clear(); MS.onlinePlaylistPagerCache.clear(); renderCloudModeView(); }
        else if (MS.view === 'account') renderAccountView();
        else if (MS.view === 'sources') openSourceSwitcher();
      }

      function syncFloatTheme() {
        applyFloatAppearance();
      }

      function disposeMusic() {
        clearInterval(MS.qrTimer);
        clearTimeout(MS.userScrollTimer);
        localAudioUrlMap.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
        localAudioUrlMap.clear();
        try { floatEl.remove(); } catch (_) {}
        try { flColorModal.remove(); } catch (_) {}
        try { audio.pause(); audio.removeAttribute('src'); audio.src = ''; audio.remove(); } catch (_) {}
      }

      applyFloatAppearance();
      updateAccountHeaderUI();
      updatePlayerUI();

      function dispose() {
        modDead = true;
        while (modCleanups.length) {
          try { modCleanups.pop()(); } catch (_) {}
        }
        disposeMusic();
      }

      return {
        pane,
        onShow() { ensureInit(); },
        onRefresh() {
          refreshCurrentView();
          toast('已刷新音乐页面', 'info');
        },
        onThemeChanged() { syncFloatTheme(); },
        onThemeStateChanged() { syncFloatTheme(); },
        onPaletteChanged() { syncFloatTheme(); },
        dispose,
      };
    },
  });
})();
