/*
 * 《打枪》本地人机对局控制器（无 DOM、无计时器）。
 * 机器人行动在人类提交前基于公开状态生成并隐藏保存；人类提交后统一结算。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gun-rules.js'), require('./gun-ai.js'));
  else root.GunController = factory(root.GunRules, root.GunAI);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules, AI) {
  'use strict';

  var HUMAN_ID = 'p0';

  function Controller(options) {
    options = options || {};
    var botCount = options.botCount !== undefined ? options.botCount : 3;
    var difficulty = AI.normalizeDifficulty(options.difficulty || 'normal');
    this.botCount = botCount;
    this.difficulty = difficulty;
    this.rng = options.rng || Math.random;
    this.config = options.config;
    this.state = Rules.createGame({ botCount: botCount, config: options.config });
    this.phase = 'choosing';
    this.logs = [];
    this.logSeq = 0;
    this.botActions = null;
    this.resolutionSteps = [];
    this.resolutionIndex = -1;
    this._prepareRound();
    this._log('对局开始：你 + ' + botCount + ' 个机器人 · ' + this.modeLabel() + ' · ' + this.difficultyLabel() + '难度。', 'system');
    this._log('规则：所有人同时秘密提交行动，随后公开并依次结算普通子弹、防御、炸弹与排名。', 'system');
  }

  Controller.prototype.modeLabel = function () {
    return this.state.mode === 'duel' ? '双人模式' : '多人模式';
  };

  Controller.prototype.difficultyLabel = function () {
    return { easy: '简单', normal: '普通', hard: '困难' }[this.difficulty] || '普通';
  };

  Controller.prototype._log = function (text, kind) {
    this.logSeq += 1;
    this.logs.push({
      id: this.logSeq,
      round: this.state ? this.state.round : 1,
      kind: kind || 'info',
      text: text
    });
  };

  Controller.prototype._recordStepLogs = function (step) {
    if (!step) return;
    step.messages.forEach(function (message) {
      this._log(message.text, message.kind);
    }, this);
  };

  Controller.prototype._prepareRound = function () {
    var actions = {};
    var state = this.state;
    state.players.forEach(function (p) {
      if (!p.alive || p.isHuman) return;
      actions[p.id] = AI.chooseAction(state, p.id, {
        difficulty: this.difficulty,
        rng: this.rng
      });
    }, this);
    this.botActions = actions;
  };

  Controller.prototype.getHumanPlayer = function () {
    return Rules.getPlayer(this.state, HUMAN_ID);
  };

  Controller.prototype.getHumanLegalActions = function () {
    if (this.phase !== 'choosing' || !this.getHumanPlayer().alive) return [];
    return Rules.generateLegalActions(this.state, HUMAN_ID);
  };

  Controller.prototype._beginResolution = function (submissions) {
    var result = Rules.resolveRound(this.state, submissions);
    this.resolutionSteps = result.steps;
    this.resolutionIndex = 0;
    this.state = result.steps[0].state;
    this.phase = 'resolving';
    this._recordStepLogs(this.resolutionSteps[0]);
    this._syncPhaseAfterResolution();
  };

  Controller.prototype._syncPhaseAfterResolution = function () {
    if (this.phase !== 'resolving' || !this.resolutionSteps.length) return;
    if (this.resolutionIndex >= this.resolutionSteps.length - 1) {
      this.phase = this.state.status === 'gameover' ? 'gameover' : 'round-end';
    }
  };

  Controller.prototype.submitHumanAction = function (action) {
    if (this.phase !== 'choosing') throw new Error('当前不是行动提交阶段');
    var human = this.getHumanPlayer();
    if (!human.alive) throw new Error('你已经出局，不能提交行动');
    var error = Rules.validateAction(this.state, HUMAN_ID, action);
    if (error) throw new Error(error);
    var submissions = {};
    Object.keys(this.botActions).forEach(function (id) { submissions[id] = this.botActions[id]; }, this);
    submissions[HUMAN_ID] = JSON.parse(JSON.stringify(action));
    this.submittedActions = JSON.parse(JSON.stringify(submissions));
    this._beginResolution(submissions);
    return this.resolutionSteps[0];
  };

  Controller.prototype.hasMoreResolutionSteps = function () {
    return this.phase === 'resolving' && this.resolutionIndex < this.resolutionSteps.length - 1;
  };

  Controller.prototype.advanceResolution = function () {
    if (this.phase !== 'resolving') throw new Error('当前不在结算阶段');
    if (!this.hasMoreResolutionSteps()) return null;
    this.resolutionIndex += 1;
    var step = this.resolutionSteps[this.resolutionIndex];
    this.state = step.state;
    this._recordStepLogs(step);
    this._syncPhaseAfterResolution();
    return step;
  };

  Controller.prototype.nextRound = function () {
    if (this.phase !== 'round-end') throw new Error('当前不是等待进入下一回合的状态');
    this.state = Rules.beginNextRound(this.state);
    this.phase = 'choosing';
    this.resolutionSteps = [];
    this.resolutionIndex = -1;
    this.submittedActions = null;
    this._log('第 ' + this.state.round + ' 回合开始：所有人重新秘密提交行动。', 'round');
    this._prepareRound();
    var human = this.getHumanPlayer();
    if (!human.alive) {
      var submissions = {};
      Object.keys(this.botActions).forEach(function (id) { submissions[id] = this.botActions[id]; }, this);
      this.submittedActions = JSON.parse(JSON.stringify(submissions));
      this._beginResolution(submissions);
    }
  };

  Controller.HUMAN_ID = HUMAN_ID;
  return Controller;
});
