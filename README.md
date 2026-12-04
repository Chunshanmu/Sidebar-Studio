# Sidebar Studio（通用美化侧边栏）

面向 SillyTavern（酒馆助手）的轻量化、全模块化侧边栏工具箱。当前版本 **v65** 已将全部 20 个功能板块拆分为独立扩展模块，主脚本仅保留轻量的「Archive 方案存档」兜底页与底层样式渲染/美化联动引擎，按需安装、零多余占用。

## 维护状态说明

目前 v65 的核心功能与模块化架构已趋于稳定，**接下来暂时停止常规新功能更新**，仅在出现严重影响正常使用的 Bug 时进行修复。

非常欢迎有兴趣的开发者直接 **Fork（克隆）** 本仓库魔改并维护自己的专属版本，或编写新的独立扩展模块。

## 版权与使用约定

- **保留署名**：允许基于本仓库代码进行二次修改与二次分发，但必须明确保留原作者署名：**春山暮**。
- **发布范围**：修改或二次分发后的版本，**仅允许在酒馆（SillyTavern）相关的 Discord 社区发布**。
- **禁止行为**：**严禁任何形式的商业用途**，**严禁私自二传、搬运至其他平台或付费售卖**。

## 仓库目录结构

```text
Sidebar-Studio/
├── README.md                  # 仓库说明文档
├── SidebarStudio65.js         # v65 轻量化主脚本（内置 Archive 存档页 + 模块商店 + 底层渲染引擎）
└── modules/                   # 20 个独立扩展模块（支持 SHA 指纹无版本号自动检测更新）
    ├── api.js                 # API 连接管理
    ├── bind.js                # 美化主题绑定全局脚本
    ├── bookmarks.js           # Marks 句楼收藏（与 book-excerpt 零冲突）
    ├── covers.js              # 插图替换
    ├── floor-jump.js          # Jump 楼层跳转
    ├── fonts.js               # 字体更换与正文排版调节
    ├── friends.js             # 好友列表与角色抽卡
    ├── greetings.js           # 开场白分组与瞬切
    ├── journal.js             # 会话记录管理
    ├── lab.js                 # 创意工坊（玻璃/磨砂材质特效）
    ├── lore.js                # 世界书与全局书管理
    ├── memo.js                # 小剧场备忘（分组/角色筛选/全屏编辑/一键复制）
    ├── music.js               # 多渠道音乐播放与本地音乐导入
    ├── palette.js             # 主题调色与作用域控制
    ├── persona.js             # 用户人设与原地换头像
    ├── preset.js              # 预设管理
    ├── regex.js               # 正则开关与独立分组
    ├── scripts.js             # 全局脚本管理与全屏编辑
    ├── texts.js               # 装饰文案扫描与改写
    └── themes.js              # 美化主题虚拟分组与随机抽取
```

## 快速上手

1. 安装外层「云端自动更新版」脚本后，刷新酒馆页面即可自动拉取最新版主脚本。
2. 打开侧边栏，点击顶部 **四宫格按钮** 进入模块商店，按需获取常用模块（支持「列表 / 表格」视图切换与红点更新提醒）。
3. 点击顶部 **`≡` 菜单** 可在「显示页面」中隐藏/显示标签页，并通过 `↑` / `↓` 自由排序。

> **底层引擎常驻提示**：即使暂未安装 Fonts / Palette / Covers / Texts / Bind 等管理页，已保存的字体、调色、插图、文案与美化绑定规则仍会由主脚本底层引擎照常生效。

## 如何 Fork 改成你自己的仓库

1. 点击本仓库右上角 **Fork**，复制到你自己的 GitHub 账号下。
2. 修改主脚本（如 `SidebarStudio65.js`）顶部的仓库配置：
   ```js
   const CLOUD_OWNER = '你的GitHub用户名';
   const CLOUD_REPO = '你的仓库名';
   const CLOUD_BRANCH = 'main';
   ```
3. 修改外层云端自动更新脚本（`.json` 文件内代码）开头的对应配置：
   ```js
   const OWNER = '你的GitHub用户名';
   const REPO = '你的仓库名';
   const BRANCH = 'main';
   ```
4. 后续只需将新主脚本上传至你仓库根目录（如 `SidebarStudio66.js`），或将修改后的模块 `.js` 覆盖上传至 `modules/` 文件夹，即可通过你自己的仓库自动拉取更新。

## 扩展模块开发指南

扩展模块为独立的 `.js` 文件，通过宿主暴露的 `window.__USB_STUDIO_HOST__.registerModule(...)` 注册。

- **本地调试**：写好 `.js` 后，直接在侧边栏「模块商店 → 本地导入」即可加载测试，无需改动主脚本。
- **上架到自己的商店**：将 `.js` 上传到你仓库的 `modules/` 目录，并在主脚本的 `EXT_MODULES_CATALOG` 数组里追加一行模块元数据（`id`、`tabId`、`label`、`zhLabel`、`desc`、`file`）。

### 标准模块模板

```js
(function () {
  'use strict';
  const host = window.__USB_STUDIO_HOST__ || (window.parent && window.parent.__USB_STUDIO_HOST__);
  if (!host || typeof host.registerModule !== 'function') return;

  host.registerModule({
    id: 'my-plugin',        // 模块唯一 ID（建议小写英文/短横线）
    tabId: 'mod_my_plugin', // 标签页唯一 ID
    label: 'MyTab',         // 顶栏标签显示的短名称
    zhLabel: '我的扩展',     // 中文说明名
    version: '1.0',

    mount(api) {
      const { h, toast, showPopup, closePopup, registerStyle, ctx, win, doc } = api;

      // 1. 注入模块专属样式（类名建议带独立前缀，避免污染全局）
      registerStyle('my-plugin', `
        .usb-mp-wrap { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
        .usb-mp-card { padding: 12px; border-radius: 12px; border: 1px solid rgba(0,0,0,0.08); }
      `);

      // 2. 构建页面根节点（必须包含 dlb-pane 类名）
      const pane = h('div', 'dlb-pane usb-mp-wrap');
      const card = h('div', 'usb-mp-card', '这里放你的模块界面内容');
      const btn = h('button', 'dlb-btn is-primary', '点我测试');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        const st = typeof ctx === 'function' ? ctx() : null;
        const charName = (st && st.name2) || '未选中角色';
        toast(`当前角色：${charName}`);
      });
      pane.append(card, btn);

      // 3. 返回生命周期对象（pane 必填，其余按需实现）
      return {
        pane,
        onActivate() {
          // 每次切换到该标签页时触发
        },
        onRefresh() {
          // 点击顶栏刷新按钮时触发
        },
        destroy() {
          // 关闭或卸载模块时触发（用于解绑事件、清理定时器）
        },
      };
    },
  });
})();
```

### 常用 `mount(api)` 内置接口

- **DOM 与弹窗**：`h(tag, className, text)`、`toast(msg)`、`showPopup([el...])`、`closePopup()`、`registerStyle(id, css)`。
- **酒馆上下文**：`ctx()`（返回 SillyTavern 上下文，含 `name2`、`characters`、`chat` 等）、`win`、`doc`。
- **本地存储**：`IDB`（IndexedDB 封装）或 `localStorage`（建议为键名添加独立前缀）。

## 性能与隐私说明

- **关于手机端卡顿**：如果酒馆同时开启的脚本过多，或侧边栏本地存储了体积较大的图片、自定义字体或本地音乐，手机端出现轻微卡顿属于正常现象。建议在商店中按需安装模块、开启插图压缩，并定期关闭不常用的全局脚本。
- **隐私保护**：本脚本及所有扩展模块内的登录凭证、API 密钥、本地音乐、小剧场备忘与美化存档均仅存于浏览器本地（`localStorage` / `IndexedDB`），绝不上传至任何第三方服务器。跨设备或清缓存前请在「Archive 方案存档」导出备份。
