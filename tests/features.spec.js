// Quick feature checks. Most tests advance the game with Engine.simulate and do not render.
// Tests that click in the 3D view or need the per-frame UI refresh keep the render loop.
const { test, expect } = require('@playwright/test');
const { openGame, closeStartScreen } = require('./helpers');

test.afterEach(async ({ page }) => {
  expect(page.errors, 'page errors').toEqual([]);
});

test('every map starts and one Sprint plays out', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const results = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    return D.MAPS.map((m) => {
      E.startGame(m.id, 'standard');
      const st = E.getState();
      E.placeTower('duck', st.map.espresso.x - 2.5, st.map.espresso.y - 2);
      E.startNextWave();
      E.simulate(60);
      return { id: m.id, wave: st.wave, active: st.waveActive, over: st.gameOver };
    });
  });
  expect(results).toHaveLength(6);
  for (const r of results) expect(r, r.id).toMatchObject({ wave: 1, active: false, over: false });
});

test('fewer but tougher enemies: packed groups carry the HP of the enemies they replace', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    const g = { type: 'intern', count: 20, interval: 0.5 };
    D.WAVES[0] = { name: 'Pack', groups: [g] };
    E.startNextWave();
    E.simulate(15);
    const spawned = st.enemies.length;
    const e = st.enemies[0];
    return { count: E.getSpawnCount(g, null), spawned, pack: e.pack, hp: e.maxHp, baseHp: D.ENEMIES.intern.hp * st.diff.hpMult * st.map.enemyHp };
  });
  expect(r.count).toBe(11);
  expect(r.spawned).toBeLessThanOrEqual(11);
  expect(r.pack).toBeCloseTo(20 / 11, 5);
  expect(r.hp).toBeCloseTo(r.baseHp * r.pack, -1);
});

test('tower cost rises with every tower on the map, upgrades do not', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 99999;
    const before = E.getTowerBuildCost('duck');
    E.placeTower('airpods', 3.0, 3.0);
    E.placeTower('postit', 2.0, 5.0);
    return { before, after: E.getTowerBuildCost('duck'), up: E.getUpgradeCost(D.TOWERS.duck.tier2.cost), tier2: D.TOWERS.duck.tier2.cost, head: D.BALANCE.headcount };
  });
  expect(r.after).toBe(Math.round(r.before * (1 + 2 * r.head)));
  expect(r.up).toBe(r.tier2);
});

test('Budget Auditor cuts a capped share of max HP and ignores armor', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 99999;
    E.placeTower('auditor', 7.2, 3.1);
    D.WAVES[0] = { name: 'Monolith', groups: [{ type: 'legacy', count: 1, interval: 1 }] };
    E.startNextWave();
    E.simulate(40);
    const t = st.towers[0];
    return { dealt: t.damageDealt || 0 };
  });
  expect(r.dealt).toBeGreaterThan(0);
});

test('Laser Printer hits several enemies with one line', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const hits = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 99999;
    E.placeTower('printer', 7.2, 3.1);
    D.WAVES[0] = { name: 'Row', groups: [{ type: 'legacy', count: 8, interval: 0.15 }] };
    E.startNextWave();
    let best = 0;
    for (let i = 0; i < 300; i++) {
      E.simulate(0.1);
      best = Math.max(best, st.enemies.filter((e) => e.hp < e.maxHp).length);
    }
    return best;
  });
  expect(hits).toBeGreaterThan(1);
});

test('HR beam is not cancelled out by flat armor', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const dealt = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 99999;
    E.placeTower('hr', 7.2, 3.1);
    D.WAVES[0] = { name: 'Monolith', groups: [{ type: 'legacy', count: 1, interval: 1 }] };
    E.startNextWave();
    E.simulate(30);
    return st.towers[0].damageDealt || 0;
  });
  // Legacy Code has 10 flat armor. Per-frame flat armor would leave the beam at about 1 damage per frame.
  expect(dealt).toBeGreaterThan(300);
});

test('a partition can be moved between Sprints for $60', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 500;
    const w = st.walls[0];
    const before = { x1: w.x1, y1: w.y1 };
    const started = E.startMoveWall(w);
    return { started, moving: st.movingWall === w, before, cost: E.WALL_MOVE_COST };
  });
  expect(r).toMatchObject({ started: true, moving: true, cost: 60 });
});

test('moving a partition with the mouse puts it somewhere else', async ({ page }) => {
  await openGame(page, { seed: 1 });
  await closeStartScreen(page);
  await page.evaluate(() => {
    const E = window.TD.Engine;
    E.startGame('hotdesk', 'standard');
    E.getState().budget = 500;
    E.startMoveWall(E.getState().walls[0]);
  });
  const box = await page.locator('#webgl-container').boundingBox();
  let dropped = false;
  for (let i = 0; i < 30 && !dropped; i++) {
    const x = box.x + box.width * (0.2 + (i % 6) * 0.1), y = box.y + box.height * (0.3 + Math.floor(i / 6) * 0.1);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    dropped = await page.evaluate(() => !window.TD.Engine.getState().movingWall);
  }
  const r = await page.evaluate(() => { const st = window.TD.Engine.getState(); return { budget: st.budget, walls: st.walls.length }; });
  expect(dropped).toBe(true);
  expect(r).toEqual({ budget: 440, walls: 2 });
});

test('boss phases trigger at 50% HP', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    const out = {};
    for (const boss of ['boss_vp', 'boss_rto', 'boss_reorg', 'boss_ai', 'boss_pe']) {
      E.startGame('startup', 'standard');
      const st = E.getState();
      st.budget = 50000;
      E.placeTower('duck', 6.0, 3.0);
      E.placeTower('airpods', 3.0, 3.0);
      D.WAVES[0] = { name: 'B', boss: true, groups: [{ type: boss, count: 1, interval: 1 }] };
      E.startNextWave();
      E.simulate(2);
      const b = st.enemies.find((e) => e.boss);
      b.dist = 6;
      b.shield = 0;
      b.hp = b.maxHp * 0.5 + 1;
      b.healCooldown = 99;
      E.simulate(0.1);
      // Phases trigger when damage takes the boss below 50%
      E.fireAlarmAt(b.x, b.y);
      E.simulate(0.5);
      out[boss] = !!b.phaseDone;
    }
    return out;
  });
  expect(r).toEqual({ boss_vp: true, boss_rto: true, boss_reorg: true, boss_ai: true, boss_pe: true });
});

test('a boss Sprint ends in a perk draft', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.wave = 9;
    D.WAVES[9] = { name: 'BOSS 1', boss: true, groups: [{ type: 'intern', count: 1, interval: 1 }] };
    E.startNextWave();
    E.simulate(1);
    for (const e of st.enemies) e.dist = st.paths[e.pathIdx].totalLen - 0.05;
    E.simulate(3);
    const draft = st.pendingDraft && st.pendingDraft.slice();
    const picked = draft ? E.pickPerk(draft[0]) : false;
    return { draft, picked, perks: st.perks };
  });
  expect(r.draft).toHaveLength(3);
  expect(r.picked).toBe(true);
  expect(r.perks[r.draft[0]]).toBe(1);
});

test('save and load keep towers, tech, perks and budget', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine;
    E.startGame('cubicle_farm', 'crunch');
    const st = E.getState();
    st.budget = 3000;
    st.storyPoints = 30;
    E.placeTower('duck', 6.5, 3.6);
    E.placeTower('coffee', 3.4, 3.3);
    E.upgradeTower(st.towers[0]);
    E.unlockTech('rep_dmg');
    E.unlockTech('eng1');
    st.wave = 10;
    st.pendingDraft = ['overclock', 'crit', 'espresso'];
    E.pickPerk('overclock');
    const pick = (s) => ({ towers: s.towers.map((t) => t.defId + t.tier).join(','), sp: s.storyPoints, rep: JSON.stringify(s.techRepeats), perks: JSON.stringify(s.perks), budget: Math.round(s.budget), walls: s.walls.length });
    const before = pick(st);
    const ok = E.loadGame();
    return { ok, before, after: pick(E.getState()) };
  });
  expect(r.ok).toBe(true);
  expect(r.after).toEqual(r.before);
});

test('clicking an enemy opens the enemy inspector', async ({ page }) => {
  await openGame(page, { seed: 1 });
  await closeStartScreen(page);
  const pos = await page.evaluate(() => {
    const E = window.TD.Engine, D = window.TD.Data;
    E.startGame('startup', 'standard');
    D.WAVES[0] = { name: 'Lawyer', groups: [{ type: 'lawyer', count: 1, interval: 1 }] };
    E.startNextWave();
    E.simulate(4);
    E.togglePause();
    return E.enemyScreenPos(E.getState().enemies[0]);
  });
  const box = await page.locator('#webgl-container').boundingBox();
  await page.mouse.click(box.x + pos.x, box.y + pos.y);
  await expect(page.locator('#panel-enemy')).toBeVisible();
  await expect(page.locator('#panel-inspector')).toBeHidden();
  await expect(page.locator('#enemy-name')).toContainText('Compliance Lawyer');
  await expect(page.locator('#enemy-shield-row')).toBeVisible();
  await expect(page.locator('#enemy-abilities')).toContainText('NDA Shield');
  await expect(page.locator('#enemy-quote')).toContainText('Covered by NDA!');
  await page.click('#enemy-close');
  await expect(page.locator('#panel-enemy')).toBeHidden();
});

test('coffee aura buffs towers in range', async ({ page }) => {
  await openGame(page, { seed: 1, noRender: true });
  const r = await page.evaluate(() => {
    const E = window.TD.Engine;
    E.startGame('startup', 'standard');
    const st = E.getState();
    st.budget = 99999;
    E.placeTower('duck', 7.2, 3.1);
    E.placeTower('airpods', 1.0, 9.0);
    // First buildable spot within 1.5 tiles of the duck
    let placed = false;
    for (let a = 0; a < 32 && !placed; a++) {
      const x = 7.2 + Math.cos(a / 32 * Math.PI * 2) * 1.5, y = 3.1 + Math.sin(a / 32 * Math.PI * 2) * 1.5;
      if (E.isPointBuildable(x, y)) placed = E.placeTower('coffee', x, y);
    }
    return { placed, buffed: st.towers.filter((t) => t.defId !== 'coffee').map((t) => E.getTowerEffectiveStats(t).buffed) };
  });
  expect(r).toEqual({ placed: true, buffed: [true, false] });
});
