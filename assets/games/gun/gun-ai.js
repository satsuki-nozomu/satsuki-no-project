/*
 * 《打枪》机器人 AI — 只看公开状态，不读取任何玩家本回合的秘密行动。
 *
 * easy   = 贪心评估
 * normal = 贪心 + 预期威胁 / 防守 / 抵消评估
 * hard   = 在普通评估基础上，对候选行动做 1 步同回合前瞻
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gun-rules.js'));
  else root.GunAI = factory(root.GunRules);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules) {
  'use strict';

  var DIFFICULTIES = ['easy', 'normal', 'hard'];
  var FULL_CANDIDATE_LIMIT = 180;
  var HARD_CANDIDATE_LIMIT = 48;

  function normalizeDifficulty(value) {
    return DIFFICULTIES.indexOf(value) >= 0 ? value : 'normal';
  }

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function otherAlive(state, actorId) {
    return state.players.filter(function (p) { return p.alive && p.id !== actorId; });
  }

  function targetThreat(state, target) {
    if (!target || !target.alive) return 0;
    var recent = state.lastRound && state.lastRound.actions && state.lastRound.actions[target.id];
    var aggressive = recent && (recent.type === 'shoot' || recent.type === 'bomb') ? 1 : 0;
    return Math.min(4, target.bullets) + aggressive * 1.15 + (target.bullets >= 5 ? 0.7 : 0);
  }

  function maxThreat(state, actorId) {
    var max = 0;
    otherAlive(state, actorId).forEach(function (p) {
      if (p.bullets > 0) max = Math.max(max, Math.min(4, p.bullets));
    });
    return max;
  }

  function shootCount(action) {
    var total = 0;
    Object.keys(action.shots || {}).forEach(function (id) { total += action.shots[id]; });
    return total;
  }

  /**
   * 返回可解释的分项分数。easy 只使用贪心项；normal/hard 再加入威胁、防守与抵消项。
   */
  function evaluateComponents(state, actorId, action, difficulty) {
    var actor = Rules.getPlayer(state, actorId);
    var others = otherAlive(state, actorId);
    var easy = difficulty === 'easy';
    var c = { resource: 0, kill: 0, defense: 0, ammo: 0, targetThreat: 0, aoe: 0, cancel: 0, survival: 0 };
    if (!actor || !action) return c;
    var highest = maxThreat(state, actorId);
    var armed = others.filter(function (p) { return p.bullets > 0; }).length;

    if (action.type === 'gather') {
      c.resource = 0.5 + (actor.bullets === 0 ? 0.2 : 0);
    } else if (action.type === 'defend') {
      if (action.kind === 'normal') {
        c.defense = Math.min(3, highest) * 0.28 + (highest > 0 ? 0.08 : 0);
      } else {
        c.ammo = -0.4;
        if (state.mode === 'multi') {
          c.defense = highest > 0 ? 0.3 + highest * 0.12 : 0.05;
        } else {
          c.defense = highest === 4 ? 1.2 : (highest > 0 ? -0.15 : 0.02);
        }
      }
    } else if (action.type === 'bomb') {
      c.ammo = -1.05;
      c.aoe = others.length * (easy ? 1.3 : 1.8);
      // Bombs do not defend against bullets. Publicly visible armed opponents are a
      // risk, but the exact current choices remain unknown.
      c.survival = -0.12 * Math.min(4, highest) - 0.05 * armed;
    } else if (action.type === 'shoot') {
      var total = shootCount(action);
      c.ammo = -total * (easy ? 0.22 : 0.27);
      Object.keys(action.shots).forEach(function (targetId) {
        var target = Rules.getPlayer(state, targetId);
        var count = action.shots[targetId];
        var threat = targetThreat(state, target);
        var killChance;
        if (target.bullets === 0) {
          killChance = count >= 4 ? 0.95 : 0.18 * count;
        } else {
          killChance = count >= 4 ? 0.4 : 0.1 * count;
        }
        c.kill += killChance * (2.8 + threat * 0.5);
        c.targetThreat += threat * 0.22 * (count / 4);
        c.cancel += Math.min(count, Math.min(4, target.bullets)) * (target.bullets > 0 ? 0.3 : 0);
      });
    }
    return c;
  }

  function heuristicScore(state, actorId, action, difficulty) {
    var c = evaluateComponents(state, actorId, action, difficulty);
    var score = c.resource + c.kill + c.ammo + c.aoe + c.survival;
    if (difficulty !== 'easy') score += c.defense + c.targetThreat + c.cancel;
    return score;
  }

  function candidateActions(state, actorId, difficulty) {
    var all = Rules.generateLegalActions(state, actorId);
    var limit = difficulty === 'hard' ? HARD_CANDIDATE_LIMIT : FULL_CANDIDATE_LIMIT;
    if (all.length <= limit) return all;
    var scored = all.map(function (action, index) {
      return { action: action, index: index, score: heuristicScore(state, actorId, action, difficulty) };
    });
    scored.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
    return scored.slice(0, limit).map(function (item) { return item.action; });
  }

  function outcomeValue(state, actorId) {
    var actor = Rules.getPlayer(state, actorId);
    if (!actor) return -99999;
    if (!actor.alive) return -10000;
    var value = 10000; // survive the simulated round
    if (state.status === 'gameover') value += 10000;
    value += actor.bullets * 2.2;
    otherAlive(state, actorId).forEach(function (p) {
      value -= 2.2 + targetThreat(state, p) * 0.8;
    });
    // Being alive but with enemies still armed can be corrected by the next round's
    // heuristic, but the one-step lookahead must at least strongly prefer survival.
    return value;
  }

  /**
   * 仅用公开状态预测其他玩家会做什么，不接触人类提交的秘密行动。
   * 这是硬难度前瞻里的“公开状态对手模型”，不是读取实际选择。
   */
  function predictedOpponents(state, actorId, difficulty, rng, seed) {
    var predictions = {};
    var otherIds = otherAlive(state, actorId).map(function (p) { return p.id; });
    var forecastRng = makeRng(seed);
    otherIds.forEach(function (id, index) {
      predictions[id] = chooseHeuristic(state, id, difficulty === 'hard' ? 'normal' : difficulty,
        makeRng((seed + 7919 * (index + 1)) >>> 0));
    });
    return predictions;
  }

  function lookaheadScore(state, actorId, action, difficulty, rng, seed) {
    var predicted = predictedOpponents(state, actorId, 'normal', rng, seed);
    var submissions = {};
    getAliveIdsForPrediction(state).forEach(function (id) {
      if (id === actorId) return;
      submissions[id] = predicted[id];
    });
    submissions[actorId] = action;
    var result;
    try {
      result = Rules.resolveRound(state, submissions);
    } catch (error) {
      return -99999;
    }
    return outcomeValue(result.state, actorId);
  }

  function getAliveIdsForPrediction(state) {
    return state.players.filter(function (p) { return p.alive; }).map(function (p) { return p.id; });
  }

  function chooseHeuristic(state, actorId, difficulty, rng) {
    var actions = candidateActions(state, actorId, difficulty);
    var scores = actions.map(function (action) {
      var jitter = difficulty === 'easy' ? 0.55 : 0.38;
      return heuristicScore(state, actorId, action, difficulty) + (rng() - 0.5) * jitter;
    });
    var max = Math.max.apply(null, scores);
    var ties = [];
    for (var i = 0; i < actions.length; i++) if (max - scores[i] <= 1e-9) ties.push(i);
    var pick = ties[Math.floor(rng() * ties.length) % ties.length];
    return actions[pick];
  }

  function chooseAction(state, actorId, options) {
    options = options || {};
    var difficulty = normalizeDifficulty(options.difficulty);
    var rng = options.rng || Math.random;
    if (!state || !Rules.getPlayer(state, actorId) || !Rules.getPlayer(state, actorId).alive) {
      throw new Error('不能为不存在或已出局的玩家选择行动');
    }
    if (difficulty !== 'hard') return chooseHeuristic(state, actorId, difficulty, rng);

    // A hard bot uses one-step lookahead over a legal shortlist. Its predictions
    // for all other players are derived from public state only.
    var actions = candidateActions(state, actorId, difficulty);
    var seed = (((state.round * 2654435761) ^ (actorId.charCodeAt(1) * 40503)) >>> 0);
    var scored = actions.map(function (action, index) {
      return {
        action: action,
        index: index,
        score: lookaheadScore(state, actorId, action, difficulty, rng, seed) +
          heuristicScore(state, actorId, action, 'normal') * 0.001 + (rng() - 0.5) * 0.08
      };
    });
    var max = Math.max.apply(null, scored.map(function (s) { return s.score; }));
    var ties = scored.filter(function (s) { return max - s.score <= 1e-9; });
    return ties[Math.floor(rng() * ties.length) % ties.length].action;
  }

  function scoreActions(state, actorId, options) {
    options = options || {};
    var difficulty = normalizeDifficulty(options.difficulty);
    return candidateActions(state, actorId, difficulty).map(function (action) {
      return {
        action: action,
        score: heuristicScore(state, actorId, action, difficulty),
        components: evaluateComponents(state, actorId, action, difficulty)
      };
    });
  }

  return {
    VERSION: '1.0.0',
    DIFFICULTIES: DIFFICULTIES,
    normalizeDifficulty: normalizeDifficulty,
    evaluateComponents: evaluateComponents,
    heuristicScore: heuristicScore,
    chooseAction: chooseAction,
    scoreActions: scoreActions
  };
});
