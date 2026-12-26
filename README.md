# 皐月ノPROJECT

> 把微小的制作，收进一页晴空。

皐月ノPROJECT 是一个只使用 **HTML + CSS + 原生 JavaScript** 的纯静态项目陈列站：顶栏是栏目地图，卡片是条目入口，每个条目都有一张可以单独访问、刷新和分享的静态详情页。

![皐月ノPROJECT 首页预览](docs/preview.png)

- 在线站点：<https://satsuki-nozomu.github.io/satsuki-no-project/>
- 源仓库：<https://github.com/satsuki-nozomu/satsuki-no-project>
- 当前状态：公开仓库，`main` 分支，GitHub Actions 自动构建并部署 GitHub Pages。

## 当前栏目

| 栏目 | slug | 类型 | 最终访问地址 |
| --- | --- | --- | --- |
| 项目介绍 | `project-intro` | 文档式介绍页 | <https://satsuki-nozomu.github.io/satsuki-no-project/project-intro/> |
| 小游戏 | `games` | 卡片列表 + 卡片详情 | <https://satsuki-nozomu.github.io/satsuki-no-project/games/> |
| hap项目 | `hap-projects` | 卡片列表 + 卡片详情 | <https://satsuki-nozomu.github.io/satsuki-no-project/hap-projects/> |

根地址 <https://satsuki-nozomu.github.io/satsuki-no-project/> 默认直接显示“项目介绍”，不会白屏或跳出子路径。当前共 5 张卡片：`hap项目` 收录 1 个真实的 HarmonyOS 安装包项目；`小游戏` 有 1 个真实可玩的本地人机对战《打拳》，另有 3 张原创占位卡片。

> **hap项目 = HarmonyOS 系统安装包（HAP）。** 当前只有一个真实项目：[みゃー姉 — 本地电子书阅读器](https://github.com/satsuki-nozomu/ebookreader)，其 HAP 位于仓库 `dist/ebookreader-entry-default-unsigned.hap`；该包尚未签名，安装前请按仓库 README 完成签名。

### 当前卡片路径

| 栏目 | 卡片 slug | 卡片详情地址 |
| --- | --- | --- |
| 小游戏 | `da-quan` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/>（完整玩家手册；[人机对战](https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/play/)） |
| 小游戏 | `slate-solitaire` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/slate-solitaire/> |
| 小游戏 | `lamp-path` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/lamp-path/> |
| 小游戏 | `night-train-notes` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/night-train-notes/> |
| hap项目 | `ebookreader` | <https://satsuki-nozomu.github.io/satsuki-no-project/hap-projects/ebookreader/> |

## 目录结构

```text
satsuki_no_project/
├─ index.html                  # 根入口：显示“项目介绍”
├─ project-intro/index.html    # 项目介绍栏目页
├─ games/
│  ├─ index.html               # 小游戏卡片列表
│  ├─ da-quan/
│  │  ├─ index.html            # 《打拳》卡片详情：完整规则手册（由构建脚本生成）
│  │  └─ play/index.html       # 《打拳》本地人机对战（由构建脚本生成）
│  └─ <其他卡片slug>/index.html
├─ hap-projects/
│  ├─ index.html               # hap项目卡片列表
│  └─ <卡片slug>/index.html    # 静态卡片详情（由构建脚本生成）
├─ data/
│  ├─ site.js                  # 网站信息、顶栏栏目、路径、类型
│  ├─ intro.js                 # 项目介绍：段落、侧栏、TOC、F.A.Q.
│  ├─ games.js                 # 小游戏栏目文案与卡片数据
│  └─ hap-projects.js          # hap项目栏目文案与卡片数据
├─ assets/
│  ├─ bg.jpg                   # 全站壁纸（用户提供）
│  ├─ favicon.svg
│  ├─ css/style.css            # 全站样式、主题、蒙板、响应式
│  ├─ js/site.js               # 主题、菜单、目录高亮
│  └─ games/punch/             # 《打拳》：rules.js / ai.js / controller.js / ui.js / punch.css
├─ games-src/punch/
│  ├─ manual.md                # 用户提供的完整玩家手册原文（365 行）
│  ├─ play-body.html           # 对战页正文模板
│  └─ rule-notes.json          # 展示在规则页末尾的实现口径与待确认问题
├─ tests/punch.test.cjs        # 规则 / AI / 控制器测试（仅开发用 Node，不是站点依赖）
├─ docs/PUNCH_RULE_QUESTIONS.md# 独立的规则口径与待确认问题清单
├─ tools/
│  ├─ build.py                 # 标准库静态生成脚本
│  ├─ md_lite.py               # 手册 Markdown 子集的确定性转换
│  └─ preview.py               # 模拟 Pages 子路径的本地预览
├─ .github/workflows/pages.yml # 推送后自动构建并部署
├─ 404.html                    # 静态 404 页
├─ AGENTS.md                   # 给后续 Agent 的维护约定
└─ UPDATE_PROMPT_TEMPLATE.md   # 后续更新提示词模板
```

生成出来的 HTML 顶部都带有“请修改数据文件，不要直接编辑本页”的提示。`data/*.js` 是栏目与卡片文字的唯一内容源；《打拳》的完整手册唯一来源是 `games-src/punch/manual.md`。HTML、静态详情目录与 `.build-manifest.json` 由 `tools/build.py` 生成并提交到仓库，因此离线双击也能直接使用。

## 设计与技术

- 结构参考了 OI Wiki 的文档分栏、左侧导航、右侧目录和琥珀色竖线强调，以及 Whale's Garden 的栏目卡片呈现与“列表 → 静态详情”的访问逻辑；**站点文案、图形、样式和代码均为本站原创**，真实项目《みゃー姉》的信息按其公开仓库的 README 与发行说明整理，没有复制参考站的文案、题目、项目名或素材。
- 全站无搜索框、无搜索逻辑、无 React/Vue/Next、无 npm/Node 构建链、无外部 CDN、无外部字体或图标库、无统计/追踪脚本。
- 所有正文、导航、卡片和卡片详情都是构建时写好的静态 HTML；除《打拳》对战外，JavaScript 只做渐进增强（主题切换、菜单开合、目录高亮）。《打拳》对人机对战页是本地原生 JavaScript，不联网；关闭 JavaScript 仍能读完整规则，对战页会提示需要启用 JavaScript。
- 栏目地址为 `/<栏目slug>/`，卡片地址为 `/<栏目slug>/<卡片slug>/`，全部是真实目录中的 `index.html`，不使用 History API，也没有服务端路由。
- 内部链接、样式、脚本和壁纸全部使用相对路径；`data/site.js` 中仍保留固定配置 `basePath: "/satsuki-no-project"`，用于静态 404 页与本地预览。没有在内部链接里硬编码 GitHub 用户名或完整域名。
- 全站固定壁纸在 `assets/css/style.css` 中通过 `url("../bg.jpg")` 引用：`background-size: cover; background-position: center; background-attachment: fixed;`；窄屏（≤760px）下改为 `scroll` 以照顾移动端合成性能。
- 壁纸之上、所有正文之下有一层固定蒙板：浅色 `rgba(246, 249, 255, 0.72)`，深色 `rgba(11, 16, 28, 0.79)`，`position: fixed; inset: 0; pointer-events: none; z-index: 0;`；正文层 `z-index: 1` 以上。内容区、边栏和卡片均为半透明磨砂面板。
- 主题默认浅色，可手动切换深色并存到 `localStorage`；跟随 `prefers-reduced-motion` 降低动效。
- 响应式：桌面三栏文档布局；中屏隐藏右侧目录并提供移动目录；≤920px 卡片详情单列；≤760px 卡片自动堆叠，侧栏变横向主题导航。手册表格在窄屏内横向滚动，对战页的高度层网格与弹窗在 390 / 320 像素宽度下无页面横向溢出。

## 本地打开与预览

### 方式一：直接双击

双击仓库根目录的 `index.html` 即可。所有链接、样式、脚本、背景图均使用相对路径，`file://` 下可正常浏览。也可以直接打开任意 `games/<卡片slug>/index.html` 或 `hap-projects/<卡片slug>/index.html`。

### 方式二：模拟 GitHub Pages 子路径

需要 Python 3（仅标准库，不需要 npm / Node）：

```powershell
python tools/preview.py
# 打开 http://127.0.0.1:8000/satsuki-no-project/
```

可以用 `--port 8734` 换成其他端口。本地预览服务器把根路径重定向到 `/satsuki-no-project/`，与线上子路径一致。

### 构建命令

```powershell
python tools/build.py            # 根据 data/*.js 重建仓库根目录下的全部静态页面
python tools/build.py --check    # 检查已提交的生成页面是否与数据文件同步
python tools/build.py --output _site   # 生成干净的上线目录（CI 使用同一条命令）
```

> 本机若 `python` 不在 PATH，可使用 DSH 自带 Python：`C:\Users\Wang Sihan\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`。\
> `python tools/build.py` 生成的 HTML 使用 UTF-8 与 LF 换行；构建脚本只依赖 Python 标准库，不读取网络。

## 《打拳》本地人机对战

- 入口：<https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/>（完整玩家手册与 40 条 FAQ）与 [人机对战](https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/play/)。
- 本地玩法：1 名人类玩家 + 1～6 个机器人（默认 3）；1 个机器人是双人模式，2 个以上是多人模式。简单 / 普通 / 困难三档，默认普通。
- 结构：`assets/games/punch/rules.js` 是纯规则引擎（无 DOM、可在 Node `require`）；`ai.js` 是机器人（猜拳层只做均匀随机，行动层只用公开状态和合法动作）；`controller.js` 是阶段机（猜拳、排序、方向、行动、轮末）；`ui.js` 只做 DOM 渲染与按钮交互。对战页由 `games-src/punch/play-body.html` 模板构建。
- 手册：`games-src/punch/manual.md` 全文由 `tools/md_lite.py` 转成规则页正文；标题、5 张表格（29 行表体）、40 条 FAQ 全部保留。实现口径表来自 `games-src/punch/rule-notes.json`，独立的待确认清单见 [docs/PUNCH_RULE_QUESTIONS.md](docs/PUNCH_RULE_QUESTIONS.md)。
- 设置：机器人数量、难度与“加速”写入浏览器 `localStorage`（键 `satsuki-punch-settings-v1`）。对局本身只在内存中，刷新重新开始；不联网、无账号、排行或后端。
- 机器人只有公开信息与独立随机数；人类每次出拳后才会合并机器人已提前生成的手势。机器人行动默认约 0.9 秒，加速约 0.26 秒，重开 / 结束时会取消待执行计时器。
- 规则歧义与未写明处集中在 `assets/games/punch/rules.js` 的 `DEFAULT_CONFIG`；`PunchRules.normalizeConfig()` 可用 `config` 覆盖，对战页目前采用默认配置。模型、AI 与规则测试（仅本地开发时使用 Node，不是站点运行依赖）：

```powershell
node tests/punch.test.cjs
python tests/test_site.py
```

## 维护说明

### 站点档案

| 项目 | 固定值 |
| --- | --- |
| 网站名 | 皐月ノPROJECT |
| GitHub 用户名 | `satsuki-nozomu` |
| 仓库名 / 可见性 | `satsuki-no-project` / public |
| 仓库地址（remote `origin`） | <https://github.com/satsuki-nozomu/satsuki-no-project.git> |
| 仓库网页 | <https://github.com/satsuki-nozomu/satsuki-no-project> |
| Pages 根地址 | <https://satsuki-nozomu.github.io/satsuki-no-project/> |
| 本地工作目录 | `D:\work\satsuki_no_project` |
| 默认分支 | `main`（与 `origin/main` 跟踪） |
| 部署方式 | GitHub Actions，`push main` 或手动 `workflow_dispatch` 时自动触发 |
| 部署分支与源目录 | 分支 `main`；仓库根目录为源站目录 |
| 发布产物目录 | 工作流中临时生成的 `_site/`，由 `actions/upload-pages-artifact` 上传、`actions/deploy-pages` 发布 |
| Pages 设置 | Settings → Pages → Build and deployment → Source: **GitHub Actions** |
| 工作流文件 | [.github/workflows/pages.yml](.github/workflows/pages.yml) |
| 固定 `basePath` | `data/site.js` 中的 `/satsuki-no-project` |

仓库根目录保有完整 Git 工作副本、`origin`、`main` 分支和后续可继续提交的全部源文件；不要只保留 `_site/` 或下载的部署产物。`_site/`、`.tools/` 等已被 `.gitignore` 忽略。

### 如何新增顶栏栏目

顶栏栏目列表、slug、类型只在 `data/site.js` 的 `nav` 数组中登记。当前支持两种 `type`：

- `cards`：卡片栏目。构建脚本自动生成 `<栏目slug>/index.html` 与每张卡片的 `<栏目slug>/<卡片slug>/index.html`；
- `intro`：文档式介绍页，目前有且仅有一个（`project-intro`）。若要新增另一种完全不同的页面类型，需要同时扩展 `tools/build.py` 的渲染函数。

以新增一个卡片栏目“随笔”为例，slug 用 `notes`：

1. 在 `data/site.js` 的 `nav` 数组末尾加入一个对象（注意前一个对象后的逗号）：

   ```json
   {
     "slug": "notes",
     "label": "随笔",
     "type": "cards",
     "icon": "book",
     "code": "NOTE",
     "palette": "pine",
     "description": "记录制作过程中的想法、取舍与小事。",
     "dataFile": "data/notes.js",
     "dataGlobal": "SATSUKI_NOTES"
   }
   ```

   - `slug`：只能用小写英文、数字、连字符（正则 `^[a-z0-9]+(?:-[a-z0-9]+)*$`），不能与现有栏目重复。
   - `icon`：可用 `book` / `gamepad` / `cube` / `folder` / `spark` / `compass` / `calendar`；未知值会回退为 `folder`。
   - `palette`：只能为 `sky`、`amber`、`pine`。
   - `dataFile` / `dataGlobal`：指定该栏目的数据文件与全局变量名；两者必须对应。

2. 新建 `data/notes.js`（文件名与 `dataFile` 一致，变量名与 `dataGlobal` 一致）：

   ```js
   window.SATSUKI_NOTES = {
     "eyebrow": "NOTES · 04",
     "headline": "把过程也留下来。",
     "intro": "这里是栏目的引言。",
     "note": "这里是卡片列表底部的栏目说明。",
     "cards": []
   };
   ```

3. 按下面“如何新增卡片”的方法往 `cards` 里加条目，然后运行 `python tools/build.py`。

4. 新栏目会自动出现在顶栏、菜单、项目介绍页的“从这里开始”目录和栏目统计中；如有必要，可在 `data/intro.js` 的正文里补充一句介绍。

5. 访问形式：`https://satsuki-nozomu.github.io/satsuki-no-project/notes/`，卡片详情为 `.../notes/<卡片slug>/`。全部是静态目录。

### 如何向“小游戏”或“hap项目”新增卡片

只改一个数据文件：

- 小游戏 → `data/games.js` 的 `cards` 数组；
- hap项目 → `data/hap-projects.js` 的 `cards` 数组。

在 `cards` 数组里追加一个对象，保持 JSON 语法（双引号、对象之间逗号、最后一项后不加逗号）：

```json
{
  "slug": "mist-station",
  "title": "雾中车站",
  "status": "进行中",
  "year": "2026",
  "palette": "pine",
  "summary": "一两句话说明这件作品是什么、有什么值得点开的地方。",
  "tags": ["工具", "原型", "示例"],
  "body": ["详情页正文第一段。", "详情页正文第二段。"],
  "notesTitle": "当前进度",
  "notes": ["进展或设计笔记一。", "进展或设计笔记二。"],
  "externalUrl": "",
  "entryNote": "入口说明；没有外链时告诉读者目前可在哪里体验。"
}
```

字段约定：

| 字段 | 约定 |
| --- | --- |
| `slug` | 必填，卡片目录名；小写英文 + 数字 + 连字符，例如 `mist-station`；同栏目内不能重复；发布后尽量不要改 |
| `title` | 卡片标题 |
| `status` | 只能是 `已完成`、`进行中`、`转载` 三者之一 |
| `year` | 四位年份字符串，例如 `"2026"` |
| `palette` | 可选，`sky` / `amber` / `pine`；省略时用栏目主色 |
| `summary` | 卡片上的一两句话描述，同时可用于页面 description |
| `tags` | 非空字符串数组，建议 2–4 个短标签 |
| `body` | 详情页“项目小记”的段落数组（至少一段） |
| `notesTitle` | 详情页笔记区标题，例如“设计笔记”“当前进度”“收录备忘” |
| `notes` | 笔记条目字符串数组（至少一条） |
| `externalUrl` | 可留空 `""`，或完整 `https://...` 外链；有外链时卡片和详情页同时出现“打开外链”，静态详情页仍然保留 |
| `entryNote` | 详情页“项目入口”的说明文字 |
| `gameId` | 可选，目前只支持 `"punch"`。带此值的卡片会多出“开始对战”、玩家手册与本机对战页 `games/<slug>/play/`；普通卡片不要填写 |

完成数据修改后，在仓库根目录执行：

```powershell
python tools/build.py
python tools/build.py --check
```

构建脚本会自动校验 slug、状态、年份、字段与数据格式，并生成（或清理过期）静态目录：

- 列表页：`games/index.html` 或 `hap-projects/index.html`；
- 详情页：`games/<卡片slug>/index.html` 或 `hap-projects/<卡片slug>/index.html`；
- 线上地址：`https://satsuki-nozomu.github.io/satsuki-no-project/games/<卡片slug>/` 或 `.../hap-projects/<卡片slug>/`。
- `gameId: "punch"` 的卡片还会生成 `games/da-quan/play/index.html`；编辑器中对 `games-src/punch/` 的修改不会直接改写手册，仍由同一个构建脚本嵌入规则页。

**不要直接编辑生成的 `index.html`、`games/index.html`、`hap-projects/index.html`、`games|hap-projects/<slug>/index.html` 或 `games/da-quan/play/index.html`**，下次构建会覆盖。新增、修改、删除普通卡片只需要改数据文件后重跑构建；《打拳》还要改 `games-src/punch/` 与 `assets/games/punch/` 的源文件。

### 修改“项目介绍”

编辑 `data/intro.js`：标题、欢迎语、黄色竖线强调块、正文段落、`points`、`steps`、`faqs` 都在这个文件里。`sidebar` 和 `toc` 的 `#锚点` 必须对应 `welcome` 或 `sections[].id`。保持 `kind: "directory"` 区块，它会自动列出新增的卡片栏目。修改后同样运行 `python tools/build.py`。

### 替换背景图

1. 用新图覆盖 `assets/bg.jpg`（建议横图、JPG 格式、宽高比约 16:10，文件名保持不变）。
2. 样式只在一处引用：`assets/css/style.css` 的 `body` 中 `url("../bg.jpg")`。无需改 HTML。
3. 可读性蒙板在 `assets/css/style.css` 顶部变量中：浅色 `--scrim: rgba(246, 249, 255, 0.72)`；深色模式 `:root[data-theme="dark"]` 的 `--scrim: rgba(11, 16, 28, 0.79)`。如新图更花，可把浅色蒙板透明度调到 0.78–0.82（数值越大越白、越不透明）。
4. 有需要时同步更新 `docs/preview.png`（仅 README 展示用），然后按下一节提交推送。

若换成 PNG，请把文件存为 `assets/bg.png` 并把 CSS 中的 `../bg.jpg` 改为 `../bg.png`。不要删除根目录 `body` 的 `background-size: cover` / `background-position: center` / `background-attachment: fixed`（窄屏滚动规则除外）。

### 提交并发布更新

每次更新都走同一条增量发布路径：

```powershell
cd D:\work\satsuki_no_project

# 1. 修改 data/*.js 或 assets/* 后，重新生成并自检
python tools/build.py
python tools/build.py --check

# 2. 查看改动后提交、推送
git status --short
git add -A
git commit -m "content: add mist-station card"
git push origin main
```

推送 `main` 后，`.github/workflows/pages.yml` 会自动执行“检出 → 生成 `_site/` → 配置 Pages → 上传 artifact → 部署”。需要手动触发或查看状态时：

```powershell
gh run list --workflow pages.yml
gh run watch
gh run view --log-failed
```

部署完成后访问每一个栏目 URL 与新增卡片 URL，确认 HTTP 200 且正文或标题正确。若是从本地 GitHub Pages 分支模式重新配置，Source 必须仍为 **GitHub Actions**。

### 本机环境与 GitHub 认证

- 当前环境原本没有全局 `git` / `gh`，已在仓库的 `.tools/` 下准备了便携 [Git](.tools/git/cmd/git.exe) 与 [GitHub CLI](.tools/gh/bin/gh.exe)，它们被 `.gitignore` 排除，不属于站点内容。
- 当前工作副本的远端为 `origin` → <https://github.com/satsuki-nozomu/satsuki-no-project.git>，分支 `main`；Git 的用户名/邮箱设置在本仓库的本地配置中。
- 本机 Git 已通过 `.git/config` 使用系统代理 `http://127.0.0.1:7897`，GitHub CLI 的配置在 `.tools/gh-config/`（手动执行 `gh` 时可用 `$env:GH_CONFIG_DIR='D:\work\satsuki_no_project\.tools\gh-config'` 指向它；Git 的本地 credential helper 已内置该变量）。若之后本机代理端口变化，运行 `git config --local http.proxy http://127.0.0.1:<端口>` 调整。不要把这些本机配置或工具目录提交进仓库。
- 部署前先运行 `gh auth status`。若显示已登录，继续按上文构建、推送、触发 Pages；若未登录，按顺序尝试：`gh auth login --web --git-protocol https` 完成浏览器设备授权；或在安全环境提供仅对该仓库有 `Contents: Read and write`、`Pages: Read and write`（以及创建仓库/工作流所需权限）的 fine-grained PAT，用 `gh auth login --with-token` 输入。
- 推送包含 `.github/workflows/` 的改动需要 `workflow` 权限；若重新授权后推送被拒绝，可运行 `gh auth refresh --hostname github.com --scopes workflow`，由用户完成浏览器确认后再推送。
- **不要把 token 写进任何仓库文件、提交信息、HTML、提示词或本维护文档；不要向任何人或工具索要 GitHub 密码。** 发现误提交的凭据要立即在 GitHub 撤销并清理历史。
- 新的普通终端如找不到命令，可临时把 `D:\work\satsuki_no_project\.tools\git\cmd` 与 `.tools\gh\bin` 加入 PATH，或使用上文的绝对路径；在新机器上重新克隆时，安装 Git、GitHub CLI 与 Python 3 即可复现。

### 更新后的最小检查清单

- [ ] `python tools/build.py --check` 通过，且新卡片目录已生成。
- [ ] 本地双击 `index.html` 能看到正文和壁纸；或 `python tools/preview.py` 在 `/satsuki-no-project/` 路径下可打开栏目与卡片。
- [ ] 新卡片的 `<栏目slug>/index.html` 列表与 `<栏目slug>/<卡片slug>/index.html` 详情页存在；顶部导航高亮对应栏目。
- [ ] 若改动《打拳》：`node tests/punch.test.cjs` 全部通过，规则页仍包含完整手册（5 张规则表 / 40 条 FAQ / 待确认清单），本机与窄屏对战流程、设置保存正常。
- [ ] 窄屏（≤760px）卡片自动堆叠、无横向滚动条。
- [ ] `git status` 已包含数据、生成页与必要的预览图；没有把 `.tools/`、`_site/`、token 加入提交。
- [ ] `git push origin main` 成功；`gh run watch` 显示部署成功；线上每个栏目 URL 与新增卡片 URL 返回正常。
