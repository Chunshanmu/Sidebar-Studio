(function registerFloorJumpModule() {
  'use strict';

  const MOD_DEF = {
    id: 'floor-jump',
    tabId: 'mod_jump',
    label: 'Jump',
    zhLabel: '楼层跳转',
    version: '1.2',
    description: '一键回首楼、到底部、跳转指定楼层与分段锚点',
    mount(api) {
      const { h, doc, win, ctx, toast, DRAWER_ID, registerStyle, toggleDrawer } = api;

      registerStyle('usb-mod-floor-jump-style', `
#${DRAWER_ID} .usb-jmp-stats {
  display: grid !important;
  grid-template-columns: 1fr 1fr !important;
  gap: 7px !important;
}
#${DRAWER_ID} .usb-jmp-stat-box {
  padding: 8px 10px !important;
  border-radius: 9px !important;
  background: var(--dlb-surface) !important;
  border: 1px solid var(--dlb-border) !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 2px !important;
}
#${DRAWER_ID} .usb-jmp-stat-k {
  font-size: 10px !important;
  color: var(--dlb-ink-muted) !important;
}
#${DRAWER_ID} .usb-jmp-stat-v {
  font-size: 15px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  line-height: 1.25 !important;
}
#${DRAWER_ID} .usb-jmp-quick {
  display: grid !important;
  grid-template-columns: 1fr 1fr !important;
  gap: 8px !important;
}
#${DRAWER_ID} .usb-jmp-quick .dlb-btn {
  width: 100% !important;
  height: 34px !important;
  justify-content: center !important;
}
#${DRAWER_ID} .usb-jmp-input-row {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-jmp-input-row .dlb-input {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  text-align: center !important;
  font-weight: 600 !important;
}
#${DRAWER_ID} .usb-jmp-step {
  width: 32px !important;
  height: 31px !important;
  padding: 0 !important;
  border-radius: 8px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-size: 14px !important;
  font-weight: 700 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  flex-shrink: 0 !important;
}
#${DRAWER_ID} .usb-jmp-step:hover {
  border-color: var(--dlb-border-strong) !important;
  background: var(--dlb-accent-soft) !important;
}
#${DRAWER_ID} .usb-jmp-chips {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
}
#${DRAWER_ID} .usb-jmp-chip {
  height: 28px !important;
  padding: 0 10px !important;
  border-radius: 999px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease !important;
}
#${DRAWER_ID} .usb-jmp-chip:hover {
  background: var(--dlb-accent-soft) !important;
  border-color: var(--dlb-accent) !important;
  color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-jmp-rec-chip {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  height: 28px !important;
  padding: 0 7px 0 10px !important;
  border-radius: 999px !important;
  border: 1px solid var(--dlb-border) !important;
  background: var(--dlb-surface) !important;
  color: var(--dlb-ink) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease !important;
}
#${DRAWER_ID} .usb-jmp-rec-chip:hover {
  background: var(--dlb-accent-soft) !important;
  border-color: var(--dlb-accent) !important;
  color: var(--dlb-accent) !important;
}
#${DRAWER_ID} .usb-jmp-rec-del {
  width: 16px !important;
  height: 16px !important;
  border-radius: 50% !important;
  border: none !important;
  background: transparent !important;
  color: var(--dlb-ink-muted) !important;
  font-size: 12px !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  padding: 0 !important;
}
#${DRAWER_ID} .usb-jmp-rec-del:hover {
  background: var(--dlb-border) !important;
  color: var(--dlb-ink) !important;
}
#${DRAWER_ID} .usb-jmp-sec-t {
  font-size: 11.5px !important;
  font-weight: 700 !important;
  color: var(--dlb-ink) !important;
  margin-bottom: 7px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
}
#${DRAWER_ID} .usb-jmp-hint {
  font-size: 10.5px !important;
  color: var(--dlb-ink-muted) !important;
  line-height: 1.5 !important;
}
      `);

      const pane = h('div', 'dlb-pane');
      const recentFloors = [];

      const statCard = h('div', 'dlb-card');
      const statHead = h('div', 'usb-jmp-sec-t');
      const charLbl = h('span', null, '当前会话楼层');
      const refreshBtn = h('button', 'dlb-btn is-sm', '刷新');
      refreshBtn.type = 'button';
      statHead.append(charLbl, refreshBtn);

      const statsGrid = h('div', 'usb-jmp-stats');
      const totalBox = h('div', 'usb-jmp-stat-box');
      const totalVal = h('div', 'usb-jmp-stat-v', '0 层');
      totalBox.append(h('div', 'usb-jmp-stat-k', '总楼层数（0 起计）'), totalVal);

      const visBox = h('div', 'usb-jmp-stat-box');
      const visVal = h('div', 'usb-jmp-stat-v', '-');
      visBox.append(h('div', 'usb-jmp-stat-k', '当前屏幕所在楼层'), visVal);
      statsGrid.append(totalBox, visBox);

      const quickRow = h('div', 'usb-jmp-quick');
      quickRow.style.marginTop = '8px';
      const toTopBtn = h('button', 'dlb-btn is-primary', '回到首楼 (#0)');
      toTopBtn.type = 'button';
      const toBotBtn = h('button', 'dlb-btn', '跳到最新楼');
      toBotBtn.type = 'button';
      quickRow.append(toTopBtn, toBotBtn);
      statCard.append(statHead, statsGrid, quickRow);

      const targetCard = h('div', 'dlb-card');
      const targetHead = h('div', 'usb-jmp-sec-t');
      targetHead.append(h('span', null, '跳转指定楼层'));
      const zeroBtn = h('button', 'dlb-btn is-sm', '一键归零');
      zeroBtn.type = 'button';
      zeroBtn.title = '将楼层输入框重置为 0';
      targetHead.append(zeroBtn);
      targetCard.append(targetHead);
      const inputRow = h('div', 'usb-jmp-input-row');
      const minusBtn = h('button', 'usb-jmp-step', '−');
      minusBtn.type = 'button';
      const floorIn = h('input', 'dlb-input');
      floorIn.type = 'number';
      floorIn.min = '0';
      floorIn.step = '1';
      floorIn.placeholder = '输入楼层号 (0~N)';
      floorIn.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') goBtn.click();
      });
      const plusBtn = h('button', 'usb-jmp-step', '+');
      plusBtn.type = 'button';
      const goBtn = h('button', 'dlb-btn is-primary', '跳转');
      goBtn.type = 'button';
      goBtn.style.flex = '0 0 auto';
      inputRow.append(minusBtn, floorIn, plusBtn, goBtn);

      const hintEl = h('div', 'usb-jmp-hint', '若目标楼层较早尚未加载到页面，脚本会自动展开历史消息并定位。');
      hintEl.style.marginTop = '7px';
      targetCard.append(inputRow, hintEl);

      const anchorCard = h('div', 'dlb-card');
      anchorCard.append(h('div', 'usb-jmp-sec-t', '分段快捷锚点'));
      const anchorChips = h('div', 'usb-jmp-chips');
      anchorCard.append(anchorChips);

      const recentCard = h('div', 'dlb-card');
      const recentHead = h('div', 'usb-jmp-sec-t');
      recentHead.append(h('span', null, '本次跳转记录'));
      const clearRecentBtn = h('button', 'dlb-btn is-sm', '清空');
      clearRecentBtn.type = 'button';
      clearRecentBtn.title = '清空本次跳转记录';
      recentHead.append(clearRecentBtn);
      const recentChips = h('div', 'usb-jmp-chips');
      recentCard.append(recentHead, recentChips);

      pane.append(statCard, targetCard, anchorCard, recentCard);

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

          // 1) 优先直接调用酒馆原生 showMoreMessages 接口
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

          // 2) 直接使用酒馆核心渲染接口 ctx().addOneMessage 分批补齐历史楼层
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

          // 3) 兜底模拟点击 Show more messages 按钮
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

      function getChatMetrics() {
        const c = ctx();
        const chatArr = c && Array.isArray(c.chat) ? c.chat : [];
        const domNodes = Array.from(doc.querySelectorAll('#chat .mes[mesid]'));
        let maxId = chatArr.length > 0 ? chatArr.length - 1 : -1;
        domNodes.forEach((n) => {
          const id = parseInt(n.getAttribute('mesid'), 10);
          if (Number.isFinite(id) && id > maxId) maxId = id;
        });

        // Detect floor currently closest to top third of viewport
        let curVis = -1;
        const targetY = (win.innerHeight || 700) * 0.28;
        let bestDist = Infinity;
        for (const n of domNodes) {
          const rect = n.getBoundingClientRect();
          if (rect.bottom < 0 || rect.top > (win.innerHeight || 900)) continue;
          const dist = Math.abs(rect.top - targetY);
          if (dist < bestDist) {
            bestDist = dist;
            curVis = parseInt(n.getAttribute('mesid'), 10);
          }
        }
        const charName = (c && c.name2) ? String(c.name2) : '当前会话';
        return { totalCount: maxId + 1, maxId, curVis, charName };
      }

      function recordRecent(id) {
        const idx = recentFloors.indexOf(id);
        if (idx >= 0) recentFloors.splice(idx, 1);
        recentFloors.unshift(id);
        if (recentFloors.length > 8) recentFloors.length = 8;
      }

      async function doJump(targetId) {
        const { maxId } = getChatMetrics();
        if (maxId < 0) {
          toast('当前聊天还没有消息楼层', 'warning');
          return;
        }
        const clamped = Math.max(0, Math.min(maxId, Math.floor(Number(targetId) || 0)));
        recordRecent(clamped);
        toggleDrawer(false);
        const ok = await smartJumpToFloor(clamped);
        if (ok) {
          toast(`已跳转至第 #${clamped} 楼`, 'success');
        } else {
          toast(`未能定位第 #${clamped} 楼，请先在聊天顶部加载更多历史消息`, 'warning');
        }
      }

      function render() {
        const { totalCount, maxId, curVis, charName } = getChatMetrics();
        charLbl.textContent = `${charName} · 楼层概览`;
        totalVal.textContent = totalCount > 0 ? `${totalCount} 层 (#0–#${maxId})` : '暂无消息';
        visVal.textContent = curVis >= 0 ? `#${curVis} 楼` : '-';
        floorIn.max = String(Math.max(0, maxId));
        if (!floorIn.value && curVis >= 0) floorIn.value = String(curVis);

        anchorChips.textContent = '';
        if (maxId < 0) {
          anchorChips.append(h('span', 'usb-jmp-hint', '进入任意角色聊天后即可生成快捷锚点'));
        } else {
          const marks = new Set([0, maxId]);
          if (maxId >= 4) {
            marks.add(Math.round(maxId * 0.25));
            marks.add(Math.round(maxId * 0.5));
            marks.add(Math.round(maxId * 0.75));
          }
          if (maxId >= 20) {
            const step = maxId > 120 ? 50 : (maxId > 50 ? 20 : 10);
            for (let f = step; f < maxId; f += step) marks.add(f);
          }
          Array.from(marks).sort((a, b) => a - b).forEach((f) => {
            const lbl = f === 0 ? '首楼 #0' : (f === maxId ? `最新 #${f}` : `#${f}`);
            const chip = h('button', 'usb-jmp-chip', lbl);
            chip.type = 'button';
            chip.addEventListener('click', () => doJump(f));
            anchorChips.append(chip);
          });
        }

        clearRecentBtn.disabled = recentFloors.length === 0;
        recentChips.textContent = '';
        if (!recentFloors.length) {
          recentChips.append(h('span', 'usb-jmp-hint', '暂无跳转记录'));
        } else {
          recentFloors.forEach((f) => {
            const chip = h('div', 'usb-jmp-rec-chip');
            const lbl = h('span', null, `#${f} 楼`);
            const del = h('button', 'usb-jmp-rec-del', '×');
            del.type = 'button';
            del.title = `删除 #${f} 楼记录`;
            del.addEventListener('click', (e) => {
              e.stopPropagation();
              const idx = recentFloors.indexOf(f);
              if (idx >= 0) recentFloors.splice(idx, 1);
              render();
            });
            chip.append(lbl, del);
            chip.addEventListener('click', () => doJump(f));
            recentChips.append(chip);
          });
        }
      }

      refreshBtn.addEventListener('click', render);
      zeroBtn.addEventListener('click', () => {
        floorIn.value = '0';
        toast('已归零为 #0 楼', 'info');
      });
      clearRecentBtn.addEventListener('click', () => {
        if (!recentFloors.length) return;
        recentFloors.length = 0;
        render();
        toast('已清空本次跳转记录', 'info');
      });
      toTopBtn.addEventListener('click', () => doJump(0));
      toBotBtn.addEventListener('click', () => {
        const { maxId } = getChatMetrics();
        if (maxId >= 0) doJump(maxId);
      });
      minusBtn.addEventListener('click', () => {
        const cur = parseInt(floorIn.value || '0', 10) || 0;
        floorIn.value = String(Math.max(0, cur - 1));
      });
      plusBtn.addEventListener('click', () => {
        const { maxId } = getChatMetrics();
        const cur = parseInt(floorIn.value || '0', 10) || 0;
        floorIn.value = String(Math.min(Math.max(0, maxId), cur + 1));
      });
      goBtn.addEventListener('click', () => {
        if (floorIn.value === '') {
          toast('请先输入目标楼层号', 'warning');
          return;
        }
        doJump(parseInt(floorIn.value, 10));
      });

      return {
        pane,
        onShow: render,
        onChatChange: render,
        dispose() {},
      };
    },
  };

  const host = (typeof window !== 'undefined' && window.__USB_STUDIO_HOST__)
    || (typeof parent !== 'undefined' && parent.__USB_STUDIO_HOST__);
  if (host && typeof host.registerModule === 'function') {
    host.registerModule(MOD_DEF);
  }
})();
