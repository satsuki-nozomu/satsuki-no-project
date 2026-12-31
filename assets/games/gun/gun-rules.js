/*
 * 《打枪》规则引擎 — 纯数据 + 纯函数，无 DOM。
 *
 * 规则依据：games-src/gun/manual.md（《打枪》玩家手册）。
 * 所有手册未明确之处集中在 DEFAULT_CONFIG，可由 createGame({ config }) 覆盖。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GunRules = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_CONFIG = {
    // 手册只按“2 人 / 3 人及以上”定义模式，未说明只剩 2 人时是否切换。
    // initial：模式由开局人数决定（默认）；active：每轮按本轮开始时的存活人数重判。
    modeBasis: 'initial',
    // 手册说“同回合出局并列”，未规定并列后是跳号（竞赛排名）还是紧邻（密集排名）。
    tieRankPolicy: 'competition'
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message || '规则校验失败');
  }

  function isInt(value) {
    return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
  }

  function normalizeConfig(input) {
    input = input || {};
    var config = clone(DEFAULT_CONFIG);
    if (input.modeBasis !== undefined) {
      assert(input.modeBasis === 'initial' || input.modeBasis === 'active', 'modeBasis 只能是 initial 或 active');
      config.modeBasis = input.modeBasis;
    }
    if (input.tieRankPolicy !== undefined) {
      assert(input.tieRankPolicy === 'competition' || input.tieRankPolicy === 'dense', 'tieRankPolicy 只能是 competition 或 dense');
      config.tieRankPolicy = input.tieRankPolicy;
    }
    return config;
  }

  function getPlayer(state, id) {
    for (var i = 0; i < state.players.length; i++) {
      if (state.players[i].id === id) return state.players[i];
    }
    return null;
  }

  function getAlivePlayers(state) {
    return state.players.filter(function (p) { return p.alive; });
  }

  function getAliveIds(state) {
    return getAlivePlayers(state).map(function (p) { return p.id; });
  }

  function modeForCount(count) {
    return count === 2 ? 'duel' : 'multi';
  }

  function createGame(options) {
    options = options || {};
    var botCount = options.botCount !== undefined ? options.botCount : 3;
    assert(isInt(botCount) && botCount >= 1 && botCount <= 6, '机器人数量必须是 1–6 的整数');
    var total = botCount + 1;
    var config = normalizeConfig(options.config);
    var players = [];
    for (var i = 0; i < total; i++) {
      players.push({
        id: 'p' + i,
        name: i === 0 ? '你' : '机器人 ' + i,
        isHuman: i === 0,
        alive: true,
        lives: 1,
        bullets: 0,
        rank: null,
        eliminatedRound: null,
        eliminatedPhase: null
      });
    }
    return {
      config: config,
      initialPlayerCount: total,
      botCount: botCount,
      mode: modeForCount(total),
      round: 1,
      status: 'choosing',
      players: players,
      ranking: [],
      lastRound: null
    };
  }

  function actionCost(action) {
    if (!action) return 0;
    if (action.type === 'bomb') return 5;
    if (action.type === 'defend' && action.kind === 'super') return 1;
    if (action.type === 'shoot') {
      var total = 0;
      Object.keys(action.shots || {}).forEach(function (id) { total += action.shots[id]; });
      return total;
    }
    return 0;
  }

  function validateAction(state, actorId, action) {
    if (!state) return '缺少对局状态';
    var actor = getPlayer(state, actorId);
    if (!actor) return '未知玩家：' + actorId;
    if (!actor.alive) return actor.name + ' 已出局，不能行动';
    if (!action || typeof action !== 'object' || Array.isArray(action)) return '缺少行动';
    if (action.type === 'gather') return null;
    if (action.type === 'defend') {
      if (action.kind !== 'normal' && action.kind !== 'super') return '防御类型只能是普通或超级防御';
      if (action.kind === 'super' && actor.bullets < 1) return '超级防御需要预先拥有至少 1 发子弹';
      return null;
    }
    if (action.type === 'bomb') {
      if (actor.bullets < 5) return '投弹需要至少 5 发子弹';
      return null;
    }
    if (action.type === 'shoot') {
      if (actor.bullets < 1) return '射击需要至少 1 发子弹';
      if (!action.shots || typeof action.shots !== 'object' || Array.isArray(action.shots)) return '射击缺少目标分配';
      var ids = Object.keys(action.shots);
      if (!ids.length) return '射击必须指定至少一个目标';
      var total = 0;
      for (var i = 0; i < ids.length; i++) {
        var target = getPlayer(state, ids[i]);
        if (!target) return '未知射击目标：' + ids[i];
        if (target.id === actorId) return '不能向自己射击';
        if (!target.alive) return target.name + ' 已出局，不能成为射击目标';
        var count = action.shots[ids[i]];
        if (!isInt(count) || count < 1 || count > 4) return '每个射击目标必须分配 1–4 发的整数发数';
        total += count;
      }
      if (total > actor.bullets) return '射击总发数不能超过库存（需要 ' + total + ' 发，当前 ' + actor.bullets + ' 发）';
      return null;
    }
    return '未知行动类型：' + action.type;
  }

  function actionKey(action) {
    if (!action) return '';
    if (action.type === 'defend') return 'defend:' + action.kind;
    if (action.type === 'shoot') {
      return 'shoot:' + Object.keys(action.shots).sort().map(function (id) {
        return id + '=' + action.shots[id];
      }).join(',');
    }
    return action.type;
  }

  function targetIdsFor(state, actorId) {
    return getAliveIds(state).filter(function (id) { return id !== actorId; }).sort();
  }

  function generateLegalActions(state, actorId) {
    var actor = getPlayer(state, actorId);
    if (!actor || !actor.alive) return [];
    var actions = [{ type: 'gather' }, { type: 'defend', kind: 'normal' }];
    if (actor.bullets >= 1) actions.push({ type: 'defend', kind: 'super' });
    if (actor.bullets >= 5) actions.push({ type: 'bomb' });
    if (actor.bullets < 1) return actions;

    var targets = targetIdsFor(state, actorId);
    if (!targets.length) return actions;
    var counts = targets.map(function () { return 0; });

    function rec(index, remaining) {
      if (index === targets.length) {
        var total = 0;
        for (var k = 0; k < counts.length; k++) total += counts[k];
        if (total > 0) {
          var shots = {};
          for (var j = 0; j < targets.length; j++) {
            if (counts[j] > 0) shots[targets[j]] = counts[j];
          }
          actions.push({ type: 'shoot', shots: shots });
        }
        return;
      }
      var max = Math.min(4, remaining);
      for (var c = 0; c <= max; c++) {
        counts[index] = c;
        rec(index + 1, remaining - c);
      }
      counts[index] = 0;
    }

    rec(0, actor.bullets);
    return actions;
  }

  function actionText(action, state) {
    if (!action) return '未提交';
    if (action.type === 'gather') return '攒子弹';
    if (action.type === 'bomb') return '投弹';
    if (action.type === 'defend') return action.kind === 'normal' ? '普通防御' : '超级防御';
    if (action.type === 'shoot') {
      return '射击：' + Object.keys(action.shots).sort().map(function (id) {
        var p = getPlayer(state, id);
        return (p ? p.name : id) + ' ' + action.shots[id] + ' 发';
      }).join('、');
    }
    return action.type;
  }

  function step(key, title, messages, state) {
    return {
      key: key,
      title: title,
      messages: messages.map(function (m) {
        return typeof m === 'string' ? { text: m, kind: 'info' } : m;
      }),
      state: clone(state)
    };
  }

  function computeRanking(state) {
    var groups = [];
    var alive = getAliveIds(state);
    if (alive.length) groups.push({ round: Infinity, ids: alive });
    var rounds = [];
    state.players.forEach(function (p) {
      if (!p.alive && p.eliminatedRound !== null && rounds.indexOf(p.eliminatedRound) < 0) {
        rounds.push(p.eliminatedRound);
      }
    });
    rounds.sort(function (a, b) { return b - a; });
    rounds.forEach(function (round) {
      groups.push({
        round: round,
        ids: state.players.filter(function (p) { return !p.alive && p.eliminatedRound === round; })
          .map(function (p) { return p.id; })
      });
    });
    var rows = [];
    var nextRank = 1;
    groups.forEach(function (group) {
      group.ids.forEach(function (id) {
        var p = getPlayer(state, id);
        rows.push({ playerId: id, name: p.name, rank: nextRank, eliminatedRound: p.eliminatedRound });
      });
      nextRank += state.config.tieRankPolicy === 'dense' ? 1 : group.ids.length;
    });
    rows.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return state.players.map(function (p) { return p.id; }).indexOf(a.playerId) -
        state.players.map(function (p) { return p.id; }).indexOf(b.playerId);
    });
    return rows;
  }

  /**
   * 结算一个回合。所有存活玩家必须各提交一个合法行动。
   * 返回逐步回放的 steps（每步含 state 快照）、最终 state 与 roundSummary。
   */
  function resolveRound(state, submissions) {
    assert(state && state.status === 'choosing', '当前不是行动提交阶段');
    var working = clone(state);
    working.lastRound = null;
    var startAlive = getAliveIds(working);
    var actions = {};
    startAlive.forEach(function (id) {
      var action = submissions && submissions[id];
      var err = validateAction(working, id, action);
      assert(!err, id + ' 的行动非法：' + err);
      actions[id] = clone(action);
    });
    var steps = [];

    // Step 1: reveal all actions and pay their costs.
    var beforeBullets = {};
    startAlive.forEach(function (id) { beforeBullets[id] = getPlayer(working, id).bullets; });
    var revealMessages = [];
    startAlive.forEach(function (id) {
      var p = getPlayer(working, id);
      var action = actions[id];
      var cost = actionCost(action);
      var before = p.bullets;
      p.bullets -= cost;
      assert(p.bullets >= 0, '行动成本超过子弹库存');
      revealMessages.push({
        kind: 'action',
        text: p.name + ' 选择：' + actionText(action, working) +
          (cost > 0 ? '（消耗 ' + cost + ' 发，库存 ' + before + ' → ' + p.bullets + '）' : '') + '。'
      });
    });
    steps.push(step('reveal', '公开行动并扣除消耗', revealMessages, working));

    // Step 2: pair-by-pair cancellation of ordinary bullets.
    var shots = {};
    startAlive.forEach(function (id) { shots[id] = actions[id].type === 'shoot' ? actions[id].shots : {}; });
    var pairMessages = [];
    var remaining = []; // {from,to,count}
    for (var i = 0; i < startAlive.length; i++) {
      for (var j = i + 1; j < startAlive.length; j++) {
        var a = startAlive[i], b = startAlive[j];
        var ab = shots[a][b] || 0;
        var ba = shots[b][a] || 0;
        if (!ab && !ba) continue;
        var cancelled = Math.min(ab, ba);
        var remAB = ab - cancelled;
        var remBA = ba - cancelled;
        var aName = getPlayer(working, a).name;
        var bName = getPlayer(working, b).name;
        if (ab && ba) {
          if (remAB > 0) {
            pairMessages.push({ kind: 'cancel', text: aName + ' 向 ' + bName + ' 射 ' + ab + ' 发，' + bName + ' 向 ' + aName + ' 射 ' + ba + ' 发：抵消 ' + cancelled + ' 发，' + aName + ' 余 ' + remAB + ' 发仍射向 ' + bName + '。' });
            remaining.push({ from: a, to: b, count: remAB });
          } else if (remBA > 0) {
            pairMessages.push({ kind: 'cancel', text: aName + ' 向 ' + bName + ' 射 ' + ab + ' 发，' + bName + ' 向 ' + aName + ' 射 ' + ba + ' 发：抵消 ' + cancelled + ' 发，' + bName + ' 余 ' + remBA + ' 发仍射向 ' + aName + '。' });
            remaining.push({ from: b, to: a, count: remBA });
          } else {
            pairMessages.push({ kind: 'cancel', text: aName + ' 向 ' + bName + ' 射 ' + ab + ' 发，' + bName + ' 向 ' + aName + ' 射 ' + ba + ' 发：数量相等，全部抵消。' });
          }
        } else if (ab) {
          pairMessages.push({ kind: 'cancel', text: aName + ' 向 ' + bName + ' 射 ' + ab + ' 发（' + bName + ' 没有向 ' + aName + ' 射击，无抵消）。' });
          remaining.push({ from: a, to: b, count: ab });
        } else {
          pairMessages.push({ kind: 'cancel', text: bName + ' 向 ' + aName + ' 射 ' + ba + ' 发（' + aName + ' 没有向 ' + bName + ' 射击，无抵消）。' });
          remaining.push({ from: b, to: a, count: ba });
        }
      }
    }
    if (!pairMessages.length) pairMessages.push({ kind: 'info', text: '本回合没有普通子弹参与结算。' });
    steps.push(step('pairs', '普通子弹 · 逐对抵消', pairMessages, working));

    // Step 3: for each target take the maximum remaining route.
    var incoming = {};
    var sources = {};
    startAlive.forEach(function (id) { sources[id] = []; incoming[id] = 0; });
    remaining.forEach(function (route) {
      sources[route.to].push({ from: route.from, count: route.count });
      incoming[route.to] = Math.max(incoming[route.to], route.count);
    });
    var maxMessages = [];
    startAlive.forEach(function (id) {
      if (!sources[id].length) return;
      var p = getPlayer(working, id);
      var src = sources[id].map(function (s) { return getPlayer(working, s.from).name + ' ' + s.count + ' 发'; }).join('、');
      if (sources[id].length === 1) {
        maxMessages.push({ kind: 'max', text: p.name + ' 承受 ' + incoming[id] + ' 发普通子弹（来自 ' + src + '）。' });
      } else {
        maxMessages.push({ kind: 'max', text: p.name + ' 的多路剩余子弹为：' + src + '；按最大值规则只取 ' + incoming[id] + ' 发，不累加。' });
      }
    });
    if (!maxMessages.length) maxMessages.push({ kind: 'info', text: '没有剩余普通子弹射向任何目标。' });
    steps.push(step('max', '普通子弹 · 按目标取最大值', maxMessages, working));

    // Step 4: defenses and bullet eliminations.
    var defenseMessages = [];
    var bulletEliminated = [];
    startAlive.forEach(function (id) {
      var p = getPlayer(working, id);
      var hit = incoming[id];
      var action = actions[id];
      var blocked = false;
      if (action.type === 'defend') {
        if (action.kind === 'normal') {
          blocked = hit <= 3;
          if (hit === 0) defenseMessages.push({ kind: 'defense', text: p.name + ' 使用普通防御，本回合没有受到普通子弹。' });
          else if (blocked) defenseMessages.push({ kind: 'defense', text: p.name + ' 使用普通防御，挡住 ' + hit + ' 发普通子弹。' });
          else defenseMessages.push({ kind: 'defense', text: p.name + ' 使用普通防御，但 ' + hit + ' 发超过其上限，未能挡住，出局。' });
        } else {
          blocked = working.mode === 'multi' ? hit <= 4 : hit === 4;
          if (hit === 0) {
            defenseMessages.push({ kind: 'defense', text: p.name + ' 声明超级防御；本回合没有受到普通子弹，仍消耗 1 发。' });
          } else if (blocked) {
            defenseMessages.push({ kind: 'defense', text: p.name + ' 声明超级防御，' + (working.mode === 'duel' ? '在双人模式下挡住恰好 4 发' : '在多人模式下挡住 ' + hit + ' 发') + '（已消耗 1 发）。' });
          } else {
            defenseMessages.push({ kind: 'defense', text: p.name + ' 声明超级防御，但双人模式只挡恰好 4 发，' + hit + ' 发未能挡住，出局（已消耗的 1 发不返还）。' });
          }
        }
      } else if (hit > 0) {
        defenseMessages.push({ kind: 'defense', text: p.name + ' 未使用防御，承受 ' + hit + ' 发普通子弹，出局。' });
      }
      if (hit > 0 && !blocked) {
        p.alive = false;
        p.lives = 0;
        p.eliminatedRound = state.round;
        p.eliminatedPhase = 'bullet';
        bulletEliminated.push(id);
      }
    });
    if (!defenseMessages.length) defenseMessages.push({ kind: 'info', text: '本回合没有普通子弹命中或防御结算。' });
    steps.push(step('defense', '普通子弹 · 防御与出局', defenseMessages, working));

    // Step 5: who successfully bombs? Only those still alive after bullets.
    var afterBulletAlive = getAliveIds(working);
    var bombersChosen = startAlive.filter(function (id) { return actions[id].type === 'bomb'; });
    var successfulBombers = afterBulletAlive.filter(function (id) { return actions[id].type === 'bomb'; });
    var failedBombers = bombersChosen.filter(function (id) { return afterBulletAlive.indexOf(id) < 0; });
    var bomberMessages = [];
    failedBombers.forEach(function (id) {
      var p = getPlayer(working, id);
      bomberMessages.push({ kind: 'bomb', text: p.name + ' 选择了投弹，但在普通子弹阶段出局，炸弹不生效；已消耗的 5 发不返还。' });
    });
    if (successfulBombers.length) {
      bomberMessages.push({ kind: 'bomb', text: '普通子弹阶段后仍存活且选择投弹的玩家：' + successfulBombers.map(function (id) { return getPlayer(working, id).name; }).join('、') + '。他们进入炸弹结算。' });
    } else {
      bomberMessages.push({ kind: 'info', text: '没有成功投弹者，炸弹阶段跳过。' });
    }
    steps.push(step('bombers', '炸弹 · 确定成功投弹者', bomberMessages, working));

    var bombEliminated = [];
    if (successfulBombers.length) {
      var cancelMessages = successfulBombers.map(function (id) {
        var p = getPlayer(working, id);
        return { kind: 'bomb', text: p.name + ' 用自己的投弹抵消了本回合所有射向 ' + p.name + ' 的炸弹伤害；这只保护 ' + p.name + ' 自己，不替别人抵消。' };
      });
      steps.push(step('bomb-cancel', '炸弹 · 投弹抵消', cancelMessages, working));

      var bombVictims = afterBulletAlive.filter(function (id) { return successfulBombers.indexOf(id) < 0; });
      var damageMessages = [];
      var bomberNames = successfulBombers.map(function (id) { return getPlayer(working, id).name; }).join('、');
      bombVictims.forEach(function (id) {
        var p = getPlayer(working, id);
        p.alive = false;
        p.lives = 0;
        p.eliminatedRound = state.round;
        p.eliminatedPhase = 'bomb';
        bombEliminated.push(id);
        damageMessages.push({ kind: 'bomb', text: p.name + ' 未投弹，受到 ' + bomberNames + ' 的炸弹范围伤害，出局。' });
      });
      if (!damageMessages.length) damageMessages.push({ kind: 'info', text: '所有仍在场的玩家都是成功投弹者，炸弹伤害被各自抵消。' });
      steps.push(step('bomb-damage', '炸弹 · 范围伤害与出局', damageMessages, working));
    }

    // 攒子弹的收益只在回合结束时发给仍存活的玩家；本回合出局者没有收益。
    var gatherMessages = [];
    startAlive.forEach(function (id) {
      var p = getPlayer(working, id);
      if (actions[id].type === 'gather' && p.alive) {
        var old = p.bullets;
        p.bullets += 1;
        gatherMessages.push({ kind: 'resource', text: p.name + ' 攒子弹成功，库存 ' + old + ' → ' + p.bullets + '。' });
      }
    });

    // Step 6: round result and final ranking if the game ends.
    var aliveAfter = getAliveIds(working);
    working.status = aliveAfter.length <= 1 ? 'gameover' : 'round-end';
    var eliminatedThisRound = bulletEliminated.concat(bombEliminated);
    var summary = {
      round: state.round,
      actions: actions,
      roundStartAlive: startAlive.slice(),
      incoming: incoming,
      pairs: remaining.slice(),
      bulletEliminated: bulletEliminated.slice(),
      successfulBombers: successfulBombers.slice(),
      bombEliminated: bombEliminated.slice(),
      eliminated: eliminatedThisRound,
      survivors: aliveAfter.slice(),
      gameOver: working.status === 'gameover',
      ranking: []
    };
    var endMessages = gatherMessages;
    if (working.status === 'gameover') {
      var rows = computeRanking(working);
      working.ranking = rows;
      rows.forEach(function (row) {
        var p = getPlayer(working, row.playerId);
        p.rank = row.rank;
      });
      summary.ranking = rows;
      endMessages.push({ kind: 'round', text: '本局结束。' + rows.map(function (row) {
        return '第 ' + row.rank + ' 名 ' + row.name;
      }).join('；') + '。' });
      if (!aliveAfter.length) {
        endMessages.push({ kind: 'round', text: '本回合所有存活玩家均出局，同一回合出局者并列。' });
      }
    } else {
      endMessages.push({ kind: 'round', text: '第 ' + state.round + ' 回合结束，' + aliveAfter.length + ' 名玩家存活，进入下一回合。' });
    }
    if (eliminatedThisRound.length) {
      endMessages.push({ kind: 'eliminated', text: '本轮出局：' + eliminatedThisRound.map(function (id) { return getPlayer(working, id).name; }).join('、') + '（同回合出局视为并列）。' });
    }
    working.lastRound = summary;
    steps.push(step('round-end', '第 ' + state.round + ' 回合结算', endMessages, working));
    return { steps: steps, state: working, summary: summary };
  }

  function beginNextRound(state) {
    assert(state && state.status === 'round-end', '当前不是可以进入下一回合的状态');
    var next = clone(state);
    next.round += 1;
    next.status = 'choosing';
    if (next.config.modeBasis === 'active') {
      next.mode = modeForCount(getAliveIds(next).length);
    } else {
      next.mode = modeForCount(next.initialPlayerCount);
    }
    return next;
  }

  return {
    VERSION: '1.0.0',
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    normalizeConfig: normalizeConfig,
    createGame: createGame,
    getPlayer: getPlayer,
    getAlivePlayers: getAlivePlayers,
    getAliveIds: getAliveIds,
    modeForCount: modeForCount,
    actionCost: actionCost,
    validateAction: validateAction,
    actionKey: actionKey,
    actionText: actionText,
    generateLegalActions: generateLegalActions,
    resolveRound: resolveRound,
    beginNextRound: beginNextRound,
    computeRanking: computeRanking
  };
});
