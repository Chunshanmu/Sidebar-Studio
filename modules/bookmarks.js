(function registerBookmarksModule() {
  'use strict';

  const STORAGE_KEY = 'usb_mod_bookmarks_v1';

  const MOD_DEF = {
    id: 'bookmarks',
    tabId: 'mod_marks',
    label: 'Marks',
    zhLabel: '句楼收藏',
    version: '1.2',
    description: '收藏喜欢的句子或整层楼（与 book-excerpt 零冲突）',
    mount(api) {
      const { h, doc, win, ctx, toast, IDB, ICONS, DRAWER_ID, registerStyle, showPopup, closePopup, toggleDrawer } = api;

      registerStyle('usb-mod-bookmarks-style', `
#${DRAWER_ID} .usb-bm-actions {
  display: grid !important;
  grid-template-columns: 1fr 1fr !important;
  gap: 7px !important;
}
#${DRAWER_ID} .usb-bm-actions .dlb-btn {
  width: 100% !important;
  height: 33px !important;
  justify-content: center !important;
}
#${DRAWER_ID} .usb-bm-sel-preview {
  margin-top: 7px !important;
  padding: 7px 9px !important;
  border-radius: 8px !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
  font-size: 11px !important;
  color: var(--dlb-ink-sub) !important;
  line-height: 1.48 !important;
  word-break: break-word !important;
}
#${DRAWER_ID} .usb-bm-filter-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-bm-filter-row .dlb-input {
  flex: 1 1 auto !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-bm-seg-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  flex-wrap: wrap !important;
}
#${DRAWER_ID} .usb-bm-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
}
#${DRAWER_ID} .usb-bm-group {
  border-radius: 10px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-card) !important;
  overflow: hidden !important;
}
#${DRAWER_ID} .usb-bm-group-head {
  width: 100% !important;
  border: none !important;
  background: var(--dlb-surface) !important;
  padding: 8px 11px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  cursor: pointer !important;
  color: var(--dlb-ink) !important;
  text-align: left !important;
  transition: background-color 0.14s ease !important;
}
#${DRAWER_ID} .usb-bm-group-head:hover {
  background: var(--dlb-surface-hover) !important;
}
#${DRAWER_ID} .usb-bm-group-left {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0 !important;
  flex: 1 1 auto !important;
}
#${DRAWER_ID} .usb-bm-group-name {
  font-size: 12px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
#${DRAWER_ID} .usb-bm-group-cnt {
  font-size: 10px !important;
  color: var(--dlb-ink-muted) !important;
  background: var(--dlb-card) !important;
  border: 1px solid var(--dlb-border) !important;
  border-radius: 999px !important;
  padding: 1px 6px !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .usb-bm-group-body {
  display: flex !important;
  flex-direction: column !important;
  gap: 0 !important;
  padding: 0 !important;
  background: var(--dlb-card) !important;
  border-top: 1px solid var(--dlb-divider) !important;
}
#${DRAWER_ID} .usb-bm-group-body.is-collapsed {
  display: none !important;
}
#${DRAWER_ID} .usb-bm-item {
  padding: 10px 11px !important;
  border-radius: 0 !important;
  background: transparent !important;
  border: none !important;
  border-bottom: 1px solid var(--dlb-divider) !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  content-visibility: auto !important;
  contain-intrinsic-size: auto 90px !important;
}
#${DRAWER_ID} .usb-bm-item:last-child {
  border-bottom: none !important;
}
#${DRAWER_ID} .usb-bm-item-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-bm-badges {
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  flex-wrap: wrap !important;
  min-width: 0 !important;
}
#${DRAWER_ID} .usb-bm-badge {
  font-size: 9.5px !important;
  font-weight: 700 !important;
  padding: 1px 6px !important;
  border-radius: 999px !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink-sub) !important;
  border: 1px solid var(--dlb-border) !important;
  white-space: nowrap !important;
}
#${DRAWER_ID} .usb-bm-badge.is-quote {
  background: var(--dlb-accent-soft) !important;
  color: var(--dlb-accent) !important;
  border-color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-bm-text {
  font-size: 12px !important;
  color: var(--dlb-ink) !important;
  line-height: 1.55 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  max-height: 110px !important;
  overflow-y: auto !important;
}
#${DRAWER_ID} .usb-bm-note {
  font-size: 10.5px !important;
  color: var(--dlb-ink-muted) !important;
  padding: 4px 7px !important;
  border-radius: 6px !important;
  background: var(--dlb-surface) !important;
}
#${DRAWER_ID} .usb-bm-foot {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 5px !important;
}
      `);

      let items = [];
      let scopeFilter = 'char'; // 'char' | 'all'
      let kindFilter = 'all';   // 'all' | 'quote' | 'floor'
      let searchKw = '';
      const collapsedCharGroups = new Set();
      let lastSelection = { text: '', mesId: -1, charName: '', chatId: '' };

      async function smartJumpToFloor(mesId) {
        const targetId = Math.max(0, Math.floor(Number(mesId) || 0));
        const findNode = () => doc.querySelector(`#chat .mes[mesid="${targetId}"]`);
        const getEarliestLoadedId = () => {
          const nodes = doc.querySelectorAll('#chat .mes[mesid]');
          let minId = Infinity;
          for (const el of nodes) {
            const n = parseInt(el.getAttribute('mesid'), 10);
            if (Number.isFinite(n) && n < minId) minId = n;
          }
          return minId;
        };
        const findMoreBtn = () => {
          const selectors = ['#show_more_messages', '.show_more_messages', '#chat [id*="show_more"]'];
          for (const sel of selectors) {
            const cand = doc.querySelector(sel);
            if (!cand) continue;
            try {
              const cs = win.getComputedStyle(cand);
              if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
            } catch (_) {}
            return cand;
          }
          return null;
        };
        const fireRealClick = (el) => {
          if (!el) return;
          const targets = [el];
          const innerBtn = el.querySelector && el.querySelector('button, a, .menu_button, span');
          if (innerBtn) targets.push(innerBtn);
          for (const t of targets) {
            try {
              const MouseEv = win.MouseEvent || MouseEvent;
              t.dispatchEvent(new MouseEv('mousedown', { bubbles: true, cancelable: true, view: win }));
              t.dispatchEvent(new MouseEv('mouseup', { bubbles: true, cancelable: true, view: win }));
              t.dispatchEvent(new MouseEv('click', { bubbles: true, cancelable: true, view: win }));
            } catch (_) {}
            try { t.click(); } catch (_) {}
            try {
              const jq = win.jQuery || win.$;
              if (jq) jq(t).trigger('click');
            } catch (_) {}
          }
        };

        let node = findNode();
        if (!node) {
          let notified = false;
          const notifyOnce = () => {
            if (notified) return;
            notified = true;
            toast(`正在自动展开历史消息定位 #${targetId} 楼…`, 'info');
          };

          const c = ctx();
          const showMoreFn = (c && typeof c.showMoreMessages === 'function' && c.showMoreMessages)
            || (typeof win.showMoreMessages === 'function' && win.showMoreMessages)
            || null;

          if (showMoreFn) {
            for (let i = 0; i < 60 && !node; i++) {
              const earliest = getEarliestLoadedId();
              if (earliest <= targetId) break;
              notifyOnce();
              const batch = Math.min(35, Number.isFinite(earliest) ? Math.max(1, earliest - targetId) : 35);
              try {
                await showMoreFn(batch);
              } catch (_) {
                break;
              }
              await new Promise((r) => win.setTimeout(r, 30));
              node = findNode();
              if (getEarliestLoadedId() >= earliest) break;
            }
          }

          if (!node && c && typeof c.addOneMessage === 'function' && Array.isArray(c.chat) && c.chat.length > targetId) {
            let cursor = getEarliestLoadedId();
            if (!Number.isFinite(cursor) || cursor > c.chat.length) cursor = c.chat.length;
            if (cursor > targetId) {
              notifyOnce();
              const batchSize = 20;
              while (cursor > targetId) {
                let steps = 0;
                while (cursor > targetId && steps < batchSize) {
                  const newId = cursor - 1;
                  if (!doc.querySelector(`#chat .mes[mesid="${newId}"]`) && c.chat[newId]) {
                    const anchorId = getEarliestLoadedId();
                    const insertBefore = (Number.isFinite(anchorId) && anchorId < c.chat.length) ? anchorId : null;
                    try {
                      await c.addOneMessage(c.chat[newId], {
                        insertBefore,
                        scroll: false,
                        forceId: newId,
                      });
                    } catch (_) {
                      cursor = targetId;
                      break;
                    }
                  }
                  cursor--;
                  steps++;
                }
                node = findNode();
                if (node) break;
                await new Promise((r) => win.setTimeout(r, 16));
              }
              if (getEarliestLoadedId() <= 0) {
                doc.querySelectorAll('#show_more_messages, .show_more_messages').forEach((el) => {
                  try { el.remove(); } catch (_) {}
                });
              }
            }
          }

          if (!node) {
            let stalled = 0;
            for (let i = 0; i < 60 && !node; i++) {
              const prevFirst = getEarliestLoadedId();
              if (prevFirst <= targetId) break;
              const moreBtn = findMoreBtn();
              if (!moreBtn) break;
              notifyOnce();
              fireRealClick(moreBtn);
              let progressed = false;
              for (let w = 0; w < 20; w++) {
                await new Promise((r) => win.setTimeout(r, 60));
                node = findNode();
                if (node) { progressed = true; break; }
                if (getEarliestLoadedId() < prevFirst) { progressed = true; break; }
              }
              if (node) break;
              if (!progressed) {
                stalled++;
                if (stalled >= 2) break;
              } else {
                stalled = 0;
              }
            }
          }
        }

        if (!node) return false;
        try {
          await new Promise((r) => (win.requestAnimationFrame ? win.requestAnimationFrame(() => r()) : win.setTimeout(r, 32)));
          node.scrollIntoView({ behavior: 'smooth', block: 'center' });
          node.classList.remove('usb-floor-flash');
          void node.offsetWidth;
          node.classList.add('usb-floor-flash');
          win.setTimeout(() => node.classList.remove('usb-floor-flash'), 1500);
          return true;
        } catch (_) {
          return false;
        }
      }

      // Zero-conflict selection capture:
      // Never renders any floating bar on the chat page, so book-excerpt's selection menu works undisturbed.
      const onSelectionChange = () => {
        try {
          const sel = win.getSelection ? win.getSelection() : doc.getSelection();
          if (!sel || sel.isCollapsed) return;
          const txt = String(sel.toString() || '').trim();
          if (!txt || txt.length < 2) return;
          const anchor = sel.anchorNode;
          const el = anchor && anchor.nodeType === 1 ? anchor : anchor && anchor.parentElement;
          const mesEl = el && el.closest ? el.closest('#chat .mes[mesid]') : null;
          if (!mesEl) return;
          const mesId = parseInt(mesEl.getAttribute('mesid'), 10);
          const c = ctx();
          lastSelection = {
            text: txt.slice(0, 1200),
            mesId: Number.isFinite(mesId) ? mesId : -1,
            charName: (c && c.name2) ? String(c.name2) : '未知角色',
            chatId: (c && c.chatId) ? String(c.chatId) : '',
          };
        } catch (_) {}
      };
      doc.addEventListener('selectionchange', onSelectionChange);

      function getCurrentCharName() {
        const c = ctx();
        return (c && c.name2) ? String(c.name2) : '';
      }

      function getVisibleFloorNode() {
        const nodes = Array.from(doc.querySelectorAll('#chat .mes[mesid]'));
        const targetY = (win.innerHeight || 700) * 0.28;
        let best = null;
        let bestDist = Infinity;
        for (const n of nodes) {
          const r = n.getBoundingClientRect();
          if (r.bottom < 0 || r.top > (win.innerHeight || 900)) continue;
          const d = Math.abs(r.top - targetY);
          if (d < bestDist) { bestDist = d; best = n; }
        }
        return best;
      }

      async function saveItems() {
        await IDB.set(STORAGE_KEY, items);
      }

      async function loadItems() {
        const raw = await IDB.get(STORAGE_KEY);
        items = Array.isArray(raw) ? raw.filter((x) => x && typeof x === 'object' && x.id) : [];
      }

      const pane = h('div', 'dlb-pane');

      // Capture card
      const capCard = h('div', 'dlb-card');
      const capBtns = h('div', 'usb-bm-actions');
      const saveQuoteBtn = h('button', 'dlb-btn is-primary', '收藏选中句子');
      saveQuoteBtn.type = 'button';
      const saveFloorBtn = h('button', 'dlb-btn', '收藏当前楼层');
      saveFloorBtn.type = 'button';
      capBtns.append(saveQuoteBtn, saveFloorBtn);

      const capRow2 = h('div', 'usb-bm-actions');
      capRow2.style.marginTop = '6px';
      const manualFloorBtn = h('button', 'dlb-btn is-sm', '按楼层号收藏');
      manualFloorBtn.type = 'button';
      const expBtn = h('button', 'dlb-btn is-sm', '导出收藏');
      expBtn.type = 'button';
      capRow2.append(manualFloorBtn, expBtn);

      const selPreview = h('div', 'usb-bm-sel-preview', '提示：在聊天中选中任意文字后拉开侧边栏点「收藏选中句子」，本模块不在聊天区弹出浮条，与 book-excerpt 书摘插件互不冲突。');
      capCard.append(capBtns, capRow2, selPreview);

      // Filter card
      const filterCard = h('div', 'dlb-card');
      const filterRow = h('div', 'usb-bm-filter-row');
      const searchIn = h('input', 'dlb-input');
      searchIn.type = 'search';
      searchIn.autocomplete = 'off';
      searchIn.placeholder = '搜索收藏内容、备注或角色…';
      searchIn.addEventListener('keydown', (e) => e.stopPropagation());
      searchIn.addEventListener('input', () => {
        searchKw = searchIn.value.trim().toLowerCase();
        renderList();
      });
      filterRow.append(searchIn);

      const segRow = h('div', 'usb-bm-seg-row');
      segRow.style.marginTop = '7px';
      const scopeSeg = h('div', 'dlb-seg');
      [
        { id: 'char', label: '当前角色' },
        { id: 'all', label: '全部角色' },
      ].forEach((sc) => {
        const b = h('button', 'dlb-seg-btn' + (scopeFilter === sc.id ? ' is-active' : ''), sc.label);
        b.type = 'button';
        b.dataset.sc = sc.id;
        b.addEventListener('click', () => {
          scopeFilter = sc.id;
          scopeSeg.querySelectorAll('.dlb-seg-btn').forEach((x) => x.classList.toggle('is-active', x.dataset.sc === scopeFilter));
          renderList();
        });
        scopeSeg.append(b);
      });

      const kindSeg = h('div', 'dlb-seg');
      [
        { id: 'all', label: '全部' },
        { id: 'quote', label: '句子' },
        { id: 'floor', label: '楼层' },
      ].forEach((kd) => {
        const b = h('button', 'dlb-seg-btn' + (kindFilter === kd.id ? ' is-active' : ''), kd.label);
        b.type = 'button';
        b.dataset.kd = kd.id;
        b.addEventListener('click', () => {
          kindFilter = kd.id;
          kindSeg.querySelectorAll('.dlb-seg-btn').forEach((x) => x.classList.toggle('is-active', x.dataset.kd === kindFilter));
          renderList();
        });
        kindSeg.append(b);
      });
      segRow.append(scopeSeg, kindSeg);
      filterCard.append(filterRow, segRow);

      const listBox = h('div', 'usb-bm-list');
      pane.append(capCard, filterCard, listBox);

      function openNotePopup(entry) {
        const title = h('div', 'dlb-pop-title', '编辑收藏备注');
        const inp = h('input', 'dlb-input');
        inp.type = 'text';
        inp.value = entry.note || '';
        inp.placeholder = '写一句备注或标签…';
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') okBtn.click();
        });
        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);
        const okBtn = h('button', 'dlb-btn is-primary', '保存');
        okBtn.type = 'button';
        okBtn.addEventListener('click', async () => {
          entry.note = inp.value.trim();
          await saveItems();
          closePopup();
          renderList();
          toast('已更新备注', 'success');
        });
        btns.append(cancelBtn, okBtn);
        showPopup([title, inp, btns]);
      }

      function openManualFloorPopup() {
        const title = h('div', 'dlb-pop-title', '按楼层号收藏');
        const numIn = h('input', 'dlb-input');
        numIn.type = 'number';
        numIn.min = '0';
        numIn.placeholder = '输入楼层号 (例如 12)';
        numIn.style.marginBottom = '8px';
        numIn.addEventListener('keydown', (e) => e.stopPropagation());

        const noteIn = h('input', 'dlb-input');
        noteIn.type = 'text';
        noteIn.placeholder = '备注（选填）';
        noteIn.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') okBtn.click();
        });

        const btns = h('div', 'dlb-pop-btns');
        const cancelBtn = h('button', 'dlb-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', closePopup);
        const okBtn = h('button', 'dlb-btn is-primary', '收藏该楼');
        okBtn.type = 'button';
        okBtn.addEventListener('click', async () => {
          const fid = parseInt(numIn.value, 10);
          if (!Number.isFinite(fid) || fid < 0) {
            toast('请输入有效的楼层号', 'warning');
            return;
          }
          const c = ctx();
          const chatArr = c && Array.isArray(c.chat) ? c.chat : [];
          let text = '';
          if (chatArr[fid] && typeof chatArr[fid].mes === 'string') {
            text = chatArr[fid].mes.trim();
          } else {
            const node = doc.querySelector(`#chat .mes[mesid="${fid}"] .mes_text`);
            if (node) text = String(node.innerText || node.textContent || '').trim();
          }
          if (!text) {
            toast(`未找到第 #${fid} 楼的文本内容`, 'warning');
            return;
          }
          items.unshift({
            id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: 'floor',
            mesId: fid,
            charName: getCurrentCharName() || '未知角色',
            chatId: (c && c.chatId) ? String(c.chatId) : '',
            text: text.slice(0, 600),
            note: noteIn.value.trim(),
            createdAt: Date.now(),
          });
          await saveItems();
          closePopup();
          renderList();
          toast(`已收藏第 #${fid} 楼`, 'success');
        });
        btns.append(cancelBtn, okBtn);
        showPopup([title, numIn, noteIn, btns]);
      }

      function syncSelPreview() {
        if (lastSelection.text) {
          const snippet = lastSelection.text.length > 60 ? `${lastSelection.text.slice(0, 60)}…` : lastSelection.text;
          selPreview.textContent = `已捕获选区${lastSelection.mesId >= 0 ? ` (#${lastSelection.mesId}楼)` : ''}：「${snippet}」`;
        } else {
          selPreview.textContent = '在聊天中选中文字后点「收藏选中句子」，不在聊天区弹浮条，与 book-excerpt 互不冲突。';
        }
      }

      function renderList() {
        syncSelPreview();
        const curChar = getCurrentCharName();
        let list = items.slice();
        if (scopeFilter === 'char' && curChar) {
          list = list.filter((it) => it.charName === curChar);
        }
        if (kindFilter !== 'all') {
          list = list.filter((it) => it.kind === kindFilter);
        }
        if (searchKw) {
          list = list.filter((it) =>
            String(it.text || '').toLowerCase().includes(searchKw) ||
            String(it.note || '').toLowerCase().includes(searchKw) ||
            String(it.charName || '').toLowerCase().includes(searchKw)
          );
        }

        listBox.textContent = '';
        if (!list.length) {
          listBox.append(h('div', 'dlb-empty', searchKw ? '没有匹配的收藏条目' : '暂无收藏\n可在上方收藏选中句子或当前楼层'));
          return;
        }

        const buildCard = (it, showCharBadge) => {
          const card = h('div', 'usb-bm-item');
          const head = h('div', 'usb-bm-item-head');
          const badges = h('div', 'usb-bm-badges');
          badges.append(
            h('span', 'usb-bm-badge' + (it.kind === 'quote' ? ' is-quote' : ''), it.kind === 'quote' ? '句子' : '楼层')
          );
          if (showCharBadge) badges.append(h('span', 'usb-bm-badge', it.charName || '未知角色'));
          if (it.mesId >= 0) badges.append(h('span', 'usb-bm-badge', `#${it.mesId}楼`));
          head.append(badges);

          const textEl = h('div', 'usb-bm-text', it.text || '');
          card.append(head, textEl);
          if (it.note) card.append(h('div', 'usb-bm-note', `备注：${it.note}`));

          const foot = h('div', 'usb-bm-foot');
          if (it.mesId >= 0) {
            const jmpBtn = h('button', 'dlb-btn is-sm is-primary', '跳转');
            jmpBtn.type = 'button';
            jmpBtn.addEventListener('click', async () => {
              toggleDrawer(false);
              const ok = await smartJumpToFloor(it.mesId);
              if (!ok) toast(`当前会话中未定位到 #${it.mesId} 楼`, 'warning');
            });
            foot.append(jmpBtn);
          }

          const copyBtn = h('button', 'dlb-btn is-sm', '复制');
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(it.text || '');
              toast('已复制到剪贴板', 'success');
            } catch (_) {
              toast('复制失败，请手动长按复制', 'warning');
            }
          });

          const noteBtn = h('button', 'dlb-btn is-sm', '备注');
          noteBtn.type = 'button';
          noteBtn.addEventListener('click', () => openNotePopup(it));

          const delBtn = h('button', 'dlb-btn is-sm is-danger');
          delBtn.type = 'button';
          delBtn.title = '删除收藏';
          delBtn.innerHTML = ICONS.trash;
          delBtn.addEventListener('click', async () => {
            items = items.filter((x) => x.id !== it.id);
            await saveItems();
            renderList();
            toast('已删除收藏', 'info');
          });

          foot.append(copyBtn, noteBtn, delBtn);
          card.append(foot);
          return card;
        };

        const groupMap = new Map();
        list.forEach((it) => {
          const cName = String(it.charName || '未知角色').trim() || '未知角色';
          if (!groupMap.has(cName)) groupMap.set(cName, []);
          groupMap.get(cName).push(it);
        });
        const charNames = Array.from(groupMap.keys()).sort((a, b) => {
          if (a === curChar) return -1;
          if (b === curChar) return 1;
          return 0;
        });

        const frag = doc.createDocumentFragment();
        charNames.forEach((cName) => {
          const groupItems = groupMap.get(cName) || [];
          const grpWrap = h('div', 'usb-bm-group');
          const isCollapsed = collapsedCharGroups.has(cName) && !searchKw;
          const grpHead = h('button', 'usb-bm-group-head');
          grpHead.type = 'button';
          const left = h('div', 'usb-bm-group-left');
          left.append(
            h('span', 'usb-bm-group-name', cName),
            h('span', 'usb-bm-group-cnt', `${groupItems.length} 条`)
          );
          if (curChar && cName === curChar) {
            left.append(h('span', 'usb-bm-badge is-quote', '当前'));
          }
          grpHead.append(left);

          const grpBody = h('div', 'usb-bm-group-body' + (isCollapsed ? ' is-collapsed' : ''));
          groupItems.forEach((it) => grpBody.append(buildCard(it, false)));

          grpHead.addEventListener('click', () => {
            if (collapsedCharGroups.has(cName)) collapsedCharGroups.delete(cName);
            else collapsedCharGroups.add(cName);
            const nowCol = collapsedCharGroups.has(cName);
            grpBody.classList.toggle('is-collapsed', nowCol);
          });

          grpWrap.append(grpHead, grpBody);
          frag.append(grpWrap);
        });
        listBox.append(frag);
      }

      saveQuoteBtn.addEventListener('click', async () => {
        onSelectionChange();
        if (!lastSelection.text) {
          toast('请先在聊天正文中选中一段文字，再点此收藏', 'warning');
          return;
        }
        items.unshift({
          id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'quote',
          mesId: lastSelection.mesId,
          charName: lastSelection.charName || getCurrentCharName() || '未知角色',
          chatId: lastSelection.chatId || '',
          text: lastSelection.text,
          note: '',
          createdAt: Date.now(),
        });
        lastSelection = { text: '', mesId: -1, charName: '', chatId: '' };
        await saveItems();
        renderList();
        toast('已收藏选中句子', 'success');
      });

      saveFloorBtn.addEventListener('click', async () => {
        const node = getVisibleFloorNode();
        if (!node) {
          toast('当前屏幕未检测到消息楼层', 'warning');
          return;
        }
        const fid = parseInt(node.getAttribute('mesid'), 10);
        const mesTextEl = node.querySelector('.mes_text');
        const text = String((mesTextEl ? (mesTextEl.innerText || mesTextEl.textContent) : '') || '').trim();
        if (!text) {
          toast('该楼层没有可收藏的文本内容', 'warning');
          return;
        }
        const c = ctx();
        items.unshift({
          id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'floor',
          mesId: Number.isFinite(fid) ? fid : -1,
          charName: getCurrentCharName() || '未知角色',
          chatId: (c && c.chatId) ? String(c.chatId) : '',
          text: text.slice(0, 600),
          note: '',
          createdAt: Date.now(),
        });
        await saveItems();
        renderList();
        toast(`已收藏当前第 #${fid} 楼`, 'success');
      });

      manualFloorBtn.addEventListener('click', openManualFloorPopup);
      expBtn.addEventListener('click', () => {
        if (!items.length) { toast('暂无可导出的收藏', 'warning'); return; }
        const blob = new Blob([JSON.stringify({ type: 'usb-bookmarks-backup', version: '1.0', exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = `SidebarStudio_句楼收藏_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        win.setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(`已导出 ${items.length} 条收藏`, 'success');
      });

      loadItems().then(renderList);

      return {
        pane,
        onShow: async () => {
          await loadItems();
          renderList();
        },
        onChatChange: renderList,
        dispose() {
          doc.removeEventListener('selectionchange', onSelectionChange);
        },
      };
    },
  };

  const host = (typeof window !== 'undefined' && window.__USB_STUDIO_HOST__)
    || (typeof parent !== 'undefined' && parent.__USB_STUDIO_HOST__);
  if (host && typeof host.registerModule === 'function') {
    host.registerModule(MOD_DEF);
  }
})();
