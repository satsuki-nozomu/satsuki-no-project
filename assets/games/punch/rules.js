/*
 * 《打拳》规则引擎 — 纯数据 + 纯函数，不依赖 DOM。
 *
 * 规则唯一依据：games-src/punch/manual.md（用户提供的《打拳》玩家手册）。
 * 浏览器里挂到 window.PunchRules；Node 里可直接 require 用于测试。
 *
 * 手册未明确的口径集中在 DEFAULT_CONFIG；所有口径都可由 createGame({config}) 覆盖。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PunchRules = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var GESTURES = {
    rock: { id: 'rock', label: '石头', short: '石', beats: 'scissors' },
    scissors: { id: 'scissors', label: '剪刀', short: '剪', beats: 'paper' },
    paper: { id: 'paper', label: '布', short: '布', beats: 'rock' }
  };
  var GESTURE_IDS = ['rock', 'scissors', 'paper'];

  /*
   * 12 级武器。steps 保留手册里的步骤原文（逗号分隔的每一步就是一次行动）。
   * killName 是淘汰日志中使用的名字（手册示例：“B 被超黑淘汰”）。
   */
  var WEAPONS = {
    1: { level: 1, id: 'fist', name: '无（拳）', short: '拳', killName: '拳', steps: ['打晕', '打傻', '打死'] },
    2: { level: 2, id: 'knife', name: '小刀', short: '小刀', killName: '小刀', steps: ['抹', '死'] },
    3: { level: 3, id: 'bigKnife', name: '大刀', short: '大刀', killName: '大刀', steps: ['砍死'] },
    4: { level: 4, id: 'pistol', name: '小枪', short: '小枪', killName: '小枪', steps: ['装弹', '上膛', '瞄准', '死'] },
    5: { level: 5, id: 'gatling', name: '加特林', short: '加特林', killName: '加特林', steps: ['装弹', '上膛', '瞄准', '死'] },
    6: { level: 6, id: 'baton', name: '电棍', short: '电棍', killName: '电棍', steps: ['充电', '死'] },
    7: { level: 7, id: 'tank', name: '坦克', short: '坦克', killName: '坦克', steps: ['装弹', '瞄准', '死'] },
    8: { level: 8, id: 'plane', name: '飞机', short: '飞机', killName: '飞机', steps: ['装弹', '死'] },
    9: { level: 9, id: 'blackHole', name: '黑洞', short: '黑洞', killName: '黑洞', steps: ['死'] },
    10: { level: 10, id: 'superBlack', name: '超级黑洞', short: '超黑', killName: '超黑', steps: ['散档', '死'] },
    11: { level: 11, id: 'sun', name: '太阳', short: '太阳', killName: '太阳', steps: ['瞄准', '死'] },
    12: { level: 12, id: 'gold', name: '金指', short: '金指', killName: '金指', steps: ['debuff', '死'] }
  };

  /*
   * 手册存在歧义或边界未写明时的实现口径。默认值取最接近手册原文的保守解释。
   * 相关待确认问题见 docs/PUNCH_RULE_QUESTIONS.md 与规则介绍页末尾。
   */
  var DEFAULT_CONFIG = {
    board: { cols: 3, rows: 3, maxHeight: 6 },
    allowMoveToCurrent: false,
    descendOtherRequiresPositiveHeight: true,
    superBlackProtectedPolicy: 'skip', // skip: 范围致死只淘汰不受保护者；block: 范围内有任何受保护者则不能发动
    allowUnarmedSwitch: false, // 默认移除“放下武器”动作；仅在显式开启旧口径时才生成
    ascendRequiresEquippedHighTier: true, // 原文“已拿起飞机或更高级武器”：默认必须实际装备 8 级及以上武器
    resetWeaponAfterKill: true,
    clearAimOnTargetElimination: false,
    multiplayerUpgradeMode: 'all-kill-count', // all-kill-count | survivor-only
    upgradeModeBasis: 'initial', // initial | active-at-round-start
    kickModeBasis: 'initial', // initial | active-at-round-start
    goldWinRequiresAllKills: true,
    goldWinImmediateOnReach: false,
    carryWeaponAcrossRounds: false,
    hardMode: false // 困难模式：本轮开始时为金指但未获胜的玩家，按本轮在自己之后被淘汰的玩家数掉级
  };

  var CONFIG_FLAG_KEYS = [
    'allowMoveToCurrent',
    'descendOtherRequiresPositiveHeight',
    'allowUnarmedSwitch',
    'ascendRequiresEquippedHighTier',
    'resetWeaponAfterKill',
    'clearAimOnTargetElimination',
    'goldWinRequiresAllKills',
    'goldWinImmediateOnReach',
    'carryWeaponAcrossRounds',
    'hardMode'
  ];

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
    var board = input.board || {};
    ['cols', 'rows', 'maxHeight'].forEach(function (key) {
      if (board[key] !== undefined) config.board[key] = board[key];
    });
    assert(isInt(config.board.cols) && config.board.cols >= 1 && config.board.cols <= 12, 'board.cols 必须是 1–12 的整数');
    assert(isInt(config.board.rows) && config.board.rows >= 1 && config.board.rows <= 12, 'board.rows 必须是 1–12 的整数');
    assert(isInt(config.board.maxHeight) && config.board.maxHeight >= 0 && config.board.maxHeight <= 20, 'board.maxHeight 必须是 0–20 的整数');
    CONFIG_FLAG_KEYS.forEach(function (key) {
      if (input[key] !== undefined) {
        assert(typeof input[key] === 'boolean', key + ' 必须是布尔值');
        config[key] = input[key];
      }
    });
    if (input.superBlackProtectedPolicy !== undefined) {
      assert(input.superBlackProtectedPolicy === 'skip' || input.superBlackProtectedPolicy === 'block', 'superBlackProtectedPolicy 只能是 skip 或 block');
      config.superBlackProtectedPolicy = input.superBlackProtectedPolicy;
    }
    if (input.multiplayerUpgradeMode !== undefined) {
      assert(input.multiplayerUpgradeMode === 'all-kill-count' || input.multiplayerUpgradeMode === 'survivor-only', 'multiplayerUpgradeMode 取值无效');
      config.multiplayerUpgradeMode = input.multiplayerUpgradeMode;
    }
    if (input.upgradeModeBasis !== undefined) {
      assert(input.upgradeModeBasis === 'initial' || input.upgradeModeBasis === 'active-at-round-start', 'upgradeModeBasis 取值无效');
      config.upgradeModeBasis = input.upgradeModeBasis;
    }
    if (input.kickModeBasis !== undefined) {
      assert(input.kickModeBasis === 'initial' || input.kickModeBasis === 'active-at-round-start', 'kickModeBasis 取值无效');
      config.kickModeBasis = input.kickModeBasis;
    }
    return config;
  }

  function getWeapon(level) {
    assert(WEAPONS[level], '未知武器等级：' + level);
    return WEAPONS[level];
  }

  function initialWeaponState(level) {
    var weapon = level ? WEAPONS[level] : null;
    if (!weapon) return {};
    switch (weapon.id) {
      case 'pistol':
      case 'gatling':
        return { loaded: false, chambered: false, aimTargetId: null };
      case 'baton':
        return { charged: false };
      case 'tank':
        return { loaded: false, aimTargetId: null };
      case 'plane':
        return { loaded: false };
      case 'superBlack':
        return { dispersed: false };
      case 'sun':
        return { aimTargetId: null };
      default:
        return {};
    }
  }

  function initialCells(cols, rows) {
    var cells = [];
    if (cols === 3 && rows === 3) {
      // 默认 3×3 棋盘：人类玩家占中心，其余位置尽量分散。
      return [[1, 1], [0, 0], [2, 2], [2, 0], [0, 2], [0, 1], [2, 1]];
    }
    var cx = Math.floor((cols - 1) / 2);
    var cy = Math.floor((rows - 1) / 2);
    cells.push([cx, cy]);
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        if (x === cx && y === cy) continue;
        cells.push([x, y]);
      }
    }
    return cells;
  }

  function createGame(options) {
    options = options || {};
    var botCount = options.botCount !== undefined ? options.botCount : (options.bots !== undefined ? options.bots : 3);
    assert(isInt(botCount) && botCount >= 1 && botCount <= 6, '机器人数量必须是 1–6 的整数');
    var config = normalizeConfig(options.config);
    var total = botCount + 1;
    assert(total <= config.board.cols * config.board.rows, '棋盘格不足以容纳所有玩家的不同初始位置');
    var cells = initialCells(config.board.cols, config.board.rows).slice(0, total);
    var players = [];
    var initialPositions = {};
    for (var i = 0; i < total; i++) {
      var id = 'p' + i;
      var cell = cells[i];
      var player = {
        id: id,
        name: i === 0 ? '你' : '机器人 ' + i,
        isHuman: i === 0,
        level: 1,
        exited: false,
        rank: null,
        alive: true,
        x: cell[0],
        y: cell[1],
        height: 0,
        equipped: null,
        weaponState: {},
        fistState: 'none',
        slashed: false,
        goldDebuff: null,
        eliminationsRound: 0,
        eliminationsTotal: 0,
        isWinner: false,
        hasActed: false
      };
      players.push(player);
      initialPositions[id] = { x: cell[0], y: cell[1] };
    }
    var roundStartLevels = {};
    players.forEach(function (p) { roundStartLevels[p.id] = p.level; });
    return {
      config: config,
      initialPlayerCount: total,
      mode: total === 2 ? 'duel' : 'multi',
      players: players,
      initialPositions: initialPositions,
      round: 1,
      turn: 1,
      turnSerial: 1,
      status: 'awaiting-rps',
      roundStartActiveIds: players.map(function (p) { return p.id; }),
      roundStartLevels: roundStartLevels,
      roundEliminationOrder: [],
      winners: [],
      sortedWinners: [],
      losers: [],
      direction: null,
      turnOrder: [],
      currentActorIndex: -1,
      currentActorId: null,
      ranking: [],
      roundSummary: null
    };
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

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y && a.height === b.height;
  }

  function sameHorizontal(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function isProtectedFromLethal(state, target) {
    return !!(target && target.alive && target.isWinner && !target.hasActed);
  }

  function normalizeGestureInput(input) {
    var entries = [];
    if (Array.isArray(input)) {
      input.forEach(function (row) {
        if (Array.isArray(row)) entries.push({ playerId: row[0], gesture: row[1] });
        else entries.push({ playerId: row.playerId || row.id, gesture: row.gesture });
      });
    } else if (input && typeof input === 'object') {
      Object.keys(input).forEach(function (playerId) {
        entries.push({ playerId: playerId, gesture: input[playerId] });
      });
    }
    assert(entries.length > 0, '猜拳至少需要一名玩家');
    var seen = {};
    entries.forEach(function (entry) {
      assert(entry.playerId && !seen[entry.playerId], '猜拳玩家重复或缺失');
      seen[entry.playerId] = true;
      assert(GESTURES[entry.gesture], '无效的猜拳手势：' + entry.gesture);
    });
    return entries;
  }

  /**
   * 判定一次猜拳。只有恰好出现两种手势时才有胜者；同一种或三种手势都出现时为平局。
   */
  function resolveRps(input) {
    var entries = normalizeGestureInput(input);
    var distinct = {};
    entries.forEach(function (entry) { distinct[entry.gesture] = true; });
    var kinds = Object.keys(distinct);
    if (kinds.length !== 2) {
      return { tie: true, winners: [], losers: [], winningGesture: null, losingGesture: null, gestures: entries };
    }
    var first = GESTURES[kinds[0]];
    var second = GESTURES[kinds[1]];
    var winningGesture = first.beats === second.id ? first.id : second.id;
    var losingGesture = winningGesture === first.id ? second.id : first.id;
    var winners = [];
    var losers = [];
    entries.forEach(function (entry) {
      if (entry.gesture === winningGesture) winners.push(entry.playerId);
      else losers.push(entry.playerId);
    });
    return { tie: false, winners: winners, losers: losers, winningGesture: winningGesture, losingGesture: losingGesture, gestures: entries };
  }

  function cellOccupants(state, x, y, height) {
    return state.players.filter(function (p) {
      return p.alive && p.x === x && p.y === y && p.height === height;
    });
  }

  function namesOf(players) {
    return players.map(function (p) { return p.name; }).join('、');
  }

  function canAscend(actor, config) {
    if (actor.level < 8) return false;
    if (config.ascendRequiresEquippedHighTier) return actor.equipped !== null && actor.equipped >= 8;
    return true;
  }

  function makeAction(state, actor, spec) {
    var action = Object.assign({
      actorId: actor.id,
      actorName: actor.name,
      targetId: null,
      targetIds: [],
      lethal: false,
      groupKey: spec.type,
      groupLabel: '',
      title: '',
      detail: '',
      log: ''
    }, spec);
    if (action.targetId && !action.targetName) {
      var target = getPlayer(state, action.targetId);
      if (target) action.targetName = target.name;
    }
    action.id = actionKey(action);
    return action;
  }

  function actionKey(action) {
    var dest = action.dest ? action.dest.x + ',' + action.dest.y + ',' + action.dest.height : '';
    var targets = action.targetIds && action.targetIds.length ? action.targetIds.join(',') : '';
    return [action.type, action.actorId, action.targetId || '', targets, action.path || '', dest].join('|');
  }

  function addWeaponStepActions(state, actor, others, actions, killEligible) {
    var level = actor.level;
    var weapon = WEAPONS[level];
    var ws = actor.weaponState || {};

    if (actor.equipped !== level || level === 1) {
      // 无武器（拳）路径：打晕 → 打傻 → 打死。晕/傻是目标身上的共享状态，可由任意玩家接力推进。
      others.forEach(function (target) {
        if (!sameCell(actor, target)) return;
        if (target.fistState === 'none') {
          actions.push(makeAction(state, actor, {
            type: 'fist-stun', groupKey: 'fist-stun', groupLabel: '打晕',
            targetId: target.id, title: '对 ' + target.name + ' 打晕',
            detail: '拳路径：无状态 → 打晕',
            log: actor.name + ' 对 ' + target.name + ' 使用拳：打晕'
          }));
        } else if (target.fistState === 'stunned') {
          actions.push(makeAction(state, actor, {
            type: 'fist-daze', groupKey: 'fist-daze', groupLabel: '打傻',
            targetId: target.id, title: '对 ' + target.name + ' 打傻',
            detail: '拳路径：打晕 → 打傻',
            log: actor.name + ' 对 ' + target.name + ' 使用拳：打傻'
          }));
        } else if (target.fistState === 'dazed' && killEligible(target)) {
          actions.push(makeAction(state, actor, {
            type: 'fist-kill', groupKey: 'fist-kill', groupLabel: '打死',
            targetId: target.id, lethal: true, title: '对 ' + target.name + ' 打死',
            detail: '拳路径：打傻 → 打死（淘汰）',
            log: actor.name + ' 对 ' + target.name + ' 使用拳：打死'
          }));
        }
      });
      return;
    }

    if (level === 2) {
      others.forEach(function (target) {
        if (!sameCell(actor, target)) return;
        if (!target.slashed) {
          actions.push(makeAction(state, actor, {
            type: 'knife-slash', groupKey: 'knife-slash', groupLabel: '抹',
            targetId: target.id, title: '对 ' + target.name + ' 抹',
            detail: '小刀路径：无状态 → 抹（与晕/傻路径独立）',
            log: actor.name + ' 对 ' + target.name + ' 使用小刀：抹'
          }));
        } else if (killEligible(target)) {
          actions.push(makeAction(state, actor, {
            type: 'knife-kill', groupKey: 'knife-kill', groupLabel: '死',
            targetId: target.id, lethal: true, title: '对 ' + target.name + ' 使用小刀：死',
            detail: '小刀路径：抹 → 死（淘汰）',
            log: actor.name + ' 对 ' + target.name + ' 使用小刀：死'
          }));
        }
      });
      return;
    }

    if (level === 3) {
      others.forEach(function (target) {
        if (killEligible(target) && sameCell(actor, target)) {
          actions.push(makeAction(state, actor, {
            type: 'bigKnife-kill', groupKey: 'bigKnife-kill', groupLabel: '砍死',
            targetId: target.id, lethal: true, title: '对 ' + target.name + ' 砍死',
            detail: '大刀一步致死（同高度、同位置）',
            log: actor.name + ' 对 ' + target.name + ' 使用大刀：砍死'
          }));
        }
      });
      return;
    }

    if (level === 4) {
      if (!ws.loaded) {
        actions.push(makeAction(state, actor, { type: 'pistol-load', groupKey: 'pistol-load', groupLabel: '装弹', title: '小枪装弹', detail: '不受空间限制；消耗一次行动', log: actor.name + ' 使用小枪：装弹' }));
      } else if (!ws.chambered) {
        actions.push(makeAction(state, actor, { type: 'pistol-chamber', groupKey: 'pistol-chamber', groupLabel: '上膛', title: '小枪上膛', detail: '不受空间限制；消耗一次行动', log: actor.name + ' 使用小枪：上膛' }));
      } else {
        others.forEach(function (target) {
          if (sameCell(actor, target) && target.id !== ws.aimTargetId) {
            actions.push(makeAction(state, actor, {
              type: 'pistol-aim', groupKey: 'pistol-aim', groupLabel: '瞄准',
              targetId: target.id, title: '用小枪瞄准 ' + target.name,
              detail: '近程瞄准；瞄准另一人会自动解除旧瞄准',
              log: actor.name + ' 使用小枪瞄准 ' + target.name
            }));
          }
        });
        var aimed = ws.aimTargetId ? getPlayer(state, ws.aimTargetId) : null;
        if (aimed && aimed.alive && killEligible(aimed) && sameCell(actor, aimed)) {
          actions.push(makeAction(state, actor, {
            type: 'pistol-kill', groupKey: 'pistol-kill', groupLabel: '死',
            targetId: aimed.id, lethal: true, title: '对 ' + aimed.name + ' 使用小枪：死',
            detail: '小枪致死：需已瞄准且同高度、同位置',
            log: actor.name + ' 对 ' + aimed.name + ' 使用小枪：死'
          }));
        }
      }
      return;
    }

    if (level === 5) {
      if (!ws.loaded) {
        actions.push(makeAction(state, actor, { type: 'gatling-load', groupKey: 'gatling-load', groupLabel: '装弹', title: '加特林装弹', detail: '无视距离与高度；消耗一次行动', log: actor.name + ' 使用加特林：装弹' }));
      } else if (!ws.chambered) {
        actions.push(makeAction(state, actor, { type: 'gatling-chamber', groupKey: 'gatling-chamber', groupLabel: '上膛', title: '加特林上膛', detail: '无视距离与高度；消耗一次行动', log: actor.name + ' 使用加特林：上膛' }));
      } else {
        others.forEach(function (target) {
          if (target.id !== ws.aimTargetId) {
            actions.push(makeAction(state, actor, {
              type: 'gatling-aim', groupKey: 'gatling-aim', groupLabel: '瞄准',
              targetId: target.id, title: '用加特林瞄准 ' + target.name,
              detail: '无视距离与高度；同一时间只能瞄准一人',
              log: actor.name + ' 使用加特林瞄准 ' + target.name
            }));
          }
        });
        var aimed = ws.aimTargetId ? getPlayer(state, ws.aimTargetId) : null;
        if (aimed && aimed.alive && killEligible(aimed)) {
          actions.push(makeAction(state, actor, {
            type: 'gatling-kill', groupKey: 'gatling-kill', groupLabel: '死',
            targetId: aimed.id, lethal: true, title: '对 ' + aimed.name + ' 使用加特林：死',
            detail: '加特林致死：无视距离与高度',
            log: actor.name + ' 对 ' + aimed.name + ' 使用加特林：死'
          }));
        }
      }
      return;
    }

    if (level === 6) {
      if (!ws.charged) {
        actions.push(makeAction(state, actor, { type: 'baton-charge', groupKey: 'baton-charge', groupLabel: '充电', title: '电棍充电', detail: '不受空间限制；消耗一次行动', log: actor.name + ' 使用电棍：充电' }));
      } else {
        others.forEach(function (target) {
          if (killEligible(target) && sameCell(actor, target)) {
            actions.push(makeAction(state, actor, {
              type: 'baton-kill', groupKey: 'baton-kill', groupLabel: '死',
              targetId: target.id, lethal: true, title: '对 ' + target.name + ' 使用电棍：死',
              detail: '电棍致死：同高度、同位置',
              log: actor.name + ' 对 ' + target.name + ' 使用电棍：死'
            }));
          }
        });
      }
      return;
    }

    if (level === 7) {
      if (!ws.loaded) {
        actions.push(makeAction(state, actor, { type: 'tank-load', groupKey: 'tank-load', groupLabel: '装弹', title: '坦克装弹', detail: '无视距离与高度；消耗一次行动', log: actor.name + ' 使用坦克：装弹' }));
      } else {
        others.forEach(function (target) {
          if (target.id !== ws.aimTargetId) {
            actions.push(makeAction(state, actor, {
              type: 'tank-aim', groupKey: 'tank-aim', groupLabel: '瞄准',
              targetId: target.id, title: '用坦克瞄准 ' + target.name,
              detail: '无视距离与高度；同一时间只能瞄准一人',
              log: actor.name + ' 使用坦克瞄准 ' + target.name
            }));
          }
        });
        var aimed = ws.aimTargetId ? getPlayer(state, ws.aimTargetId) : null;
        if (aimed && aimed.alive && killEligible(aimed)) {
          actions.push(makeAction(state, actor, {
            type: 'tank-kill', groupKey: 'tank-kill', groupLabel: '死',
            targetId: aimed.id, lethal: true, title: '对 ' + aimed.name + ' 使用坦克：死',
            detail: '坦克致死：无视距离与高度',
            log: actor.name + ' 对 ' + aimed.name + ' 使用坦克：死'
          }));
        }
      }
      return;
    }

    if (level === 8) {
      if (!ws.loaded) {
        if (actor.height === 0) {
          actions.push(makeAction(state, actor, {
            type: 'plane-load', groupKey: 'plane-load', groupLabel: '装弹', title: '飞机装弹',
            detail: '只能在地面（H0）装弹；之后需位于目标正上方至少 1 层且同一水平位置',
            log: actor.name + ' 使用飞机：装弹'
          }));
        }
      } else {
        others.forEach(function (target) {
          if (killEligible(target) && sameHorizontal(actor, target) && actor.height >= target.height + 1) {
            actions.push(makeAction(state, actor, {
              type: 'plane-kill', groupKey: 'plane-kill', groupLabel: '死',
              targetId: target.id, lethal: true, title: '对 ' + target.name + ' 使用飞机：死',
              detail: '位于目标正上方至少 1 层，且同一水平位置',
              log: actor.name + ' 对 ' + target.name + ' 使用飞机：死'
            }));
          }
        });
      }
      return;
    }

    if (level === 9) {
      others.forEach(function (target) {
        if (killEligible(target) && sameCell(actor, target)) {
          actions.push(makeAction(state, actor, {
            type: 'blackHole-kill', groupKey: 'blackHole-kill', groupLabel: '死',
            targetId: target.id, lethal: true, title: '对 ' + target.name + ' 使用黑洞：死',
            detail: '黑洞一步致死：同高度、同位置',
            log: actor.name + ' 对 ' + target.name + ' 使用黑洞：死'
          }));
        }
      });
      return;
    }

    if (level === 10) {
      if (!ws.dispersed) {
        actions.push(makeAction(state, actor, {
          type: 'superBlack-disperse', groupKey: 'superBlack-disperse', groupLabel: '散档', title: '超级黑洞散档',
          detail: '不受空间限制；散档一次后永久保持',
          log: actor.name + ' 使用超级黑洞：散档'
        }));
      } else {
        var inArea = others.filter(function (target) { return sameCell(actor, target); });
        var protectedInArea = inArea.filter(function (target) { return isProtectedFromLethal(state, target); });
        var blocked = state.config.superBlackProtectedPolicy === 'block' && protectedInArea.length > 0;
        var targets = inArea.filter(function (target) { return !isProtectedFromLethal(state, target); });
        if (!blocked && targets.length > 0) {
          actions.push(makeAction(state, actor, {
            type: 'superBlack-kill', groupKey: 'superBlack-kill', groupLabel: '死',
            targetIds: targets.map(function (p) { return p.id; }), lethal: true,
            title: '超级黑洞致死：' + namesOf(targets),
            detail: '淘汰同高度同位置的所有可致死目标；不淘汰使用者本人',
            log: actor.name + ' 使用超级黑洞：死（范围：' + namesOf(targets) + '）'
          }));
        }
      }
      return;
    }

    if (level === 11) {
      var sunAimed = ws.aimTargetId ? getPlayer(state, ws.aimTargetId) : null;
      others.forEach(function (target) {
        if (actor.height >= target.height + 1 && target.id !== ws.aimTargetId) {
          actions.push(makeAction(state, actor, {
            type: 'sun-aim', groupKey: 'sun-aim', groupLabel: '瞄准',
            targetId: target.id, title: '用太阳瞄准 ' + target.name,
            detail: '需位于目标上方至少 1 层，不要求同一水平位置',
            log: actor.name + ' 使用太阳瞄准 ' + target.name
          }));
        }
      });
      if (sunAimed && sunAimed.alive && killEligible(sunAimed) && actor.height >= sunAimed.height + 1) {
        actions.push(makeAction(state, actor, {
          type: 'sun-kill', groupKey: 'sun-kill', groupLabel: '死',
          targetId: sunAimed.id, lethal: true, title: '对 ' + sunAimed.name + ' 使用太阳：死',
          detail: '太阳致死：需位于被瞄准目标上方至少 1 层',
          log: actor.name + ' 对 ' + sunAimed.name + ' 使用太阳：死'
        }));
      }
      return;
    }

    if (level === 12) {
      if (actor.goldDebuff && actor.goldDebuff.targetId) {
        var goldTarget = getPlayer(state, actor.goldDebuff.targetId);
        if (goldTarget && goldTarget.alive && killEligible(goldTarget)) {
          actions.push(makeAction(state, actor, {
            type: 'gold-kill', groupKey: 'gold-kill', groupLabel: '死',
            targetId: goldTarget.id, lethal: true, title: '对 ' + goldTarget.name + ' 使用金指：死',
            detail: '必须由同一名金指玩家在相邻回合首个操作完成，无视距离与高度',
            log: actor.name + ' 对 ' + goldTarget.name + ' 使用金指：死'
          }));
        }
      } else {
        others.forEach(function (target) {
          actions.push(makeAction(state, actor, {
            type: 'gold-debuff', groupKey: 'gold-debuff', groupLabel: '金指 debuff',
            targetId: target.id, title: '对 ' + target.name + ' 施加金指 debuff',
            detail: '无视距离与高度；须在该回合最后操作施加，下一回合第一个操作淘汰同一目标',
            log: actor.name + ' 对 ' + target.name + ' 施加金指 debuff'
          }));
        });
      }
    }
  }

  /**
   * 生成当前行动者的全部合法动作（严格来自手册与配置口径）。
   */
  function generateLegalActions(state, actorId) {
    if (!state || state.status !== 'action') return [];
    if (actorId === undefined || actorId === null) actorId = state.currentActorId;
    if (!actorId || actorId !== state.currentActorId) return [];
    var actor = getPlayer(state, actorId);
    if (!actor || !actor.alive) return [];
    var config = state.config;
    var actions = [];
    var others = state.players.filter(function (p) { return p.alive && p.id !== actor.id; });
    var killEligible = function (target) { return target.alive && !isProtectedFromLethal(state, target); };

    // 武器流程动作（当前实际可用的武器，或空手用拳）。
    addWeaponStepActions(state, actor, others, actions, killEligible);

    // 恢复：每次只解除一条生理路径。
    if (actor.fistState === 'stunned') {
      actions.push(makeAction(state, actor, {
        type: 'recover', groupKey: 'recover', groupLabel: '恢复', path: 'fist',
        title: '解除「打晕」', detail: '拳路径：打晕 → 无状态',
        log: actor.name + ' 恢复：解除「打晕」'
      }));
    } else if (actor.fistState === 'dazed') {
      actions.push(makeAction(state, actor, {
        type: 'recover', groupKey: 'recover', groupLabel: '恢复', path: 'fist',
        title: '恢复「打傻」→「打晕」', detail: '拳路径：打傻 → 打晕（另一条抹路径保留）',
        log: actor.name + ' 恢复：从「打傻」退回「打晕」'
      }));
    }
    if (actor.slashed) {
      actions.push(makeAction(state, actor, {
        type: 'recover', groupKey: 'recover', groupLabel: '恢复', path: 'slash',
        title: '解除「抹」', detail: '小刀路径：抹 → 无状态（另一条拳路径保留）',
        log: actor.name + ' 恢复：解除「抹」'
      }));
    }

    // 被瞄准者可消耗一次行动解除一名玩家对自己的瞄准（手册 4.4）。
    state.players.forEach(function (shooter) {
      if (!shooter.alive || shooter.id === actor.id) return;
      if (shooter.equipped !== shooter.level) return;
      if ([4, 5, 7, 11].indexOf(shooter.level) < 0) return;
      if (!shooter.weaponState || shooter.weaponState.aimTargetId !== actor.id) return;
      actions.push(makeAction(state, actor, {
        type: 'breakAim', groupKey: 'breakAim', groupLabel: '解除瞄准',
        targetId: shooter.id, title: '解除 ' + shooter.name + ' 的瞄准',
        detail: '消耗一次行动：' + shooter.name + ' 不再瞄准你（单次只解除这一名）',
        log: actor.name + ' 解除了 ' + shooter.name + ' 对自己的瞄准'
      }));
    });

    // 拿起武器 / 空手切换。升级或切换后旧进度清零。
    if (actor.level >= 2 && actor.equipped !== actor.level) {
      actions.push(makeAction(state, actor, {
        type: 'equip', groupKey: 'equip', groupLabel: '拿起武器',
        title: '拿起' + WEAPONS[actor.level].name,
        detail: '消耗一次行动，不受空间限制；旧武器进度不保留',
        log: actor.name + ' 拿起' + WEAPONS[actor.level].name
      }));
    }
    if (config.allowUnarmedSwitch && actor.equipped !== null) {
      var oldName = WEAPONS[actor.equipped] ? WEAPONS[actor.equipped].name : '当前武器';
      actions.push(makeAction(state, actor, {
        type: 'unequip', groupKey: 'unequip', groupLabel: '收起武器',
        title: '收起' + oldName + '，改用拳',
        detail: '消耗一次行动；当前武器进度清零，之后按拳路径行动',
        log: actor.name + ' 收起' + oldName + '，改为空手'
      }));
    }

    // 同层移动：可到有人或无人处，必须改变水平位置。
    for (var y = 0; y < config.board.rows; y++) {
      for (var x = 0; x < config.board.cols; x++) {
        if (!config.allowMoveToCurrent && x === actor.x && y === actor.y) continue;
        var occupants = cellOccupants(state, x, y, actor.height);
        actions.push(makeAction(state, actor, {
          type: 'move', groupKey: 'move', groupLabel: '同层移动',
          dest: { x: x, y: y, height: actor.height },
          title: '移动到 (' + x + ', ' + y + ') · H' + actor.height,
          detail: occupants.length ? '目标格已有：' + namesOf(occupants) + '（可同格）' : '目标格无人',
          log: actor.name + ' 同层移动到 (' + x + ', ' + y + ') · H' + actor.height
        }));
      }
    }

    // 上升（飞机及以上）。
    if (canAscend(actor, config) && actor.height < config.board.maxHeight) {
      actions.push(makeAction(state, actor, {
        type: 'ascend', groupKey: 'ascend', groupLabel: '上升',
        title: '上升到 (' + actor.x + ', ' + actor.y + ') · H' + (actor.height + 1),
        detail: '位于原位置正上方一个高度层；飞机及以上可用',
        log: actor.name + ' 上升到 (' + actor.x + ', ' + actor.y + ') · H' + (actor.height + 1)
      }));
    }

    // 自己下降。
    if (actor.height > 0) {
      actions.push(makeAction(state, actor, {
        type: 'descendSelf', groupKey: 'descendSelf', groupLabel: '自己下降',
        title: '下降到 (' + actor.x + ', ' + actor.y + ') · H' + (actor.height - 1),
        detail: '下降一层，最低到 H0，不会摔死',
        log: actor.name + ' 下降到 H' + (actor.height - 1)
      }));
    }

    // 使他人下降：同一水平位置，可不同高度。
    others.forEach(function (target) {
      if (!sameHorizontal(actor, target)) return;
      if (config.descendOtherRequiresPositiveHeight && target.height <= 0) return;
      var newHeight = Math.max(0, target.height - 1);
      actions.push(makeAction(state, actor, {
        type: 'descendOther', groupKey: 'descendOther', groupLabel: '使他人下降',
        targetId: target.id, title: '使 ' + target.name + ' 下降',
        detail: target.name + '：H' + target.height + ' → H' + newHeight,
        log: actor.name + ' 使 ' + target.name + ' 下降到 H' + newHeight
      }));
    });

    // 踢飞：仅多人模式；目标与至少另一名玩家同格；踢到同高度无人位置。
    var kickAllowed = state.mode === 'multi' && (config.kickModeBasis === 'initial' || state.roundStartActiveIds.length >= 3);
    if (kickAllowed) {
      others.forEach(function (target) {
        var here = cellOccupants(state, target.x, target.y, target.height);
        if (here.length < 2) return;
        for (var ky = 0; ky < config.board.rows; ky++) {
          for (var kx = 0; kx < config.board.cols; kx++) {
            if (cellOccupants(state, kx, ky, target.height).length > 0) continue;
            actions.push(makeAction(state, actor, {
              type: 'kick', groupKey: 'kick', groupLabel: '踢飞',
              targetId: target.id, dest: { x: kx, y: ky, height: target.height },
              title: '将 ' + target.name + ' 踢飞到 (' + kx + ', ' + ky + ') · H' + target.height,
              detail: '目标当前 H' + target.height + '；高度层不变，只改变水平位置',
              log: actor.name + ' 将 ' + target.name + ' 踢飞到 (' + kx + ', ' + ky + ') · H' + target.height
            }));
          }
        }
      });
    }

    // 空过：永远合法，仍视为本回合已行动。
    actions.push(makeAction(state, actor, {
      type: 'pass', groupKey: 'pass', groupLabel: '空过',
      title: '空过', detail: '不进行任何操作，仍视为本回合已行动',
      log: actor.name + ' 选择空过'
    }));

    return actions;
  }

  function eliminateTarget(state, target, killer, weaponName, events) {
    assert(target && target.alive, '不能淘汰已出局的玩家');
    assert(target.id !== killer.id, '不能淘汰自己');
    target.alive = false;
    killer.eliminationsRound += 1;
    killer.eliminationsTotal += 1;
    if (!Array.isArray(state.roundEliminationOrder)) state.roundEliminationOrder = [];
    state.roundEliminationOrder.push(target.id);
    events.push({
      type: 'eliminated',
      targetId: target.id,
      targetName: target.name,
      byId: killer.id,
      byName: killer.name,
      weaponName: weaponName
    });
    if (state.config.clearAimOnTargetElimination) {
      state.players.forEach(function (p) {
        if (p.weaponState && p.weaponState.aimTargetId === target.id) p.weaponState.aimTargetId = null;
      });
    }
  }

  function roundIsDual(state) {
    if (state.config.upgradeModeBasis === 'active-at-round-start') {
      return state.roundStartActiveIds.length <= 2;
    }
    return state.initialPlayerCount === 2;
  }

  function finishRound(state) {
    var alive = getAlivePlayers(state);
    assert(alive.length === 1, '一轮只能在一名玩家存活时结束');
    var survivor = alive[0];
    var config = state.config;
    var awards = [];
    var isDual = roundIsDual(state);
    var startIds = state.roundStartActiveIds.slice();

    if (isDual) {
      awards.push({ playerId: survivor.id, gain: 1, reason: 'duel-winner' });
    } else if (config.multiplayerUpgradeMode === 'survivor-only') {
      if (survivor.eliminationsRound > 0) {
        awards.push({ playerId: survivor.id, gain: survivor.eliminationsRound, reason: 'survivor-eliminations' });
      }
    } else {
      startIds.forEach(function (id) {
        var p = getPlayer(state, id);
        if (p && p.eliminationsRound > 0) {
          awards.push({ playerId: id, gain: p.eliminationsRound, reason: 'eliminations' });
        }
      });
    }

    var upgrades = [];
    awards.forEach(function (award) {
      var p = getPlayer(state, award.playerId);
      if (!p || p.exited) return;
      var from = p.level;
      var to = Math.min(12, from + award.gain);
      if (to !== from) p.level = to;
      upgrades.push({ playerId: p.id, name: p.name, gain: award.gain, from: from, to: to, capped: to === 12 && from + award.gain > 12 });
    });

    var wasGoldAtStart = state.roundStartLevels[survivor.id] === 12;
    var isGoldNow = survivor.level === 12;
    var allKills = survivor.eliminationsRound === startIds.length - 1;
    var goldTimingOk = config.goldWinImmediateOnReach ? isGoldNow : wasGoldAtStart;
    var goldWin = !survivor.exited && goldTimingOk && (!config.goldWinRequiresAllKills || allKills);

    var summary = {
      round: state.round,
      survivorId: survivor.id,
      survivorName: survivor.name,
      awards: awards,
      upgrades: upgrades,
      kills: {},
      goldWinnerId: null,
      newRank: null,
      matchOver: false,
      lastPlacePlayerId: null,
      wasGoldAtStart: wasGoldAtStart,
      allKillsBySurvivor: allKills,
      isDualRound: isDual,
      hardMode: !!config.hardMode,
      demotions: [],
      ranking: []
    };
    state.players.forEach(function (p) { summary.kills[p.id] = p.eliminationsRound; });

    if (goldWin) {
      var rank = state.ranking.length + 1;
      survivor.exited = true;
      survivor.alive = false;
      survivor.rank = rank;
      summary.goldWinnerId = survivor.id;
      summary.newRank = rank;
      state.ranking.push({ playerId: survivor.id, name: survivor.name, rank: rank, round: state.round, kind: 'gold' });
    }

    if (config.hardMode) {
      // 困难模式：只看本轮开始时已经是金指、且没有以金指获胜的玩家。
      // “在自己之后被淘汰”按本轮淘汰事件的结算顺序比较；同一动作淘汰多人时，
      // 也沿用行动日志中逐个淘汰事件的顺序。最后存活者不在淘汰序列中，计 0 人。
      var eliminationOrder = Array.isArray(state.roundEliminationOrder) ? state.roundEliminationOrder : [];
      startIds.forEach(function (id) {
        var p = getPlayer(state, id);
        if (!p || p.exited || state.roundStartLevels[id] !== 12) return;
        if (summary.goldWinnerId === id) return;
        var pos = eliminationOrder.indexOf(id);
        var eliminatedAfter = pos === -1 ? 0 : eliminationOrder.length - pos - 1;
        if (eliminatedAfter <= 0) return;
        var from = p.level;
        var drop = Math.min(3, eliminatedAfter);
        var to = Math.max(9, from - drop);
        if (to >= from) return;
        p.level = to;
        summary.demotions.push({
          playerId: p.id,
          name: p.name,
          from: from,
          to: to,
          drop: from - to,
          eliminatedAfter: eliminatedAfter,
          floorReached: to === 9
        });
      });
    }

    var remaining = state.players.filter(function (p) { return !p.exited; });
    if (goldWin && remaining.length <= 1) {
      if (remaining.length === 1) {
        var last = remaining[0];
        if (last.rank === null) {
          last.rank = state.ranking.length + 1;
          state.ranking.push({ playerId: last.id, name: last.name, rank: last.rank, round: state.round, kind: 'last-remaining' });
        }
        summary.lastPlacePlayerId = last.id;
      }
      summary.matchOver = true;
      state.status = 'gameover';
    } else {
      state.status = 'round-end';
    }
    summary.ranking = state.ranking.map(function (r) { return Object.assign({}, r); });
    state.roundSummary = summary;
    state.currentActorId = null;
    state.currentActorIndex = -1;
  }

  /**
   * 执行当前行动者的一个合法动作，返回新的 state 与事件日志（纯函数，不修改传入 state）。
   * options.trusted 仅供 AI 对刚由 generateLegalActions 生成的动作进行前瞻模拟。
   */
  function applyAction(state, actionInput, options) {
    assert(state && state.status === 'action' && state.currentActorId, '当前不在行动阶段');
    var action = actionInput;
    if (!(options && options.trusted)) {
      var legal = generateLegalActions(state, state.currentActorId);
      var key = typeof actionInput === 'string' ? actionInput : actionInput && actionInput.id;
      var found = null;
      for (var li = 0; li < legal.length; li++) {
        if (legal[li].id === key) { found = legal[li]; break; }
      }
      assert(found, '非法动作：' + key);
      action = found;
    }
    assert(action && action.actorId === state.currentActorId, '行动者与当前行动者不符');

    var next = clone(state);
    var actor = getPlayer(next, action.actorId);
    assert(actor && actor.alive, '行动者已出局');
    var events = [];

    // 任何玩家的一次操作，都会解除其他玩家尚未完成的“上一回合最后操作 + 下一回合首个操作”debuff 链。
    next.players.forEach(function (p) {
      if (!p.goldDebuff) return;
      if (p.id !== actor.id || action.type !== 'gold-kill') {
        events.push({ type: 'gold-debuff-broken', ownerId: p.id, ownerName: p.name, targetId: p.goldDebuff.targetId, reason: p.id === actor.id ? 'own-action' : 'other-action' });
        p.goldDebuff = null;
      }
    });
    actor.hasActed = true;

    function targetOf() {
      var t = getPlayer(next, action.targetId);
      assert(t, '目标不存在');
      return t;
    }
    function weaponState() { return actor.weaponState || (actor.weaponState = {}); }
    function resetAfterKill(level) {
      if (next.config.resetWeaponAfterKill) actor.weaponState = initialWeaponState(level);
    }

    switch (action.type) {
      case 'fist-stun': {
        var ta = targetOf(); assert(ta.fistState === 'none', '打晕目标状态不符');
        assert(sameCell(actor, ta), '拳只能作用于同一高度、同一位置的目标');
        ta.fistState = 'stunned';
        break;
      }
      case 'fist-daze': {
        var tb = targetOf(); assert(tb.fistState === 'stunned', '打傻目标状态不符');
        assert(sameCell(actor, tb), '拳只能作用于同一高度、同一位置的目标');
        tb.fistState = 'dazed';
        break;
      }
      case 'fist-kill': {
        var tc = targetOf(); assert(tc.fistState === 'dazed', '打死目标状态不符');
        assert(sameCell(actor, tc), '拳只能作用于同一高度、同一位置的目标');
        eliminateTarget(next, tc, actor, '拳', events);
        break;
      }
      case 'knife-slash': {
        var td = targetOf(); assert(!td.slashed, '目标已被抹');
        assert(sameCell(actor, td), '小刀只能作用于同一高度、同一位置的目标');
        td.slashed = true;
        break;
      }
      case 'knife-kill': {
        var te = targetOf(); assert(te.slashed, '目标尚未被抹');
        assert(sameCell(actor, te), '小刀只能作用于同一高度、同一位置的目标');
        eliminateTarget(next, te, actor, '小刀', events);
        break;
      }
      case 'bigKnife-kill': {
        eliminateTarget(next, targetOf(), actor, '大刀', events);
        break;
      }
      case 'pistol-load': {
        var pws = weaponState(); assert(!pws.loaded, '小枪已经装弹');
        pws.loaded = true;
        break;
      }
      case 'pistol-chamber': {
        var pc = weaponState(); assert(pc.loaded && !pc.chambered, '小枪尚未装弹或已经上膛');
        pc.chambered = true;
        break;
      }
      case 'pistol-aim': {
        var pa = targetOf(); var paw = weaponState(); assert(paw.chambered, '小枪尚未上膛');
        paw.aimTargetId = pa.id;
        break;
      }
      case 'pistol-kill': {
        var pk = targetOf(); var pkw = weaponState(); assert(pkw.chambered && pkw.aimTargetId === pk.id, '小枪未瞄准该目标');
        eliminateTarget(next, pk, actor, '小枪', events);
        resetAfterKill(4);
        break;
      }
      case 'gatling-load': {
        var gws = weaponState(); assert(!gws.loaded, '加特林已经装弹');
        gws.loaded = true;
        break;
      }
      case 'gatling-chamber': {
        var gc = weaponState(); assert(gc.loaded && !gc.chambered, '加特林尚未装弹或已经上膛');
        gc.chambered = true;
        break;
      }
      case 'gatling-aim': {
        var ga = targetOf(); var gaw = weaponState(); assert(gaw.chambered, '加特林尚未上膛');
        gaw.aimTargetId = ga.id;
        break;
      }
      case 'gatling-kill': {
        var gk = targetOf(); var gkw = weaponState(); assert(gkw.chambered && gkw.aimTargetId === gk.id, '加特林未瞄准该目标');
        eliminateTarget(next, gk, actor, '加特林', events);
        resetAfterKill(5);
        break;
      }
      case 'baton-charge': {
        var bws = weaponState(); assert(!bws.charged, '电棍已经充电');
        bws.charged = true;
        break;
      }
      case 'baton-kill': {
        var bk = targetOf(); assert(weaponState().charged, '电棍尚未充电');
        eliminateTarget(next, bk, actor, '电棍', events);
        resetAfterKill(6);
        break;
      }
      case 'tank-load': {
        var tws = weaponState(); assert(!tws.loaded, '坦克已经装弹');
        tws.loaded = true;
        break;
      }
      case 'tank-aim': {
        var ta2 = targetOf(); var taw = weaponState(); assert(taw.loaded, '坦克尚未装弹');
        taw.aimTargetId = ta2.id;
        break;
      }
      case 'tank-kill': {
        var tk = targetOf(); var tkw = weaponState(); assert(tkw.loaded && tkw.aimTargetId === tk.id, '坦克未瞄准该目标');
        eliminateTarget(next, tk, actor, '坦克', events);
        resetAfterKill(7);
        break;
      }
      case 'plane-load': {
        var plws = weaponState(); assert(!plws.loaded, '飞机已经装弹');
        assert(actor.height === 0, '飞机只能在地面装弹');
        plws.loaded = true;
        break;
      }
      case 'plane-kill': {
        var plk = targetOf(); assert(weaponState().loaded, '飞机尚未装弹');
        assert(sameHorizontal(actor, plk) && actor.height >= plk.height + 1, '不满足飞机攻击空间条件');
        eliminateTarget(next, plk, actor, '飞机', events);
        resetAfterKill(8);
        break;
      }
      case 'blackHole-kill': {
        var bh = targetOf(); assert(sameCell(actor, bh), '不满足黑洞近程条件');
        eliminateTarget(next, bh, actor, '黑洞', events);
        break;
      }
      case 'superBlack-disperse': {
        var sbws = weaponState(); assert(!sbws.dispersed, '超级黑洞已经散档');
        sbws.dispersed = true;
        break;
      }
      case 'superBlack-kill': {
        assert(weaponState().dispersed, '超级黑洞尚未散档');
        var targets = action.targetIds.map(function (id) { return getPlayer(next, id); });
        targets.forEach(function (t) {
          assert(t && t.alive && sameCell(actor, t) && !isProtectedFromLethal(next, t), '超级黑洞目标不合法');
          eliminateTarget(next, t, actor, '超黑', events);
        });
        // 散档永久保持；不重置。
        break;
      }
      case 'sun-aim': {
        var sua = targetOf(); assert(actor.height >= sua.height + 1, '太阳瞄准需位于目标上方至少一层');
        weaponState().aimTargetId = sua.id;
        break;
      }
      case 'sun-kill': {
        var suk = targetOf(); var suw = weaponState(); assert(suw.aimTargetId === suk.id, '太阳未瞄准该目标');
        assert(actor.height >= suk.height + 1, '太阳攻击需位于目标上方至少一层');
        eliminateTarget(next, suk, actor, '太阳', events);
        if (next.config.resetWeaponAfterKill) actor.weaponState = initialWeaponState(11);
        break;
      }
      case 'gold-debuff': {
        var gd = targetOf(); assert(actor.level === 12 && actor.equipped === 12, '只有持有金指才能施加 debuff');
        actor.goldDebuff = { targetId: gd.id };
        break;
      }
      case 'gold-kill': {
        var gdk = targetOf(); assert(actor.goldDebuff && actor.goldDebuff.targetId === gdk.id, '金指 debuff 未指定该目标');
        assert(gdk.alive && !isProtectedFromLethal(next, gdk), '金指致死目标受先手保护或已出局');
        eliminateTarget(next, gdk, actor, '金指', events);
        actor.goldDebuff = null;
        break;
      }
      case 'move': {
        assert(action.dest && action.dest.height === actor.height, '同层移动高度不符');
        actor.x = action.dest.x; actor.y = action.dest.y;
        break;
      }
      case 'ascend': {
        assert(canAscend(actor, next.config), '未达到上升高度条件');
        assert(actor.height < next.config.board.maxHeight, '已到高度上限');
        actor.height += 1;
        break;
      }
      case 'descendSelf': {
        assert(actor.height > 0, '已在最底层');
        actor.height -= 1;
        break;
      }
      case 'descendOther': {
        var doo = targetOf(); assert(sameHorizontal(actor, doo), '使他人下降需同一水平位置');
        if (next.config.descendOtherRequiresPositiveHeight) assert(doo.height > 0, '目标已在最底层');
        doo.height = Math.max(0, doo.height - 1);
        break;
      }
      case 'kick': {
        var kt = targetOf();
        assert(next.mode === 'multi', '踢飞仅多人模式可用');
        assert(cellOccupants(next, kt.x, kt.y, kt.height).length >= 2, '目标未与多名玩家同位置');
        assert(action.dest && action.dest.height === kt.height, '踢飞不能改变高度');
        assert(cellOccupants(next, action.dest.x, action.dest.y, action.dest.height).length === 0, '踢飞目标位置必须无人');
        kt.x = action.dest.x; kt.y = action.dest.y;
        break;
      }
      case 'recover': {
        if (action.path === 'fist') {
          if (actor.fistState === 'dazed') actor.fistState = 'stunned';
          else if (actor.fistState === 'stunned') actor.fistState = 'none';
          else throw new Error('没有可恢复的拳路径状态');
        } else if (action.path === 'slash') {
          assert(actor.slashed, '没有可恢复的抹状态');
          actor.slashed = false;
        } else {
          throw new Error('未知恢复路径');
        }
        break;
      }
      case 'breakAim': {
        var ba = targetOf();
        assert(ba.alive, '瞄准者已出局');
        assert(ba.equipped === ba.level && [4, 5, 7, 11].indexOf(ba.level) >= 0, '该玩家没有使用可瞄准的武器');
        assert(ba.weaponState && ba.weaponState.aimTargetId === actor.id, '该玩家没有瞄准你');
        ba.weaponState.aimTargetId = null;
        break;
      }
      case 'equip': {
        assert(actor.level >= 2 && actor.equipped !== actor.level, '当前无需/无法拿起武器');
        actor.equipped = actor.level;
        actor.weaponState = initialWeaponState(actor.level);
        break;
      }
      case 'unequip': {
        assert(next.config.allowUnarmedSwitch && actor.equipped !== null, '当前不能收起武器');
        actor.equipped = null;
        actor.weaponState = {};
        break;
      }
      case 'pass':
        break;
      default:
        throw new Error('未知动作类型：' + action.type);
    }

    // 结算本轮或推进到下一个行动者 / 回合结束。
    if (getAlivePlayers(next).length <= 1) {
      finishRound(next);
    } else {
      var nextIndex = -1;
      for (var i = (state.currentActorIndex + 1); i < next.turnOrder.length; i++) {
        var cand = getPlayer(next, next.turnOrder[i]);
        if (cand && cand.alive && cand.isWinner && !cand.hasActed) { nextIndex = i; break; }
      }
      if (nextIndex >= 0) {
        next.currentActorIndex = nextIndex;
        next.currentActorId = next.turnOrder[nextIndex];
        next.status = 'action';
      } else {
        next.currentActorIndex = -1;
        next.currentActorId = null;
        next.status = 'turn-complete';
      }
    }

    return { state: next, events: events, action: action };
  }

  /**
   * 提交本回合的猜拳胜者、排序后的胜者与正序/倒序选择，进入行动阶段。
   * 排序与正倒序选择由 controller 驱动；本函数只校验并设置规则状态。
   */
  function commitActionOrder(state, payload) {
    assert(state && state.status === 'awaiting-rps', '当前不在等待确定行动顺序的阶段');
    payload = payload || {};
    var winners = Array.isArray(payload.winners) ? payload.winners.slice() : null;
    var ordered = Array.isArray(payload.orderedWinners) ? payload.orderedWinners.slice() : null;
    assert(winners && winners.length > 0, '猜拳胜者不能为空');
    assert(ordered && ordered.length === winners.length, '排序后的胜者数量不符');
    assert(payload.direction === 'forward' || payload.direction === 'reverse', '方向必须是正序或倒序');
    var alive = getAlivePlayers(state);
    var aliveIds = alive.map(function (p) { return p.id; });
    var seen = {};
    winners.forEach(function (id) {
      assert(aliveIds.indexOf(id) >= 0 && !seen[id], '猜拳胜者不合法或重复');
      seen[id] = true;
    });
    var orderedSeen = {};
    ordered.forEach(function (id) {
      assert(seen[id] && !orderedSeen[id], '排序后的胜者必须与胜者集合一致');
      orderedSeen[id] = true;
    });

    var next = clone(state);
    next.winners = winners;
    next.sortedWinners = ordered;
    next.losers = aliveIds.filter(function (id) { return !seen[id]; });
    next.direction = payload.direction;
    next.turnOrder = payload.direction === 'reverse' ? ordered.slice().reverse() : ordered.slice();
    next.players.forEach(function (p) {
      p.isWinner = !!seen[p.id];
      p.hasActed = false;
    });
    next.currentActorIndex = 0;
    next.currentActorId = next.turnOrder[0];
    next.status = 'action';
    return next;
  }

  /**
   * 一个回合（所有胜者各行动一次）结束后，进入下一个回合的猜拳阶段。
   */
  function nextTurn(state) {
    assert(state && state.status === 'turn-complete', '当前回合尚未结束');
    var next = clone(state);
    next.turn += 1;
    next.turnSerial += 1;
    next.status = 'awaiting-rps';
    next.winners = [];
    next.sortedWinners = [];
    next.losers = [];
    next.direction = null;
    next.turnOrder = [];
    next.currentActorIndex = -1;
    next.currentActorId = null;
    next.players.forEach(function (p) { p.isWinner = false; p.hasActed = false; });
    return next;
  }

  /**
   * 本轮结束后开启下一轮：普通出局者重新参加、只保留等级；默认重置位置、状态与武器进度。
   */
  function beginNextRound(state) {
    assert(state && state.status === 'round-end' && !state.roundSummary.matchOver, '当前轮次不能进入下一轮');
    var next = clone(state);
    next.round += 1;
    next.turn = 1;
    next.turnSerial += 1;
    next.status = 'awaiting-rps';
    next.roundSummary = null;
    next.roundEliminationOrder = [];
    next.winners = [];
    next.sortedWinners = [];
    next.losers = [];
    next.direction = null;
    next.turnOrder = [];
    next.currentActorIndex = -1;
    next.currentActorId = null;
    next.roundStartActiveIds = next.players.filter(function (p) { return !p.exited; }).map(function (p) { return p.id; });
    assert(next.roundStartActiveIds.length >= 2, '至少需要两名未退出的玩家继续下一轮');
    next.roundStartLevels = {};
    next.players.forEach(function (p) {
      p.isWinner = false;
      p.hasActed = false;
      p.eliminationsRound = 0;
      p.goldDebuff = null;
      if (p.exited) {
        p.alive = false;
        return;
      }
      var wasAlive = p.alive;
      next.roundStartLevels[p.id] = p.level;
      var keepWeapon = next.config.carryWeaponAcrossRounds && wasAlive && p.equipped === p.level;
      p.alive = true;
      p.x = next.initialPositions[p.id].x;
      p.y = next.initialPositions[p.id].y;
      p.height = 0;
      p.fistState = 'none';
      p.slashed = false;
      if (!keepWeapon) {
        p.equipped = null;
        p.weaponState = {};
      }
    });
    return next;
  }

  /**
   * 给界面/文本日志使用的状态短语（只读，不参与规则判定）。
   */
  function playerStatusTexts(state, player) {
    var texts = [];
    if (state.status === 'gameover' && player.rank !== null && player.rank !== undefined) {
      texts.push(player.exited ? '金指优胜，已退出后续对局' : '最后一名 · 对局结束');
      return texts;
    }
    if (!player.alive) {
      if (player.exited) texts.push('金指优胜，已退出后续对局');
      else texts.push('本轮出局，下一轮重新参加');
      // 出局后残留的晕/傻/抹已不再影响本局；下一轮恢复时才统一清空，界面不再展示这些过期状态。
      return texts;
    }
    if (player.fistState === 'stunned') texts.push('打晕');
    if (player.fistState === 'dazed') texts.push('打傻');
    if (player.slashed) texts.push('抹');
    if (player.alive && player.equipped !== null && player.equipped === player.level) {
      var ws = player.weaponState || {};
      if (player.level === 4 || player.level === 5) {
        if (ws.loaded) texts.push('已装弹');
        if (ws.chambered) texts.push('已上膛');
      } else if (player.level === 6 && ws.charged) texts.push('已充电');
      else if (player.level === 7 && ws.loaded) texts.push('已装弹');
      else if (player.level === 8 && ws.loaded) texts.push('已装弹');
      else if (player.level === 10 && ws.dispersed) texts.push('已散档（永久）');
      if (ws.aimTargetId && (player.level === 4 || player.level === 5 || player.level === 7 || player.level === 11)) {
        var aim = getPlayer(state, ws.aimTargetId);
        texts.push('瞄准 ' + (aim ? aim.name : '未知目标') + (aim && !aim.alive ? '（已出局）' : ''));
      }
      if (player.level === 12 && player.goldDebuff) {
        var gd = getPlayer(state, player.goldDebuff.targetId);
        texts.push('金指 debuff → ' + (gd ? gd.name : '未知目标'));
      }
    }
    // 被谁瞄准了（非自身状态，但方便读表）。
    state.players.forEach(function (p) {
      if (p.id === player.id || !p.alive) return;
      if (p.weaponState && p.weaponState.aimTargetId === player.id && p.equipped === p.level &&
          (p.level === 4 || p.level === 5 || p.level === 7 || p.level === 11)) {
        texts.push('被 ' + p.name + ' 瞄准');
      }
    });
    return texts;
  }

  return {
    VERSION: '1.0.0',
    GESTURES: GESTURES,
    GESTURE_IDS: GESTURE_IDS,
    WEAPONS: WEAPONS,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    normalizeConfig: normalizeConfig,
    createGame: createGame,
    getPlayer: getPlayer,
    getAlivePlayers: getAlivePlayers,
    getAliveIds: getAliveIds,
    cellOccupants: cellOccupants,
    isProtectedFromLethal: isProtectedFromLethal,
    sameCell: sameCell,
    sameHorizontal: sameHorizontal,
    resolveRps: resolveRps,
    generateLegalActions: generateLegalActions,
    applyAction: applyAction,
    commitActionOrder: commitActionOrder,
    nextTurn: nextTurn,
    beginNextRound: beginNextRound,
    canAscend: canAscend,
    initialWeaponState: initialWeaponState,
    playerStatusTexts: playerStatusTexts
  };
});
