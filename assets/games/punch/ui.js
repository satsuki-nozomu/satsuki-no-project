/*
 * 《打拳》对战机界面（仅 DOM 交互与渲染，不实现规则；规则全部调用 PunchRules / PunchController）。
 */
(function () {
  'use strict';

  var Rules = window.PunchRules;
  var AI = window.PunchAI;
  var Controller = window.PunchController;
  var HUMAN_ID = Controller ? Controller.HUMAN_ID : 'p0';
  var STORAGE_KEY = 'satsuki-punch-settings-v1';
  var DEFAULT_SETTINGS = { botCount: 3, difficulty: 'normal', speed: false, hardMode: false };
  var PHASE_LABEL = {
    rps: '猜拳阶段',
    'order-rps': '排序猜拳阶段',
    direction: '选择行动方向',
    action: '行动阶段',
    'round-end': '本轮结算',
    gameover: '对局结束'
  };

  var el = {};
  var ui = {
    controller: null,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    session: 0,
    botTimer: null,
    error: null,
    dialogGroup: null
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
          if (typeof saved.hardMode === 'boolean') next.hardMode = saved.hardMode;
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
    el.hardMode.checked = !!ui.settings.hardMode;
  }

  function updateSettingsFromControls(changed) {
    if (changed === 'speed') {
      ui.settings.speed = !!(el.speedToggle.checked || el.setupSpeed.checked);
    } else if (changed === 'setup') {
      var count = parseInt(el.botCount.value, 10);
      if (Number.isInteger(count) && count >= 1 && count <= 6) ui.settings.botCount = count;
      if (AI.DIFFICULTIES.indexOf(el.difficulty.value) >= 0) ui.settings.difficulty = el.difficulty.value;
      ui.settings.hardMode = !!el.hardMode.checked;
    }
    syncSettingsControls();
    saveSettings();
  }

  function clearBotTimer() {
    if (ui.botTimer !== null) {
      clearTimeout(ui.botTimer);
      ui.botTimer = null;
    }
  }

  function closeDialog() {
    ui.dialogGroup = null;
    if (el.dialog && el.dialog.open) el.dialog.close();
  }

  function gameInProgress() {
    return !!(ui.controller && ui.controller.phase !== 'gameover');
  }

  function confirmDiscard(message) {
    if (!gameInProgress()) return true;
    return window.confirm(message);
  }

  function requestStartGame() {
    if (!confirmDiscard('当前对局进度不会保留。确定重新开始吗？')) return;
    startGame();
  }

  function requestReturnToSetup() {
    if (!confirmDiscard('当前对局进度不会保留。确定结束对局并返回设置吗？')) return;
    returnToSetup();
  }

  function onBeforeUnload(event) {
    if (!gameInProgress()) return undefined;
    event.preventDefault();
    event.returnValue = '当前对局进度不会保留。刷新、关闭或离开此页后需要重新开始。';
    return event.returnValue;
  }

  function onDocumentLinkClick(event) {
    if (!gameInProgress() || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    if (anchor.hasAttribute('download')) return;
    if (anchor.target && anchor.target !== '_self') return;
    var destination;
    try { destination = new URL(anchor.href, window.location.href); } catch (error) { return; }
    if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;
    if (window.confirm('当前对局进度不会保留。确定离开本页吗？')) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function weaponText(player) {
    if (!player || !player.alive) return '—';
    if (player.level >= 2 && player.equipped !== null && player.equipped === player.level) {
      return Rules.WEAPONS[player.level] ? Rules.WEAPONS[player.level].name : '未知武器';
    }
    return player.level >= 2 ? '未持武器（拳）' : '无（拳）';
  }

  function availableWeaponText(player) {
    if (!player) return '—';
    var weapon = Rules.WEAPONS[player.level];
    return weapon ? weapon.name : '未知武器';
  }

  function shortName(player) {
    if (player.isHuman) return '你';
    return '机' + player.id.slice(1);
  }

  function nameOf(id) {
    var p = ui.controller ? Rules.getPlayer(ui.controller.state, id) : null;
    return p ? p.name : id;
  }

  function names(ids) {
    return ids.map(nameOf).join('、');
  }

  function playerIsPending(p) {
    return !!(p.alive && p.isWinner && !p.hasActed && ui.controller.state.currentActorId !== p.id);
  }

  // ---------------------------------------------------------------------------
  // Game lifecycle
  // ---------------------------------------------------------------------------

  function startGame() {
    clearBotTimer();
    closeDialog();
    ui.session += 1;
    ui.error = null;
    updateSettingsFromControls('setup');
    try {
      ui.controller = new Controller({
        botCount: ui.settings.botCount,
        difficulty: ui.settings.difficulty,
        hardMode: ui.settings.hardMode,
        rng: Math.random
      });
    } catch (error) {
      ui.controller = null;
      ui.error = error.message || String(error);
      renderAll();
      return;
    }
    el.setup.hidden = true;
    el.arena.hidden = false;
    renderAll();
    scheduleAutomation();
    try { el.arena.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (error) { /* 忽略 */ }
  }

  function returnToSetup() {
    clearBotTimer();
    closeDialog();
    ui.session += 1;
    ui.error = null;
    ui.controller = null;
    el.arena.hidden = true;
    el.setup.hidden = false;
    renderAll();
    try { el.setup.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (error) { /* 忽略 */ }
  }

  function scheduleAutomation() {
    clearBotTimer();
    var controller = ui.controller;
    if (!controller || controller.phase !== 'action') return;
    var actor = controller.getCurrentPlayer();
    if (!actor || actor.isHuman) return;
    var session = ui.session;
    var delay = ui.settings.speed ? 260 : 900;
    ui.botTimer = setTimeout(function () {
      ui.botTimer = null;
      if (session !== ui.session || ui.controller !== controller) return;
      if (controller.phase !== 'action') return;
      var current = controller.getCurrentPlayer();
      if (!current || current.isHuman) return;
      try {
        controller.playBotAction();
        ui.error = null;
      } catch (error) {
        ui.error = error.message || String(error);
        if (window.console && console.error) console.error(error);
      }
      renderAll();
      scheduleAutomation();
    }, delay);
  }

  function canSkipCurrentTurnBotLog() {
    var controller = ui.controller;
    if (!controller || controller.phase !== 'action' || controller.state.status !== 'action') return false;
    if (controller.state.mode !== 'multi') return false;
    var botWinners = (controller.initialWinners || []).filter(function (id) { return id !== HUMAN_ID; });
    if (botWinners.length < 2) return false;
    var actor = controller.getCurrentPlayer();
    return !!(actor && !actor.isHuman);
  }

  function skipCurrentTurnBotLog() {
    var controller = ui.controller;
    if (!canSkipCurrentTurnBotLog()) return;
    clearBotTimer();
    var turnSerial = controller.state.turnSerial;
    var session = ui.session;
    try {
      var guard = 0;
      while (guard < 64) {
        guard += 1;
        if (ui.controller !== controller || ui.session !== session) break;
        if (controller.state.turnSerial !== turnSerial) break;
        if (controller.phase !== 'action' || controller.state.status !== 'action') break;
        var actor = controller.getCurrentPlayer();
        if (!actor || actor.isHuman) break;
        controller.playBotAction();
      }
      ui.error = null;
    } catch (error) {
      ui.error = error.message || String(error);
      if (window.console && console.error) console.error(error);
    }
    renderAll();
    scheduleAutomation();
  }

  function safeCall(action) {
    try {
      action();
      ui.error = null;
    } catch (error) {
      ui.error = error.message || String(error);
      if (window.console && console.error) console.error(error);
    }
    renderAll();
    scheduleAutomation();
  }

  // ---------------------------------------------------------------------------
  // Render: toolbar / command panel
  // ---------------------------------------------------------------------------

  function renderAll() {
    if (!ui.controller) {
      el.setup.hidden = false;
      el.arena.hidden = true;
      if (ui.error) {
        var errorBox = $('punch-setup-error');
        if (errorBox) errorBox.textContent = ui.error;
      }
      return;
    }
    el.setup.hidden = true;
    el.arena.hidden = false;
    var controller = ui.controller;
    var state = controller.state;
    el.turnLabel.textContent = '第 ' + state.round + ' 轮 · 第 ' + state.turn + ' 回合';
    var phaseSummary = PHASE_LABEL[controller.phase] || '';
    if (controller.phase === 'action') {
      var actor = controller.getCurrentPlayer();
      if (actor) phaseSummary += ' · 当前行动者：' + actor.name;
    }
    el.phaseSummary.textContent = phaseSummary;
    if (el.myWeapon) {
      el.myWeapon.innerHTML = '你的目前武器：<strong>' + escapeHtml(weaponText(controller.getHumanPlayer())) + '</strong>';
    }
    el.speedToggle.checked = !!ui.settings.speed;
    el.setupSpeed.checked = !!ui.settings.speed;
    renderCommand();
    renderOrder();
    renderPlayers();
    renderBoard();
    renderLog();
  }

  function gestureButton(gesture) {
    var meta = Rules.GESTURES[gesture];
    return (
      '<button type="button" class="punch-gesture punch-gesture--' + gesture + '" data-gesture="' + gesture +
      '" aria-label="出' + meta.label + '"><span class="punch-gesture__glyph" aria-hidden="true">' + meta.short +
      '</span><span class="punch-gesture__label">' + meta.label + '</span></button>'
    );
  }

  function renderRoll() {
    var controller = ui.controller;
    var roll = controller.lastRps;
    if (!roll) return '';
    var groupNames = roll.group.map(function (id) { return nameOf(id); }).join('、');
    var scopeLabel = roll.scope === 'turn' ? '全体猜拳' : '排序猜拳';
    var items = roll.gestures.map(function (entry) {
      var meta = Rules.GESTURES[entry.gesture];
      var isWinner = roll.result.winners.indexOf(entry.playerId) >= 0;
      var tag = roll.tie ? '平局' : (isWinner ? '胜者' : '败者');
      return (
        '<li class="punch-roll-item' + (roll.tie ? ' is-tie' : (isWinner ? ' is-winner' : ' is-loser')) + '">' +
        '<span class="punch-roll-item__name">' + escapeHtml(nameOf(entry.playerId)) + '</span>' +
        '<span class="punch-roll-item__gesture" aria-label="' + meta.label + '">' + meta.short + '</span>' +
        '<span class="punch-roll-item__label">' + meta.label + ' · ' + tag + '</span></li>'
      );
    }).join('');
    var resultText;
    if (roll.tie) resultText = '平局，重新猜拳（不消耗回合）。';
    else if (roll.scope === 'turn') resultText = '胜者：' + names(roll.result.winners) + '；本回合无行动资格：' + names(roll.result.losers) + '。';
    else resultText = '排序胜者组：' + names(roll.result.winners) + '，排在败者组之前。';
    return (
      '<div class="punch-roll' + (roll.tie ? ' is-tie' : '') + '">' +
      '<div class="punch-roll__head"><span class="punch-roll__label">' + (roll.scope === 'turn' ? '本轮猜拳结果' : '排序猜拳结果') +
      '</span><span class="punch-roll__scope">' + escapeHtml(scopeLabel) + ' · ' + escapeHtml(groupNames) +
      (roll.attempt > 1 ? ' · 第 ' + roll.attempt + ' 次尝试' : '') + '</span></div>' +
      '<ul class="punch-roll__list" aria-label="' + escapeHtml(scopeLabel + '出拳结果') + '">' + items + '</ul>' +
      '<p class="punch-roll__result">' + escapeHtml(resultText) + '</p></div>'
    );
  }

  function renderSummary(summary, isGameover) {
    if (!summary) return '';
    var upgrades = summary.upgrades.map(function (up) {
      var same = up.from === up.to;
      return (
        '<li class="punch-upgrade"><span class="punch-upgrade__name">' + escapeHtml(up.name) + '</span>' +
        '<span class="punch-upgrade__change">Lv.' + up.from + ' → Lv.' + up.to + (up.to === 12 ? '「金指」' : '') + '</span>' +
        '<span class="punch-upgrade__gain">' + (same ? '已封顶' : '升 ' + (up.to - up.from) + ' 级') + '</span></li>'
      );
    }).join('');
    var demotions = (summary.demotions || []).map(function (down) {
      return (
        '<li class="punch-upgrade punch-demotion"><span class="punch-upgrade__name">' + escapeHtml(down.name) + '</span>' +
        '<span class="punch-upgrade__change">Lv.' + down.from + ' → Lv.' + down.to + (down.to === 9 ? '「黑洞」' : '') + '</span>' +
        '<span class="punch-upgrade__gain">之后淘汰 ' + down.eliminatedAfter + ' 人 · 降 ' + down.drop + ' 级' +
        (down.eliminatedAfter > down.drop ? ' · 最低降至黑洞' : '') + '</span></li>'
      );
    }).join('');
    var ranking = '';
    if (isGameover) {
      ranking = '<ol class="punch-ranking" aria-label="最终名次">' + summary.ranking.map(function (row) {
        var kind = row.kind === 'gold' ? '金指优胜' : '最后一名';
        return (
          '<li class="punch-ranking__row' + (row.rank === 1 ? ' is-first' : '') + '">' +
          '<span class="punch-ranking__rank">第 ' + row.rank + ' 名</span>' +
          '<strong>' + escapeHtml(row.name) + '</strong><span>' + kind + '</span></li>'
        );
      }).join('') + '</ol>';
    }
    var gold = summary.goldWinnerId
      ? '<p class="punch-summary__gold"><span class="punch-summary__medal" aria-hidden="true">金</span>' +
        escapeHtml((Rules.getPlayer(ui.controller.state, summary.goldWinnerId) || { name: summary.survivorName }).name) +
        ' 达成金指胜利，获得第 ' + summary.newRank + ' 名，退出后续对局。</p>'
      : '';
    var nextButton = isGameover ? '' :
      '<button type="button" class="btn btn--primary punch-next-round" data-command="next-round">进入第 ' + (summary.round + 1) + ' 轮 <span aria-hidden="true">→</span></button>';
    return (
      '<div class="punch-summary">' +
      '<p class="punch-summary__eyebrow">' + (isGameover ? 'MATCH RESULT' : 'ROUND ' + summary.round + ' COMPLETE') + '</p>' +
      '<h3 class="punch-summary__title">' + (isGameover ? '本场对局结束' : '第 ' + summary.round + ' 轮结算') + '</h3>' +
      '<p class="punch-summary__survivor">本轮最后存活者：<strong>' + escapeHtml(summary.survivorName) + '</strong></p>' +
      (upgrades ? '<ul class="punch-upgrade-list" aria-label="升级结算">' + upgrades + '</ul>' : '<p class="punch-muted">本轮无人升级。</p>') +
      (demotions ? '<p class="punch-summary__demotion-note">困难模式 · 金指未获胜掉级</p>' +
        '<ul class="punch-upgrade-list punch-demotion-list" aria-label="困难模式掉级结算">' + demotions + '</ul>' : '') +
      gold + ranking +
      '<div class="punch-summary__actions">' + nextButton +
      '<button type="button" class="btn btn--secondary" data-command="restart">再来一局（相同设置）</button>' +
      '<button type="button" class="btn btn--secondary" data-command="setup">返回设置</button></div>' +
      '</div>'
    );
  }

  function renderCommand() {
    var controller = ui.controller;
    var state = controller.state;
    var phase = controller.phase;
    var html = '';
    if (ui.error) html += '<p class="punch-error" role="alert">操作未完成：' + escapeHtml(ui.error) + '</p>';

    if (phase === 'rps' || phase === 'order-rps') {
      var prompt = controller.getRpsPrompt();
      var isOrder = phase === 'order-rps';
      html +=
        '<div class="punch-command__status" role="status">' +
        '<p class="punch-command__eyebrow">' + (isOrder ? 'STEP 2 · 排序猜拳' : 'STEP 1 · 全体猜拳') + '</p>' +
        '<h3 class="punch-command__title">' + (isOrder ? '再猜一次，排出行动顺序' : '选择你的出拳') + '</h3>' +
        '<p class="punch-command__sub">' + (isOrder
          ? '你与 ' + escapeHtml(prompt ? prompt.group.filter(function (id) { return id !== HUMAN_ID; }).map(nameOf).join('、') : '其他胜者') +
            ' 继续猜拳；胜者组排在败者组之前，直到完全排出顺序。'
          : '所有本轮存活玩家同时出拳；胜者获得本回合行动资格，平局或三人循环时只重猜、不消耗回合。') +
        '</p></div>' +
        '<div class="punch-gesture-zone">' +
        '<div class="punch-zone-head"><span>猜拳区</span><small>' + (isOrder ? '排序重猜 · 第 ' + (prompt ? prompt.attempt : 1) + ' 次' : '石头 · 剪刀 · 布') + '</small></div>' +
        '<div class="punch-gesture-grid" role="group" aria-label="选择猜拳手势">' +
        gestureButton('rock') + gestureButton('scissors') + gestureButton('paper') + '</div>' +
        '</div>' + renderRoll();
    } else if (phase === 'direction') {
      var dir = controller.getPendingDirection();
      html +=
        '<div class="punch-command__status" role="status">' +
        '<p class="punch-command__eyebrow">STEP 3 · 决定方向</p>' +
        '<h3 class="punch-command__title">你是排序第一名</h3>' +
        '<p class="punch-command__sub">请选择本回合按正序还是倒序行动。正序时你先行动；倒序时你最后行动。</p></div>' +
        '<div class="punch-direction-box">' +
        '<p class="punch-direction-box__order"><span>排序结果</span>' +
        dir.orderedNames.map(function (name, index) { return '<strong>' + (index + 1) + '. ' + escapeHtml(name) + '</strong>'; }).join('<span aria-hidden="true">→</span>') +
        '</p>' +
        '<div class="punch-direction-actions">' +
        '<button type="button" class="punch-choice punch-choice--forward" data-direction="forward"><span class="punch-choice__title">正序行动</span><span class="punch-choice__sub">你先行动</span></button>' +
        '<button type="button" class="punch-choice punch-choice--reverse" data-direction="reverse"><span class="punch-choice__title">倒序行动</span><span class="punch-choice__sub">你最后行动</span></button>' +
        '</div></div>' + renderRoll();
    } else if (phase === 'action') {
      var actor = controller.getCurrentPlayer();
      var isHuman = actor && actor.isHuman;
      html +=
        '<div class="punch-command__status" role="status">' +
        '<p class="punch-command__eyebrow">' + (isHuman ? 'STEP 4 · 你的行动' : 'BOT TURN') + '</p>' +
        '<h3 class="punch-command__title">' + (isHuman ? '轮到你行动' : escapeHtml(actor ? actor.name : '机器人') + ' 正在思考<span class="punch-thinking__dots" aria-hidden="true">…</span>') + '</h3>' +
        '<p class="punch-command__sub">' + (isHuman
          ? '只列出当前合法行动。点按行动类型；有多个目标/位置时会在弹窗中选择。每次行动后本回合行动权即结束。'
          : '机器人只查看公开状态，从合法动作集合里按评估函数选择；请稍候片刻。') +
        '</p>' +
        (actor ? '<p class="punch-command__weapon">目前武器：<strong>' + escapeHtml(weaponText(actor)) + '</strong></p>' : '') +
        '</div>';
      if (isHuman) {
        var actions = controller.getHumanLegalActions();
        html += '<div class="punch-actions-zone"><div class="punch-zone-head"><span>可用行动</span><small>共 ' + actions.length + ' 个合法选项 · 只显示合法项</small></div>' +
          '<div class="punch-action-groups" role="group" aria-label="可用行动类型">' + renderActionGroups(actions) + '</div>' +
          '</div>';
      } else {
        html += '<div class="punch-thinking" aria-hidden="true"><span></span><span></span><span></span></div>';
      }
      html += renderRoll();
    } else if (phase === 'round-end' || phase === 'gameover') {
      html += renderSummary(state.roundSummary, phase === 'gameover');
    }
    el.commandBody.innerHTML = html;
  }

  function groupActions(actions) {
    var groups = [];
    var indexByKey = {};
    actions.forEach(function (action) {
      if (indexByKey[action.groupKey] === undefined) {
        indexByKey[action.groupKey] = groups.length;
        groups.push({ key: action.groupKey, label: action.groupLabel, actions: [] });
      }
      groups[indexByKey[action.groupKey]].actions.push(action);
    });
    return groups;
  }

  function renderActionGroups(actions) {
    return groupActions(actions).map(function (group) {
      var count = group.actions.length;
      var classes = 'punch-action-btn' + (group.key === 'pass' ? ' punch-action-btn--pass' : '') + (count > 1 ? ' punch-action-btn--multi' : '');
      return (
        '<button type="button" class="' + classes + '" data-action-group="' + escapeHtml(group.key) + '">' +
        '<span class="punch-action-btn__label">' + escapeHtml(group.label) + '</span>' +
        '<span class="punch-action-btn__count">' + (count > 1 ? count + ' 个合法选项' : '执行') + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function openActionDialog(groupKey) {
    var actions = ui.controller.getHumanLegalActions().filter(function (a) { return a.groupKey === groupKey; });
    if (!actions.length) return;
    if (actions.length === 1) {
      executeHumanAction(actions[0].id);
      return;
    }
    ui.dialogGroup = groupKey;
    el.dialogTitle.textContent = '选择「' + actions[0].groupLabel + '」的具体行动';
    el.dialogHint.textContent = '以下 ' + actions.length + ' 项均为当前合法动作；选择一个后，本回合行动结束。';
    el.dialogOptions.innerHTML = actions.map(function (action) {
      return (
        '<button type="button" class="punch-dialog-option" data-action-id="' + escapeHtml(action.id) + '">' +
        '<strong>' + escapeHtml(action.title) + '</strong>' +
        '<span>' + escapeHtml(action.detail) + '</span></button>'
      );
    }).join('');
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', 'open');
  }

  function executeHumanAction(actionId) {
    safeCall(function () {
      closeDialog();
      ui.controller.submitHumanAction(actionId);
    });
  }

  // ---------------------------------------------------------------------------
  // Render: order / players / board / log
  // ---------------------------------------------------------------------------

  function renderOrder() {
    var controller = ui.controller;
    var state = controller.state;
    var hint = el.orderPanel ? el.orderPanel.querySelector('.punch-panel__hint') : null;
    var html = '';
    if (controller.pendingDirection) {
      var pending = controller.getPendingDirection();
      if (hint) hint.textContent = '等待排序第一名选择方向';
      html += '<p class="punch-muted punch-order__pending">排序已排出：等待 ' + escapeHtml(pending.orderedNames[0]) + ' 选择正序或倒序。</p>';
      html += '<ol class="punch-order-list">' + pending.orderedNames.map(function (name, index) {
        return '<li class="punch-order-item is-pending"><span class="punch-order-item__num">' + (index + 1) + '</span><strong>' + escapeHtml(name) + '</strong><span class="punch-order-item__state">排序待定方向</span></li>';
      }).join('') + '</ol>';
    } else if (state.turnOrder.length && state.status !== 'awaiting-rps') {
      if (hint) hint.textContent = (state.direction === 'reverse' ? '倒序' : '正序') + ' · 先手不能淘汰尚未行动的胜者';
      html += '<ol class="punch-order-list">' + state.turnOrder.map(function (id, index) {
        var p = Rules.getPlayer(state, id);
        var status = '';
        var cls = '';
        if (!p.alive) { status = p.hasActed ? '已行动 · 已出局' : '已出局'; cls = ' is-dead'; }
        else if (state.currentActorId === id && state.status === 'action') { status = '当前行动者'; cls = ' is-current'; }
        else if (p.hasActed) { status = '已行动'; cls = ' is-done'; }
        else if (p.isWinner) { status = '待行动 · 先手保护'; cls = ' is-protected'; }
        return '<li class="punch-order-item' + cls + '"><span class="punch-order-item__num">' + (index + 1) +
          '</span><strong>' + escapeHtml(p.name) + '</strong><span class="punch-order-item__state">' + status + '</span></li>';
      }).join('') + '</ol>';
      if (state.losers && state.losers.length) {
        html += '<p class="punch-order__losers"><span>本回合无行动资格</span>' + state.losers.map(function (id) {
          var p = Rules.getPlayer(state, id);
          return '<span class="punch-order-loser' + (p.alive ? '' : ' is-dead') + '">' + escapeHtml(p.name) + '</span>';
        }).join('') + '</p>';
      }
    } else {
      if (hint) hint.textContent = '尚未确定';
      html += '<p class="punch-muted">本回合的行动顺序尚未确定。先完成猜拳。</p>';
    }
    el.orderBody.innerHTML = html;
  }

  function renderPlayers() {
    var controller = ui.controller;
    var state = controller.state;
    var html = '<div class="punch-player-list">' + state.players.map(function (p) {
      var current = state.status === 'action' && state.currentActorId === p.id;
      var classes = 'punch-player-card' + (p.isHuman ? ' is-human' : '') + (current ? ' is-current' : '') +
        (!p.alive && !p.exited ? ' is-eliminated' : '') + (p.exited ? ' is-exited' : '') +
        (playerIsPending(p) ? ' is-protected' : '');
      var weapon = weaponText(p);
      var availableWeapon = availableWeaponText(p);
      var tags = Rules.playerStatusTexts(state, p);
      if (state.status === 'gameover') {
        if (tags.length === 0) tags = ['对局结束'];
      } else {
        if (p.alive && tags.length === 0) tags = ['存活'];
        if (p.alive) tags = ['存活'].concat(tags.filter(function (t) { return t !== '存活'; }));
      }
      var pos = p.alive ? '(' + p.x + ', ' + p.y + ') · H' + p.height : '—';
      var protection = playerIsPending(p) ? '<span class="punch-player-card__flag">先手保护</span>' : '';
      var standing = p.rank !== null && p.rank !== undefined ? '<span class="punch-player-card__rank">第 ' + p.rank + ' 名</span>' : '';
      var tagsHtml = tags.map(function (t) { return '<span class="punch-tag">' + escapeHtml(t) + '</span>'; }).join('');
      return (
        '<article class="' + classes + '">' +
        '<div class="punch-player-card__head"><span class="punch-avatar' + (p.isHuman ? ' punch-avatar--human' : '') + '" aria-hidden="true">' + (p.isHuman ? '你' : p.id.slice(1)) + '</span>' +
        '<div class="punch-player-card__name"><strong>' + escapeHtml(p.name) + '</strong><span>' + (p.isHuman ? '人类玩家' : '机器人') + '</span></div>' +
        '<div class="punch-player-card__chips">' + protection + standing + '</div></div>' +
        '<div class="punch-player-card__stats">' +
        '<div class="punch-stat"><span>等级</span><strong>Lv.' + p.level + '</strong></div>' +
        '<div class="punch-stat punch-stat--available"><span>可用武器</span><strong>' + escapeHtml(availableWeapon) + '</strong></div>' +
        '<div class="punch-stat"><span>目前武器</span><strong>' + escapeHtml(weapon) + '</strong></div>' +
        '<div class="punch-stat"><span>高度 / 位置</span><strong>' + pos + '</strong></div>' +
        '<div class="punch-stat punch-stat--wide"><span>淘汰数</span><strong>本轮 ' + p.eliminationsRound + ' / 累计 ' + p.eliminationsTotal + '</strong></div>' +
        '</div>' +
        '<div class="punch-player-card__status">' + tagsHtml + '</div>' +
        '<div class="punch-level-meter" aria-hidden="true"><span style="width:' + Math.round((p.level / 12) * 100) + '%"></span></div>' +
        '</article>'
      );
    }).join('') + '</div>';
    el.playersBody.innerHTML = html;
  }

  function renderBoard() {
    var state = ui.controller.state;
    var board = state.config.board;
    var byCell = {};
    state.players.forEach(function (p) {
      if (!p.alive) return;
      var key = p.x + ',' + p.y + ',' + p.height;
      if (!byCell[key]) byCell[key] = [];
      byCell[key].push(p);
    });
    var html = '<div class="punch-layers">';
    // 低层在上、高层在下：初始的 H0 与常用低层不会被一排排空层推到后面。
    for (var h = 0; h <= board.maxHeight; h++) {
      var hereCount = 0;
      var hereGroups = [];
      var grid = '<div class="punch-corner" aria-hidden="true"></div>';
      for (var cx = 0; cx < board.cols; cx++) grid += '<span class="punch-col-label" aria-hidden="true">x=' + cx + '</span>';
      for (var y = 0; y < board.rows; y++) {
        grid += '<span class="punch-row-label" aria-hidden="true">y=' + y + '</span>';
        for (var x = 0; x < board.cols; x++) {
          var occupants = byCell[x + ',' + y + ',' + h] || [];
          hereCount += occupants.length;
          if (occupants.length) hereGroups.push({ x: x, y: y, players: occupants });
          var tokens = occupants.map(function (p) {
            var cls = 'punch-token ' + (p.isHuman ? 'punch-token--human' : 'punch-token--bot') +
              (state.currentActorId === p.id && state.status === 'action' ? ' is-current' : '') +
              (playerIsPending(p) ? ' is-protected' : '');
            return '<span class="' + cls + '" title="' + escapeHtml(p.name + ' · Lv.' + p.level + ' · H' + h + ' (' + x + ', ' + y + ')') + '">' + escapeHtml(shortName(p)) + '</span>';
          }).join('');
          var label = '(' + x + ', ' + y + ') H' + h + '：' + (occupants.length ? occupants.map(function (p) { return p.name; }).join('、') : '无人');
          grid += '<div class="punch-cell' + (occupants.length ? ' has-player' : '') + '" role="gridcell" aria-label="' + escapeHtml(label) + '">' + tokens + '</div>';
        }
      }
      var roster = hereGroups.map(function (group) {
        return '<p class="punch-layer__group">' +
          '<span class="punch-layer__group-coords">H' + h + ' · 水平位置 (' + group.x + ', ' + group.y + ')</span>' +
          '<span class="punch-layer__group-names">' + group.players.map(function (p) { return escapeHtml(p.name); }).join('、') + '</span></p>';
      }).join('');
      html += '<section class="punch-layer' + (hereCount ? '' : ' is-empty') + '" aria-label="高度层 H' + h + '">' +
        '<div class="punch-layer__head"><span class="punch-layer__height">H' + h + (h === 0 ? ' · 地面' : '') + '</span><span class="punch-layer__meta">' + (hereCount ? hereCount + ' 人 · ' + hereGroups.length + ' 处' : '无人') + '</span></div>' +
        (roster ? '<div class="punch-layer__roster" aria-label="H' + h + ' 层同格玩家">' + roster + '</div>' : '') +
        '<div class="punch-layer__grid" role="grid" aria-label="H' + h + ' 层：' + board.cols + '×' + board.rows + ' 个位置格" style="--cols:' + board.cols + '">' + grid + '</div></section>';
    }
    html += '</div>';
    el.boardBody.innerHTML = html;
  }

  function renderLog() {
    var logs = ui.controller.logs;
    if (el.logPlayback) el.logPlayback.hidden = !canSkipCurrentTurnBotLog();
    el.log.innerHTML = logs.map(function (entry) {
      return '<li class="punch-log__item punch-log__item--' + escapeHtml(entry.kind) + '">' +
        '<span class="punch-log__meta">R' + entry.round + '·T' + entry.turn + '</span>' +
        '<span class="punch-log__text">' + escapeHtml(entry.text) + '</span></li>';
    }).join('');
    el.log.scrollTop = el.log.scrollHeight;
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function onCommandClick(event) {
    var target = event.target;
    var gestureBtn = target.closest('[data-gesture]');
    if (gestureBtn) {
      var gesture = gestureBtn.getAttribute('data-gesture');
      safeCall(function () {
        if (ui.controller.phase === 'rps') ui.controller.submitRps(gesture);
        else if (ui.controller.phase === 'order-rps') ui.controller.submitOrderGesture(gesture);
      });
      return;
    }
    var directionBtn = target.closest('[data-direction]');
    if (directionBtn) {
      safeCall(function () { ui.controller.submitDirection(directionBtn.getAttribute('data-direction')); });
      return;
    }
    var groupBtn = target.closest('[data-action-group]');
    if (groupBtn) {
      try { openActionDialog(groupBtn.getAttribute('data-action-group')); }
      catch (error) { ui.error = error.message || String(error); renderAll(); }
      return;
    }
    var actionBtn = target.closest('[data-action-id]');
    if (actionBtn) {
      executeHumanAction(actionBtn.getAttribute('data-action-id'));
      return;
    }
    var commandBtn = target.closest('[data-command]');
    if (commandBtn) {
      var command = commandBtn.getAttribute('data-command');
      if (command === 'restart') { requestStartGame(); return; }
      if (command === 'setup') { requestReturnToSetup(); return; }
      if (command === 'next-round') {
        safeCall(function () { ui.controller.nextRound(); });
        return;
      }
    }
  }

  function onDialogClick(event) {
    var actionBtn = event.target.closest('[data-action-id]');
    if (actionBtn) executeHumanAction(actionBtn.getAttribute('data-action-id'));
  }

  function init() {
    el.setup = $('punch-setup');
    el.arena = $('punch-arena');
    el.botCount = $('punch-bot-count');
    el.difficulty = $('punch-difficulty');
    el.hardMode = $('punch-hard-mode');
    el.setupSpeed = $('punch-setup-speed');
    el.speedToggle = $('punch-speed-toggle');
    el.start = $('punch-start');
    el.restart = $('punch-restart');
    el.end = $('punch-end');
    el.turnLabel = $('punch-turn-label');
    el.phaseSummary = $('punch-phase-summary');
    el.myWeapon = $('punch-my-weapon');
    el.commandBody = $('punch-command-body');
    el.orderPanel = document.querySelector('.punch-order');
    el.orderBody = $('punch-order-body');
    el.playersBody = $('punch-players-body');
    el.boardBody = $('punch-board-body');
    el.log = $('punch-log');
    el.logPlayback = $('punch-log-playback');
    el.logSkip = $('punch-log-skip');
    el.dialog = $('punch-action-dialog');
    el.dialogTitle = $('punch-dialog-title');
    el.dialogHint = $('punch-dialog-hint');
    el.dialogOptions = $('punch-dialog-options');
    if (!el.setup || !el.arena) return;

    ui.settings = loadSettings();
    syncSettingsControls();

    el.start.addEventListener('click', startGame);
    el.restart.addEventListener('click', requestStartGame);
    el.end.addEventListener('click', requestReturnToSetup);
    el.botCount.addEventListener('change', function () { updateSettingsFromControls('setup'); });
    el.difficulty.addEventListener('change', function () { updateSettingsFromControls('setup'); });
    el.hardMode.addEventListener('change', function () { updateSettingsFromControls('setup'); });
    el.setupSpeed.addEventListener('change', function () {
      ui.settings.speed = !!el.setupSpeed.checked;
      syncSettingsControls();
      saveSettings();
    });
    el.speedToggle.addEventListener('change', function () {
      ui.settings.speed = !!el.speedToggle.checked;
      syncSettingsControls();
      saveSettings();
      if (ui.controller && ui.controller.phase === 'action' && ui.botTimer !== null) scheduleAutomation();
    });
    el.commandBody.addEventListener('click', onCommandClick);
    el.logSkip.addEventListener('click', skipCurrentTurnBotLog);
    el.dialogOptions.addEventListener('click', onDialogClick);
    el.dialog.addEventListener('click', function (event) {
      if (event.target === el.dialog) { closeDialog(); }
    });
    el.dialog.addEventListener('close', function () { ui.dialogGroup = null; });
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onDocumentLinkClick, true);
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
