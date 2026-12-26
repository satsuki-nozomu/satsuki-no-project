# 附件分析：线性方程组 C++ 求解器 → 浏览器工具

本文记录用户提供的 `D:\work\应用数学\线性方程组.zip` 中与本次小工具相关的源码分析、测试提取方式和移植差异。zip 中绝大多数文件是 `.tools/ziglang/` 工具链以及 `.exe/.lib/.o/.pdb` 编译产物，与网站无关；只解压并阅读了下列源文件和报告，未把工具链或可执行文件放进仓库。

| 文件 | 行数 | 大小 | SHA-256 |
| --- | ---: | ---: | --- |
| `linear_solvers.cpp` | 1663 | 76293 B | `631e3d6783ccaf026be0536b2fd5b64ab2e2dd506e521f3e06cbeb1b43fb0d06` |
| `test_cases.cpp` | 885 | 34344 B | `e96d137d6aabd306511375d0a4dc3013dd48849200382e4c8121cbbebf885329` |
| `test_runner.cpp` | 1141 | 47037 B | `4c9a0e5d25487fd9c9135e7af4733c5f1aff8b7a2725808bb76079b723f17b68` |
| `run.txt` | — | 7086 B | `0f5b9ff34f6a381083c0ecf790ea576da05b0c89aa588685292c0b560fe2c496` |
| `out.txt` | 486 | 30989 B | `6095cac6331d99d5000f9c69ca847716868add6e8ad3d8c8d637d8d8e49a5077` |

`run.txt` 是 UTF-16 的较早独立试跑记录（普通 3×3、对称正定 3×3 等示例，不是下面 10 组主回归数据）；`out.txt` 是 `test_runner.cpp` 生成的当前 10 组报告，UTF-8。`test_cases.cpp` 与 `test_runner.cpp` 使用同一批 10 组输入，但前者是用断言检查、后者是生成报告，因此主要测试数据以两者逐项核对后的 10 组为准。

## 1. 支持的算法

`linear_solvers.cpp` 是 C++17 单文件、无第三方库，命名空间 `linsolve`，共 8 个求解器：

| 算法 | C++ 函数 | 类型 | 关键条件 / 参数 |
| --- | --- | --- | --- |
| 列主元高斯消元法 | `gaussianElimination(A,b)` | 直接法 | 每列在下方选绝对值最大主元；行交换；消元；回代 |
| Doolittle LU（带列主元行交换） | `doolittleLU(A,b)` | 直接法 | 原地紧凑存储 L（单位下三角）/ U；解 `PA=LU`，前代 + 回代 |
| Cholesky 分解法 | `choleskyDecomposition(A,b)` | 直接法 | 必须对称正定；构造下三角 `L` 使 `A=LLᵀ` |
| 追赶法（Thomas） | `thomasAlgorithm(A,b)` | 直接法 | 只接受三对角矩阵；无选主元 |
| Jacobi 迭代法 | `jacobi(A,b,x0,tol,maxIter)` | 迭代法 | 每轮使用上一轮的旧向量；相对残差判据 |
| Gauss-Seidel 迭代法 | `gaussSeidel(A,b,x0,tol,maxIter)` | 迭代法 | 按顺序原地更新，使用本轮新值 |
| SOR 迭代法 | `sor(A,b,x0,omega,tol,maxIter)` | 迭代法 | 在 GS 更新外松弛；要求 `0 < omega < 2` |
| SSOR 迭代法 | `ssor(A,b,x0,omega,tol,maxIter)` | 迭代法 | 一次迭代 = 前向 SOR 扫描 + 后向 SOR 扫描；`0 < omega < 2` |

没有附件之外的算法（例如 Gauss-Jordan、Cramer 规则、共轭梯度）。C++ 注释里“无异常、返回 `SolverResult`”的约定也原样沿用。

## 2. 输入输出与数值口径

### C++ 接口

- 矩阵类型 `Matrix = std::vector<std::vector<double>>`；向量 `Vector = std::vector<double>`；行优先、从 0 开始；要求 A 非空方阵，b 长度与 A 相同，元素有限。
- 8 个函数返回统一的 `SolverResult`：
  - `std::vector<double> x`：解或最后有限迭代结果；参数/奇异失败时为空；
  - `int iterations`：迭代法扫描次数，直接法固定 0；
  - `double residual = ||b - A*x||_2`；
  - `double relativeResidual = residual / max(||b||_2, 1e-15)`；
  - `bool converged`；`std::string message`（中文原因）。
- 这是 C++ 函数接口，不是从 stdin 读数据的 CLI 协议；`linear_solvers.cpp` 自带的 `main` 是演示辅助函数，不是浏览器工具要求的数据格式。
- 迭代法在进入循环前先算初始相对残差；若已 `<= tol`，直接返回 `iterations=0, converged=true`。

### 数值精度与阈值

- 全部使用 IEEE-754 双精度 `double`；`kEpsilon = std::numeric_limits<double>::epsilon()`（约 `2.220446049250313e-16`）。没有 `long double`。
- 直接法主元 / Cholesky 对角 / Thomas 主元采用 `100 * ε * n * max|a_ij|` 的相对工程阈值（零矩阵为 0）。不是严格数学奇异判定，也不接受绝对主元容差。
- Cholesky 对称性容差：`1e-12 * max|a_ij|`；Thomas 非三对角位置容差同样为 `1e-12 * max|a_ij|`。两个 1e-12 在 C++ 中是固定常数。
- 残差 2-范数使用缩放算法（LAPACK 风格 scale/ssq），避免平方溢出；相对残差分母下限为 `1e-15`。
- 迭代停止判据是相对残差 `<= tol`，不是解误差或相邻迭代步差。`maxIter` 用完仍不满足时返回最后有限结果、`converged=false`；`tol` 必须为有限正数、`maxIter` 必须为正整数。
- 迭代法还要求所有主对角元素显著非零，阈值与直接法相同：`100 * ε * n * max|a_ij|`；不要求矩阵必须严格对角占优。
- SOR / SSOR 的 `omega` 必须严格满足 `0 < omega < 2`。

### 异常与失败处理

- 结构/NaN/Inf 校验：空 A、A 非方阵、b 维度不一致、A 或 b 含 NaN/Inf → `converged=false`，`x` 为空，中文错误消息。C++ 对可预期失败不抛业务异常；`test_cases.cpp` 的调用器仍包了 `try/catch`。
- 高斯 / LU：主元过小判定为奇异或接近奇异并失败；高斯回代 / LU 回代还再次检查主元。
- Cholesky：先检查对称性；不是对称正定、对角主元非正/过小或除零 → 失败；非对称消息包含“对称”。
- Thomas：非三对角 → “矩阵不是三对角矩阵”；零矩阵或主元过小 → 失败。
- 迭代法：零矩阵、对角线过小、非法 tol / maxIter、非法 omega（仅 SOR / SSOR）在迭代前失败；更新或残差出现非有限值时返回上一次有限结果并标记失败（提示可能发散）；`maxIter` 用完返回最后一次迭代结果，`converged=false`，消息明确“达到最大迭代次数仍未收敛”。最后结果在页面中被标为不可靠，不应当作精度证明。
- 直接法 / `success` 的 `converged=true` 代表算法完成（非奇异检查通过）；不保证病态矩阵的解误差小，需要结合残差与条件数。

## 3. 测试文件结构

### `test_cases.cpp`

- 通过宏把 `linear_solvers.cpp` 的 `main` 改名并 `#include` 原文件；自身 `main` 汇总 10 个 `runCaseNN()`。
- `CaseReport {id,title,checks,failures}` 记录每组；`SolverRun` 同时保存返回结果或捕获的异常。
- 断言辅助：`verifyDirectSuccess`（未抛异常、返回结果、converged、解与精确解误差、库内残差/相对残差、独立重算残差/相对残差、有限性）、`verifyIterativeSuccess`（收敛、解误差、相对残差、迭代范围、有限性等）、`verifyFailure`（要么抛异常要么返回失败结果，消息非空且包含关键词）、`verifyNonConvergence`（不收敛、保留有限最后结果、迭代次数不超过 maxIter、消息关键词）。直接法与迭代法的成功使用了不同的解/残差容差；迭代法主要看相对残差与解误差。
- 失败关键词按用例定制：“奇异 / 主元”、“对称 / 正定 / Cholesky”、“omega / 松弛”等。

### `test_runner.cpp` 与 `out.txt`

- `test_runner.cpp` 使用同一批 10 组输入，输出每个方法的计算解、绝对误差、相对误差、独立残差、迭代次数、收敛字段、消息与分析，最后给出汇总；`out.txt` 尾部汇总 20 次方法运行：**成功/收敛 13、未收敛 2、失败 5**。
- 两种测试文件都把每个测试输入 + 每次 solver 调用作为一次检查单元。附件不是 JSON 用例文件；数据是写进 C++ 函数的矩阵、向量和设置，因此提取时逐行核对源码，手工转写为 `assets/tools/linear-system-solver/cases.js` 的 `CASES` / `runs`。每个 `run` 保留：
  - `A`、`b`、已知精确解 `exact`、`x0`、`tol`、`maxIter`、`omega`；
  - 算法的 `solutionTolerance` / `relativeResidualTolerance` / 直接法的 `absoluteResidualTolerance`；
  - 预期失败的关键词或“应未收敛”的预期。
- 转换不是运行 C++ 自动生成 JSON；数值逐项保留原值，原来写在 C++ 里的断言被改写为 `expectation` 数据和 `verifier.js` 的通用核验函数。因此页面和 Node 测试都会重新计算，不把预期结果当作实际结果。

### 10 组用例与 20 次运行

| 用例 | 输入 / 场景 | 运行的算法 | 预期 |
| ---: | --- | --- | --- |
| 1 | 3×3 对称正定、严格对角占优 | Jacobi / Gauss-Seidel / SOR(ω=1.10) / SSOR(ω=1.10) | 4 次收敛到 `[1,2,3]`，tol=1e-10，maxIter=2000 |
| 2 | 5×5 对称正定 | Cholesky / Gauss-Seidel（交叉验证） | 2 次成功到 `[1,2,3,4,5]`；GS tol=1e-11，maxIter=5000 |
| 3 | 4×4 三对角 | Thomas | 成功到 `[1,2,3,4]` |
| 4 | 4×4 普通矩阵（首元素为 0，可观察行交换） | 列主元高斯 / Doolittle LU | 2 次成功到 `[1,-1,2,3]` |
| 5 | 4×4 对称正定但不严格对角占优 | Cholesky / SOR(ω=1.10) | 2 次成功到 `[1,-1,2,0]`；SOR tol=1e-11 |
| 6 | 6×6 三对角、对角占优 | Thomas / Gauss-Seidel | 2 次成功到 `[1,2,3,4,5,6]` |
| 7 | 4×4 奇异矩阵（第 2 行 = 2×第 1 行） | 列主元高斯 / Doolittle LU | 2 次预期失败，消息含“奇异”或“主元” |
| 8 | 4×4 非对称矩阵 | Cholesky | 1 次预期失败，消息含“对称 / 正定 / Cholesky” |
| 9 | 3×3 正常矩阵，SOR 传 ω=0 与 ω=2 | SOR（两次） | 2 次预期参数失败，消息含 omega / 松弛 |
| 10 | 10a 2×2 难收敛矩阵 Jacobi；10b 3×3 正常矩阵 Gauss-Seidel 只允许 1 次 | Jacobi（maxIter=20）/ Gauss-Seidel（maxIter=1） | 2 次预期未收敛，返回有限最后向量并有对应消息 |

合计：**10 组用例、20 次算法运行**（13 次成功/收敛、5 次预期失败、2 次预期未收敛）。

## 4. 移植到浏览器 JS 的对应关系与差异

- 算法核心：`assets/tools/linear-system-solver/linear-solver.js`，UMD 导出 `LinearSolver`；`solveSystem(algorithmId,A,b,options)` 返回与 C++ 同名的 `converged / x / iterations / residual / relativeResidual / message`，另附 `steps` 供页面回放。没有调用任何 C++、WASM 或远程服务。
- 参数默认值：JS 沿用 `pivotFactor=100`、`tolerance=1e-10`、`maxIterations=1000`、`omega=1.1`、初值默认全 0；页面允许调整小数显示精度 2–12、`pivotFactor`（即 C++ 的 100 倍率的可调控版本，默认 100）、迭代法和 ω 的对应参数。Cholesky / Thomas 的两个 `1e-12` 仍按 C++ 固定值写在实现中，不误导为可调。
- 数值结果：JS 使用 `Number` 双精度、相同消元顺序、相同相对残差和阈值；对附件迭代用例的迭代次数逐项与 `out.txt` 一致（Jacobi 24、GS 13、SOR 12、SSOR 10、GS 13、SOR 21、GS 16、Jacobi 20、GS 1）。直接法与迭代法的所有 20 次运行都满足附件断言的容差，最终 Node 回归 20/20 通过。
- 浮点末位差异：V8 的 `Math.sqrt` 与 C++ 编译器/运行库在最后几位上不保证逐位一致。例如 `out.txt` 的用例 2 Cholesky 残差为 `1.073190e-14`，JS 为约 `8.237e-15`；用例 4 的 C++ 报告残差为 `1.174950e-15`，JS 为约 `1.088e-15`。都在原始容差内，迭代次数与解一致。页面显示的残差按选定小数精度格式化；测试表用约 4 位有效数字的科学计数法显示。
- 失败/未收敛结果：JS 对业务失败同样返回 `x=[]`、`iterations=0`、`converged=false`（直接法/参数失败），对未收敛保留最后有限 x 并标 `converged=false`；消息保持相同中文关键词。错误消息不一定与 C++ 逐字逐字节一致（例如加入步骤信息），但断言的语义和关键词仍然成立。
- 不移植的部分：C++ 的 `main` 演示、控制台输出、文件 I/O、`run.txt` 中的旧示例；浏览器只使用 ES5 兼容写法的原生 JS 与本地静态文件。页面不提供分数/复数/符号运算，不实现附件没有的算法。
- 页面增加的是可回放 `steps`：每个直接步骤带当前工作矩阵 / 增广矩阵、可选 L/U、追赶表或迭代向量面板；每步带阶段、说明、公式与关键数值；`ui.js` 对相邻步骤同 id 的表格做单元格差异高亮，并显示 `is-pivot` 主元、操作行和列。高亮不会改变任何数值轨迹。
- 附加的 UI 级约束：矩阵和测试结果容器各自 `overflow-x:auto`，在 390 / 320 视口下文档宽度不超出视口；8 阶输入表在自己的容器内横向滚动。超过 10000 次 maxIter 在 UI 阻止，C++ 没有该 UI 限制。`test_runner` 报告的 C++ 数值只是参考，最终页面以 JS 当前实时计算为准。

## 5. 验证

```powershell
node tests/linear-solver.test.cjs
node tests/punch.test.cjs
python tests/test_site.py
python tools/build.py --check
```

`tests/linear-solver.test.cjs` 检查：10 组 / 20 次运行全部通过；算法元数据为 8 个；至少 3 种算法可选；直接法的 `iterations=0`；失败 / 未收敛路径；每一步轨迹的各项字段齐全、步骤末状态与结果一致；LU 的 L/U 面板、Cholesky 的 L 面板、Thomas 追赶表、迭代法的 x/误差/残差数据；以及 1–8 阶和 8 阶所有算法都可解。页面布局、按钮回放和移动端横向滚动在真实浏览器中另行 QA（Node 测试不启动浏览器）。
