/*
 * 《打拳》本地人机对局控制器（无 DOM、无计时器）。
 *
 * 它负责把规则引擎串成阶段机：
 *   回合开始 → 全体猜拳（平局重猜）→ 胜者排序猜拳 → 排序第一名选正/倒序
 *   → 胜者依次行动（人类点击 / 机器人由 AI 选择）→ 只剩一人 → 结算升级 → 下一轮。
 *
 * 机器人猜拳手势在人类提交前就由独立随机数生成并私存在 pendingRps 中，绝不由人类选择影响。
 * 界面层只读取 getters/state，不把 pendingRps 中的机器人秘密手势渲染出来。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules.js'), require('./ai.js'));
  } else {
    root.PunchController = factory(root.PunchRules, root.PunchAI);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules, AI) {
  'use strict';

  var HUMAN_ID = 'p0';
  var MAX_RPS_ATTEMPTS = 100000;

  function Controller(options) {
    options = options || {};
    var botCount = options.botCount !== undefined ? options.botCount : (options.bots !== undefined ? options.bots : 3);
    var difficulty = options.difficulty || 'normal';
    if (AI.DIFFICULTIES.indexOf(difficulty) < 0) throw new Error('未知的机器人难度：' + difficulty);
    this.botCount = botCount;
    this.difficulty = difficulty;
    this.rng = options.rng || Math.random;
    var config = Object.assign({}, options.config || {});
    if (options.hardMode !== undefined) config.hardMode = !!options.hardMode;
    this.hardMode = !!config.hardMode;
    this.config = config;
    this.state = Rules.createGame({ botCount: botCount, config: config });
    this.phase = 'rps';
    this.logs = [];
    this.logSeq = 0;
    this.lastRps = null;
    this.pendingRps = null;
    this.pendingDirection = null;
    this.initialWinners = [];
    this.initialLosers = [];
    this.orderResult = [];
    this.orderStack = [];
    this.rpsAttempt = 0;
    this._log('对局开始：你 + ' + botCount + ' 个机器人 · ' + this.difficultyLabel(difficulty) + '难度 · ' + (this.hardMode ? '困难模式' : '标准模式') + '。', 'system');
    this._log('规则：猜拳决定行动资格，十二级武器与三维走位；先达到金指并淘汰所有其他玩家者获胜退出。' +
      (this.hardMode ? '困难模式：金指玩家若本轮未获胜，将按本轮在自己之后被淘汰的玩家数掉级，最低为 Lv.9「黑洞」。' : ''), 'system');
    this._beginRpsForTurn();
  }

  Controller.prototype.difficultyLabel = function (difficulty) {
    return { easy: '简单', normal: '普通', hard: '困难' }[difficulty || this.difficulty] || '普通';
  };

  Controller.prototype._log = function (text, kind) {
    this.logSeq += 1;
    this.logs.push({
      id: this.logSeq,
      round: this.state ? this.state.round : 1,
      turn: this.state ? this.state.turn : 1,
      kind: kind || 'info',
      text: text
    });
  };

  Controller.prototype._name = function (playerId) {
    var player = Rules.getPlayer(this.state, playerId);
    return player ? player.name : playerId;
  };

  Controller.prototype._names = function (ids) {
    var self = this;
    return ids.map(function (id) { return self._name(id); }).join('、');
  };

  Controller.prototype._gestureLabel = function (gesture) {
    return Rules.GESTURES[gesture] ? Rules.GESTURES[gesture].label : gesture;
  };

  Controller.prototype._rollBotGestures = function (group) {
    var result = {};
    var self = this;
    group.forEach(function (id) {
      if (id === HUMAN_ID) return;
      // 独立均匀随机；函数签名里只有 rng，没有人类本轮手势。
      result[id] = AI.chooseGesture(self.rng);
    });
    return result;
  };

  Controller.prototype._gesturesFor = function (group, humanGesture, botGestures) {
    var entries = [];
    var self = this;
    group.forEach(function (id) {
      var gesture = id === HUMAN_ID ? humanGesture : botGestures[id];
      if (!gesture) throw new Error('缺少猜拳手势：' + id);
      entries.push({ playerId: id, gesture: gesture });
    });
    return entries;
  };

  Controller.prototype._rollText = function (entries) {
    var self = this;
    return entries.map(function (entry) {
      return self._name(entry.playerId) + ' 出' + self._gestureLabel(entry.gesture);
    }).join('，');
  };

  Controller.prototype._storeRoll = function (scope, group, entries, result, attempt, auto) {
    this.lastRps = {
      scope: scope,
      group: group.slice(),
      gestures: entries.map(function (e) { return { playerId: e.playerId, gesture: e.gesture }; }),
      result: {
        tie: result.tie,
        winners: result.winners.slice(),
        losers: result.losers.slice(),
        winningGesture: result.winningGesture,
        losingGesture: result.losingGesture
      },
      tie: result.tie,
      attempt: attempt,
      auto: !!auto
    };
  };

  Controller.prototype._beginRpsForTurn = function () {
    var state = this.state;
    var aliveIds = Rules.getAliveIds(state);
    this.pendingDirection = null;
    this.pendingRps = null;
    this.lastRps = null;
    this.initialWinners = [];
    this.initialLosers = [];
    this.orderResult = [];
    this.orderStack = [];
    this.rpsAttempt = 0;

    if (aliveIds.indexOf(HUMAN_ID) >= 0) {
      this.phase = 'rps';
      this.rpsAttempt = 1;
      this.pendingRps = {
        kind: 'turn',
        group: aliveIds.slice(),
        botGestures: this._rollBotGestures(aliveIds),
        attempt: 1
      };
      this._log('第 ' + state.round + ' 轮 · 第 ' + state.turn + ' 回合开始：全体存活玩家猜拳，等待你选择。', 'turn');
      return;
    }

    // 人类已在本轮出局：全体猜拳与排序全部由机器人在公开状态上自动完成。
    this._log('第 ' + state.round + ' 轮 · 第 ' + state.turn + ' 回合开始：你已在本轮出局，机器人们继续猜拳。', 'turn');
    var attempts = 0;
    var entries = [];
    var result = null;
    while (attempts < MAX_RPS_ATTEMPTS) {
      attempts += 1;
      var bots = this._rollBotGestures(aliveIds);
      entries = this._gesturesFor(aliveIds, null, bots);
      result = Rules.resolveRps(entries);
      if (!result.tie) break;
    }
    if (!result || result.tie) throw new Error('猜拳在最大重试次数内没有结果');
    this._storeRoll('turn', aliveIds, entries, result, attempts, true);
    this._log('机器人们猜拳' + (attempts > 1 ? '（重猜 ' + (attempts - 1) + ' 次后）' : '') + '：' + this._rollText(entries) + ' → 胜者：' + this._names(result.winners) + '；本回合不能行动：' + this._names(result.losers) + '。', 'rps');
    this._afterInitialRps(result.winners, result.losers);
  };

  Controller.prototype.submitRps = function (gesture) {
    if (this.phase !== 'rps' || !this.pendingRps || this.pendingRps.kind !== 'turn') {
      throw new Error('当前不在全体猜拳阶段');
    }
    if (!Rules.GESTURES[gesture]) throw new Error('无效的猜拳手势');
    if (this.pendingRps.group.indexOf(HUMAN_ID) < 0) throw new Error('你不在本次猜拳中');
    var pending = this.pendingRps;
    var entries = this._gesturesFor(pending.group, gesture, pending.botGestures);
    var result = Rules.resolveRps(entries);
    this._storeRoll('turn', pending.group, entries, result, pending.attempt, false);
    if (result.tie) {
      this._log('全体猜拳：' + this._rollText(entries) + ' → 平局，重猜（不消耗回合）。', 'rps');
      pending.attempt += 1;
      pending.botGestures = this._rollBotGestures(pending.group);
      this.rpsAttempt = pending.attempt;
      return { tie: true, result: result };
    }
    this._log('全体猜拳：' + this._rollText(entries) + ' → 胜者：' + this._names(result.winners) + '；本回合不能行动：' + this._names(result.losers) + '。', 'rps');
    this.pendingRps = null;
    this.rpsAttempt = 0;
    this._afterInitialRps(result.winners, result.losers);
    return { tie: false, result: result };
  };

  Controller.prototype.submitOrderGesture = function (gesture) {
    if (this.phase !== 'order-rps' || !this.pendingRps || this.pendingRps.kind !== 'order') {
      throw new Error('当前不在排序猜拳阶段');
    }
    if (!Rules.GESTURES[gesture]) throw new Error('无效的猜拳手势');
    var pending = this.pendingRps;
    var entries = this._gesturesFor(pending.group, gesture, pending.botGestures);
    var result = Rules.resolveRps(entries);
    this._storeRoll('order', pending.group, entries, result, pending.attempt, false);
    var roll = this._rollText(entries) + ' → ';
    if (result.tie) {
      this._log('行动排序猜拳（' + this._names(pending.group) + '）：' + roll + '平局，重猜。', 'order');
      pending.attempt += 1;
      pending.botGestures = this._rollBotGestures(pending.group);
      return { tie: true, result: result };
    }
    this._log('行动排序猜拳（' + this._names(pending.group) + '）：' + roll + '胜者组 ' + this._names(result.winners) + ' 排在前面。', 'order');
    this.pendingRps = null;
    // 栈式递归：先排胜者组内部，再排败者组内部，最后拼接；保证完整顺序。
    this.orderStack.push(result.losers.slice());
    this.orderStack.push(result.winners.slice());
    this._continueOrdering();
    return { tie: false, result: result };
  };

  Controller.prototype._afterInitialRps = function (winners, losers) {
    this.initialWinners = winners.slice();
    this.initialLosers = losers.slice();
    this.orderResult = [];
    this.orderStack = [winners.slice()];
    this._continueOrdering();
  };

  Controller.prototype._continueOrdering = function () {
    var guard = 0;
    while (true) {
      guard += 1;
      if (guard > 100000) throw new Error('排序猜拳循环超过上限');
      if (!this.orderStack.length) {
        this.pendingRps = null;
        this._decideDirection(this.orderResult.slice());
        return;
      }
      var group = this.orderStack.pop();
      if (!group || !group.length) continue;
      if (group.length === 1) {
        this.orderResult.push(group[0]);
        continue;
      }
      if (group.indexOf(HUMAN_ID) >= 0) {
        this.phase = 'order-rps';
        this.pendingRps = {
          kind: 'order',
          group: group.slice(),
          botGestures: this._rollBotGestures(group),
          attempt: 1
        };
        return;
      }
      // 不含人类的排序小组自动进行；重猜只在内部循环，不打断界面。
      var attempts = 0;
      var entries = [];
      var result = null;
      while (attempts < MAX_RPS_ATTEMPTS) {
        attempts += 1;
        var bots = this._rollBotGestures(group);
        entries = this._gesturesFor(group, null, bots);
        result = Rules.resolveRps(entries);
        if (!result.tie) break;
      }
      if (!result || result.tie) throw new Error('排序猜拳在最大重试次数内没有结果');
      this._storeRoll('order', group, entries, result, attempts, true);
      this._log('行动排序猜拳（' + this._names(group) + '）：' + this._rollText(entries) + ' → 胜者组 ' + this._names(result.winners) + ' 排在前面。', 'order');
      this.orderStack.push(result.losers.slice());
      this.orderStack.push(result.winners.slice());
    }
  };

  Controller.prototype._decideDirection = function (orderedWinners) {
    if (orderedWinners.length <= 1) {
      this._commitOrder('forward');
      return;
    }
    var headId = orderedWinners[0];
    if (headId === HUMAN_ID) {
      this.pendingDirection = { orderedWinners: orderedWinners.slice(), headId: headId };
      this.phase = 'direction';
      return;
    }
    var direction = AI.chooseDirection(this.state, this.initialWinners, orderedWinners, {
      difficulty: this.difficulty,
      rng: this.rng
    });
    this._log(this._name(headId) + ' 是排序第一名，选择按' + (direction === 'forward' ? '正序' : '倒序') + '行动。', 'order');
    this._commitOrder(direction);
  };

  Controller.prototype.submitDirection = function (direction) {
    if (this.phase !== 'direction' || !this.pendingDirection) throw new Error('当前不在选择行动方向的阶段');
    if (direction !== 'forward' && direction !== 'reverse') throw new Error('方向只能是正序或倒序');
    this._log('你 是排序第一名，选择按' + (direction === 'forward' ? '正序' : '倒序') + '行动。', 'order');
    this.pendingDirection = null;
    this._commitOrder(direction);
  };

  Controller.prototype._commitOrder = function (direction) {
    this.state = Rules.commitActionOrder(this.state, {
      winners: this.initialWinners,
      orderedWinners: this.orderResult,
      direction: direction
    });
    this.pendingDirection = null;
    this.pendingRps = null;
    this.phase = 'action';
    var orderNames = this.state.turnOrder.map(function (id) { return Rules.getPlayer(this.state, id).name; }, this).join(' → ');
    this._log('行动顺序（' + (direction === 'forward' ? '正序' : '倒序') + '）：' + orderNames + '。', 'order');
  };

  Controller.prototype.getRpsPrompt = function () {
    if (!this.pendingRps) return null;
    var pending = this.pendingRps;
    return {
      scope: pending.kind,
      group: pending.group.slice(),
      groupNames: pending.group.map(function (id) { return this._name(id); }, this),
      attempt: pending.attempt,
      message: pending.kind === 'turn'
        ? '全体存活玩家同时猜拳；胜者获得本回合行动资格。'
        : '胜者之间继续猜拳，排出行动顺序；排序第一名选择正序或倒序。'
    };
  };

  Controller.prototype.getPendingDirection = function () {
    if (!this.pendingDirection) return null;
    return {
      orderedWinners: this.pendingDirection.orderedWinners.slice(),
      orderedNames: this.pendingDirection.orderedWinners.map(function (id) { return this._name(id); }, this)
    };
  };

  Controller.prototype.getHumanLegalActions = function () {
    if (this.phase !== 'action' || this.state.status !== 'action' || this.state.currentActorId !== HUMAN_ID) return [];
    return Rules.generateLegalActions(this.state, HUMAN_ID);
  };

  Controller.prototype.submitHumanAction = function (actionId) {
    if (this.phase !== 'action' || this.state.status !== 'action') throw new Error('当前不在行动阶段');
    if (this.state.currentActorId !== HUMAN_ID) throw new Error('现在不是你行动');
    return this._applyAction(actionId);
  };

  Controller.prototype.playBotAction = function () {
    if (this.phase !== 'action' || this.state.status !== 'action') throw new Error('当前不在行动阶段');
    if (this.state.currentActorId === HUMAN_ID) throw new Error('现在轮到人类玩家，不能由机器人代行动');
    var action = AI.chooseAction(this.state, { difficulty: this.difficulty, rng: this.rng });
    return this._applyAction(action);
  };

  Controller.prototype._applyAction = function (actionOrId) {
    var before = this.state;
    var actorId = before.currentActorId;
    var result = Rules.applyAction(before, actionOrId);
    this.state = result.state;
    var action = result.action;
    this._log(action.log + '。', 'action');
    result.events.forEach(function (event) {
      if (event.type === 'eliminated') {
        this._log(event.targetName + ' 被' + event.weaponName + '淘汰。', 'eliminated');
      } else if (event.type === 'gold-debuff-broken') {
        this._log(event.ownerName + ' 的金指 debuff 链被打断，需重新施加。', 'gold');
      }
    }, this);

    if (this.state.status === 'round-end' || this.state.status === 'gameover') {
      this.phase = this.state.status === 'gameover' ? 'gameover' : 'round-end';
      this.pendingRps = null;
      this.pendingDirection = null;
      this._logRoundSummary(this.state.roundSummary);
    } else if (this.state.status === 'turn-complete') {
      this.state = Rules.nextTurn(this.state);
      this._beginRpsForTurn();
    } else if (this.state.status === 'action') {
      this.phase = 'action';
    } else {
      throw new Error('规则引擎返回了控制器不认识的阶段：' + this.state.status);
    }
    return {
      action: action,
      events: result.events,
      actorId: actorId,
      roundSummary: this.state.roundSummary,
      phase: this.phase
    };
  };

  Controller.prototype._logRoundSummary = function (summary) {
    if (!summary) return;
    this._log('第 ' + summary.round + ' 轮结束：' + summary.survivorName + ' 是本轮最后的存活者。', 'round');
    var self = this;
    if (!summary.upgrades.length) {
      this._log('本轮无人升级。', 'round');
    } else {
      summary.upgrades.forEach(function (up) {
        if (summary.isDualRound && up.playerId === summary.survivorId) {
          self._log(up.name + ' 作为本轮胜者升级：Lv.' + up.from + ' → Lv.' + up.to + (up.to === 12 ? '「金指」' : '') + '。', 'round');
        } else if (up.to === up.from) {
          self._log(up.name + ' 本轮淘汰 ' + up.gain + ' 人，但已达到 Lv.12「金指」封顶。', 'round');
        } else {
          self._log(up.name + ' 本轮淘汰 ' + up.gain + ' 人，升级：Lv.' + up.from + ' → Lv.' + up.to + (up.to === 12 ? '「金指」' : '') + (up.capped ? '（封顶）' : '') + '。', 'round');
        }
      });
    }
    if (summary.demotions && summary.demotions.length) {
      summary.demotions.forEach(function (down) {
        self._log(down.name + ' 困难模式掉级：本轮在自己之后被淘汰 ' + down.eliminatedAfter + ' 人，Lv.' + down.from + ' → Lv.' + down.to + (down.to === 9 ? '「黑洞」' : '') + '。', 'round');
      });
    }
    if (summary.goldWinnerId) {
      var winner = summary.upgrades.filter(function (u) { return u.playerId === summary.goldWinnerId; })[0];
      void winner;
      var goldPlayer = Rules.getPlayer(this.state, summary.goldWinnerId);
      this._log((goldPlayer ? goldPlayer.name : summary.survivorName) + ' 达成金指胜利，获得第 ' + summary.newRank + ' 名，退出后续对局。', 'gold');
    }
    if (summary.matchOver) {
      var ranking = summary.ranking.map(function (r) {
        return '第 ' + r.rank + ' 名 ' + r.name;
      }).join('；');
      this._log('对局结束。最终名次：' + ranking + '。', 'round');
    }
  };

  Controller.prototype.nextRound = function () {
    if (this.phase !== 'round-end' || this.state.status !== 'round-end') {
      throw new Error('当前不是等待进入下一轮的状态');
    }
    this.state = Rules.beginNextRound(this.state);
    this._log('第 ' + this.state.round + ' 轮开始：普通出局者重新参加并保留等级；默认重置位置、状态与武器进度。', 'round');
    this._beginRpsForTurn();
  };

  Controller.prototype.getCurrentPlayer = function () {
    return this.state.currentActorId ? Rules.getPlayer(this.state, this.state.currentActorId) : null;
  };

  Controller.prototype.getHumanPlayer = function () {
    return Rules.getPlayer(this.state, HUMAN_ID);
  };

  Controller.HUMAN_ID = HUMAN_ID;
  return Controller;
});
