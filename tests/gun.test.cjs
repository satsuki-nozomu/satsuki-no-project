'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../assets/games/gun/gun-rules.js');
const AI = require('../assets/games/gun/gun-ai.js');
const Controller = require('../assets/games/gun/gun-controller.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(botCount, config) { return Rules.createGame({ botCount, config }); }
function p(state, id) { return Rules.getPlayer(state, id); }
function bullets(state, values) {
  state.players.forEach((player, index) => { player.bullets = values[index]; });
  return state;
}
function solve(state, actions) {
  return Rules.resolveRound(state, actions);
}
function aliveIds(state) { return Rules.getAliveIds(state); }

test('initial state, modes, defaults, and new-game reset', () => {
  for (const [bots, mode] of [[1, 'duel'], [2, 'multi'], [6, 'multi']]) {
    const s = make(bots);
    assert.equal(s.players.length, bots + 1);
    assert.equal(s.mode, mode);
    assert.equal(s.round, 1);
    assert.equal(s.status, 'choosing');
    assert.equal(s.botCount, bots);
    assert.deepEqual(s.ranking, []);
    assert.equal(p(s, 'p0').isHuman, true);
    for (const player of s.players) {
      assert.equal(player.alive, true);
      assert.equal(player.lives, 1);
      assert.equal(player.bullets, 0);
      assert.equal(player.rank, null);
    }
  }
  assert.throws(() => make(0), /机器人数量/);
  assert.throws(() => make(7), /机器人数量/);
  assert.throws(() => make(1, { modeBasis: 'later' }), /modeBasis/);
  assert.throws(() => make(1, { tieRankPolicy: 'random' }), /tieRankPolicy/);

  const first = make(2);
  bullets(first, [9, 8, 7]);
  first.round = 5;
  const fresh = make(2);
  assert.deepEqual(fresh.players.map((player) => player.bullets), [0, 0, 0]);
  assert.equal(fresh.round, 1);
  assert.equal(fresh.status, 'choosing');
});

test('legal actions obey every action gate and shooting limit', () => {
  let s = make(2);
  let actions = Rules.generateLegalActions(s, 'p0');
  assert.deepEqual(actions.map(Rules.actionKey).sort(), ['defend:normal', 'gather']);
  assert.equal(Rules.validateAction(s, 'p0', { type: 'gather' }), null);
  assert.match(Rules.validateAction(s, 'p0', { type: 'bomb' }), /5 发/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'defend', kind: 'super' }), /1 发/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p1: 1 } }), /至少 1 发/);
  assert.equal(Rules.validateAction(s, 'p0', undefined), '缺少行动');

  p(s, 'p0').bullets = 1;
  actions = Rules.generateLegalActions(s, 'p0');
  assert.ok(actions.some((a) => a.type === 'defend' && a.kind === 'super'));
  assert.ok(actions.some((a) => a.type === 'shoot'));
  assert.ok(!actions.some((a) => a.type === 'bomb'));

  p(s, 'p0').bullets = 2;
  actions = Rules.generateLegalActions(s, 'p0');
  let shoots = actions.filter((a) => a.type === 'shoot');
  assert.equal(shoots.length, 5);
  assert.ok(shoots.every((a) => Rules.validateAction(s, 'p0', a) === null));
  assert.ok(shoots.some((a) => JSON.stringify(a.shots) === JSON.stringify({ p1: 2 })));
  assert.ok(shoots.some((a) => JSON.stringify(a.shots) === JSON.stringify({ p1: 1, p2: 1 })));

  p(s, 'p0').bullets = 5;
  actions = Rules.generateLegalActions(s, 'p0');
  assert.ok(actions.some((a) => a.type === 'bomb'));
  for (const action of actions) assert.equal(Rules.validateAction(s, 'p0', action), null, Rules.actionKey(action));
  assert.equal(new Set(actions.map(Rules.actionKey)).size, actions.length);

  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p0: 1 } }), /自己/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p1: 0 } }), /1–4/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p1: 5 } }), /1–4/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p1: 3, p2: 3 } }), /不能超过库存/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: {} }), /至少一个目标/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'defend', kind: 'other' }), /普通或超级/);
  assert.match(Rules.validateAction(s, 'p0', { type: 'wat' }), /未知行动/);

  p(s, 'p2').alive = false;
  p(s, 'p2').lives = 0;
  const onlyAliveTarget = Rules.generateLegalActions(s, 'p0').find((a) => a.type === 'shoot');
  assert.deepEqual(Object.keys(onlyAliveTarget.shots), ['p1']);
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p2: 1 } }), /已出局/);
  p(s, 'p1').alive = false;
  assert.ok(!Rules.generateLegalActions(s, 'p0').some((a) => a.type === 'shoot'));
  assert.match(Rules.validateAction(s, 'p0', { type: 'shoot', shots: { p1: 1 } }), /已出局/);
  assert.match(Rules.validateAction(s, 'p1', { type: 'gather' }), /已出局/);
});

test('gather grants one bullet only to a player who survives the whole round', () => {
  const allGather = make(1);
  let result = solve(allGather, {
    p0: { type: 'gather' }, p1: { type: 'gather' }
  });
  assert.equal(p(result.state, 'p0').bullets, 1);
  assert.equal(p(result.state, 'p1').bullets, 1);
  assert.equal(result.state.status, 'round-end');

  const bulletDeath = bullets(make(1), [0, 4]);
  result = solve(bulletDeath, {
    p0: { type: 'gather' }, p1: { type: 'shoot', shots: { p0: 4 } }
  });
  assert.equal(p(result.state, 'p0').alive, false);
  assert.equal(p(result.state, 'p0').bullets, 0, 'dead gatherer gains nothing');
  assert.equal(p(result.state, 'p1').bullets, 0);

  const bombDeath = bullets(make(1), [0, 5]);
  result = solve(bombDeath, {
    p0: { type: 'gather' }, p1: { type: 'bomb' }
  });
  assert.equal(p(result.state, 'p0').alive, false);
  assert.equal(p(result.state, 'p0').bullets, 0, 'bomb-stage death also cancels gather gain');
  assert.equal(p(result.state, 'p1').bullets, 0);
});

test('pair cancellation, max route, and one-to-many shooting are independent', () => {
  let s = bullets(make(2), [4, 2, 1]);
  let result = solve(s, {
    p0: { type: 'shoot', shots: { p2: 4 } },
    p1: { type: 'shoot', shots: { p2: 2 } },
    p2: { type: 'shoot', shots: { p0: 1 } }
  });
  assert.equal(result.summary.incoming.p2, 3, '4 vs 1 leaves 3; the other route is 2; max is 3');
  assert.equal(result.summary.incoming.p0, 0);
  assert.equal(result.summary.incoming.p1, 0);
  assert.deepEqual(result.summary.bulletEliminated, ['p2']);
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p1').alive, true);
  assert.equal(p(result.state, 'p2').alive, false);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(p(result.state, 'p1').bullets, 0);
  assert.equal(p(result.state, 'p2').bullets, 0);

  s = bullets(make(2), [4, 3, 0]);
  result = solve(s, {
    p0: { type: 'shoot', shots: { p1: 2, p2: 2 } },
    p1: { type: 'shoot', shots: { p0: 3 } },
    p2: { type: 'gather' }
  });
  assert.equal(result.summary.incoming.p0, 1, 'p1 3 vs p0 2 leaves just 1 toward p0; p0->p2 remains independent');
  assert.equal(result.summary.incoming.p1, 0, 'p0 2 vs p1 3 is fully cancelled toward p1, leaving p1->p0 1');
  assert.equal(result.summary.incoming.p2, 2);
  assert.deepEqual(result.summary.eliminated, ['p0', 'p2']);
  assert.equal(result.state.status, 'gameover');
  assert.equal(p(result.state, 'p1').alive, true);
  assert.deepEqual(result.state.ranking.map((row) => row.rank), [1, 2, 2]);
});

test('ordinary defense blocks at most 3; one hit eliminates', () => {
  let s = bullets(make(1), [0, 3]);
  let result = solve(s, {
    p0: { type: 'defend', kind: 'normal' }, p1: { type: 'shoot', shots: { p0: 3 } }
  });
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(result.state.status, 'round-end');

  s = bullets(make(1), [0, 4]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'normal' }, p1: { type: 'shoot', shots: { p0: 4 } }
  });
  assert.equal(p(result.state, 'p0').alive, false);
  assert.equal(p(result.state, 'p1').alive, true);
  assert.equal(result.state.status, 'gameover');
  assert.equal(p(result.state, 'p0').rank, 2);
  assert.equal(p(result.state, 'p1').rank, 1);
});

test('super defense: duel exact-4 vs multiplayer 1-4; always costs one bullet', () => {
  let s = bullets(make(1), [1, 4]);
  let result = solve(s, {
    p0: { type: 'defend', kind: 'super' }, p1: { type: 'shoot', shots: { p0: 4 } }
  });
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(result.state.mode, 'duel');

  s = bullets(make(1), [1, 2]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'super' }, p1: { type: 'shoot', shots: { p0: 2 } }
  });
  assert.equal(p(result.state, 'p0').alive, false, 'duel super does not block 1-3');
  assert.equal(p(result.state, 'p0').bullets, 0, 'declared super still consumes its bullet');

  s = bullets(make(1), [1, 0]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'super' }, p1: { type: 'gather' }
  });
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(p(result.state, 'p1').bullets, 1);
  assert.ok(result.steps.some((step) => step.messages.some((m) => /仍消耗 1 发/.test(m.text))));

  s = bullets(make(2), [1, 2, 0]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'super' },
    p1: { type: 'shoot', shots: { p0: 2 } },
    p2: { type: 'gather' }
  });
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(result.state.mode, 'multi');

  s = bullets(make(1), [1, 3]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'super' }, p1: { type: 'shoot', shots: { p0: 3 } }
  });
  assert.equal(p(result.state, 'p0').alive, false);
  assert.equal(p(result.state, 'p0').bullets, 0);
});

test('max rule uses the route after cancellation and is only for ordinary bullets', () => {
  let s = bullets(make(2), [4, 3, 0]);
  let result = solve(s, {
    p0: { type: 'shoot', shots: { p2: 4 } },
    p1: { type: 'shoot', shots: { p2: 3 } },
    p2: { type: 'defend', kind: 'normal' }
  });
  assert.equal(result.summary.incoming.p2, 4);
  assert.equal(p(result.state, 'p2').alive, false);

  s = bullets(make(2), [4, 3, 1]);
  result = solve(s, {
    p0: { type: 'shoot', shots: { p2: 4 } },
    p1: { type: 'shoot', shots: { p2: 3 } },
    p2: { type: 'defend', kind: 'super' }
  });
  assert.equal(result.summary.incoming.p2, 4);
  assert.equal(p(result.state, 'p2').alive, true);
  assert.equal(p(result.state, 'p2').bullets, 0);
});

test('bomb costs 5, hits every other survivor, ignores defenses, and spares its thrower', () => {
  let s = bullets(make(2), [5, 0, 0]);
  let result = solve(s, {
    p0: { type: 'bomb' },
    p1: { type: 'defend', kind: 'normal' },
    p2: { type: 'gather' }
  });
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(p(result.state, 'p1').alive, false);
  assert.equal(p(result.state, 'p2').alive, false);
  assert.equal(p(result.state, 'p2').bullets, 0, 'dead gatherer gets no bullet');
  assert.deepEqual(result.summary.successfulBombers, ['p0']);
  assert.deepEqual(result.summary.bulletEliminated, []);
  assert.deepEqual(result.summary.bombEliminated, ['p1', 'p2']);
  assert.equal(p(result.state, 'p1').eliminatedPhase, 'bomb');
  assert.equal(p(result.state, 'p2').eliminatedPhase, 'bomb');
  assert.equal(result.state.status, 'gameover');
  assert.deepEqual(result.state.ranking.map((row) => row.rank), [1, 2, 2]);

  s = bullets(make(1), [0, 5]);
  result = solve(s, {
    p0: { type: 'defend', kind: 'normal' }, p1: { type: 'bomb' }
  });
  assert.equal(p(result.state, 'p0').alive, false, 'normal defense never blocks a bomb');
  assert.equal(p(result.state, 'p0').eliminatedPhase, 'bomb');
  assert.equal(result.state.status, 'gameover');
});

test('a bomber killed by ordinary bullets does not bomb and does not get the 5 bullets back', () => {
  const s = bullets(make(1), [5, 4]);
  const result = solve(s, {
    p0: { type: 'bomb' }, p1: { type: 'shoot', shots: { p0: 4 } }
  });
  assert.equal(p(result.state, 'p0').alive, false);
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(p(result.state, 'p1').alive, true);
  assert.deepEqual(result.summary.bulletEliminated, ['p0']);
  assert.deepEqual(result.summary.successfulBombers, []);
  assert.deepEqual(result.summary.bombEliminated, []);
  assert.equal(p(result.state, 'p0').eliminatedPhase, 'bullet');
  assert.equal(result.state.status, 'gameover');
  assert.equal(p(result.state, 'p1').rank, 1);
});

test('successful bombers cancel all bomb damage aimed at themselves; non-bombers die once', () => {
  let s = bullets(make(1), [5, 5]);
  let result = solve(s, { p0: { type: 'bomb' }, p1: { type: 'bomb' } });
  assert.deepEqual(result.summary.successfulBombers, ['p0', 'p1']);
  assert.deepEqual(result.summary.bombEliminated, []);
  assert.equal(result.summary.survivors.length, 2);
  assert.equal(result.state.status, 'round-end');
  assert.equal(p(result.state, 'p0').bullets, 0);
  assert.equal(p(result.state, 'p1').bullets, 0);

  s = bullets(make(3), [5, 5, 1, 1]);
  result = solve(s, {
    p0: { type: 'bomb' },
    p1: { type: 'bomb' },
    p2: { type: 'defend', kind: 'normal' },
    p3: { type: 'defend', kind: 'super' }
  });
  assert.deepEqual(result.summary.successfulBombers, ['p0', 'p1']);
  assert.deepEqual(result.summary.bombEliminated, ['p2', 'p3']);
  assert.equal(result.summary.bombEliminated.filter((id) => id === 'p2').length, 1);
  assert.equal(p(result.state, 'p2').alive, false);
  assert.equal(p(result.state, 'p3').alive, false);
  assert.equal(p(result.state, 'p2').bullets, 1, 'normal defense costs no bullet');
  assert.equal(p(result.state, 'p3').bullets, 0, 'declared super defense costs its bullet even when bombed');
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(p(result.state, 'p1').alive, true);
  assert.equal(result.state.status, 'round-end');
});

test('bullet eliminations and bomb eliminations in the same round are tied', () => {
  const s = bullets(make(3), [5, 4, 0, 0]);
  const result = solve(s, {
    p0: { type: 'bomb' },
    p1: { type: 'shoot', shots: { p2: 4 } },
    p2: { type: 'gather' },
    p3: { type: 'gather' }
  });
  assert.deepEqual(result.summary.bulletEliminated, ['p2']);
  assert.deepEqual(result.summary.bombEliminated, ['p1', 'p3']);
  assert.equal(p(result.state, 'p2').eliminatedPhase, 'bullet');
  assert.equal(p(result.state, 'p1').eliminatedPhase, 'bomb');
  assert.equal(p(result.state, 'p3').eliminatedPhase, 'bomb');
  assert.equal(p(result.state, 'p0').alive, true);
  assert.equal(result.state.status, 'gameover');
  assert.deepEqual(p(result.state, 'p1').rank, 2);
  assert.deepEqual(p(result.state, 'p2').rank, 2);
  assert.deepEqual(p(result.state, 'p3').rank, 2);
});

test('all players can be eliminated in one round and tie for first', () => {
  const s = bullets(make(2), [4, 4, 4]);
  const result = solve(s, {
    p0: { type: 'shoot', shots: { p1: 4 } },
    p1: { type: 'shoot', shots: { p2: 4 } },
    p2: { type: 'shoot', shots: { p0: 4 } }
  });
  assert.equal(result.state.status, 'gameover');
  assert.deepEqual(result.summary.survivors, []);
  assert.deepEqual(result.state.ranking.map((row) => row.rank), [1, 1, 1]);
  assert.ok(result.state.players.every((player) => player.alive === false && player.rank === 1));
  assert.ok(result.steps.some((step) => step.messages.some((m) => /所有存活玩家均出局/.test(m.text))));
});

test('competition (default) and dense tie-rank numbering are switchable', () => {
  function ranking(policy) {
    const s = make(5, { tieRankPolicy: policy });
    const rounds = { p1: 3, p2: 2, p3: 2, p4: 1, p5: 1 };
    Object.keys(rounds).forEach((id) => {
      p(s, id).alive = false;
      p(s, id).lives = 0;
      p(s, id).eliminatedRound = rounds[id];
    });
    s.status = 'gameover';
    return s.players.map((player) => Rules.computeRanking(s).find((row) => row.playerId === player.id).rank);
  }
  assert.deepEqual(ranking('competition'), [1, 2, 3, 3, 5, 5]);
  assert.deepEqual(ranking('dense'), [1, 2, 3, 3, 4, 4]);
});

test('mode basis can stay initial or follow the alive count at the next round', () => {
  for (const basis of ['initial', 'active']) {
    const s = make(2, { modeBasis: basis });
    p(s, 'p2').alive = false;
    p(s, 'p2').lives = 0;
    p(s, 'p2').eliminatedRound = 1;
    s.status = 'round-end';
    const next = Rules.beginNextRound(s);
    assert.equal(next.round, 2);
    assert.equal(next.status, 'choosing');
    assert.equal(next.mode, basis === 'active' ? 'duel' : 'multi');
  }
});

test('AI chooses only legal actions and exposes scoring components for every category', () => {
  const s = bullets(make(2), [6, 4, 1]);
  const rng = mulberry32(7);
  for (const difficulty of AI.DIFFICULTIES) {
    for (let i = 0; i < 12; i++) {
      const action = AI.chooseAction(s, 'p0', { difficulty, rng });
      assert.equal(Rules.validateAction(s, 'p0', action), null, `${difficulty}: ${Rules.actionKey(action)}`);
    }
  }
  const actions = Rules.generateLegalActions(s, 'p0');
  const gather = actions.find((a) => a.type === 'gather');
  const normal = actions.find((a) => a.type === 'defend' && a.kind === 'normal');
  const superDefense = actions.find((a) => a.type === 'defend' && a.kind === 'super');
  const shoot = actions.find((a) => a.type === 'shoot' && a.shots.p1 === 4);
  const bomb = actions.find((a) => a.type === 'bomb');
  const components = (action) => AI.evaluateComponents(s, 'p0', action, 'normal');
  assert.ok(components(gather).resource > 0);
  assert.ok(components(normal).defense > 0);
  assert.ok(components(superDefense).ammo < 0);
  assert.ok(components(shoot).kill > 0);
  assert.ok(components(shoot).cancel > 0);
  assert.ok(components(shoot).targetThreat > 0);
  assert.ok(components(shoot).ammo < 0);
  assert.ok(components(bomb).aoe > 0);
  assert.ok(components(bomb).ammo < 0);
  assert.ok(components(bomb).survival < 0);
  assert.equal(AI.evaluateComponents(s, 'p0', shoot, 'easy').defense, 0);
  assert.ok(AI.scoreActions(s, 'p0', { difficulty: 'normal' }).some((item) => item.action.type === 'bomb'));
});

test('AI tie breaking is random and bot decisions are fixed before the human submits', () => {
  const s = make(3);
  s.players.forEach((player) => { player.bullets = 1; });
  const picks = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    picks.add(Rules.actionKey(AI.chooseAction(s, 'p0', { difficulty: 'easy', rng: mulberry32(seed) })));
  }
  assert.ok(picks.size >= 2, 'random tie breaking should select different legal actions across seeds');

  const a = new Controller({ botCount: 2, difficulty: 'normal', rng: mulberry32(42) });
  const b = new Controller({ botCount: 2, difficulty: 'normal', rng: mulberry32(42) });
  assert.deepEqual(a.botActions, b.botActions);
  const before = JSON.stringify(a.botActions);
  const legal = a.getHumanLegalActions();
  const gather = legal.find((action) => action.type === 'gather');
  const defend = legal.find((action) => action.type === 'defend' && action.kind === 'normal');
  a.submitHumanAction(gather);
  b.submitHumanAction(defend);
  assert.equal(JSON.stringify(a.botActions), before);
  assert.equal(JSON.stringify(b.botActions), before);
  assert.deepEqual(a.botActions, b.botActions);
  assert.deepEqual(a.submittedActions.p1, b.submittedActions.p1);
  assert.deepEqual(a.submittedActions.p2, b.submittedActions.p2);
  assert.notDeepEqual(a.submittedActions.p0, b.submittedActions.p0);
});

function drive(controller, rng) {
  let guard = 0;
  while (controller.phase !== 'gameover' && guard < 5000) {
    guard += 1;
    if (controller.phase === 'choosing') {
      const human = controller.getHumanPlayer();
      assert.equal(human.alive, true);
      const action = AI.chooseAction(controller.state, 'p0', { difficulty: 'normal', rng });
      assert.equal(Rules.validateAction(controller.state, 'p0', action), null);
      controller.submitHumanAction(action);
    } else if (controller.phase === 'resolving') {
      controller.advanceResolution();
    } else if (controller.phase === 'round-end') {
      controller.nextRound();
    } else {
      throw new Error('unknown controller phase ' + controller.phase);
    }
  }
  assert.ok(guard < 5000, 'controller game should reach gameover');
  return guard;
}

test('controller end-to-end: duel and multiplayer complete for all difficulties with ranking and logs', () => {
  const cases = [
    [1, 'easy', 11], [2, 'normal', 22], [3, 'hard', 33], [6, 'normal', 44], [1, 'hard', 55]
  ];
  for (const [botCount, difficulty, seed] of cases) {
    const c = new Controller({ botCount, difficulty, rng: mulberry32(seed) });
    assert.equal(c.phase, 'choosing');
    assert.equal(c.state.players.length, botCount + 1);
    assert.ok(c.logs.some((l) => /对局开始/.test(l.text)));
    let previousRound = c.state.round;
    drive(c, mulberry32(seed + 100));
    assert.equal(c.phase, 'gameover', `${botCount}/${difficulty} should finish`);
    assert.equal(c.state.status, 'gameover');
    assert.equal(c.state.ranking.length, botCount + 1);
    assert.ok(c.state.ranking.every((row) => Number.isInteger(row.rank) && row.rank >= 1));
    assert.ok(c.state.players.every((player) => player.rank !== null));
    assert.ok(c.logs.some((l) => /本局结束/.test(l.text)));
    assert.ok(c.logs.some((l) => /出局/.test(l.text)));
    assert.equal(c.getHumanLegalActions().length, 0);
    assert.ok(c.state.round >= previousRound);
    assert.ok(c.logs.every((entry, index) => index === 0 || entry.id > c.logs[index - 1].id));
  }
});

test('controller rejects illegal or out-of-phase actions without consuming the turn', () => {
  const c = new Controller({ botCount: 1, difficulty: 'normal', rng: mulberry32(2) });
  assert.throws(() => c.submitHumanAction({ type: 'bomb' }), /5 发/);
  assert.equal(c.phase, 'choosing');
  assert.throws(() => c.advanceResolution(), /结算阶段/);
  assert.throws(() => c.nextRound(), /下一回合/);
  const action = c.getHumanLegalActions().find((a) => a.type === 'gather');
  c.submitHumanAction(action);
  assert.equal(c.phase, 'resolving');
  assert.throws(() => c.submitHumanAction({ type: 'gather' }), /不.*提交|不是行动提交|当前/);
  let guard = 0;
  while (c.phase === 'resolving' && guard < 50) { c.advanceResolution(); guard += 1; }
  assert.ok(['round-end', 'gameover'].includes(c.phase));
});

test('after the human is eliminated with robots still alive, the controller continues automatically', () => {
  const c = new Controller({ botCount: 2, difficulty: 'easy', rng: mulberry32(18) });
  const humanRng = mulberry32(118);
  let sawDeadHumanWithGameStillRunning = false;
  let guard = 0;
  while (c.phase !== 'gameover' && guard < 5000) {
    guard += 1;
    if (c.phase === 'choosing') {
      c.submitHumanAction(AI.chooseAction(c.state, 'p0', { difficulty: 'normal', rng: humanRng }));
    } else if (c.phase === 'resolving') {
      c.advanceResolution();
    } else if (c.phase === 'round-end') {
      if (!c.getHumanPlayer().alive) {
        sawDeadHumanWithGameStillRunning = true;
        assert.ok(c.state.players.filter((player) => player.alive).length >= 2);
        c.nextRound();
        assert.equal(c.phase, 'resolving', 'dead-human rounds should begin bot resolution without asking for input');
        assert.equal(c.getHumanLegalActions().length, 0);
      } else {
        c.nextRound();
      }
    }
  }
  assert.equal(c.phase, 'gameover');
  assert.equal(sawDeadHumanWithGameStillRunning, true, 'this seeded game should exercise the dead-human auto path');
  assert.equal(c.state.ranking.length, 3);
  assert.equal(c.getHumanLegalActions().length, 0);
});
