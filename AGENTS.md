# AGENTS.md — 皐月ノPROJECT 后续维护约定

本文件面向后续接手这个仓库的 Agent。开始工作前，请同时阅读 [README.md](README.md) 的“维护说明”和 [UPDATE_PROMPT_TEMPLATE.md](UPDATE_PROMPT_TEMPLATE.md)。

## 一句话定位

这是一个公开的纯静态 GitHub Pages 站点，网站名固定 **皐月ノPROJECT**，用户 `satsuki-nozomu`，仓库 `satsuki-no-project`，线上根地址 <https://satsuki-nozomu.github.io/satsuki-no-project/>。保留本地完整 Git 工作副本，后续更新通过增量提交、推送 `main`、由 GitHub Actions 构建并部署。

## 不可破坏的约束

1. **纯静态**：运行时只用 HTML、CSS、原生 JavaScript；不要引入 React/Vue/Next、npm/Node 构建链、外部 CDN、外部字体、图标库或追踪脚本。构建/预览工具只用 Python 标准库。
2. **不要实现搜索**：全站没有搜索框、搜索按钮或搜索逻辑；不要“顺手”添加。
3. **路径固定**：
   - 栏目：`/<栏目slug>/`，当前 `project-intro`、`games`、`tools`、`hap-projects`；
   - 卡片：`/<栏目slug>/<卡片slug>/`，当前见 README；
   - slug 只使用小写英文、数字、连字符（`^[a-z0-9]+(?:-[a-z0-9]+)*$`），不使用中文、空格或特殊字符。
4. **真实静态目录**：栏目与卡片详情必须是实际目录中的 `index.html`，不依赖服务端路由，不使用 History API，刷新和书签直达都必须正常。根 `index.html` 直接显示“项目介绍”。
5. **链接相对化**：站内导航、资源、目录卡片、详情页跳转使用相对路径；`data/site.js` 保留 `basePath: "/satsuki-no-project"`，只用于 404 与预览。不要在内部链接硬编码用户名/域名。本地 `file://` 双击和 Pages 子路径都必须可打开。
6. **单一内容源**：栏目与卡片内容在 `data/site.js`、`data/intro.js`、`data/games.js`、`data/tools.js`、`data/hap-projects.js`；《打拳》的完整规则原文在 `games-src/punch/manual.md`，对战页模板与规则口径表在 `games-src/punch/`；《打枪》的完整规则原文在 `games-src/gun/manual.md`，对战页模板与规则口径表在 `games-src/gun/`；求解器的页面模板在 `tools-src/linear-system-solver/body.html`，算法、测试数据与交互在 `assets/tools/linear-system-solver/`。生成的 `*.html` 不要直接编辑。每次改数据后运行 `python tools/build.py`，并把生成的 HTML 一起提交，保持仓库根目录可直接双击。
7. **素材与背景**：壁纸固定在 `assets/bg.jpg`（由用户在本次任务提供），全站通过 `assets/css/style.css` 的 `body` 相对 URL `../bg.jpg` 使用；保留 `background-size: cover; background-position: center; background-attachment: fixed`，窄屏（≤760px）已切为 `scroll`。白色/深色蒙板 `body::before` 必须保持 `fixed; inset: 0; z-index: 0; pointer-events: none;`，内容层高于它。主题默认浅色。
8. **禁止搬运参考站内容**：只参考了 OI Wiki 的文档分栏与 Whale's Garden 的卡片目录形式；不要复制这两站的文案、题目、项目名、图片或素材。所有新增文案应原创；公开页面不写占位说明，转载内容须有明确授权与出处。
9. **凭据安全**：永远不要把 PAT、OAuth token、密码写入仓库文件、提交信息、聊天提示词或日志。不要索要 GitHub 密码。若必须认证，先查 `gh auth status`；未登录时引导用户用浏览器设备授权，或在安全环境用仅限本仓库所需权限的 fine-grained PAT。不要复用或打印无关凭据。
10. **固定元信息**：网站名 `皐月ノPROJECT`；GitHub 用户名 `satsuki-nozomu`；仓库 `satsuki-no-project`，**public**；默认分支 `main`；远程 `origin` = <https://github.com/satsuki-nozomu/satsuki-no-project.git>；本地工作目录 `D:\work\satsuki_no_project`。
11. **公开页面洁净（对此后所有项目生效）**：凡是会进入生成 HTML 或浏览器可见 DOM 的文案（`data/*.js`、页面模板、运行时 JS 中的提示、按钮、`aria-label` 等）都只能呈现给访客的成品说明；不得出现“开发中 / 交付中 / 待确认 / 占位”、附件或内部测试文件来源、内部文件或函数名、“写死 / 回归测试 / 测试数据”、内部实现口径等说明。来源分析、维护约定、测试方法与交接信息只留在 `README.md`、`AGENTS.md`、`docs/`、`tests/`。每次交付前运行 `tests/test_site.py` 的公开文案检查，并在 `python tools/build.py` 后搜索生成 HTML；不能只检查截图。允许解释产品用法与技术特性（例如“本地浏览器计算”），但不要泄露开发过程或交付话术。

## 当前结构速查

- 顶栏登记：`data/site.js` → `nav` 数组（slug、label、type、icon、code、palette、description、dataFile、dataGlobal）。
- 文档式介绍：`data/intro.js`（`sidebar` / `toc` 的 `#锚点` 对应 `welcome` 或 `sections[].id`；`kind: "directory"` 自动列出卡片栏目）。
- 卡片数据：`data/games.js`、`data/tools.js`、`data/hap-projects.js` 的 `cards`；字段表见 README。
- **`hap项目` 的准确含义**：在 DSH 辅助下打包的 HarmonyOS 系统安装包（HAP），不是网页小实验。当前只收录 `ebookreader`（みゃー姉 — 本地电子书阅读器）这一个真实项目，外链固定为 <https://github.com/satsuki-nozomu/ebookreader>，卡片地址为 `hap-projects/ebookreader/`。首页与 hap项目栏目介绍要保留“在 DSH 辅助下打包”的说明；电子书阅读器的简介不要写版本号、API 级等易过时的细节。除非用户明确要求增加新的真实 HAP 项目，否则不要往这个栏目补占位条目。
- **`小游戏` 的当前内容**：有 2 张真实可玩卡片《打拳》与《打枪》，未实现的占位卡片已删除。`data/games.js` 中《打拳》带有 `"gameId": "punch"`，生成规则页 `games/da-quan/` 与人机对战页 `games/da-quan/play/`；《打枪》带有 `"gameId": "gun"`，生成游戏介绍 / 完整手册页 `games/da-qiang/` 与人机对战页 `games/da-qiang/play/`。不要重新加入占位卡片或把它改回普通占位卡片。
- **《打拳》的实现边界**：规则只能写在 `assets/games/punch/rules.js`（无 DOM）；`ai.js` 只用公开状态和合法动作，猜拳层 `chooseGesture(rng)` 不接收状态 / 人类选择；`controller.js` 管阶段机并在人类出拳前私存机器人手势；`ui.js` 只渲染与交互。对战页通过 `games-src/punch/play-body.html` 与 `tools/build.py` 的专用分支生成。当前公布手册 `games-src/punch/manual.md`（365 行）不得删节；标题 / 5 张表格 / 40 条 FAQ 完整展示。**公开规则页只展示手册正文与目录，不渲染实现口径、待确认问题或任何开发交付说明。** 维护者口径见 `docs/PUNCH_RULE_QUESTIONS.md` 与 `games-src/punch/rule-notes.json`，它们只留在仓库内，不要挂到公开页面。
- **《打拳》规则口径**：`rules.js` 的 `DEFAULT_CONFIG` 是唯一默认口径值来源；改动默认值或选项时同步 `games-src/punch/rule-notes.json`、`docs/PUNCH_RULE_QUESTIONS.md` 与测试。金指严格口径（`goldWinRequiresAllKills: true`、`goldWinImmediateOnReach: false`）与 `AI.goldFrontRunnerId` 的“领先者确定后其他机器人空过”策略是配套的：没有它，7 人局会在全员金指后极难结束；不要把这条 AI 策略误写进规则引擎。对局页必须保留“进度不会保留”的可见提示、刷新 / 关闭前的 `beforeunload` 守卫、站内跳转与重开 / 结束时的确认。棋盘层要从低到高在上方排列，并在每层列出同格玩家、层数与水平位置。界面必须显示“目前武器”（工具栏、当前行动者和玩家卡），玩家卡还要显示按等级对应的“可用武器”；默认 `allowUnarmedSwitch: false`，不得生成“放下 / 收起武器”动作；`ai.js` 的 `WEAPON_HOLD_BONUS` 用于让机器人更愿意拿起当前等级武器，但没有更优即时动作时勿删除。飞机“装弹”只能在地面（H0）进行，装弹后仍须位于目标正上方至少 1 层且同一水平位置才能执行“死”。
- **《打拳》困难模式与日志**：`hardMode` 默认 false，可由设置区复选框、Controller `hardMode` 或 `config.hardMode` 开启；本轮开始时已是 Lv.12「金指」但未获胜的玩家按本轮在自己之后被淘汰的玩家数掉级，`to = max(9, from - min(3, eliminatedAfter))`，最低 Lv.9「黑洞」；同一次多杀按 `eliminateTarget` 结算顺序记录在本轮 `roundEliminationOrder`，最后存活者计 0，本轮才升金指不触发。行动日志面板必须在操作台下方、棋盘上方（窄屏也靠前）；多人模式单回合有多名机器人获胜时，机器人行动日志必须逐条按当前节奏播放，并提供“跳过本回合日志播放”按钮；跳过只快速完成当前回合剩余机器人行动，不得跳入下一回合。玩家卡显示“可用武器”（等级对应）与“目前武器”，两者不要混为一谈。
- **《打拳》测试**：修改规则、AI、控制器或页面操作后运行 `node tests/punch.test.cjs`（仅开发用，站点运行不依赖 Node）。必须连同 `python tools/build.py --check` 一起通过。
- **《打枪》的实现边界**：规则只能写在 `assets/games/gun/gun-rules.js`（无 DOM、可 Node `require`）；`gun-ai.js` 只接收公开状态和合法动作，简单为贪心评估、普通加入威胁 / 防守 / 抵消评估、困难在候选合法动作上做 1 步同回合前瞻；`gun-controller.js` 在人类提交前隐藏保存机器人行动，提交后按 `resolveRound` 的逐步快照回放并记录日志；`gun-ui.js` 只渲染、处理射击弹窗 / 设置 / 计时器。对战页通过 `games-src/gun/play-body.html` 与 `tools/build.py` 的 gun 专用分支生成。当前手册 `games-src/gun/manual.md`（258 行）有 8 章、7 张表格、15 条 FAQ；`render_gun_rulebook()` 用 8 个 `<details>` 做章节折叠。**公开介绍页只展示完整手册与目录，不渲染实现口径、待确认问题或任何开发交付说明。** 维护者口径见 `docs/GUN_RULE_QUESTIONS.md` 与 `games-src/gun/rule-notes.json`，只留在仓库内。
- **《打枪》规则口径**：`assets/games/gun/gun-rules.js` 的 `DEFAULT_CONFIG` 是唯一默认口径值来源；改动默认值或选项时同步 `games-src/gun/rule-notes.json`、`docs/GUN_RULE_QUESTIONS.md` 与测试。默认 `modeBasis: 'initial'`（2 人为双人模式、3 人及以上为多人模式，按开局总人数固定；`active` 则每轮按本轮开始时存活人数重判），默认 `tieRankPolicy: 'competition'`（并列后下一组跳号；`dense` 紧邻）。结算必须保持：普通子弹按每一对玩家抵消，再对每个目标取剩余最大值（不累加、只适用于普通子弹）；普通防御挡 ≤3 发；超级防御要预先声明且消耗 1 发，双人只挡恰好 4 发、多人挡 1–4 发，声明后受 0 发也消耗；5 发直接投弹，炸弹无视防御，普通子弹阶段后被淘汰的投弹者不生效且不返还 5 发；成功投弹者用自己的投弹抵消对所有对己炸弹伤害；同回合轮内出局者并列，晚出局名次更高；攒子弹只在回合结束仍存活时 +1，新一局全部重置。每名存活玩家每回合都必须提交规则生成的合法动作，不能空过。
- **《打枪》界面与测试**：设置区必须有机器人数量（1–6，1 为双人模式、2–6 为多人模式，默认 3）、难度（简单 / 普通 / 困难，默认普通）与加速；“高级规则选项”的两个下拉框把 `modeBasis` 与 `tieRankPolicy` 暴露给开局前切换并持久化，不能删除或隐藏成仅代码配置。对局中只显示当前合法行动类别，射击用弹窗分配每目标 1–4 发且总发数 ≤ 库存；机器人行动在人类提交前不得写入可见 DOM / 日志。提交后按公开行动、逐对抵消、最大值、防御与出局、成功投弹者、投弹抵消、范围伤害、回合排名分步显示；人类出局但还有多名玩家时必须自动继续到结束。保留“进度不会保留”提示、`beforeunload` 守卫、站内跳转与重开 / 结束确认，设置保存到 `localStorage` 键 `satsuki-gun-settings-v1`。修改后运行 `node tests/gun.test.cjs`、`node tests/punch.test.cjs`、`python tests/test_site.py`、`python tools/build.py --check`。
- **`小工具` 的当前内容**：只有 1 张真实卡片《线性方程组求解器》，slug `linear-system-solver`、`"toolId": "linear-system-solver"`，卡片路径 `tools/linear-system-solver/`。`data/tools.js` 的栏目文案、`data/site.js` 的 `tools` 顶栏登记不要删掉；不要添加占位工具卡。
- **《线性方程组求解器》实现边界**：`assets/tools/linear-system-solver/linear-solver.js` 是纯算法核心（无 DOM），全部 8 种算法从附件 C++ 移植：列主元高斯消元、Doolittle LU、Cholesky、Thomas、Jacobi、Gauss-Seidel、SOR、SSOR；`cases.js` 保留 `test_cases.cpp` / `test_runner.cpp` 的 10 组、20 次运行（13 成功 + 5 预期失败 + 2 预期未收敛）；`verifier.js` 现场核验，`ui.js` 只做页面交互。步骤必须继续带 `phase/title/description/matrix/panels/metrics/highlight` 等轨迹字段；不得把结果写死成通过或改成仅显示最终答案。页面必须保留 1–8 阶输入、8 种算法下拉、精度 / 主元容差倍率 / tol / maxIter / x₀ / ω 参数、上一步 / 下一步 / 播放 / 重置 / 滑杆跳步、播放速度（0.5×–3×）调整、最终解与残差、10 组测试重跑。移动端矩阵与测试表只能在各自容器内横向滚动，页面级不得溢出。
- **《线性方程组求解器》测试**：修改 JS、步骤轨迹、用例或模板后运行 `node tests/linear-solver.test.cjs`、`node tests/punch.test.cjs`、`python tests/test_site.py`、`python tools/build.py --check`。来源分析与 JS / C++ 数值差异记录在 `docs/LINEAR_SOLVER_ANALYSIS.md`；页面文案里的“10 组用例 · 20 次算法运行”若数量改变要同步更新模板和文档。
- 构建：`python tools/build.py`；同步检查：`python tools/build.py --check`；干净上线目录：`python tools/build.py --output _site`。
- 预览：直接双击 `index.html`，或 `python tools/preview.py` → <http://127.0.0.1:8000/satsuki-no-project/>。
- 输出：`index.html`、`project-intro/index.html`、`games/index.html`、`games/<slug>/index.html`、`games/da-quan/play/index.html`、`games/da-qiang/play/index.html`、`tools/index.html`、`tools/<slug>/index.html`、`hap-projects/index.html`、`hap-projects/<slug>/index.html`、`404.html`、`.nojekyll`、`.build-manifest.json`。
- 全部生成 HTML 开头有“由 tools/build.py 生成，不要直接编辑”的注释，`.build-manifest.json` 记录上次生成的文件集合，构建时安全清理过期生成页。
- 部署：`.github/workflows/pages.yml`，`push main` 或 `workflow_dispatch`；Source 必须为 GitHub Actions；发布目录为 CI 临时产物 `_site/`。工作流先在 runner 上重建 `_site`，所以只改数据并推送也能上线，但本地工作副本仍需运行构建后提交，保持可双击和 `--check` 通过。

## 标准更新流程

1. 先运行 `git status --short`、`git branch --show-current`，确认在 `main`、工作区干净或只含本次改动；不要把用户未提交的无关改动混进提交。
2. 读相关数据文件后再改。新增卡片只改对应 `data/*.js` 的 `cards` 数组；之后运行 `python tools/build.py`，它同时校验数据与同步生成页。
3. 运行 `python tools/build.py --check`。检查生成的列表页、详情页和关键文案；可双击 `index.html` 或起 `python tools/preview.py`。
4. 随后提交并推送：
   ```powershell
   git status --short
   git diff --stat
   git add -A
   git commit -m "content: add <card-slug> card"
   git push origin main
   ```
   注意只 add 本次相关文件，避免把 `.tools/`、`_site/`、`.qa/`、临时文件提交。
5. 确认 Pages 运行结果：
   ```powershell
   gh run list --workflow pages.yml --limit 5
   gh run watch
   ```
   可查看部署返回的 origins/URL；若失败用 `gh run view --log-failed` 定位。必要时 `gh workflow run pages.yml` 手动重跑。
6. 用 HTTP 请求检查根路径、每个顶栏栏目 URL、新增卡片 URL 与 `assets/bg.jpg` 返回 200，并确认新标题出现在线上 HTML 中。不要只以 `git push` 成功代替线上验证。

## 本机工具

在这个 Windows 工作副本中，系统 PATH 原本没有全局 git/gh，便携工具放在被忽略的 `.tools/`：

- Git：`D:\work\satsuki_no_project\.tools\git\cmd\git.exe`（2.56.1）
- GitHub CLI：`D:\work\satsuki_no_project\.tools\gh\bin\gh.exe`（2.108.0）
- Python（DSH 自带，本次构建使用）：`C:\Users\Wang Sihan\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`
- Git 在本机通过本地 `.git/config` 的 `http.proxy=http://127.0.0.1:7897` 走系统代理；手动运行 `gh` 前请设置 `$env:GH_CONFIG_DIR='D:\work\satsuki_no_project\.tools\gh-config'`，Git 的本地 credential helper 已内置该变量并调用 `.tools\gh\bin\gh.exe`。代理端口若变化，用 `git config --local http.proxy http://127.0.0.1:<端口>` 调整。这些配置不应提交。
- `.tools/` 不进 Git；新环境重新安装上述工具、克隆仓库即可。远程 URL 固定，仓库本地 git 身份只配置在 `.git/config`。
- 先看 `gh auth status` 是否已登录；不要把 token 打印到输出或写进文件。若登录失效，请用户完成 `gh auth login --web --git-protocol https` 设备授权，或安全地提供仅限 `satsuki-no-project` 所需权限的 fine-grained PAT（`gh auth login --with-token`，不要贴在仓库文件中）。
- 推送 `.github/workflows/` 的改动需要 `workflow` scope；若授权范围变化导致被拒绝，使用 `gh auth refresh --hostname github.com --scopes workflow` 并在浏览器由用户确认，再重试 `git push`。

## 常见改动

### 新增卡片

1. 选择栏目：小游戏 → `data/games.js`；小工具 → `data/tools.js`；hap项目 → `data/hap-projects.js`。
2. 在 `cards` 末尾加对象：`slug`（唯一、合法）、`title`、`status`（只能是 `已完成` / `进行中` / `转载`）、`year`（四位字符串）、`summary`（一两句）、`tags`、`body`（段落数组）、`notesTitle`、`notes`、`entryNote`、可选 `palette` 与 `externalUrl`。模板见 README。当前可用 `"gameId": "punch"`（《打拳》）或 `"gameId": "gun"`（《打枪》）触发相应的游戏规则页 / 对战页；只有《线性方程组求解器》可加 `"toolId": "linear-system-solver"`（触发交互工具页）；工具与游戏不可同时填写，普通卡片不要填。
3. 若 `externalUrl` 有值，卡片和详情页会出现外部按钮；**仍保留**静态详情页，不要把详情页改成跳转页。
4. `python tools/build.py` → `--check` → 验证列表与详情 → 提交推送 → 等 Actions → 检查线上 URL。完整 slug 地址为 `https://satsuki-nozomu.github.io/satsuki-no-project/<栏目slug>/<卡片slug>/`。

### 新增小工具算法 / 测试用例

- 算法在 `assets/tools/linear-system-solver/linear-solver.js`：在 `ALGORITHMS` 登记元数据，实现无 DOM 求解函数返回 `{converged, x, iterations, residual, relativeResidual, message, steps}`，并在 `solveSystem()` 的 `switch` 注册。页面下拉框会读取 `ALGORITHMS`；保留原有相对残差判据、直接法 `iterations = 0` 与失败消息含义。
- 步骤轨迹用 `addStep(...)` 生成；`matrix` / `panels` 用 `table(...)`，`highlight` 支持 `rows / cols / pivot / cells`（0 基索引），`metrics` 不得写死最终结果。相邻步骤同 `id` 的表格由 `ui.js` 自动差分高亮。
- 测试用例在 `assets/tools/linear-system-solver/cases.js` 的 `CASES` 与 `runs`；保留原始 `A/b/exact/options` 与逐项 `expectation`（`success` / `failure` / `not-converged`），由 `verifier.js` 现场核验，不要写“通过”字段。新增算法、用例后同步更新 `node tests/linear-solver.test.cjs` 的覆盖断言；如用例数变化，同步 `tools-src/linear-system-solver/body.html` 文案与 README。
- 改模板后必须 `python tools/build.py`；改 JS/CSS 后至少 `node --check` 对应文件、`node tests/linear-solver.test.cjs`、`python tools/build.py --check`。详细字段和命令见 README 的“如何新增小工具算法 / 测试用例”。

### 新增顶栏栏目

1. 在 `data/site.js` 的 `nav` 添加登记；`type: "cards"` 需要 `palette`（`sky|amber|pine`）、`code`、`dataFile`、`dataGlobal`。
2. 新建对应 `data/<name>.js`，使用 `window.<dataGlobal> = { eyebrow, headline, intro, note, cards: [...] };` 的 JSON 数据格式。`dataFile` 与 `dataGlobal` 必须匹配。
3. 构建后会自动生成 `<slug>/index.html` 与 `<slug>/<card-slug>/index.html`，并自动进入顶栏、菜单、项目介绍目录和统计。
4. `type: "intro"` 目前只能有一个（`project-intro`）；如果要添加另一种页面类型，先扩展 `tools/build.py` 并同步更新 README/AGENTS。
5. 标准流程验证并推送；最终栏目地址 `<pages>/satsuki-no-project/<新slug>/`。

### 修改项目介绍 / 背景 / 样式

- 介绍正文、侧栏、TOC、F.A.Q. 都改 `data/intro.js`；锚点必须一致。
- 换壁纸：覆盖 `assets/bg.jpg`，不要改 HTML。可读性不够就调 `assets/css/style.css` 顶部的 `--scrim`（浅色 0.60–0.82，较花的新图建议 0.78–0.82）；不要移除固定蒙板或 `body` 的壁纸相关属性。
- 视觉样式集中在 `assets/css/style.css`；交互只在 `assets/js/site.js`。不要在此加入搜索。
- 改完都要重新 `python tools/build.py`（至少检查 `--check`）并推送。

## 完成标准（给后续 Agent）

- 数据、生成页、提交与远端 `main` 一致；工作区干净。
- 本地 `python tools/build.py --check` 通过，`index.html` 与相应详情文件存在。
- 线上 Actions 部署成功，根地址、4 个栏目 URL、本次新增的卡片 URL 返回 200 且包含预期内容。
- 最终答复列出站点/栏目链接、本次变更、验证结果；如果认证或 GitHub 权限受阻，明确说明卡在哪一步，引导用户完成浏览器授权或提供仅限仓库的 fine-grained PAT，**不要索要密码或写入 token**。
