/*
 * 线性方程组求解器 — 附件的 10 组测试用例 / 20 次算法运行的浏览器端核验器。
 * 所有结果都由 linear-solver.js 现场计算，不使用写死的“通过”结果。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./linear-solver.js'));
  } else {
    root.LinearSolverVerifier = factory(root.LinearSolver);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Solver) {
  'use strict';

  function finiteVector(v, n) {
    if (!Array.isArray(v) || v.length !== n) return false;
    for (var i = 0; i < n; i++) if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) return false;
    return true;
  }

  function maxAbsError(a, b) {
    if (!finiteVector(a, b.length)) return Infinity;
    var m = 0;
    for (var i = 0; i < b.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
    return m;
  }

  function includesAny(text, keywords) {
    if (typeof text !== 'string') return false;
    for (var i = 0; i < keywords.length; i++) if (text.indexOf(keywords[i]) !== -1) return true;
    return false;
  }

  function pushCheck(checks, name, passed, detail) {
    checks.push({ name: name, passed: !!passed, detail: detail === undefined ? '' : detail });
  }

  function verifySuccess(run, result, meta, checks) {
    var expectation = run.expectation;
    var n = run.A.length;
    var isDirect = meta.category === 'direct';
    pushCheck(checks, '没有抛出异常并返回结果', !!result, '');
    if (!result) return;
    pushCheck(checks, '标记求解成功', result.converged === true, String(result.converged));
    pushCheck(checks, '解向量维度正确且全部为有限数', finiteVector(result.x, n), '长度=' + (result.x ? result.x.length : '—'));
    if (isDirect) {
      pushCheck(checks, '直接法 iterations = 0', result.iterations === 0, String(result.iterations));
    } else {
      pushCheck(checks, '迭代次数在 [1, maxIter] 内', result.iterations >= 1 && result.iterations <= run.options.maxIterations,
        result.iterations + ' ∈ [1, ' + run.options.maxIterations + ']');
    }
    if (run.exact && expectation.solutionTolerance !== undefined) {
      var error = maxAbsError(result.x, run.exact);
      pushCheck(checks, '解与精确解的误差 ≤ ' + expectation.solutionTolerance, error <= expectation.solutionTolerance, 'max|Δx|=' + error);
    }
    pushCheck(checks, '相对残差满足容差', Number.isFinite(result.relativeResidual) && result.relativeResidual <= expectation.relativeResidualTolerance,
      'relative=' + result.relativeResidual + ' ≤ ' + expectation.relativeResidualTolerance);
    pushCheck(checks, '绝对残差为有限数', Number.isFinite(result.residual), String(result.residual));
    if (expectation.absoluteResidualTolerance !== undefined) {
      pushCheck(checks, '绝对残差 ≤ ' + expectation.absoluteResidualTolerance, result.residual <= expectation.absoluteResidualTolerance, String(result.residual));
    }
    // Independence check: recompute the residual with the original A and b.
    var independent = Solver.computeResidual(run.A, run.b, result.x);
    pushCheck(checks, '独立重算的绝对残差一致', Math.abs(independent.absolute - result.residual) <= 1e-14 * Math.max(1, independent.absolute),
      '重算=' + independent.absolute + '，返回=' + result.residual);
  }

  function verifyFailure(run, result, checks) {
    var expectation = run.expectation;
    pushCheck(checks, '正常返回，未崩溃', !!result, '');
    if (!result) return;
    pushCheck(checks, '按预期报告失败（converged = false）', result.converged === false, String(result.converged));
    pushCheck(checks, '提供非空错误信息', typeof result.message === 'string' && result.message.length > 0, result.message || '');
    pushCheck(checks, '错误信息包含预期关键词', includesAny(result.message, expectation.keywords),
      (result.message || '') + ' ↔ ' + expectation.keywords.join(' / '));
  }

  function verifyNotConverged(run, result, checks) {
    var expectation = run.expectation;
    var n = run.A.length;
    pushCheck(checks, '没有抛出异常并返回结果', !!result, '');
    if (!result) return;
    pushCheck(checks, '报告 converged = false', result.converged === false, String(result.converged));
    pushCheck(checks, '返回维度正确且有限的最后解向量', finiteVector(result.x, n), '长度=' + (result.x ? result.x.length : '—'));
    pushCheck(checks, '迭代次数在 [1, maxIter] 内', result.iterations >= 1 && result.iterations <= run.options.maxIterations,
      result.iterations + ' ∈ [1, ' + run.options.maxIterations + ']');
    pushCheck(checks, '提示信息说明未收敛或达到最大迭代次数', includesAny(result.message, expectation.keywords), result.message || '');
    pushCheck(checks, '错误信息非空', typeof result.message === 'string' && result.message.length > 0, result.message || '');
  }

  function runOne(run, meta) {
    var result;
    var threw = null;
    try {
      result = Solver.solveSystem(run.method, run.A, run.b, run.options);
    } catch (error) {
      threw = error;
    }
    var checks = [];
    if (threw) {
      pushCheck(checks, '没有抛出异常', false, threw.message);
    } else if (run.expectation.kind === 'success') {
      verifySuccess(run, result, meta, checks);
    } else if (run.expectation.kind === 'failure') {
      verifyFailure(run, result, checks);
    } else if (run.expectation.kind === 'not-converged') {
      verifyNotConverged(run, result, checks);
    } else {
      pushCheck(checks, '未知预期类型', false, run.expectation.kind);
    }
    var passed = checks.length > 0 && checks.every(function (c) { return c.passed; });
    var actual = '';
    if (result) {
      if (result.converged) {
        actual = '成功：x=[' + result.x.map(function (v) { return Number(v.toPrecision(10)); }).join(', ') + ']；迭代 ' + result.iterations;
      } else if (run.expectation.kind === 'failure') {
        actual = '失败：' + result.message;
      } else {
        actual = '未收敛：x=[' + result.x.map(function (v) { return Number(v.toPrecision(10)); }).join(', ') + ']；迭代 ' + result.iterations;
      }
    } else {
      actual = '异常：' + (threw ? threw.message : '没有返回结果');
    }
    return {
      id: run.id, caseId: run.caseId, caseTitle: run.caseTitle, label: run.label,
      algorithm: meta.name, method: run.method,
      expected: run.expected,
      actual: actual,
      passed: passed,
      checks: checks,
      residual: result && result.x && result.x.length ? result.residual : null,
      relativeResidual: result && result.x && result.x.length ? result.relativeResidual : null,
      iterations: result ? result.iterations : null,
      converged: result ? result.converged : false,
      message: result ? result.message : (threw ? threw.message : ''),
      x: result ? result.x : null,
      stepCount: result && result.steps ? result.steps.length : 0
    };
  }

  function runAll(casesModule) {
    var cases = casesModule && casesModule.flattenRuns ? casesModule.flattenRuns() : [];
    var results = cases.map(function (run) {
      var meta = Solver.algorithmById(run.method);
      if (!meta) {
        return {
          id: run.id, caseId: run.caseId, caseTitle: run.caseTitle, label: run.label,
          algorithm: run.method, method: run.method, expected: run.expected, actual: '未知算法：' + run.method,
          passed: false, checks: [{ name: '算法存在', passed: false, detail: run.method }],
          residual: null, relativeResidual: null, iterations: null, converged: false, message: '', x: null, stepCount: 0
        };
      }
      return runOne(run, meta);
    });
    var passed = results.filter(function (r) { return r.passed; }).length;
    return {
      results: results,
      total: results.length,
      passed: passed,
      failed: results.length - passed,
      caseCount: casesModule && casesModule.CASE_COUNT ? casesModule.CASE_COUNT : 0,
      allPassed: results.length > 0 && passed === results.length
    };
  }

  return {
    runAll: runAll,
    runOne: runOne,
    verifySuccess: verifySuccess,
    verifyFailure: verifyFailure,
    verifyNotConverged: verifyNotConverged,
    maxAbsError: maxAbsError,
    includesAny: includesAny
  };
});
