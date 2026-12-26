'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Solver = require('../assets/tools/linear-system-solver/linear-solver.js');
const Cases = require('../assets/tools/linear-system-solver/cases.js');
const Verifier = require('../assets/tools/linear-system-solver/verifier.js');

const allRuns = Cases.flattenRuns();
const runById = Object.fromEntries(allRuns.map((run) => [run.id, run]));

function solve(run) {
  return Solver.solveSystem(run.method, run.A, run.b, run.options);
}

function isFiniteOrNull(value) {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function assertTable(label, table) {
  assert.ok(table && typeof table === 'object', label + ' 必须是矩阵表对象');
  assert.equal(typeof table.label, 'string');
  assert.ok(Array.isArray(table.columns), label + ' columns');
  assert.ok(Array.isArray(table.rows), label + ' rows');
  assert.ok(table.rows.length > 0, label + ' rows 不能为空');
  for (let r = 0; r < table.rows.length; r++) {
    assert.equal(table.rows[r].length, table.columns.length, `${label} 第 ${r} 行列数`);
    for (const value of table.rows[r]) assert.ok(isFiniteOrNull(value), `${label} 第 ${r} 行存在非有限值`);
  }
}

function assertSteps(run, result) {
  assert.ok(Array.isArray(result.steps), run.id + ' 必须有 steps');
  assert.ok(result.steps.length > 0, run.id + ' 至少有一个步骤');
  for (const step of result.steps) {
    assert.equal(typeof step.phase, 'string');
    assert.ok(step.phase.length > 0);
    assert.equal(typeof step.title, 'string');
    assert.ok(step.title.length > 0);
    assert.equal(typeof step.description, 'string');
    assert.ok(step.description.length > 0);
    if (step.matrix) assertTable(run.id + ' matrix', step.matrix);
    if (step.panels) for (const panel of step.panels) assertTable(run.id + ' panel', panel);
    if (step.metrics) {
      assert.ok(Array.isArray(step.metrics));
      for (const metric of step.metrics) {
        assert.equal(typeof metric.label, 'string');
        assert.ok(typeof metric.value === 'string' || (typeof metric.value === 'number' && Number.isFinite(metric.value)));
      }
    }
    if (step.highlight) {
      const h = step.highlight;
      for (const key of ['rows', 'cols', 'cells']) {
        if (h[key]) assert.ok(Array.isArray(h[key]), key);
      }
      if (h.pivot) assert.equal(h.pivot.length, 2);
    }
  }
}

test('8 种算法元数据完整，至少有 3 种可选', () => {
  assert.equal(Solver.ALGORITHMS.length, 8);
  assert.equal(new Set(Solver.ALGORITHMS.map((a) => a.id)).size, 8);
  assert.ok(Solver.ALGORITHMS.filter((a) => a.category === 'direct').length >= 3);
  assert.ok(Solver.ALGORITHMS.filter((a) => a.category === 'iterative').length >= 3);
  for (const id of ['gaussianElimination', 'doolittleLU', 'choleskyDecomposition', 'thomasAlgorithm', 'jacobi', 'gaussSeidel', 'sor', 'ssor']) {
    assert.ok(Solver.algorithmById(id), 'missing algorithm ' + id);
  }
});

test('附件提取的 10 组用例、20 次运行全部通过，且不是写死结果', () => {
  assert.equal(Cases.CASE_COUNT, 10);
  assert.equal(allRuns.length, 20);
  assert.deepEqual(allRuns.reduce((acc, run) => {
    acc[run.expectation.kind] = (acc[run.expectation.kind] || 0) + 1;
    return acc;
  }, {}), { success: 13, failure: 5, 'not-converged': 2 });
  for (const run of allRuns) {
    assert.ok(run.expected.length > 0);
    assert.ok(run.A && run.b);
    assert.ok(Array.isArray(run.options.initialVector));
  }
  const report = Verifier.runAll(Cases);
  assert.equal(report.caseCount, 10);
  assert.equal(report.total, 20);
  assert.equal(report.passed, 20);
  assert.equal(report.failed, 0);
  assert.equal(report.allPassed, true);
  for (const row of report.results) {
    assert.ok(row.checks.length > 0);
    assert.equal(row.passed, row.checks.every((c) => c.passed));
  }
});

test('迭代次数与附件 out.txt 报告一致', () => {
  const expected = {
    '1-jacobi': 24, '1-gauss-seidel': 13, '1-sor': 12, '1-ssor': 10,
    '2-gauss-seidel': 13, '5-sor': 21, '6-gauss-seidel': 16,
    '10a-jacobi': 20, '10b-gauss-seidel': 1
  };
  for (const [id, iterations] of Object.entries(expected)) {
    const result = solve(runById[id]);
    assert.equal(result.iterations, iterations, id + ' 迭代次数');
    assert.equal(result.converged, id !== '10a-jacobi' && id !== '10b-gauss-seidel', id + ' 收敛标记');
  }
});

test('所有求解路径产生可回放步骤，且轨迹形状正确', () => {
  for (const run of allRuns) {
    const result = solve(run);
    assertSteps(run, result);
    if (run.expectation.kind === 'success') {
      assert.equal(result.converged, true);
      assert.ok(result.steps.some((s) => s.phase === '完成'), run.id + ' 应有完成步骤');
      assert.equal(result.steps.at(-1).phase, '完成');
    } else if (run.expectation.kind === 'failure') {
      assert.equal(result.converged, false);
      assert.ok(result.steps.at(-1).phase === '失败' || result.steps.at(-1).phase === '参数错误');
    } else {
      assert.equal(result.converged, false);
      assert.equal(result.steps.at(-1).phase, '未收敛');
    }
    const lastMatrix = [...result.steps].reverse().find((s) => s.matrix);
    if (lastMatrix) assertTable(run.id + ' last matrix', lastMatrix.matrix);
  }
});

test('高斯与 LU：选主元、行交换、消元乘子和回代都有明确步骤', () => {
  const gaussian = solve(runById['4-gaussian']);
  const phases = gaussian.steps.map((s) => s.phase);
  for (const phase of ['选主元', '行交换', '消元', '回代', '完成']) assert.ok(phases.includes(phase), phase);
  const pivotStep = gaussian.steps.find((s) => s.phase === '选主元');
  assert.ok(pivotStep.highlight.cols.length > 0);
  assert.ok(Array.isArray(pivotStep.highlight.pivot));
  assert.ok(pivotStep.formula.includes('argmax'));
  const swapStep = gaussian.steps.find((s) => s.phase === '行交换');
  assert.equal(swapStep.highlight.rows.length, 2);
  const elimination = gaussian.steps.find((s) => s.phase === '消元');
  assert.ok(elimination.metrics.some((m) => m.label === '消元乘子' && Number.isFinite(m.value)));
  assert.ok(elimination.formula.includes('m ='));
  const back = gaussian.steps.find((s) => s.phase === '回代');
  assert.ok(back.panels.some((p) => p.id === 'x'));
  assert.ok(back.formula.includes('x'));

  const lu = solve(runById['4-lu']);
  const luPhases = lu.steps.map((s) => s.phase);
  for (const phase of ['LU 选主元', 'LU 行交换', 'LU 消元', '前代', '回代', '完成']) assert.ok(luPhases.includes(phase), phase);
  for (const step of lu.steps.filter((s) => ['初始化', 'LU 选主元', 'LU 行交换'].includes(s.phase))) {
    const ids = step.panels.map((p) => p.id);
    assert.ok(ids.includes('L') && ids.includes('U'), 'LU 步骤应展示 L / U 面板');
  }
  const finalLu = lu.steps.at(-1);
  assert.ok(finalLu.panels.some((p) => p.id === 'L'));
  assert.ok(finalLu.panels.some((p) => p.id === 'U'));
  assert.ok(lu.steps.some((s) => s.phase === 'LU 消元' && s.metrics.some((m) => m.label.startsWith('乘子'))));
});

test('Cholesky 与 Thomas：L 矩阵形成和追赶表逐步展示', () => {
  const chol = solve(runById['2-cholesky']);
  assert.ok(chol.steps.some((s) => s.phase === 'Cholesky 分解' && s.panels.some((p) => p.id === 'L')));
  const cholDecomp = chol.steps.find((s) => s.phase === 'Cholesky 分解');
  assert.ok(cholDecomp.panels[0].highlight, 'Cholesky 新元素应在 L 面板上高亮');
  assert.ok(chol.steps.some((s) => s.phase === '前代' && s.panels.some((p) => p.id === 'y')));
  assert.ok(chol.steps.some((s) => s.phase === '回代' && s.panels.some((p) => p.id === 'x')));
  assert.ok(chol.steps.at(-1).panels.some((p) => p.id === 'L'));

  const thomas = solve(runById['3-thomas']);
  const forward = thomas.steps.filter((s) => s.phase === '追（前向消元）');
  assert.ok(forward.length >= 4);
  assert.ok(forward[0].panels.some((p) => p.id === 'thomas'));
  assert.ok(forward[0].panels[0].highlight, 'Thomas 修改后的 c′ / d′ 应在追赶表上高亮');
  assert.ok(forward[0].formula.includes('c₁′'));
  assert.ok(thomas.steps.some((s) => s.phase === '赶（回代）' && s.panels.some((p) => p.id === 'x')));
});

test('迭代法：每轮有 x 向量、更新误差、绝对与相对残差，SSOR 展示中间扫描', () => {
  for (const id of ['1-jacobi', '1-gauss-seidel', '1-sor', '1-ssor']) {
    const run = runById[id];
    const result = solve(run);
    const iterationSteps = result.steps.filter((s) => s.phase.endsWith('迭代'));
    assert.equal(iterationSteps.length, result.iterations, id + ' 每次迭代都应有一个步骤');
    assert.equal(result.steps.length, result.iterations + 2, id + ' 初始化 + 每次迭代 + 收敛');
    for (const step of iterationSteps) {
      assert.ok(step.panels.some((p) => p.id === 'x'));
      for (const label of ['迭代次数 k', '本次更新误差 ‖x⁽ᵏ⁾−x⁽ᵏ⁻¹⁾‖₂', '绝对残差 ‖b−Ax⁽ᵏ⁾‖₂', '相对残差']) {
        assert.ok(step.metrics.some((m) => m.label === label), id + ' missing metric ' + label);
      }
      assert.ok(step.metrics.some((m) => typeof m.value === 'number' && m.value >= 0));
    }
    if (id === '1-ssor') {
      const first = iterationSteps[0];
      assert.ok(first.panels.some((p) => p.id === 'x-half'));
      assert.ok(first.panels.some((p) => p.id === 'x'));
      assert.ok(first.description.includes('前向') && first.description.includes('后向'));
    }
  }
});

test('1–8 阶都可以求解；8 阶时矩阵、步骤仍完整有效', () => {
  const n = 8;
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 4 : (Math.abs(i - j) === 1 ? -1 : 0)));
  const b = A.map((row) => row.reduce((a, v) => a + v, 0));
  const base = { tolerance: 1e-10, maxIterations: 2000, omega: 1.1, initialVector: Array(n).fill(0) };
  for (const algo of Solver.ALGORITHMS) {
    const result = Solver.solveSystem(algo.id, A, b, base);
    assert.equal(result.converged, true, algo.id + ' 8x8 应收敛');
    assert.ok(result.x.every((v) => Number.isFinite(v) && Math.abs(v - 1) < 1e-7), algo.id + ' 8x8 解应靠近全 1');
    assert.ok(result.steps.length > 0);
    assertSteps({ id: algo.id + '-8x8' }, result);
  }
  for (let m = 1; m <= 8; m++) {
    const small = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => i === j ? 2 : 0));
    const rhs = Array(m).fill(2);
    const result = Solver.solveSystem('gaussianElimination', small, rhs, base);
    assert.equal(result.converged, true);
    assert.deepEqual(result.x.map((v) => Math.round(v)), Array(m).fill(1));
  }
});

test('输入校验与失败路径：奇异、非方阵、非三对角、非法 ω / tol / maxIter', () => {
  const singular = Solver.solveSystem('gaussianElimination', [[1, 2], [2, 4]], [1, 2], {});
  assert.equal(singular.converged, false);
  assert.equal(singular.x.length, 0);
  assert.ok(singular.message.includes('奇异') || singular.message.includes('主元'));
  assert.ok(singular.steps.length > 0);

  const nonSquare = Solver.solveSystem('gaussianElimination', [[1, 2]], [1], {});
  assert.equal(nonSquare.converged, false);
  assert.ok(nonSquare.message.includes('不是方阵'));

  const badB = Solver.solveSystem('gaussianElimination', [[1]], [1, 2], {});
  assert.equal(badB.converged, false);
  assert.ok(badB.message.includes('维度'));

  const nan = Solver.solveSystem('gaussianElimination', [[NaN]], [1], {});
  assert.equal(nan.converged, false);
  assert.ok(nan.message.includes('NaN'));

  const tridiag = Solver.solveSystem('thomasAlgorithm', [[1, 2, 3], [0, 1, 0], [0, 0, 1]], [1, 1, 1], {});
  assert.equal(tridiag.converged, false);
  assert.ok(tridiag.message.includes('三对角'));

  for (const omega of [0, 2, -1, NaN]) {
    const sor = Solver.solveSystem('sor', [[4, -1, 0], [-1, 4, -1], [0, -1, 3]], [2, 4, 7], { omega, tolerance: 1e-10, maxIterations: 10, initialVector: [0, 0, 0] });
    assert.equal(sor.converged, false);
    assert.ok(sor.message.includes('omega'));
  }
  const badTol = Solver.solveSystem('jacobi', [[4, -1], [-1, 4]], [1, 1], { tolerance: 0, maxIterations: 10, initialVector: [0, 0] });
  assert.equal(badTol.converged, false);
  assert.ok(badTol.message.includes('容差'));
  const badIter = Solver.solveSystem('jacobi', [[4, -1], [-1, 4]], [1, 1], { tolerance: 1e-10, maxIterations: 0, initialVector: [0, 0] });
  assert.equal(badIter.converged, false);
  assert.ok(badIter.message.includes('最大迭代次数'));
});

test('求解器不修改调用者的 A / b / options，且直接法的残差语义可独立重算', () => {
  const run = runById['4-lu'];
  const A0 = JSON.stringify(run.A);
  const b0 = JSON.stringify(run.b);
  const options = { ...run.options };
  const result = Solver.solveSystem(run.method, run.A, run.b, options);
  assert.equal(JSON.stringify(run.A), A0);
  assert.equal(JSON.stringify(run.b), b0);
  assert.deepEqual(options, run.options);
  assert.equal(result.iterations, 0);
  const independent = Solver.computeResidual(run.A, run.b, result.x);
  assert.equal(independent.absolute, result.residual);
  assert.ok(result.residual < 1e-9);
  assert.ok(result.relativeResidual < 1e-9);
  assert.ok(result.steps.at(-1).metrics.some((m) => m.label.includes('绝对残差')));
});
