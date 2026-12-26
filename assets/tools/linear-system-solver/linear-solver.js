/*
 * 线性方程组求解器 — 纯 JavaScript 算法核心（无 DOM）
 *
 * 由附件 linear_solvers.cpp 移植，保留其中 8 个求解器：
 *   列主元高斯消元、Doolittle LU（列主元）、Cholesky、Thomas（追赶法）、
 *   Jacobi、Gauss-Seidel、SOR、SSOR。
 *
 * 数值口径与 C++ 一致：JS Number（IEEE-754 双精度）；
 * 残差使用 ||b-A*x||_2，相对残差分母为 max(||b||_2, 1e-15)。
 * 每一步计算会同时生成 trace step，供页面逐步回放。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LinearSolver = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPSILON = Number.EPSILON;
  var DEFAULT_OPTIONS = {
    precision: 6,
    pivotFactor: 100,
    tolerance: 1e-10,
    maxIterations: 1000,
    omega: 1.1
  };

  var ALGORITHMS = [
    {
      id: 'gaussianElimination',
      name: '列主元高斯消元法',
      category: 'direct',
      needsIteration: false,
      needsOmega: false,
      description: '每列在下方选绝对值最大的主元，必要时交换两行，再消元并回代。'
    },
    {
      id: 'doolittleLU',
      name: 'Doolittle LU 分解法',
      category: 'direct',
      needsIteration: false,
      needsOmega: false,
      description: '列主元 PA = LU 分解（L 单位下三角），前代解 Ly = Pb，回代解 Ux = y。'
    },
    {
      id: 'choleskyDecomposition',
      name: 'Cholesky 分解法',
      category: 'direct',
      needsIteration: false,
      needsOmega: false,
      description: '要求对称正定矩阵；构造下三角 L 使 A = L Lᵀ，再前代与回代。'
    },
    {
      id: 'thomasAlgorithm',
      name: '追赶法（Thomas）',
      category: 'direct',
      needsIteration: false,
      needsOmega: false,
      description: '只适用于三对角矩阵；先“追”消去下次对角线，再“赶”反向回代。'
    },
    {
      id: 'jacobi',
      name: 'Jacobi 迭代法',
      category: 'iterative',
      needsIteration: true,
      needsOmega: false,
      description: '每一轮用上一轮旧向量同时更新所有分量。'
    },
    {
      id: 'gaussSeidel',
      name: 'Gauss-Seidel 迭代法',
      category: 'iterative',
      needsIteration: true,
      needsOmega: false,
      description: '按分量顺序原地更新，后续分量立即使用本轮已经更新的新值。'
    },
    {
      id: 'sor',
      name: 'SOR 迭代法',
      category: 'iterative',
      needsIteration: true,
      needsOmega: true,
      description: '在 Gauss-Seidel 更新外做松弛：xᵢ ← (1−ω)xᵢ + ω·σᵢ/aᵢᵢ，需 0 < ω < 2。'
    },
    {
      id: 'ssor',
      name: 'SSOR 迭代法',
      category: 'iterative',
      needsIteration: true,
      needsOmega: true,
      description: '一次完整迭代 = 前向 SOR 扫描 + 后向 SOR 扫描，需 0 < ω < 2。'
    }
  ];

  function algorithmById(id) {
    for (var i = 0; i < ALGORITHMS.length; i++) {
      if (ALGORITHMS[i].id === id) return ALGORITHMS[i];
    }
    return null;
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function zeros(n) {
    var v = [];
    for (var i = 0; i < n; i++) v.push(0);
    return v;
  }

  function copyVector(v) { return v.slice(); }

  function copyMatrix(A) {
    return A.map(function (row) { return row.slice(); });
  }

  function maxAbsEntry(A) {
    var scale = 0;
    for (var i = 0; i < A.length; i++) {
      for (var j = 0; j < A[i].length; j++) {
        scale = Math.max(scale, Math.abs(A[i][j]));
      }
    }
    return scale;
  }

  function vectorNorm2(v) {
    var scale = 0;
    var sumSquares = 1;
    for (var i = 0; i < v.length; i++) {
      var magnitude = Math.abs(v[i]);
      if (magnitude !== 0) {
        if (scale < magnitude) {
          var ratio = scale / magnitude;
          sumSquares = 1 + sumSquares * ratio * ratio;
          scale = magnitude;
        } else {
          var ratio2 = magnitude / scale;
          sumSquares += ratio2 * ratio2;
        }
      }
    }
    return scale === 0 ? 0 : scale * Math.sqrt(sumSquares);
  }

  function computeResidual(A, b, x) {
    var n = A.length;
    var r = zeros(n);
    for (var i = 0; i < n; i++) {
      var value = b[i];
      for (var j = 0; j < n; j++) value -= A[i][j] * x[j];
      r[i] = value;
    }
    var absolute = vectorNorm2(r);
    var relative = absolute / Math.max(vectorNorm2(b), 1e-15);
    return { absolute: absolute, relative: relative, vector: r };
  }

  function readOptions(raw) {
    raw = raw || {};
    return {
      precision: raw.precision === undefined ? DEFAULT_OPTIONS.precision : raw.precision,
      pivotFactor: raw.pivotFactor === undefined ? DEFAULT_OPTIONS.pivotFactor : raw.pivotFactor,
      tolerance: raw.tolerance === undefined ? DEFAULT_OPTIONS.tolerance : raw.tolerance,
      maxIterations: raw.maxIterations === undefined ? DEFAULT_OPTIONS.maxIterations : raw.maxIterations,
      omega: raw.omega === undefined ? DEFAULT_OPTIONS.omega : raw.omega,
      initialVector: raw.initialVector
    };
  }

  function validateSystem(A, b) {
    if (!Array.isArray(A) || A.length === 0) return { ok: false, error: '矩阵 A 为空' };
    var n = A.length;
    for (var i = 0; i < n; i++) {
      if (!Array.isArray(A[i]) || A[i].length !== n) {
        return { ok: false, error: '矩阵 A 不是方阵：第 ' + (i + 1) + ' 行长度为 ' + (Array.isArray(A[i]) ? A[i].length : 0) };
      }
      for (var j = 0; j < n; j++) {
        if (!isFiniteNumber(A[i][j])) return { ok: false, error: '矩阵 A 含有 NaN 或 Inf' };
      }
    }
    if (!Array.isArray(b) || b.length !== n) return { ok: false, error: '向量 b 的维度与 A 不一致' };
    for (var k = 0; k < b.length; k++) {
      if (!isFiniteNumber(b[k])) return { ok: false, error: '向量 b 含有 NaN 或 Inf' };
    }
    return { ok: true, error: '' };
  }

  function directPivotTolerance(A, options) {
    var scale = maxAbsEntry(A);
    if (scale === 0) return 0;
    return options.pivotFactor * EPSILON * Math.max(A.length, 1) * scale;
  }

  function validateOmega(omega) {
    if (!isFiniteNumber(omega) || omega <= 0 || omega >= 2) return '松弛因子 omega 必须满足 0 < omega < 2';
    return '';
  }

  function validateIterativeInputs(A, b, x0, options) {
    var system = validateSystem(A, b);
    if (!system.ok) return system.error;
    var n = A.length;
    if (!Array.isArray(x0) || x0.length !== n) return '初值 x0 的维度与 A 不一致';
    for (var i = 0; i < n; i++) if (!isFiniteNumber(x0[i])) return '初值 x0 含有 NaN 或 Inf';
    if (!isFiniteNumber(options.tolerance) || options.tolerance <= 0) return '容差 tol 必须为正的有限数';
    if (!isFiniteNumber(options.maxIterations) || Math.floor(options.maxIterations) !== options.maxIterations || options.maxIterations <= 0) {
      return '最大迭代次数 maxIter 必须为正整数';
    }
    var scale = maxAbsEntry(A);
    if (scale === 0) return '矩阵 A 为零矩阵，无法进行迭代';
    var diagonalTolerance = options.pivotFactor * EPSILON * Math.max(n, 1) * scale;
    for (var j = 0; j < n; j++) {
      if (Math.abs(A[j][j]) <= diagonalTolerance) {
        return '第 ' + (j + 1) + ' 行主对角线元素为零或过小，迭代法无法做除法';
      }
    }
    return '';
  }

  // ---------------------------------------------------------------------------
  // Trace helpers
  // ---------------------------------------------------------------------------

  function variableColumns(n) {
    var cols = [];
    for (var i = 0; i < n; i++) cols.push('x' + (i + 1));
    return cols;
  }

  function table(id, label, columns, rows) {
    return {
      id: id,
      label: label,
      columns: columns.slice(),
      rows: rows.map(function (row) { return row.slice(); })
    };
  }

  function augmentedTable(A, rhs, id, label) {
    var n = A.length;
    var rows = [];
    for (var i = 0; i < n; i++) rows.push(A[i].concat([rhs[i]]));
    return table(id || 'aug', label || '增广矩阵 [A | b]', variableColumns(n).concat(['b']), rows);
  }

  function vectorTable(id, label, values, n) {
    return table(id, label, variableColumns(n), [values]);
  }

  function addStep(steps, phase, title, description, extra) {
    var step = { phase: phase, title: title, description: description };
    if (extra) {
      if (extra.formula !== undefined) step.formula = extra.formula;
      if (extra.matrix !== undefined) step.matrix = extra.matrix;
      if (extra.panels !== undefined) step.panels = extra.panels;
      if (extra.highlight !== undefined) step.highlight = extra.highlight;
      if (extra.metrics !== undefined) step.metrics = extra.metrics;
    }
    steps.push(step);
    return step;
  }

  function failResult(algorithm, steps, message) {
    return {
      algorithm: algorithm, x: [], iterations: 0, residual: 0, relativeResidual: 0,
      converged: false, message: message, steps: steps
    };
  }

  function failNow(algorithm, steps, message, matrix, phase, title) {
    addStep(steps, phase || '失败', title || '求解终止', message, matrix ? { matrix: matrix } : null);
    return failResult(algorithm, steps, message);
  }

  function successResult(algorithm, x, iterations, residual, message, steps) {
    return {
      algorithm: algorithm, x: x, iterations: iterations,
      residual: residual.absolute, relativeResidual: residual.relative,
      converged: true, message: message, steps: steps
    };
  }

  function failMetric(extra, steps, phase, title, message) {
    addStep(steps, phase, title, message, extra);
    return failResult;
  }

  function materializeL(lu) {
    var n = lu.length;
    var L = [];
    for (var i = 0; i < n; i++) {
      L.push(zeros(n));
      L[i][i] = 1;
      for (var j = 0; j < i; j++) L[i][j] = lu[i][j];
    }
    return L;
  }

  function materializeU(lu) {
    var n = lu.length;
    var U = [];
    for (var i = 0; i < n; i++) {
      U.push(zeros(n));
      for (var j = i; j < n; j++) U[i][j] = lu[i][j];
    }
    return U;
  }

  function luTable(lu, rhs) {
    var n = lu.length;
    var cols = [];
    for (var i = 0; i < n; i++) cols.push('列' + (i + 1));
    cols.push('Pb');
    var rows = [];
    for (var r = 0; r < n; r++) rows.push(lu[r].concat([rhs[r]]));
    return table('lu', '紧凑 LU 工作矩阵：下三角存 L，上三角 U，右侧为 P b', cols, rows);
  }

  function luPanels(lu) {
    var n = lu.length;
    return [
      table('L', 'L（单位下三角，隐式对角线为 1）', variableColumns(n), materializeL(lu)),
      table('U', 'U（上三角）', variableColumns(n), materializeU(lu))
    ];
  }

  // ---------------------------------------------------------------------------
  // 1. Column-pivot Gaussian elimination
  // ---------------------------------------------------------------------------

  function solveGaussian(A, b, options) {
    var algorithm = 'gaussianElimination';
    var steps = [];
    var prefix = '列主元高斯消元失败：';
    var validation = validateSystem(A, b);
    if (!validation.ok) return failNow(algorithm, steps, prefix + validation.error);

    var n = A.length;
    var a = copyMatrix(A);
    var rhs = copyVector(b);
    var pivotTol = directPivotTolerance(A, options);
    addStep(steps, '初始化', '写出增广矩阵', '将系数矩阵 A 与右端向量 b 写成 [A | b]。', {
      matrix: augmentedTable(a, rhs),
      metrics: [
        { label: '主元容差', value: pivotTol },
        { label: '容差公式', value: options.pivotFactor + ' × ε × n × max|aᵢⱼ|' }
      ]
    });

    for (var k = 0; k < n; k++) {
      var pivotRow = k;
      var maxPivot = Math.abs(a[k][k]);
      for (var i = k + 1; i < n; i++) {
        var candidate = Math.abs(a[i][k]);
        if (candidate > maxPivot) { maxPivot = candidate; pivotRow = i; }
      }
      if (maxPivot <= pivotTol) {
        var message = prefix + '第 ' + (k + 1) + ' 列主元为零或过小，矩阵奇异或数值上接近奇异';
        addStep(steps, '失败', '第 ' + (k + 1) + ' 列主元为零或过小', message, {
          matrix: augmentedTable(a, rhs),
          highlight: { cols: [k], pivot: [pivotRow, k] },
          metrics: [{ label: '最大主元', value: maxPivot }, { label: '主元容差', value: pivotTol }]
        });
        return failResult(algorithm, steps, message);
      }
      addStep(steps, '选主元', '第 ' + (k + 1) + ' 列：选绝对值最大的主元',
        '只在第 ' + (k + 1) + ' 列、第 ' + (k + 1) + ' 行及以下的行中选择 |aᵢ,ₖ| 最大的元素，作为本轮主元。', {
          formula: 'p = argmax_{i≥' + k + '} |aᵢ,' + k + '| = ' + (pivotRow + 1) + '，最大值为 ' + maxPivot,
          matrix: augmentedTable(a, rhs),
          highlight: { cols: [k], pivot: [pivotRow, k] },
          metrics: [{ label: '主元行', value: 'R' + (pivotRow + 1) }, { label: '最大主元', value: maxPivot }]
        });

      if (pivotRow !== k) {
        var tmpRow = a[k]; a[k] = a[pivotRow]; a[pivotRow] = tmpRow;
        var tmpB = rhs[k]; rhs[k] = rhs[pivotRow]; rhs[pivotRow] = tmpB;
        addStep(steps, '行交换', '交换 R' + (k + 1) + ' 与 R' + (pivotRow + 1),
          '把主元所在行换到第 ' + (k + 1) + ' 行，右端项 b 同步交换，方程组的解不变。', {
            formula: 'R' + (k + 1) + ' ↔ R' + (pivotRow + 1) + '，b' + (k + 1) + ' ↔ b' + (pivotRow + 1),
            matrix: augmentedTable(a, rhs),
            highlight: { rows: [k, pivotRow], cols: [k], pivot: [k, k] },
            metrics: [{ label: '新主元', value: a[k][k] }]
          });
      }

      var pivot = a[k][k];
      for (var r = k + 1; r < n; r++) {
        var factor = a[r][k] / pivot;
        a[r][k] = 0;
        if (factor !== 0) {
          for (var c = k + 1; c < n; c++) a[r][c] -= factor * a[k][c];
          rhs[r] -= factor * rhs[k];
          addStep(steps, '消元', '消去 R' + (r + 1) + ' 的第 ' + (k + 1) + ' 列',
            '用主元行 R' + (k + 1) + ' 消去 R' + (r + 1) + ' 第 ' + (k + 1) + ' 列的元素；右端项做同样变换。', {
              formula: 'm = a' + (r + 1) + ',' + (k + 1) + ' / a' + (k + 1) + ',' + (k + 1) + ' = ' + factor + '；R' + (r + 1) + ' ← R' + (r + 1) + ' − m·R' + (k + 1),
              matrix: augmentedTable(a, rhs),
              highlight: { rows: [r], cols: [k], pivot: [k, k] },
              metrics: [{ label: '消元乘子', value: factor }, { label: '新 a' + (r + 1) + ',' + (k + 1), value: 0 }]
            });
        }
      }
    }

    var x = zeros(n);
    for (var ii = n - 1; ii >= 0; ii--) {
      var sum = rhs[ii];
      for (var j = ii + 1; j < n; j++) sum -= a[ii][j] * x[j];
      if (Math.abs(a[ii][ii]) <= pivotTol) {
        var err = prefix + '回代时主对角线元素过小';
        return failNow(algorithm, steps, err, augmentedTable(a, rhs));
      }
      x[ii] = sum / a[ii][ii];
      var partial = zeros(n);
      for (var q = 0; q < n; q++) partial[q] = q >= ii ? x[q] : null;
      addStep(steps, '回代', '回代求 x' + (ii + 1),
        '利用已求出的 x' + (ii + 2) + ' … x' + n + '，从最后一行向上回代。', {
          formula: 'x' + (ii + 1) + ' = (b' + (ii + 1) + ' − Σ_{j>' + (ii + 1) + '} a' + (ii + 1) + ',j xⱼ) / a' + (ii + 1) + ',' + (ii + 1) + ' = ' + x[ii],
          matrix: augmentedTable(a, rhs, 'aug', '上三角增广矩阵 [U | c]'),
          highlight: { rows: [ii], pivot: [ii, ii] },
          panels: [vectorTable('x', '回代中的解向量 x（尚未求出的分量记为 —）', partial, n)],
          metrics: [{ label: 'x' + (ii + 1), value: x[ii] }]
        });
    }

    var residual = computeResidual(A, b, x);
    addStep(steps, '完成', '回代完成，得到解向量', '全部未知量已求出；将 x 代回原方程计算残差。', {
      matrix: augmentedTable(a, rhs, 'aug', '上三角增广矩阵 [U | c]'),
      panels: [vectorTable('x-final', '解向量 x', x, n)],
      metrics: [{ label: '迭代次数', value: 0 }, { label: '绝对残差 ||Ax−b||₂', value: residual.absolute }, { label: '相对残差', value: residual.relative }]
    });
    return successResult(algorithm, x, 0, residual, '列主元高斯消元求解成功', steps);
  }

  // ---------------------------------------------------------------------------
  // 2. Doolittle LU with partial pivoting
  // ---------------------------------------------------------------------------

  function solveLU(A, b, options) {
    var algorithm = 'doolittleLU';
    var steps = [];
    var prefix = 'Doolittle LU 分解失败：';
    var validation = validateSystem(A, b);
    if (!validation.ok) return failNow(algorithm, steps, prefix + validation.error);

    var n = A.length;
    var lu = copyMatrix(A);
    var rhs = copyVector(b);
    var pivotTol = directPivotTolerance(A, options);
    addStep(steps, '初始化', '写出紧凑 LU 工作矩阵', '先复制 A 与 b：上三角保存 U，下三角将保存 L 的非对角元素；L 的单位对角线隐含为 1。', {
      matrix: luTable(lu, rhs),
      panels: luPanels(lu),
      metrics: [{ label: '主元容差', value: pivotTol }]
    });

    for (var k = 0; k < n; k++) {
      var pivotRow = k;
      var maxPivot = Math.abs(lu[k][k]);
      for (var i = k + 1; i < n; i++) {
        var candidate = Math.abs(lu[i][k]);
        if (candidate > maxPivot) { maxPivot = candidate; pivotRow = i; }
      }
      if (maxPivot <= pivotTol) {
        var message = prefix + '第 ' + (k + 1) + ' 步主元为零或过小，矩阵奇异或数值上接近奇异';
        addStep(steps, '失败', '第 ' + (k + 1) + ' 步主元为零或过小', message, {
          matrix: luTable(lu, rhs), panels: luPanels(lu),
          highlight: { cols: [k], pivot: [pivotRow, k] }
        });
        return failResult(algorithm, steps, message);
      }
      addStep(steps, 'LU 选主元', '第 ' + (k + 1) + ' 步：选第 ' + (k + 1) + ' 列的主元',
        '在紧凑工作矩阵的第 ' + (k + 1) + ' 列、对角线及以下选绝对值最大的元素，缓解小主元带来的舍入误差。', {
          formula: 'p = argmax_{i≥' + k + '} |lu[i][' + k + ']| = ' + (pivotRow + 1) + '，最大值为 ' + maxPivot,
          matrix: luTable(lu, rhs), panels: luPanels(lu),
          highlight: { cols: [k], pivot: [pivotRow, k] }
        });

      if (pivotRow !== k) {
        var tmpRow = lu[k]; lu[k] = lu[pivotRow]; lu[pivotRow] = tmpRow;
        var tmpB = rhs[k]; rhs[k] = rhs[pivotRow]; rhs[pivotRow] = tmpB;
        addStep(steps, 'LU 行交换', '第 ' + (k + 1) + ' 步：交换 R' + (k + 1) + ' 与 R' + (pivotRow + 1),
          '交换整个工作矩阵的两行（包括已经算出的 L 列）并同步交换 P b，得到 PA = LU 的等价变换。', {
            formula: 'R' + (k + 1) + ' ↔ R' + (pivotRow + 1) + '，Pb' + (k + 1) + ' ↔ Pb' + (pivotRow + 1),
            matrix: luTable(lu, rhs), panels: luPanels(lu),
            highlight: { rows: [k, pivotRow], cols: [k], pivot: [k, k] }
          });
      }

      var pivot = lu[k][k];
      for (var r = k + 1; r < n; r++) {
        var before = lu[r][k];
        lu[r][k] = lu[r][k] / pivot;
        var multiplier = lu[r][k];
        if (before !== 0) {
          for (var c = k + 1; c < n; c++) lu[r][c] -= multiplier * lu[k][c];
          addStep(steps, 'LU 消元', '第 ' + (k + 1) + ' 步：计算 l' + (r + 1) + ',' + (k + 1) + ' 并更新右下子块',
            '先把第 ' + (r + 1) + ' 行第 ' + (k + 1) + ' 列除以主元，得到单位下三角 L 的乘子；再用它更新右侧未处理的 U 元素。', {
              formula: 'l' + (r + 1) + ',' + (k + 1) + ' = ' + before + ' / ' + pivot + ' = ' + multiplier + '；aᵢⱼ ← aᵢⱼ − lᵢₖ·uₖⱼ（j > k）',
              matrix: luTable(lu, rhs), panels: luPanels(lu),
              highlight: { rows: [r], cols: [k], pivot: [k, k] },
              metrics: [{ label: '乘子 l' + (r + 1) + ',' + (k + 1), value: multiplier }]
            });
        }
      }
    }

    var y = zeros(n);
    for (var f = 0; f < n; f++) {
      var yValue = rhs[f];
      for (var j = 0; j < f; j++) yValue -= lu[f][j] * y[j];
      y[f] = yValue;
      var yPartial = zeros(n);
      for (var p = 0; p < n; p++) yPartial[p] = p <= f ? y[p] : null;
      addStep(steps, '前代', '前代解 Ly = P b：求 y' + (f + 1),
        'L 是单位下三角矩阵（对角线为 1），从前往后代入已求出的 y 分量。', {
          formula: 'y' + (f + 1) + ' = (Pb)' + (f + 1) + ' − Σ_{j<' + (f + 1) + '} l' + (f + 1) + ',j yⱼ = ' + y[f],
          matrix: luTable(lu, rhs), panels: luPanels(lu).concat([vectorTable('y', '前代中的 y（尚未求出记为 —）', yPartial, n)]),
          highlight: { rows: [f], pivot: [f, f] },
          metrics: [{ label: 'y' + (f + 1), value: y[f] }]
        });
    }

    var x = zeros(n);
    for (var ii = n - 1; ii >= 0; ii--) {
      var xValue = y[ii];
      for (var jj = ii + 1; jj < n; jj++) xValue -= lu[ii][jj] * x[jj];
      if (Math.abs(lu[ii][ii]) <= pivotTol) {
        return failNow(algorithm, steps, prefix + '回代时主元过小', luTable(lu, rhs));
      }
      x[ii] = xValue / lu[ii][ii];
      var xPartial = zeros(n);
      for (var q = 0; q < n; q++) xPartial[q] = q >= ii ? x[q] : null;
      addStep(steps, '回代', '回代解 Ux = y：求 x' + (ii + 1),
        'U 是上三角矩阵，从最后一行向上回代。', {
          formula: 'x' + (ii + 1) + ' = (y' + (ii + 1) + ' − Σ_{j>' + (ii + 1) + '} u' + (ii + 1) + ',j xⱼ) / u' + (ii + 1) + ',' + (ii + 1) + ' = ' + x[ii],
          matrix: luTable(lu, rhs),
          panels: luPanels(lu).concat([
            vectorTable('y', '前代得到的 y', y, n),
            vectorTable('x', '回代中的解向量 x（尚未求出记为 —）', xPartial, n)
          ]),
          highlight: { rows: [ii], pivot: [ii, ii] },
          metrics: [{ label: 'x' + (ii + 1), value: x[ii] }]
        });
    }

    var residual = computeResidual(A, b, x);
    addStep(steps, '完成', '前代 + 回代完成，得到解向量', 'PA = LU 分解和前代、回代均已完成；将 x 代回原方程计算残差。', {
      matrix: luTable(lu, rhs),
      panels: luPanels(lu).concat([vectorTable('x-final', '解向量 x', x, n)]),
      metrics: [{ label: '迭代次数', value: 0 }, { label: '绝对残差 ||Ax−b||₂', value: residual.absolute }, { label: '相对残差', value: residual.relative }]
    });
    return successResult(algorithm, x, 0, residual, 'Doolittle LU 分解（列主元）求解成功', steps);
  }

  // ---------------------------------------------------------------------------
  // 3. Cholesky decomposition
  // ---------------------------------------------------------------------------

  function solveCholesky(A, b, options) {
    var algorithm = 'choleskyDecomposition';
    var steps = [];
    var prefix = 'Cholesky 分解失败：';
    var validation = validateSystem(A, b);
    if (!validation.ok) return failNow(algorithm, steps, prefix + validation.error);

    var n = A.length;
    var scale = maxAbsEntry(A);
    var base = augmentedTable(A, b, 'aug', '增广矩阵 [A | b]');
    addStep(steps, '初始化', '写出增广矩阵并检查对称性',
      'Cholesky 只适用于实对称正定矩阵；先检查 A 关于主对角线的对称性，再构造下三角 L 使 A = L Lᵀ。', {
        matrix: base,
        metrics: [{ label: 'max|aᵢⱼ|', value: scale }, { label: '对称性容差', value: 1e-12 * scale }]
      });
    if (scale === 0) {
      var zeroMsg = prefix + '矩阵为零矩阵，不是对称正定矩阵';
      addStep(steps, '失败', '零矩阵', zeroMsg, { matrix: base });
      return failResult(algorithm, steps, zeroMsg);
    }

    var symmetryTolerance = 1e-12 * scale;
    for (var ci = 0; ci < n; ci++) {
      for (var cj = 0; cj < ci; cj++) {
        if (Math.abs(A[ci][cj] - A[cj][ci]) > symmetryTolerance) {
          var asymMsg = prefix + '矩阵不是对称矩阵（A[' + (ci + 1) + ',' + (cj + 1) + '] 与 A[' + (cj + 1) + ',' + (ci + 1) + '] 不相等）';
          addStep(steps, '失败', '矩阵不是对称矩阵', asymMsg, {
            matrix: base,
            highlight: { cells: [[ci, cj], [cj, ci]] },
            metrics: [{ label: '|aᵢⱼ − aⱼᵢ|', value: Math.abs(A[ci][cj] - A[cj][ci]) }, { label: '对称性容差', value: symmetryTolerance }]
          });
          return failResult(algorithm, steps, asymMsg);
        }
      }
    }

    var lower = zeros(n).map(function () { return zeros(n); });
    var lPanel = function (hl) {
      var panel = table('L', '当前 L（下三角）', variableColumns(n), lower);
      if (hl) panel.highlight = hl;
      return panel;
    };
    var diagonalTolerance = options.pivotFactor * EPSILON * Math.max(n, 1) * scale;
    for (var i = 0; i < n; i++) {
      for (var j = 0; j <= i; j++) {
        var sum = A[i][j];
        for (var k = 0; k < j; k++) sum -= lower[i][k] * lower[j][k];
        if (i === j) {
          if (!isFiniteNumber(sum) || sum <= diagonalTolerance) {
            var diagMsg = prefix + '矩阵不是对称正定矩阵（第 ' + (i + 1) + ' 阶主元非正或过小）';
            addStep(steps, '失败', '第 ' + (i + 1) + ' 阶对角主元非正', diagMsg, {
              matrix: base,
              panels: [table('L', '当前 L（下三角）', variableColumns(n), lower)],
              highlight: { rows: [i], cols: [i], pivot: [i, i] },
              metrics: [{ label: '对角主元候选', value: sum }, { label: '对角阈值', value: diagonalTolerance }]
            });
            return failResult(algorithm, steps, diagMsg);
          }
          lower[i][i] = Math.sqrt(sum);
          addStep(steps, 'Cholesky 分解', 'L 的对角元 l' + (i + 1) + ',' + (i + 1),
            '用同一行之前已求出的 L 元素做内积，并从 A 的对角元中扣除；对角元的平方根取正根。', {
              formula: 'l' + (i + 1) + ',' + (i + 1) + ' = sqrt(a' + (i + 1) + ',' + (i + 1) + ' − Σ_{k<' + (i + 1) + '} l' + (i + 1) + ',k²) = sqrt(' + sum + ') = ' + lower[i][i],
              matrix: base,
              panels: [lPanel({ cells: [[i, j]] })]
            });
        } else {
          if (Math.abs(lower[j][j]) <= diagonalTolerance) {
            var zeroPivot = prefix + '出现零主元';
            addStep(steps, '失败', '出现零主元', zeroPivot, { matrix: base, panels: [table('L', '当前 L（下三角）', variableColumns(n), lower)] });
            return failResult(algorithm, steps, zeroPivot);
          }
          lower[i][j] = sum / lower[j][j];
          addStep(steps, 'Cholesky 分解', 'L 的非对角元 l' + (i + 1) + ',' + (j + 1),
            '扣除前面已求出的 l 元素的内积，再除以同一列的对角元 lⱼⱼ。', {
              formula: 'l' + (i + 1) + ',' + (j + 1) + ' = (a' + (i + 1) + ',' + (j + 1) + ' − Σ_{k<' + (j + 1) + '} l' + (i + 1) + ',k·l' + (j + 1) + ',k) / l' + (j + 1) + ',' + (j + 1) + ' = ' + lower[i][j],
              matrix: base,
              panels: [lPanel({ rows: [i], cols: [j], pivot: [i, j] })]
            });
        }
      }
    }

    var y = zeros(n);
    for (var fi = 0; fi < n; fi++) {
      var sumY = b[fi];
      for (var fj = 0; fj < fi; fj++) sumY -= lower[fi][fj] * y[fj];
      y[fi] = sumY / lower[fi][fi];
      var yPart = zeros(n);
      for (var p = 0; p < n; p++) yPart[p] = p <= fi ? y[p] : null;
      addStep(steps, '前代', '前代解 Ly = b：求 y' + (fi + 1),
        '从前往后代入已求出的 y 分量，并除以 L 的对角元。', {
          formula: 'y' + (fi + 1) + ' = (b' + (fi + 1) + ' − Σ_{j<' + (fi + 1) + '} l' + (fi + 1) + ',j yⱼ) / l' + (fi + 1) + ',' + (fi + 1) + ' = ' + y[fi],
          matrix: base,
          panels: [lPanel(), vectorTable('y', '前代中的 y', yPart, n)]
        });
    }

    var x = zeros(n);
    for (var ii = n - 1; ii >= 0; ii--) {
      var sumX = y[ii];
      for (var xj = ii + 1; xj < n; xj++) sumX -= lower[xj][ii] * x[xj];
      x[ii] = sumX / lower[ii][ii];
      var xPart = zeros(n);
      for (var q = 0; q < n; q++) xPart[q] = q >= ii ? x[q] : null;
      addStep(steps, '回代', '回代解 Lᵀx = y：求 x' + (ii + 1),
        'Lᵀ 是上三角矩阵；访问 Lᵀ 的元素等价于读取 L[j][ii]。', {
          formula: 'x' + (ii + 1) + ' = (y' + (ii + 1) + ' − Σ_{j>' + (ii + 1) + '} lⱼ,' + (ii + 1) + ' xⱼ) / l' + (ii + 1) + ',' + (ii + 1) + ' = ' + x[ii],
          matrix: base,
          panels: [
            table('L', 'L（下三角）', variableColumns(n), lower),
            vectorTable('y', '前代得到的 y', y, n),
            vectorTable('x', '回代中的解向量 x', xPart, n)
          ]
        });
    }

    var residual = computeResidual(A, b, x);
    addStep(steps, '完成', 'L Lᵀ 分解与两次回代完成', '得到下三角因子 L、中间向量 y 与解向量 x；将 x 代回原方程计算残差。', {
      matrix: base,
      panels: [table('L', 'L（下三角）', variableColumns(n), lower), vectorTable('x-final', '解向量 x', x, n)],
      metrics: [{ label: '迭代次数', value: 0 }, { label: '绝对残差 ||Ax−b||₂', value: residual.absolute }, { label: '相对残差', value: residual.relative }]
    });
    return successResult(algorithm, x, 0, residual, 'Cholesky 分解求解成功', steps);
  }

  // ---------------------------------------------------------------------------
  // 4. Thomas algorithm
  // ---------------------------------------------------------------------------

  function thomasWorkRows(n, lower, diagonal, upper, cPrime, dPrime, usePrime) {
    var rows = [];
    for (var i = 0; i < n; i++) {
      rows.push([
        i === 0 ? 0 : lower[i - 1],
        diagonal[i],
        usePrime ? cPrime[i] : (i + 1 < n ? upper[i] : 0),
        usePrime ? dPrime[i] : dPrime[i]
      ]);
    }
    return rows;
  }

  function solveThomas(A, b, options) {
    var algorithm = 'thomasAlgorithm';
    var steps = [];
    var prefix = '追赶法失败：';
    var validation = validateSystem(A, b);
    if (!validation.ok) return failNow(algorithm, steps, prefix + validation.error);

    var n = A.length;
    var scale = maxAbsEntry(A);
    var base = augmentedTable(A, b, 'aug', '增广矩阵 [A | b]');
    addStep(steps, '初始化', '检查三对角结构', 'Thomas 算法只处理三对角矩阵：只有主对角线和紧邻的两条对角线可以非零。', {
      matrix: base,
      metrics: [{ label: 'max|aᵢⱼ|', value: scale }, { label: '非三对角容差', value: 1e-12 * scale }]
    });
    if (scale === 0) {
      var zeroMsg = prefix + '矩阵为零矩阵';
      addStep(steps, '失败', '零矩阵', zeroMsg, { matrix: base });
      return failResult(algorithm, steps, zeroMsg);
    }
    var offTolerance = 1e-12 * scale;
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) {
        var isTri = (j + 1 >= i) && (j <= i + 1);
        if (!isTri && Math.abs(A[i][j]) > offTolerance) {
          var notTri = prefix + '矩阵不是三对角矩阵（A[' + (i + 1) + ',' + (j + 1) + '] = ' + A[i][j] + '）';
          addStep(steps, '失败', '矩阵不是三对角矩阵', notTri, { matrix: base, highlight: { cells: [[i, j]] } });
          return failResult(algorithm, steps, notTri);
        }
      }
    }

    var lower = zeros(Math.max(n - 1, 0));
    var diagonal = zeros(n);
    var upper = zeros(Math.max(n - 1, 0));
    for (var d = 0; d < n; d++) {
      diagonal[d] = A[d][d];
      if (d > 0) lower[d - 1] = A[d][d - 1];
      if (d + 1 < n) upper[d] = A[d][d + 1];
    }
    var cPrime = zeros(n);
    // 初始时 d′ 列显示原始的 d（即 b）；前向计算会按行依次覆盖为 d′。
    var dPrime = copyVector(b);
    var workColumns = ['aᵢ 下对角', 'bᵢ 主对角', 'cᵢ′ 上对角', 'dᵢ′ 右端'];
    var thomasPanel = function (usePrime, hl) {
      var panel = table('thomas', '追赶表：aᵢ、bᵢ 与修改后的 cᵢ′、dᵢ′', workColumns,
        thomasWorkRows(n, lower, diagonal, upper, cPrime, dPrime, usePrime));
      if (hl) panel.highlight = hl;
      return [panel];
    };
    addStep(steps, '初始化', '提取三对角线，写出追赶表',
      '把 A 的下对角线、主对角线、上对角线与右端项 b 排成追赶表；初始时 cᵢ′、dᵢ′ 列显示原始的 cᵢ、dᵢ。', {
        matrix: base,
        panels: thomasPanel(false)
      });

    var pivotTol = directPivotTolerance(A, options);
    if (Math.abs(diagonal[0]) <= pivotTol) {
      var p1 = prefix + '第 1 个主元为零或过小';
      addStep(steps, '失败', '第 1 个主元过小', p1, { matrix: base, panels: thomasPanel(false) });
      return failResult(algorithm, steps, p1);
    }
    cPrime[0] = n > 1 ? upper[0] / diagonal[0] : 0;
    dPrime[0] = b[0] / diagonal[0];
    addStep(steps, '追（前向消元）', '第 1 行归一化',
      '用 b₁ 归一化第 1 行：求修改后的上对角线 c₁′ 与右端 d₁′。', {
        formula: 'c₁′ = c₁ / b₁ = ' + cPrime[0] + '；d₁′ = d₁ / b₁ = ' + dPrime[0],
        matrix: base,
        panels: thomasPanel(true, { rows: [0], cols: [2, 3], pivot: [0, 1] }),
        metrics: [{ label: 'd₁′', value: dPrime[0] }]
      });

    for (var t = 1; t < n; t++) {
      var denominator = diagonal[t] - lower[t - 1] * cPrime[t - 1];
      if (Math.abs(denominator) <= pivotTol || !isFiniteNumber(denominator)) {
        var pk = prefix + '第 ' + (t + 1) + ' 个主元为零或过小，矩阵奇异或数值上接近奇异';
        addStep(steps, '失败', '第 ' + (t + 1) + ' 个主元过小', pk, { matrix: base, panels: thomasPanel(true) });
        return failResult(algorithm, steps, pk);
      }
      cPrime[t] = (t + 1 < n) ? upper[t] / denominator : 0;
      dPrime[t] = (b[t] - lower[t - 1] * dPrime[t - 1]) / denominator;
      addStep(steps, '追（前向消元）', '第 ' + (t + 1) + ' 行：消去下对角线',
        '用上一行修改后的 c′、d′ 消去本行的下对角线 aₜ，得到本行有效主元与新的上对角/右端。', {
          formula: 'denom = b' + (t + 1) + ' − a' + (t + 1) + '·c' + t + '′ = ' + denominator + '；c' + (t + 1) + '′ = ' + cPrime[t] + '；d' + (t + 1) + '′ = ' + dPrime[t],
          matrix: base,
          panels: thomasPanel(true, { rows: [t], cols: [2, 3], pivot: [t, 1] }),
          metrics: [{ label: '有效主元', value: denominator }, { label: 'd' + (t + 1) + '′', value: dPrime[t] }]
        });
    }

    var x = zeros(n);
    x[n - 1] = dPrime[n - 1];
    addStep(steps, '赶（回代）', '最后一行直接得到 x' + n,
      '前向消元后最后一行不再含上对角项，因此 xₙ = dₙ′。', {
        formula: 'x' + n + ' = d' + n + '′ = ' + x[n - 1],
        matrix: base,
        panels: thomasPanel(true).concat([vectorTable('x', '回代中的解向量 x', x.map(function (v, idx) { return idx === n - 1 ? v : null; }), n)])
      });
    for (var ii = n - 2; ii >= 0; ii--) {
      x[ii] = dPrime[ii] - cPrime[ii] * x[ii + 1];
      var xPart = zeros(n);
      for (var q = 0; q < n; q++) xPart[q] = q >= ii ? x[q] : null;
      addStep(steps, '赶（回代）', '回代求 x' + (ii + 1),
        '从最后一行的 xₙ 开始反向代入修改后的方程 xᵢ + cᵢ′·xᵢ₊₁ = dᵢ′。', {
          formula: 'x' + (ii + 1) + ' = d' + (ii + 1) + '′ − c' + (ii + 1) + '′·x' + (ii + 2) + ' = ' + x[ii],
          matrix: base,
          panels: thomasPanel(true).concat([vectorTable('x', '回代中的解向量 x', xPart, n)]),
          metrics: [{ label: 'x' + (ii + 1), value: x[ii] }]
        });
    }

    var residual = computeResidual(A, b, x);
    addStep(steps, '完成', '追赶完成，得到解向量', '前向追消元与反向回代均已完成；将 x 代回原方程计算残差。', {
      matrix: base,
      panels: thomasPanel(true).concat([vectorTable('x-final', '解向量 x', x, n)]),
      metrics: [{ label: '迭代次数', value: 0 }, { label: '绝对残差 ||Ax−b||₂', value: residual.absolute }, { label: '相对残差', value: residual.relative }]
    });
    return successResult(algorithm, x, 0, residual, '追赶法（Thomas）求解成功', steps);
  }

  // ---------------------------------------------------------------------------
  // Iterative methods: shared trace helpers
  // ---------------------------------------------------------------------------

  function iterationMetrics(iteration, residual, updateError, options) {
    return [
      { label: '迭代次数 k', value: iteration },
      { label: '本次更新误差 ‖x⁽ᵏ⁾−x⁽ᵏ⁻¹⁾‖₂', value: updateError },
      { label: '绝对残差 ‖b−Ax⁽ᵏ⁾‖₂', value: residual.absolute },
      { label: '相对残差', value: residual.relative },
      { label: '容差 tol', value: options.tolerance }
    ];
  }

  function prepareIterative(algorithmId, prefix, A, b, options, steps, requiresOmega) {
    var x0 = options.initialVector === undefined ? zeros(Array.isArray(A) ? A.length : 0) : options.initialVector;
    var error = validateIterativeInputs(A, b, x0, options);
    if (error) return { failure: failNow(algorithmId, steps, prefix + error) };
    var n = A.length;
    if (requiresOmega) {
      var omegaError = validateOmega(options.omega);
      if (omegaError) {
        var omegaMessage = prefix + omegaError;
        addStep(steps, '参数错误', '松弛因子 omega 非法', omegaMessage);
        return { failure: failResult(algorithmId, steps, omegaMessage) };
      }
    }
    var base = augmentedTable(A, b, 'aug', '增广矩阵 [A | b]');
    var initialResidual = computeResidual(A, b, x0);
    if (!isFiniteNumber(initialResidual.relative)) {
      var badInitial = prefix + '初值残差为非有限值';
      addStep(steps, '失败', '初值残差非有限', badInitial, { matrix: base });
      return { failure: failResult(algorithmId, steps, badInitial) };
    }
    addStep(steps, '初始化', '检查初值与初始残差',
      '输入通过校验。先计算初值 x⁽⁰⁾ 的相对残差；若已不大于容差，则无需进入迭代。', {
        matrix: base,
        panels: [vectorTable('x', '当前解向量 x⁽⁰⁾（初值）', x0, n)],
        metrics: [
          { label: '绝对残差 ‖b−Ax⁽⁰⁾‖₂', value: initialResidual.absolute },
          { label: '相对残差', value: initialResidual.relative },
          { label: '容差 tol', value: options.tolerance },
          { label: '最大迭代次数', value: options.maxIterations }
        ]
      });
    return { x0: x0.slice(), n: n, base: base, residual: initialResidual };
  }

  function initialConvergedResult(algorithmId, prefix, prepared, steps, options, algorithmLabel) {
    addStep(steps, '完成', '初值已满足收敛判据', '初始残差相对值已经不大于容差，迭代次数为 0。', {
      matrix: prepared.base,
      panels: [vectorTable('x-final', '解向量 x（等于初值）', prepared.x0, prepared.n)],
      metrics: iterationMetrics(0, prepared.residual, 0, options)
    });
    return successResult(algorithmId, prepared.x0.slice(), 0, prepared.residual, '初值已满足收敛判据', steps);
  }

  function convergenceResult(algorithmId, x, iteration, residual, steps, options, base, panels, label, message) {
    addStep(steps, '完成', '迭代收敛', message, {
      matrix: base,
      panels: panels,
      metrics: iterationMetrics(iteration, residual, null, options).filter(function (m) { return m.value !== null; })
    });
    return successResult(algorithmId, x, iteration, residual, label + ' 迭代收敛', steps);
  }

  function maxIterationResult(algorithmId, x, maxIterations, residual, steps, options, base, panels, message) {
    addStep(steps, '未收敛', '达到最大迭代次数仍未收敛', message, {
      matrix: base,
      panels: panels,
      metrics: iterationMetrics(maxIterations, residual, null, options).filter(function (m) { return m.value !== null; })
    });
    return {
      algorithm: algorithmId, x: x, iterations: maxIterations,
      residual: residual.absolute, relativeResidual: residual.relative,
      converged: false, message: message, steps: steps
    };
  }

  function finiteFailureResult(algorithmId, prefix, steps, previous, iteration, previousResidual, message, base, panels) {
    addStep(steps, '发散', '出现非有限值', prefix + message, {
      matrix: base,
      panels: panels,
      metrics: [
        { label: '迭代次数 k', value: iteration },
        { label: '绝对残差（上一次有限结果）', value: previousResidual.absolute },
        { label: '相对残差（上一次有限结果）', value: previousResidual.relative }
      ]
    });
    return {
      algorithm: algorithmId, x: previous, iterations: iteration,
      residual: previousResidual.absolute, relativeResidual: previousResidual.relative,
      converged: false, message: prefix + message, steps: steps
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Jacobi
  // ---------------------------------------------------------------------------

  function solveJacobi(A, b, options) {
    var algorithm = 'jacobi';
    var steps = [];
    var prefix = 'Jacobi 迭代失败：';
    var prepared = prepareIterative(algorithm, prefix, A, b, options, steps, false);
    if (prepared.failure) return prepared.failure;
    var n = prepared.n;
    var x = prepared.x0;
    var residual = prepared.residual;
    if (residual.relative <= options.tolerance) return initialConvergedResult(algorithm, prefix, prepared, steps, options);

    for (var iteration = 1; iteration <= options.maxIterations; iteration++) {
      var old = x.slice();
      var next = zeros(n);
      var finiteUpdate = true;
      for (var i = 0; i < n; i++) {
        var sum = b[i];
        for (var j = 0; j < n; j++) if (j !== i) sum -= A[i][j] * old[j];
        next[i] = sum / A[i][i];
        if (!isFiniteNumber(next[i])) { finiteUpdate = false; break; }
      }
      if (!finiteUpdate) {
        return finiteFailureResult(algorithm, prefix, steps, old, iteration, residual,
          '出现非有限值，可能发散；返回上一次有限迭代结果', prepared.base,
          [vectorTable('x', '上一次有限解向量 x', old, n)]);
      }
      x = next;
      residual = computeResidual(A, b, x);
      var diff = x.map(function (v, idx) { return v - old[idx]; });
      var updateError = vectorNorm2(diff);
      if (!isFiniteNumber(residual.relative)) {
        return finiteFailureResult(algorithm, prefix, steps, x, iteration, residual,
          '残差为非有限值，可能发散', prepared.base, [vectorTable('x', '当前迭代结果 x', x, n)]);
      }
      var converged = residual.relative <= options.tolerance;
      addStep(steps, 'Jacobi 迭代',
        '第 ' + iteration + ' 次迭代' + (converged ? '（满足收敛判据）' : ''),
        'Jacobi 的每个分量都只使用上一轮的旧向量 x⁽ᵏ⁻¹⁾；全部更新完成后才整体替换。', {
          formula: 'xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j≠i} aᵢⱼ·xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ',
          matrix: prepared.base,
          panels: [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)],
          metrics: iterationMetrics(iteration, residual, updateError, options)
        });
      if (converged) {
        return convergenceResult(algorithm, x, iteration, residual, steps, options, prepared.base,
          [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)], 'Jacobi', '相对残差已不大于 tol；');
      }
    }
    return maxIterationResult(algorithm, x, options.maxIterations, residual, steps, options, prepared.base,
      [vectorTable('x', '最后一次迭代结果 x', x, n)],
      'Jacobi 迭代达到最大迭代次数仍未收敛，返回最后一次迭代结果');
  }

  // ---------------------------------------------------------------------------
  // 6. Gauss-Seidel
  // ---------------------------------------------------------------------------

  function solveGaussSeidel(A, b, options) {
    var algorithm = 'gaussSeidel';
    var steps = [];
    var prefix = 'Gauss-Seidel 迭代失败：';
    var prepared = prepareIterative(algorithm, prefix, A, b, options, steps, false);
    if (prepared.failure) return prepared.failure;
    var n = prepared.n;
    var x = prepared.x0;
    var residual = prepared.residual;
    if (residual.relative <= options.tolerance) return initialConvergedResult(algorithm, prefix, prepared, steps, options);

    for (var iteration = 1; iteration <= options.maxIterations; iteration++) {
      var previous = x.slice();
      var finiteUpdate = true;
      for (var i = 0; i < n; i++) {
        var sum = b[i];
        for (var j = 0; j < i; j++) sum -= A[i][j] * x[j];
        for (var j2 = i + 1; j2 < n; j2++) sum -= A[i][j2] * x[j2];
        x[i] = sum / A[i][i];
        if (!isFiniteNumber(x[i])) { finiteUpdate = false; break; }
      }
      if (!finiteUpdate) {
        return finiteFailureResult(algorithm, prefix, steps, previous, iteration, residual,
          '出现非有限值，可能发散；返回上一次有限迭代结果', prepared.base,
          [vectorTable('x', '上一次有限解向量 x', previous, n)]);
      }
      residual = computeResidual(A, b, x);
      var updateError = vectorNorm2(x.map(function (v, idx) { return v - previous[idx]; }));
      if (!isFiniteNumber(residual.relative)) {
        return finiteFailureResult(algorithm, prefix, steps, x, iteration, residual,
          '残差为非有限值，可能发散', prepared.base, [vectorTable('x', '当前迭代结果 x', x, n)]);
      }
      var converged = residual.relative <= options.tolerance;
      addStep(steps, 'Gauss-Seidel 迭代',
        '第 ' + iteration + ' 次迭代' + (converged ? '（满足收敛判据）' : ''),
        '按 i = 1…n 的顺序原地更新；计算 xᵢ 时，j < i 使用本轮新值，j > i 使用上一轮旧值。', {
          formula: 'xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j<i} aᵢⱼ·xⱼ⁽ᵏ⁾ − Σ_{j>i} aᵢⱼ·xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ',
          matrix: prepared.base,
          panels: [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)],
          metrics: iterationMetrics(iteration, residual, updateError, options)
        });
      if (converged) {
        return convergenceResult(algorithm, x, iteration, residual, steps, options, prepared.base,
          [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)], 'Gauss-Seidel', '相对残差已不大于 tol；');
      }
    }
    return maxIterationResult(algorithm, x, options.maxIterations, residual, steps, options, prepared.base,
      [vectorTable('x', '最后一次迭代结果 x', x, n)],
      'Gauss-Seidel 迭代达到最大迭代次数仍未收敛，返回最后一次迭代结果');
  }

  // ---------------------------------------------------------------------------
  // 7. SOR
  // ---------------------------------------------------------------------------

  function solveSOR(A, b, options) {
    var algorithm = 'sor';
    var steps = [];
    var prefix = 'SOR 迭代失败：';
    var prepared = prepareIterative(algorithm, prefix, A, b, options, steps, true);
    if (prepared.failure) return prepared.failure;
    var n = prepared.n;
    var x = prepared.x0;
    var omega = options.omega;
    var residual = prepared.residual;
    if (residual.relative <= options.tolerance) return initialConvergedResult(algorithm, prefix, prepared, steps, options);

    for (var iteration = 1; iteration <= options.maxIterations; iteration++) {
      var previous = x.slice();
      var finiteUpdate = true;
      for (var i = 0; i < n; i++) {
        var sigma = b[i];
        for (var j = 0; j < i; j++) sigma -= A[i][j] * x[j];
        for (var j2 = i + 1; j2 < n; j2++) sigma -= A[i][j2] * x[j2];
        x[i] = (1 - omega) * x[i] + omega * sigma / A[i][i];
        if (!isFiniteNumber(x[i])) { finiteUpdate = false; break; }
      }
      if (!finiteUpdate) {
        return finiteFailureResult(algorithm, prefix, steps, previous, iteration, residual,
          '出现非有限值，可能发散；返回上一次有限迭代结果', prepared.base,
          [vectorTable('x', '上一次有限解向量 x', previous, n)]);
      }
      residual = computeResidual(A, b, x);
      var updateError = vectorNorm2(x.map(function (v, idx) { return v - previous[idx]; }));
      if (!isFiniteNumber(residual.relative)) {
        return finiteFailureResult(algorithm, prefix, steps, x, iteration, residual,
          '残差为非有限值，可能发散', prepared.base, [vectorTable('x', '当前迭代结果 x', x, n)]);
      }
      var converged = residual.relative <= options.tolerance;
      addStep(steps, 'SOR 迭代',
        '第 ' + iteration + ' 次迭代' + (converged ? '（满足收敛判据）' : ''),
        '先按 Gauss-Seidel 顺序求 sigmaᵢ，再在旧值 xᵢ 与 GS 型更新之间按松弛因子 ω = ' + omega + ' 插值。', {
          formula: 'xᵢ⁽ᵏ⁾ = (1−ω)·xᵢ⁽ᵏ⁻¹⁾ + (ω/aᵢᵢ)·(bᵢ − Σ_{j<i} aᵢⱼ·xⱼ⁽ᵏ⁾ − Σ_{j>i} aᵢⱼ·xⱼ⁽ᵏ⁻¹⁾)',
          matrix: prepared.base,
          panels: [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)],
          metrics: iterationMetrics(iteration, residual, updateError, options).concat([{ label: 'omega', value: omega }])
        });
      if (converged) {
        return convergenceResult(algorithm, x, iteration, residual, steps, options, prepared.base,
          [vectorTable('x', '当前解向量 x⁽ᵏ⁾', x, n)], 'SOR', '相对残差已不大于 tol；');
      }
    }
    return maxIterationResult(algorithm, x, options.maxIterations, residual, steps, options, prepared.base,
      [vectorTable('x', '最后一次迭代结果 x', x, n)],
      'SOR 迭代达到最大迭代次数仍未收敛，返回最后一次迭代结果');
  }

  // ---------------------------------------------------------------------------
  // 8. SSOR (one forward + one backward sweep = one iteration)
  // ---------------------------------------------------------------------------

  function solveSSOR(A, b, options) {
    var algorithm = 'ssor';
    var steps = [];
    var prefix = 'SSOR 迭代失败：';
    var prepared = prepareIterative(algorithm, prefix, A, b, options, steps, true);
    if (prepared.failure) return prepared.failure;
    var n = prepared.n;
    var omega = options.omega;
    var xOld = prepared.x0.slice();
    var residual = prepared.residual;
    if (residual.relative <= options.tolerance) return initialConvergedResult(algorithm, prefix, prepared, steps, options);

    for (var iteration = 1; iteration <= options.maxIterations; iteration++) {
      var previous = xOld.slice();
      var xHalf = zeros(n);
      var xNew = zeros(n);
      var finiteUpdate = true;
      // Forward sweep.
      for (var i = 0; i < n; i++) {
        var sigma = b[i];
        for (var j = 0; j < i; j++) sigma -= A[i][j] * xHalf[j];
        for (var j2 = i + 1; j2 < n; j2++) sigma -= A[i][j2] * xOld[j2];
        xHalf[i] = (1 - omega) * xOld[i] + omega * sigma / A[i][i];
        if (!isFiniteNumber(xHalf[i])) { finiteUpdate = false; break; }
      }
      if (!finiteUpdate) {
        return finiteFailureResult(algorithm, prefix, steps, previous, iteration, residual,
          '前向扫描出现非有限值，可能发散；返回上一次完整迭代结果', prepared.base,
          [vectorTable('x', '上一次完整迭代的解向量 x', previous, n)]);
      }
      // Backward sweep.
      for (var ii = n - 1; ii >= 0; ii--) {
        var sigmaB = b[ii];
        for (var jl = 0; jl < ii; jl++) sigmaB -= A[ii][jl] * xHalf[jl];
        for (var jr = ii + 1; jr < n; jr++) sigmaB -= A[ii][jr] * xNew[jr];
        xNew[ii] = (1 - omega) * xHalf[ii] + omega * sigmaB / A[ii][ii];
        if (!isFiniteNumber(xNew[ii])) { finiteUpdate = false; break; }
      }
      if (!finiteUpdate) {
        return finiteFailureResult(algorithm, prefix, steps, previous, iteration, residual,
          '后向扫描出现非有限值，可能发散；返回上一次完整迭代结果', prepared.base,
          [vectorTable('x', '上一次完整迭代的解向量 x', previous, n)]);
      }
      xOld = xNew.slice();
      residual = computeResidual(A, b, xOld);
      var updateError = vectorNorm2(xOld.map(function (v, idx) { return v - previous[idx]; }));
      if (!isFiniteNumber(residual.relative)) {
        return finiteFailureResult(algorithm, prefix, steps, xOld, iteration, residual,
          '残差为非有限值，可能发散', prepared.base, [vectorTable('x', '当前迭代结果 x', xOld, n)]);
      }
      var converged = residual.relative <= options.tolerance;
      addStep(steps, 'SSOR 迭代',
        '第 ' + iteration + ' 次迭代：前向扫描 + 后向扫描' + (converged ? '（满足收敛判据）' : ''),
        '前向 SOR 扫描 i = 1…n 得到中间解 xHalf；随后从后往前做一次对称的后向扫描得到 xNew。只有两次扫描都完整结束，才把 xNew 作为本轮解。', {
          formula: '前向：xHalfᵢ = (1−ω)xOldᵢ + (ω/aᵢᵢ)(bᵢ − Σ_{j<i} aᵢⱼ·xHalfⱼ − Σ_{j>i} aᵢⱼ·xOldⱼ)；后向：xNewᵢ = (1−ω)xHalfᵢ + (ω/aᵢᵢ)(bᵢ − Σ_{j<i} aᵢⱼ·xHalfⱼ − Σ_{j>i} aᵢⱼ·xNewⱼ)',
          matrix: prepared.base,
          panels: [
            vectorTable('x-half', '前向扫描得到的中间解 x^(k+½)', xHalf, n),
            vectorTable('x', '当前解向量 x⁽ᵏ⁾', xOld, n)
          ],
          metrics: iterationMetrics(iteration, residual, updateError, options).concat([{ label: 'omega', value: omega }])
        });
      if (converged) {
        return convergenceResult(algorithm, xOld, iteration, residual, steps, options, prepared.base,
          [vectorTable('x', '当前解向量 x⁽ᵏ⁾', xOld, n)], 'SSOR', '相对残差已不大于 tol；');
      }
    }
    return maxIterationResult(algorithm, xOld, options.maxIterations, residual, steps, options, prepared.base,
      [vectorTable('x', '最后一次完整迭代的解向量 x', xOld, n)],
      'SSOR 迭代达到最大迭代次数仍未收敛，返回最后一次完整迭代结果');
  }

  return {
    VERSION: '1.0.0',
    EPSILON: EPSILON,
    DEFAULT_OPTIONS: DEFAULT_OPTIONS,
    ALGORITHMS: ALGORITHMS,
    algorithmById: algorithmById,
    solveSystem: solveSystem,
    computeResidual: computeResidual,
    vectorNorm2: vectorNorm2,
    maxAbsEntry: maxAbsEntry,
    maxAbsDifference: maxAbsDifference
  };

  // Implemented below.
  function maxAbsDifference(a, b) {
    var m = 0;
    for (var i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
    return m;
  }

  function solveSystem(algorithmId, A, b, rawOptions) {
    var options = readOptions(rawOptions);
    if (!isFiniteNumber(options.pivotFactor) || options.pivotFactor <= 0) {
      var bad = failResult(algorithmId, [], '主元容差倍率必须为正的有限数');
      return bad;
    }
    switch (algorithmId) {
      case 'gaussianElimination': return solveGaussian(A, b, options);
      case 'doolittleLU': return solveLU(A, b, options);
      case 'choleskyDecomposition': return solveCholesky(A, b, options);
      case 'thomasAlgorithm': return solveThomas(A, b, options);
      case 'jacobi': return solveJacobi(A, b, options);
      case 'gaussSeidel': return solveGaussSeidel(A, b, options);
      case 'sor': return solveSOR(A, b, options);
      case 'ssor': return solveSSOR(A, b, options);
      default: {
        var unknown = algorithmById(algorithmId);
        return failResult(algorithmId, [], unknown ? (unknown.name + ' 尚未实现') : ('未知算法：' + algorithmId));
      }
    }
  }
});
