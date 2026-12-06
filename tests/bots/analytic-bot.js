// Analytical balance bot. cfg: { map, diff, maxWave, safety, bal }. Returns the same result shape as the mixed bot.
// For every possible action (build a tower type at its best spot, tier-2 upgrade, either tier-3 spec)
// it estimates how much enemy HP the defence drains in the next three Sprints, including slows
// (longer time in range), armor, shields, crits, splash/chain/pierce targets, stealth reveal and auras.
// It picks the action with the best value per dollar (Sprints +1, +2, +3, +5 and +8 are weighted). If that action is too expensive it saves up,
// unless the next Sprint looks dangerous.
window.TDBots = window.TDBots || {};
window.TDBots.analytic = function (cfg) {
  const E = window.TD.Engine, D = window.TD.Data;
  if (!window.__balDefault) window.__balDefault = Object.assign({}, D.BALANCE);
  Object.assign(D.BALANCE, window.__balDefault, cfg.bal || {});
  E.startGame(cfg.map, cfg.diff || 'standard');
  const st = E.getState();
  st.speed = 1;
  const PERK_ORDER = ['overclock', 'crit', 'combo', 'long_range', 'veteran', 'cooldown', 'shield', 'cheap', 'bounty', 'espresso'];
  const HIGH_RANGE = 1.22;
  const log = [];

  // ---------- path samples: position, path index, length weight ----------
  const samples = [];
  st.paths.forEach((p, pi) => {
    for (let i = 0; i < p.pts.length; i++) {
      const a = p.pts[Math.max(0, i - 1)], b = p.pts[Math.min(p.pts.length - 1, i + 1)];
      samples.push({ x: p.pts[i].x, y: p.pts[i].y, pi, w: Math.hypot(b.x - a.x, b.y - a.y) / 2 });
    }
  });
  const nPaths = st.paths.length;

  function onPlatform(x, y) {
    return (st.map.platforms || []).some((p) => p.shape === 'circle'
      ? Math.hypot(x - p.x, y - p.y) <= p.r - 0.16
      : Math.abs(x - p.x) <= p.w / 2 - 0.18 && Math.abs(y - p.y) <= p.h / 2 - 0.18);
  }
  // Indices of samples the tower can hit
  const coverCache = new Map();
  function covered(x, y, range, hg, overWalls) {
    const key = x + ',' + y + ',' + range.toFixed(2) + ',' + (hg || overWalls ? 1 : 0) + ',' + st.walls.length;
    let c = coverCache.get(key);
    if (c) return c;
    c = [];
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (Math.hypot(s.x - x, s.y - y) <= range && (hg || overWalls || !E.wallBlocks(x, y, s.x, s.y))) c.push(i);
    }
    coverCache.set(key, c);
    return c;
  }

  // ---------- enemy profiles for the coming Sprints ----------
  function waveDef(n) {
    return n <= D.WAVES.length ? D.WAVES[n - 1] : D.generateEndlessWave(n);
  }
  function profiles(n) {
    const def = waveDef(n);
    const B = D.BALANCE;
    const out = [];
    let total = 0, span = 1;
    for (const g of def.groups) {
      const ed = D.ENEMIES[g.type];
      const count = E.getSpawnCount(g, null);
      const pack = ed.boss ? 1 : g.count / count;
      const hpMult = st.diff.hpMult * (st.map.enemyHp || 1) * (ed.boss ? 1 + B.bossRamp * Math.max(0, n - 10) : B.packHp * pack * E.getHpRamp(n));
      const scale = E.getWaveHpScale(n) * hpMult;
      const hp = ed.hp * scale;
      let shield = ed.shield ? ed.shield * scale : 0;
      out.push({
        id: ed.id, n: count, boss: !!ed.boss, hp, shield,
        armor: ed.armor || 0, flat: (ed.flatArmor || 0) + E.getSeniorityArmor(n),
        speed: ed.speed * st.diff.speedMult, stealth: !!ed.stealth, slowResist: ed.slowResist || 0
      });
      // Split enemies add their children to the pool
      if (ed.splitsInto) {
        const cd = D.ENEMIES[ed.splitsInto];
        out.push({ id: cd.id, n: count * (ed.splitCount || 2), boss: false, hp: cd.hp * E.getWaveHpScale(n) * st.diff.hpMult * (st.map.enemyHp || 1) * pack * E.getHpRamp(n), shield: 0, armor: cd.armor || 0, flat: E.getSeniorityArmor(n), speed: cd.speed * st.diff.speedMult, stealth: false, slowResist: 0 });
      }
      total += count;
      span = Math.max(span, (g.delay || 0) + g.interval * g.count);
    }
    // Enemies per unit of path length while the Sprint runs
    for (const p of out) p.density = Math.min(3, (total / span) / Math.max(0.3, p.speed));
    return out;
  }

  // ---------- tower model ----------
  function effStats(t) {
    return E.getTowerEffectiveStats(t);
  }
  function hitDamage(s, e, dmg) {
    const ap = s.armorPierce || 0;
    const flat = e.flat * (1 - ap) * (st.unlockedTech.has('eng2') ? 0.5 : 1);
    const shred = s.armorShred || 0;
    let d = Math.max(1, dmg - flat) * (1 - Math.max(0, e.armor - shred) * (1 - ap));
    d *= 1 + (s.critChance || 0) * ((s.critMult || 1.85) - 1);
    return d;
  }
  // Damage per second this tower deals to one enemy of profile e, and how many enemies one attack hits
  function towerDps(s, e, tinGuess) {
    if (s.type === 'aura' && !(s.damage > 0)) return 0;
    let perHit, rate = s.fireRate || 0, hits = 1;
    const pool = e.hp + e.shield;
    const shieldFrac = pool > 0 ? e.shield / pool : 0;
    if (s.type === 'beam') {
      const ramp = Math.min(s.maxRamp || 3, 1 + 0.3 * Math.min(tinGuess, 8));
      // Flat armor works per second for beams
      const ap = s.armorPierce || 0;
      const dps = Math.max(1, s.damage * ramp - e.flat * (1 - ap)) * (1 - Math.max(0, e.armor - 0.25) * (1 - ap));
      const shDps = s.damage * ramp * (s.shieldMult || 1);
      const mixed = 1 / (shieldFrac / shDps + (1 - shieldFrac) / dps);
      return { dps: mixed, hits: Math.min(s.beamTargets || 1, 1 + e.density * s.range) };
    }
    if (s.type === 'audit') {
      const pct = s.pctDmg * (e.boss ? (s.bossPct || 0.25) : 1);
      perHit = s.damage + Math.min(e.hp * pct, s.damage * (s.auditCap || 25));
      hits = s.splash ? 1 + e.density * s.splash : 1;
      return { dps: perHit * rate, hits };
    }
    perHit = hitDamage(s, e, s.damage);
    const shHit = s.damage * (s.shieldMult || 1) * (s.type === 'sniper' ? 0.28 : 1);
    const mixedHit = shieldFrac > 0 ? 1 / (shieldFrac / shHit + (1 - shieldFrac) / perHit) : perHit;
    rate *= s.multiShot || 1;
    if (s.type === 'chain') hits = Math.min(s.chains || 3, 1 + e.density * (s.chainRange || 2.1) * 2) * 0.85;
    else if (s.type === 'pulse') hits = 1 + e.density * s.range * 2;
    else if (s.type === 'pierce') hits = 1 + e.density * s.range * 0.8;
    else if (s.splash) hits = 1 + e.density * s.splash * 2 * (s.type === 'sniper' ? 0.52 : 1);
    let dps = mixedHit * rate;
    if (s.dot) dps += s.dot * 0.9;
    if (s.killBoom) dps += s.killBoom * rate * 0.2;
    return { dps, hits };
  }

  // A "unit" is any tower, real or hypothetical: { x, y, hg, s (effective stats), slow }
  function unitFor(t, statsOverride) {
    const s = statsOverride || effStats(t);
    return { x: t.x, y: t.y, hg: !!t.highGround, s, overWalls: !!s.lobsOverWalls };
  }

  // Seconds an enemy spends in the unit's range, averaged over paths, using slow per sample
  function evalTeam(units, profs) {
    // Slow and reveal maps over the samples
    const slowAt = new Float32Array(samples.length);
    const revealAt = new Uint8Array(samples.length);
    for (const u of units) {
      const s = u.s;
      const cov = covered(u.x, u.y, s.range, u.hg, u.overWalls);
      const sl = Math.max(s.slow || 0, s.microSlow || 0);
      for (const i of cov) {
        if (sl > slowAt[i]) slowAt[i] = sl;
        if (s.radar || s.reveals || u.s.type === 'pulse') revealAt[i] = 1;
      }
    }
    // Enemies split evenly over the lanes, so each lane is scored on its own.
    // res[profile][path] = HP drained from one enemy walking that lane.
    const res = [];
    for (const e of profs) {
      const Dp = new Float64Array(nPaths);
      const dens = e.density / nPaths;
      for (const u of units) {
        const s = u.s;
        if (!(s.damage > 0)) continue;
        const cov = covered(u.x, u.y, s.range, u.hg, u.overWalls);
        const tin = new Float64Array(nPaths), len = new Float64Array(nPaths);
        for (const i of cov) {
          if (e.stealth && !revealAt[i] && !s.radar) continue;
          const slow = slowAt[i] * (1 - e.slowResist);
          tin[samples[i].pi] += samples[i].w / (e.speed * (1 - slow));
          len[samples[i].pi] += samples[i].w;
        }
        for (let p = 0; p < nPaths; p++) {
          if (tin[p] <= 0) continue;
          const { dps, hits } = towerDps(s, Object.assign({}, e, { density: dens }), tin[p]);
          // Enemies in range at the same time share single-target fire
          const conc = Math.max(1, dens * len[p]);
          Dp[p] += dps * Math.min(hits, conc) / conc * tin[p];
        }
      }
      res.push(Dp);
    }
    return res;
  }
  function score(units, sets) {
    let v = 0;
    for (const { profs, weight } of sets) {
      const Ds = evalTeam(units, profs);
      // Smooth cap: damage beyond the enemy's pool is worth less and less
      profs.forEach((e, i) => {
        const pool = e.hp + e.shield;
        for (const D of Ds[i]) v += weight * (e.n / nPaths) * pool * (1 - Math.exp(-D / pool));
      });
    }
    return v;
  }
  function danger(units, profs) {
    const Ds = evalTeam(units, profs);
    let worst = Infinity;
    profs.forEach((e, i) => { for (const D of Ds[i]) worst = Math.min(worst, D / (e.hp + e.shield)); });
    return worst;
  }

  // ---------- candidate actions ----------
  function fakeTower(defId, x, y, stats) {
    return { id: -1, defId, x, y, highGround: onPlatform(x, y), rank: 0, hackedTimer: 0, stats: Object.assign({}, stats) };
  }
  function bestSpot(defId) {
    const def = D.TOWERS[defId];
    let best = null, bestScore = -1;
    for (let x = 0.5; x <= 15.5; x += 0.5) {
      for (let y = 0.5; y <= 9.5; y += 0.5) {
        if (!E.isPointBuildable(x, y)) continue;
        const hg = onPlatform(x, y);
        let sc;
        if (def.type === 'aura') {
          sc = st.towers.filter((t) => t.stats.type !== 'aura' && Math.hypot(t.x - x, t.y - y) <= def.range * (hg ? HIGH_RANGE : 1)).length + 0.01;
        } else {
          const cov = covered(x, y, def.range * (hg ? HIGH_RANGE : 1), hg, !!def.lobsOverWalls);
          sc = 0;
          for (const i of cov) sc += samples[i].w;
          if (hg) sc *= 1.12;
        }
        if (sc > bestScore) { bestScore = sc; best = { x, y }; }
      }
    }
    return best;
  }
  function withTemp(tower, fn) {
    st.towers.push(tower);
    try { return fn(); } finally { st.towers.pop(); }
  }

  function actions() {
    const list = [];
    for (const id of Object.keys(D.TOWERS)) {
      const spot = bestSpot(id);
      if (!spot) continue;
      list.push({ kind: 'build', id, x: spot.x, y: spot.y, cost: E.getTowerBuildCost(id) });
    }
    for (const t of st.towers) {
      const def = D.TOWERS[t.defId];
      if (t.tier === 1) list.push({ kind: 'up', t, spec: undefined, mods: def.tier2.mods, cost: E.getUpgradeCost(def.tier2.cost) });
      if (t.tier === 2) def.specs.forEach((sp, i) => list.push({ kind: 'up', t, spec: i, mods: sp.mods, cost: E.getUpgradeCost(sp.cost) }));
    }
    return list;
  }

  function valueOf(a, baseUnits, sets, baseScore) {
    let units;
    if (a.kind === 'build') {
      const ft = fakeTower(a.id, a.x, a.y, D.TOWERS[a.id]);
      units = withTemp(ft, () => {
        // Auras change the stats of the towers around them, so rebuild every unit
        if (ft.stats.type === 'aura') return st.towers.map((t) => unitFor(t));
        return baseUnits.concat([unitFor(ft)]);
      });
    } else {
      const old = a.t.stats;
      a.t.stats = Object.assign({}, old, a.mods);
      try {
        units = a.t.stats.type === 'aura' ? st.towers.map((t) => unitFor(t)) : baseUnits.map((u, i) => (st.towers[i] === a.t ? unitFor(a.t) : u));
      } finally {
        a.t.stats = old;
      }
    }
    let v = score(units, sets) - baseScore;
    // Coffee income: money now is worth about the current drain per dollar
    const income = a.kind === 'build' ? (D.TOWERS[a.id].income || 0) : ((a.mods.income || 0) - (a.t.stats.income || 0));
    if (income > 0) {
      const spent = st.towers.reduce((n, t) => n + t.spent, 0) || 1;
      v += income * Math.min(10, 50 - st.wave) * (baseScore / spent) * 0.5;
    }
    return v;
  }

  function spend() {
    let guard = 0;
    while (guard++ < 30) {
      const next = st.wave + 1;
      const sets = [{ profs: profiles(next), weight: 1 }, { profs: profiles(next + 1), weight: 0.6 }, { profs: profiles(next + 2), weight: 0.3 }];
      if (next + 5 <= 50) sets.push({ profs: profiles(next + 5), weight: 0.3 });
      if (next + 8 <= 50) sets.push({ profs: profiles(next + 8), weight: 0.2 });
      const baseUnits = st.towers.map((t) => unitFor(t));
      const baseScore = score(baseUnits, sets);
      const acts = actions();
      for (const a of acts) a.ratio = valueOf(a, baseUnits, sets, baseScore) / a.cost;
      acts.sort((a, b) => b.ratio - a.ratio);
      if (!acts.length || acts[0].ratio <= 0) break;
      let pick = acts[0];
      if (pick.cost > st.budget) {
        // Save up for the best action, unless the next Sprint looks dangerous
        const risk = danger(baseUnits, sets[0].profs);
        if (risk >= (cfg.safety || 1.6)) break;
        pick = acts.find((a) => a.cost <= st.budget && a.ratio > 0);
        if (!pick) break;
      }
      let ok;
      if (pick.kind === 'build') ok = E.placeTower(pick.id, pick.x, pick.y);
      else ok = E.upgradeTower(pick.t, pick.spec);
      if (!ok) break;
    }
  }

  function buyTech() {
    let guard = 0;
    while (guard++ < 20) {
      const nodes = [];
      for (const br of D.TECH_TREE) for (const n of br.nodes) {
        if (!n.repeatable && st.unlockedTech.has(n.id)) continue;
        if (n.req && !st.unlockedTech.has(n.req)) continue;
        if (n.id === 'rep_hp' || n.id === 'rep_bonus') continue;
        nodes.push(n);
      }
      nodes.sort((a, b) => (a.repeatable ? 1 : 0) - (b.repeatable ? 1 : 0) || E.getTechCost(a) - E.getTechCost(b));
      const n = nodes.find((x) => E.getTechCost(x) <= st.storyPoints);
      if (!n || !E.unlockTech(n.id)) break;
    }
  }
  function remaining(e) { return st.paths[e.pathIdx].totalLen - e.dist; }
  function useAbilities() {
    if (st.enemies.length === 0) return;
    const danger = st.enemies.some((e) => remaining(e) < 3.5) || st.enemies.some((e) => e.boss && remaining(e) < 7);
    if (danger && st.abilities.decline.cd <= 0) E.useAbility('decline');
    if ((st.enemies.length >= 6 || st.enemies.some((e) => e.boss)) && st.abilities.coffee.cd <= 0) E.useAbility('coffee');
    if (st.abilities.alarm.cd <= 0 && st.enemies.length >= 3) {
      let best = null, bn = 0;
      for (const e of st.enemies) {
        const n = st.enemies.filter((o) => Math.hypot(o.x - e.x, o.y - e.y) < 1.6).length + (e.boss ? 3 : 0);
        if (n > bn) { bn = n; best = e; }
      }
      if (best && bn >= 3) E.fireAlarmAt(best.x, best.y);
    }
  }

  const t0 = performance.now();
  const maxWave = cfg.maxWave || 50;
  let peak = 0;
  while (!st.gameOver && !st.victory && st.wave < maxWave) {
    if (st.pendingDraft) E.pickPerk(PERK_ORDER.find((p) => st.pendingDraft.includes(p)));
    buyTech();
    spend();
    if (E.getNextOffers()) E.chooseOffer(0);
    const livesBefore = st.lives;
    E.startNextWave();
    let simT = 0, wavePeak = 0;
    while (st.waveActive && !st.gameOver && simT < 600) {
      E.simulate(0.5);
      simT += 0.5;
      wavePeak = Math.max(wavePeak, st.enemies.length);
      useAbilities();
    }
    peak = Math.max(peak, wavePeak);
    log.push({ w: st.wave, lost: livesBefore - st.lives, on: wavePeak, t: Math.round(simT), towers: st.towers.length, $: Math.round(st.budget) });
  }
  const dmg = {};
  let tot = 0;
  for (const t of st.towers) { dmg[t.defId] = (dmg[t.defId] || 0) + (t.damageDealt || 0); tot += t.damageDealt || 0; }
  for (const k in dmg) dmg[k] = Math.round(100 * dmg[k] / (tot || 1)) + '%';
  return {
    cfg, wave: st.wave, victory: !!st.victory, gameOver: !!st.gameOver, lives: st.lives,
    earned: Math.round(st.stats.earned), dmg, towers: st.towers.length,
    tiers: st.towers.map((t) => t.tier).join(''), peak, ms: Math.round(performance.now() - t0), log
  };
};
