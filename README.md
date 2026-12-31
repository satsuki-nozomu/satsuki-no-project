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
| 小工具 | `tools` | 卡片列表 + 交互工具页 | <https://satsuki-nozomu.github.io/satsuki-no-project/tools/> |
| hap项目 | `hap-projects` | 卡片列表 + 卡片详情 | <https://satsuki-nozomu.github.io/satsuki-no-project/hap-projects/> |

根地址 <https://satsuki-nozomu.github.io/satsuki-no-project/> 默认直接显示“项目介绍”，不会白屏或跳出子路径。当前共 4 张卡片：`小游戏` 是本地人机对战《打拳》与《打枪》，`小工具` 是在浏览器本地运行的《线性方程组求解器》，`hap项目` 是 HarmonyOS 应用《みゃー姉》。

> **hap项目 = HarmonyOS 系统安装包（HAP）。** 当前只有一个真实项目：[みゃー姉 — 本地电子书阅读器](https://github.com/satsuki-nozomu/ebookreader)，其 HAP 位于仓库 `dist/ebookreader-entry-default-unsigned.hap`；该包尚未签名，安装前请按仓库 README 完成签名。

### 当前卡片路径

| 栏目 | 卡片 slug | 卡片详情地址 |
| --- | --- | --- |
| 小游戏 | `da-quan` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/>（完整玩家手册；[人机对战](https://satsuki-nozomu.github.io/satsuki-no-project/games/da-quan/play/)） |
| 小游戏 | `da-qiang` | <https://satsuki-nozomu.github.io/satsuki-no-project/games/da-qiang/>（完整游戏介绍与手册；[人机对战](https://satsuki-nozomu.github.io/satsuki-no-project/games/da-qiang/play/)） |
| 小工具 | `linear-system-solver` | <https://satsuki-nozomu.github.io/satsuki-no-project/tools/linear-system-solver/> |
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
│  ├─ da-qiang/
│  │  ├─ index.html            # 《打枪》卡片详情：完整游戏手册（由构建脚本生成）
│  │  └─ play/index.html       # 《打枪》本地人机对战（由构建脚本生成）
├─ tools/
│  ├─ index.html               # 小工具卡片列表
│  └─ linear-system-solver/
│     └─ index.html            # 线性方程组求解器（交互工具页，由构建脚本生成）
├─ hap-projects/
│  ├─ index.html               # hap项目卡片列表
│  └─ <卡片slug>/index.html    # 静态卡片详情（由构建脚本生成）
├─ data/
│  ├─ site.js                  # 网站信息、顶栏栏目、路径、类型
│  ├─ intro.js                 # 项目介绍：段落、侧栏、TOC、F.A.Q.
│  ├─ games.js                 # 小游戏栏目文案与卡片数据
│  ├─ tools.js                 # 小工具栏目文案与卡片数据
│  └─ hap-projects.js          # hap项目栏目文案与卡片数据
├─ assets/
│  ├─ bg.jpg                   # 全站壁纸（用户提供）
│  ├─ favicon.svg
│  ├─ css/style.css            # 全站样式、主题、蒙板、响应式
│  ├─ js/site.js               # 主题、菜单、目录高亮
│  ├─ games/punch/             # 《打拳》：rules.js / ai.js / controller.js / ui.js / punch.css
│  ├─ games/gun/               # 《打枪》：gun-rules.js / gun-ai.js / gun-controller.js / gun-ui.js / gun.css
│  └─ tools/linear-system-solver/  # 求解器：linear-solver.js / cases.js / verifier.js / ui.js / linear-solver.css
├─ games-src/punch/
│  ├─ manual.md                # 当前完整玩家手册（365 行）
│  ├─ play-body.html           # 对战页正文模板
│  └─ rule-notes.json          # 仓库内维护口径记录（不渲染到公开规则页）
├─ games-src/gun/
│  ├─ manual.md                # 当前完整玩家手册（258 行）
│  ├─ play-body.html           # 对战页正文模板
│  └─ rule-notes.json          # 仓库内维护口径记录（不渲染到公开规则页）
├─ tools-src/linear-system-solver/body.html # 求解器页面正文模板
├─ tests/punch.test.cjs        # 规则 / AI / 控制器测试（仅开发用 Node，不是站点依赖）
├─ tests/gun.test.cjs          # 《打枪》规则 / AI / 控制器测试（仅开发用 Node）
├─ tests/linear-solver.test.cjs # 求解器算法、步骤轨迹与数据核验（仅开发用 Node）
├─ docs/LINEAR_SOLVER_ANALYSIS.md # 附件 C++ 源码与测试结构分析、JS 移植差异
├─ docs/PUNCH_RULE_QUESTIONS.md# 仓库内维护者口径记录（不渲染到公开站点）
├─ docs/GUN_RULE_QUESTIONS.md  # 《打枪》规则解释、配置项与待确认问题（不渲染到公开站点）
├─ tools/
│  ├─ build.py                 # 标准库静态生成脚本
│  ├─ md_lite.py               # 手册 Markdown 子集的确定性转换
│  └─ preview.py               # 模拟 Pages 子路径的本地预览
├─ .github/workflows/pages.yml # 推送后自动构建并部署
├─ 404.html                    # 静态 404 页
├─ AGENTS.md                   # 给后续 Agent 的维护约定
└─ UPDATE_PROMPT_TEMPLATE.md   # 后续更新提示词模板
```

生成出来的 HTML 顶部都带有“请修改数据文件，不要直接编辑本页”的提示。`data/*.js` 是栏目与卡片文字的唯一内容源；《打拳》与《打枪》的完整手册唯一来源分别是 `games-src/punch/manual.md` 与 `games-src/gun/manual.md`；求解器的页面模板在 `tools-src/linear-system-solver/body.html`，算法、用例与交互分别在 `assets/tools/linear-system-solver/` 的本地 JS 中。HTML、静态详情目录与 `.build-manifest.json` 由 `tools/build.py` 生成并提交到仓库，因此离线双击也能直接使用。

## 设计与技术

- 结构参考了 OI Wiki 的文档分栏、左侧导航、右侧目录和琥珀色竖线强调，以及 Whale's Garden 的栏目卡片呈现与“列表 → 静态详情”的访问逻辑；**站点文案、图形、样式和代码均为本站原创**，真实项目《みゃー姉》的信息按其公开仓库的 README 与发行说明整理，没有复制参考站的文案、题目、项目名或素材。
- 全站无搜索框、无搜索逻辑、无 React/Vue/Next、无 npm/Node 构建链、无外部 CDN、无外部字体或图标库、无统计/追踪脚本。
- 所有正文、导航、卡片和卡片详情都是构建时写好的静态 HTML；除《打拳》《打枪》对战与《线性方程组求解器》的本地计算外，JavaScript 只做渐进增强（主题切换、菜单开合、目录高亮）。这些交互都用本地原生 JavaScript，不联网；关闭 JavaScript 仍能读静态介绍，对战页会提示需要启用 JavaScript，求解器无法计算与展示步骤。
- **公开页面只呈现成品说明**：任何会渲染到网站上的文案（`data/*.js`、页面模板、交互 JS 中的状态与无障碍文案）不得写“开发中/交付中”、附件或内部测试文件来源、“写死/回归测试”、待确认问题、内部实现口径等。来源分析、维护约定和测试说明只留在 `README.md`、`AGENTS.md`、`docs/` 与 `tests/`。发布前用 `tests/test_site.py` 的公开文案检查扫描生成 HTML。
- 栏目地址为 `/<栏目slug>/`，卡片地址为 `/<栏目slug>/<卡片slug>/`，全部是真实目录中的 `index.html`，不使用 History API，也没有服务端路由。
- 内部链接、样式、脚本和壁纸全部使用相对路径；`data/site.js` 中仍保留固定配置 `basePath: "/satsuki-no-project"`，用于静态 404 页与本地预览。没有在内部链接里硬编码 GitHub 用户名或完整域名。
- 全站固定壁纸在 `assets/css/style.css` 中通过 `url("../bg.jpg")` 引用：`background-size: cover; background-position: center; background-attachment: fixed;`；窄屏（≤760px）下改为 `scroll` 以照顾移动端合成性能。
- 壁纸之上、所有正文之下有一层固定蒙板：浅色 `rgba(246, 249, 255, 0.72)`，深色 `rgba(11, 16, 28, 0.79)`，`position: fixed; inset: 0; pointer-events: none; z-index: 0;`；正文层 `z-index: 1` 以上。内容区、边栏和卡片均为半透明磨砂面板。
- 主题默认浅色，可手动切换深色并存到 `localStorage`；跟随 `prefers-reduced-motion` 降低动效。
- 响应式：桌面三栏文档布局；中屏隐藏右侧目录并提供移动目录；≤920px 卡片详情单列；≤760px 卡片自动堆叠，侧栏变横向主题导航。手册表格在窄屏内横向滚动，对战页的高度层网格与弹窗在 390 / 320 像素宽度下无页面横向溢出。

## 本地打开与预览

### 方式一：直接双击

双击仓库根目录的 `index.html` 即可。所有链接、样式、脚本、背景图均使用相对路径，`file://` 下可正常浏览。也可以直接打开任意 `games/<卡片slug>/index.html`、`tools/linear-system-solver/index.html` 或 `hap-projects/<卡片slug>/index.html`。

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
- 本地玩法：1 名人类玩家 + 1～6 个机器人（默认 3）；1 个机器人是双人模式，2 个以上是多人模式。机器人难度为简单 / 普通 / 困难三档，默认普通；另有独立的“困难模式”规则开关（默认关闭，与机器人难度互不绑定）。
- 结构：`assets/games/punch/rules.js` 是纯规则引擎（无 DOM、可在 Node `require`）；`ai.js` 是机器人（猜拳层只做均匀随机，行动层只用公开状态和合法动作）；`controller.js` 是阶段机（猜拳、排序、方向、行动、轮末）；`ui.js` 只做 DOM 渲染与按钮交互。对战页由 `games-src/punch/play-body.html` 模板构建。
- 手册：`games-src/punch/manual.md` 全文由 `tools/md_lite.py` 转成规则页正文；标题、5 张表格（29 行表体）、40 条 FAQ 全部保留。当前手册版本写明飞机装弹只能在地面（H0）进行，以及困难模式的金指掉级规则；公开规则页只呈现手册正文与目录，不展示实现口径或待确认清单。
- 设置：机器人数量、机器人难度、“困难模式”与“加速”写入浏览器 `localStorage`（键 `satsuki-punch-settings-v1`）。对局本身只在内存中；页面内会提示刷新、关闭或离开会丢失进度，并在刷新 / 关闭 / 站内跳转 / 重开 / 结束前弹出确认；不联网、无账号、排行或后端。
- 机器人只有公开信息与独立随机数；人类每次出拳后才会合并机器人已提前生成的手势。机器人行动默认约 0.9 秒，加速约 0.26 秒，重开 / 结束时会取消待执行计时器。多人模式下，单回合内有多名机器人获胜时，其行动日志按当前节奏逐条展示，并显示“跳过本回合日志播放”按钮；点击后立刻完成本回合剩余机器人动作并显示日志，不跳过下一回合。
- 困难模式（`hardMode`）：本轮开始时已是 Lv.12「金指」但未获胜的玩家，按本轮在自己之后被淘汰的玩家数掉级，最低 Lv.9「黑洞」、最多降 3 级；最后存活者计 0 人，本轮才升到金指不触发。同一次行动同时淘汰多人时，按结算事件（也就是行动日志）顺序比较先后。开关由 Controller 的 `hardMode` 选项或 `Rules.createGame({ config: { hardMode: true } })` 传入。
- 空间与界面：飞机装弹只能在地面（H0）进行，装弹后仍须位于目标正上方至少 1 层且同一水平位置才能致死。行动日志面板位于操作台下方、棋盘上方，窄屏顺序同样靠前；玩家卡同时显示“可用武器（当前等级对应）”与“目前武器”。高度层从低到高显示（H0 在上），每层列出同格玩家、层数与水平位置。默认移除了“放下 / 收起武器”动作；机器人评估加入 `WEAPON_HOLD_BONUS`，会明显更愿意拿起当前等级武器（有可直接击杀等更优动作时仍以击杀为先）。
- 规则歧义与未写明处集中在 `assets/games/punch/rules.js` 的 `DEFAULT_CONFIG`；`PunchRules.normalizeConfig()` 可用 `config` 覆盖，对战页默认使用标准口径，并可选择“困难模式”。仅供维护者查阅的口径记录在 [docs/PUNCH_RULE_QUESTIONS.md](docs/PUNCH_RULE_QUESTIONS.md) 与 `games-src/punch/rule-notes.json`，不会渲染到公开站点。模型、AI 与规则测试（仅本地开发时使用 Node，不是站点运行依赖）：

```powershell
node tests/punch.test.cjs
python tests/test_site.py
```

## 《打枪》本地人机对战

- 入口：<https://satsuki-nozomu.github.io/satsuki-no-project/games/da-qiang/>（游戏介绍、完整手册与 15 条 FAQ）与 [人机对战](https://satsuki-nozomu.github.io/satsuki-no-project/games/da-qiang/play/)。
- 玩法：1 名人类玩家 + 1–6 个机器人（默认 3）。1 个机器人是双人模式，2–6 个机器人是多人模式；机器人难度为简单 / 普通 / 困难三档，默认普通。每局所有人初始 1 条命、0 发子弹；子弹库存与存活状态跨回合保留到本局结束，重开新局全部重置。
- 行动：每回合所有存活玩家同时秘密提交攒子弹、普通防御、超级防御、射击或投弹。普通子弹先按每一对玩家抵消，再对每个目标取剩余最大值；普通防御挡不超过 3 发，双人模式的超级防御只挡恰好 4 发、多人模式挡 1–4 发；5 发可直接投弹，炸弹无视防御，成功投弹者用自己的投弹抵消所有对己炸弹伤害。
- 结构：`assets/games/gun/gun-rules.js` 是纯规则引擎（无 DOM、可在 Node `require`），包含合法行动生成、逐对抵消、最大值、防御判定、炸弹抵消、逐步结算快照、排名与重开；`gun-ai.js` 只用公开状态和合法动作，简单为贪心评估，普通加入威胁 / 防守 / 抵消评估，困难在候选合法动作上做 1 步同回合前瞻；`gun-controller.js` 在人类提交前隐藏保存机器人行动，提交后逐步骤回放；`gun-ui.js` 只做 DOM 渲染、射击弹窗、设置与计时器。对战页由 `games-src/gun/play-body.html` 模板构建。
- 手册：`games-src/gun/manual.md` 有 8 章、7 张表格（39 行表体）与 15 条 FAQ；`tools/build.py` 的 `render_gun_rulebook()` 将其渲染为由 8 个 `<details>` 组成的可折叠章节，标题、表格在移动端可在容器内横向滚动。公开页只呈现游戏手册与游戏说明，不显示内部口径或待确认清单。
- 设置与进度：机器人数量、难度、“加速”以及高级规则选项写入浏览器 `localStorage`（键 `satsuki-gun-settings-v1`）。对局只在内存中；页面会提示刷新、关闭或离开会丢失进度，并在刷新 / 关闭 / 站内跳转 / 重开 / 结束前确认。人类操作全部通过只展示当前合法行动类别的按钮与射击弹窗完成；机器人的具体行动在人类提交前不公开，提交后统一公开并分步结算，默认约 0.9 秒一步、加速约 0.26 秒一步。
- 规则解释：`assets/games/gun/gun-rules.js` 的 `DEFAULT_CONFIG` 提供 `modeBasis`（默认 `initial`：模式由开局总人数决定；可设 `active`：每轮按本轮开始时的存活人数判定双人 / 多人）与 `tieRankPolicy`（默认 `competition`，并列后按下一位名次跳号；可设 `dense`：并列后名次紧邻）。设置区的“高级规则选项”可以在开局前切换这两项；维护者口径、未明确点与待确认问题记录在 [docs/GUN_RULE_QUESTIONS.md](docs/GUN_RULE_QUESTIONS.md) 与 `games-src/gun/rule-notes.json`，不会渲染到公开页面。
- 验证命令（Node 仅本地开发使用，站点运行不依赖 Node / npm / 构建链）：

```powershell
node tests/gun.test.cjs
node tests/punch.test.cjs
python tests/test_site.py
python tools/build.py --check
```

## 小工具：《线性方程组求解器》

- 入口：<https://satsuki-nozomu.github.io/satsuki-no-project/tools/linear-system-solver/>。栏目页在 <https://satsuki-nozomu.github.io/satsuki-no-project/tools/>。
- 功能：支持 n = 1–8 的 Ax = b，表格输入 A、b；选择 8 种算法中的一种，显示当前解向量、绝对/相对残差并代回验证；步骤可上一步、下一步、播放、暂停、重置，也可用滑杆跳到任意一步；播放速度可在 0.5×–3× 之间调整。移动端的矩阵和测试表在容器内横向滚动。
- 算法（全部来自附件 `linear_solvers.cpp` 并以原生 JS 移植，不调用 C++）：列主元高斯消元、Doolittle LU（列主元）、Cholesky、Thomas（追赶法）、Jacobi、Gauss-Seidel、SOR、SSOR。没有实现附件之外的 Cramer 规则或 Gauss-Jordan，算法名称与 C++ 源码一一对应。
- 参数：小数显示精度（2–12 位）、主元容差倍率 k（默认 100，公式 `k × ε × n × max|aᵢⱼ|`）、迭代法的收敛容差 tol、最大迭代次数 maxIter（1–10000）、初值 x₀；SOR/SSOR 额外使用松弛因子 ω（0 < ω < 2）。直接法忽略 x₀ / tol / maxIter / ω。
- 步骤轨迹：高斯类展示选主元、行交换、消元乘子、回代；LU 展示紧凑工作矩阵、L/U 形成、前代与回代；Cholesky 展示 L 的逐项构造与两次回代；Thomas 展示追赶表、前向消元与反向回代；四种迭代法展示每次迭代的 x 向量、本次更新误差、绝对/相对残差与收敛判据。相邻步骤中变化的元素、选中的列、主元及操作行会高亮，公式区给出必要的乘子、主元或更新式。
- 测试数据：从 `test_cases.cpp`（与 `test_runner.cpp` / `out.txt` 同一批数据）提取 10 组用例、20 次算法运行（13 次预期成功、5 次预期失败、2 次预期未收敛），原样保留 A、b、精确解、x₀、tol、maxIter、ω、逐项容差与失败关键词，详细分析见 [docs/LINEAR_SOLVER_ANALYSIS.md](docs/LINEAR_SOLVER_ANALYSIS.md)。
- 页面“运行测试用例”会在浏览器里重跑上述 20 次求解并逐项核验；不是写死的通过状态。算法输入与测试容器在 390 / 320 宽下没有页面级横向溢出，8×8 的矩阵表格在自身滚动容器内横向滑动。
- 开发文件：`assets/tools/linear-system-solver/linear-solver.js`（纯算法核心 + 步骤生成）、`cases.js`（附件测试数据）、`verifier.js`（逐项核验）、`ui.js`（DOM 与回放）、`linear-solver.css`；页面模板在 `tools-src/linear-system-solver/body.html`，构建分支是 `tools/build.py` 的 `render_linear_solver_page()`。
- 验证命令（Node 仅本地开发使用，站点运行不依赖 Node / npm / 构建链）：

```powershell
node tests/linear-solver.test.cjs
node tests/punch.test.cjs
python tests/test_site.py
python tools/build.py --check
```

已知边界：输入是逐格文本解析的有限数字，不接受符号计算；显示精度只影响渲染、不改变双精度运算；主元/对角阈值使用的是 C++ 同源的相对工程判据，不等价于严格数学奇异判定；迭代法的收敛判据与 C++ 一致，是相对残差判据，不是解误差判据；大规模或病态矩阵可能得到“算法成功但精度有限”的结果。浏览器端不支持超过 10000 次迭代；C++ 本身的“返回最后有限迭代结果”也保留为非可靠解的提示。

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

### 如何向“小游戏”“小工具”或“hap项目”新增卡片

只改一个数据文件：

- 小游戏 → `data/games.js` 的 `cards` 数组；
- 小工具 → `data/tools.js` 的 `cards` 数组；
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
| `gameId` | 可选，目前支持 `"punch"`（《打拳》）与 `"gun"`（《打枪》）。带此值的卡片会多出“开始对战”、玩家手册 / 游戏介绍与本机对战页 `games/<slug>/play/`；普通卡片不要填写 |
| `toolId` | 可选，目前只支持 `"linear-system-solver"`。带此值的卡片使用 `tools-src/linear-system-solver/body.html` 生成交互工具页；普通卡片不要填写 |

完成数据修改后，在仓库根目录执行：

```powershell
python tools/build.py
python tools/build.py --check
```

构建脚本会自动校验 slug、状态、年份、字段与数据格式，并生成（或清理过期）静态目录：

- 列表页：`games/index.html`、`tools/index.html` 或 `hap-projects/index.html`；
- 详情页：`games/<卡片slug>/index.html`、`tools/<卡片slug>/index.html` 或 `hap-projects/<卡片slug>/index.html`；
- 线上地址：`https://satsuki-nozomu.github.io/satsuki-no-project/games/<卡片slug>/`、`.../tools/<卡片slug>/` 或 `.../hap-projects/<卡片slug>/`。
- `gameId: "punch"` 的卡片还会生成 `games/da-quan/play/index.html`；`gameId: "gun"` 的卡片还会生成 `games/da-qiang/play/index.html`。对 `games-src/punch/` 或 `games-src/gun/` 的手册修改不会直接改生成页，仍由同一个构建脚本嵌入规则页。
- `toolId: "linear-system-solver"` 的卡片会用 `tools-src/linear-system-solver/body.html` 生成带交互的静态工具页；若新增另一种工具类型，需要扩展 `tools/build.py` 的 `validate_category()`、`render_linear_solver_page()`（或新增对应的渲染函数）与 `build_html_outputs()` 的分支。

**不要直接编辑生成的 `index.html`、`games/index.html`、`tools/index.html`、`hap-projects/index.html`、`games|tools|hap-projects/<slug>/index.html`、`games/da-quan/play/index.html` 或 `games/da-qiang/play/index.html`**，下次构建会覆盖。新增、修改、删除普通卡片只需要改数据文件后重跑构建；《打拳》还要改 `games-src/punch/` 与 `assets/games/punch/` 的源文件，《打枪》还要改 `games-src/gun/` 与 `assets/games/gun/` 的源文件；求解器还要改 `tools-src/linear-system-solver/` 与 `assets/tools/linear-system-solver/` 的源文件。

### 如何新增小工具算法 / 测试用例

当前只有《线性方程组求解器》一种专用工具，以下说明以它为例：

1. **新增算法**：在 `assets/tools/linear-system-solver/linear-solver.js` 的 `ALGORITHMS` 中登记 `{id, name, category, needsIteration, needsOmega, description}`（`category` 为 `"direct"` 或 `"iterative"`）；实现对应的求解函数，返回 `{converged, x, iterations, residual, relativeResidual, message, steps}`；最后在 `solveSystem()` 的 `switch` 中注册。算法函数必须保持纯计算、不得访问 DOM，输入 `A`、`b` 不被原地修改。新算法若要出现在下拉框与测试核验中，只需要登记到 `ALGORITHMS`，页面会自动读取。
2. **步骤轨迹**：每个 `addStep(steps, phase, title, description, extra)` 的 `extra` 可包含 `formula`、`matrix`、`panels`、`highlight`、`metrics`。`matrix` 与 `panels` 用 `table(id, label, columns, rows)` 生成快照；行列索引从 0 开始，`highlight` 支持 `{rows:[…], cols:[…], pivot:[row,col], cells:[[row,col],…]}`。面板对象也可设置 `highlight`。页面的 `ui.js` 会自动比较相邻步骤同 `id` 的表格并标出变化单元格。修改算法时请同时检查成功、奇异失败、参数失败、达到最大迭代次数等路径都有清晰步骤或消息。
3. **新增测试用例**：在 `assets/tools/linear-system-solver/cases.js` 的 `CASES` 中增加一组（或在已有组 `runs` 中增加一次运行）。保留来源的 `A`、`b`、`exact`、`options`（`tolerance`、`maxIterations`、`omega`、`initialVector`）；每个 run 包含 `method`、`label` 与 `expectation`：
   - `kind: "success"`：写 `solutionTolerance`、`relativeResidualTolerance`；直接法再加 `direct: true`、`absoluteResidualTolerance`；
   - `kind: "failure"`：写 `keywords`，核验 `converged=false`、非空消息且包含任一关键词；
   - `kind: "not-converged"`：写 `keywords`，核验返回有限最后向量与迭代范围。
   `verifier.js` 会按原始断言现场核验；不要填写“通过”结果字段。若用例总数或运行次数改变，同步 `tools-src/linear-system-solver/body.html` 的“10 组用例 · 20 次算法运行”文案与本节说明。
4. **新增/修改工具页面**：页面骨架是 `tools-src/linear-system-solver/body.html`，样式和交互在 `assets/tools/linear-system-solver/`。页面引用资源只走 `tools/build.py` 的 `extra_head` 相对路径注入；不要引入 CDN、外部字体、图标库或 Node 构建依赖。
5. **验证**：改完运行 `node --check` 对应 JS 文件、`node tests/linear-solver.test.cjs`、`python tests/test_site.py`、`python tools/build.py --check`。只改 JS/CSS 模板时不需要手工改生成页；若改了 `data/tools.js` 或 `body.html`，运行 `python tools/build.py` 重新生成 `tools/index.html` 与 `tools/linear-system-solver/index.html`。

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
- [ ] 若改动《打拳》：`node tests/punch.test.cjs` 全部通过，公开规则页仍只包含完整手册（5 张规则表 / 40 条 FAQ），不含开发或交付说明；本机与窄屏对战流程、丢失进度提示和设置保存正常；飞机装弹只能在地面、困难模式金指失败按淘汰顺序掉级、日志位于棋盘上方、多人机器人多胜时可逐条播放/跳过，玩家卡同时显示可用武器。
- [ ] 若改动《打枪》：`node tests/gun.test.cjs` 全部通过，公开介绍页完整保留 8 章、7 张表格与 15 条 FAQ，章节可折叠、窄屏表格可横向滚动；结算顺序、超级防御范围、炸弹抵消、同回合并列与重开均通过测试；人类只能提交合法行动，机器人不会提前读取秘密选择，分步结算、加速与设置保存正常。
- [ ] 若改动《线性方程组求解器》：`node tests/linear-solver.test.cjs` 全部通过；页面“运行测试用例”显示 20 / 20，通过/失败归因与 `docs/LINEAR_SOLVER_ANALYSIS.md` 一致；逐步回放和 8×8 矩阵的窄屏横向滚动可用。
- [ ] 窄屏（≤760px）卡片自动堆叠、无横向滚动条。
- [ ] `git status` 已包含数据、生成页与必要的预览图；没有把 `.tools/`、`_site/`、token 加入提交。
- [ ] `git push origin main` 成功；`gh run watch` 显示部署成功；线上每个栏目 URL 与新增卡片 URL 返回正常。
