/*
 * 《打枪》本地人机对局界面（仅 DOM 渲染与交互，规则全部在 GunRules / GunController）。
 */
(function () {
  'use strict';

  var Rules = window.GunRules;
  var AI = window.GunAI;
  var Controller = window.GunController;
  var HUMAN_ID = Controller.HUMAN_ID;
  var STORAGE_KEY = 'satsuki-gun-settings-v1';
  var DEFAULT_SETTINGS = {
    botCount: 3,
    difficulty: 'normal',
    speed: false,
    modeBasis: 'initial',
    tieRankPolicy: 'competition'
  };

  var el = {};
  var ui = {
    controller: null,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    session: 0,
    timer: null,
    error: null
  };

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function loadSettings() {
    var next = Object.assign({}, DEFAULT_SETTINGS);
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (Number.isInteger(saved.botCount) && saved.botCount >= 1 && saved.botCount <= 6) next.botCount = saved.botCount;
          if (AI.DIFFICULTIES.indexOf(saved.difficulty) >= 0) next.difficulty = saved.difficulty;
          if (typeof saved.speed === 'boolean') next.speed = saved.speed;
          if (saved.modeBasis === 'initial' || saved.modeBasis === 'active') next.modeBasis = saved.modeBasis;
          if (saved.tieRankPolicy === 'competition' || saved.tieRankPolicy === 'dense') next.tieRankPolicy = saved.tieRankPolicy;
        }
      }
    } catch (error) { /* localStorage 不可用时只用默认设置 */ }
    return next;
  }

  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ui.settings)); } catch (error) { /* 忽略 */ }
  }

  function syncSettingsControls() {
    if (!el.botCount) return;
    el.botCount.value = String(ui.settings.botCount);
    el.difficulty.value = ui.settings.difficulty;
    el.setupSpeed.checked = !!ui.settings.speed;
    el.speedToggle.checked = !!ui.settings.speed;
    el.modeBasis.value = ui.settings.modeBasis;
    el.tieRank.value = ui.settings.tieRankPolicy;
  }

  function updateSettingsFromSetup() {
    var count = parseInt(el.botCount.value, 10);
    if (Number.isInteger(count) && count >= 1 && count <= 6) ui.settings.botCount = count;
    if (AI.DIFFICULTIES.indexOf(el.difficulty.value) >= 0) ui.settings.difficulty = el.difficulty.value;
    if (el.modeBasis.value === 'initial' || el.modeBasis.value === 'active') ui.settings.modeBasis = el.modeBasis.value;
    if (el.tieRank.value === 'competition' || el.tieRank.value === 'dense') ui.settings.tieRankPolicy = el.tieRank.value;
    saveSettings();
  }

  function updateSpeedSetting(checked) {
    ui.settings.speed = !!checked;
    syncSettingsControls();
    saveSettings();
    if (ui.controller) scheduleAutomation();
  }

  function clearTimer() {
    if (ui.timer !== null) {
      clearTimeout(ui.timer);
      ui.timer = null;
    }
  }

  function gameInProgress() {
    return !!(ui.controller && ui.controller.phase !== 'gameover');
  }

  function requestStartGame() {
    if (gameInProgress() && !window.confirm('当前对局进度不会保留。确定重新开始吗？')) return;
    startGame();
  }

  function requestReturnToSetup() {
    if (gameInProgress() && !window.confirm('当前对局进度不会保留。确定结束对局并返回设置吗？')) return;
    returnToSetup();
  }

  function onBeforeUnload(event) {
    if (!ui.controller || ui.controller.phase === 'gameover') return undefined;
    event.preventDefault();
    event.returnValue = '当前对局进度不会保留。刷新、关闭或离开此页后需要重新开始。';
    return event.returnValue;
  }

  function onDocumentLinkClick(event) {
    if (!ui.controller || ui.controller.phase === 'gameover') return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (!href || href.indexOf('#') === 0 || link.target === '_blank') return;
    if (!window.confirm('当前对局进度不会保留。确定离开此页吗？')) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function startGame() {
    ui.session += 1;
    clearTimer();
    closeShootDialog();
    ui.error = null;
    try {
      ui.controller = new Controller({
        botCount: ui.settings.botCount,
        difficulty: ui.settings.difficulty,
        config: {
          modeBasis: ui.settings.modeBasis,
          tieRankPolicy: ui.settings.tieRankPolicy
        },
        rng: Math.random
      });
    } catch (error) {
      ui.controller = null;
      window.alert('无法开始对局：' + (error.message || String(error)));
      return;
    }
    el.setup.hidden = true;
    el.arena.hidden = false;
    renderAll();
    scheduleAutomation();
  }

  function returnToSetup() {
    ui.session += 1;
    clearTimer();
    closeShootDialog();
    ui.controller = null;
    ui.error = null;
    el.arena.hidden = true;
    el.setup.hidden = false;
    syncSettingsControls();
    renderAll();
  }

  function delayMs() {
    return ui.settings.speed ? 260 : 900;
  }

  function scheduleAutomation() {
    clearTimer();
    if (!ui.controller) return;
    var controller = ui.controller;
    var session = ui.session;
    if (controller.phase === 'resolving') {
      ui.timer = setTimeout(function () {
        ui.timer = null;
        if (ui.session !== session || ui.controller !== controller || controller.phase !== 'resolving') return;
        try { controller.advanceResolution(); ui.error = null; } catch (error) { ui.error = error.message || String(error); }
        renderAll();
        scheduleAutomation();
      }, delayMs());
    } else if (controller.phase === 'round-end' && !controller.getHumanPlayer().alive) {
      ui.timer = setTimeout(function () {
        ui.timer = null;
        if (ui.session !== session || ui.controller !== controller || controller.phase !== 'round-end') return;
        try { controller.nextRound(); ui.error = null; } catch (error) { ui.error = error.message || String(error); }
        renderAll();
        scheduleAutomation();
      }, Math.max(delayMs(), 700));
    }
  }

  function phaseSummary() {
    var controller = ui.controller;
    if (!controller) return '';
    if (controller.phase === 'choosing') return '行动提交阶段 · 等待你选择';
    if (controller.phase === 'resolving') {
      return '公开结算阶段 · 第 ' + (controller.resolutionIndex + 1) + ' / ' + controller.resolutionSteps.length + ' 步';
    }
    if (controller.phase === 'round-end') return '本轮结算完成';
    if (controller.phase === 'gameover') return '本局结束';
    return '';
  }

  function rankText(state, player) {
    if (player.rank === null || player.rank === undefined) return '';
    var tied = state.players.filter(function (p) { return p.rank === player.rank; }).length > 1;
    return (tied ? '并列' : '') + '第 ' + player.rank + ' 名';
  }

  function revealedActions(controller) {
    if (controller.phase === 'resolving' || controller.phase === 'round-end' || controller.phase === 'gameover') {
      return controller.submittedActions;
    }
    return null;
  }

  function renderCommand() {
    var controller = ui.controller;
    var state = controller.state;
    var human = controller.getHumanPlayer();
    var html = '';
    if (ui.error) html += '<p class="gun-input-error" role="alert">' + escapeHtml(ui.error) + '</p>';

    if (controller.phase === 'choosing') {
      var others = state.players.filter(function (p) { return p.alive && !p.isHuman; });
      var first = others[0];
      var canShoot = !!(first && human.alive && human.bullets >= 1 &&
        !Rules.validateAction(state, HUMAN_ID, { type: 'shoot', shots: (function () { var s = {}; s[first.id] = 1; return s; })() }));
      var canSuper = !Rules.validateAction(state, HUMAN_ID, { type: 'defend', kind: 'super' });
      var canBomb = !Rules.validateAction(state, HUMAN_ID, { type: 'bomb' });
      html += '<p class="gun-turn-lead"><strong>你的子弹库存：' + human.bullets + ' 发。</strong> ' +
        '所有人同时秘密提交行动；提交后不能根据他人选择修改，结算时才会公开。</p>';
      html += '<div class="gun-action-list" role="group" aria-label="可用的本回合行动">';
      html += '<button type="button" class="gun-action-btn" data-gun-action="gather"><strong>攒子弹</strong>' +
        '<span>本回合不攻击也不防御；存活到回合结束时，子弹库存 +1。</span></button>';
      html += '<button type="button" class="gun-action-btn" data-gun-action="normal"><strong>普通防御</strong>' +
        '<span>不消耗子弹；挡住不超过 3 发普通子弹，不能挡 4 发，也不能挡炸弹。</span></button>';
      if (canSuper) {
        html += '<button type="button" class="gun-action-btn" data-gun-action="super"><strong>超级防御 <em>−1 发</em></strong>' +
          '<span>提交时预先声明。' + (state.mode === 'duel'
            ? '双人模式只挡恰好 4 发；1 至 3 发不能挡，也不能改用普通防御。'
            : '多人模式可挡 1 至 4 发普通子弹。') +
          '无论实际受几发，都消耗 1 发。</span></button>';
      }
      if (canShoot) {
        html += '<button type="button" class="gun-action-btn" data-gun-action="shoot"><strong>射击…</strong>' +
          '<span>可指定一个或多个存活目标，每个目标 1–4 发；总发数不能超过库存。同一对玩家双向射击按发数互相抵消。</span></button>';
      }
      if (canBomb) {
        html += '<button type="button" class="gun-action-btn" data-gun-action="bomb"><strong>投弹 <em>−5 发</em></strong>' +
          '<span>对除自己外的所有存活玩家造成范围伤害；普通防御和超级防御都不能挡。若先被普通子弹淘汰，炸弹不生效。</span></button>';
      }
      html += '</div>';
      html += '<p class="gun-command-note">每回合必须选择一个行动，不能空过。射击的每个目标至少 1 发、最多 4 发；“防御”只在本回合有效。</p>';
      el.commandBody.innerHTML = html;
      return;
    }

    if (controller.phase === 'resolving') {
      var step = controller.resolutionSteps[controller.resolutionIndex];
      html += '<p class="gun-turn-lead">所有人已提交，正在按手册顺序公开并结算。可以在顶部切换“加速”。</p>';
      html += '<div class="gun-step-card"><p class="gun-step-kicker">结算步骤 ' +
        (controller.resolutionIndex + 1) + ' / ' + controller.resolutionSteps.length + '</p>' +
        '<h3 class="gun-step-title">' + escapeHtml(step.title) + '</h3><ul class="gun-step-messages">';
      step.messages.forEach(function (message) {
        html += '<li class="gun-step-message gun-step-message--' + escapeHtml(message.kind) + '">' +
          escapeHtml(message.text) + '</li>';
      });
      html += '</ul></div>';
      el.commandBody.innerHTML = html;
      return;
    }

    if (controller.phase === 'round-end') {
      if (human.alive) {
        var survivors = state.lastRound ? state.lastRound.survivors.map(function (id) {
          return escapeHtml(Rules.getPlayer(state, id).name);
        }).join('、') : '';
        html += '<p class="gun-turn-lead"><strong>第 ' + state.round + ' 回合结算完成。</strong> 你仍存活，当前有 ' +
          human.bullets + ' 发子弹，正在等待进入下一回合。</p>';
        html += '<div class="gun-command-actions"><button type="button" class="btn btn--primary" data-gun-command="next-round">' +
          '进入第 ' + (state.round + 1) + ' 回合 →</button></div>';
        if (survivors) html += '<p class="gun-command-note">本轮存活：' + survivors + '。</p>';
      } else {
        html += '<p class="gun-turn-lead"><strong>你已出局。</strong> 机器人会按公开规则继续对局；结算与下一回合将自动进行。</p>';
      }
      el.commandBody.innerHTML = html;
      return;
    }

    if (controller.phase === 'gameover') {
      html += '<p class="gun-turn-lead"><strong>本局结束。</strong> 最终排名：</p><ol class="gun-ranking">';
      state.ranking.forEach(function (row) {
        var tied = state.ranking.filter(function (r) { return r.rank === row.rank; }).length > 1;
        html += '<li class="gun-ranking__row' + (row.rank === 1 ? ' is-first' : '') + '">' +
          '<span class="gun-ranking__rank">' + (tied ? '并列' : '') + '第 ' + row.rank + ' 名</span>' +
          '<strong>' + escapeHtml(row.name) + '</strong></li>';
      });
      html += '</ol><div class="gun-command-actions">' +
        '<button type="button" class="btn btn--primary" data-gun-command="restart">再来一局</button>' +
        '<button type="button" class="btn btn--secondary" data-gun-command="return-setup">返回设置</button>' +
        '<a class="btn btn--secondary" href="../">返回游戏介绍</a></div>';
      el.commandBody.innerHTML = html;
    }
  }

  function renderPlayers() {
    var controller = ui.controller;
    var state = controller.state;
    var reveal = revealedActions(controller);
    var html = '<div class="gun-player-list">';
    state.players.forEach(function (p) {
      var classes = 'gun-player-card' + (p.isHuman ? ' is-human' : '') + (!p.alive ? ' is-out' : '') +
        (p.rank === 1 ? ' is-winner' : '');
      var action = null;
      var actionLabel = '本回合行动';
      if (reveal && reveal[p.id]) action = Rules.actionText(reveal[p.id], state);
      else if (state.lastRound && state.lastRound.actions && state.lastRound.actions[p.id]) {
        action = Rules.actionText(state.lastRound.actions[p.id], state);
        actionLabel = '上回合行动';
      }
      var actionHtml = action ? action : '未公开';
      var lifeText = p.alive ? '1 · 存活' : '0 · 已出局';
      var rank = rankText(state, p);
      html += '<article class="' + classes + '">' +
        '<div class="gun-player-card__head"><span class="punch-avatar' + (p.isHuman ? ' punch-avatar--human' : '') +
        '" aria-hidden="true">' + (p.isHuman ? '你' : p.id.slice(1)) + '</span>' +
        '<div class="gun-player-card__name"><strong>' + escapeHtml(p.name) + '</strong><span>' +
        (p.isHuman ? '人类玩家' : '机器人') + '</span></div>' +
        (rank ? '<span class="gun-player-card__rank">' + escapeHtml(rank) + '</span>' : '') + '</div>' +
        '<div class="gun-player-card__stats">' +
        '<div class="gun-player-stat"><span>生命</span><strong>' + lifeText + '</strong></div>' +
        '<div class="gun-player-stat"><span>子弹库存</span><strong>' + p.bullets + ' 发</strong></div>' +
        '<div class="gun-player-stat"><span>可投弹</span><strong>' + (p.bullets >= 5 ? '是' : '否') + '</strong></div>' +
        '<div class="gun-player-stat gun-player-stat--action"><span>' + actionLabel + '</span><strong>' +
        escapeHtml(actionHtml) + '</strong></div>' +
        '</div></article>';
    });
    html += '</div>';
    el.playersBody.innerHTML = html;
  }

  function renderLog() {
    var logs = ui.controller.logs;
    el.log.innerHTML = logs.map(function (entry) {
      return '<li class="punch-log__item gun-log__item gun-log__item--' + escapeHtml(entry.kind) + '">' +
        '<span class="punch-log__meta">R' + entry.round + '</span>' +
        '<span class="punch-log__text">' + escapeHtml(entry.text) + '</span></li>';
    }).join('');
    el.log.scrollTop = el.log.scrollHeight;
  }

  function renderAll() {
    if (!ui.controller) {
      el.arena.hidden = true;
      el.setup.hidden = false;
      return;
    }
    el.setup.hidden = true;
    el.arena.hidden = false;
    var state = ui.controller.state;
    el.roundLabel.textContent = '第 ' + state.round + ' 回合';
    el.phaseSummary.textContent = phaseSummary();
    el.speedToggle.checked = !!ui.settings.speed;
    el.setupSpeed.checked = !!ui.settings.speed;
    renderCommand();
    renderPlayers();
    renderLog();
  }
  function submitHumanAction(action) {
    try {
      ui.controller.submitHumanAction(action);
      ui.error = null;
    } catch (error) {
      ui.error = error.message || String(error);
    }
    renderAll();
    scheduleAutomation();
  }

  function nextRound() {
    if (!ui.controller || ui.controller.phase !== 'round-end') return;
    try {
      ui.controller.nextRound();
      ui.error = null;
    } catch (error) {
      ui.error = error.message || String(error);
    }
    renderAll();
    scheduleAutomation();
  }

  // ---------------------------------------------------------------------------
  // Shooting dialog
  // ---------------------------------------------------------------------------

  function closeShootDialog() {
    if (el.shootDialog && el.shootDialog.open) el.shootDialog.close();
    else if (el.shootDialog) el.shootDialog.removeAttribute('open');
  }

  function shootInputs() {
    return Array.prototype.slice.call(el.shootOptions.querySelectorAll('[data-gun-shot-target]'));
  }

  function currentShootPlan() {
    var controller = ui.controller;
    if (!controller) return { error: '当前没有对局', plan: null, total: 0 };
    var total = 0;
    var shots = {};
    var inputs = shootInputs();
    var invalid = null;
    inputs.forEach(function (input) {
      var raw = String(input.value).trim();
      var count = raw === '' ? 0 : Number(raw);
      total += count;
      if (!Number.isInteger(count) || count < 0 || count > 4) invalid = '每个目标只能分配 0–4 发的整数';
      else if (count > 0) shots[input.getAttribute('data-gun-shot-target')] = count;
    });
    if (invalid) return { error: invalid, plan: null, total: total };
    if (!Object.keys(shots).length) return { error: '至少选择一个目标并分配 1 发子弹。', plan: null, total: total };
    var plan = { type: 'shoot', shots: shots };
    var err = Rules.validateAction(controller.state, HUMAN_ID, plan);
    return { error: err || '', plan: err ? null : plan, total: total };
  }

  function updateShootPreview() {
    if (!ui.controller) return;
    var human = ui.controller.getHumanPlayer();
    var result = currentShootPlan();
    el.shootTotal.textContent = '已分配 ' + result.total + ' / ' + human.bullets + ' 发。';
    el.shootConfirm.disabled = !!result.error;
    el.shootError.hidden = !result.error;
    el.shootError.textContent = result.error || '';
    shootInputs().forEach(function (input) {
      var value = Number(input.value);
      if (input.value !== '' && (!Number.isInteger(value) || value < 0 || value > 4)) input.classList.add('is-invalid');
      else input.classList.remove('is-invalid');
    });
  }

  function openShootDialog() {
    var controller = ui.controller;
    if (!controller || controller.phase !== 'choosing') return;
    var human = controller.getHumanPlayer();
    if (!human.alive || human.bullets < 1) return;
    var targets = controller.state.players.filter(function (p) { return p.alive && !p.isHuman; });
    if (!targets.length) return;
    var max = Math.min(4, human.bullets);
    el.shootHint.textContent = '你的库存为 ' + human.bullets + ' 发；每个目标 0–' + max +
      ' 发，至少要给一个目标分配 1 发，总发数不能超过库存。填 0 表示不射该目标。';
    el.shootOptions.innerHTML = targets.map(function (p, index) {
      return '<label class="gun-shoot-row"><span class="gun-shoot-row__name"><strong>' + escapeHtml(p.name) +
        '</strong><small>存活 · 非自己</small></span><span class="gun-shoot-row__control">' +
        '<input type="number" min="0" max="' + max + '" step="1" value="' + (index === 0 ? 1 : 0) +
        '" data-gun-shot-target="' + escapeHtml(p.id) + '" aria-label="向 ' + escapeHtml(p.name) + ' 分配几发子弹"> 发</span></label>';
    }).join('');
    updateShootPreview();
    if (typeof el.shootDialog.showModal === 'function') el.shootDialog.showModal();
    else el.shootDialog.setAttribute('open', '');
  }

  function confirmShoot() {
    var result = currentShootPlan();
    if (result.error || !result.plan) return;
    closeShootDialog();
    submitHumanAction(result.plan);
  }

  function init() {
    el.setup = $('gun-setup');
    el.arena = $('gun-arena');
    el.botCount = $('gun-bot-count');
    el.difficulty = $('gun-difficulty');
    el.modeBasis = $('gun-mode-basis');
    el.tieRank = $('gun-tie-rank');
    el.setupSpeed = $('gun-setup-speed');
    el.speedToggle = $('gun-speed-toggle');
    el.start = $('gun-start');
    el.restart = $('gun-restart');
    el.end = $('gun-end');
    el.roundLabel = $('gun-round-label');
    el.phaseSummary = $('gun-phase-summary');
    el.commandBody = $('gun-command-body');
    el.playersBody = $('gun-players-body');
    el.log = $('gun-log');
    el.shootDialog = $('gun-shoot-dialog');
    el.shootHint = $('gun-shoot-hint');
    el.shootOptions = $('gun-shoot-options');
    el.shootTotal = $('gun-shoot-total');
    el.shootError = $('gun-shoot-error');
    el.shootConfirm = $('gun-shoot-confirm');
    el.shootCancel = $('gun-shoot-cancel');
    el.shootClose = $('gun-shoot-close');

    ui.settings = loadSettings();
    syncSettingsControls();
    renderAll();

    el.start.addEventListener('click', requestStartGame);
    el.restart.addEventListener('click', requestStartGame);
    el.end.addEventListener('click', requestReturnToSetup);
    el.botCount.addEventListener('change', updateSettingsFromSetup);
    el.difficulty.addEventListener('change', updateSettingsFromSetup);
    el.modeBasis.addEventListener('change', updateSettingsFromSetup);
    el.tieRank.addEventListener('change', updateSettingsFromSetup);
    el.setupSpeed.addEventListener('change', function () { updateSpeedSetting(el.setupSpeed.checked); });
    el.speedToggle.addEventListener('change', function () { updateSpeedSetting(el.speedToggle.checked); });

    el.commandBody.addEventListener('click', function (event) {
      var button = event.target.closest('[data-gun-action], [data-gun-command]');
      if (!button || !ui.controller) return;
      var action = button.getAttribute('data-gun-action');
      var command = button.getAttribute('data-gun-command');
      if (action) {
        if (ui.controller.phase !== 'choosing') return;
        if (action === 'gather') submitHumanAction({ type: 'gather' });
        else if (action === 'normal') submitHumanAction({ type: 'defend', kind: 'normal' });
        else if (action === 'super') submitHumanAction({ type: 'defend', kind: 'super' });
        else if (action === 'bomb') submitHumanAction({ type: 'bomb' });
        else if (action === 'shoot') openShootDialog();
      } else if (command === 'next-round') nextRound();
      else if (command === 'restart') startGame();
      else if (command === 'return-setup') returnToSetup();
    });

    el.shootOptions.addEventListener('input', updateShootPreview);
    el.shootConfirm.addEventListener('click', confirmShoot);
    el.shootCancel.addEventListener('click', closeShootDialog);
    el.shootClose.addEventListener('click', closeShootDialog);
    el.shootDialog.addEventListener('click', function (event) {
      if (event.target === el.shootDialog) closeShootDialog();
    });
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onDocumentLinkClick, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
