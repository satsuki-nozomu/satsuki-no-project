'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../assets/games/punch/rules.js');
const AI = require('../assets/games/punch/ai.js');
const Controller = require('../assets/games/punch/controller.js');

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function get(s, id) { return Rules.getPlayer(s, id); }

function setPlayer(s, id, patch) {
  const p = get(s, id);
  Object.assign(p, patch);
  if (patch.level !== undefined) s.roundStartLevels[id] = patch.level;
  return p;
}

function giveWeapon(s, id, level, weaponState) {
  setPlayer(s, id, {
    level: level,
    equipped: level >= 2 ? level : null,
    weaponState: level >= 2 ? (weaponState || Rules.initialWeaponState(level)) : {}
  });
}

function makeDuel(options = {}) {
  const s = Rules.createGame({ botCount: 1, config: options.config });
  giveWeapon(s, 'p0', options.p0Level || 1);
  giveWeapon(s, 'p1', options.p1Level || 1);
  if (options.p0Height) get(s, 'p0').height = options.p0Height;
  if (options.p1Height) get(s, 'p1').height = options.p1Height;
  return s;
}

function commit(s, winners, ordered, direction = 'forward') {
  return Rules.commitActionOrder(s, { winners: winners || ['p0'], orderedWinners: ordered || winners || ['p0'], direction });
}

function solo(s) {
  return commit(s, ['p0'], ['p0'], 'forward');
}

function legal(s, actorId = s.currentActorId) {
  return Rules.generateLegalActions(s, actorId);
}

function matching(s, type, predicate = () => true) {
  return legal(s).filter((a) => a.type === type && predicate(a));
}

function one(s, type, predicate = () => true) {
  const list = matching(s, type, predicate);
  assert.ok(list.length >= 1, `expected legal action ${type}; legal types: ${legal(s).map((a) => a.type).join(', ')}`);
  return list[0];
}

function doAction(s, type, predicate = () => true) {
  return Rules.applyAction(s, one(s, type, predicate));
}

function nextTurn(s) {
  assert.equal(s.status, 'turn-complete', 'expected turn-complete');
  return Rules.nextTurn(s);
}

function nextSolo(s, actor = 'p0') {
  return commit(nextTurn(s), [actor], [actor], 'forward');
}

test('createGame: defaults, mode selection and validation', () => {
  const s = Rules.createGame({ botCount: 3 });
  assert.equal(s.players.length, 4);
  assert.equal(s.mode, 'multi');
  assert.equal(s.status, 'awaiting-rps');
  assert.equal(s.round, 1);
  assert.equal(s.turn, 1);
  assert.equal(s.config.board.cols, 3);
  assert.equal(s.config.board.rows, 3);
  assert.equal(s.config.board.maxHeight, 6);
  assert.equal(s.config.hardMode, false);
  assert.deepEqual(s.roundEliminationOrder, []);
  assert.equal(Rules.createGame({ botCount: 2, config: { hardMode: true } }).config.hardMode, true);
  assert.ok(s.players.every((p) => p.level === 1 && p.alive && p.height === 0 && p.equipped === null));
  assert.equal(new Set(s.players.map((p) => `${p.x},${p.y}`)).size, 4);
  assert.equal(Rules.createGame({ botCount: 1 }).mode, 'duel');
  assert.equal(Rules.createGame({ botCount: 6 }).players.length, 7);
  assert.throws(() => Rules.createGame({ botCount: 0 }));
  assert.throws(() => Rules.createGame({ botCount: 7 }));
});

test('resolveRps: standard wins, multi-winner groups, ties and cycles', () => {
  assert.deepEqual(Rules.resolveRps({ p0: 'rock', p1: 'scissors' }).winners, ['p0']);
  assert.deepEqual(Rules.resolveRps({ p0: 'paper', p1: 'rock' }).winners, ['p0']);
  assert.deepEqual(Rules.resolveRps({ p0: 'scissors', p1: 'paper' }).winners, ['p0']);
  assert.equal(Rules.resolveRps({ p0: 'rock', p1: 'rock' }).tie, true);
  assert.equal(Rules.resolveRps({ p0: 'rock', p1: 'paper', p2: 'scissors' }).tie, true);
  const multi = Rules.resolveRps({ p0: 'rock', p1: 'scissors', p2: 'rock', p3: 'scissors' });
  assert.equal(multi.tie, false);
  assert.deepEqual(multi.winners, ['p0', 'p2']);
  assert.deepEqual(multi.losers, ['p1', 'p3']);
  assert.equal(multi.winningGesture, 'rock');
  assert.throws(() => Rules.resolveRps({ p0: 'rock', p1: 'fire' }));
});

test('commitActionOrder: decides forward/reverse and marks first-move protection inputs', () => {
  const s = Rules.createGame({ botCount: 2 });
  const forward = commit(s, ['p0', 'p2', 'p1'], ['p2', 'p0', 'p1'], 'forward');
  assert.deepEqual(forward.turnOrder, ['p2', 'p0', 'p1']);
  assert.equal(forward.currentActorId, 'p2');
  assert.equal(forward.losers.length, 0);
  assert.equal(Rules.isProtectedFromLethal(forward, get(forward, 'p0')), true);
  const reverse = commit(s, ['p0', 'p2', 'p1'], ['p2', 'p0', 'p1'], 'reverse');
  assert.deepEqual(reverse.turnOrder, ['p1', 'p0', 'p2']);
  assert.deepEqual(reverse.losers, []);
  assert.throws(() => commit(s, ['p0'], ['p1'], 'forward'));
  assert.throws(() => commit(Rules.createGame({ botCount: 1 }), ['p0'], ['p0'], 'sideways'));
});

test('first-move protection: pending winners can be stunned but not killed; later actors can kill earlier actors', () => {
  const s = Rules.createGame({ botCount: 1 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p0', { fistState: 'dazed' });
  setPlayer(s, 'p1', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  const start = commit(s, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  assert.equal(matching(start, 'fist-kill', (a) => a.targetId === 'p1').length, 0, 'p0 cannot kill pending winner p1');
  const afterPass = doAction(start, 'pass');
  assert.equal(afterPass.state.currentActorId, 'p1');
  assert.equal(get(afterPass.state, 'p0').hasActed, true);
  const kill = matching(afterPass.state, 'fist-kill', (a) => a.targetId === 'p0');
  assert.equal(kill.length, 1, 'p1 may kill p0 after p0 acted');
  // Non-lethal status steps are legal against a pending (protected) winner.
  const s2 = Rules.createGame({ botCount: 1 });
  setPlayer(s2, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s2, 'p1', { x: 1, y: 1, height: 0 });
  const st = commit(s2, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  const stunned = doAction(st, 'fist-stun', (a) => a.targetId === 'p1');
  assert.equal(get(stunned.state, 'p1').fistState, 'stunned');
  assert.equal(get(stunned.state, 'p1').alive, true);
});

test('fist path: stun → daze → kill; invalid jump is rejected; daze recovery returns to stun', () => {
  const s = makeDuel({ p0Level: 1, p1Level: 1 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  assert.equal(matching(st, 'fist-kill').length, 0);
  assert.equal(matching(st, 'fist-daze').length, 0);
  st = doAction(st, 'fist-stun', (a) => a.targetId === 'p1').state;
  assert.equal(get(st, 'p1').fistState, 'stunned');
  st = doAction(nextSolo(st), 'fist-daze', (a) => a.targetId === 'p1').state;
  assert.equal(get(st, 'p1').fistState, 'dazed');
  st = doAction(nextSolo(st), 'fist-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(st, 'p1').alive, false);
  assert.equal(get(st, 'p0').eliminationsRound, 1);
  assert.equal(st.status, 'round-end');
  assert.equal(get(st, 'p0').level, 2);
  const invalid = makeDuel({ p0Level: 1, p1Level: 1 });
  setPlayer(invalid, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(invalid, 'p1', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  const bad = solo(invalid);
  assert.throws(() => Rules.applyAction(bad, { id: 'fist-daze|p0|p1|||' }));
});

test('recovery: stun/daze and slash are independent paths; one action recovers only one path', () => {
  const s = makeDuel({ p0Level: 2 });
  setPlayer(s, 'p0', { equipped: null, weaponState: {}, fistState: 'dazed', slashed: true });
  setPlayer(s, 'p1', { x: 0, y: 0, height: 0 });
  const st = solo(s);
  const rec = matching(st, 'recover');
  assert.equal(rec.length, 2);
  assert.deepEqual(rec.map((a) => a.path).sort(), ['fist', 'slash']);
  const afterFist = Rules.applyAction(st, rec.find((a) => a.path === 'fist')).state;
  assert.equal(get(afterFist, 'p0').fistState, 'stunned');
  assert.equal(get(afterFist, 'p0').slashed, true);
  const afterSlash = Rules.applyAction(st, rec.find((a) => a.path === 'slash')).state;
  assert.equal(get(afterSlash, 'p0').fistState, 'dazed');
  assert.equal(get(afterSlash, 'p0').slashed, false);
  // A stunned player alone recovers to none; a slashed player alone removes slash.
  const s2 = makeDuel(); setPlayer(s2, 'p0', { fistState: 'stunned' }); setPlayer(s2, 'p1', { x: 0, y: 0 });
  const r2 = doAction(solo(s2), 'recover', (a) => a.path === 'fist');
  assert.equal(get(r2.state, 'p0').fistState, 'none');
  const s3 = makeDuel(); setPlayer(s3, 'p0', { slashed: true }); setPlayer(s3, 'p1', { x: 0, y: 0 });
  const r3 = doAction(solo(s3), 'recover', (a) => a.path === 'slash');
  assert.equal(get(r3.state, 'p0').slashed, false);
});

test('small knife coexists with fist path; big knife and black hole are close one-step kills', () => {
  const knife = makeDuel({ p0Level: 2, p1Level: 1 });
  setPlayer(knife, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(knife, 'p1', { x: 1, y: 1, height: 0, fistState: 'stunned' });
  let st = solo(knife);
  assert.equal(matching(st, 'knife-kill').length, 0);
  st = doAction(st, 'knife-slash', (a) => a.targetId === 'p1').state;
  assert.equal(get(st, 'p1').slashed, true);
  assert.equal(get(st, 'p1').fistState, 'stunned');
  // both paths present: p1 (when active) may recover either one
  const recoverState = nextSolo(st, 'p1');
  const rec = legal(recoverState).filter((a) => a.type === 'recover');
  assert.equal(rec.length, 2);
  const killed = doAction(nextSolo(st), 'knife-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(killed, 'p1').alive, false);
  // big knife
  const big = makeDuel({ p0Level: 3 });
  setPlayer(big, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(big, 'p1', { x: 1, y: 1, height: 0 });
  assert.equal(matching(solo(big), 'bigKnife-kill').length, 1);
  setPlayer(big, 'p1', { x: 2, y: 2 });
  assert.equal(matching(solo(big), 'bigKnife-kill').length, 0);
  // black hole
  const bh = makeDuel({ p0Level: 9 });
  setPlayer(bh, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(bh, 'p1', { x: 1, y: 1, height: 0 });
  const out = doAction(solo(bh), 'blackHole-kill').state;
  assert.equal(get(out, 'p1').alive, false);
  assert.equal(out.status, 'round-end');
});

test('fist and small knife are close-range for every step, not just for the final death', () => {
  const f = makeDuel({ p0Level: 1 });
  setPlayer(f, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(f, 'p1', { x: 0, y: 0, height: 0, fistState: 'dazed' });
  let fs = solo(f);
  assert.equal(matching(fs, 'fist-stun').length, 0);
  assert.equal(matching(fs, 'fist-daze').length, 0);
  assert.equal(matching(fs, 'fist-kill').length, 0, 'a distant dazed target is not in fist range');
  setPlayer(fs, 'p1', { x: 1, y: 1, height: 1 });
  assert.equal(matching(fs, 'fist-kill').length, 0, 'same horizontal but different height is not fist range');
  setPlayer(fs, 'p1', { height: 0 });
  assert.equal(matching(fs, 'fist-kill').length, 1);
  const k = makeDuel({ p0Level: 2 });
  setPlayer(k, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(k, 'p1', { x: 0, y: 0, height: 0 });
  let ks = solo(k);
  assert.equal(matching(ks, 'knife-slash').length, 0, 'knife slash is also close-range');
  setPlayer(ks, 'p1', { x: 1, y: 1, height: 0 });
  ks = doAction(ks, 'knife-slash', (a) => a.targetId === 'p1').state;
  ks = nextSolo(ks);
  setPlayer(ks, 'p1', { x: 2, y: 2 });
  assert.equal(matching(ks, 'knife-kill').length, 0, 'knife death is close-range too');
  setPlayer(ks, 'p1', { x: 1, y: 1 });
  assert.equal(matching(ks, 'knife-kill').length, 1);
});

test('an aimed player can spend one action to break one shooter\'s aim; each shooter needs a separate action', () => {
  const s = Rules.createGame({ botCount: 2 });
  setPlayer(s, 'p1', { level: 4, equipped: 4, weaponState: { loaded: true, chambered: true, aimTargetId: 'p0' }, x: 0, y: 0, height: 0 });
  setPlayer(s, 'p2', { level: 4, equipped: 4, weaponState: { loaded: true, chambered: true, aimTargetId: 'p0' }, x: 2, y: 2, height: 0 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  const breaks = matching(st, 'breakAim');
  assert.equal(breaks.length, 2);
  assert.deepEqual(breaks.map((a) => a.targetId).sort(), ['p1', 'p2']);
  assert.ok(breaks.every((a) => a.log.includes('解除了') && a.detail.includes('单次只解除这一名')));
  st = Rules.applyAction(st, breaks.find((a) => a.targetId === 'p1')).state;
  assert.equal(get(st, 'p1').weaponState.aimTargetId, null);
  assert.equal(get(st, 'p2').weaponState.aimTargetId, 'p0');
  assert.equal(get(st, 'p0').hasActed, true);
  st = nextSolo(st);
  assert.equal(matching(st, 'breakAim').length, 1);
  st = doAction(st, 'breakAim', (a) => a.targetId === 'p2').state;
  assert.equal(get(st, 'p2').weaponState.aimTargetId, null);
  st = nextSolo(st);
  assert.equal(matching(st, 'breakAim').length, 0, 'both aims have been broken');
  assert.ok(legal(st).some((a) => a.type === 'pass'), 'breaking aim consumes the action but the turn continues normally');
});

test('pistol: load, chamber, aim, kill; range only applies to aim and death; aim can switch and persists', () => {
  const s = makeDuel({ p0Level: 4 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  assert.deepEqual([...new Set(legal(st).filter((a) => a.type.startsWith('pistol-')).map((a) => a.type))].sort(), ['pistol-load']);
  st = doAction(st, 'pistol-load').state;
  st = doAction(nextSolo(st), 'pistol-chamber').state;
  assert.equal(get(st, 'p0').weaponState.chambered, true);
  st = nextSolo(st);
  setPlayer(st, 'p1', { x: 2, y: 2 });
  assert.equal(matching(st, 'pistol-aim').length, 0, 'pistol aim requires same height and same cell');
  assert.equal(matching(st, 'pistol-kill').length, 0);
  setPlayer(st, 'p1', { x: 1, y: 1 });
  st = doAction(st, 'pistol-aim', (a) => a.targetId === 'p1').state;
  setPlayer(st, 'p1', { x: 0, y: 0 });
  st = nextSolo(st);
  assert.equal(matching(st, 'pistol-kill').length, 0, 'aim persists but death needs range');
  setPlayer(st, 'p1', { x: 1, y: 1 });
  const killed = doAction(st, 'pistol-kill').state;
  assert.equal(get(killed, 'p1').alive, false);
  assert.equal(killed.status, 'round-end');
  // Re-aim switches target using three-player state.
  const s3 = Rules.createGame({ botCount: 2 });
  giveWeapon(s3, 'p0', 4, { loaded: true, chambered: true, aimTargetId: null });
  setPlayer(s3, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s3, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(s3, 'p2', { x: 1, y: 1, height: 0 });
  let t = solo(s3);
  t = doAction(t, 'pistol-aim', (a) => a.targetId === 'p1').state;
  t = nextSolo(t);
  assert.equal(matching(t, 'pistol-aim', (a) => a.targetId === 'p1').length, 0);
  t = doAction(t, 'pistol-aim', (a) => a.targetId === 'p2').state;
  assert.equal(get(t, 'p0').weaponState.aimTargetId, 'p2');
  // Killing target p2 leaves p1 alive, so the turn continues to turn-complete and weapon resets by default.
  t = nextSolo(t);
  const after = doAction(t, 'pistol-kill', (a) => a.targetId === 'p2').state;
  assert.equal(after.status, 'turn-complete');
  assert.equal(get(after, 'p0').weaponState.loaded, false);
});

test('gatling and tank ignore range/height; baton charge is persistent and death is close', () => {
  const g = makeDuel({ p0Level: 5 });
  setPlayer(g, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(g, 'p1', { x: 0, y: 0, height: 5 });
  let st = solo(g);
  st = doAction(st, 'gatling-load').state; st = doAction(nextSolo(st), 'gatling-chamber').state;
  st = nextSolo(st);
  const gk = doAction(st, 'gatling-aim', (a) => a.targetId === 'p1');
  assert.equal(gk.action.type, 'gatling-aim');
  const gd = nextSolo(gk.state);
  const gout = doAction(gd, 'gatling-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(gout, 'p1').alive, false);
  const t = makeDuel({ p0Level: 7 });
  setPlayer(t, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(t, 'p1', { x: 2, y: 2, height: 4 });
  let ts = solo(t); ts = doAction(ts, 'tank-load').state;
  ts = nextSolo(ts);
  const ta = doAction(ts, 'tank-aim', (a) => a.targetId === 'p1').state;
  const to = doAction(nextSolo(ta), 'tank-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(to, 'p1').alive, false);
  const b = makeDuel({ p0Level: 6 });
  setPlayer(b, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(b, 'p1', { x: 0, y: 0, height: 0 });
  let bs = solo(b);
  bs = doAction(bs, 'baton-charge').state;
  assert.equal(get(bs, 'p0').weaponState.charged, true);
  bs = nextSolo(bs);
  assert.equal(matching(bs, 'baton-kill').length, 0, 'baton death requires same cell');
  setPlayer(bs, 'p1', { x: 1, y: 1 });
  const bout = doAction(bs, 'baton-kill').state;
  assert.equal(get(bout, 'p1').alive, false);
});

test('plane: load only on the ground; death only above on same horizontal position; ascent rules are configurable', () => {
  const s = makeDuel({ p0Level: 8 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  assert.equal(matching(st, 'plane-load').length, 1, 'an unloaded plane may reload on the ground');
  st = doAction(st, 'plane-load').state;
  st = nextSolo(st);
  assert.equal(matching(st, 'plane-kill').length, 0, 'must be strictly above target');
  setPlayer(st, 'p0', { height: 2 });
  const kill = doAction(st, 'plane-kill', (a) => a.targetId === 'p1');
  assert.equal(get(kill.state, 'p1').alive, false);
  const s2 = makeDuel({ p0Level: 8 });
  setPlayer(s2, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(s2, 'p1', { x: 0, y: 0, height: 0 });
  const st2 = solo(s2);
  assert.equal(matching(st2, 'plane-load').length, 0, 'an unloaded plane cannot reload away from the ground');
  assert.equal(matching(st2, 'ascend').length, 1, 'at H2 of 6 an ascent is legal');
  setPlayer(s2, 'p0', { height: 0 });
  assert.equal(matching(solo(s2), 'plane-load').length, 1, 'returning to H0 makes reloading legal again');
  let top = makeDuel({ p0Level: 8 });
  setPlayer(top, 'p0', { x: 1, y: 1, height: 6 }); setPlayer(top, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(top), 'ascend').length, 0, 'cannot ascend past maxHeight');
});

test('ascend: must actually hold a high-tier weapon by default, looser level-only switch, max height; descend and kick', () => {
  let s = makeDuel({ p0Level: 8 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 0, y: 0, height: 0 });
  let st = solo(s);
  assert.equal(matching(st, 'ascend').length, 1);
  let sNo = makeDuel({ p0Level: 8 });
  setPlayer(sNo, 'p0', { equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
  setPlayer(sNo, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(sNo), 'ascend').length, 0, 'level 8 alone is not enough under the literal “已拿起” rule');
  const cfg = { ascendRequiresEquippedHighTier: false };
  let s2 = makeDuel({ p0Level: 8, config: cfg });
  setPlayer(s2, 'p0', { equipped: null, weaponState: {}, x: 1, y: 1, height: 0 }); setPlayer(s2, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(s2), 'ascend').length, 1, 'level-only mode permits ascending while unarmed');
  s2 = makeDuel({ p0Level: 8, config: cfg });
  setPlayer(s2, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(s2, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(s2), 'ascend').length, 1);
  let top = makeDuel({ p0Level: 8 });
  setPlayer(top, 'p0', { x: 1, y: 1, height: 6 }); setPlayer(top, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(top), 'ascend').length, 0);
  // descend self
  let d = makeDuel(); setPlayer(d, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(d, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(d), 'descendSelf').length, 1);
  const dd = doAction(solo(d), 'descendSelf').state;
  assert.equal(get(dd, 'p0').height, 1);
  // descend other: same horizontal, may differ height; H0 default blocked
  let o = Rules.createGame({ botCount: 2 });
  setPlayer(o, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(o, 'p1', { x: 1, y: 1, height: 1 }); setPlayer(o, 'p2', { x: 1, y: 1, height: 0 });
  let os = solo(o);
  assert.equal(matching(os, 'descendOther', (a) => a.targetId === 'p1').length, 1);
  assert.equal(matching(os, 'descendOther', (a) => a.targetId === 'p2').length, 0);
  const od = doAction(os, 'descendOther', (a) => a.targetId === 'p1').state;
  assert.equal(get(od, 'p1').height, 0);
  const o2 = Rules.createGame({ botCount: 2, config: { descendOtherRequiresPositiveHeight: false } });
  setPlayer(o2, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(o2, 'p1', { x: 1, y: 1, height: 0 }); setPlayer(o2, 'p2', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(o2), 'descendOther', (a) => a.targetId === 'p1').length, 1);
  // kick: multi only, target shares an exact cell with someone, dest empty at same height
  let k = Rules.createGame({ botCount: 2 });
  setPlayer(k, 'p0', { x: 1, y: 1, height: 1 }); setPlayer(k, 'p1', { x: 1, y: 1, height: 1 }); setPlayer(k, 'p2', { x: 1, y: 1, height: 1 });
  let ks = solo(k);
  const kicks = matching(ks, 'kick');
  assert.equal(kicks.length, 2 * 8);
  assert.ok(kicks.every((a) => a.dest.height === 1 && Rules.cellOccupants(ks, a.dest.x, a.dest.y, a.dest.height).length === 0));
  const kicked = Rules.applyAction(ks, kicks[0]).state;
  assert.equal(get(kicked, 'p1').height, 1);
  assert.notEqual(get(kicked, 'p1').x + ',' + get(kicked, 'p1').y, '1,1');
  assert.equal(matching(solo(makeDuel()), 'kick').length, 0, 'duel has no kick');
});

test('super black: spread is permanent; kills all eligible others at same cell; protection policy skip/block', () => {
  let s = Rules.createGame({ botCount: 2 });
  giveWeapon(s, 'p0', 10);
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(s, 'p1', { x: 1, y: 1, height: 0 }); setPlayer(s, 'p2', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  assert.equal(matching(st, 'superBlack-kill').length, 0);
  st = doAction(st, 'superBlack-disperse').state;
  assert.equal(get(st, 'p0').weaponState.dispersed, true);
  st = nextSolo(st);
  const kill = one(st, 'superBlack-kill');
  assert.deepEqual(kill.targetIds.slice().sort(), ['p1', 'p2']);
  const out = Rules.applyAction(st, kill).state;
  assert.equal(get(out, 'p0').alive, true);
  assert.equal(get(out, 'p1').alive, false);
  assert.equal(get(out, 'p2').alive, false);
  assert.equal(get(out, 'p0').weaponState.dispersed, true, 'spread remains after firing');
  assert.equal(get(out, 'p0').eliminationsRound, 2);
  // protection skip: p0 and p1 both winners; p1 not yet acted; p2 is loser. Only p2 may die.
  let p = Rules.createGame({ botCount: 2 });
  giveWeapon(p, 'p0', 10, { dispersed: true });
  setPlayer(p, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(p, 'p1', { x: 1, y: 1, height: 0 }); setPlayer(p, 'p2', { x: 1, y: 1, height: 0 });
  p = commit(p, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  const skip = one(p, 'superBlack-kill');
  assert.deepEqual(skip.targetIds, ['p2']);
  const outSkip = Rules.applyAction(p, skip).state;
  assert.equal(get(outSkip, 'p1').alive, true);
  assert.equal(get(outSkip, 'p2').alive, false);
  // block policy: any protected in area makes the area death unavailable
  let b = Rules.createGame({ botCount: 2, config: { superBlackProtectedPolicy: 'block' } });
  giveWeapon(b, 'p0', 10, { dispersed: true });
  setPlayer(b, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(b, 'p1', { x: 1, y: 1, height: 0 }); setPlayer(b, 'p2', { x: 1, y: 1, height: 0 });
  b = commit(b, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  assert.equal(matching(b, 'superBlack-kill').length, 0);
});

test('sun: aim and death require being at least one layer above; aim persists when condition breaks', () => {
  const s = makeDuel({ p0Level: 11 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(s, 'p1', { x: 0, y: 0, height: 0 });
  let st = solo(s);
  st = doAction(st, 'sun-aim', (a) => a.targetId === 'p1').state;
  st = nextSolo(st);
  setPlayer(st, 'p0', { height: 0 });
  assert.equal(matching(st, 'sun-kill').length, 0);
  assert.equal(get(st, 'p0').weaponState.aimTargetId, 'p1');
  assert.equal(matching(st, 'sun-aim', (a) => a.targetId === 'p1').length, 0);
  setPlayer(st, 'p0', { height: 1 });
  const killed = doAction(st, 'sun-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(killed, 'p1').alive, false);
  // If target rises above the sun holder, aim still exists but death is unavailable; target can be anywhere horizontally.
  const t = makeDuel({ p0Level: 11 });
  setPlayer(t, 'p0', { x: 1, y: 1, height: 2 }); setPlayer(t, 'p1', { x: 0, y: 0, height: 3 });
  assert.equal(matching(solo(t), 'sun-aim', (a) => a.targetId === 'p1').length, 0);
});

test('gold finger: debuff is last action → next turn first action death; interruptions clear it; protection applies', () => {
  let s = makeDuel({ p0Level: 12, p1Level: 12 });
  setPlayer(s, 'p1', { x: 0, y: 0, height: 4 });
  let st = solo(s);
  assert.equal(matching(st, 'gold-debuff').length, 1);
  st = doAction(st, 'gold-debuff', (a) => a.targetId === 'p1').state;
  assert.equal(st.status, 'turn-complete');
  assert.deepEqual(get(st, 'p0').goldDebuff, { targetId: 'p1' });
  let next = nextSolo(st);
  assert.equal(matching(next, 'gold-kill', (a) => a.targetId === 'p1').length, 1);
  const out = doAction(next, 'gold-kill', (a) => a.targetId === 'p1').state;
  assert.equal(get(out, 'p1').alive, false);
  assert.equal(get(out, 'p0').exited, true);
  assert.equal(get(out, 'p0').rank, 1);
  assert.equal(out.status, 'gameover');
  assert.equal(out.roundSummary.ranking.length, 2);
  assert.equal(out.roundSummary.ranking[1].name, '机器人 1');

  // Any other player's action clears the chain.
  let s3 = makeDuel({ p0Level: 12, p1Level: 12 });
  s3 = solo(s3);
  s3 = Rules.applyAction(s3, one(s3, 'gold-debuff')).state;
  s3 = nextTurn(s3);
  s3 = commit(s3, ['p1'], ['p1'], 'forward');
  s3 = Rules.applyAction(s3, one(s3, 'pass')).state;
  assert.equal(get(s3, 'p0').goldDebuff, null);
  // The gold player choosing a non-death action next turn also clears its own chain.
  let s4 = makeDuel({ p0Level: 12, p1Level: 12 });
  s4 = solo(s4);
  s4 = Rules.applyAction(s4, one(s4, 'gold-debuff')).state;
  s4 = nextSolo(s4);
  s4 = Rules.applyAction(s4, one(s4, 'pass')).state;
  assert.equal(get(s4, 'p0').goldDebuff, null);
  // If next turn both win and p0 acts first, p1 is protected: no gold kill; p0 can only break the chain.
  let s5 = makeDuel({ p0Level: 12, p1Level: 12 });
  s5 = solo(s5);
  s5 = Rules.applyAction(s5, one(s5, 'gold-debuff')).state;
  s5 = commit(nextTurn(s5), ['p0', 'p1'], ['p0', 'p1'], 'forward');
  assert.equal(matching(s5, 'gold-kill').length, 0);
  assert.equal(matching(s5, 'gold-debuff').length, 0);
});

test('UI status texts: eliminated players do not show stale physical states; game over uses final status', () => {
  const ended = Rules.createGame({ botCount: 1 });
  const p0 = get(ended, 'p0'); const p1 = get(ended, 'p1');
  p0.level = 12; p1.level = 12;
  p0.rank = 1; p0.exited = true; p0.alive = false; p0.fistState = 'dazed'; p0.slashed = true;
  p1.rank = 2; p1.alive = true; p1.fistState = 'dazed';
  ended.status = 'gameover';
  assert.deepEqual(Rules.playerStatusTexts(ended, p0), ['金指优胜，已退出后续对局']);
  assert.deepEqual(Rules.playerStatusTexts(ended, p1), ['最后一名 · 对局结束']);
  const roundEnd = Rules.createGame({ botCount: 1 });
  const q1 = get(roundEnd, 'p1'); q1.alive = false; q1.fistState = 'dazed'; q1.slashed = true;
  roundEnd.status = 'round-end';
  assert.deepEqual(Rules.playerStatusTexts(roundEnd, q1), ['本轮出局，下一轮重新参加']);
});

test('gold victory timing/purity switches; multiplayer upgrades and round reset', () => {
  // Reaching gold at settlement does not win by default; can win immediately when configured.
  function sunKillAtEleven(config) {
    const s = makeDuel({ p0Level: 11, config });
    setPlayer(s, 'p0', { weaponState: { aimTargetId: 'p1' } });
    setPlayer(s, 'p1', { height: 0 }); get(s, 'p0').height = 1;
    return Rules.applyAction(solo(s), one(solo(s), 'sun-kill')).state;
  }
  const defaultReach = sunKillAtEleven();
  assert.equal(get(defaultReach, 'p0').level, 12);
  assert.equal(get(defaultReach, 'p0').exited, false);
  assert.equal(defaultReach.status, 'round-end');
  const immediate = sunKillAtEleven({ goldWinImmediateOnReach: true });
  assert.equal(get(immediate, 'p0').exited, true);
  assert.equal(immediate.status, 'gameover');
  // Default requires the gold player to have personally eliminated every other participant.
  function twoKills(config) {
    const s = Rules.createGame({ botCount: 2, config });
    giveWeapon(s, 'p0', 12, null);
    setPlayer(s, 'p0', { equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
    setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p2', { x: 1, y: 1, height: 0, fistState: 'dazed' });
    get(s, 'p1').fistState = 'dazed';
    let st = commit(s, ['p0', 'p1'], ['p1', 'p0'], 'forward');
    // p1 kills p2, then p0 kills p1 (p0 was gold at round start, but only 1 of the 2 kills is theirs).
    st = Rules.applyAction(st, one(st, 'fist-kill', (a) => a.targetId === 'p2')).state;
    assert.equal(st.currentActorId, 'p0');
    setPlayer(st, 'p1', { fistState: 'dazed' });
    st = Rules.applyAction(st, one(st, 'fist-kill', (a) => a.targetId === 'p1')).state;
    return st;
  }
  const strict = twoKills();
  assert.equal(strict.roundSummary.goldWinnerId, null);
  assert.equal(strict.status, 'round-end');
  const loose = twoKills({ goldWinRequiresAllKills: false });
  assert.equal(loose.roundSummary.goldWinnerId, 'p0');
  // Multi all-kill-count: both p1 (dead) and p0 gain their kill counts; survivor-only leaves p1 at level 1.
  const multi = Rules.createGame({ botCount: 2 });
  setPlayer(multi, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(multi, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(multi, 'p2', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  get(multi, 'p1').fistState = 'dazed';
  let ms = commit(multi, ['p0', 'p1'], ['p1', 'p0'], 'forward');
  ms = Rules.applyAction(ms, one(ms, 'fist-kill', (a) => a.targetId === 'p2')).state;
  setPlayer(ms, 'p1', { fistState: 'dazed' });
  ms = Rules.applyAction(ms, one(ms, 'fist-kill', (a) => a.targetId === 'p1')).state;
  assert.equal(get(ms, 'p0').level, 2);
  assert.equal(get(ms, 'p1').level, 2);
  assert.equal(get(ms, 'p2').level, 1);
  assert.equal(get(ms, 'p1').alive, false);
  const next = Rules.beginNextRound(ms);
  assert.equal(next.round, 2);
  assert.equal(next.turn, 1);
  assert.ok(next.players.every((p) => p.alive && p.level >= 1 && p.fistState === 'none' && p.slashed === false && p.equipped === null));
  assert.deepEqual(next.players.map((p) => `${p.x},${p.y}`), ['1,1', '0,0', '2,2']);
  assert.equal(get(next, 'p0').eliminationsRound, 0);
  assert.equal(get(next, 'p1').eliminationsTotal, 1);
});

test('hard mode: non-winning gold players drop by the number of players eliminated after them, floor at black hole', () => {
  function putEveryoneTogether(state) {
    for (const p of state.players) {
      p.x = 1; p.y = 1; p.height = 0; p.fistState = 'dazed';
    }
  }
  function killWithFist(state, actorId, targetId) {
    const action = Rules.generateLegalActions(state, actorId).find((a) => a.type === 'fist-kill' && a.targetId === targetId);
    assert.ok(action, `expected ${actorId} to be able to kill ${targetId}`);
    return Rules.applyAction(state, action).state;
  }
  function chainRound(botCount, hardMode, goldLevel) {
    const s = Rules.createGame({ botCount, config: { hardMode } });
    putEveryoneTogether(s);
    setPlayer(s, 'p0', { level: goldLevel });
    const botWinners = s.players.slice(1).map((p) => p.id);
    let st = commit(s, botWinners, botWinners, 'forward');
    let previous = 'p0';
    for (const actorId of botWinners) {
      st = killWithFist(st, actorId, previous);
      previous = actorId;
    }
    return st;
  }

  const four = chainRound(3, true, 12);
  assert.deepEqual(four.roundEliminationOrder, ['p0', 'p1', 'p2']);
  assert.equal(get(four, 'p0').level, 10, '12 - two players eliminated after p0 = 10');
  assert.deepEqual(four.roundSummary.demotions, [{
    playerId: 'p0', name: '你', from: 12, to: 10, drop: 2, eliminatedAfter: 2, floorReached: false
  }]);
  assert.equal(four.roundSummary.hardMode, true);
  const next = Rules.beginNextRound(four);
  assert.deepEqual(next.roundEliminationOrder, []);
  assert.equal(get(next, 'p0').level, 10);

  const six = chainRound(5, true, 12);
  assert.equal(six.roundEliminationOrder.length, 5);
  assert.equal(get(six, 'p0').level, 9, 'four players after p0: 12 - min(3,4) = 9, the black hole floor');
  assert.equal(six.roundSummary.demotions[0].eliminatedAfter, 4);
  assert.equal(six.roundSummary.demotions[0].drop, 3);
  assert.equal(six.roundSummary.demotions[0].floorReached, true);

  const standard = chainRound(3, false, 12);
  assert.equal(get(standard, 'p0').level, 12);
  assert.deepEqual(standard.roundSummary.demotions, []);

  const notGold = chainRound(3, true, 11);
  assert.equal(get(notGold, 'p0').level, 11);
  assert.deepEqual(notGold.roundSummary.demotions, []);

  // A player who only reaches gold at this round's settlement keeps it: the rule is
  // for players who were already gold when the round started.
  const promoted = Rules.createGame({ botCount: 3, config: { hardMode: true } });
  putEveryoneTogether(promoted);
  setPlayer(promoted, 'p0', { level: 11 });
  let promotedState = commit(promoted, ['p0', 'p1', 'p2'], ['p0', 'p1', 'p2'], 'forward');
  promotedState = killWithFist(promotedState, 'p0', 'p3');
  promotedState = killWithFist(promotedState, 'p1', 'p0');
  promotedState = killWithFist(promotedState, 'p2', 'p1');
  assert.deepEqual(promotedState.roundEliminationOrder, ['p3', 'p0', 'p1']);
  assert.equal(get(promotedState, 'p0').level, 12);
  assert.deepEqual(promotedState.roundSummary.demotions, []);

  // A gold winner exits with its level intact and is never a demotion target.
  const winnerState = Rules.createGame({ botCount: 2, config: { hardMode: true } });
  putEveryoneTogether(winnerState);
  setPlayer(winnerState, 'p0', { level: 12 });
  let won = commit(winnerState, ['p0'], ['p0'], 'forward');
  won = killWithFist(won, 'p0', 'p1');
  won = Rules.nextTurn(won);
  won = commit(won, ['p0'], ['p0'], 'forward');
  won = killWithFist(won, 'p0', 'p2');
  assert.equal(won.roundSummary.goldWinnerId, 'p0');
  assert.equal(get(won, 'p0').exited, true);
  assert.equal(get(won, 'p0').level, 12);
  assert.deepEqual(won.roundSummary.demotions, []);
});

test('equip always resets old progress; the weapon-drop action is gone by default', () => {
  let s = makeDuel({ p0Level: 4 });
  setPlayer(s, 'p0', { equipped: null, weaponState: { loaded: true, chambered: true, aimTargetId: 'p1' }, x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 0, y: 0, height: 0 });
  const eq = one(solo(s), 'equip');
  const afterEq = Rules.applyAction(solo(s), eq).state;
  assert.equal(get(afterEq, 'p0').equipped, 4);
  assert.equal(get(afterEq, 'p0').weaponState.loaded, false);
  const afterEqNext = nextSolo(afterEq);
  assert.equal(matching(afterEqNext, 'unequip').length, 0, 'equipped players no longer get a drop-weapon action');
  let legacy = makeDuel({ p0Level: 4, config: { allowUnarmedSwitch: true } });
  setPlayer(legacy, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(legacy, 'p1', { x: 0, y: 0, height: 0 });
  const legacyDrop = doAction(solo(legacy), 'unequip').state;
  assert.equal(get(legacyDrop, 'p0').equipped, null, 'legacy config still works for explicit opt-in');
});

test('config switches: move-in-place, kick mode basis, reset/keep weapon progress, clear aim on death, carry across rounds', () => {
  // Move to the current horizontal cell only when configured.
  let m = makeDuel({ p0Level: 4 });
  setPlayer(m, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(m, 'p1', { x: 0, y: 0, height: 0 });
  assert.equal(matching(solo(m), 'move', (a) => a.dest.x === 1 && a.dest.y === 1).length, 0);
  let m2 = makeDuel({ p0Level: 4, config: { allowMoveToCurrent: true } });
  setPlayer(m2, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(m2, 'p1', { x: 0, y: 0, height: 0 });
  const stay = one(solo(m2), 'move', (a) => a.dest.x === 1 && a.dest.y === 1);
  const afterStay = Rules.applyAction(solo(m2), stay).state;
  assert.equal(get(afterStay, 'p0').x, 1);
  assert.equal(get(afterStay, 'p0').y, 1);
  assert.equal(get(afterStay, 'p0').hasActed, true);

  // Kick and duel-mode determination can be based on players still active at round start.
  let kb = Rules.createGame({ botCount: 2, config: { kickModeBasis: 'active-at-round-start' } });
  setPlayer(kb, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(kb, 'p1', { x: 1, y: 1, height: 0 }); setPlayer(kb, 'p2', { x: 0, y: 0, height: 0 });
  kb.roundStartActiveIds = ['p0', 'p1'];
  assert.equal(matching(solo(kb), 'kick').length, 0);
  const ub = Rules.createGame({ botCount: 2, config: { upgradeModeBasis: 'active-at-round-start' } });
  giveWeapon(ub, 'p0', 3);
  setPlayer(ub, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(ub, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(ub, 'p2', { alive: false, exited: true });
  ub.roundStartActiveIds = ['p0', 'p1'];
  const ubOut = Rules.applyAction(solo(ub), one(solo(ub), 'bigKnife-kill')).state;
  assert.equal(ubOut.roundSummary.isDualRound, true);
  assert.equal(ubOut.roundSummary.awards[0].reason, 'duel-winner');
  assert.equal(ubOut.status, 'round-end');
  const ubDefault = Rules.createGame({ botCount: 2 });
  giveWeapon(ubDefault, 'p0', 3);
  setPlayer(ubDefault, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(ubDefault, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(ubDefault, 'p2', { alive: false, exited: true });
  ubDefault.roundStartActiveIds = ['p0', 'p1'];
  const ubDefaultOut = Rules.applyAction(solo(ubDefault), one(solo(ubDefault), 'bigKnife-kill')).state;
  assert.equal(ubDefaultOut.roundSummary.isDualRound, false);

  // resetWeaponAfterKill=false preserves loaded/chambered/aim state; true clears it after the death.
  function p0KillsP1(config) {
    const s = Rules.createGame({ botCount: 2, config });
    giveWeapon(s, 'p0', 4, { loaded: true, chambered: true, aimTargetId: 'p1' });
    setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p2', { x: 0, y: 0, height: 0 });
    const st = solo(s);
    return Rules.applyAction(st, one(st, 'pistol-kill', (a) => a.targetId === 'p1')).state;
  }
  const defaultAfterKill = p0KillsP1();
  assert.equal(get(defaultAfterKill, 'p0').weaponState.loaded, false);
  assert.equal(get(defaultAfterKill, 'p0').weaponState.aimTargetId, null);
  const keepAfterKill = p0KillsP1({ resetWeaponAfterKill: false });
  assert.equal(get(keepAfterKill, 'p0').weaponState.loaded, true);
  assert.equal(get(keepAfterKill, 'p0').weaponState.chambered, true);
  assert.equal(get(keepAfterKill, 'p0').weaponState.aimTargetId, 'p1');

  // clearAimOnTargetElimination=false leaves a stale but harmless aim; true clears it.
  function knifeKillsAimedTarget(config) {
    const s = Rules.createGame({ botCount: 2, config });
    giveWeapon(s, 'p0', 4, { loaded: true, chambered: true, aimTargetId: 'p2' });
    giveWeapon(s, 'p1', 3);
    setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p1', { x: 2, y: 2, height: 0 });
    setPlayer(s, 'p2', { x: 2, y: 2, height: 0 });
    const st = commit(s, ['p0', 'p1'], ['p1', 'p0'], 'forward');
    const afterKnife = Rules.applyAction(st, one(st, 'bigKnife-kill', (a) => a.targetId === 'p2')).state;
    assert.equal(afterKnife.currentActorId, 'p0');
    return afterKnife;
  }
  assert.equal(get(knifeKillsAimedTarget(), 'p0').weaponState.aimTargetId, 'p2');
  assert.equal(get(knifeKillsAimedTarget({ clearAimOnTargetElimination: true }), 'p0').weaponState.aimTargetId, null);

  // carryWeaponAcrossRounds keeps only a living, same-level player's current weapon and progress.
  function endDuel(config) {
    const s = Rules.createGame({ botCount: 1, config });
    giveWeapon(s, 'p0', 3);
    setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
    return Rules.applyAction(solo(s), one(solo(s), 'bigKnife-kill')).state;
  }
  let keptRound = endDuel({ carryWeaponAcrossRounds: true });
  assert.equal(keptRound.status, 'round-end');
  const keptLevel = get(keptRound, 'p0').level;
  setPlayer(keptRound, 'p0', { equipped: keptLevel, weaponState: { marker: 'carry-me' } }); // simulate same-level carry state
  setPlayer(keptRound, 'p1', { equipped: 3, weaponState: { marker: 'dead-player' } });
  keptRound = Rules.beginNextRound(keptRound);
  assert.equal(get(keptRound, 'p0').equipped, keptLevel);
  assert.deepEqual(get(keptRound, 'p0').weaponState, { marker: 'carry-me' });
  assert.equal(get(keptRound, 'p1').equipped, null);
  assert.deepEqual(get(keptRound, 'p1').weaponState, {});
  let droppedRound = endDuel({});
  setPlayer(droppedRound, 'p0', { equipped: get(droppedRound, 'p0').level, weaponState: { marker: 'should-drop' } });
  droppedRound = Rules.beginNextRound(droppedRound);
  assert.equal(get(droppedRound, 'p0').equipped, null);
  assert.deepEqual(get(droppedRound, 'p0').weaponState, {});

  // survivor-only multiplayer upgrades: only the last survivor receives their kill count.
  const so = Rules.createGame({ botCount: 2, config: { multiplayerUpgradeMode: 'survivor-only' } });
  setPlayer(so, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(so, 'p1', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  setPlayer(so, 'p2', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  let sos = commit(so, ['p0', 'p1'], ['p1', 'p0'], 'forward');
  sos = Rules.applyAction(sos, one(sos, 'fist-kill', (a) => a.targetId === 'p2')).state;
  setPlayer(sos, 'p1', { fistState: 'dazed' });
  sos = Rules.applyAction(sos, one(sos, 'fist-kill', (a) => a.targetId === 'p1')).state;
  assert.equal(get(sos, 'p0').level, 2);
  assert.equal(get(sos, 'p1').level, 1, 'dead p1 does not upgrade under survivor-only mode');
});

test('AI guessing: uniform gesture layer, full legal action selection, non-mutating', () => {
  let counts = { rock: 0, scissors: 0, paper: 0 };
  const rng = mulberry32(1234);
  for (let i = 0; i < 30000; i++) counts[AI.chooseGesture(rng)] += 1;
  for (const key of Object.keys(counts)) assert.ok(Math.abs(counts[key] - 10000) < 450, `${key} distribution ${counts[key]}`);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const s = Rules.createGame({ botCount: 2 });
    setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
    setPlayer(s, 'p2', { x: 0, y: 0, height: 0 });
    const st = solo(s);
    const before = JSON.stringify(st);
    const action = AI.chooseAction(st, { difficulty, rng: mulberry32(77) });
    assert.equal(JSON.stringify(st), before, 'AI must not mutate public state');
    assert.ok(legal(st).some((a) => a.id === action.id), 'AI must choose from legal actions');
  }
});

test('AI greedy priorities: takes a legal kill, advances death progress, recovers its critical state', () => {
  let s = makeDuel({ p0Level: 3 });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 }); setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  let st = solo(s);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const choice = AI.chooseAction(st, { difficulty, rng: mulberry32(8) });
    assert.equal(choice.type, 'bigKnife-kill', `${difficulty} should take the free kill`);
  }
  // No immediate kill; target's next step is the greedy value, recovery of own critical state is prioritized.
  let r = Rules.createGame({ botCount: 1 });
  setPlayer(r, 'p0', { x: 1, y: 1, height: 0, slashed: true, equipped: null, weaponState: {} });
  setPlayer(r, 'p1', { x: 0, y: 0, height: 0 });
  let rs = solo(r);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const choice = AI.chooseAction(rs, { difficulty, rng: mulberry32(9) });
    assert.equal(choice.type, 'recover', `${difficulty} should prefer clearing its own slash when nothing better exists`);
  }
  // Scenarios with multiple similar stuns produce ties; rng decides uniformly among tied maxima.
  let t = Rules.createGame({ botCount: 2 });
  setPlayer(t, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(t, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(t, 'p2', { x: 1, y: 1, height: 0 });
  const ts = solo(t);
  const scored = AI.scoreActions(ts, { difficulty: 'easy' }).sort((a, b) => b.score - a.score);
  const top = scored[0].score;
  const ties = scored.filter((r2) => Math.abs(r2.score - top) < 1e-6).map((r2) => r2.action.id);
  assert.ok(ties.length >= 2, 'expected symmetric stun choices to tie');
  const a0 = AI.chooseAction(ts, { difficulty: 'easy', rng: () => 0 });
  const a1 = AI.chooseAction(ts, { difficulty: 'easy', rng: () => 0.999999 });
  assert.notEqual(a0.id, a1.id, 'tied options are selected by rng');
  assert.ok(ties.includes(a0.id) && ties.includes(a1.id));
});

test('AI more eagerly picks up its current-tier weapon, but still takes an immediate kill first', () => {
  let s = makeDuel({ p0Level: 3 });
  setPlayer(s, 'p0', { equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  const st = solo(s);
  assert.ok(legal(st).some((a) => a.type === 'equip'));
  assert.equal(legal(st).some((a) => a.type === 'unequip'), false);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const choice = AI.chooseAction(st, { difficulty, rng: mulberry32(61) });
    assert.equal(choice.type, 'equip', `${difficulty} should pick up the current-tier weapon when no immediate kill is available`);
  }
  let lethal = makeDuel({ p0Level: 3 });
  setPlayer(lethal, 'p0', { equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
  setPlayer(lethal, 'p1', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  const lethalState = solo(lethal);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const choice = AI.chooseAction(lethalState, { difficulty, rng: mulberry32(62) });
    assert.equal(choice.type, 'fist-kill', `${difficulty} must not postpone a legal kill to equip`);
  }
});

test('AI normal/hard threat evaluation: avoids being eliminated by a pending knife holder', () => {
  let s = Rules.createGame({ botCount: 2 });
  giveWeapon(s, 'p1', 3);
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p2', { x: 0, y: 0, height: 0 });
  const st = commit(s, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  assert.equal(AI.canKillNow(st, get(st, 'p1'), get(st, 'p0')), false, 'p0 is still protected before acting');
  for (const difficulty of ['normal', 'hard']) {
    const choice = AI.chooseAction(st, { difficulty, rng: mulberry32(31) });
    assert.ok(choice.type === 'move' || choice.type === 'kick', `${difficulty} should move away or displace the pending knife holder, got ${choice.type}`);
    const after = Rules.applyAction(st, choice, { trusted: true }).state;
    assert.equal(AI.canKillNow(after, get(after, 'p1'), get(after, 'p0')), false, `${difficulty} should remove the immediate death threat`);
  }
});

test('AI uses breakAim to neutralize a direct ranged threat; easy remains purely greedy', () => {
  let s = Rules.createGame({ botCount: 2 });
  giveWeapon(s, 'p1', 4, { loaded: true, chambered: true, aimTargetId: 'p0' });
  setPlayer(s, 'p0', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p1', { x: 1, y: 1, height: 0 });
  setPlayer(s, 'p2', { x: 0, y: 0, height: 0 });
  const st = commit(s, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  assert.ok(legal(st).some((a) => a.type === 'breakAim' && a.targetId === 'p1'));
  for (const difficulty of ['normal', 'hard']) {
    const choice = AI.chooseAction(st, { difficulty, rng: mulberry32(55) });
    assert.equal(choice.type, 'breakAim');
    const after = Rules.applyAction(st, choice, { trusted: true }).state;
    assert.equal(AI.canKillNow(after, get(after, 'p1'), get(after, 'p0')), false);
  }
});

test('AI strict-gold heuristic: once only one player can still win this round, other bots concede with pass', () => {
  let s = Rules.createGame({ botCount: 2 });
  setPlayer(s, 'p0', { level: 12, equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
  setPlayer(s, 'p2', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  setPlayer(s, 'p1', { x: 0, y: 0, height: 0 });
  let st = commit(s, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  st = Rules.applyAction(st, one(st, 'fist-kill', (a) => a.targetId === 'p2')).state;
  assert.equal(st.currentActorId, 'p1');
  assert.equal(get(st, 'p0').eliminationsRound, 1);
  assert.equal(AI.goldFrontRunnerId(st), 'p0');
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const choice = AI.chooseAction(st, { difficulty, rng: mulberry32(17) });
    assert.equal(choice.type, 'pass', `${difficulty} should concede once only p0 can win this round`);
  }
  // The one possible winner is not forced to pass.
  const afterP1Pass = Rules.applyAction(st, one(st, 'pass')).state;
  assert.equal(afterP1Pass.status, 'turn-complete');
  const leaderTurn = nextSolo(afterP1Pass, 'p0');
  assert.equal(AI.goldFrontRunnerId(leaderTurn), 'p0');
  const leaderChoice = AI.chooseAction(leaderTurn, { difficulty: 'normal', rng: mulberry32(17) });
  assert.ok(legal(leaderTurn).some((a) => a.id === leaderChoice.id));
  assert.notEqual(leaderChoice.type, 'pass', 'the possible winner still actively pursues the round');
  // The concession shortcut is not used when the loose victory rule is configured.
  let loose = Rules.createGame({ botCount: 2, config: { goldWinRequiresAllKills: false } });
  setPlayer(loose, 'p0', { level: 12, equipped: null, weaponState: {}, x: 1, y: 1, height: 0 });
  setPlayer(loose, 'p2', { x: 1, y: 1, height: 0, fistState: 'dazed' });
  setPlayer(loose, 'p1', { x: 0, y: 0, height: 0 });
  let ls = commit(loose, ['p0', 'p1'], ['p0', 'p1'], 'forward');
  ls = Rules.applyAction(ls, one(ls, 'fist-kill', (a) => a.targetId === 'p2')).state;
  assert.equal(AI.goldFrontRunnerId(ls), null);
});

test('controller: hard mode option reaches game rules and is visible in the opening log', () => {
  const hard = new Controller({ botCount: 3, difficulty: 'normal', hardMode: true, rng: mulberry32(123) });
  assert.equal(hard.state.config.hardMode, true);
  assert.equal(hard.hardMode, true);
  assert.ok(hard.logs.some((l) => l.text.includes('困难模式')));
  assert.ok(hard.logs.some((l) => l.text.includes('在自己之后被淘汰')));
  hard._logRoundSummary({
    round: 1, survivorName: '机器人 1', upgrades: [], goldWinnerId: null, newRank: null,
    matchOver: false, ranking: [], isDualRound: false,
    demotions: [{ playerId: 'p0', name: '你', from: 12, to: 10, drop: 2, eliminatedAfter: 2, floorReached: false }]
  });
  assert.ok(hard.logs.some((l) => l.text.includes('困难模式掉级') && l.text.includes('本轮在自己之后被淘汰 2 人') && l.text.includes('Lv.12 → Lv.10')));

  const standard = new Controller({ botCount: 3, difficulty: 'normal', hardMode: false, rng: mulberry32(123) });
  assert.equal(standard.state.config.hardMode, false);
  assert.equal(standard.hardMode, false);
  assert.ok(standard.logs.some((l) => l.text.includes('标准模式')));
  assert.ok(standard.logs.every((l) => !l.text.includes('困难模式')));

  const viaConfig = new Controller({ botCount: 2, difficulty: 'easy', config: { hardMode: true }, rng: mulberry32(124) });
  assert.equal(viaConfig.state.config.hardMode, true);
});

test('controller: private bot gestures are fixed before human choice, and human choice cannot alter them', () => {
  const a = new Controller({ botCount: 3, difficulty: 'normal', rng: mulberry32(2026) });
  const b = new Controller({ botCount: 3, difficulty: 'normal', rng: mulberry32(2026) });
  assert.equal(a.phase, 'rps');
  const promptA = a.getRpsPrompt();
  assert.equal(promptA.scope, 'turn');
  assert.equal('botGestures' in promptA, false, 'public prompt must not expose private bot gestures');
  assert.deepEqual(JSON.parse(JSON.stringify(a.pendingRps.botGestures)), JSON.parse(JSON.stringify(b.pendingRps.botGestures)));
  a.submitRps('rock');
  b.submitRps('paper');
  for (const id of ['p1', 'p2', 'p3']) {
    assert.equal(a.lastRps.gestures.find((g) => g.playerId === id).gesture, b.lastRps.gestures.find((g) => g.playerId === id).gesture);
  }
});

function driveHuman(controller, gesturePicker, actionPicker) {
  if (controller.phase === 'rps') controller.submitRps(gesturePicker());
  else if (controller.phase === 'order-rps') controller.submitOrderGesture(gesturePicker());
  else if (controller.phase === 'direction') controller.submitDirection('forward');
  else if (controller.phase === 'action') {
    if (controller.state.currentActorId === 'p0') {
      const action = actionPicker ? actionPicker(controller.state) : AI.chooseAction(controller.state, { difficulty: controller.difficulty, rng: controller.rng });
      controller.submitHumanAction(action.id);
    } else controller.playBotAction();
  } else if (controller.phase === 'round-end') controller.nextRound();
  else throw new Error('unknown phase ' + controller.phase);
}

test('controller end-to-end: legal states only, natural logs, complete games for all difficulties', () => {
  for (const [bots, difficulty, seed] of [[1, 'easy', 1], [2, 'normal', 2], [3, 'hard', 3], [6, 'normal', 226]]) {
    const c = new Controller({ botCount: bots, difficulty, rng: mulberry32(seed) });
    let steps = 0;
    while (c.phase !== 'gameover' && steps < 120000) {
      steps += 1;
      if (c.phase === 'action') {
        const actions = legal(c.state);
        assert.ok(actions.length > 0);
        assert.equal(new Set(actions.map((a) => a.id)).size, actions.length, 'action ids must be unique');
        assert.ok(actions.some((a) => a.type === 'pass'), 'pass is always legal');
        const chosen = c.state.currentActorId === 'p0'
          ? AI.chooseAction(c.state, { difficulty, rng: c.rng })
          : null;
        if (chosen) assert.ok(actions.some((a) => a.id === chosen.id));
      }
      driveHuman(c, () => AI.chooseGesture(c.rng));
    }
    assert.equal(c.phase, 'gameover', `game should end (bots=${bots}, difficulty=${difficulty})`);
    assert.equal(c.state.ranking.length, bots + 1);
    assert.deepEqual(c.state.ranking.map((r) => r.rank), c.state.ranking.map((_, i) => i + 1));
    assert.ok(c.logs.some((l) => /被.*淘汰/.test(l.text)), 'logs should contain natural elimination sentences');
    assert.ok(c.logs.some((l) => /第 \d+ 轮结束/.test(l.text)));
    assert.equal(c.getRpsPrompt(), null);
  }
});
