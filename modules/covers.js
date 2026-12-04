// SidebarStudio 扩展模块 · 插图替换 (Covers)
// 上传至 GitHub 仓库 modules/covers.js 即可在侧边栏模块商店一键安装或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  const PART_HINTS = [
    { pattern: /--(?:背景|bg|drawer-bg)/i, label: '背景 / 抽屉贴图' },
    { pattern: /--(?:顶栏|top-bar)/i, label: '顶栏装饰贴图' },
    { pattern: /--(?:底栏|send_form)/i, label: '底栏装饰贴图' },
    { pattern: /--(?:精选|圆图|列表头像|名片|头像|avatar|frame)/i, label: '头像 / 边框装饰图' },
    { pattern: /--(?:图片|wordart|mini-img|banner|shadow|pic-)/i, label: '卡片装饰插图' },
    { pattern: /--ai-cover-photo/i, label: 'AI 帖子封面插图' },
    { pattern: /--user-cover-photo/i, label: '用户帖子封面插图' },
    { pattern: /#sheld|--bg-image/i, label: '全局背景插图' },
    { pattern: /#top-settings-holder|#top-bar/i, label: '顶部浏览器栏贴图' },
    { pattern: /#send_form|#form_sheld/i, label: '底部输入栏贴图' },
    { pattern: /\.mes::before/i, label: '消息卡片顶部贴图' },
    { pattern: /\.mes::after/i, label: '消息卡片封面/底部贴图' },
    { pattern: /\.avatar|#avatar_div/i, label: '头像框装饰图' },
    { pattern: /\.mes\b/i, label: '消息卡片背景图' },
  ];

  host.registerModule({
    id: 'covers',
    tabId: 'covers',
    label: 'Covers',
    zhLabel: '插图替换',
    version: '1.2',
    mount(api) {
      const {
        h, doc, win, toast, ICONS,
        applyCoverOverrides, compressToWebpBlob,
        getCurrentThemeName, getSizeMB, openSaveArchivePopup,
        persistActiveState, resolvePreviewUrl, updateDirtyFlag,
      } = api;

      function getThemeCssTextSafe() {
        if (typeof api.getThemeCssText === 'function') {
          try {
            const txt = api.getThemeCssText();
            if (typeof txt === 'string' && txt.trim()) return txt;
          } catch (_) {}
        }
        const ta =
          doc.querySelector('#customCSS') ||
          doc.querySelector('#CustomCSS') ||
          doc.querySelector('#custom_css') ||
          doc.querySelector('#CustomCSS-textAreaBlock textarea') ||
          doc.querySelector('textarea[data-for="customCSS"]') ||
          doc.querySelector('textarea[data-for="CustomCSS"]');
        if (ta && typeof ta.value === 'string' && ta.value.trim()) return ta.value;
        try {
          const c = (typeof api.ctx === 'function' ? api.ctx() : null) ||
            (win.SillyTavern && typeof win.SillyTavern.getContext === 'function' ? win.SillyTavern.getContext() : null);
          if (c && c.powerUserSettings && typeof c.powerUserSettings.custom_css === 'string' && c.powerUserSettings.custom_css.trim()) {
            return c.powerUserSettings.custom_css;
          }
        } catch (_) {}
        const st = doc.getElementById('custom-style') || doc.getElementById('custom_style');
        return st && st.textContent ? st.textContent : '';
      }

      function extractCssImagesLocal() {
        const cssText = getThemeCssTextSafe();
        if (!cssText || !cssText.trim()) return [];
        const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
        const map = new Map();
        const urlRegex = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)\s]+))\s*\)/gi;
        const fontExt = /\.(woff|woff2|ttf|otf|eot|css)(\?|$)/i;
        const fontKw = ['font', 'googleapis', 'gstatic'];

        let m;
        while ((m = urlRegex.exec(clean)) !== null) {
          const u = (m[1] || m[2] || m[3] || '').trim();
          if (!u || u === 'none' || u === '留空' || u === '你的链接') continue;
          if (fontExt.test(u)) continue;
          if (fontKw.some((kw) => u.toLowerCase().includes(kw))) continue;
          if (/^data:image\/svg\+xml/i.test(u)) continue;
          if (/\.svg(?:$|[?#])/i.test(u)) continue;
          if (/^(?:#|%23)/i.test(u)) continue;
          if (!/^(?:https?:\/\/|\/|\.\/|\.\.\/|data:image\/)/i.test(u)) continue;

          const before = clean.substring(0, m.index);
          if (before.trim().endsWith('@import')) continue;

          const lineStart = Math.max(before.lastIndexOf('\n'), before.lastIndexOf(';'), before.lastIndexOf('{'));
          const declPrefix = before.substring(lineStart + 1).trim();
          const varMatch = declPrefix.match(/^(--[^\s:;{}()]+)\s*:/);
          const cssVar = varMatch ? varMatch[1] : '';

          let selector = '样式区域';
          const lastOpen = before.lastIndexOf('{');
          if (lastOpen !== -1) {
            const area = before.substring(0, lastOpen);
            const boundary = Math.max(area.lastIndexOf('}'), area.lastIndexOf('{'));
            const sel = area.substring(boundary + 1).replace(/\s+/g, ' ').trim();
            if (sel) selector = sel;
          }

          if (!map.has(u)) map.set(u, { originalUrl: u, selectors: [], cssVars: [] });
          const entry = map.get(u);
          if (cssVar && !entry.cssVars.includes(cssVar)) entry.cssVars.push(cssVar);
          if (selector && !entry.selectors.includes(selector)) entry.selectors.push(selector);
        }

        return Array.from(map.values()).map((it) => {
          const probe = [...it.cssVars, ...it.selectors].join(' ');
          let partName = it.cssVars[0] || it.selectors[0] || '主题插图';
          for (const hint of PART_HINTS) {
            if (hint.pattern.test(probe)) {
              partName = hint.label;
              break;
            }
          }
          return {
            originalUrl: it.originalUrl,
            cssVar: it.cssVars[0] || '',
            cssVars: it.cssVars,
            selectors: it.selectors,
            partName,
          };
        });
      }

      let pendingReplaceTarget = null;
      const M_STATE = {
        get compressDefault() { return api.getUiPref('compressDefault', true); },
        set compressDefault(v) { api.setUiPref('compressDefault', Boolean(v)); },
        get imageReplacements() { return api.getImageReplacements(); },
        set imageReplacements(v) { api.setImageReplacements(v); },
        get slotCompressMap() { return api.getSlotCompressMap(); },
        set slotCompressMap(v) { api.setSlotCompressMap(v); },
      };
      const M_UI = {};

      const localFileImgInput = h('input');
      localFileImgInput.type = 'file';
      localFileImgInput.accept = 'image/*';
      localFileImgInput.hidden = true;
      localFileImgInput.addEventListener('change', async () => {
        const file = localFileImgInput.files && localFileImgInput.files[0];
        const target = pendingReplaceTarget;
        pendingReplaceTarget = null;
        if (!file || !target) return;
        const origMb = getSizeMB(file);
        const wantComp = isSlotCompressChecked(target.originalUrl);
        if (wantComp && file.type !== 'image/gif') {
          const res = await compressToWebpBlob(file, 2048, 0.86);
          const finalBlob = res.blob || file;
          const finalMb = getSizeMB(finalBlob);
          M_STATE.imageReplacements[target.originalUrl] = {
            data: finalBlob,
            sizeMB: finalMb,
            origSizeMB: origMb,
            compressed: Boolean(res.compressed),
            label: target.partName,
            cssVar: target.cssVar || '',
          };
          toast(`已替换「${target.partName}」(${origMb}MB → ${finalMb}MB)`, 'success');
        } else {
          M_STATE.imageReplacements[target.originalUrl] = {
            data: file,
            sizeMB: origMb,
            origSizeMB: origMb,
            compressed: false,
            label: target.partName,
            cssVar: target.cssVar || '',
          };
          toast(`已原图替换「${target.partName}」(${origMb}MB)`, 'success');
        }
        updateDirtyFlag();
        applyCoverOverrides();
        await persistActiveState();
        renderCoversPage();
        localFileImgInput.value = '';
      });

      function isSlotCompressChecked(url) {
        const sm = M_STATE.slotCompressMap;
        if (sm && typeof sm.has === 'function' && sm.has(url)) return Boolean(sm.get(url));
        return Boolean(M_STATE.compressDefault);
      }

      function renderCoversPage() {
        if (!M_UI.coversList) return;
        if (M_UI.compressDefaultCk) M_UI.compressDefaultCk.checked = Boolean(M_STATE.compressDefault);

        const parsed = extractCssImagesLocal();
        const overrides = M_STATE.imageReplacements || {};

        const scrollHost = M_UI.coversList.closest('.dlb-pane') || M_UI.coversList.parentElement;
        const prevScrollTop = scrollHost ? scrollHost.scrollTop : 0;
        const copyLinkText = async (text) => {
          const val = String(text || '').trim();
          if (!val) return false;
          try {
            if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
              await win.navigator.clipboard.writeText(val);
              return true;
            }
          } catch (_) {}
          try {
            const ta = doc.createElement('textarea');
            ta.value = val;
            ta.setAttribute('readonly', 'readonly');
            ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
            doc.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, val.length);
            const ok = doc.execCommand('copy');
            ta.remove();
            return ok;
          } catch (_) {
            return false;
          }
        };

        const replacedCount = parsed.filter((x) => Boolean(resolvePreviewUrl(overrides[x.originalUrl]))).length;
        if (M_UI.coversSummary) {
          M_UI.coversSummary.textContent = `${getCurrentThemeName()} · ${parsed.length} 处插图（已换 ${replacedCount}）`;
        }

        M_UI.coversList.textContent = '';
        if (!parsed.length) {
          M_UI.coversList.append(h('div', 'dlb-empty', '未在当前美化的自定义 CSS 中检测到可替换插图 URL\n请确认已应用配套美化主题'));
          return;
        }

        const frag = doc.createDocumentFragment();
        parsed.forEach((item) => {
          const rep = overrides[item.originalUrl];
          const repUrl = resolvePreviewUrl(rep);
          const isRep = Boolean(repUrl);
          const previewSrc = isRep ? repUrl : item.originalUrl;
          const wantComp = isSlotCompressChecked(item.originalUrl);

          const card = h('div', 'dlb-card dlb-img-card' + (isRep ? ' is-replaced' : ''));
          const preview = h('div', 'dlb-img-preview');
          const img = h('img');
          img.src = previewSrc;
          img.alt = item.partName;
          img.loading = 'lazy';
          preview.append(img);
          const isRemote = Boolean(isRep && (rep.isRemoteUrl || /^https?:\/\//i.test(String(rep.data || ''))));
          const doRestoreOne = async (e) => {
            if (e) e.stopPropagation();
            if (!M_STATE.imageReplacements[item.originalUrl]) return;
            delete M_STATE.imageReplacements[item.originalUrl];
            updateDirtyFlag();
            applyCoverOverrides();
            await persistActiveState();
            renderCoversPage();
            toast(`已还原「${item.partName}」`, 'info');
          };
          const badgeEl = isRep
            ? h('span', 'dlb-img-badge', isRemote ? '已替换 · 图床' : (rep.compressed ? '已替换 · WebP' : '已替换 · 原图'))
            : null;
          if (badgeEl) preview.append(badgeEl);
          if (isRep) {
            const previewRstBtn = h('button', 'dlb-img-preview-rst');
            previewRstBtn.type = 'button';
            previewRstBtn.title = `仅还原「${item.partName}」为原图`;
            previewRstBtn.innerHTML = `${ICONS.reset}<span>还原此图</span>`;
            previewRstBtn.addEventListener('click', doRestoreOne);
            preview.append(previewRstBtn);
          }

          const head = h('div', 'dlb-img-head');
          head.append(h('span', 'dlb-img-title', item.partName));

          const ckLabel = h('label', 'dlb-ck-label');
          const ck = h('input');
          ck.type = 'checkbox';
          ck.checked = wantComp;
          ck.addEventListener('change', () => M_STATE.slotCompressMap.set(item.originalUrl, ck.checked));
          ckLabel.append(ck, h('span', null, 'WebP'));
          head.append(ckLabel);

          let subText = item.cssVar || item.selectors.join(', ');
          if (isRep) {
            if (isRemote) {
              subText = `${subText} · 图床链接`;
            } else {
              const mb = rep.sizeMB || getSizeMB(rep.data);
              const origMb = rep.origSizeMB || mb;
              subText = rep.compressed && origMb !== mb
                ? `${subText} · WebP ${mb}MB (原 ${origMb}MB)`
                : `${subText} · ${mb}MB`;
            }
          }
          const sub = h('div', 'dlb-img-sub', subText);
          sub.title = item.originalUrl;

          const origLinkRow = h('div', 'usb-orig-link-row');
          const isOrigDataImg = /^data:image\//i.test(item.originalUrl);
          const origLinkPreview = h('span', 'usb-orig-link-text', isOrigDataImg ? '[内嵌 Base64 原图]' : item.originalUrl);
          origLinkPreview.title = item.originalUrl;
          const copyOrigBtn = h('button', 'dlb-btn is-sm usb-copy-btn', '复制原链');
          copyOrigBtn.type = 'button';
          copyOrigBtn.title = '复制主题原本的图片链接';
          copyOrigBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const ok = await copyLinkText(item.originalUrl);
            if (ok) {
              copyOrigBtn.textContent = '已复制 ✓';
              toast('已复制原图链接', 'success');
              win.setTimeout(() => { copyOrigBtn.textContent = '复制原链'; }, 1200);
            } else {
              toast('复制失败，请检查浏览器剪贴板权限', 'error');
            }
          });
          origLinkRow.append(origLinkPreview, copyOrigBtn);
          if (isRemote) {
            const copyNewBtn = h('button', 'dlb-btn is-sm usb-copy-btn', '复制新链');
            copyNewBtn.type = 'button';
            copyNewBtn.title = '复制当前替换后的图床链接';
            copyNewBtn.addEventListener('click', async (e) => {
              e.stopPropagation();
              const ok = await copyLinkText(String(rep.data || ''));
              if (ok) {
                copyNewBtn.textContent = '已复制 ✓';
                toast('已复制替换后的链接', 'success');
                win.setTimeout(() => { copyNewBtn.textContent = '复制新链'; }, 1200);
              } else {
                toast('复制失败，请检查浏览器剪贴板权限', 'error');
              }
            });
            origLinkRow.append(copyNewBtn);
          }

          const urlRow = h('div', 'dlb-url-row');
          const urlIn = h('input', 'dlb-input');
          urlIn.type = 'url';
          urlIn.placeholder = '粘贴图床链接 https://…（输入即预览）';
          urlIn.value = isRemote ? String(rep.data) : '';
          let previewTimer = null;
          urlIn.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') applyUrlBtn.click();
          });
          urlIn.addEventListener('input', () => {
            clearTimeout(previewTimer);
            const val = urlIn.value.trim();
            previewTimer = setTimeout(() => {
              if (/^https?:\/\//i.test(val)) {
                img.src = val;
              } else if (!val) {
                img.src = previewSrc;
              }
            }, 260);
          });
          const applyUrlBtn = h('button', 'dlb-btn is-sm', '应用');
          applyUrlBtn.type = 'button';
          applyUrlBtn.addEventListener('click', async () => {
            const val = urlIn.value.trim();
            if (!/^https?:\/\//i.test(val)) {
              toast('请输入以 http:// 或 https:// 开头的图床图片链接', 'warning');
              return;
            }
            M_STATE.imageReplacements[item.originalUrl] = {
              data: val,
              isRemoteUrl: true,
              sizeMB: '图床',
              origSizeMB: '图床',
              compressed: false,
              label: item.partName,
              cssVar: item.cssVar || '',
            };
            updateDirtyFlag();
            applyCoverOverrides();
            await persistActiveState();
            renderCoversPage();
            toast(`已应用图床链接到「${item.partName}」`, 'success');
          });
          urlRow.append(urlIn, applyUrlBtn);

          const btnRow = h('div', 'dlb-btn-row');
          const rstBtn = h('button', 'dlb-btn' + (isRep ? ' is-danger' : ''));
          rstBtn.type = 'button';
          rstBtn.disabled = !isRep;
          rstBtn.title = isRep ? `仅还原「${item.partName}」为原图` : '当前为原图，无需还原';
          rstBtn.innerHTML = `${ICONS.reset}<span>还原此图</span>`;
          rstBtn.addEventListener('click', doRestoreOne);
          btnRow.append(rstBtn);

          const pickBtn = h('button', 'dlb-btn is-primary');
          pickBtn.type = 'button';
          pickBtn.innerHTML = `${ICONS.image}<span>${isRep ? '换本地图' : '选择本地图片'}</span>`;
          pickBtn.addEventListener('click', () => {
            pendingReplaceTarget = item;
            localFileImgInput.value = '';
            localFileImgInput.click();
          });
          btnRow.append(pickBtn);

          card.append(preview, head, sub, origLinkRow, urlRow, btnRow);
          frag.append(card);
        });
        M_UI.coversList.append(frag);
        if (scrollHost && prevScrollTop > 0) {
          scrollHost.scrollTop = prevScrollTop;
          if (typeof win.requestAnimationFrame === 'function') {
            win.requestAnimationFrame(() => { scrollHost.scrollTop = prevScrollTop; });
          }
        }
      }

      // Build pane DOM
      const paneCovers = h('div', 'dlb-pane');
      const coversBar = h('div', 'dlb-card');
      const coversSummary = h('div', 'dlb-img-title', '正在扫描当前美化插图…');
      coversSummary.style.marginBottom = '8px';

      const coversBtnRow = h('div', 'dlb-btn-row');
      const saveCoverBtn = h('button', 'dlb-btn is-primary');
      saveCoverBtn.type = 'button';
      saveCoverBtn.innerHTML = `${ICONS.save}<span>存为存档</span>`;
      saveCoverBtn.addEventListener('click', () => openSaveArchivePopup(null));

      const compressSelBtn = h('button', 'dlb-btn', '压缩已选原图');
      compressSelBtn.type = 'button';
      compressSelBtn.addEventListener('click', async () => {
        const targets = Object.entries(M_STATE.imageReplacements).filter(
          ([u, rep]) => rep && !rep.compressed && isSlotCompressChecked(u)
        );
        if (!targets.length) {
          toast('没有需要压缩的已勾选原图', 'info');
          return;
        }
        toast(`正在压缩 ${targets.length} 张插图…`, 'info');
        let done = 0;
        for (const [u, rep] of targets) {
          const res = await compressToWebpBlob(rep.data, 2048, 0.86);
          if (res.compressed && res.blob) {
            M_STATE.imageReplacements[u] = {
              ...rep,
              data: res.blob,
              sizeMB: getSizeMB(res.blob),
              origSizeMB: rep.origSizeMB || rep.sizeMB || getSizeMB(rep.data),
              compressed: true,
            };
            done++;
          }
        }
        updateDirtyFlag();
        applyCoverOverrides();
        await persistActiveState();
        renderCoversPage();
        toast(done ? `已压缩 ${done} 张插图为 WebP` : '无需压缩（GIF 自动保留原图）', 'success');
      });

      const resetAllCoversBtn = h('button', 'dlb-btn');
      resetAllCoversBtn.type = 'button';
      resetAllCoversBtn.innerHTML = `${ICONS.reset}<span>还原全部</span>`;
      resetAllCoversBtn.addEventListener('click', async () => {
        if (!Object.keys(M_STATE.imageReplacements).length) {
          toast('当前没有已替换的插图', 'info');
          return;
        }
        M_STATE.imageReplacements = {};
        updateDirtyFlag();
        applyCoverOverrides();
        await persistActiveState();
        renderCoversPage();
        toast('已还原全部主题插图', 'info');
      });
      coversBtnRow.append(saveCoverBtn, compressSelBtn, resetAllCoversBtn);

      const compRow = h('div', 'dlb-switch-row');
      const compInfo = h('div');
      compInfo.append(
        h('div', 'dlb-switch-title', '默认开启 WebP 高清压缩'),
        h('div', 'dlb-switch-desc', '减小存档体积；也可在下方每张插图单独取消勾选')
      );
      const compressDefaultCk = h('input', 'dlb-switch');
      compressDefaultCk.type = 'checkbox';
      compressDefaultCk.checked = M_STATE.compressDefault;
      compressDefaultCk.addEventListener('change', () => {
        M_STATE.compressDefault = compressDefaultCk.checked;
        M_STATE.slotCompressMap.clear();
        api.persistUiPrefs();
        renderCoversPage();
        toast(M_STATE.compressDefault ? '默认开启 WebP 压缩' : '默认按原图直传', 'info');
      });
      compRow.append(compInfo, compressDefaultCk);
      coversBar.append(coversSummary, coversBtnRow, compRow);

      const coversList = h('div');
      coversList.style.display = 'flex';
      coversList.style.flexDirection = 'column';
      coversList.style.gap = '9px';
      paneCovers.append(coversBar, coversList);

      paneCovers.append(localFileImgInput);
      M_UI.coversSummary = coversSummary;
      M_UI.compressDefaultCk = compressDefaultCk;
      M_UI.coversList = coversList;

      const safeRenderCovers = () => {
        try {
          renderCoversPage();
        } catch (err) {
          if (M_UI.coversSummary) M_UI.coversSummary.textContent = `插图扫描异常：${err?.message || '未知错误'}`;
        }
      };
      win.setTimeout(safeRenderCovers, 0);

      return {
        pane: paneCovers,
        onShow() {
          safeRenderCovers();
        },
        onRefresh() {
          safeRenderCovers();
          toast('已重新扫描主题插图', 'info');
        },
        onThemeChanged() {
          safeRenderCovers();
        },
        onThemeStateChanged() {
          if (api.isTabActive('covers')) safeRenderCovers();
        },
        onClear() {
          if (M_UI.coversList) M_UI.coversList.textContent = '';
        },
        dispose() {
          pendingReplaceTarget = null;
        },
      };
    },
  });
})();
