// Rule-based balance bot. Plays a whole game in the page with the engine's simulate() step.
// cfg: { map, diff, strategy: 'smart'|'spam'|'spammix'|'mono', type, risky, maxWave, bal }
//   smart:   mix of all tower types, upgrades once it has enough towers
//   spam:    only builds cfg.type, never upgrades
//   spammix: builds every type in turn, never upgrades
//   mono:    only cfg.type, with upgrades
//   bal:     overrides for Data.BALANCE in this game
window.TDBots = window.TDBots || {};
window.TDBots.mixed = function (cfg) {
  const E = window.TD.Engine, D = window.TD.Data;
  if (!window.__balDefault) window.__balDefault = Object.assign({}, D.BALANCE);
  Object.assign(D.BALANCE, window.__balDefault, cfg.bal || {});
  E.startGame(cfg.map, cfg.diff || 'standard', cfg.seedBase ? { seedBase: cfg.seedBase } : undefined);
  const st = E.getState();
  st.speed = 1;
  const SPEC = { airpods: 1, postit: 0, firewall: 0, duck: 0, coffee: 0, hr: 0, auditor: 0, printer: 1 };
  const MIX = ['airpods', 'postit', 'duck', 'printer', 'firewall', 'auditor', 'hr', 'coffee', 'airpods', 'duck', 'postit', 'printer', 'firewall', 'auditor', 'hr', 'coffee'];
  const PERK_ORDER = ['overclock', 'crit', 'combo', 'long_range', 'veteran', 'cooldown', 'shield', 'cheap', 'bounty', 'espresso'];
  const log = [];

  const samples = [];
  for (const p of st.paths) for (let i = 0; i < p.pts.length; i += 2) samples.push(p.pts[i]);

  function onPlatform(x, y) {
    return (st.map.platforms || []).some((p) => p.shape === 'circle'
      ? Math.hypot(x - p.x, y - p.y) <= p.r - 0.16
      : Math.abs(x - p.x) <= p.w / 2 - 0.18 && Math.abs(y - p.y) <= p.h / 2 - 0.18);
  }
  function coverage(x, y, r, overWalls) {
    const hg = onPlatform(x, y);
    if (hg) r *= 1.22;
    let n = 0;
    for (const s of samples) {
      if (Math.hypot(s.x - x, s.y - y) <= r && (hg || overWalls || !E.wallBlocks(x, y, s.x, s.y))) n++;
    }
    return n * (hg ? 1.12 : 1);
  }
  function bestSpot(typeId) {
    const def = D.TOWERS[typeId];
    let best = null, bestScore = -1;
    for (let x = 0.5; x <= 15.5; x += 0.5) {
      for (let y = 0.5; y <= 9.5; y += 0.5) {
        if (!E.isPointBuildable(x, y)) continue;
        let score;
        if (typeId === 'coffee') {
          score = st.towers.filter((t) => t.defId !== 'coffee' && Math.hypot(t.x - x, t.y - y) <= def.range).length * 10 + coverage(x, y, 2) * 0.1;
        } else {
          score = coverage(x, y, def.range, !!def.lobsOverWalls);
        }
        if (score > bestScore) { bestScore = score; best = { x, y }; }
      }
    }
    return best;
  }
  function build(typeId) {
    const cost = E.getTowerBuildCost(typeId);
    if (st.budget < cost) return false;
    const p = bestSpot(typeId);
    if (!p) return false;
    return E.placeTower(typeId, p.x, p.y);
  }
  function upgradeCost(t) {
    const def = D.TOWERS[t.defId];
    if (t.tier === 1) return E.getUpgradeCost(def.tier2.cost);
    if (t.tier === 2) return E.getUpgradeCost(def.specs[SPEC[t.defId]].cost);
    return Infinity;
  }
  function upgradeCheapest(filter) {
    const list = st.towers.filter((t) => t.tier < 3 && (!filter || filter(t))).sort((a, b) => a.tier - b.tier || upgradeCost(a) - upgradeCost(b));
    const t = list[0];
    if (!t || st.budget < upgradeCost(t)) return false;
    return E.upgradeTower(t, t.tier === 2 ? SPEC[t.defId] : undefined);
  }

  let mixIdx = 0;
  function spend() {
    let guard = 0;
    while (guard++ < 40) {
      let did = false;
      if (cfg.strategy === 'spam') {
        did = build(cfg.type);
      } else if (cfg.strategy === 'spammix') {
        did = build(MIX[mixIdx % MIX.length]);
        if (did) mixIdx++;
      } else if (cfg.strategy === 'mono') {
        const want = 3 + Math.floor(st.wave / 6);
        if (st.towers.length < want) did = build(cfg.type);
        if (!did) did = upgradeCheapest();
        if (!did && st.towers.length >= want) did = build(cfg.type);
      } else {
        // smart: keep a mix, upgrade when the tower count is high enough
        const want = 5 + Math.floor(st.wave / 3);
        const next = MIX[mixIdx % MIX.length];
        if (st.towers.length < want) {
          did = build(next);
          if (did) mixIdx++;
        }
        if (!did) did = upgradeCheapest();
        if (!did && st.towers.length >= want && st.budget > E.getTowerBuildCost(next) + 150) {
          did = build(next);
          if (did) mixIdx++;
        }
      }
      if (!did) break;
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
    if (st.abilities.alarm.cd <= 0 && st.enemies.length >= 4) {
      let best = null, bn = 0;
      for (const e of st.enemies) {
        const n = st.enemies.filter((o) => Math.hypot(o.x - e.x, o.y - e.y) < 1.6).length;
        if (n > bn) { bn = n; best = e; }
      }
      if (best && bn >= 4) E.fireAlarmAt(best.x, best.y);
    }
  }

  const t0 = performance.now();
  const maxWave = cfg.maxWave || 50;
  let peak = 0;
  while (!st.gameOver && !st.victory && st.wave < maxWave) {
    if (st.pendingDraft) {
      const id = PERK_ORDER.find((p) => st.pendingDraft.includes(p));
      E.pickPerk(id);
    }
    buyTech();
    spend();
    const offers = E.getNextOffers();
    if (offers) E.chooseOffer(cfg.risky ? 1 : 0);
    const livesBefore = st.lives;
    E.startNextWave();
    let simT = 0;
    let wavePeak = 0;
    while (st.waveActive && !st.gameOver && simT < 600) {
      E.simulate(0.5);
      simT += 0.5;
      wavePeak = Math.max(wavePeak, st.enemies.length);
      if (cfg.strategy !== 'none') useAbilities();
    }
    peak = Math.max(peak, wavePeak);
    log.push({ w: st.wave, lost: livesBefore - st.lives, on: wavePeak, t: Math.round(simT), towers: st.towers.length, $: Math.round(st.budget) });
  }
  return {
    cfg,
    wave: st.wave,
    victory: !!st.victory,
    gameOver: !!st.gameOver,
    lives: st.lives,
    earned: Math.round(st.stats.earned),
    dmg: (() => { const o = {}; let tot = 0; for (const t of st.towers) { o[t.defId] = (o[t.defId] || 0) + (t.damageDealt || 0); tot += t.damageDealt || 0; } for (const k in o) o[k] = Math.round(100 * o[k] / tot) + '%'; return o; })(),
    towers: st.towers.length,
    tiers: st.towers.map((t) => t.tier).join(''),
    peak,
    ms: Math.round(performance.now() - t0),
    log
  };
};
