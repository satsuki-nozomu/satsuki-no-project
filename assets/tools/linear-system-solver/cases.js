/*
 * 线性方程组求解器 — 从附件测试文件提取的 10 组测试数据。
 *
 * 来源：test_cases.cpp（10 组 solve 断言）与 test_runner.cpp / out.txt（同一批数据的报告）。
 * 保留原始 A、b、已知精确解、x0、tol、maxIter、omega，以及逐算法的容差与预期失败关键词。
 *
 * 运行结果不是写死的：页面和 Node 测试都会用 linear-solver.js 重新求解并逐项核验。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LinearSolverCases = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var zero = function (n) { return Array.from({ length: n }, function () { return 0; }); };

  var CASES = [
    {
      id: 1,
      title: '3×3 严格对角占优矩阵',
      subtitle: 'Jacobi / Gauss-Seidel / SOR / SSOR',
      description: '实对称正定、严格对角占优；四种迭代法都应收敛到 [1, 2, 3]。',
      A: [[4, -1, 0], [-1, 4, -1], [0, -1, 3]],
      b: [2, 4, 7],
      exact: [1, 2, 3],
      options: { tolerance: 1e-10, maxIterations: 2000, omega: 1.10, initialVector: [0, 0, 0] },
      runs: [
        { id: '1-jacobi', method: 'jacobi', label: 'Jacobi 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-10 }, expected: '收敛，x≈[1,2,3]，相对残差≤1e-10' },
        { id: '1-gauss-seidel', method: 'gaussSeidel', label: 'Gauss-Seidel 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-10 }, expected: '收敛，x≈[1,2,3]，相对残差≤1e-10' },
        { id: '1-sor', method: 'sor', label: 'SOR 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-10 }, expected: '收敛，x≈[1,2,3]，相对残差≤1e-10（ω=1.10）' },
        { id: '1-ssor', method: 'ssor', label: 'SSOR 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-10 }, expected: '收敛，x≈[1,2,3]，相对残差≤1e-10（ω=1.10）' }
      ]
    },
    {
      id: 2,
      title: '5×5 对称正定矩阵',
      subtitle: 'Cholesky + Gauss-Seidel 交叉验证',
      description: '5×5 对称正定、严格对角占优；Cholesky 直接求解，Gauss-Seidel 迭代交叉验证。',
      A: [
        [10, 1, 2, 0, 1],
        [1, 9, 1, 2, 0],
        [2, 1, 8, 1, 1],
        [0, 2, 1, 9, 2],
        [1, 0, 1, 2, 10]
      ],
      b: [23, 30, 37, 53, 62],
      exact: [1, 2, 3, 4, 5],
      options: { tolerance: 1e-11, maxIterations: 5000, omega: 1.10, initialVector: [0, 0, 0, 0, 0] },
      runs: [
        { id: '2-cholesky', method: 'choleskyDecomposition', label: 'Cholesky 分解法', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-9, absoluteResidualTolerance: 1e-10, relativeResidualTolerance: 1e-10 }, expected: '成功，x≈[1,2,3,4,5]，残差≤1e-10' },
        { id: '2-gauss-seidel', method: 'gaussSeidel', label: 'Gauss-Seidel 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-11 }, expected: '收敛，x≈[1,2,3,4,5]，相对残差≤1e-11' }
      ]
    },
    {
      id: 3,
      title: '4×4 三对角矩阵',
      subtitle: '追赶法（Thomas）',
      description: '4×4 三对角矩阵；追赶法求解，残差应接近机器精度。',
      A: [[4, -1, 0, 0], [-1, 4, -1, 0], [0, -1, 4, -1], [0, 0, -1, 4]],
      b: [2, 4, 6, 13],
      exact: [1, 2, 3, 4],
      options: { tolerance: 1e-10, maxIterations: 1000, omega: 1.10, initialVector: [0, 0, 0, 0] },
      runs: [
        { id: '3-thomas', method: 'thomasAlgorithm', label: '追赶法（Thomas）', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-12, absoluteResidualTolerance: 1e-12, relativeResidualTolerance: 1e-12 }, expected: '成功，x≈[1,2,3,4]，残差≤1e-12' }
      ]
    },
    {
      id: 4,
      title: '4×4 普通矩阵（首列含零）',
      subtitle: '列主元高斯消元 / Doolittle LU',
      description: '第一列的第一个元素 a₁₁ = 0；可观察列主元选择与行交换。',
      A: [[0, 2, 1, 1], [1, 1, 0, 2], [2, 0, 3, 1], [1, 3, 1, 0]],
      b: [3, 6, 11, 0],
      exact: [1, -1, 2, 3],
      options: { tolerance: 1e-10, maxIterations: 1000, omega: 1.10, initialVector: [0, 0, 0, 0] },
      runs: [
        { id: '4-gaussian', method: 'gaussianElimination', label: '列主元高斯消元法', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-9, absoluteResidualTolerance: 1e-9, relativeResidualTolerance: 1e-9 }, expected: '成功，x≈[1,-1,2,3]，残差≤1e-9' },
        { id: '4-lu', method: 'doolittleLU', label: 'Doolittle LU 分解法', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-9, absoluteResidualTolerance: 1e-9, relativeResidualTolerance: 1e-9 }, expected: '成功，x≈[1,-1,2,3]，残差≤1e-9' }
      ]
    },
    {
      id: 5,
      title: '4×4 对称正定但非严格对角占优',
      subtitle: 'Cholesky / SOR',
      description: '对称正定但不严格对角占优；测试 Cholesky 与带松弛因子 ω=1.10 的 SOR。',
      A: [[4, 2, 1, 0], [2, 5, 3, 1], [1, 3, 6, 2], [0, 1, 2, 5]],
      b: [4, 3, 10, 3],
      exact: [1, -1, 2, 0],
      options: { tolerance: 1e-11, maxIterations: 5000, omega: 1.10, initialVector: [0, 0, 0, 0] },
      runs: [
        { id: '5-cholesky', method: 'choleskyDecomposition', label: 'Cholesky 分解法', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-9, absoluteResidualTolerance: 1e-10, relativeResidualTolerance: 1e-10 }, expected: '成功，x≈[1,-1,2,0]，残差≤1e-10' },
        { id: '5-sor', method: 'sor', label: 'SOR 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-11 }, expected: '收敛，x≈[1,-1,2,0]，相对残差≤1e-11（ω=1.10）' }
      ]
    },
    {
      id: 6,
      title: '6×6 三对角对角占优矩阵',
      subtitle: 'Thomas / Gauss-Seidel',
      description: '6×6 三对角、对角占优矩阵；追赶法与 Gauss-Seidel 均应得到 [1,2,3,4,5,6]。',
      A: [
        [4, -1, 0, 0, 0, 0],
        [-1, 4, -1, 0, 0, 0],
        [0, -1, 4, -1, 0, 0],
        [0, 0, -1, 4, -1, 0],
        [0, 0, 0, -1, 4, -1],
        [0, 0, 0, 0, -1, 4]
      ],
      b: [2, 4, 6, 8, 10, 19],
      exact: [1, 2, 3, 4, 5, 6],
      options: { tolerance: 1e-10, maxIterations: 2000, omega: 1.10, initialVector: [0, 0, 0, 0, 0, 0] },
      runs: [
        { id: '6-thomas', method: 'thomasAlgorithm', label: '追赶法（Thomas）', expectation: { kind: 'success', direct: true, solutionTolerance: 1e-12, absoluteResidualTolerance: 1e-12, relativeResidualTolerance: 1e-12 }, expected: '成功，x≈[1,2,3,4,5,6]，残差≤1e-12' },
        { id: '6-gauss-seidel', method: 'gaussSeidel', label: 'Gauss-Seidel 迭代法', expectation: { kind: 'success', solutionTolerance: 1e-7, relativeResidualTolerance: 1e-10 }, expected: '收敛，x≈[1,2,3,4,5,6]，相对残差≤1e-10' }
      ]
    },
    {
      id: 7,
      title: '4×4 奇异矩阵',
      subtitle: '列主元高斯消元 / Doolittle LU 应检测失败',
      description: '第 2 行是第 1 行的 2 倍，方程组相容但系数矩阵奇异；两种直接法都应报告主元过小并返回失败。',
      A: [[1, 2, 3, 4], [2, 4, 6, 8], [1, 1, 1, 1], [0, 1, 2, 3]],
      b: [10, 20, 4, 6],
      exact: null,
      options: { tolerance: 1e-10, maxIterations: 1000, omega: 1.10, initialVector: [0, 0, 0, 0] },
      runs: [
        { id: '7-gaussian', method: 'gaussianElimination', label: '列主元高斯消元法', expectation: { kind: 'failure', keywords: ['奇异', '主元', 'singular'] }, expected: '失败，反馈含“奇异”或“主元”' },
        { id: '7-lu', method: 'doolittleLU', label: 'Doolittle LU 分解法', expectation: { kind: 'failure', keywords: ['奇异', '主元', 'singular'] }, expected: '失败，反馈含“奇异”或“主元”' }
      ]
    },
    {
      id: 8,
      title: '4×4 非对称矩阵',
      subtitle: 'Cholesky 应检测“非对称正定”并失败',
      description: 'A[1][2] = 1 但 A[2][1] = 0，不满足对称性；Cholesky 必须在分解前失败。',
      A: [[4, 1, 2, 0], [0, 5, 1, 1], [2, 1, 6, 2], [0, 1, 2, 5]],
      b: [12, 17, 30, 28],
      exact: null,
      options: { tolerance: 1e-10, maxIterations: 1000, omega: 1.10, initialVector: [0, 0, 0, 0] },
      runs: [
        { id: '8-cholesky', method: 'choleskyDecomposition', label: 'Cholesky 分解法', expectation: { kind: 'failure', keywords: ['对称', '正定', 'Cholesky'] }, expected: '失败，反馈含“对称”或“正定”' }
      ]
    },
    {
      id: 9,
      title: 'SOR 参数非法',
      subtitle: 'omega = 0 与 omega = 2 均应被拒绝',
      description: '同一组 3×3 方程组，分别传入 ω=0 与 ω=2；两者都应被参数检查拒绝，不执行迭代。',
      A: [[4, -1, 0], [-1, 4, -1], [0, -1, 3]],
      b: [2, 4, 7],
      exact: [1, 2, 3],
      options: { tolerance: 1e-10, maxIterations: 100, omega: 0, initialVector: [0, 0, 0] },
      runs: [
        { id: '9-sor-zero', method: 'sor', label: 'SOR（omega = 0.0）', options: { omega: 0 }, expectation: { kind: 'failure', keywords: ['omega', '松弛', '0 < omega < 2'] }, expected: '失败，反馈含 omega 或松弛因子范围' },
        { id: '9-sor-two', method: 'sor', label: 'SOR（omega = 2.0）', options: { omega: 2 }, expectation: { kind: 'failure', keywords: ['omega', '松弛', '0 < omega < 2'] }, expected: '失败，反馈含 omega 或松弛因子范围' }
      ]
    },
    {
      id: 10,
      title: '难收敛矩阵与极小 maxIter',
      subtitle: 'Jacobi 难收敛矩阵 · Gauss-Seidel maxIter=1',
      description: '分两个子用例：10a 是谱半径大于 1 的 2×2 矩阵；10b 是本来可收敛的 3×3 矩阵但只允许 1 次迭代。',
      A: [[1, 2], [3, 1]],
      b: [1, 1],
      exact: [0.2, 0.4],
      options: { tolerance: 1e-14, maxIterations: 20, omega: 1.10, initialVector: [0, 0] },
      runs: [
        {
          id: '10a-jacobi', method: 'jacobi', label: 'Jacobi（难收敛矩阵）',
          expectation: { kind: 'not-converged', keywords: ['未收敛', '最大迭代', '发散'] },
          expected: '未收敛，迭代 ≤ 20，保留有限解向量'
        },
        {
          id: '10b-gauss-seidel', method: 'gaussSeidel', label: 'Gauss-Seidel（maxIter = 1）',
          system: { A: [[4, -1, 0], [-1, 4, -1], [0, -1, 3]], b: [2, 4, 7], exact: [1, 2, 3] },
          options: { tolerance: 1e-15, maxIterations: 1, omega: 1.10, initialVector: [0, 0, 0] },
          expectation: { kind: 'not-converged', keywords: ['未收敛', '最大迭代', '发散'] },
          expected: '未收敛，迭代 = 1，保留有限解向量'
        }
      ]
    }
  ];

  function getOptions(caseObj, run) {
    return Object.assign({}, caseObj.options, run.options || {});
  }

  function getSystem(caseObj, run) {
    var sys = run.system || {};
    return {
      A: sys.A || caseObj.A,
      b: sys.b || caseObj.b,
      exact: Object.prototype.hasOwnProperty.call(sys, 'exact') ? sys.exact : caseObj.exact
    };
  }

  function flattenRuns() {
    var result = [];
    CASES.forEach(function (caseObj) {
      caseObj.runs.forEach(function (run) {
        var sys = getSystem(caseObj, run);
        result.push({
          id: run.id,
          caseId: caseObj.id,
          caseTitle: caseObj.title,
          label: run.label,
          method: run.method,
          A: sys.A,
          b: sys.b,
          exact: sys.exact,
          options: getOptions(caseObj, run),
          expectation: run.expectation,
          expected: run.expected
        });
      });
    });
    return result;
  }

  return {
    CASE_COUNT: CASES.length,
    CASES: CASES,
    flattenRuns: flattenRuns,
    getSystem: getSystem,
    getOptions: getOptions,
    zero: zero
  };
});
