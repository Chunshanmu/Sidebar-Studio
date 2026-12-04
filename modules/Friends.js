// SidebarStudio 扩展模块 · 好友列表 (Friends)
// 上传至 GitHub 仓库 modules/friends.js 即可在侧边栏 ≡ 菜单一键加载或热更新
(function () {
  'use strict';
  const host = (window.parent && window.parent.__USB_STUDIO_HOST__) || window.__USB_STUDIO_HOST__;
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'friends',
    tabId: 'friends',
    label: 'Friends',
    zhLabel: '好友列表',
    version: '1.0',
    mount(api) {
      const {
        h, doc, win, ctx, toast, ICONS, MENU_BARS_ICON,
        showPopup, closePopup, toggleDrawer,
        closeAllStripPopovers, populateStripPopover,
      } = api;

      let lastFriendsSig = '';
      const M_STATE = {
        friendFilter: '',
        friendTagId: 'ALL',
        gachaPoolKey: 'ALL',
        lastGachaId: '',
        get friendLayout() {
          return api.getUiPref('friendLayout', 'list');
        },
        set friendLayout(val) {
          api.setUiPref('friendLayout', val);
        },
        get gachaAnimEnabled() {
          return api.getUiPref('gachaAnimEnabled', true);
        },
        set gachaAnimEnabled(val) {
          api.setUiPref('gachaAnimEnabled', val);
        },
      };
      const M_UI = {};

  function getTagsAndMap() {
    const c = ctx();
    const tags = (c && Array.isArray(c.tags) && c.tags) || (Array.isArray(win.tags) ? win.tags : []);
    const tagMap = (c && c.tagMap && typeof c.tagMap === 'object' && c.tagMap) || (win.tag_map && typeof win.tag_map === 'object' ? win.tag_map : {});
    return { tags, tagMap };
  }

  async function selectFriendCharacter(charIdx, isGroup, groupId) {
    const c = ctx();
    try {
      if (isGroup) {
        if (c && typeof c.openGroupById === 'function') {
          await c.openGroupById(groupId);
        } else {
          const domGrp = doc.querySelector(`.group_select[grid="${groupId}"]`);
          if (domGrp) domGrp.click();
        }
      } else {
        if (c && typeof c.selectCharacterById === 'function') {
          await c.selectCharacterById(String(charIdx));
        } else {
          const domCh = doc.querySelector(`.character_select[chid="${charIdx}"]`);
          if (domCh) domCh.click();
        }
      }
      toggleDrawer(false);
    } catch (_) {
      toast('切换角色失败', 'warning');
    }
  }


  function getFriendGachaData() {
    const c = ctx();
    const chars = c && Array.isArray(c.characters) ? c.characters : [];
    const { tags, tagMap } = getTagsAndMap();
    const tagNameById = new Map();
    tags.forEach((t) => {
      if (t && t.id != null) tagNameById.set(String(t.id), String(t.name || ''));
    });

    const allChars = [];
    const tagCounts = new Map();
    let favCount = 0;
    let untaggedCount = 0;

    chars.forEach((ch, idx) => {
      if (!ch || !ch.name) return;
      const isFav = ch.fav === true || ch.fav === 'true';
      const rawTagIds = Array.isArray(tagMap[ch.avatar]) ? tagMap[ch.avatar].map(String) : [];
      const validTagIds = rawTagIds.filter((tid) => tagNameById.has(tid));
      const tagNames = validTagIds.map((tid) => tagNameById.get(tid)).filter(Boolean);
      const thumb = c.getThumbnailUrl
        ? c.getThumbnailUrl('avatar', ch.avatar)
        : `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`;
      if (isFav) favCount++;
      if (validTagIds.length === 0) untaggedCount++;
      validTagIds.forEach((tid) => tagCounts.set(tid, (tagCounts.get(tid) || 0) + 1));
      allChars.push({
        charIdx: idx,
        id: ch.avatar || String(idx),
        name: ch.name,
        fav: isFav,
        thumb,
        validTagIds,
        tagNames,
      });
    });

    const poolOptions = [
      { key: 'ALL', label: '全部角色', count: allChars.length },
    ];
    if (favCount > 0) poolOptions.push({ key: 'FAV', label: '收藏角色 (Fav)', count: favCount });
    if (untaggedCount > 0) poolOptions.push({ key: 'UNTAGGED', label: '未分类', count: untaggedCount });
    tags.forEach((t) => {
      if (!t || t.id == null) return;
      const tid = String(t.id);
      const cnt = tagCounts.get(tid) || 0;
      if (cnt > 0) poolOptions.push({ key: tid, label: String(t.name || tid), count: cnt });
    });

    const getPoolByKey = (key) => {
      if (key === 'FAV') return allChars.filter((it) => it.fav);
      if (key === 'UNTAGGED') return allChars.filter((it) => it.validTagIds.length === 0);
      if (key && key !== 'ALL') {
        const hit = allChars.filter((it) => it.validTagIds.includes(key));
        if (hit.length) return hit;
      }
      return allChars;
    };

    return { allChars, poolOptions, getPoolByKey };
  }

  function openFriendGachaPopup() {
    const { allChars, poolOptions, getPoolByKey } = getFriendGachaData();
    if (!allChars.length) {
      toast('当前没有可抽取的角色卡', 'warning');
      return;
    }

    const preferredKey = M_STATE.gachaPoolKey || M_STATE.friendTagId || 'ALL';
    let activePoolKey = poolOptions.some((o) => o.key === preferredKey) ? preferredKey : 'ALL';
    let rollTimer = null;
    let rollToken = 0;
    let winner = null;
    let hasDrawn = false;

    const cancelActiveRoll = () => {
      rollToken++;
      if (rollTimer) {
        clearTimeout(rollTimer);
        rollTimer = null;
      }
    };

    const head = h('div', 'usb-gacha-head');
    const titleEl = h('div', 'dlb-pop-title', '角色卡抽卡');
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

    const syncPoolTriggerLabel = () => {
      const opt = getActivePoolOpt();
      poolLabel.textContent = `${opt.label} · ${opt.count} 位`;
    };

    const renderPoolDropdown = () => {
      poolDd.textContent = '';
      poolOptions.forEach((opt) => {
        const b = h('button', 'usb-gacha-pool-opt' + (opt.key === activePoolKey ? ' is-active' : ''));
        b.type = 'button';
        const nm = h('span', null, opt.label);
        nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const cnt = h('span', 'usb-gacha-pool-opt-cnt', `${opt.count} 位`);
        b.append(nm, cnt);
        b.addEventListener('click', () => {
          activePoolKey = opt.key;
          M_STATE.gachaPoolKey = opt.key;
          syncPoolTriggerLabel();
          poolDd.classList.remove('is-open');
          if (!hasDrawn) renderIdleState();
        });
        poolDd.append(b);
      });
    };

    poolTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !poolDd.classList.contains('is-open');
      if (willOpen) renderPoolDropdown();
      poolDd.classList.toggle('is-open', willOpen);
    });
    poolWrap.append(poolTrigger, poolDd);

    const animBtn = h('button', 'usb-gacha-anim-btn' + (M_STATE.gachaAnimEnabled !== false ? ' is-checked' : ''));
    animBtn.type = 'button';
    animBtn.title = '开启或关闭抽卡洗牌动画';
    animBtn.append(h('span', null, '动画'), h('span', 'dlb-tabs-menu-toggle'));
    animBtn.addEventListener('click', () => {
      M_STATE.gachaAnimEnabled = !(M_STATE.gachaAnimEnabled !== false);
      animBtn.classList.toggle('is-checked', M_STATE.gachaAnimEnabled);
      api.persistUiPrefs();
    });

    toolbar.append(poolWrap, animBtn);

    const stage = h('div', 'usb-gacha-stage');
    stage.addEventListener('click', () => poolDd.classList.remove('is-open'));
    const avWrap = h('div', 'usb-gacha-avatar is-idle');
    const avImg = h('img');
    avImg.alt = '';
    const idleIco = h('div', 'usb-gacha-idle-ico');
    idleIco.innerHTML = `<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/></svg>`;
    avWrap.append(idleIco);
    const nameEl = h('div', 'usb-gacha-name', '点击开始抽卡');
    const tagsEl = h('div', 'usb-gacha-tags');
    stage.append(avWrap, nameEl, tagsEl);

    const actRow = h('div', 'usb-gacha-actions');
    const drawBtn = h('button', 'dlb-btn is-primary', '开始抽卡');
    drawBtn.type = 'button';
    const chatBtn = h('button', 'dlb-btn', '立即聊天');
    chatBtn.type = 'button';
    chatBtn.disabled = true;
    actRow.append(drawBtn, chatBtn);

    const renderIdleState = () => {
      cancelActiveRoll();
      winner = null;
      hasDrawn = false;
      avWrap.className = 'usb-gacha-avatar is-idle';
      avWrap.textContent = '';
      avWrap.append(idleIco);
      nameEl.textContent = '准备抽取角色卡';
      tagsEl.textContent = '';
      const opt = getActivePoolOpt();
      tagsEl.append(h('span', 'usb-gacha-tag', `卡池：${opt.label} (${opt.count} 位)`));
      drawBtn.textContent = '开始抽卡';
      drawBtn.classList.add('is-primary');
      drawBtn.disabled = false;
      chatBtn.classList.remove('is-primary');
      chatBtn.disabled = true;
    };

    const renderCandidate = (item, mode) => {
      avWrap.classList.remove('is-idle', 'is-rolling', 'is-tick', 'is-reveal');
      if (avImg.parentNode !== avWrap) {
        avWrap.textContent = '';
        avWrap.append(avImg);
      }
      avImg.src = item.thumb || '';
      void avWrap.offsetWidth;
      if (mode === 'tick') avWrap.classList.add('is-tick');
      else if (mode === 'reveal') avWrap.classList.add('is-reveal');

      nameEl.textContent = item.fav ? `★ ${item.name}` : item.name;
      tagsEl.textContent = '';
      if (mode === 'tick') {
        tagsEl.append(h('span', 'usb-gacha-tag', '命运洗牌中…'));
      } else {
        const showTags = item.tagNames.slice(0, 4);
        if (showTags.length) {
          showTags.forEach((tn) => tagsEl.append(h('span', 'usb-gacha-tag', tn)));
        } else {
          tagsEl.append(h('span', 'usb-gacha-tag', '未分类角色'));
        }
      }
    };

    const buildRollSequence = (pool, finalWinner, count) => {
      const seq = [];
      let prevId = M_STATE.lastGachaId || '';
      for (let i = 0; i < count; i++) {
        let choices = pool.filter((it) => it.id !== prevId);
        if (i === count - 1) {
          const avoidWinner = choices.filter((it) => it.id !== finalWinner.id);
          if (avoidWinner.length) choices = avoidWinner;
        }
        if (!choices.length) choices = pool;
        const pick = choices[Math.floor(Math.random() * choices.length)];
        seq.push(pick);
        prevId = pick.id;
      }
      return seq;
    };

    const runRoll = () => {
      cancelActiveRoll();
      const myToken = rollToken;
      const pool = getPoolByKey(activePoolKey);
      if (!pool.length) {
        toast('该分组下暂无可抽取的角色卡', 'warning');
        return;
      }
      let candidates = pool;
      if (pool.length > 1 && M_STATE.lastGachaId) {
        const nonRepeat = pool.filter((it) => it.id !== M_STATE.lastGachaId);
        if (nonRepeat.length) candidates = nonRepeat;
      }
      winner = candidates[Math.floor(Math.random() * candidates.length)];
      M_STATE.lastGachaId = winner.id;
      hasDrawn = true;

      const finishReveal = () => {
        if (myToken !== rollToken) return;
        renderCandidate(winner, 'reveal');
        drawBtn.textContent = '再抽一次';
        drawBtn.classList.remove('is-primary');
        drawBtn.disabled = false;
        chatBtn.classList.add('is-primary');
        chatBtn.disabled = false;
      };

      if (M_STATE.gachaAnimEnabled === false || pool.length === 1) {
        finishReveal();
        return;
      }

      drawBtn.disabled = true;
      chatBtn.disabled = true;
      const delays = [52, 56, 62, 70, 82, 96, 118, 148, 185];
      const seq = buildRollSequence(pool, winner, delays.length);

      // Pre-warm thumbnails for smooth frame-by-frame playback on every roll
      const preloadList = seq.concat([winner]);
      preloadList.forEach((it) => {
        if (it && it.thumb) {
          const pre = new Image();
          pre.src = it.thumb;
        }
      });

      let stepIdx = 0;
      const stepNext = () => {
        if (myToken !== rollToken) return;
        if (stepIdx >= seq.length) {
          rollTimer = null;
          finishReveal();
          return;
        }
        renderCandidate(seq[stepIdx], 'tick');
        const waitMs = delays[stepIdx] || 80;
        stepIdx++;
        rollTimer = win.setTimeout(stepNext, waitMs);
      };
      stepNext();
    };

    drawBtn.addEventListener('click', () => {
      poolDd.classList.remove('is-open');
      runRoll();
    });
    chatBtn.addEventListener('click', async () => {
      if (!winner) return;
      cancelActiveRoll();
      closePopup();
      await selectFriendCharacter(winner.charIdx, false, '');
    });

    syncPoolTriggerLabel();
    renderIdleState();
    showPopup([head, toolbar, stage, actRow]);
  }

  function renderFriendsPage(force = false) {
    if (!M_UI.friendList || !M_UI.friendTagStrip) return;
    const c = ctx();
    const chars = c && Array.isArray(c.characters) ? c.characters : [];
    const groups = c && Array.isArray(c.groups) ? c.groups : [];
    const fSig = `${chars.length}|${groups.length}|${c?.characterId ?? ''}|${c?.groupId ?? ''}|${M_STATE.friendTagId}|${M_STATE.friendFilter}|${M_STATE.friendLayout}`;
    if (!force && M_UI.friendList.childNodes.length > 0 && TAB_RENDER_SIG.get('friends') === fSig) return;
    TAB_RENDER_SIG.set('friends', fSig);
    const { tags, tagMap } = getTagsAndMap();

    const tagNameById = new Map();
    tags.forEach((t) => {
      if (t && t.id != null) tagNameById.set(String(t.id), String(t.name || ''));
    });

    const curCharId = c && c.characterId != null ? Number(c.characterId) : -1;
    const curGroupId = c && c.groupId ? String(c.groupId) : '';

    const allItems = [];
    chars.forEach((ch, idx) => {
      if (!ch || !ch.name) return;
      const isFav = ch.fav === true || ch.fav === 'true';
      const rawTagIds = Array.isArray(tagMap[ch.avatar]) ? tagMap[ch.avatar].map(String) : [];
      const tagNames = rawTagIds.map((tid) => tagNameById.get(tid)).filter(Boolean);
      const thumb = c.getThumbnailUrl
        ? c.getThumbnailUrl('avatar', ch.avatar)
        : `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`;
      allItems.push({
        isGroup: false,
        charIdx: idx,
        id: ch.avatar,
        name: ch.name,
        fav: isFav,
        isCurrent: !curGroupId && curCharId === idx,
        thumb,
        tagIds: rawTagIds,
        tagNames,
        lastChat: Number(ch.date_last_chat) || 0,
      });
    });

    groups.forEach((grp) => {
      if (!grp || !grp.name) return;
      const isFav = grp.fav === true || grp.fav === 'true';
      const rawTagIds = Array.isArray(tagMap[grp.id]) ? tagMap[grp.id].map(String) : [];
      const tagNames = rawTagIds.map((tid) => tagNameById.get(tid)).filter(Boolean);
      allItems.push({
        isGroup: true,
        groupId: grp.id,
        id: grp.id,
        name: grp.name,
        fav: isFav,
        isCurrent: curGroupId === String(grp.id),
        thumb: grp.avatar_url || '',
        tagIds: rawTagIds,
        tagNames: ['群聊', ...tagNames],
        lastChat: Number(grp.date_last_chat) || 0,
      });
    });

    const tagCounts = new Map();
    let favCount = 0;
    let untaggedCount = 0;
    allItems.forEach((it) => {
      if (it.fav) favCount++;
      const validTags = it.tagIds.filter((tid) => tagNameById.has(tid));
      it.validTagIds = validTags;
      if (validTags.length === 0) untaggedCount++;
      validTags.forEach((tid) => {
        tagCounts.set(tid, (tagCounts.get(tid) || 0) + 1);
      });
    });

    M_UI.friendTagStrip.textContent = '';
    const friendPopItems = [];
    const addChip = (label, key, iconHtml = '', popName = '', popBadge = '') => {
      friendPopItems.push({ key, label: popName || label, badge: popBadge });
      const btn = h('button', 'dlb-tag-chip' + (M_STATE.friendTagId === key ? ' is-active' : ''));
      btn.type = 'button';
      if (iconHtml) btn.innerHTML = `${iconHtml}<span>${label}</span>`;
      else btn.textContent = label;
      btn.addEventListener('click', () => {
        M_STATE.friendTagId = M_STATE.friendTagId === key && key !== 'ALL' ? 'ALL' : key;
        closeAllStripPopovers('');
        renderFriendsPage();
      });
      M_UI.friendTagStrip.append(btn);
    };
    addChip(`All · ${allItems.length}`, 'ALL', '', '全部好友 (All)', String(allItems.length));
    if (favCount > 0) addChip(`Fav · ${favCount}`, 'FAV', ICONS.star, '收藏好友 (Fav)', String(favCount));
    if (untaggedCount > 0) addChip(`未分类 · ${untaggedCount}`, 'UNTAGGED', '', '未分类', String(untaggedCount));
    tags.forEach((t) => {
      if (!t || t.id == null) return;
      const tid = String(t.id);
      const cnt = tagCounts.get(tid) || 0;
      if (cnt > 0) addChip(`${t.name} · ${cnt}`, tid, '', t.name, String(cnt));
    });
    populateStripPopover(M_UI.friendTagPopover, friendPopItems, M_STATE.friendTagId, (pickedKey) => {
      M_STATE.friendTagId = pickedKey;
      renderFriendsPage();
    });

    const q = M_STATE.friendFilter.trim().toLowerCase();
    let filtered = allItems;
    if (M_STATE.friendTagId === 'FAV') {
      filtered = filtered.filter((it) => it.fav);
    } else if (M_STATE.friendTagId === 'UNTAGGED') {
      filtered = filtered.filter((it) => it.validTagIds.length === 0);
    } else if (M_STATE.friendTagId !== 'ALL') {
      filtered = filtered.filter((it) => it.validTagIds.includes(M_STATE.friendTagId));
    }
    if (q) {
      filtered = filtered.filter(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          it.tagNames.some((tn) => tn.toLowerCase().includes(q))
      );
    }

    filtered.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.fav !== b.fav) return a.fav ? -1 : 1;
      if (b.lastChat !== a.lastChat) return b.lastChat - a.lastChat;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    const isGrid = M_STATE.friendLayout === 'grid';
    M_UI.friendList.classList.toggle('is-grid', isGrid);
    M_UI.friendList.classList.toggle('is-list', !isGrid);
    if (M_UI.friendLayoutBtn) {
      M_UI.friendLayoutBtn.innerHTML = isGrid ? ICONS.layoutList : ICONS.layoutGrid;
      M_UI.friendLayoutBtn.title = isGrid ? '切换为列表排布' : '切换为方形网格排布';
      M_UI.friendLayoutBtn.setAttribute('aria-label', M_UI.friendLayoutBtn.title);
    }

    M_UI.friendList.textContent = '';
    if (!filtered.length) {
      M_UI.friendList.append(h('li', 'dlb-empty', q ? '没有找到匹配的好友或标签' : '暂无可显示的角色列表'));
      return;
    }

    const frag = doc.createDocumentFragment();
    filtered.forEach((it) => {
      const li = h('li', 'dlb-friend-item' + (it.isCurrent ? ' is-current' : ''));
      li.title = it.name;

      const avWrap = h('div', 'dlb-friend-av');
      if (it.thumb) {
        const img = h('img');
        img.src = it.thumb;
        img.alt = it.name;
        img.loading = 'lazy';
        avWrap.append(img);
      }
      if (it.fav) {
        const mark = h('span', 'dlb-friend-fav-mark');
        mark.innerHTML = ICONS.star;
        avWrap.append(mark);
      }
      if (it.isCurrent) {
        avWrap.append(h('span', 'dlb-friend-cur-dot', '当前'));
      }

      const info = h('div', 'dlb-friend-info');
      info.append(h('span', 'dlb-friend-name', it.name));
      const subText = it.tagNames && it.tagNames.length ? it.tagNames.slice(0, 2).join(' · ') : '角色档案';
      info.append(h('span', 'dlb-friend-sub', subText));
      if (it.isCurrent) info.append(h('span', 'dlb-pill is-dark dlb-friend-pill-cur', '当前'));

      const msgBtn = h('button', 'usb-contact-msg-btn' + (it.isCurrent ? ' is-active' : ''), it.isCurrent ? '当前' : '发消息');
      msgBtn.type = 'button';
      msgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectFriendCharacter(it.charIdx, it.isGroup, it.groupId);
      });

      const go = h('span', 'dlb-friend-go');
      go.innerHTML = ICONS.arrowRight;

      li.append(avWrap, info, msgBtn, go);
      li.addEventListener('click', () => selectFriendCharacter(it.charIdx, it.isGroup, it.groupId));
      frag.append(li);
    });
    M_UI.friendList.append(frag);
  }


      // Build pane DOM
    const paneFriends = h('div', 'dlb-pane');
    const friendsTop = h('div', 'dlb-friends-top');
    const friendSearchIn = h('input', 'dlb-input');
    friendSearchIn.type = 'text';
    friendSearchIn.placeholder = '搜索好友名称或标签…';
    friendSearchIn.addEventListener('keydown', (e) => e.stopPropagation());
    friendSearchIn.addEventListener('input', () => {
      M_STATE.friendFilter = friendSearchIn.value;
      renderFriendsPage();
    });
    const friendLayoutBtn = h('button', 'dlb-layout-btn');
    friendLayoutBtn.type = 'button';
    friendLayoutBtn.innerHTML = M_STATE.friendLayout === 'grid' ? ICONS.layoutList : ICONS.layoutGrid;
    friendLayoutBtn.title = M_STATE.friendLayout === 'grid' ? '切换为列表排布' : '切换为方形网格排布';
    friendLayoutBtn.addEventListener('click', () => {
      M_STATE.friendLayout = M_STATE.friendLayout === 'grid' ? 'list' : 'grid';
      api.persistUiPrefs();
      renderFriendsPage();
    });
    const friendGachaBtn = h('button', 'usb-friend-gacha-btn');
    friendGachaBtn.type = 'button';
    friendGachaBtn.title = '随机抽取一位角色卡';
    friendGachaBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg><span>抽卡</span>`;
    friendGachaBtn.addEventListener('click', openFriendGachaPopup);
    M_UI.friendGachaBtn = friendGachaBtn;
    M_UI.friendLayoutBtn = friendLayoutBtn;
    friendsTop.append(friendSearchIn, friendGachaBtn, friendLayoutBtn);

    const friendTagRow = h('div', 'usb-hscroll-row');
    const friendTagMenuBtn = h('button', 'usb-hscroll-menu-btn');
    friendTagMenuBtn.type = 'button';
    friendTagMenuBtn.title = '展开好友分类列表';
    friendTagMenuBtn.innerHTML = MENU_BARS_ICON;
    friendTagMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.toggleStripPopover('friendTags');
    });
    const friendTagStrip = h('div', 'dlb-tag-strip');
    const friendTagPopover = h('div', 'usb-strip-popover');
    friendTagPopover.addEventListener('click', (e) => e.stopPropagation());
    friendTagRow.append(friendTagMenuBtn, friendTagStrip, friendTagPopover);
    const friendList = h('ul', 'dlb-friend-list');
    paneFriends.append(friendsTop, friendTagRow, friendList);

      M_UI.friendTagMenuBtn = friendTagMenuBtn;
      M_UI.friendTagStrip = friendTagStrip;
      M_UI.friendTagPopover = friendTagPopover;
      M_UI.friendList = friendList;

      if (typeof api.registerStripPopover === 'function') {
        api.registerStripPopover('friendTags', friendTagMenuBtn, friendTagPopover);
      }

      return {
        pane: paneFriends,
        onShow() {
          renderFriendsPage(false);
        },
        onRefresh() {
          renderFriendsPage(true);
          toast('已刷新好友列表', 'info');
        },
        onChatChanged() {
          renderFriendsPage(false);
        },
        onClear() {
          lastFriendsSig = '';
          if (M_UI.friendList) M_UI.friendList.textContent = '';
          if (M_UI.friendTagStrip) M_UI.friendTagStrip.textContent = '';
        },
        dispose() {
          lastFriendsSig = '';
          if (typeof api.registerStripPopover === 'function') {
            api.registerStripPopover('friendTags', null, null);
          }
        },
      };
    },
  });
})();