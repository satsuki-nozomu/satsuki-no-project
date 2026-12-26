/*
 * 线性方程组求解器 — 页面交互（仅渲染与按钮逻辑；算法在 linear-solver.js）。
 */
(function () {
  'use strict';

  var Solver = window.LinearSolver;
  var Cases = window.LinearSolverCases;
  var Verifier = window.LinearSolverVerifier;

  var state = {
    n: 3,
    trace: null,
    lastRun: null,
    stepIndex: 0,
    playing: false,
    playTimer: null,
    speed: 1,
    testReport: null
  };
  var el = {};
  var caseById = {};
  var caseList = [];

  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function zeros(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(0);
    return out;
  }

  function formatNumber(value, precision) {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'string') return value;
    if (typeof value !== 'number') return String(value);
    if (Number.isNaN(value)) return 'NaN';
    if (!Number.isFinite(value)) return value > 0 ? '∞' : '-∞';
    if (Object.is(value, -0)) value = 0;
    if (value === 0) return '0';
    var abs = Math.abs(value);
    if (abs >= 1e7 || abs < Math.pow(10, -precision)) {
      return value.toExponential(Math.max(0, precision - 1));
    }
    var text = value.toFixed(precision);
    if (text.indexOf('.') >= 0) text = text.replace(/0+$/, '').replace(/\.$/, '');
    return text;
  }

  function shortNumber(value) {
    if (value === null || value === undefined) return '—';
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    if (value === 0) return '0';
    return value.toExponential(3);
  }

  function inputNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return value === null || value === undefined ? '' : String(value);
  }

  // ---------------------------------------------------------------------------
  // Input UI
  // ---------------------------------------------------------------------------

  function fillSelect(select, options) {
    select.innerHTML = options.map(function (o) {
      return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
    }).join('');
  }

  function fillFixedSelects() {
    var nOptions = [];
    for (var n = 1; n <= 8; n++) nOptions.push({ value: String(n), label: String(n) });
    fillSelect(el.n, nOptions);
    var precisionOptions = [];
    for (var p = 2; p <= 12; p++) precisionOptions.push({ value: String(p), label: p + ' 位小数' });
    fillSelect(el.precision, precisionOptions);
    el.precision.value = '6';
    fillSelect(el.algorithm, Solver.ALGORITHMS.map(function (a) { return { value: a.id, label: a.name }; }));
    el.algorithm.value = 'gaussianElimination';
  }

  function fillCaseSelect() {
    var options = [{ value: '', label: '自定义输入' }].concat(caseList.map(function (c) {
      return { value: String(c.id), label: '用例 ' + c.id + ' · ' + c.title };
    }));
    fillSelect(el.example, options);
  }

  function renderMatrixEditor(A, b) {
    var n = A.length;
    state.n = n;
    el.n.value = String(n);
    var html = '<div class="ls-table-scroll"><table class="ls-matrix-table ls-input-table" aria-label="线性方程组输入：A 的 ' +
      n + ' 行 ' + n + ' 列与 b 的 ' + n + ' 个分量">' +
      '<thead><tr><th scope="col" class="ls-row-head">方程</th>';
    for (var c = 0; c < n; c++) html += '<th scope="col">x' + (c + 1) + '</th>';
    html += '<th scope="col" class="ls-b-col">b</th></tr></thead><tbody>';
    for (var r = 0; r < n; r++) {
      html += '<tr><th scope="row" class="ls-row-head">' + (r + 1) + '</th>';
      for (var j = 0; j < n; j++) {
        html += '<td><input type="text" class="ls-cell-input" data-kind="a" data-row="' + r + '" data-col="' + j +
          '" value="' + esc(inputNumber(A[r][j])) + '" inputmode="decimal" autocomplete="off" spellcheck="false" ' +
          'aria-label="第 ' + (r + 1) + ' 行第 ' + (j + 1) + ' 列系数 a' + (r + 1) + (j + 1) + '"></td>';
      }
      html += '<td class="ls-b-col"><input type="text" class="ls-cell-input" data-kind="b" data-row="' + r +
        '" value="' + esc(inputNumber(b[r])) + '" inputmode="decimal" autocomplete="off" spellcheck="false" ' +
        'aria-label="第 ' + (r + 1) + ' 个方程右端项 b' + (r + 1) + '"></td></tr>';
    }
    html += '</tbody></table></div>';
    el.editor.innerHTML = html;
  }

  function rawMatrixFromInputs() {
    var A = [];
    var b = [];
    for (var i = 0; i < state.n; i++) {
      A.push([]);
      for (var j = 0; j < state.n; j++) A[i].push('0');
      b.push('0');
    }
    var inputs = el.editor.querySelectorAll('.ls-cell-input');
    for (var k = 0; k < inputs.length; k++) {
      var input = inputs[k];
      var row = Number(input.getAttribute('data-row'));
      if (input.getAttribute('data-kind') === 'b') b[row] = input.value;
      else A[row][Number(input.getAttribute('data-col'))] = input.value;
    }
    return { A: A, b: b };
  }

  function markCustom() {
    if (el.example.value !== '') el.example.value = '';
    el.exampleNote.textContent = '自定义输入：可以自由修改 A、b 与迭代参数。';
  }

  function clearInputError() {
    el.inputError.textContent = '';
    el.inputError.hidden = true;
    var invalid = el.form.querySelectorAll('.is-invalid');
    for (var i = 0; i < invalid.length; i++) {
      invalid[i].classList.remove('is-invalid');
      invalid[i].removeAttribute('aria-invalid');
    }
  }

  function showInputError(message, input) {
    el.inputError.textContent = message;
    el.inputError.hidden = false;
    if (input) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      try { input.focus(); } catch (error) {}
    }
  }

  function updateAlgorithmUi() {
    var algo = Solver.algorithmById(el.algorithm.value);
    if (!algo) return;
    el.algorithmDescription.textContent = algo.description + '（' + (algo.category === 'direct' ? '直接法' : '迭代法') + '）';
    var iterationFields = el.form.querySelectorAll('.ls-iter-field');
    for (var i = 0; i < iterationFields.length; i++) iterationFields[i].hidden = !algo.needsIteration;
    var omegaFields = el.form.querySelectorAll('.ls-omega-field');
    for (var j = 0; j < omegaFields.length; j++) omegaFields[j].hidden = !algo.needsOmega;
    el.paramNote.textContent = algo.needsIteration
      ? '迭代法使用初值 x₀、相对残差容差 tol、最大迭代次数 maxIter' + (algo.needsOmega ? ' 与松弛因子 ω（需要 0 < ω < 2）。' : '；收敛判据为相对残差 ≤ tol。')
      : '直接法不需要 x₀、tol、maxIter 或 ω；这些迭代参数被忽略。主元容差倍率用于奇异 / 主元过小检测。';
  }

  function parseVector(text, n) {
    var parts = String(text || '').trim().split(/[\s,，;；]+/).filter(function (p) { return p.length > 0; });
    if (parts.length !== n) return null;
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var v = Number(parts[i]);
      if (!Number.isFinite(v)) return null;
      out.push(v);
    }
    return out;
  }

  function readMatrixNumbers() {
    clearInputError();
    var A = [];
    var b = zeros(state.n);
    for (var i = 0; i < state.n; i++) A.push(zeros(state.n));
    var inputs = el.editor.querySelectorAll('.ls-cell-input');
    for (var k = 0; k < inputs.length; k++) {
      var input = inputs[k];
      var text = input.value.trim();
      var num = text === '' ? NaN : Number(text.replace(/，/g, ','));
      var row = Number(input.getAttribute('data-row'));
      if (!Number.isFinite(num)) {
        var isB = input.getAttribute('data-kind') === 'b';
        var label = isB ? ('第 ' + (row + 1) + ' 个右端项 b' + (row + 1)) : ('第 ' + (row + 1) + ' 行第 ' + (Number(input.getAttribute('data-col')) + 1) + ' 列系数');
        showInputError(label + '不是有效数字；请输入整数、小数或科学计数法。', input);
        return null;
      }
      if (input.getAttribute('data-kind') === 'b') b[row] = num;
      else A[row][Number(input.getAttribute('data-col'))] = num;
    }
    return { A: A, b: b };
  }

  function loadCase(caseId, shouldSolve) {
    var c = caseById[String(caseId)];
    if (!c) return;
    stopPlayback();
    el.n.value = String(c.A.length);
    renderMatrixEditor(c.A, c.b);
    var options = c.options || {};
    el.tolerance.value = options.tolerance === undefined ? '1e-10' : String(options.tolerance);
    el.maxIterations.value = options.maxIterations === undefined ? '1000' : String(options.maxIterations);
    el.omega.value = options.omega === undefined ? '1.1' : String(options.omega);
    el.initialVector.value = (options.initialVector || zeros(c.A.length)).join(', ');
    el.example.value = String(c.id);
    el.exampleNote.textContent = '用例 ' + c.id + ' · ' + c.title + '：' + c.description + ' 涉及算法：' +
      c.runs.map(function (r) { return r.label; }).join('、') + '。';
    clearInputError();
    if (shouldSolve) solveCurrent();
    else invalidateTrace();
  }

  // ---------------------------------------------------------------------------
  // Trace / step rendering
  // ---------------------------------------------------------------------------

  function stopPlayback() {
    if (state.playTimer !== null) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    state.playing = false;
  }

  function playbackTick() {
    var all = state.trace && state.trace.steps ? state.trace.steps : [];
    if (!all.length || state.stepIndex >= all.length - 1) { stopPlayback(); renderStepControls(); return; }
    state.stepIndex++;
    renderStepControls();
    renderStep();
    if (state.stepIndex >= all.length - 1) { stopPlayback(); renderStepControls(); }
  }

  function schedulePlaybackTimer() {
    if (state.playTimer !== null) { clearInterval(state.playTimer); state.playTimer = null; }
    if (!state.playing) return;
    var delay = Math.max(100, Math.round(900 / state.speed));
    state.playTimer = setInterval(playbackTick, delay);
  }

  function updateSpeedHint() {
    if (!el.speedHint) return;
    var seconds = 900 / state.speed / 1000;
    el.speedHint.textContent = '当前：每步约 ' + seconds.toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + ' 秒';
  }

  function invalidateTrace() {
    stopPlayback();
    state.trace = null;
    state.lastRun = null;
    state.stepIndex = 0;
    renderStepControls();
    renderStep();
    renderResult();
  }

  function currentPrecision() {
    return state.lastRun ? state.lastRun.precision : Number(el.precision.value);
  }

  function sameValue(a, b) {
    return a === b || (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b));
  }

  function previousTable(prevStep, id, isMain) {
    if (!prevStep) return null;
    if (isMain) return prevStep.matrix && prevStep.matrix.id === id ? prevStep.matrix : null;
    var panels = prevStep.panels || [];
    for (var i = 0; i < panels.length; i++) if (panels[i].id === id) return panels[i];
    return null;
  }

  function renderTableBlock(tableSpec, prevTableSpec, precision, highlightOverride) {
    if (!tableSpec) return '';
    var highlight = highlightOverride || tableSpec.highlight || {};
    var rows = tableSpec.rows || [];
    var columns = tableSpec.columns || [];
    var prevRows = prevTableSpec && prevTableSpec.rows;
    var canDiff = !!prevRows && prevRows.length === rows.length && rows.every(function (row, ri) { return prevRows[ri] && prevRows[ri].length === row.length; });
    var html = '<div class="ls-table-block">' +
      '<p class="ls-table-label">' + esc(tableSpec.label || '') + '</p>' +
      '<div class="ls-table-scroll" tabindex="0" role="region" aria-label="' + esc((tableSpec.label || '矩阵') + '（可横向滚动）') + '">' +
      '<table class="ls-matrix-table"><thead><tr><th scope="col" class="ls-row-head">' +
      (rows.length === 1 ? '值' : '行') + '</th>';
    for (var c = 0; c < columns.length; c++) html += '<th scope="col">' + esc(columns[c]) + '</th>';
    html += '</tr></thead><tbody>';
    for (var r = 0; r < rows.length; r++) {
      var rowIsHighlighted = highlight.rows && highlight.rows.indexOf(r) >= 0;
      html += '<tr' + (rowIsHighlighted ? ' class="is-row"' : '') + '><th scope="row" class="ls-row-head">' + (rows.length === 1 ? 'x' : 'R' + (r + 1)) + '</th>';
      for (var j = 0; j < rows[r].length; j++) {
        var value = rows[r][j];
        var classes = [];
        var changed = canDiff && !sameValue(prevRows[r][j], value);
        if (changed) classes.push('is-changed');
        if (highlight.cols && highlight.cols.indexOf(j) >= 0) classes.push('is-col');
        if (rowIsHighlighted) classes.push('is-row-cell');
        if (highlight.pivot && highlight.pivot[0] === r && highlight.pivot[1] === j) classes.push('is-pivot');
        if (highlight.cells && highlight.cells.some(function (cell) { return cell[0] === r && cell[1] === j; })) classes.push('is-mark');
        html += '<td' + (classes.length ? ' class="' + classes.join(' ') + '"' : '') + '>' + esc(formatNumber(value, precision)) + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table></div></div>';
    return html;
  }

  function renderStepControls() {
    var steps = state.trace && state.trace.steps ? state.trace.steps : [];
    var length = steps.length;
    if (!length) {
      el.stepCount.textContent = state.trace ? '没有步骤' : '尚未求解';
      el.stepPhase.hidden = true;
      el.prev.disabled = true; el.next.disabled = true; el.play.disabled = true; el.reset.disabled = true;
      el.range.disabled = true; el.range.max = 1; el.range.value = 1; el.stepTotal.textContent = '';
      el.play.textContent = '播放';
      return;
    }
    if (state.stepIndex >= length) state.stepIndex = length - 1;
    if (state.stepIndex < 0) state.stepIndex = 0;
    el.stepCount.textContent = '第 ' + (state.stepIndex + 1) + ' / ' + length + ' 步';
    el.stepPhase.hidden = false;
    el.stepPhase.textContent = steps[state.stepIndex].phase;
    el.prev.disabled = state.stepIndex === 0;
    el.next.disabled = state.stepIndex === length - 1;
    el.reset.disabled = state.stepIndex === 0 && !state.playing;
    el.play.disabled = length <= 1;
    el.range.disabled = length <= 1;
    el.range.max = String(length);
    el.range.value = String(state.stepIndex + 1);
    el.stepTotal.textContent = '共 ' + length + ' 步';
    el.play.textContent = state.playing ? '暂停' : (state.stepIndex === length - 1 ? '重播' : '播放');
  }

  function renderStep() {
    var trace = state.trace;
    if (!trace) {
      el.stepView.innerHTML = '<p class="ls-empty">输入矩阵并点击“求解并生成步骤”后，这里会逐步展示主元选择、行变换、回代或迭代。</p>';
      return;
    }
    var steps = trace.steps || [];
    if (!steps.length) {
      el.stepView.innerHTML = '<p class="ls-empty">' + esc(trace.message || '没有生成步骤。') + '</p>';
      return;
    }
    var index = Math.max(0, Math.min(state.stepIndex, steps.length - 1));
    var step = steps[index];
    var prev = index > 0 ? steps[index - 1] : null;
    var precision = currentPrecision();
    var html = '<article class="ls-step-card">' +
      '<div class="ls-step-card__top"><span class="ls-phase">' + esc(step.phase) + '</span>' +
      '<span class="ls-step-counter-inline">步骤 ' + (index + 1) + ' / ' + steps.length + '</span></div>' +
      '<h3 class="ls-step-title">' + esc(step.title) + '</h3>' +
      '<p class="ls-step-description">' + esc(step.description) + '</p>';
    if (step.formula) html += '<div class="ls-formula"><span>算式</span><code>' + esc(step.formula) + '</code></div>';
    if (step.matrix) html += renderTableBlock(step.matrix, previousTable(prev, step.matrix.id, true), precision, step.highlight);
    if (step.panels && step.panels.length) {
      html += '<div class="ls-panel-grid">';
      for (var p = 0; p < step.panels.length; p++) {
        html += renderTableBlock(step.panels[p], previousTable(prev, step.panels[p].id, false), precision);
      }
      html += '</div>';
    }
    if (step.metrics && step.metrics.length) {
      html += '<ul class="ls-metrics" aria-label="本步骤的关键数值">';
      for (var m = 0; m < step.metrics.length; m++) {
        var metric = step.metrics[m];
        html += '<li><span>' + esc(metric.label) + '</span><strong>' + esc(typeof metric.value === 'number' ? formatNumber(metric.value, precision) : metric.value) + '</strong></li>';
      }
      html += '</ul>';
    }
    html += '</article>';
    el.stepView.innerHTML = html;
  }

  function answerVectorHtml(x, precision) {
    if (!x || !x.length) return '';
    var html = '<div class="ls-answer-vector" role="group" aria-label="解向量">';
    for (var i = 0; i < x.length; i++) {
      html += '<div class="ls-answer-item"><span>x<sub>' + (i + 1) + '</sub> =</span><strong>' + esc(formatNumber(x[i], precision)) + '</strong></div>';
    }
    html += '</div>';
    return html;
  }

  function renderResult() {
    var trace = state.trace;
    var run = state.lastRun;
    if (!trace) {
      el.result.innerHTML = '<p class="ls-empty">尚未求解。</p>';
      return;
    }
    var precision = currentPrecision();
    var hasVector = trace.x && trace.x.length > 0;
    var status = trace.converged ? 'success' : (hasVector ? 'warning' : 'failure');
    var badge = trace.converged ? '求解成功' : (hasVector ? '未收敛' : '求解失败');
    var html = '<div class="ls-result-card ls-result-card--' + status + '">' +
      '<div class="ls-result-card__top"><span class="ls-result-badge">' + badge + '</span>' +
      '<h3>' + esc(run ? run.algorithmName : (trace.algorithm || '')) + '</h3></div>' +
      '<p class="ls-result-message">' + esc(trace.message) + '</p>';
    if (hasVector) {
      html += answerVectorHtml(trace.x, precision);
      html += '<dl class="ls-result-stats">' +
        '<div><dt>迭代次数</dt><dd>' + trace.iterations + '</dd></div>' +
        '<div><dt>绝对残差 ‖b−Ax‖₂</dt><dd>' + esc(formatNumber(trace.residual, precision)) + '</dd></div>' +
        '<div><dt>相对残差 ‖b−Ax‖₂ / max(‖b‖₂, 1e−15)</dt><dd>' + esc(formatNumber(trace.relativeResidual, precision)) + '</dd></div>';
      if (run && run.options) {
        var isIterative = Solver.algorithmById(run.algorithm) && Solver.algorithmById(run.algorithm).needsIteration;
        if (isIterative) html += '<div><dt>收敛容差 tol</dt><dd>' + esc(formatNumber(run.options.tolerance, precision)) + '</dd></div>';
      }
      html += '</dl>';
      var residual = Solver.computeResidual(run.A, run.b, trace.x);
      html += '<div class="ls-residual-vector"><span>代回残差向量 r = b − Ax</span><code>[' +
        residual.vector.map(function (v) { return formatNumber(v, precision); }).join(', ') + ']</code></div>';
      if (trace.converged) {
        var verification = '验证通过：将 x 代回原方程，‖b−Ax‖₂ = ' + formatNumber(trace.residual, precision) +
          '，相对残差 = ' + formatNumber(trace.relativeResidual, precision) + '。';
        var algorithmMeta = run && Solver.algorithmById(run.algorithm);
        if (algorithmMeta && algorithmMeta.needsIteration) verification += ' 相对残差已不大于设定容差，满足停止判据。';
        html += '<p class="ls-verification ls-verification--pass">' + esc(verification) + '</p>';
      } else {
        html += '<p class="ls-verification ls-verification--warn">验证未通过：算法达到最大迭代次数仍未收敛。上面的 x 只是最后一次迭代结果，不能作为可靠解。</p>';
      }
    } else {
      html += '<p class="ls-verification ls-verification--fail">没有生成可用解，无法把 x 代回验证。请查看上方失败步骤或错误信息。</p>';
    }
    html += '</div>';
    el.result.innerHTML = html;
  }

  // ---------------------------------------------------------------------------
  // Solve / tests
  // ---------------------------------------------------------------------------

  function solveCurrent() {
    clearInputError();
    var parsed = readMatrixNumbers();
    if (!parsed) return;
    var algo = Solver.algorithmById(el.algorithm.value);
    if (!algo) return;
    var precision = Number(el.precision.value);
    var pivotFactor = Number(el.pivotFactor.value);
    if (!Number.isFinite(pivotFactor) || pivotFactor <= 0) {
      showInputError('主元容差倍率必须为正的有限数。', el.pivotFactor);
      return;
    }
    var options = {
      precision: precision,
      pivotFactor: pivotFactor,
      tolerance: 1e-10,
      maxIterations: 1000,
      omega: 1.1,
      initialVector: zeros(state.n)
    };
    if (algo.needsIteration) {
      var tolerance = Number(el.tolerance.value);
      if (!Number.isFinite(tolerance) || tolerance <= 0) {
        showInputError('收敛容差 tol 必须为正的有限数。', el.tolerance);
        return;
      }
      var maxIter = Number(el.maxIterations.value);
      if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 10000) {
        showInputError('最大迭代次数 maxIter 必须为 1–10000 的整数。', el.maxIterations);
        return;
      }
      var x0 = parseVector(el.initialVector.value, state.n);
      if (!x0) {
        showInputError('初值向量 x₀ 需要 ' + state.n + ' 个有限数字，用逗号或空格分隔。', el.initialVector);
        return;
      }
      options.tolerance = tolerance;
      options.maxIterations = maxIter;
      options.initialVector = x0;
      options.omega = Number(el.omega.value);
    }
    stopPlayback();
    var trace;
    try {
      trace = Solver.solveSystem(algo.id, parsed.A, parsed.b, options);
    } catch (error) {
      showInputError('求解时发生错误：' + (error && error.message ? error.message : String(error)));
      return;
    }
    state.trace = trace;
    state.lastRun = { algorithm: algo.id, algorithmName: algo.name, A: parsed.A, b: parsed.b, options: options, precision: precision };
    state.stepIndex = 0;
    renderStepControls();
    renderStep();
    renderResult();
  }

  function renderTestReport(report) {
    var html = '<div class="ls-test-table-wrap ls-table-scroll" tabindex="0" role="region" aria-label="内置校验结果（可横向滚动）">' +
      '<table class="ls-results-table"><thead><tr><th scope="col">用例</th><th scope="col">算法</th><th scope="col">预期结果</th><th scope="col">实际结果</th><th scope="col">残差</th><th scope="col">结果</th></tr></thead><tbody>';
    for (var i = 0; i < report.results.length; i++) {
      var row = report.results[i];
      html += '<tr class="' + (row.passed ? 'is-pass' : 'is-fail') + '">' +
        '<td><strong>用例 ' + row.caseId + '</strong><small>' + esc(row.caseTitle) + '</small></td>' +
        '<td>' + esc(row.algorithm) + '<small>' + esc(row.label) + '</small></td>' +
        '<td>' + esc(row.expected) + '</td>' +
        '<td>' + esc(row.actual) + '</td>' +
        '<td class="ls-num">' + esc(shortNumber(row.residual)) + '</td>' +
        '<td><span class="ls-test-badge ' + (row.passed ? 'is-pass' : 'is-fail') + '">' + (row.passed ? '通过' : '失败') + '</span>';
      if (!row.passed) {
        html += '<ul class="ls-failed-checks">';
        for (var j = 0; j < row.checks.length; j++) if (!row.checks[j].passed) html += '<li>' + esc(row.checks[j].name) + '：' + esc(row.checks[j].detail) + '</li>';
        html += '</ul>';
      }
      html += '</td></tr>';
    }
    html += '</tbody></table></div>';
    return html;
  }

  function runTests() {
    var report;
    try {
      report = Verifier.runAll(Cases);
    } catch (error) {
      el.testSummary.textContent = '测试运行出错：' + (error && error.message ? error.message : String(error));
      el.testSummary.className = 'ls-test-summary is-fail';
      return;
    }
    state.testReport = report;
    var runs = Cases.flattenRuns();
    var successCount = 0, failureCount = 0, nonConvergedCount = 0;
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].expectation.kind === 'success') successCount++;
      else if (runs[i].expectation.kind === 'failure') failureCount++;
      else if (runs[i].expectation.kind === 'not-converged') nonConvergedCount++;
    }
    el.testSummary.textContent = report.passed + ' / ' + report.total + ' 通过 · ' + report.caseCount + ' 组用例，共 ' +
      report.total + ' 次算法运行（预期成功 ' + successCount + '、预期失败 ' + failureCount + '、预期未收敛 ' + nonConvergedCount + '）。' +
      (report.allPassed ? '全部通过内置校验。' : '仍有 ' + report.failed + ' 项未通过，详见下表。');
    el.testSummary.className = 'ls-test-summary ' + (report.allPassed ? 'is-pass' : 'is-fail');
    el.testResults.innerHTML = renderTestReport(report);
  }

  // ---------------------------------------------------------------------------
  // Events / init
  // ---------------------------------------------------------------------------

  function stepTo(index, pause) {
    if (pause) stopPlayback();
    var steps = state.trace && state.trace.steps ? state.trace.steps : [];
    if (!steps.length) return;
    state.stepIndex = Math.max(0, Math.min(index, steps.length - 1));
    renderStepControls();
    renderStep();
  }

  function startPlayback() {
    var steps = state.trace && state.trace.steps ? state.trace.steps : [];
    if (steps.length <= 1) return;
    if (state.playing) {
      stopPlayback();
      renderStepControls();
      return;
    }
    if (state.stepIndex >= steps.length - 1) state.stepIndex = 0;
    state.playing = true;
    renderStepControls();
    renderStep();
    schedulePlaybackTimer();
  }

  function init() {
    el.form = $('ls-form');
    el.n = $('ls-n');
    el.example = $('ls-example');
    el.exampleNote = $('ls-example-note');
    el.editor = $('ls-matrix-editor');
    el.algorithm = $('ls-algorithm');
    el.algorithmDescription = $('ls-algorithm-description');
    el.precision = $('ls-precision');
    el.pivotFactor = $('ls-pivot-factor');
    el.tolerance = $('ls-tolerance');
    el.maxIterations = $('ls-max-iterations');
    el.omega = $('ls-omega');
    el.initialVector = $('ls-initial-vector');
    el.paramNote = $('ls-param-note');
    el.inputError = $('ls-input-error');
    el.stepCount = $('ls-step-count');
    el.stepPhase = $('ls-step-phase');
    el.stepTotal = $('ls-step-total');
    el.stepView = $('ls-step-view');
    el.result = $('ls-result');
    el.prev = $('ls-prev');
    el.next = $('ls-next');
    el.play = $('ls-play');
    el.reset = $('ls-reset');
    el.range = $('ls-step-range');
    el.speed = $('ls-speed');
    el.speedHint = $('ls-speed-hint');
    el.testSummary = $('ls-test-summary');
    el.testResults = $('ls-test-results');
    el.runTests = $('ls-run-tests');
    if (!el.form) return;

    caseList = Cases.CASES;
    for (var ci = 0; ci < caseList.length; ci++) caseById[String(caseList[ci].id)] = caseList[ci];
    fillFixedSelects();
    fillCaseSelect();
    updateAlgorithmUi();
    state.speed = Number(el.speed.value) || 1;
    updateSpeedHint();

    el.form.addEventListener('submit', function (event) { event.preventDefault(); solveCurrent(); });
    el.n.addEventListener('change', function () {
      var raw = rawMatrixFromInputs();
      var newN = Number(el.n.value);
      var A = [], b = [];
      for (var i = 0; i < newN; i++) {
        A.push([]);
        for (var j = 0; j < newN; j++) A[i].push(raw.A[i] && raw.A[i][j] !== undefined ? raw.A[i][j] : '0');
        b.push(raw.b[i] !== undefined ? raw.b[i] : '0');
      }
      renderMatrixEditor(A, b);
      el.initialVector.value = zeros(newN).join(', ');
      markCustom();
      clearInputError();
      stopPlayback();
      invalidateTrace();
    });
    el.example.addEventListener('change', function () {
      if (el.example.value) loadCase(el.example.value, true);
      else {
        el.exampleNote.textContent = '自定义输入：可以自由修改 A、b 与迭代参数。';
      }
    });
    el.algorithm.addEventListener('change', function () {
      var hadTrace = !!state.trace;
      updateAlgorithmUi();
      clearInputError();
      if (hadTrace) solveCurrent();
    });
    el.editor.addEventListener('input', function (event) {
      var input = event.target;
      if (input && input.classList) {
        input.classList.remove('is-invalid');
        input.removeAttribute('aria-invalid');
      }
      clearInputError();
      markCustom();
      if (state.trace) invalidateTrace();
    });
    el.form.addEventListener('input', function (event) {
      var id = event.target && event.target.id;
      if (id === 'ls-algorithm' || id === 'ls-example' || id === 'ls-n') return;
      if (event.target.closest && event.target.closest('#ls-matrix-editor')) return;
      clearInputError();
      if (state.trace) invalidateTrace();
    });
    el.prev.addEventListener('click', function () { stepTo(state.stepIndex - 1, true); });
    el.next.addEventListener('click', function () { stepTo(state.stepIndex + 1, true); });
    el.reset.addEventListener('click', function () { stepTo(0, true); });
    el.play.addEventListener('click', startPlayback);
    el.range.addEventListener('input', function () { stepTo(Number(el.range.value) - 1, true); });
    el.speed.addEventListener('change', function () {
      state.speed = Number(el.speed.value) || 1;
      updateSpeedHint();
      if (state.playing) schedulePlaybackTimer();
    });
    el.runTests.addEventListener('click', runTests);

    renderStepControls();
    renderStep();
    renderResult();
    // First load: show a working example immediately.
    loadCase('1', true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
