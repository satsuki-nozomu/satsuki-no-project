/*
 * 《打拳》机器人 AI
 *
 * 两层：
 *   1. 猜拳层：chooseGesture(rng) 对石头/剪刀/布均匀随机；不接收任何人类本轮选择。
 *   2. 行动层：只从 PunchRules.generateLegalActions 的合法集合中选动作，用评估函数选最高分，同分随机。
 *
 * 难度：easy = 贪心；normal = 贪心 + 威胁/防守评估；hard = normal + 1 步对手最优回应前瞻。
 * 纯函数模块，不依赖 DOM；浏览器挂 window.PunchAI，Node 可 require。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules.js'));
  } else {
    root.PunchAI = factory(root.PunchRules);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules) {
  'use strict';

  var EPS = 1e-6;
  var KILL_WEIGHT = 150;
  var DEAD_WEIGHT = 6000;
  var DANGER_WEIGHT = 850;
  var WEAPON_HOLD_BONUS = 30;
  var DIFFICULTIES = ['easy', 'normal', 'hard'];

  function rngValue(rng) {
    var value = Number((rng || Math.random)());
    if (!isFinite(value)) return 0.5;
    return Math.max(0, Math.min(0.999999999, value));
  }

  function randomIndex(length, rng) {
    return Math.floor(rngValue(rng) * length);
  }

  /** 猜拳层：均匀随机，绝不读取人类选择或任何对局状态。 */
  function chooseGesture(rng) {
    return Rules.GESTURE_IDS[randomIndex(Rules.GESTURE_IDS.length, rng)];
  }

  function normalizeDifficulty(difficulty) {
    return DIFFICULTIES.indexOf(difficulty) >= 0 ? difficulty : 'normal';
  }

  function alive(player) {
    return !!(player && player.alive && !player.exited);
  }

  function getWeaponLevel(player) {
    if (!player || !player.alive || player.exited) return 0;
    return player.equipped === player.level ? player.level : 1;
  }

  function aimedAlive(state, player) {
    var id = player.weaponState && player.weaponState.aimTargetId;
    if (!id) return null;
    var target = Rules.getPlayer(state, id);
    return target && target.alive ? target : null;
  }

  /** 当前武器流程已经推进到什么程度（用于评估“推进致死流程 / 创造攻击条件”）。 */
  function progressValue(state, player) {
    if (!alive(player) || player.equipped !== player.level || player.level < 2) return 0;
    var ws = player.weaponState || {};
    var aimed = aimedAlive(state, player);
    switch (player.level) {
      case 2:
        return 0; // 小刀的进度在目标是否已被抹
      case 4:
        return (ws.loaded ? 12 : 0) + (ws.chambered ? 14 : 0) + (ws.chambered && aimed ? 18 : 0);
      case 5:
        return (ws.loaded ? 14 : 0) + (ws.chambered ? 16 : 0) + (ws.chambered && aimed ? 22 : 0);
      case 6:
        return ws.charged ? 28 : 0;
      case 7:
        return (ws.loaded ? 14 : 0) + (ws.loaded && aimed ? 24 : 0);
      case 8: {
        var v8 = ws.loaded ? 18 : 0;
        if (ws.loaded) {
          var canShoot = state.players.some(function (t) {
            return t.alive && t.id !== player.id && Rules.sameHorizontal(player, t) && player.height >= t.height + 1;
          });
          if (canShoot) v8 += 14;
        }
        return v8;
      }
      case 10: {
        var v10 = ws.dispersed ? 30 : 0;
        if (ws.dispersed) {
          var close = state.players.some(function (t) { return t.alive && t.id !== player.id && Rules.sameCell(player, t); });
          if (close) v10 += 18;
        }
        return v10;
      }
      case 11:
        return aimed ? 24 : 0;
      case 12:
        // 金指是胜利武器：不要为了拳的近距离加成而忽略它。轮末默认重置为空手，
        // 所以下一轮开始时“重新拿起金指”也必须有足够价值，否则满级多人局永远没人再碰金指。
        return 26 + (player.goldDebuff ? 30 : 0);
      default:
        return 0;
    }
  }

  function ownStatusPenalty(player) {
    var value = 0;
    // 这些状态本身不阻止行动（手册 5.2）。保持适度的自保权重：轻微状态优先继续进攻，
    // 否则多人局里人人立刻自愈会让致死流程永远走不完。被打傻再恢复为打晕仍然更划算。
    if (player.fistState === 'stunned') value += 6;
    else if (player.fistState === 'dazed') value += 26;
    if (player.slashed) value += 12;
    return value;
  }

  /**
   * 对手处于哪条致死路径的哪一步。由任意玩家接力推进，所以对所有人都是正面“可收割”价值。
   */
  function targetProgressValue(state, player) {
    var value = 0;
    state.players.forEach(function (target) {
      if (!target.alive || target.id === player.id) return;
      if (target.fistState === 'stunned') value += 12;
      else if (target.fistState === 'dazed') value += 28;
      if (target.slashed) value += 22;
    });
    return value;
  }

  function positioningValue(state, player) {
    if (!alive(player)) return 0;
    var value = 0;
    var level = getWeaponLevel(player);
    var closeRange = [1, 2, 3, 4, 5, 6, 9, 10].indexOf(level) >= 0;
    state.players.forEach(function (target) {
      if (!target.alive || target.id === player.id) return;
      // 近程武器要能出手，先得和对手同格。没有这一点，初期的机器人只会随机散步。
      if (closeRange && Rules.sameCell(player, target)) value += 1.6;
      if ((level === 8 || level === 11) && player.height >= target.height + 1) value += 1.5;
      if ((level === 8 || level === 11) && Rules.sameHorizontal(player, target) && player.height >= target.height + 1) value += 1.0;
    });
    return value;
  }

  /**
   * 对手的公开威胁，用于“选择先淘汰/压制谁”。
   * 不读取任何未公开的猜拳手势或未来选择。
   */
  function threatScore(state, player) {
    if (!player || !player.alive || player.exited) return 0;
    var score = player.level * 2.2;
    score += Math.min(5, player.eliminationsRound || 0) * 8;
    if (player.level === 12) score += 16;
    if (player.isWinner && !player.hasActed) score += 8;
    if (player.equipped === player.level) score += progressValue(state, player) * 0.16;
    return score;
  }

  /**
   * 某玩家此刻能否用一次合法致死动作淘汰目标（忽略“是否轮到该玩家”；
   * 但仍尊重当前先手保护与其他空间/武器条件）。用于威胁评估与防守判断。
   */
  function canKillNow(state, attacker, target) {
    if (!attacker || !target || !attacker.alive || !target.alive || attacker.id === target.id) return false;
    if (Rules.isProtectedFromLethal(state, target)) return false;
    var level = getWeaponLevel(attacker);
    var ws = attacker.weaponState || {};
    switch (level) {
      case 1:
        return target.fistState === 'dazed' && Rules.sameCell(attacker, target);
      case 2:
        return target.slashed && Rules.sameCell(attacker, target);
      case 3:
        return Rules.sameCell(attacker, target);
      case 4:
        return !!ws.chambered && ws.aimTargetId === target.id && Rules.sameCell(attacker, target);
      case 5:
        return !!ws.chambered && ws.aimTargetId === target.id;
      case 6:
        return !!ws.charged && Rules.sameCell(attacker, target);
      case 7:
        return !!ws.loaded && ws.aimTargetId === target.id;
      case 8:
        return !!ws.loaded && Rules.sameHorizontal(attacker, target) && attacker.height >= target.height + 1;
      case 9:
        return Rules.sameCell(attacker, target);
      case 10: {
        if (!ws.dispersed || !Rules.sameCell(attacker, target)) return false;
        if (state.config.superBlackProtectedPolicy === 'block') {
          var protectedInArea = Rules.cellOccupants(state, attacker.x, attacker.y, attacker.height).some(function (p) {
            return p.id !== attacker.id && Rules.isProtectedFromLethal(state, p);
          });
          if (protectedInArea) return false;
        }
        return true;
      }
      case 11:
        return ws.aimTargetId === target.id && attacker.height >= target.height + 1;
      case 12:
        // 金指致死只能由本轮第一个行动者、在 debuff 链完整时发动；由行动生成器最终校验。
        return !!(attacker.goldDebuff && attacker.goldDebuff.targetId === target.id && state.currentActorId === attacker.id);
      default:
        return false;
    }
  }

  function futureActors(state, perspectiveId) {
    if (!state || state.status !== 'action') return [];
    return state.players.filter(function (p) {
      return p.alive && p.id !== perspectiveId && p.isWinner && !p.hasActed;
    });
  }

  /**
   * 行动层评估：分数越高越好。
   * 优先级：存活 > 合法淘汰 > 解除自身关键状态 > 推进致死流程/创造攻击条件 > 防守/规避风险 > 空过。
   */
  function evaluateState(state, perspectiveId, options) {
    var threat = !!(options && options.threat);
    var me = Rules.getPlayer(state, perspectiveId);
    if (!me) return -1e9;
    if (me.exited) {
      // 金指优胜并退出始终优于留在场上继续消耗；名次越靠前分数越高。
      if (me.rank === 1) return 1e8;
      return Math.max(5000, 80000 - (me.rank - 1) * 10000);
    }
    if (state.status === 'gameover' && me.rank !== null && me.rank !== undefined) {
      // 未以金指获胜、只以“最后剩下的玩家”结束者：是败者。
      return -2200 * me.rank;
    }
    if (!me.alive) return -DEAD_WEIGHT + (me.eliminationsRound || 0) * 12;

    var score = 130; // 仍存活于本轮
    score += (me.eliminationsRound || 0) * KILL_WEIGHT;
    score -= ownStatusPenalty(me);
    score += progressValue(state, me);
    // 拿武器是长期收益：已经拿起当前等级武器本身就比空手（拳）更有价值，
    // 否则机器人会一直用拳打到轮末，几乎不会考虑拿起新武器。
    if (me.level >= 2 && me.equipped === me.level) score += WEAPON_HOLD_BONUS;
    score += targetProgressValue(state, me);
    score += positioningValue(state, me);
    if (state.status === 'round-end' && state.roundSummary && state.roundSummary.survivorId === me.id) {
      score += 180;
    }

    if (threat) {
      var future = futureActors(state, me.id);
      var danger = 0;
      future.forEach(function (enemy) {
        if (canKillNow(state, enemy, me)) danger += 1;
      });
      score -= danger * DANGER_WEIGHT;

      var opponentsThreat = 0;
      state.players.forEach(function (p) {
        if (p.alive && p.id !== me.id && !p.exited) opponentsThreat += threatScore(state, p);
      });
      score -= opponentsThreat * 1.6;
      // 后续行动者越多，被继续针对/状态被利用的机会越大；这是很轻的形势权重。
      score -= future.length * 1.8;
    }
    return score;
  }

  function targetImpactFactor(action, nextState) {
    switch (action.type) {
      case 'fist-kill':
      case 'knife-kill':
      case 'bigKnife-kill':
      case 'pistol-kill':
      case 'gatling-kill':
      case 'baton-kill':
      case 'tank-kill':
      case 'plane-kill':
      case 'blackHole-kill':
      case 'superBlack-kill':
      case 'sun-kill':
      case 'gold-kill':
        return 0.42;
      case 'fist-daze':
      case 'knife-slash':
        return 0.24;
      case 'fist-stun':
        return 0.12;
      case 'pistol-aim':
      case 'gatling-aim':
      case 'tank-aim':
      case 'sun-aim':
        return 0.12;
      case 'gold-debuff':
        return nextState.status === 'turn-complete' ? 0.55 : 0;
      default:
        return 0;
    }
  }

  function scoreTransition(stateBefore, action, nextState, perspectiveId, options) {
    var threat = !!(options && options.threat);
    var score = evaluateState(nextState, perspectiveId, options);
    if (!threat || action.actorId !== perspectiveId) return score;

    if (action.targetId) {
      var target = Rules.getPlayer(stateBefore, action.targetId);
      if (target) score += threatScore(stateBefore, target) * targetImpactFactor(action, nextState);
    }
    if (action.type === 'superBlack-kill' && action.targetIds && action.targetIds.length > 1) {
      action.targetIds.forEach(function (id) {
        var p = Rules.getPlayer(stateBefore, id);
        if (p) score += threatScore(stateBefore, p) * 0.28;
      });
      score += (action.targetIds.length - 1) * 16;
    }
    if (action.type === 'gold-debuff' && nextState.status === 'turn-complete') {
      var actorNext = Rules.getPlayer(nextState, perspectiveId);
      var gd = actorNext && actorNext.goldDebuff ? Rules.getPlayer(nextState, actorNext.goldDebuff.targetId) : null;
      if (gd && gd.alive) score += 46 + threatScore(stateBefore, gd) * 0.35;
    }
    return score;
  }

  function pickBest(scored, rng) {
    var best = -Infinity;
    scored.forEach(function (row) { if (row.score > best) best = row.score; });
    var ties = scored.filter(function (row) { return Math.abs(row.score - best) <= EPS; });
    return ties[randomIndex(ties.length, rng)].action;
  }

  /**
   * 默认口径下，金指胜利要求“本轮所有淘汰都记在同一名金指玩家名下”。
   * 一旦本轮已经有人淘汰过别人，其他玩家本轮在数学上已不可能再拿金指胜利。
   * 此时只有那名唯一可能的金指赢家会继续争取；其余机器人空过，不为已经无法拿到的
   * 本轮胜利无谓地打断他/她。这是 AI 策略（只读公开状态），不是规则上的强制。
   * 当配置允许“只要求最后存活”或允许“刚升到金指就当轮获胜”时，此简化预测不启用。
   */
  function goldFrontRunnerId(state) {
    if (!state || !state.config || !state.config.goldWinRequiresAllKills ||
        state.config.goldWinImmediateOnReach || state.status !== 'action') {
      return null;
    }
    var alivePlayers = state.players.filter(alive);
    var tried = state.roundStartActiveIds.length - alivePlayers.length;
    if (tried <= 0) return null;
    var candidates = alivePlayers.filter(function (p) {
      return state.roundStartLevels[p.id] === 12 && p.level === 12 && p.eliminationsRound === tried;
    });
    return candidates.length === 1 ? candidates[0].id : null;
  }

  /**
   * 对当前行动者的全部合法动作评分。仅用于内部/测试诊断。
   */
  function scoreActions(state, options) {
    options = options || {};
    var difficulty = normalizeDifficulty(options.difficulty);
    var rng = options.rng || Math.random;
    var actorId = state.currentActorId;
    var threat = difficulty !== 'easy';
    var actions = Rules.generateLegalActions(state, actorId);
    var leaderId = goldFrontRunnerId(state);
    if (leaderId && leaderId !== actorId) {
      // 本轮已经被唯一领先者锁定：对“不可能赢下本轮”的机器人来说，空过是评估后的最优选择。
      return actions.map(function (action) {
        var value = action.type === 'pass' ? 1 : 0;
        return { action: action, score: value, baseScore: value };
      });
    }
    var scored = actions.map(function (action) {
      var result = Rules.applyAction(state, action, { trusted: true });
      var base = scoreTransition(state, action, result.state, actorId, { threat: threat });
      var score = base;
      if (difficulty === 'hard' && result.state.status === 'action' && result.state.currentActorId &&
          result.state.currentActorId !== actorId) {
        // 1 步前瞻：假设下一名行动者按普通难度选择对自己最有利的合法动作。
        var replies = Rules.generateLegalActions(result.state, result.state.currentActorId);
        var bestReply = null;
        var bestReplyScore = -Infinity;
        replies.forEach(function (reply) {
          var replyResult = Rules.applyAction(result.state, reply, { trusted: true });
          var replyScore = scoreTransition(result.state, reply, replyResult.state, result.state.currentActorId, { threat: true });
          if (replyScore > bestReplyScore + EPS) {
            bestReplyScore = replyScore;
            bestReply = reply;
          }
        });
        if (bestReply) {
          var afterReply = Rules.applyAction(result.state, bestReply, { trusted: true }).state;
          var myAfterReply = evaluateState(afterReply, actorId, { threat: true });
          score = 0.55 * base + 0.45 * myAfterReply;
        }
      }
      return { action: action, score: score, baseScore: base };
    });
    return scored;
  }

  /**
   * 行动层：按难度返回合法动作中的最高分者；同分用 rng 随机。
   * 不修改 state，不使用除 state 之外的隐藏信息。
   */
  function chooseAction(state, options) {
    options = options || {};
    if (!state || state.status !== 'action' || !state.currentActorId) {
      throw new Error('当前没有可行动的玩家');
    }
    var scored = scoreActions(state, options);
    if (!scored.length) throw new Error('合法动作集合为空');
    return pickBest(scored, options.rng || Math.random);
  }

  /**
   * 排序第一名（机器人）选择正序/倒序：比较两种方向下自己最佳一步的即时评估，
   * 只在公开状态上推演；不是规则判定，同分随机。
   */
  function chooseDirection(state, winners, orderedWinners, options) {
    options = options || {};
    var difficulty = normalizeDifficulty(options.difficulty);
    var rng = options.rng || Math.random;
    if (!orderedWinners || orderedWinners.length <= 1) return 'forward';
    var headId = orderedWinners[0];
    function valueFor(direction) {
      var preview = Rules.commitActionOrder(state, { winners: winners, orderedWinners: orderedWinners, direction: direction });
      if (direction === 'reverse') {
        var headIndex = preview.turnOrder.indexOf(headId);
        for (var i = 0; i < headIndex; i++) {
          var earlier = Rules.getPlayer(preview, preview.turnOrder[i]);
          if (earlier) earlier.hasActed = true;
        }
        preview.currentActorIndex = headIndex;
        preview.currentActorId = headId;
      }
      var action = chooseAction(preview, {
        difficulty: difficulty === 'hard' ? 'normal' : difficulty,
        rng: rng
      });
      var result = Rules.applyAction(preview, action, { trusted: true });
      return scoreTransition(preview, action, result.state, headId, { threat: difficulty !== 'easy' });
    }
    var forwardScore = valueFor('forward');
    var reverseScore = valueFor('reverse');
    if (Math.abs(forwardScore - reverseScore) <= EPS) return rngValue(rng) < 0.5 ? 'forward' : 'reverse';
    return forwardScore > reverseScore ? 'forward' : 'reverse';
  }

  return {
    VERSION: '1.0.0',
    DIFFICULTIES: DIFFICULTIES,
    chooseGesture: chooseGesture,
    chooseAction: chooseAction,
    chooseDirection: chooseDirection,
    scoreActions: scoreActions,
    evaluateState: evaluateState,
    threatScore: threatScore,
    canKillNow: canKillNow,
    progressValue: progressValue,
    goldFrontRunnerId: goldFrontRunnerId
  };
});
