window.TD = window.TD || {};

window.TD.Engine = (function () {
  const GRID_W = 16;
  const GRID_H = 10;
  const HIGH_Y = 0.62;

  const WALL_LEN = 1.4;
  const WALL_MOVE_COST = 60;
  const ALARM_RADIUS = 2.4;
  const DIFF_SCORE = { casual: 0.8, standard: 1, crunch: 1.5 };

  const RANKS = [
    { name: 'Associate', xp: 0, dmg: 0, range: 0, crit: 0 },
    { name: 'Senior', xp: 12, dmg: 0.06, range: 0, crit: 0 },
    { name: 'Lead', xp: 35, dmg: 0.12, range: 0.04, crit: 0 },
    { name: 'Principal', xp: 80, dmg: 0.2, range: 0.08, crit: 0.04 },
    { name: 'Employee of the Month', xp: 160, dmg: 0.3, range: 0.12, crit: 0.08 }
  ];

  const SAVE_KEY = 'synergySiege.save.v1';
  const REC_KEY = 'synergySiege.records.v1';
  const COMBO_KEY = 'synergySiege.combos.v1';

  let container, overlayCanvas, octx;
  let renderer, scene, camera, raycaster;
  let worldGroup, mapGroup, entityGroup, fxGroup;
  let groundPlane, hoverGroup, hoverRangeRing, hoverFootprint, selectRangeRing;
  let hoverCoverage, selectCoverage;
  let wallPreview, wallSelect;
  let outlinePass;
  let platHitMeshes = [];
  let espressoGroup, espressoLight;

  const cam = {
    azimuth: 0,
    polar: 0.78,
    dist: 17.4,
    targetAzimuth: 0,
    targetPolar: 0.78,
    targetDist: 17.4,
    dragging: false,
    lastX: 0,
    lastY: 0
  };

  let state = null;
  let rafId = null;
  let lastTime = 0;
  let uiCallbacks = {};
  let dpr = 1;
  const keysDown = new Set();

  // ==================== LOCAL STORAGE ====================
  function lsGet(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }
  function lsSet(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) { /* storage full or blocked: ignore */ }
  }
  function lsRemove(key) {
    try { window.localStorage.removeItem(key); } catch (err) { /* ignore */ }
  }

  const discoveredCombos = new Set(lsGet(COMBO_KEY, []));

  function gxToWx(gx) { return gx - GRID_W / 2; }
  function gyToWz(gy) { return gy - GRID_H / 2; }
  function wxToGx(wx) { return wx + GRID_W / 2; }
  function wzToGy(wz) { return wz + GRID_H / 2; }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    function ccw(p1x, p1y, p2x, p2y, p3x, p3y) {
      return (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    }
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  // Smooth Catmull-Rom spline sampling for organic curved hallways!
  function buildPathData(rawPaths) {
    return rawPaths.map((pts) => {
      const sampled = [];
      const stepsPerSeg = 12;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        for (let s = 0; s < stepsPerSeg; s++) {
          const t = s / stepsPerSeg;
          const t2 = t * t;
          const t3 = t2 * t;
          const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
          const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
          sampled.push({ x, y });
        }
      }
      sampled.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });

      const segs = [];
      let totalLen = 0;
      for (let i = 0; i < sampled.length - 1; i++) {
        const a = sampled[i], b = sampled[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 0.0001) {
          segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, len, start: totalLen });
          totalLen += len;
        }
      }
      return { pts: sampled, segs, totalLen };
    });
  }

  function samplePath(pathData, dist) {
    const clamped = Math.max(0, Math.min(pathData.totalLen, dist));
    for (let i = 0; i < pathData.segs.length; i++) {
      const s = pathData.segs[i];
      if (clamped <= s.start + s.len || i === pathData.segs.length - 1) {
        const t = s.len > 0 ? (clamped - s.start) / s.len : 0;
        return {
          x: s.x1 + (s.x2 - s.x1) * t,
          y: s.y1 + (s.y2 - s.y1) * t,
          angle: Math.atan2(s.y2 - s.y1, s.x2 - s.x1)
        };
      }
    }
    const last = pathData.pts[pathData.pts.length - 1];
    return { x: last.x, y: last.y, angle: 0 };
  }

  function getPlatformAt(gx, gy) {
    if (!state || !state.map.platforms) return null;
    for (const p of state.map.platforms) {
      if (p.shape === 'circle') {
        if (Math.hypot(gx - p.x, gy - p.y) <= p.r - 0.16) return p;
      } else {
        if (Math.abs(gx - p.x) <= p.w / 2 - 0.18 && Math.abs(gy - p.y) <= p.h / 2 - 0.18) return p;
      }
    }
    return null;
  }

  function nearPlatform(gx, gy, pad) {
    for (const p of (state.map.platforms || [])) {
      if (p.shape === 'circle') {
        if (Math.hypot(gx - p.x, gy - p.y) < p.r + pad) return true;
      } else if (Math.abs(gx - p.x) < p.w / 2 + pad && Math.abs(gy - p.y) < p.h / 2 + pad) {
        return true;
      }
    }
    return false;
  }

  // Does any wall cut the line from A to B? Temporary boss walls are optional.
  function wallBlocks(ax, ay, bx, by, includeTemp) {
    for (const w of state.walls) {
      if (segmentsIntersect(ax, ay, bx, by, w.x1, w.y1, w.x2, w.y2)) return true;
    }
    if (includeTemp) {
      for (const w of state.tempWalls) {
        if (segmentsIntersect(ax, ay, bx, by, w.x1, w.y1, w.x2, w.y2)) return true;
      }
    }
    return false;
  }

  function hasLineOfSight(tower, enemy) {
    if (tower.highGround || tower.stats.lobsOverWalls) return true;
    return !wallBlocks(tower.x, tower.y, enemy.x, enemy.y, true);
  }

  function isPointBuildable(gx, gy) {
    if (gx < 0.45 || gx > GRID_W - 0.45 || gy < 0.45 || gy > GRID_H - 0.45) return false;

    const onPlat = getPlatformAt(gx, gy);

    for (const p of state.paths) {
      for (const s of p.segs) {
        if (distToSegment(gx, gy, s.x1, s.y1, s.x2, s.y2) < 0.72) return false;
      }
    }
    for (const w of state.walls) {
      if (distToSegment(gx, gy, w.x1, w.y1, w.x2, w.y2) < 0.44) return false;
    }
    for (const w of state.tempWalls) {
      if (distToSegment(gx, gy, w.x1, w.y1, w.x2, w.y2) < 0.44) return false;
    }
    if (!onPlat && nearPlatform(gx, gy, 0.37)) return false;
    if (Math.hypot(gx - state.map.espresso.x, gy - state.map.espresso.y) < 1.05) return false;
    for (const pr of (state.map.props || [])) {
      if (Math.hypot(gx - pr.x, gy - pr.y) < 0.68) return false;
    }
    for (const t of state.towers) {
      if (Math.hypot(gx - t.x, gy - t.y) < 0.78) return false;
    }
    return true;
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function getDailyInfo() {
    const Data = window.TD.Data;
    const date = todayStr();
    const seed = hashStr('synergy-' + date);
    return {
      date,
      seed,
      map: Data.MAPS[seed % Data.MAPS.length],
      rule: Data.DAILY_RULES[(seed >>> 4) % Data.DAILY_RULES.length]
    };
  }

  function createState(mapId, diffId, opts) {
    opts = opts || {};
    const Data = window.TD.Data;
    const map = Data.MAPS.find((m) => m.id === mapId) || Data.MAPS[0];
    const diffKey = Data.DIFFICULTIES[diffId] ? diffId : 'standard';
    const diff = Data.DIFFICULTIES[diffKey];
    const rule = opts.dailyRule ? (Data.DAILY_RULES.find((r) => r.id === opts.dailyRule) || null) : null;
    const lives = Math.max(4, Math.round(diff.lives * ((rule && rule.livesMult) || 1)));
    const budget = diff.startBudget + ((rule && rule.startBudget) || 0);

    return {
      map,
      mapId: map.id,
      diffId: diffKey,
      diff,
      rule,
      daily: opts.daily || null,
      seedBase: opts.seedBase || (1 + Math.floor(Math.random() * 1e6)),
      paths: buildPathData(map.paths),
      walls: (map.walls || []).map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, style: w.style })),
      tempWalls: [],
      budget,
      lives,
      maxLives: lives,
      storyPoints: 0,
      unlockedTech: new Set(),
      techRepeats: {},
      perks: {},
      wave: 0,
      maxWaves: Data.WAVES.length,
      endless: false,
      waveActive: false,
      spawnQueue: [],
      waveTimer: 0,
      paused: false,
      speed: 1,
      gameOver: false,
      victory: false,

      towers: [],
      enemies: [],
      projectiles: [],
      beams: [],
      lightnings: [],
      jamLinks: [],
      hackLinks: [],
      particles: [],
      floatTexts: [],
      shockwaves: [],
      bubbles: [],
      bubbleCd: 0,
      dying: [],

      abilities: {
        decline: { cd: 0, maxCd: 36, active: 0 },
        coffee: { cd: 0, maxCd: 34, active: 0 },
        alarm: { cd: 0, maxCd: 44, active: 0 }
      },
      stampFlash: 0,
      alarmFlash: 0,
      shake: 0,
      slowMo: 0,
      time: 0,

      chosenOffer: 0,
      activeMod: null,
      pendingDraft: null,
      streak: 0,
      score: 0,
      bossesKilled: 0,
      multi: { count: 0, timer: 0 },
      multiText: null,

      placingTowerId: null,
      placingWall: false,
      movingWall: null,
      wallAngle: 0,
      aiming: null,
      selectedTower: null,
      selectedWall: null,
      selectedEnemy: null,
      hoverPos: null,
      nextId: 1,

      stats: {
        kills: 0,
        earned: budget,
        damageDealt: 0,
        leaks: 0,
        perfectWaves: 0,
        combos: 0
      },
      waveLeaked: false,
      nextPathToggle: 0,
      prevRecord: null
    };
  }

  function hasTech(id) {
    return state && state.unlockedTech.has(id);
  }
  function perk(id) {
    return (state && state.perks[id]) || 0;
  }
  function techCount(id) {
    return (state && state.techRepeats[id]) || 0;
  }
  function scoreMult() {
    return state.daily ? 1 : (DIFF_SCORE[state.diffId] || 1);
  }
  function getWaveDef(n) {
    const Data = window.TD.Data;
    return n <= Data.WAVES.length ? Data.WAVES[n - 1] : Data.generateEndlessWave(n);
  }

  function getTowerBuildCost(towerId) {
    const def = window.TD.Data.TOWERS[towerId];
    if (!def || !state) return def ? def.cost : 0;
    const count = state.towers.filter((t) => t.defId === towerId).length;
    const ruleMult = (state.rule && state.rule.towerCostMult) || 1;
    return Math.round(def.cost * Math.pow(1.12, count) * getHeadcountMult() * Math.pow(0.9, perk('cheap')) * ruleMult);
  }

  // Every tower on the map makes the next new tower cost more. Upgrades do not get more expensive.
  function getHeadcountMult() {
    return 1 + window.TD.Data.BALANCE.headcount * (state ? state.towers.length : 0);
  }

  function getEarlyCallBonus() {
    return 18 + (state ? state.wave : 0) * 2;
  }

  function getAuraRadius(baseRange, highGround) {
    return baseRange * (highGround ? 1.22 : 1) * (hasTech('ops3') ? 1.24 : 1);
  }

  // Best Coffee Cart fire-rate bonus at a point (0 when no aura covers it)
  function auraSpeedAt(gx, gy) {
    let best = 0;
    for (const o of state.towers) {
      if (o.stats.type !== 'aura' || o.hackedTimer > 0) continue;
      if (Math.hypot(o.x - gx, o.y - gy) <= getAuraRadius(o.stats.range, o.highGround)) best = Math.max(best, o.stats.auraSpeed || 0);
    }
    return best;
  }

  function getTowerEffectiveStats(t) {
    const base = t.stats;
    let dmg = base.damage || 0;
    let rate = base.fireRate || 0;
    let range = base.range || 2;
    let crit = base.critChance || 0;
    const critMult = base.critMult || 1.85;
    let armorPierce = base.armorPierce || 0;
    let splash = base.splash || 0;
    let shieldMult = base.shieldMult || 1.0;

    if (t.highGround) {
      range *= 1.22;
      dmg *= 1.12;
    }

    const rk = RANKS[t.rank || 0];
    dmg *= 1 + rk.dmg;
    range *= 1 + rk.range;
    crit += rk.crit;

    if (hasTech('eng1')) { dmg *= 1.14; shieldMult *= 1.18; }
    if (hasTech('eng2')) armorPierce = Math.min(1, armorPierce + 0.35);
    if (hasTech('eng3')) crit += 0.15;
    if (hasTech('eng4')) { rate *= 1.24; range *= 1.12; }
    if (hasTech('ops3') && splash > 0) splash *= 1.24;
    if (hasTech('ops3') && (base.type === 'aura' || base.radar)) range *= 1.24;

    dmg *= 1 + 0.06 * techCount('rep_dmg');
    rate *= Math.pow(1.1, perk('overclock'));
    range *= Math.pow(1.08, perk('long_range'));
    crit += 0.08 * perk('crit');
    shieldMult *= Math.pow(1.3, perk('shield'));

    let auraSpeed = 0, auraRange = 0, auraCrit = 0;
    if (base.type !== 'aura') {
      for (const other of state.towers) {
        if (other.id === t.id || other.stats.type !== 'aura' || other.hackedTimer > 0) continue;
        if (Math.hypot(other.x - t.x, other.y - t.y) <= getAuraRadius(other.stats.range, other.highGround)) {
          auraSpeed = Math.max(auraSpeed, other.stats.auraSpeed || 0);
          auraRange = Math.max(auraRange, other.stats.auraRange || 0);
          auraCrit = Math.max(auraCrit, other.stats.auraCrit || 0);
        }
      }
    }

    rate *= 1 + auraSpeed;
    range *= 1 + auraRange;
    crit += auraCrit;

    if (t.jamFactor > 0) {
      const jam = hasTech('ops1') ? t.jamFactor * 0.5 : t.jamFactor;
      rate *= 1 - jam;
    }
    if (state.abilities.coffee.active > 0) {
      rate *= hasTech('ops4') ? 2.1 : 1.78;
    }

    return {
      ...base,
      damage: dmg,
      fireRate: rate,
      range,
      critChance: Math.min(0.95, crit),
      critMult,
      armorPierce,
      splash,
      shieldMult,
      buffed: auraSpeed > 0,
      jammed: t.jamFactor > 0,
      hacked: t.hackedTimer > 0
    };
  }

  // ==================== THREE.JS SCENE SETUP ====================
  function initThree() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1019);
    scene.fog = new THREE.FogExp2(0x0b1019, 0.015);

    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);
    outlinePass = window.TD.Cel.createOutlinePass(renderer);

    // Cel-shading needs a strong key light and a weaker fill, so the light bands show
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.62);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff7ed, 1.3);
    dir.position.set(11, 19, 9);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 2048;
    dir.shadow.mapSize.height = 2048;
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 46;
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 10;
    dir.shadow.camera.bottom = -10;
    dir.shadow.bias = -0.0004;
    scene.add(dir);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.42);
    rim.position.set(-11, 9, -9);
    scene.add(rim);

    worldGroup = new THREE.Group();
    mapGroup = new THREE.Group();
    entityGroup = new THREE.Group();
    fxGroup = new THREE.Group();
    worldGroup.add(mapGroup, entityGroup, fxGroup);
    scene.add(worldGroup);

    raycaster = new THREE.Raycaster();
    groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    hoverGroup = new THREE.Group();
    hoverGroup.visible = false;
    hoverFootprint = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.08, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.5 })
    );
    hoverRangeRing = createRingMesh(1, 0x34d399, 0.52);
    hoverGroup.add(hoverFootprint, hoverRangeRing);
    worldGroup.add(hoverGroup);

    selectRangeRing = createRingMesh(1, 0x38bdf8, 0.7);
    selectRangeRing.visible = false;
    worldGroup.add(selectRangeRing);

    hoverCoverage = createCoverageMesh();
    selectCoverage = createCoverageMesh();
    worldGroup.add(hoverCoverage.group, selectCoverage.group);

    wallPreview = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.85, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.45, depthWrite: false })
    );
    wallPreview.visible = false;
    worldGroup.add(wallPreview);

    wallSelect = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.05, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
    );
    wallSelect.visible = false;
    worldGroup.add(wallSelect);
  }

  function createRingMesh(radius, color, opacity) {
    const geo = new THREE.RingGeometry(radius - 0.06, radius, 56);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    return new THREE.Mesh(geo, mat);
  }

  // Distance along a ray from (ox, oy) in direction (dx, dy) to the wall segment, or Infinity
  function rayToSegment(ox, oy, dx, dy, w) {
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) return Infinity;
    const fx = w.x1 - ox, fy = w.y1 - oy;
    const t = (fx * ey - fy * ex) / den;
    const u = (fx * dy - fy * dx) / den;
    return t > 0 && u >= 0 && u <= 1 ? t : Infinity;
  }

  // The area a tower can hit. Rays stop at cubicle partitions, and the part of the circle
  // behind a partition is drawn as a shadow.
  const COVER_RAYS = 128;
  function createCoverageMesh() {
    const group = new THREE.Group();
    group.visible = false;
    const lit = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
    );
    const shade = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    lit.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COVER_RAYS * 9), 3));
    shade.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COVER_RAYS * 18), 3));
    lit.frustumCulled = false;
    shade.frustumCulled = false;
    group.add(lit, shade);
    let lastKey = '';

    return {
      group,
      // ignoreWalls: high-ground towers and towers that lob over walls see the whole circle
      update(gx, gy, baseY, range, ignoreWalls, colorHex) {
        group.visible = true;
        group.position.set(gxToWx(gx), baseY, gyToWz(gy));
        lit.material.color.setHex(colorHex);
        const walls = state.walls.concat(state.tempWalls);
        const key = [gx.toFixed(2), gy.toFixed(2), range.toFixed(2), ignoreWalls ? 1 : 0]
          .concat(walls.map((w) => w.x1.toFixed(2) + ',' + w.y1.toFixed(2) + ',' + w.x2.toFixed(2) + ',' + w.y2.toFixed(2))).join('|');
        if (key === lastKey) return;
        lastKey = key;

        const dists = new Float32Array(COVER_RAYS + 1);
        for (let i = 0; i <= COVER_RAYS; i++) {
          const a = (i / COVER_RAYS) * Math.PI * 2;
          const dx = Math.cos(a), dy = Math.sin(a);
          let d = range;
          if (!ignoreWalls) {
            for (const w of walls) d = Math.min(d, rayToSegment(gx, gy, dx, dy, w));
          }
          dists[i] = d;
        }
        const lp = lit.geometry.attributes.position.array;
        const sp = shade.geometry.attributes.position.array;
        let s = 0;
        for (let i = 0; i < COVER_RAYS; i++) {
          const a0 = (i / COVER_RAYS) * Math.PI * 2, a1 = ((i + 1) / COVER_RAYS) * Math.PI * 2;
          const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
          // Visible wedge (grid y maps to world z)
          lp.set([0, 0, 0, c0 * dists[i], 0, s0 * dists[i], c1 * dists[i + 1], 0, s1 * dists[i + 1]], i * 9);
          // Shadow band from the partition out to full range
          if (dists[i] < range - 1e-3 || dists[i + 1] < range - 1e-3) {
            sp.set([
              c0 * dists[i], 0, s0 * dists[i], c0 * range, 0, s0 * range, c1 * range, 0, s1 * range,
              c0 * dists[i], 0, s0 * dists[i], c1 * range, 0, s1 * range, c1 * dists[i + 1], 0, s1 * dists[i + 1]
            ], s * 18);
            s++;
          }
        }
        lit.geometry.attributes.position.needsUpdate = true;
        shade.geometry.attributes.position.needsUpdate = true;
        shade.geometry.setDrawRange(0, s * 6);
      },
      hide() {
        group.visible = false;
      }
    };
  }

  function clearGroup(grp) {
    while (grp.children.length > 0) grp.remove(grp.children[0]);
  }

  function buildWallMesh(w) {
    w.mesh = window.TD.Assets3D.buildCubicleWall(w, gxToWx, gyToWz);
    mapGroup.add(w.mesh);
  }

  function build3DMap() {
    clearGroup(mapGroup);
    clearGroup(entityGroup);
    clearGroup(fxGroup);
    platHitMeshes = [];

    const Assets = window.TD.Assets3D;
    const tex = Assets.getTextures();
    const map = state.map;

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(GRID_W + 0.7, 0.6, GRID_H + 0.7),
      new window.TD.Cel.Material({ color: 0x0f172a, roughness: 0.85 })
    );
    plinth.position.set(0, -0.34, 0);
    plinth.receiveShadow = true;
    mapGroup.add(plinth);

    const floorTex = map.floorTheme === 'loft' ? tex.loftWood : map.floorTheme === 'marble' ? tex.marble : tex.carpet;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(GRID_W, 0.08, GRID_H),
      new window.TD.Cel.Material({ map: floorTex, roughness: map.floorTheme === 'marble' ? 0.35 : 0.82 })
    );
    floor.position.set(0, -0.04, 0);
    floor.receiveShadow = true;
    mapGroup.add(floor);

    const wallMat = new window.TD.Cel.Material({ color: 0x1e293b, roughness: 0.5, metalness: 0.25 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(GRID_W + 0.7, 1.35, 0.24), wallMat);
    backWall.position.set(0, 0.56, -GRID_H / 2 - 0.22);
    backWall.castShadow = true; backWall.receiveShadow = true;
    mapGroup.add(backWall);

    const winMat = new THREE.MeshBasicMaterial({ map: tex.skyline });
    const mullionMat = new window.TD.Cel.Material({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 });
    for (let i = 0; i < 4; i++) {
      const wx = -5.7 + i * 3.8;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.72), winMat);
      win.position.set(wx, 0.74, -GRID_H / 2 - 0.09);
      mapGroup.add(win);
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.05), mullionMat);
      mul.position.set(wx, 0.74, -GRID_H / 2 - 0.08);
      mapGroup.add(mul);
    }

    const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, GRID_H + 0.4), wallMat);
    curbL.position.set(-GRID_W / 2 - 0.09, 0.06, 0);
    const curbR = curbL.clone(); curbR.position.x = GRID_W / 2 + 0.09;
    mapGroup.add(curbL, curbR);

    const borderMat = new window.TD.Cel.Material({ color: 0x1e293b, roughness: 0.75 });
    const pathMat = new window.TD.Cel.Material({ color: 0x475569, roughness: 0.68 });
    const stripeMat = new window.TD.Cel.Material({ color: 0xf5b942, emissive: 0xd97706, emissiveIntensity: 0.42 });

    for (const p of state.paths) {
      mapGroup.add(Assets.buildPathRibbon(p.pts, 0.94, 0.015, borderMat, gxToWx, gyToWz));
      mapGroup.add(Assets.buildPathRibbon(p.pts, 0.80, 0.022, pathMat, gxToWx, gyToWz));
      mapGroup.add(Assets.buildPathRibbon(p.pts, 0.075, 0.029, stripeMat, gxToWx, gyToWz));

      const st = p.pts[0];
      const gate = new THREE.Group();
      const postMat = new window.TD.Cel.Material({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45, metalness: 0.5 });
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), postMat); p1.position.set(0, 0.47, -0.44);
      const p2 = p1.clone(); p2.position.z = 0.44;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.04), postMat); top.position.set(0, 0.96, 0);
      gate.add(p1, p2, top);
      gate.position.set(gxToWx(Math.max(0.1, st.x)), 0, gyToWz(st.y));
      mapGroup.add(gate);
    }

    for (const plat of (map.platforms || [])) {
      const built = Assets.buildPlatform(plat, HIGH_Y, gxToWx, gyToWz);
      mapGroup.add(built.group);
      platHitMeshes.push(built.hitMesh);
    }

    for (const w of state.walls) buildWallMesh(w);

    for (const pr of (map.props || [])) {
      mapGroup.add(Assets.buildPropMesh(pr, gxToWx, gyToWz));
    }

    espressoGroup = Assets.buildEspressoMesh();
    espressoGroup.position.set(gxToWx(map.espresso.x), 0, gyToWz(map.espresso.y));
    mapGroup.add(espressoGroup);

    espressoLight = new THREE.PointLight(0xfbbf24, 1.5, 5.2);
    espressoLight.position.set(gxToWx(map.espresso.x), 1.5, gyToWz(map.espresso.y));
    mapGroup.add(espressoLight);
  }

  function updateTowerVisualTier(t) {
    if (!t.tierRing) return;
    if (t.tier === 2) {
      t.tierRing.material.color.setHex(0x38bdf8);
      t.tierRing.material.emissive.setHex(0x0284c7);
      t.mesh.scale.set(1.07, 1.07, 1.07);
    } else if (t.tier === 3) {
      t.tierRing.material.color.setHex(0xfacc15);
      t.tierRing.material.emissive.setHex(0xd97706);
      t.mesh.scale.set(1.16, 1.16, 1.16);
    }
    if (t.auraRing) {
      const eff = getTowerEffectiveStats(t);
      t.auraRing.scale.set(eff.range / t.stats.range, 1, eff.range / t.stats.range);
    }
  }

  function updateRankStars(t) {
    if (t.rankStars) t.mesh.remove(t.rankStars);
    t.rankStars = null;
    if (t.rank > 0) {
      t.rankStars = window.TD.Assets3D.buildRankStars(t.rank);
      t.rankStars.position.y = 0.16;
      t.mesh.add(t.rankStars);
    }
  }

  // ==================== TOWER RANKS ====================
  function addTowerXp(t, amount) {
    if (!t) return;
    t.xp += amount * Math.pow(1.5, perk('veteran'));
    while (t.rank < RANKS.length - 1 && t.xp >= RANKS[t.rank + 1].xp) {
      t.rank++;
      updateRankStars(t);
      addFloatText(t.x, t.y, 1.45, `★ PROMOTED: ${RANKS[t.rank].name.toUpperCase()}!`, '#fde047', 13);
      spawnBurst3D(t.x, t.y, (t.highGround ? HIGH_Y : 0) + 0.8, '#facc15', 16);
      window.TD.Audio.play('tech');
      if (t.rank === RANKS.length - 1 && uiCallbacks.onSlack) {
        uiCallbacks.onSlack(`🏅 ${t.name} is now Employee of the Month! (+30% DMG, +12% range, +8% crit)`);
      }
    }
  }

  function getRankInfo(t) {
    const rank = t.rank || 0;
    const next = RANKS[rank + 1];
    return {
      rank,
      name: RANKS[rank].name,
      xp: Math.floor(t.xp || 0),
      nextXp: next ? next.xp : null,
      nextName: next ? next.name : null,
      bonus: RANKS[rank]
    };
  }

  // ==================== GAMEPLAY ACTIONS ====================
  function createTowerEntity(defId, gx, gy, spent) {
    const def = window.TD.Data.TOWERS[defId];
    const hg = !!getPlatformAt(gx, gy);
    const t = {
      id: state.nextId++,
      defId: def.id,
      name: def.name,
      icon: def.icon,
      color: def.color,
      quote: def.quote,
      x: gx,
      y: gy,
      highGround: hg,
      tier: 1,
      specId: null,
      spent,
      kills: 0,
      xp: 0,
      rank: 0,
      damageDealt: 0,
      targetMode: 'first',
      cooldown: 0,
      angle: 0,
      beamTargetId: null,
      beamRamp: 1,
      recoil: 0,
      jamFactor: 0,
      hackedTimer: 0,
      stats: { ...def }
    };
    const mesh = window.TD.Assets3D.buildTowerMesh(t, hg ? HIGH_Y : 0, gxToWx, gyToWz, createRingMesh);
    entityGroup.add(mesh);
    t.mesh = mesh;
    state.towers.push(t);
    return t;
  }

  function placeTower(towerId, gx, gy) {
    const def = window.TD.Data.TOWERS[towerId];
    if (!def || !isPointBuildable(gx, gy)) return false;
    const cost = getTowerBuildCost(towerId);
    if (state.budget < cost) return false;

    state.budget -= cost;
    const t = createTowerEntity(towerId, gx, gy, cost);
    state.selectedTower = t;
    state.selectedWall = null;
    state.placingTowerId = null;

    spawnBurst3D(t.x, t.y, t.highGround ? HIGH_Y + 0.35 : 0.35, t.color, 14);
    if (t.highGround) addFloatText(t.x, t.y, HIGH_Y + 1.1, '▲ HIGH GROUND', '#fde68a', 12);
    window.TD.Audio.play('build');
    emitUI();
    return true;
  }

  function getUpgradeCost(baseCost) {
    return hasTech('fin3') ? Math.round(baseCost * 0.86) : baseCost;
  }

  function applyTier2(tower) {
    const def = window.TD.Data.TOWERS[tower.defId];
    tower.tier = 2;
    tower.name = def.tier2.name;
    Object.assign(tower.stats, def.tier2.mods);
    updateTowerVisualTier(tower);
  }
  function applySpec(tower, spec) {
    tower.tier = 3;
    tower.specId = spec.id;
    tower.name = spec.name;
    Object.assign(tower.stats, spec.mods);
    updateTowerVisualTier(tower);
  }

  function upgradeTower(tower, specIndex) {
    const def = window.TD.Data.TOWERS[tower.defId];
    if (!def) return false;

    if (tower.tier === 1) {
      const cost = getUpgradeCost(def.tier2.cost);
      if (state.budget < cost) return false;
      state.budget -= cost;
      tower.spent += cost;
      applyTier2(tower);
      spawnBurst3D(tower.x, tower.y, tower.highGround ? HIGH_Y + 0.4 : 0.4, '#f5b942', 18);
      addFloatText(tower.x, tower.y, 1.15, 'PROMOTED!', '#fde68a', 14);
      window.TD.Audio.play('cash');
      emitUI();
      return true;
    }
    if (tower.tier === 2 && typeof specIndex === 'number') {
      const spec = def.specs[specIndex];
      if (!spec) return false;
      const cost = getUpgradeCost(spec.cost);
      if (state.budget < cost) return false;
      state.budget -= cost;
      tower.spent += cost;
      applySpec(tower, spec);
      spawnBurst3D(tower.x, tower.y, tower.highGround ? HIGH_Y + 0.5 : 0.5, '#c084fc', 24);
      addFloatText(tower.x, tower.y, 1.25, 'TIER 3 SPEC!', '#e9d5ff', 15);
      window.TD.Audio.play('tech');
      emitUI();
      return true;
    }
    return false;
  }

  function sellTower(tower) {
    const idx = state.towers.indexOf(tower);
    if (idx === -1) return;
    const refundRate = hasTech('fin3') ? 0.82 : 0.65;
    const refund = Math.round(tower.spent * refundRate);
    state.budget += refund;
    if (tower.mesh) entityGroup.remove(tower.mesh);
    state.towers.splice(idx, 1);
    if (state.selectedTower === tower) state.selectedTower = null;
    spawnBurst3D(tower.x, tower.y, 0.3, '#f87171', 12);
    addFloatText(tower.x, tower.y, 0.9, `+$${refund}`, '#34d399', 14);
    window.TD.Audio.play('cash');
    emitUI();
  }

  function findTechNode(nodeId) {
    for (const br of window.TD.Data.TECH_TREE) {
      for (const n of br.nodes) {
        if (n.id === nodeId) return n;
      }
    }
    return null;
  }

  function getTechCost(node) {
    return node.cost + (node.costStep || 0) * techCount(node.id);
  }

  function unlockTech(nodeId) {
    const found = findTechNode(nodeId);
    if (!found) return false;
    if (!found.repeatable && state.unlockedTech.has(nodeId)) return false;
    if (found.req && !state.unlockedTech.has(found.req)) return false;
    const cost = getTechCost(found);
    if (state.storyPoints < cost) return false;

    state.storyPoints -= cost;
    if (found.repeatable) {
      state.techRepeats[nodeId] = techCount(nodeId) + 1;
    } else {
      state.unlockedTech.add(nodeId);
    }

    if (nodeId === 'fin1') {
      state.budget += 180;
      state.stats.earned += 180;
    } else if (nodeId === 'fin4') {
      state.lives = Math.min(state.maxLives + 5, state.lives + 5);
    } else if (nodeId === 'rep_bonus') {
      state.budget += 150;
      state.stats.earned += 150;
    } else if (nodeId === 'rep_hp') {
      state.maxLives += 2;
      state.lives += 2;
    }

    window.TD.Audio.play('tech');
    if (uiCallbacks.onSlack) uiCallbacks.onSlack(`Q4 Roadmap Unlocked: ${found.name}! (${found.desc})`);
    emitUI();
    return true;
  }

  // ==================== SPRINT MODIFIERS & PERK DRAFT ====================
  function getNextOffers() {
    if (!state) return null;
    return window.TD.Data.getWaveOffers(state.wave + 1, state.seedBase);
  }

  function chooseOffer(idx) {
    if (!state) return;
    state.chosenOffer = idx === 1 ? 1 : 0;
    emitUI();
  }

  function rollDraft() {
    const Data = window.TD.Data;
    const rng = Data.makeRng(state.seedBase * 7 + state.wave * 131);
    const pool = Data.PERKS.map((p) => p.id);
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    return picks;
  }

  function pickPerk(id) {
    if (!state || !state.pendingDraft || !state.pendingDraft.includes(id)) return false;
    const p = window.TD.Data.PERKS.find((x) => x.id === id);
    state.perks[id] = perk(id) + 1;
    if (id === 'espresso') {
      state.maxLives += 4;
      state.lives += 4;
    }
    state.pendingDraft = null;
    window.TD.Audio.play('tech');
    if (uiCallbacks.onSlack && p) uiCallbacks.onSlack(`${p.icon} Perk acquired: ${p.name} — ${p.desc}`);
    for (const t of state.towers) updateTowerVisualTier(t);
    saveGame();
    emitUI();
    return true;
  }

  function startNextWave() {
    if (state.gameOver || (state.victory && !state.endless) || state.pendingDraft) return;
    if (state.waveActive) {
      if (state.spawnQueue.length > 0) return;
      const bonus = getEarlyCallBonus();
      state.budget += bonus;
      state.stats.earned += bonus;
      addFloatText(GRID_W / 2, 1.5, 1.5, `EARLY SPRINT +$${bonus}!`, '#34d399', 15);
    }

    const offers = getNextOffers();
    state.activeMod = offers ? offers[state.chosenOffer] : null;
    state.chosenOffer = 0;
    state.placingWall = false;
    state.movingWall = null;

    state.wave++;
    state.waveActive = true;
    state.multi.count = 0;
    state.waveLeaked = false;
    state.waveTimer = 0;

    const Data = window.TD.Data;
    const waveDef = getWaveDef(state.wave);
    const mod = state.activeMod || {};

    const queue = [];
    const groups = waveDef.groups.slice();
    if (mod.extraSwarm) {
      groups.push({ type: 'intern', count: 10 + Math.floor(state.wave / 2), interval: 0.4, delay: 2.0 });
      groups.push({ type: 'subtask', count: 8 + Math.floor(state.wave / 3), interval: 0.35, delay: 4.0 });
    }
    if (mod.extraSyncs) {
      groups.push({ type: 'sync', count: mod.extraSyncs, interval: 1.5, delay: 3.0 });
    }
    for (const g of groups) {
      const isBoss = Data.ENEMIES[g.type] && Data.ENEMIES[g.type].boss;
      const planned = isBoss ? g.count : g.count * (mod.countMult || 1);
      const count = getSpawnCount(g, mod);
      const pack = isBoss ? 1 : planned / count;
      const interval = (g.interval * g.count) / count;
      const baseDelay = g.delay || 0;
      for (let i = 0; i < count; i++) {
        queue.push({ time: baseDelay + i * interval, type: g.type, pack });
      }
    }
    queue.sort((a, b) => a.time - b.time);
    state.spawnQueue = queue;

    if (waveDef.boss) {
      window.TD.Audio.play('boss');
      state.shake = 0.5;
      addFloatText(GRID_W / 2, GRID_H / 2, 2.1, `⚠️ ${waveDef.name} ⚠️`, '#f87171', 20);
    } else {
      window.TD.Audio.play('wave');
    }
    if (state.activeMod) {
      addFloatText(GRID_W / 2, GRID_H / 2 - 1, 1.8, `${state.activeMod.icon} ${state.activeMod.name}`, state.activeMod.kind === 'risky' ? '#fca5a5' : '#a7f3d0', 15);
    }
    window.TD.Audio.setWaveContext(state.wave, !!waveDef.boss);

    if (uiCallbacks.onSlack) {
      const quip = Data.SLACK_QUIPS[Math.floor(Math.random() * Data.SLACK_QUIPS.length)];
      const modTxt = state.activeMod ? ` [${state.activeMod.name}: ${state.activeMod.desc}]` : '';
      uiCallbacks.onSlack(`Sprint ${state.wave}: ${waveDef.name}${modTxt} — ${quip}`);
    }
    emitUI();
  }

  // Non-boss groups spawn fewer enemies. Each one gets the HP and bounty of the enemies it replaces.
  function getSpawnCount(g, mod) {
    const Data = window.TD.Data;
    const B = Data.BALANCE;
    if (Data.ENEMIES[g.type] && Data.ENEMIES[g.type].boss) return g.count;
    const planned = g.count * ((mod && mod.countMult) || 1);
    return Math.max(1, Math.min(B.maxGroup, Math.round(planned * B.packCount)));
  }

  // Every enemy gains flat armor as the Sprints go on. Many weak tier-1 hits then do little damage late in the game.
  function getSeniorityArmor(w) {
    const B = window.TD.Data.BALANCE;
    return Math.max(0, Math.floor((w - B.armorFromWave) * B.armorPerWave));
  }

  function getWaveHpScale(w) {
    return 1 + (w - 1) * 0.11 + Math.pow(Math.max(0, w - 10), 1.28) * 0.055;
  }

  // Extra HP for normal enemies. Bosses use BALANCE.bossRamp instead.
  function getHpRamp(w) {
    const B = window.TD.Data.BALANCE;
    const n = Math.max(0, w - 8);
    return 1 + B.hpRamp * n + B.hpRamp2 * n * n;
  }

  function addBubble(enemy, text, life, fixedPos) {
    state.bubbles.push({ enemy, text, life: life || 2.2, maxLife: life || 2.2, pos: fixedPos || null });
  }

  function randomQuip(def) {
    const list = def.quips || [def.quip];
    return list[Math.floor(Math.random() * list.length)];
  }

  function spawnEnemy(typeId, pathIdx, startDist, pack) {
    const def = window.TD.Data.ENEMIES[typeId];
    if (!def) return null;
    const pIdx = typeof pathIdx === 'number' ? pathIdx : (state.nextPathToggle++ % state.paths.length);
    const mod = state.activeMod || {};
    const rule = state.rule || {};
    const waveScale = getWaveHpScale(state.wave);
    const B = window.TD.Data.BALANCE;
    pack = pack || 1;
    const hpMult = state.diff.hpMult * (state.map.enemyHp || 1) * (mod.hpMult || 1) * (rule.hpMult || 1) * (def.boss ? 1 + B.bossRamp * Math.max(0, state.wave - 10) : B.packHp * pack * getHpRamp(state.wave));
    const maxHp = Math.round(def.hp * waveScale * hpMult);
    let maxShield = def.shield ? Math.round(def.shield * waveScale * hpMult) : 0;
    if (mod.shieldAll && !def.boss) maxShield = Math.max(maxShield, Math.round(maxHp * mod.shieldAll));
    const pos = samplePath(state.paths[pIdx], startDist || 0);

    const e = {
      id: state.nextId++,
      defId: def.id,
      name: def.name,
      icon: def.icon,
      color: def.color,
      radius: def.radius,
      boss: !!def.boss,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      stealth: !!def.stealth || (!!mod.stealthAll && !def.boss),
      revealedTimer: 0,
      radarRevealed: false,
      baseSpeed: def.speed * state.diff.speedMult * (mod.speedMult || 1) * (rule.speedMult || 1),
      armor: def.armor || 0,
      flatArmor: (def.flatArmor || 0) + getSeniorityArmor(state.wave),
      armorShred: 0,
      pack,
      bounty: Math.max(3, Math.round(def.bounty * pack * B.bounty * state.diff.bountyMult * (mod.bountyMult || 1) * (rule.bountyMult || 1))),
      lives: def.lives || 1,
      pathIdx: pIdx,
      dist: startDist || 0,
      x: pos.x,
      y: pos.y,
      angle: pos.angle,
      bob: Math.random() * Math.PI * 2,
      slow: 0,
      slowTimer: 0,
      stunTimer: 0,
      markTimer: 0,
      distractTimer: 0,
      comboCd: 0,
      dotDps: 0,
      dotTimer: 0,
      dotOwner: null,
      healCooldown: 1.5,
      summonCooldown: def.summonInterval || 5,
      hitFlash: 0,
      flashOn: false,
      visOn: null,
      phaseDone: false,
      hackTimer: 0,
      stolen: 0,
      def
    };
    const mesh = window.TD.Assets3D.buildEnemyMesh(e, gxToWx, gyToWz);
    // Enemies that carry a bigger share of HP look bigger
    mesh.userData.size = pack > 1 ? Math.min(1.35, Math.pow(pack, 0.3)) : 1;
    mesh.scale.setScalar(mesh.userData.size);
    entityGroup.add(mesh);
    e.mesh = mesh;
    state.enemies.push(e);

    if (!startDist) {
      if (e.boss) {
        addBubble(e, def.quip, 3.0);
      } else if (state.bubbleCd <= 0 && Math.random() < 0.15) {
        addBubble(e, randomQuip(def), 2.2);
        state.bubbleCd = 2.0;
      }
    }
    return e;
  }

  function isEnemyVisible(e) {
    return !e.stealth || e.radarRevealed || e.revealedTimer > 0;
  }

  // ==================== COMBOS ====================
  function comboBoost() {
    return Math.pow(1.3, perk('combo'));
  }

  function discoverCombo(id) {
    state.stats.combos++;
    if (discoveredCombos.has(id)) return;
    discoveredCombos.add(id);
    lsSet(COMBO_KEY, Array.from(discoveredCombos));
    const c = window.TD.Data.COMBOS.find((x) => x.id === id);
    if (c && uiCallbacks.onSlack) uiCallbacks.onSlack(`🤜 NEW COMBO DISCOVERED: ${c.name} ${c.desc}`);
    window.TD.Audio.play('tech');
    if (uiCallbacks.onCombo) uiCallbacks.onCombo(id);
  }

  function showCombo(id, enemy, withText) {
    discoverCombo(id);
    if (withText && enemy.comboCd <= 0) {
      const c = window.TD.Data.COMBOS.find((x) => x.id === id);
      addFloatText(enemy.x, enemy.y, 1.25, c ? c.name : id, '#e879f9', 13);
      enemy.comboCd = 0.8;
    }
  }

  function damageEnemy(enemy, rawDmg, sourceTower, opts) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return 0;
    opts = opts || {};

    let dmg = rawDmg;

    if (enemy.shield > 0) {
      let shDmg = dmg * (opts.shieldMult || 1.0);
      if (opts.isBurst) shDmg *= 0.28;
      const absorbed = Math.min(enemy.shield, shDmg);
      enemy.shield -= absorbed;
      enemy.hitFlash = 0.08;
      if (enemy.shield <= 0) {
        if (enemy.shieldMesh) enemy.shieldMesh.visible = false;
        spawnBurst3D(enemy.x, enemy.y, 0.55, '#38bdf8', 14);
        addFloatText(enemy.x, enemy.y, 1.05, 'NDA SHATTERED!', '#67e8f9', 13);
      } else if (!opts.quiet) {
        addFloatText(enemy.x, enemy.y, 0.9, `🛡️ ${Math.round(absorbed)}`, '#93c5fd', 10);
      }
      return absorbed;
    }

    // Damage dealt per frame (beams, damage over time) passes flatScale = frame time,
    // so flat armor and the 1-damage minimum work per second and not per frame
    const flatScale = opts.flatScale !== undefined ? opts.flatScale : 1;
    const effFlat = Math.max(0, enemy.flatArmor * (1 - (opts.armorPierce || 0)) * (hasTech('eng2') ? 0.5 : 1)) * flatScale;
    dmg = Math.max(flatScale, dmg - effFlat);

    const effectiveArmor = Math.max(0, enemy.armor - enemy.armorShred) * (1 - (opts.armorPierce || 0));
    dmg *= 1 - effectiveArmor;

    if (enemy.markTimer > 0 && opts.markSynergy) {
      dmg *= (hasTech('ops2') ? 1.45 : 1.3) * comboBoost();
      showCombo('marked', enemy, !opts.beam);
    }
    if (opts.beam && enemy.distractTimer > 0) {
      dmg *= 1.35 * comboBoost();
      showCombo('not_listening', enemy, true);
    }
    if (opts.airpods && enemy.dotTimer > 0) {
      dmg *= 1.25 * comboBoost();
      showCombo('paper_cut', enemy, true);
    }

    let bsod = false;
    if (opts.bsodMult && (enemy.slowTimer > 0 || enemy.stunTimer > 0)) {
      dmg *= opts.bsodMult * comboBoost();
      bsod = true;
      showCombo('bsod', enemy, false);
    }

    let crit = false;
    const sittingDuck = opts.sniper && enemy.stunTimer > 0;
    if (sittingDuck || (opts.critChance && Math.random() < opts.critChance)) {
      dmg *= opts.critMult || 1.85;
      crit = true;
      if (sittingDuck) {
        dmg *= comboBoost();
        showCombo('sitting_duck', enemy, false);
      }
    }

    dmg = Math.max(1, dmg);
    enemy.hp -= dmg;
    enemy.hitFlash = 0.1;
    state.stats.damageDealt += dmg;
    if (sourceTower) sourceTower.damageDealt += dmg;

    if (bsod) addFloatText(enemy.x, enemy.y, 0.95, `BSOD! ${Math.round(dmg)}`, '#38bdf8', 13);
    else if (sittingDuck) addFloatText(enemy.x, enemy.y, 0.95, `SITTING DUCK! ${Math.round(dmg)}`, '#fb923c', 14);
    else if (crit) addFloatText(enemy.x, enemy.y, 0.95, `CRIT ${Math.round(dmg)}!`, '#fde047', 13);
    else if (!opts.quiet) addFloatText(enemy.x, enemy.y, 0.78, `${Math.round(dmg)}`, '#f8fafc', 10);

    if (enemy.hp <= 0) {
      killEnemy(enemy, sourceTower);
    } else if (enemy.boss && !enemy.phaseDone && enemy.hp <= enemy.maxHp * 0.5) {
      triggerBossPhase(enemy);
    }
    return dmg;
  }

  // ==================== BOSS PHASES ====================
  function triggerBossPhase(e) {
    e.phaseDone = true;
    const ph = e.def.phase;
    if (!ph) return;
    state.shake = 0.6;
    window.TD.Audio.play('boss');
    addFloatText(e.x, e.y, 2.0, `⚠️ ${ph.name}!`, '#f87171', 18);
    addBubble(e, e.def.quip, 2.6);
    if (uiCallbacks.onSlack) uiCallbacks.onSlack(`🚨 ${e.name} — ${ph.name}: ${ph.desc}`);
    if (e.mesh && e.mesh.userData.onPhase) e.mesh.userData.onPhase();
    spawnShockwave3D(e.x, e.y, 2.4, 0xef4444);

    if (e.defId === 'boss_vp') {
      e.maxShield = Math.round(e.maxHp * 0.25);
      e.shield = e.maxShield;
      if (e.shieldMesh) e.shieldMesh.visible = true;
      for (let i = 0; i < 4; i++) spawnEnemy('ghost', e.pathIdx, Math.max(0.01, e.dist - 0.4 - i * 0.3));
    } else if (e.defId === 'boss_rto') {
      buildLockdownWalls(e);
    } else if (e.defId === 'boss_reorg') {
      e.baseSpeed *= 1.35;
      for (let i = 0; i < 3; i++) spawnEnemy('scope', e.pathIdx, Math.max(0.01, e.dist - 0.3 - i * 0.35));
    } else if (e.defId === 'boss_ai') {
      e.hackTimer = 0;
    } else if (e.defId === 'boss_pe') {
      const stolen = Math.round(state.budget * 0.2);
      state.budget -= stolen;
      e.stolen = stolen;
      addFloatText(GRID_W / 2, 1.4, 1.6, `-$${stolen} STOLEN BY PRIVATE EQUITY!`, '#f87171', 16);
      for (let i = 0; i < 2; i++) spawnEnemy('legacy', e.pathIdx, Math.max(0.01, e.dist - 0.5 - i * 0.6));
    }
  }

  function buildLockdownWalls(boss) {
    const candidates = state.towers
      .filter((t) => !t.highGround && !t.stats.lobsOverWalls)
      .map((t) => ({ t, d: Math.hypot(t.x - boss.x, t.y - boss.y) }))
      .filter((c) => c.d < 7)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { t, d } of candidates) {
      const dx = (boss.x - t.x) / d, dy = (boss.y - t.y) / d;
      const cx = t.x + dx * 0.65, cy = t.y + dy * 0.65;
      const px = -dy * 0.6, py = dx * 0.6;
      const w = { x1: cx - px, y1: cy - py, x2: cx + px, y2: cy + py, style: 'beige', life: 14, age: 0 };
      w.mesh = window.TD.Assets3D.buildCubicleWall(w, gxToWx, gyToWz);
      w.mesh.scale.y = 0.01;
      fxGroup.add(w.mesh);
      state.tempWalls.push(w);
      addFloatText(cx, cy, 1.1, 'LOCKDOWN!', '#fca5a5', 12);
    }
  }

  function bossAiHack(e) {
    const targets = state.towers
      .filter((t) => t.hackedTimer <= 0 && Math.hypot(t.x - e.x, t.y - e.y) < 7)
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 2);
    for (const t of targets) {
      t.hackedTimer = 4;
      addFloatText(t.x, t.y, 1.3, '🤖 HACKED!', '#f87171', 13);
      spawnLine3D(gxToWx(e.x), 1.6, gyToWz(e.y), gxToWx(t.x), (t.highGround ? HIGH_Y : 0) + 0.8, gyToWz(t.y), 0xef4444, 0.5, true);
    }
    if (targets.length) window.TD.Audio.play('zap');
  }

  function killEnemy(enemy, sourceTower) {
    if (enemy.dead) return;
    enemy.dead = true;
    if (enemy.mesh) {
      state.dying.push({ mesh: enemy.mesh, t: 0, boss: enemy.boss });
      enemy.mesh = null;
    }
    state.stats.kills++;
    if (sourceTower) {
      sourceTower.kills++;
      addTowerXp(sourceTower, enemy.boss ? 15 : 1);
    }

    const bountyMult = (hasTech('fin1') ? 1.12 : 1.0) * Math.pow(1.15, perk('bounty'));
    const gain = Math.round(enemy.bounty * bountyMult);
    state.budget += gain;
    state.stats.earned += gain;
    state.score += Math.round(gain * scoreMult());

    spawnBurst3D(enemy.x, enemy.y, 0.45, enemy.color, enemy.boss ? 34 : 12);
    addFloatText(enemy.x, enemy.y, 1.05, `+$${gain}`, '#34d399', enemy.boss ? 16 : 12);
    window.TD.Audio.play(enemy.boss ? 'cash' : 'kill');

    if (enemy.stolen) {
      state.budget += enemy.stolen;
      addFloatText(GRID_W / 2, 1.6, 1.7, `+$${enemy.stolen} FUNDS RECOVERED!`, '#34d399', 16);
    }

    // Multi-kill counter
    state.multi.count++;
    state.multi.timer = 1.0;
    if (state.multi.count >= 3) {
      const b = Math.min(4, state.multi.count - 2);
      state.budget += b;
      state.stats.earned += b;
      state.multiText = { text: `SYNERGY x${state.multi.count}!`, sub: `+$${b}`, life: 1.3, pop: 1 };
    }

    if (enemy.boss) {
      state.bossesKilled++;
      state.score += Math.round(1000 * scoreMult());
      state.slowMo = 1.4;
      state.shake = 0.9;
      const confetti = ['#f87171', '#facc15', '#34d399', '#38bdf8', '#a78bfa', '#f472b6'];
      confetti.forEach((c) => spawnBurst3D(enemy.x, enemy.y, 0.9, c, 14));
      spawnShockwave3D(enemy.x, enemy.y, 3.2, 0xfacc15);
      state.multiText = { text: 'BOSS DEFEATED!', sub: enemy.name, life: 2.4, pop: 1, big: true };
      window.TD.Audio.play('tech');
    }

    if (sourceTower && sourceTower.stats.killBoom) {
      const boomR = 1.6 * (hasTech('ops3') ? 1.24 : 1);
      spawnShockwave3D(enemy.x, enemy.y, boomR, 0xfb923c);
      for (const other of state.enemies) {
        if (!other.dead && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= boomR) {
          damageEnemy(other, sourceTower.stats.killBoom, sourceTower, { quiet: true });
        }
      }
    }

    if (enemy.def.splitsInto) {
      const count = enemy.def.splitCount || 2;
      addFloatText(enemy.x, enemy.y, 1.3, 'SPLIT!', '#d8b4fe', 12);
      for (let i = 0; i < count; i++) {
        spawnEnemy(enemy.def.splitsInto, enemy.pathIdx, Math.max(0.01, enemy.dist - 0.3 + i * 0.2), enemy.pack);
      }
    }
  }

  // ==================== ACTIVE ABILITIES ====================
  function abilityCdMult() {
    return (hasTech('ops1') ? 0.78 : 1.0) * Math.pow(0.85, perk('cooldown')) * ((state.rule && state.rule.cdMult) || 1);
  }

  function getAlarmRadius() {
    return ALARM_RADIUS * (hasTech('ops3') ? 1.24 : 1);
  }

  function cancelModes() {
    if (!state) return;
    state.placingTowerId = null;
    state.placingWall = false;
    state.movingWall = null;
    state.aiming = null;
  }

  function useAbility(name) {
    if (state.gameOver || state.paused) return false;
    const ab = state.abilities[name];
    if (!ab) return false;

    if (name === 'alarm') {
      if (state.aiming === 'alarm') {
        state.aiming = null;
        emitUI();
        return false;
      }
      if (ab.cd > 0) return false;
      cancelModes();
      state.aiming = 'alarm';
      state.selectedTower = null;
      state.selectedWall = null;
      emitUI();
      return true;
    }

    if (ab.cd > 0) return false;
    const powerMult = hasTech('ops4') ? 1.5 : 1.0;
    ab.cd = ab.maxCd * abilityCdMult();

    if (name === 'decline') {
      const dur = 4.0 * powerMult;
      ab.active = dur;
      state.stampFlash = 1.0;
      state.shake = 0.28;
      for (const e of state.enemies) {
        e.stunTimer = Math.max(e.stunTimer, e.boss ? dur * 0.4 : dur * 0.72);
        e.slow = Math.max(e.slow, 0.52);
        e.slowTimer = Math.max(e.slowTimer, dur + 2.0);
        if (e.stealth) e.revealedTimer = Math.max(e.revealedTimer, dur + 2.5);
      }
      window.TD.Audio.play('stamp');
      if (uiCallbacks.onSlack) uiCallbacks.onSlack('🚫 DECLINED ALL MEETINGS! Threats frozen & Stealth exposed.');
    } else if (name === 'coffee') {
      const dur = 5.5 * powerMult;
      ab.active = dur;
      for (const t of state.towers) spawnBurst3D(t.x, t.y, t.highGround ? HIGH_Y + 0.5 : 0.5, '#fbbf24', 10);
      window.TD.Audio.play('coffee');
      if (uiCallbacks.onSlack) uiCallbacks.onSlack('⚡ DOUBLE ESPRESSO RUN! All towers overclocked!');
    }
    emitUI();
    return true;
  }

  // The Fire Alarm hits only a circle around the point the player clicks
  function fireAlarmAt(gx, gy) {
    const ab = state.abilities.alarm;
    if (ab.cd > 0) return false;
    const powerMult = hasTech('ops4') ? 1.5 : 1.0;
    ab.cd = ab.maxCd * abilityCdMult();
    ab.active = 1.2;
    state.aiming = null;
    state.alarmFlash = 1.0;
    state.shake = 0.42;
    const radius = getAlarmRadius();
    const dmg = (200 + state.wave * 36) * powerMult;
    spawnShockwave3D(gx, gy, radius, 0xef4444);
    spawnBurst3D(gx, gy, 0.4, '#f87171', 24);
    let hits = 0;
    for (const e of state.enemies.slice()) {
      if (e.dead || Math.hypot(e.x - gx, e.y - gy) > radius) continue;
      hits++;
      const slowed = e.slowTimer > 0;
      damageEnemy(e, dmg, null, { armorPierce: 0.6, shieldMult: 2.3, quiet: false });
      if (!e.boss) {
        e.dist = Math.max(0, e.dist - (slowed ? 2.6 : 1.3));
        e.stunTimer = Math.max(e.stunTimer, 1.35);
        if (slowed) showCombo('evacuation', e, true);
      } else if (hasTech('ops4')) {
        e.stunTimer = Math.max(e.stunTimer, 1.8);
      }
      spawnBurst3D(e.x, e.y, 0.5, '#f87171', 7);
    }
    window.TD.Audio.play('alarm');
    if (uiCallbacks.onSlack) uiCallbacks.onSlack(`🚨 FIRE ALARM PULLED! ${hits} threats evacuated, NDA shields shredded!`);
    emitUI();
    return true;
  }

  // ==================== FACILITIES: CUBICLE WALLS ====================
  function wallFromCenter(cx, cy, ang, len) {
    len = len || WALL_LEN;
    const dx = Math.cos(ang) * len / 2, dy = Math.sin(ang) * len / 2;
    return { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
  }

  function isWallPlaceable(w) {
    for (let i = 0; i <= 6; i++) {
      const f = i / 6;
      const px = w.x1 + (w.x2 - w.x1) * f, py = w.y1 + (w.y2 - w.y1) * f;
      if (px < 0.3 || px > GRID_W - 0.3 || py < 0.3 || py > GRID_H - 0.3) return false;
      for (const p of state.paths) {
        for (const s of p.segs) {
          if (distToSegment(px, py, s.x1, s.y1, s.x2, s.y2) < 0.55) return false;
        }
      }
      for (const t of state.towers) {
        if (Math.hypot(px - t.x, py - t.y) < 0.5) return false;
      }
      if (Math.hypot(px - state.map.espresso.x, py - state.map.espresso.y) < 1.0) return false;
      if (nearPlatform(px, py, 0.15)) return false;
      for (const pr of (state.map.props || [])) {
        if (Math.hypot(px - pr.x, py - pr.y) < 0.45) return false;
      }
    }
    for (const o of state.walls) {
      if (o === state.movingWall) continue;
      if (segmentsIntersect(w.x1, w.y1, w.x2, w.y2, o.x1, o.y1, o.x2, o.y2)) return false;
      if (distToSegment((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, o.x1, o.y1, o.x2, o.y2) < 0.3) return false;
    }
    return true;
  }

  function wallLength(w) {
    return Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  }

  // Pick up a partition. The next click puts it down somewhere else.
  function startMoveWall(w) {
    if (!state || state.waveActive || state.walls.indexOf(w) === -1) return false;
    if (state.budget < WALL_MOVE_COST) return false;
    state.placingTowerId = null;
    state.aiming = null;
    state.placingWall = true;
    state.movingWall = w;
    state.wallAngle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    state.selectedTower = null;
    state.selectedWall = null;
    emitUI();
    return true;
  }

  function dropMovedWall(cx, cy) {
    const old = state.movingWall;
    if (state.waveActive) {
      addFloatText(cx, cy, 0.8, 'MOVE BETWEEN SPRINTS', '#f87171', 11);
      return false;
    }
    const w = wallFromCenter(cx, cy, state.wallAngle, wallLength(old));
    if (!isWallPlaceable(w) || state.budget < WALL_MOVE_COST) {
      addFloatText(cx, cy, 0.8, state.budget < WALL_MOVE_COST ? 'NOT ENOUGH BUDGET' : 'CANNOT PLACE HERE', '#f87171', 11);
      return false;
    }
    state.budget -= WALL_MOVE_COST;
    spawnBurst3D((old.x1 + old.x2) / 2, (old.y1 + old.y2) / 2, 0.5, '#94a3b8', 10);
    if (old.mesh) mapGroup.remove(old.mesh);
    Object.assign(old, w);
    buildWallMesh(old);
    state.movingWall = null;
    state.placingWall = false;
    spawnBurst3D(cx, cy, 0.5, '#94a3b8', 12);
    window.TD.Audio.play('build');
    emitUI();
    return true;
  }

  // ==================== 3D VFX ====================
  function spawnBurst3D(gx, gy, wy, hexColor, count) {
    const col = new THREE.Color(hexColor);
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    const mat = new THREE.MeshBasicMaterial({ color: col });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(gxToWx(gx), wy, gyToWz(gy));
      fxGroup.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.6;
      state.particles.push({
        mesh: m, vx: Math.cos(ang) * spd, vy: 1.4 + Math.random() * 2.4, vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.3, maxLife: 0.65
      });
    }
  }

  function spawnShockwave3D(gx, gy, maxR, hexColor) {
    const ring = createRingMesh(1, hexColor, 0.75);
    ring.position.set(gxToWx(gx), 0.1, gyToWz(gy));
    ring.scale.set(0.15, 1, 0.15);
    fxGroup.add(ring);
    state.shockwaves.push({ mesh: ring, r: 0.15, maxR, alpha: 0.8 });
  }

  function spawnLine3D(x1, y1, z1, x2, y2, z2, hexColor, life, jagged) {
    const pts = [new THREE.Vector3(x1, y1, z1)];
    if (jagged) {
      pts.push(new THREE.Vector3(
        (x1 + x2) / 2 + (Math.random() - 0.5) * 0.45,
        (y1 + y2) / 2 + (Math.random() - 0.5) * 0.3,
        (z1 + z2) / 2 + (Math.random() - 0.5) * 0.45
      ));
    }
    pts.push(new THREE.Vector3(x2, y2, z2));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: hexColor, transparent: true, opacity: 1 })
    );
    fxGroup.add(line);
    state.lightnings.push({ mesh: line, life, maxLife: life });
  }

  function addFloatText(gx, gy, wy, text, color, size) {
    state.floatTexts.push({
      wx: gxToWx(gx), wy, wz: gyToWz(gy),
      text, color: color || '#fff', size: size || 12,
      life: 0.95, maxLife: 0.95
    });
  }

  function pickTarget(tower, range) {
    let best = null;
    let bestScore = -Infinity;
    for (const e of state.enemies) {
      if (e.dead || e.hp <= 0) continue;
      if (!isEnemyVisible(e) && !tower.stats.radar) continue;
      if (!hasLineOfSight(tower, e)) continue;
      const d = Math.hypot(e.x - tower.x, e.y - tower.y);
      if (d > range) continue;

      let score = 0;
      if (tower.targetMode === 'first') score = e.dist;
      else if (tower.targetMode === 'last') score = -e.dist;
      else if (tower.targetMode === 'strong') score = e.hp + e.shield + (e.boss ? 100000 : 0);
      else if (tower.targetMode === 'close') score = -d;

      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function applyStatus(enemy, st, owner, slowMult) {
    if (st.reveals && enemy.stealth) {
      if (enemy.revealedTimer <= 0 && !enemy.radarRevealed) {
        addFloatText(enemy.x, enemy.y, 1.1, 'EXPOSED!', '#67e8f9', 11);
      }
      enemy.revealedTimer = Math.max(enemy.revealedTimer, 4.5);
    }
    if (owner && owner.defId === 'airpods') enemy.distractTimer = 2.0;
    if (enemy.shield > 0) return;
    if (st.slow) {
      enemy.slow = Math.max(enemy.slow, st.slow);
      enemy.slowTimer = Math.max(enemy.slowTimer, (st.slowDur || 2.5) * slowMult);
    }
    if (st.microSlow) {
      enemy.slow = Math.max(enemy.slow, st.microSlow);
      enemy.slowTimer = Math.max(enemy.slowTimer, 0.85);
    }
    if (st.marks) enemy.markTimer = Math.max(enemy.markTimer, 5.2 * slowMult);
    if (st.dot) {
      enemy.dotDps = Math.max(enemy.dotDps, st.dot);
      enemy.dotTimer = Math.max(enemy.dotTimer, (st.dotDur || 3.0) * slowMult);
      enemy.dotOwner = owner;
    }
  }

  // ==================== UPDATE LOOP ====================
  function update(dt) {
    if (!state) return;

    if (keysDown.has('a') || keysDown.has('arrowleft')) cam.targetAzimuth -= dt * 1.4;
    if (keysDown.has('d') || keysDown.has('arrowright')) cam.targetAzimuth += dt * 1.4;

    cam.azimuth += (cam.targetAzimuth - cam.azimuth) * Math.min(1, dt * 10);
    cam.polar += (cam.targetPolar - cam.polar) * Math.min(1, dt * 10);
    cam.dist += (cam.targetDist - cam.dist) * Math.min(1, dt * 10);

    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 0.45 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 0.45 : 0;
    camera.position.set(
      Math.sin(cam.azimuth) * Math.sin(cam.polar) * cam.dist + shakeX,
      Math.cos(cam.polar) * cam.dist + shakeY,
      Math.cos(cam.azimuth) * Math.sin(cam.polar) * cam.dist + 0.5
    );
    camera.lookAt(0, 0.25, 0.15);

    if (state.multiText) {
      state.multiText.life -= dt;
      state.multiText.pop = Math.max(0, state.multiText.pop - dt * 4);
      if (state.multiText.life <= 0) state.multiText = null;
    }

    if (state.paused || state.gameOver) return;

    let simDt = dt * state.speed;
    if (state.slowMo > 0) {
      state.slowMo -= dt;
      simDt *= 0.3;
    }
    state.time += simDt;

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.5);
    if (state.stampFlash > 0) state.stampFlash = Math.max(0, state.stampFlash - dt * 0.75);
    if (state.alarmFlash > 0) state.alarmFlash = Math.max(0, state.alarmFlash - dt * 1.1);
    if (state.bubbleCd > 0) state.bubbleCd -= simDt;

    if (state.multi.timer > 0) {
      state.multi.timer -= simDt;
      if (state.multi.timer <= 0) state.multi.count = 0;
    }

    if (Math.random() < simDt * 3.5) {
      spawnBurst3D(state.map.espresso.x, state.map.espresso.y, 1.25, '#fef3c7', 1);
    }

    for (const k of Object.keys(state.abilities)) {
      const ab = state.abilities[k];
      if (ab.cd > 0) ab.cd = Math.max(0, ab.cd - simDt);
      if (ab.active > 0) ab.active = Math.max(0, ab.active - simDt);
    }

    if (state.waveActive && state.spawnQueue.length > 0) {
      state.waveTimer += simDt;
      while (state.spawnQueue.length > 0 && state.spawnQueue[0].time <= state.waveTimer) {
        const q = state.spawnQueue.shift();
        spawnEnemy(q.type, undefined, 0, q.pack);
      }
    }

    // Temporary lockdown walls rise, then sink away
    for (let i = state.tempWalls.length - 1; i >= 0; i--) {
      const w = state.tempWalls[i];
      w.age += simDt;
      w.life -= simDt;
      w.mesh.scale.y = w.life < 0.4 ? Math.max(0.01, w.life / 0.4) : Math.min(1, w.age / 0.35);
      if (w.life <= 0) {
        fxGroup.remove(w.mesh);
        state.tempWalls.splice(i, 1);
      }
    }

    for (const t of state.towers) t.jamFactor = 0;
    for (const e of state.enemies) e.radarRevealed = false;
    state.jamLinks = [];

    for (const t of state.towers) {
      if (!t.stats.radar || t.hackedTimer > 0) continue;
      const eff = getTowerEffectiveStats(t);
      for (const e of state.enemies) {
        if (!e.dead && e.stealth && Math.hypot(e.x - t.x, e.y - t.y) <= eff.range) {
          e.radarRevealed = true;
        }
      }
    }

    // Update enemies
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.dead || e.hp <= 0) {
        if (e.mesh) entityGroup.remove(e.mesh);
        state.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash -= simDt;
      if (e.revealedTimer > 0) e.revealedTimer -= simDt;
      if (e.slowTimer > 0) { e.slowTimer -= simDt; if (e.slowTimer <= 0) e.slow = 0; }
      if (e.stunTimer > 0) e.stunTimer -= simDt;
      if (e.markTimer > 0) e.markTimer -= simDt;
      if (e.distractTimer > 0) e.distractTimer -= simDt;
      if (e.comboCd > 0) e.comboCd -= simDt;

      // Sync Jammer (permanent cubicle walls block the jamming signal)
      if (e.def.jamRange && e.stunTimer <= 0) {
        let nearest = null, minD = e.def.jamRange;
        for (const t of state.towers) {
          if (t.stats.type === 'aura') continue;
          const d = Math.hypot(t.x - e.x, t.y - e.y);
          if (d < minD && !wallBlocks(e.x, e.y, t.x, t.y, false)) { minD = d; nearest = t; }
        }
        if (nearest) {
          nearest.jamFactor = Math.max(nearest.jamFactor, e.def.jamAmount || 0.45);
          state.jamLinks.push({
            ex: gxToWx(e.x), ez: gyToWz(e.y),
            tx: gxToWx(nearest.x), ty: (nearest.highGround ? HIGH_Y : 0) + 0.55, tz: gyToWz(nearest.y)
          });
        }
      }

      if (e.dotTimer > 0) {
        e.dotTimer -= simDt;
        damageEnemy(e, e.dotDps * simDt, e.dotOwner, { armorPierce: 0.85, quiet: true, flatScale: simDt });
        if (e.dead) { state.enemies.splice(i, 1); continue; }
      }

      if (e.def.healRate) {
        e.healCooldown -= simDt;
        if (e.healCooldown <= 0) {
          e.healCooldown = 1.6;
          spawnShockwave3D(e.x, e.y, e.def.healRadius, 0x34d399);
          for (const ally of state.enemies) {
            if (!ally.dead && ally.hp < ally.maxHp && Math.hypot(ally.x - e.x, ally.y - e.y) <= e.def.healRadius) {
              ally.hp = Math.min(ally.maxHp, ally.hp + e.def.healRate * 1.6 * e.pack);
            }
          }
        }
      }

      if (e.def.summonType) {
        e.summonCooldown -= simDt;
        if (e.summonCooldown <= 0) {
          e.summonCooldown = e.def.summonInterval;
          spawnEnemy(e.def.summonType, e.pathIdx, Math.max(0.01, e.dist - 0.3));
          addBubble(e, e.def.quip, 1.8);
        }
      }

      if (e.defId === 'boss_ai' && e.phaseDone && e.stunTimer <= 0) {
        e.hackTimer -= simDt;
        if (e.hackTimer <= 0) {
          e.hackTimer = 7;
          bossAiHack(e);
        }
      }

      let speedMult = 1.0;
      for (const ally of state.enemies) {
        if (ally !== e && !ally.dead && ally.def.auraSpeed) {
          if (Math.hypot(ally.x - e.x, ally.y - e.y) <= ally.def.auraRadius) {
            speedMult = Math.max(speedMult, 1 + ally.def.auraSpeed);
          }
        }
      }

      const effSlow = Math.min(0.7, e.slow * (1 - (e.def.slowResist || 0)));
      e.hasted = speedMult > 1;
      e.curSpeed = e.stunTimer > 0 ? 0 : e.baseSpeed * speedMult * (1 - effSlow);
      if (e.stunTimer <= 0) {
        const moveSpeed = e.curSpeed;
        e.dist += moveSpeed * simDt;
        e.bob += moveSpeed * simDt * 7;
      }

      const pathData = state.paths[e.pathIdx];
      const pos = samplePath(pathData, e.dist);
      e.x = pos.x; e.y = pos.y; e.angle = pos.angle;

      if (e.mesh) {
        e.mesh.position.set(gxToWx(e.x), 0.02, gyToWz(e.y));
        e.mesh.rotation.y = -e.angle;
        if (e.mesh.userData.animate) e.mesh.userData.animate(e, simDt, state.time);
        if (e.shieldMesh) e.shieldMesh.rotation.y -= simDt * 1.4;
        const flash = e.hitFlash > 0;
        if (flash !== e.flashOn) {
          for (const m of e.flashMats) m.emissive.setHex(flash ? 0x777777 : 0x000000);
          e.flashOn = flash;
        }
        if (e.stealth) {
          const vis = isEnemyVisible(e);
          if (vis !== e.visOn) {
            for (const m of e.fadeMats) m.opacity = vis ? Math.min(0.9, m.userData.baseOpacity) : 0.2;
            e.visOn = vis;
          }
        }
      }

      if (e.dist >= pathData.totalLen) {
        const lost = e.lives * ((state.activeMod && state.activeMod.leakMult) || 1);
        state.lives = Math.max(0, state.lives - lost);
        state.stats.leaks += lost;
        state.waveLeaked = true;
        state.shake = 0.4;
        spawnBurst3D(state.map.espresso.x, state.map.espresso.y, 0.85, '#ef4444', 18);
        addFloatText(state.map.espresso.x, state.map.espresso.y, 1.6, `-${lost} ☕!`, '#f87171', 16);
        addBubble(null, randomQuip(e.def), 2.0, { x: state.map.espresso.x, y: state.map.espresso.y });
        window.TD.Audio.play('leak');
        if (e.mesh) entityGroup.remove(e.mesh);
        e.dead = true;
        state.enemies.splice(i, 1);

        if (state.lives <= 0) {
          state.gameOver = true;
          updateRecord(Math.max(0, state.wave - 1));
          lsRemove(SAVE_KEY);
          emitUI();
          if (uiCallbacks.onEnd) uiCallbacks.onEnd(false);
          return;
        }
      }
    }

    // Dying enemies tip over and shrink
    for (let i = state.dying.length - 1; i >= 0; i--) {
      const d = state.dying[i];
      d.t += simDt;
      const f = Math.min(1, d.t / 0.35);
      d.mesh.rotation.z = -f * Math.PI / 2 * 0.9;
      const s = d.t > 0.3 ? Math.max(0.01, 1 - (d.t - 0.3) / 0.3) : 1;
      d.mesh.scale.setScalar(s * (d.mesh.userData.size || 1));
      if (d.t > (d.boss ? 0.9 : 0.6)) {
        entityGroup.remove(d.mesh);
        state.dying.splice(i, 1);
      }
    }

    for (let i = state.bubbles.length - 1; i >= 0; i--) {
      const b = state.bubbles[i];
      b.life -= simDt;
      if (b.life <= 0 || (b.enemy && b.enemy.dead)) state.bubbles.splice(i, 1);
    }

    if (state.selectedEnemy && state.selectedEnemy.dead) state.selectedEnemy = null;

    for (const b of state.beams) fxGroup.remove(b.mesh);
    state.beams = [];

    // Update towers
    for (const t of state.towers) {
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - simDt * 6);
      if (t.radarGroup) t.radarGroup.rotation.y += simDt * 2.4;
      if (t.crystal) t.crystal.rotation.y += simDt * 3.2;
      if (t.gyro) { t.gyro.rotation.x += simDt * 2.1; t.gyro.rotation.y += simDt * 1.6; }
      if (t.rankStars) t.rankStars.rotation.y += simDt * 1.5;

      if (t.hackedTimer > 0) {
        t.hackedTimer -= simDt;
        if (t.headGroup) t.headGroup.rotation.y += simDt * 14;
        t.beamTargetId = null;
        continue;
      }

      const st = getTowerEffectiveStats(t);
      const tWy = (t.highGround ? HIGH_Y : 0) + 0.68;

      if (st.type === 'beam') {
        const maxTargets = st.beamTargets || 1;
        const targets = [];
        if (maxTargets === 1) {
          const single = pickTarget(t, st.range);
          if (single) targets.push(single);
        } else {
          const inRange = state.enemies
            .filter((e) => !e.dead && isEnemyVisible(e) && hasLineOfSight(t, e) && Math.hypot(e.x - t.x, e.y - t.y) <= st.range)
            .sort((a, b) => b.dist - a.dist)
            .slice(0, maxTargets);
          targets.push(...inRange);
        }

        if (targets.length > 0) {
          const primary = targets[0];
          t.angle = Math.atan2(primary.y - t.y, primary.x - t.x);
          if (t.beamTargetId === primary.id) {
            t.beamRamp = Math.min(st.maxRamp || 3.0, t.beamRamp + simDt * 0.6);
          } else {
            t.beamTargetId = primary.id;
            t.beamRamp = 1.0;
          }

          for (const target of targets) {
            target.armorShred = Math.min(0.45, Math.max(target.armorShred, 0.25));
            damageEnemy(target, st.damage * t.beamRamp * simDt, t, {
              flatScale: simDt,
              armorPierce: st.armorPierce, shieldMult: st.shieldMult, markSynergy: true, beam: true, quiet: true
            });
            const p1 = new THREE.Vector3(gxToWx(t.x), tWy + 0.35, gyToWz(t.y));
            const p2 = new THREE.Vector3(gxToWx(target.x), target.radius * 1.25, gyToWz(target.y));
            const cyl = new THREE.Mesh(
              new THREE.CylinderGeometry(0.032 + t.beamRamp * 0.012, 0.032 + t.beamRamp * 0.012, p1.distanceTo(p2), 8),
              new THREE.MeshBasicMaterial({ color: t.beamRamp > 2.3 ? 0xfde047 : 0xf87171 })
            );
            cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
            cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
            fxGroup.add(cyl);
            state.beams.push({ mesh: cyl });
          }
        } else {
          t.beamTargetId = null;
          t.beamRamp = 1.0;
        }
        continue;
      }

      if (st.fireRate <= 0 || st.damage <= 0) continue;
      t.cooldown -= simDt;
      if (t.cooldown > 0) continue;

      if (st.type === 'pulse') {
        const inRange = state.enemies.filter((e) => !e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= st.range);
        if (inRange.length === 0) continue;
        t.cooldown = 1 / st.fireRate;
        spawnShockwave3D(t.x, t.y, st.range, 0xa78bfa);
        window.TD.Audio.play('zap');
        for (const e of inRange) {
          e.armorShred = Math.max(e.armorShred, st.armorShred || 0.38);
          if (st.stunDur) e.stunTimer = Math.max(e.stunTimer, e.boss ? st.stunDur * 0.35 : st.stunDur);
          damageEnemy(e, st.damage, t, {
            critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, shieldMult: st.shieldMult, bsodMult: 1.65
          });
        }
        continue;
      }

      const target = pickTarget(t, st.range);
      if (!target) continue;

      t.cooldown = 1 / st.fireRate;
      t.angle = Math.atan2(target.y - t.y, target.x - t.x);
      if (t.headGroup && !t.radarGroup) t.headGroup.rotation.y = -t.angle;
      t.recoil = 1;

      if (st.type === 'chain') {
        window.TD.Audio.play('zap');
        const hitSet = new Set();
        let curr = target;
        let px = gxToWx(t.x), py = tWy + 0.32, pz = gyToWz(t.y);
        let maxChains = st.chains || 3;
        if (target.markTimer > 0) {
          maxChains += 2;
          showCombo('reply_all', target, true);
        }
        const cRange = (st.chainRange || 2.1) * (hasTech('ops3') ? 1.24 : 1);

        for (let c = 0; c < maxChains && curr; c++) {
          hitSet.add(curr.id);
          curr.armorShred = Math.max(curr.armorShred, st.armorShred || 0.18);
          const cx = gxToWx(curr.x), cy = curr.radius * 1.2, cz = gyToWz(curr.y);
          spawnLine3D(px, py, pz, cx, cy, cz, 0xc4b5fd, 0.18, true);
          damageEnemy(curr, st.damage * Math.pow(0.88, c), t, {
            critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, shieldMult: st.shieldMult, bsodMult: st.bsodMult || 1.6
          });
          px = cx; py = cy; pz = cz;

          let nextE = null, minD = cRange;
          for (const cand of state.enemies) {
            if (cand.dead || hitSet.has(cand.id) || !isEnemyVisible(cand)) continue;
            const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
            if (d < minD) { minD = d; nextE = cand; }
          }
          curr = nextE;
        }
      } else if (st.type === 'audit') {
        // Damage is a share of the target's max HP, capped at auditCap x the tower's damage.
        // Ranks and tech scale it like normal damage.
        window.TD.Audio.play('paper');
        const scale = st.damage / (t.stats.damage || 1);
        const audit = (e, quiet) => {
          const pct = st.pctDmg * scale * (e.boss ? (st.bossPct || 0.25) : 1);
          const cut = Math.min(e.maxHp * pct, st.damage * (st.auditCap || 25));
          damageEnemy(e, st.damage + cut, t, { armorPierce: 1, markSynergy: true, quiet });
        };
        spawnLine3D(gxToWx(t.x), tWy + 0.25, gyToWz(t.y), gxToWx(target.x), target.radius * 1.3, gyToWz(target.y), 0xef4444, 0.22, false);
        audit(target, false);
        if (st.splash > 0) {
          spawnShockwave3D(target.x, target.y, st.splash, 0xef4444);
          for (const other of state.enemies.slice()) {
            if (other !== target && !other.dead && Math.hypot(other.x - target.x, other.y - target.y) <= st.splash) audit(other, true);
          }
        }
      } else if (st.type === 'pierce') {
        // A straight line to full range. It hits every visible enemy close to the line.
        window.TD.Audio.play('zap');
        const ex = t.x + Math.cos(t.angle) * st.range;
        const ey = t.y + Math.sin(t.angle) * st.range;
        spawnLine3D(gxToWx(t.x), tWy + 0.2, gyToWz(t.y), gxToWx(ex), 0.35, gyToWz(ey), 0x22d3ee, 0.2, false);
        for (const e of state.enemies.slice()) {
          if (e.dead || !isEnemyVisible(e)) continue;
          if (distToSegment(e.x, e.y, t.x, t.y, ex, ey) > (st.lineWidth || 0.32) + e.radius * 0.5) continue;
          if (!hasLineOfSight(t, e)) continue;
          applyStatus(e, st, t, hasTech('ops2') ? 1.4 : 1.0);
          damageEnemy(e, st.damage, t, {
            critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, shieldMult: st.shieldMult, quiet: e !== target
          });
        }
      } else if (st.type === 'sniper') {
        window.TD.Audio.play('quack');
        spawnLine3D(gxToWx(t.x), tWy + 0.1, gyToWz(t.y), gxToWx(target.x), target.radius * 1.35, gyToWz(target.y), 0xfdba74, 0.18, false);
        damageEnemy(target, st.damage, t, {
          critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, markSynergy: true, isBurst: true, sniper: true
        });
        if (st.splash > 0) {
          spawnShockwave3D(target.x, target.y, st.splash, 0xfb923c);
          for (const other of state.enemies) {
            if (other !== target && !other.dead && Math.hypot(other.x - target.x, other.y - target.y) <= st.splash) {
              damageEnemy(other, st.damage * 0.52, t, { armorPierce: st.armorPierce, quiet: true });
            }
          }
        }
      } else {
        const shots = st.multiShot || 1;
        window.TD.Audio.play(t.defId === 'postit' ? 'paper' : 'pop');
        for (let s = 0; s < shots; s++) {
          const geo = t.defId === 'postit'
            ? new THREE.BoxGeometry(0.18, 0.03, 0.18)
            : new THREE.SphereGeometry(0.085, 8, 8);
          const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: t.color }));
          mesh.position.set(gxToWx(t.x), tWy, gyToWz(t.y));
          fxGroup.add(mesh);
          state.projectiles.push({
            mesh, x: t.x, y: t.y, startX: t.x, startY: t.y, wy: tWy,
            target, tx: target.x, ty: target.y,
            speed: st.projSpeed || 11, color: t.color, defId: t.defId,
            lob: !!st.lobsOverWalls, owner: t, stats: st
          });
        }
      }
    }

    // Update projectiles (with true 3D parabolic lob arc for Post-it Mortars!)
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      if (p.target && !p.target.dead && p.target.hp > 0) {
        p.tx = p.target.x; p.ty = p.target.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * simDt;

      if (dist <= step + 0.16) {
        const st = p.stats;
        const slowMult = hasTech('ops2') ? 1.4 : 1.0;
        const airpods = p.defId === 'airpods';

        if (st.splash > 0) {
          spawnShockwave3D(p.tx, p.ty, st.splash, p.color);
          spawnBurst3D(p.tx, p.ty, 0.35, p.color, 6);
          for (const e of state.enemies.slice()) {
            if (e.dead) continue;
            if (Math.hypot(e.x - p.tx, e.y - p.ty) <= st.splash) {
              applyStatus(e, st, p.owner, slowMult);
              damageEnemy(e, st.damage, p.owner, {
                critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, shieldMult: st.shieldMult, airpods, quiet: e !== p.target
              });
            }
          }
        } else if (p.target && !p.target.dead) {
          applyStatus(p.target, st, p.owner, slowMult);
          damageEnemy(p.target, st.damage, p.owner, {
            critChance: st.critChance, critMult: st.critMult, armorPierce: st.armorPierce, shieldMult: st.shieldMult, airpods
          });
        }
        fxGroup.remove(p.mesh);
        state.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        if (p.lob) {
          const totalD = Math.max(0.5, Math.hypot(p.tx - p.startX, p.ty - p.startY));
          const prog = Math.min(1, Math.max(0, 1 - dist / totalD));
          p.wy = 0.5 + Math.sin(prog * Math.PI) * 1.65;
        } else {
          p.wy += (0.38 - p.wy) * Math.min(1, simDt * 6);
        }
        p.mesh.position.set(gxToWx(p.x), p.wy, gyToWz(p.y));
        if (p.defId === 'postit') { p.mesh.rotation.y += simDt * 14; p.mesh.rotation.x += simDt * 9; }
      }
    }

    for (let i = state.lightnings.length - 1; i >= 0; i--) {
      const l = state.lightnings[i];
      l.life -= simDt;
      l.mesh.material.opacity = Math.max(0, l.life / l.maxLife);
      if (l.life <= 0) { fxGroup.remove(l.mesh); state.lightnings.splice(i, 1); }
    }
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, simDt * 9);
      sw.alpha -= simDt * 2.3;
      sw.mesh.scale.set(sw.r, 1, sw.r);
      sw.mesh.material.opacity = Math.max(0, sw.alpha);
      if (sw.alpha <= 0) { fxGroup.remove(sw.mesh); state.shockwaves.splice(i, 1); }
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.vy -= 7.5 * simDt;
      pt.mesh.position.x += pt.vx * simDt;
      pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * simDt);
      pt.mesh.position.z += pt.vz * simDt;
      pt.life -= simDt;
      const sc = Math.max(0.01, pt.life / pt.maxLife);
      pt.mesh.scale.set(sc, sc, sc);
      if (pt.life <= 0) { fxGroup.remove(pt.mesh); state.particles.splice(i, 1); }
    }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.wy += simDt * 0.9;
      ft.life -= simDt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }

    if (state.waveActive && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      completeWave();
    }
  }

  function completeWave() {
    state.waveActive = false;
    const mod = state.activeMod || {};
    const rule = state.rule || {};
    const waveDef = getWaveDef(state.wave);

    const bonus = mod.noClearBonus ? 0 : Math.round((30 + state.wave * 5) * (mod.clearMult || 1));
    let coffeeIncome = 0;
    for (const t of state.towers) {
      if (t.stats.income && t.hackedTimer <= 0) {
        coffeeIncome += t.stats.income;
        addFloatText(t.x, t.y, 1.15, `+$${t.stats.income} ☕`, '#34d399', 13);
      }
    }
    let interest = 0;
    if (hasTech('fin2')) interest = Math.min(220, Math.round(state.budget * 0.07));
    let extraCash = mod.cashBonus || 0;

    let spGain = (state.wave % 10 === 0 ? 3 : state.wave % 5 === 0 ? 2 : 1) + (mod.spBonus || 0) + (rule.spPerWave || 0);
    const perfect = !state.waveLeaked;
    if (perfect) {
      state.stats.perfectWaves++;
      state.streak++;
      extraCash += Math.min(50, 5 * state.streak);
      if (state.streak % 3 === 0) {
        spGain += 1;
        addFloatText(GRID_W / 2, 3.0, 1.6, `🔥 ${state.streak}-SPRINT PERFECT STREAK! +1 SP`, '#fb923c', 15);
      }
      if (mod.perfectSp) spGain += mod.perfectSp;
      if (mod.perfectCash) extraCash += mod.perfectCash;
    } else {
      state.streak = 0;
    }
    spGain = Math.max(1, Math.round(spGain * state.diff.spMult));
    state.storyPoints += spGain;

    const totalGain = bonus + coffeeIncome + interest + extraCash;
    state.budget += totalGain;
    state.stats.earned += totalGain;

    for (const t of state.towers) addTowerXp(t, t.stats.type === 'aura' ? 3 : 1);

    state.score += Math.round((50 * state.wave + (perfect ? 100 : 0)) * scoreMult() * (mod.kind === 'risky' ? 1.25 : 1));

    if (hasTech('fin4') && state.wave % 3 === 0 && state.lives < state.maxLives) {
      state.lives++;
      addFloatText(state.map.espresso.x, state.map.espresso.y, 1.5, '+1 ☕ REPAIRED', '#34d399', 14);
    }

    addFloatText(GRID_W / 2, 2.2, 1.8, `SPRINT ${state.wave} CLEAR! +$${totalGain} • +${spGain} ⚡SP`, '#fde68a', 15);
    window.TD.Audio.play('cash');
    state.activeMod = null;
    updateRecord(state.wave);

    if (state.wave === state.maxWaves && !state.endless) {
      state.victory = true;
      lsRemove(SAVE_KEY);
      emitUI();
      if (uiCallbacks.onEnd) uiCallbacks.onEnd(true);
      return;
    }

    if (waveDef.boss) {
      state.pendingDraft = rollDraft();
      if (uiCallbacks.onDraft) uiCallbacks.onDraft(state);
    }
    saveGame();
    emitUI();
  }

  // ==================== RECORDS & SAVES ====================
  function recordKey() {
    return state.daily ? `daily|${state.daily}` : `${state.mapId}|${state.diffId}`;
  }
  function getRecords() {
    return lsGet(REC_KEY, {});
  }
  function updateRecord(wavesCleared) {
    if (!state || state.demo) return;
    const recs = getRecords();
    const key = recordKey();
    const r = recs[key] || { bestWave: 0, bestScore: 0 };
    r.bestWave = Math.max(r.bestWave, wavesCleared);
    r.bestScore = Math.max(r.bestScore, state.score);
    recs[key] = r;
    lsSet(REC_KEY, recs);
  }

  function saveGame() {
    if (!state || state.gameOver || state.waveActive || state.demo) return;
    if (state.wave === 0 && state.towers.length === 0) return;
    if (state.victory && !state.endless) return;
    lsSet(SAVE_KEY, {
      v: 1,
      savedAt: Date.now(),
      mapId: state.mapId,
      diffId: state.diffId,
      daily: state.daily,
      rule: state.rule ? state.rule.id : null,
      seedBase: state.seedBase,
      budget: state.budget,
      lives: state.lives,
      maxLives: state.maxLives,
      storyPoints: state.storyPoints,
      unlockedTech: Array.from(state.unlockedTech),
      techRepeats: state.techRepeats,
      perks: state.perks,
      wave: state.wave,
      endless: state.endless,
      streak: state.streak,
      score: state.score,
      bossesKilled: state.bossesKilled,
      stats: state.stats,
      pendingDraft: state.pendingDraft,
      walls: state.walls.map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, style: w.style, })),
      towers: state.towers.map((t) => ({
        defId: t.defId, x: t.x, y: t.y, tier: t.tier, specId: t.specId, spent: t.spent,
        kills: t.kills, xp: t.xp, rank: t.rank, targetMode: t.targetMode, damageDealt: t.damageDealt
      }))
    });
  }

  function getSaveInfo() {
    const d = lsGet(SAVE_KEY, null);
    if (!d || d.v !== 1) return null;
    const map = window.TD.Data.MAPS.find((m) => m.id === d.mapId);
    return {
      mapName: map ? map.name : d.mapId,
      diffName: (window.TD.Data.DIFFICULTIES[d.diffId] || {}).name || d.diffId,
      wave: d.wave,
      daily: d.daily,
      score: d.score
    };
  }

  function loadGame() {
    const d = lsGet(SAVE_KEY, null);
    if (!d || d.v !== 1) return false;
    const Data = window.TD.Data;
    state = createState(d.mapId, d.diffId, { daily: d.daily, dailyRule: d.rule, seedBase: d.seedBase });
    Object.assign(state, {
      budget: d.budget,
      lives: d.lives,
      maxLives: d.maxLives,
      storyPoints: d.storyPoints,
      unlockedTech: new Set(d.unlockedTech || []),
      techRepeats: d.techRepeats || {},
      perks: d.perks || {},
      wave: d.wave,
      endless: !!d.endless,
      streak: d.streak || 0,
      score: d.score || 0,
      bossesKilled: d.bossesKilled || 0,
      stats: Object.assign(state.stats, d.stats || {}),
      pendingDraft: d.pendingDraft || null,
      walls: (d.walls || []).map((w) => ({ ...w }))
    });
    state.prevRecord = getRecords()[recordKey()] || null;
    window.TD.Audio.setWaveContext(Math.max(1, state.wave), false);
    build3DMap();
    for (const st of (d.towers || [])) {
      const def = Data.TOWERS[st.defId];
      if (!def) continue;
      const t = createTowerEntity(st.defId, st.x, st.y, st.spent);
      if (st.tier >= 2) applyTier2(t);
      if (st.tier >= 3) {
        const spec = def.specs.find((s) => s.id === st.specId);
        if (spec) applySpec(t, spec);
      }
      t.kills = st.kills || 0;
      t.xp = st.xp || 0;
      t.rank = st.rank || 0;
      t.targetMode = st.targetMode || 'first';
      t.damageDealt = st.damageDealt || 0;
      updateRankStars(t);
    }
    resize();
    emitUI();
    if (state.pendingDraft && uiCallbacks.onDraft) uiCallbacks.onDraft(state);
    return true;
  }

  // ==================== COFFEE AURA OVERLAY ====================
  // A small cup badge marks every tower a Coffee Cart buffs. While a cart is placed or selected,
  // the towers inside its aura get a ring and the bonus they would get.
  function drawCupBadge(x, y, color) {
    octx.save();
    octx.fillStyle = 'rgba(6,20,16,0.85)';
    octx.strokeStyle = color;
    octx.lineWidth = 1.5;
    octx.beginPath();
    octx.arc(x, y, 8, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();
    octx.fillStyle = color;
    octx.fillRect(x - 4, y - 2.5, 6, 5);
    octx.beginPath();
    octx.arc(x + 2.5, y, 2, -Math.PI / 2, Math.PI / 2);
    octx.stroke();
    octx.restore();
  }

  function drawAuraTarget(t, bonus, label) {
    const base = (t.highGround ? HIGH_Y : 0);
    const sp = worldToScreen(gxToWx(t.x), base + 0.05, gyToWz(t.y));
    const top = worldToScreen(gxToWx(t.x), base + 1.25, gyToWz(t.y));
    if (!sp.visible) return;
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 180);
    octx.save();
    octx.strokeStyle = `rgba(52,211,153,${pulse})`;
    octx.lineWidth = 3;
    octx.beginPath();
    octx.ellipse(sp.x, sp.y, 22, 11, 0, 0, Math.PI * 2);
    octx.stroke();
    if (label) {
      octx.font = '800 11px Inter, sans-serif';
      octx.textAlign = 'center';
      octx.lineWidth = 3;
      octx.strokeStyle = 'rgba(0,0,0,0.85)';
      const txt = `+${Math.round(bonus * 100)}% speed`;
      octx.strokeText(txt, top.x, top.y - 14);
      octx.fillStyle = '#6ee7b7';
      octx.fillText(txt, top.x, top.y - 14);
    }
    octx.restore();
  }

  function drawAuraOverlay() {
    const Data = window.TD.Data;
    // Cart being placed or selected: show which towers fall inside its aura
    let cart = null;
    if (state.placingTowerId && Data.TOWERS[state.placingTowerId].type === 'aura' && state.hoverPos) {
      const def = Data.TOWERS[state.placingTowerId];
      const hg = !!getPlatformAt(state.hoverPos.x, state.hoverPos.y);
      cart = { x: state.hoverPos.x, y: state.hoverPos.y, r: getAuraRadius(def.range, hg), speed: def.auraSpeed, id: null };
    } else if (state.selectedTower && state.selectedTower.stats.type === 'aura') {
      const t = state.selectedTower;
      cart = { x: t.x, y: t.y, r: getAuraRadius(t.stats.range, t.highGround), speed: t.stats.auraSpeed, id: t.id };
    }
    for (const t of state.towers) {
      if (t.stats.type === 'aura') continue;
      const current = auraSpeedAt(t.x, t.y);
      if (cart && Math.hypot(t.x - cart.x, t.y - cart.y) <= cart.r) {
        drawAuraTarget(t, Math.max(current, cart.speed), true);
      }
      if (current > 0) {
        const sp = worldToScreen(gxToWx(t.x), (t.highGround ? HIGH_Y : 0) + 1.05, gyToWz(t.y));
        if (sp.visible) drawCupBadge(sp.x + 16, sp.y, '#34d399');
      }
    }
    // A tower being placed inside an aura: show the bonus it will get
    if (state.placingTowerId && Data.TOWERS[state.placingTowerId].type !== 'aura' && state.hoverPos) {
      const bonus = auraSpeedAt(state.hoverPos.x, state.hoverPos.y);
      if (bonus > 0) {
        const hg = !!getPlatformAt(state.hoverPos.x, state.hoverPos.y);
        const sp = worldToScreen(gxToWx(state.hoverPos.x), (hg ? HIGH_Y : 0) + 1.2, gyToWz(state.hoverPos.y));
        octx.save();
        octx.font = '800 12px Inter, sans-serif';
        octx.textAlign = 'center';
        octx.lineWidth = 3;
        octx.strokeStyle = 'rgba(0,0,0,0.85)';
        const txt = `Coffee aura: +${Math.round(bonus * 100)}% speed`;
        octx.strokeText(txt, sp.x, sp.y);
        octx.fillStyle = '#6ee7b7';
        octx.fillText(txt, sp.x, sp.y);
        octx.restore();
      }
    }
  }

  // ==================== 2D OVERLAY PROJECTION ====================
  const projVec = new THREE.Vector3();
  function worldToScreen(wx, wy, wz) {
    projVec.set(wx, wy, wz).project(camera);
    const w = overlayCanvas.width / dpr;
    const h = overlayCanvas.height / dpr;
    return { x: (projVec.x * 0.5 + 0.5) * w, y: (-projVec.y * 0.5 + 0.5) * h, visible: projVec.z < 1 };
  }

  // Where an enemy's body is on screen, in pixels from the top-left of the game view. Clicks pick enemies by this.
  function enemyScreenPos(en) {
    return worldToScreen(gxToWx(en.x), (en.barY || en.radius * 2.6) * 0.5, gyToWz(en.y));
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderOverlay() {
    if (!octx || !state) return;
    const w = overlayCanvas.width / dpr;
    const h = overlayCanvas.height / dpr;
    octx.save();
    octx.scale(dpr, dpr);
    octx.clearRect(0, 0, w, h);

    wallPreview.visible = false;
    if (state.aiming === 'alarm' && state.hoverPos) {
      const { x, y } = state.hoverPos;
      hoverGroup.visible = true;
      hoverFootprint.visible = false;
      hoverGroup.position.set(gxToWx(x), 0.06, gyToWz(y));
      const rad = getAlarmRadius();
      hoverRangeRing.scale.set(rad, 1, rad);
      hoverRangeRing.material.color.setHex(0xef4444);
    } else if (state.placingWall && state.movingWall && state.hoverPos) {
      hoverGroup.visible = false;
      const { x, y } = state.hoverPos;
      const len = wallLength(state.movingWall);
      const wl = wallFromCenter(x, y, state.wallAngle, len);
      const ok = !state.waveActive && isWallPlaceable(wl) && state.budget >= WALL_MOVE_COST;
      wallPreview.visible = true;
      wallPreview.position.set(gxToWx(x), 0.43, gyToWz(y));
      wallPreview.rotation.y = -state.wallAngle;
      wallPreview.scale.set(len, 1, 1);
      wallPreview.material.color.setHex(ok ? 0x34d399 : 0xf87171);
    } else if (state.placingTowerId && state.hoverPos) {
      const { x, y } = state.hoverPos;
      const def = window.TD.Data.TOWERS[state.placingTowerId];
      const hg = !!getPlatformAt(x, y);
      const ok = isPointBuildable(x, y) && state.budget >= getTowerBuildCost(state.placingTowerId);
      hoverGroup.visible = true;
      hoverFootprint.visible = true;
      hoverGroup.position.set(gxToWx(x), (hg ? HIGH_Y : 0) + 0.05, gyToWz(y));
      const range = def.range * (hg ? 1.22 : 1);
      hoverRangeRing.scale.set(range, 1, range);
      const colHex = ok ? (hg ? 0xf5b942 : 0x34d399) : 0xf87171;
      hoverFootprint.material.color.setHex(colHex);
      hoverRangeRing.material.color.setHex(colHex);
      hoverCoverage.update(x, y, (hg ? HIGH_Y : 0) + 0.04, range, hg || !!def.lobsOverWalls, colHex);
    } else {
      hoverGroup.visible = false;
    }
    if (!(state.placingTowerId && state.hoverPos)) hoverCoverage.hide();

    if (state.selectedTower) {
      const t = state.selectedTower;
      const eff = getTowerEffectiveStats(t);
      selectRangeRing.visible = true;
      selectRangeRing.position.set(gxToWx(t.x), (t.highGround ? HIGH_Y : 0) + 0.07, gyToWz(t.y));
      selectRangeRing.scale.set(eff.range, 1, eff.range);
      if (t.stats.type === 'aura') selectCoverage.hide();
      else selectCoverage.update(t.x, t.y, (t.highGround ? HIGH_Y : 0) + 0.06, eff.range, t.highGround || !!t.stats.lobsOverWalls, 0x38bdf8);
    } else {
      selectRangeRing.visible = false;
      selectCoverage.hide();
    }

    if (state.selectedWall || state.movingWall) {
      const sw = state.movingWall || state.selectedWall;
      const len = Math.hypot(sw.x2 - sw.x1, sw.y2 - sw.y1);
      wallSelect.visible = true;
      wallSelect.position.set(gxToWx((sw.x1 + sw.x2) / 2), 0.93, gyToWz((sw.y1 + sw.y2) / 2));
      wallSelect.rotation.y = -Math.atan2(sw.y2 - sw.y1, sw.x2 - sw.x1);
      wallSelect.scale.set(len + 0.1, 1, 1);
    } else {
      wallSelect.visible = false;
    }

    for (const j of state.jamLinks) {
      const p1 = worldToScreen(j.ex, 0.55, j.ez);
      const p2 = worldToScreen(j.tx, j.ty, j.tz);
      if (p1.visible && p2.visible) {
        octx.save();
        octx.strokeStyle = '#ef4444';
        octx.lineWidth = 2.5;
        octx.setLineDash([5, 5]);
        octx.beginPath(); octx.moveTo(p1.x, p1.y); octx.lineTo(p2.x, p2.y); octx.stroke();
        octx.restore();
      }
    }

    for (const t of state.towers) {
      const label = t.hackedTimer > 0 ? '🤖 HACKED' : t.jamFactor > 0 ? '📆 JAMMED' : null;
      if (label) {
        const sp = worldToScreen(gxToWx(t.x), (t.highGround ? HIGH_Y : 0) + 1.15, gyToWz(t.y));
        if (sp.visible) {
          octx.font = '800 10px Inter, sans-serif';
          octx.textAlign = 'center';
          octx.fillStyle = '#f87171';
          octx.fillText(label, sp.x, sp.y);
        }
      }
    }

    const esp = worldToScreen(gxToWx(state.map.espresso.x), 1.55, gyToWz(state.map.espresso.y));
    if (esp.visible) {
      const bw = 56, bh = 7;
      const ratio = Math.max(0, Math.min(1, state.lives / state.maxLives));
      octx.fillStyle = 'rgba(15,23,42,0.88)';
      octx.fillRect(esp.x - bw / 2, esp.y, bw, bh);
      octx.fillStyle = ratio > 0.4 ? '#34d399' : '#f87171';
      octx.fillRect(esp.x - bw / 2, esp.y, bw * ratio, bh);
    }

    drawAuraOverlay();

    if (state.selectedEnemy) {
      const se = state.selectedEnemy;
      const sp = worldToScreen(gxToWx(se.x), 0.03, gyToWz(se.y));
      if (sp.visible) {
        const r = 14 + se.radius * 30;
        octx.save();
        octx.strokeStyle = '#fde047';
        octx.lineWidth = 2.5;
        octx.setLineDash([6, 4]);
        octx.lineDashOffset = -performance.now() / 40;
        octx.beginPath();
        octx.ellipse(sp.x, sp.y, r, r * 0.5, 0, 0, Math.PI * 2);
        octx.stroke();
        octx.restore();
      }
    }

    // Enemy icons, HP bars and shield bars
    let topBoss = null;
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.boss && (!topBoss || e.hp > topBoss.hp)) topBoss = e;
      const sp = worldToScreen(gxToWx(e.x), e.barY || (e.radius * 2.6 + 0.35), gyToWz(e.y));
      if (!sp.visible) continue;
      const vis = isEnemyVisible(e);

      const bw = e.boss ? 58 : 30;
      const bh = e.boss ? 6 : 4;
      const bx = sp.x - bw / 2, by = sp.y;

      octx.globalAlpha = vis ? 1 : 0.45;
      octx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      octx.fillRect(bx, by, bw, bh);
      const hpRatio = Math.max(0, e.hp / e.maxHp);
      octx.fillStyle = e.boss ? '#f43f5e' : hpRatio > 0.5 ? '#34d399' : hpRatio > 0.25 ? '#fbbf24' : '#f87171';
      octx.fillRect(bx, by, bw * hpRatio, bh);

      if (e.shield > 0) {
        const shRatio = Math.max(0, e.shield / e.maxShield);
        octx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        octx.fillRect(bx, by - 5, bw, 4);
        octx.fillStyle = '#38bdf8';
        octx.fillRect(bx, by - 5, bw * shRatio, 4);
      }

      octx.font = `${e.boss ? 14 : 10}px sans-serif`;
      octx.textAlign = 'right';
      octx.textBaseline = 'middle';
      octx.fillText(e.icon, bx - 2, by + bh / 2);
      octx.textBaseline = 'alphabetic';

      let tags = '';
      if (e.stealth && !vis) tags += '👻';
      if (e.markTimer > 0) tags += '📝';
      if (e.slowTimer > 0) tags += '❄️';
      if (e.stunTimer > 0) tags += '💫';
      if (tags) {
        octx.font = '11px sans-serif';
        octx.textAlign = 'center';
        octx.fillText(tags, sp.x, by - (e.shield > 0 ? 8 : 3));
      }
      octx.globalAlpha = 1;
    }

    // Speech bubbles
    octx.font = '700 11px Inter, sans-serif';
    for (const b of state.bubbles) {
      let sp;
      if (b.pos) sp = worldToScreen(gxToWx(b.pos.x), 1.9, gyToWz(b.pos.y));
      else if (b.enemy) sp = worldToScreen(gxToWx(b.enemy.x), (b.enemy.barY || 1) + 0.25, gyToWz(b.enemy.y));
      if (!sp || !sp.visible) continue;
      const tw = octx.measureText(b.text).width;
      const bwid = tw + 14, bhgt = 20;
      const bx = sp.x - bwid / 2, by = sp.y - bhgt - 14;
      octx.globalAlpha = Math.min(1, b.life * 2.5);
      octx.fillStyle = 'rgba(248, 250, 252, 0.95)';
      roundRectPath(octx, bx, by, bwid, bhgt, 7);
      octx.fill();
      octx.beginPath();
      octx.moveTo(sp.x - 5, by + bhgt);
      octx.lineTo(sp.x + 5, by + bhgt);
      octx.lineTo(sp.x, by + bhgt + 7);
      octx.fill();
      octx.fillStyle = '#0f172a';
      octx.textAlign = 'center';
      octx.fillText(b.text, sp.x, by + 14);
      octx.globalAlpha = 1;
    }

    for (const ft of state.floatTexts) {
      const sp = worldToScreen(ft.wx, ft.wy, ft.wz);
      if (!sp.visible) continue;
      octx.save();
      octx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      octx.font = `800 ${ft.size}px Inter, sans-serif`;
      octx.textAlign = 'center';
      octx.lineWidth = 3;
      octx.strokeStyle = 'rgba(0,0,0,0.8)';
      octx.strokeText(ft.text, sp.x, sp.y);
      octx.fillStyle = ft.color;
      octx.fillText(ft.text, sp.x, sp.y);
      octx.restore();
    }

    // Boss HP banner
    if (topBoss) {
      const bw = Math.min(420, w * 0.5), bh = 12;
      const bx = (w - bw) / 2, by = 66;
      octx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      roundRectPath(octx, bx - 8, by - 22, bw + 16, bh + 30, 8);
      octx.fill();
      octx.font = '900 12px Inter, sans-serif';
      octx.textAlign = 'center';
      octx.fillStyle = '#fecaca';
      const phaseTxt = topBoss.phaseDone && topBoss.def.phase ? ` — ${topBoss.def.phase.name}` : '';
      octx.fillText(`${topBoss.icon} ${topBoss.name}${phaseTxt}`, w / 2, by - 7);
      octx.fillStyle = '#334155';
      octx.fillRect(bx, by, bw, bh);
      octx.fillStyle = '#f43f5e';
      octx.fillRect(bx, by, bw * Math.max(0, topBoss.hp / topBoss.maxHp), bh);
      if (topBoss.shield > 0) {
        octx.fillStyle = '#38bdf8';
        octx.fillRect(bx, by, bw * Math.max(0, topBoss.shield / topBoss.maxShield), 4);
      }
      if (!topBoss.phaseDone) {
        octx.fillStyle = '#fde047';
        octx.fillRect(bx + bw * 0.5 - 1, by - 2, 2, bh + 4);
      }
    }

    // Multi-kill and boss-defeated text
    if (state.multiText) {
      const mt = state.multiText;
      const scale = 1 + mt.pop * 0.35;
      octx.save();
      octx.globalAlpha = Math.min(1, mt.life * 2);
      octx.translate(w / 2, mt.big ? h * 0.32 : h * 0.22);
      octx.scale(scale, scale);
      octx.textAlign = 'center';
      octx.font = `900 ${mt.big ? 44 : 28}px Inter, sans-serif`;
      octx.lineWidth = 5;
      octx.strokeStyle = 'rgba(0,0,0,0.85)';
      octx.strokeText(mt.text, 0, 0);
      octx.fillStyle = mt.big ? '#facc15' : '#e879f9';
      octx.fillText(mt.text, 0, 0);
      if (mt.sub) {
        octx.font = '800 14px Inter, sans-serif';
        octx.lineWidth = 3;
        octx.strokeText(mt.sub, 0, 22);
        octx.fillStyle = '#f8fafc';
        octx.fillText(mt.sub, 0, 22);
      }
      octx.restore();
    }

    if (state.stampFlash > 0) {
      octx.save();
      octx.globalAlpha = Math.min(0.85, state.stampFlash);
      octx.translate(w / 2, h / 2);
      octx.rotate(-0.18);
      octx.strokeStyle = '#ef4444';
      octx.lineWidth = 8;
      octx.strokeRect(-210, -52, 420, 104);
      octx.fillStyle = '#ef4444';
      octx.font = '900 56px Inter, sans-serif';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText('DECLINED', 0, 2);
      octx.restore();
    }

    if (state.alarmFlash > 0) {
      octx.fillStyle = `rgba(239, 68, 68, ${state.alarmFlash * 0.24})`;
      octx.fillRect(0, 0, w, h);
    }

    octx.restore();
  }

  // ==================== ORGANIC 3D RAYCAST INPUT ====================
  function clientToWorldPos(clientX, clientY) {
    const rect = container.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    if (platHitMeshes.length > 0) {
      const hits = raycaster.intersectObjects(platHitMeshes, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        return { x: wxToGx(pt.x), y: wzToGy(pt.z) };
      }
    }

    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    const gx = wxToGx(hit.x), gy = wzToGy(hit.z);
    if (gx < 0 || gx > GRID_W || gy < 0 || gy > GRID_H) return null;
    return { x: gx, y: gy };
  }

  function resize() {
    if (!container || !renderer) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    outlinePass.setSize(w, h, dpr);

    overlayCanvas.width = Math.floor(w * dpr);
    overlayCanvas.height = Math.floor(h * dpr);
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;
    update(dt);
    outlinePass.render(scene, camera);
    renderOverlay();
    if (uiCallbacks.onTick) uiCallbacks.onTick(state);
    rafId = requestAnimationFrame(loop);
  }

  function emitUI() {
    if (state && !state.waveActive) saveGame();
    if (uiCallbacks.onChange) uiCallbacks.onChange(state);
  }

  function init(containerEl, overlayEl, callbacks) {
    container = containerEl;
    overlayCanvas = overlayEl;
    octx = overlayCanvas.getContext('2d');
    uiCallbacks = callbacks || {};

    initThree();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', (e) => keysDown.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase()));

    container.addEventListener('mousedown', (e) => {
      if (e.button === 2 || e.button === 1) {
        cam.dragging = true;
        cam.lastX = e.clientX;
        cam.lastY = e.clientY;
      }
    });
    window.addEventListener('mouseup', () => { cam.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (cam.dragging) {
        const dx = e.clientX - cam.lastX;
        const dy = e.clientY - cam.lastY;
        cam.lastX = e.clientX;
        cam.lastY = e.clientY;
        cam.targetAzimuth -= dx * 0.0065;
        cam.targetPolar = Math.max(0.4, Math.min(1.18, cam.targetPolar - dy * 0.005));
      } else if (state) {
        state.hoverPos = clientToWorldPos(e.clientX, e.clientY);
      }
    });
    container.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (state && state.placingWall) {
        state.wallAngle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 8;
        return;
      }
      cam.targetDist = Math.max(10.0, Math.min(25, cam.targetDist + e.deltaY * 0.012));
    }, { passive: false });

    container.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!state) return;
      if (state.placingTowerId || state.placingWall || state.aiming) {
        cancelModes();
        emitUI();
      }
    });

    container.addEventListener('click', (e) => {
      if (!state || state.gameOver || e.button !== 0) return;
      const pos = clientToWorldPos(e.clientX, e.clientY);
      if (state.aiming === 'alarm') {
        if (pos) fireAlarmAt(pos.x, pos.y);
        return;
      }
      if (!pos) {
        state.selectedTower = null;
        state.selectedWall = null;
        emitUI();
        return;
      }
      if (state.placingWall) {
        if (state.movingWall) {
          dropMovedWall(pos.x, pos.y);
        } else {
          const w = state.walls.find((o) => distToSegment(pos.x, pos.y, o.x1, o.y1, o.x2, o.y2) < 0.35);
          if (!w) addFloatText(pos.x, pos.y, 0.7, 'CLICK A PARTITION TO MOVE IT', '#fbbf24', 11);
          else if (!startMoveWall(w)) addFloatText(pos.x, pos.y, 0.7, state.waveActive ? 'MOVE BETWEEN SPRINTS' : 'NOT ENOUGH BUDGET', '#f87171', 11);
        }
        return;
      }
      if (state.placingTowerId) {
        const placed = placeTower(state.placingTowerId, pos.x, pos.y);
        if (!placed) {
          addFloatText(pos.x, pos.y, 0.7, 'CANNOT BUILD HERE', '#f87171', 11);
        }
        return;
      }
      // Enemies stand above the floor, so they are picked by their distance on screen
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
      let picked = null, bestD = Infinity;
      for (const en of state.enemies) {
        if (en.dead || !isEnemyVisible(en)) continue;
        const sp = enemyScreenPos(en);
        const d = Math.hypot(sp.x - cx, sp.y - cy);
        if (d < (en.boss ? 40 : 24) && d < bestD) { bestD = d; picked = en; }
      }
      state.selectedEnemy = picked;
      if (picked) {
        state.selectedTower = null;
        state.selectedWall = null;
        emitUI();
        return;
      }
      const existing = state.towers.find((t) => Math.hypot(t.x - pos.x, t.y - pos.y) < 0.6);
      state.selectedTower = existing || null;
      state.selectedWall = null;
      if (!existing) {
        state.selectedWall = state.walls.find((w) => distToSegment(pos.x, pos.y, w.x1, w.y1, w.x2, w.y2) < 0.3) || null;
      }
      emitUI();
    });

    lastTime = performance.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function startGame(mapId, diffId, opts) {
    state = createState(mapId, diffId, opts);
    state.prevRecord = getRecords()[recordKey()] || null;
    window.TD.Audio.setWaveContext(1, false);
    build3DMap();
    resize();
    emitUI();
  }

  function startDaily() {
    const info = getDailyInfo();
    startGame(info.map.id, 'standard', { daily: info.date, dailyRule: info.rule.id, seedBase: info.seed % 1000000 + 1 });
  }

  function resetCamera() {
    cam.targetAzimuth = 0;
    cam.targetPolar = 0.78;
    cam.targetDist = 17.4;
  }

  return {
    RANKS,
    WALL_MOVE_COST,
    init,
    startGame,
    startDaily,
    getDailyInfo,
    loadGame,
    getSaveInfo,
    clearSave: () => lsRemove(SAVE_KEY),
    getRecords,
    recordKey: () => (state ? recordKey() : null),
    getDiscoveredCombos: () => Array.from(discoveredCombos),
    resetCamera,
    getState: () => state,
    getTowerBuildCost,
    getTowerEffectiveStats,
    getUpgradeCost,
    getEarlyCallBonus,
    getSeniorityArmor,
    getSpawnCount,
    enemyScreenPos,
    getWaveHpScale,
    getHpRamp,
    getHeadcountMult,
    getRankInfo,
    getTechCost,
    getNextOffers,
    // Used by the headless balance bot: advance the game without rendering
    simulate(seconds) { for (let s = 0; s < seconds; s += 0.05) update(0.05); },
    isPointBuildable: (gx, gy) => isPointBuildable(gx, gy),
    wallBlocks: (ax, ay, bx, by) => wallBlocks(ax, ay, bx, by, true),
    fireAlarmAt,
    chooseOffer,
    pickPerk,
    startNextWave,
    placeTower,
    upgradeTower,
    sellTower,
    unlockTech,
    useAbility,
    startMoveWall,
    setPlacing(towerId) {
      if (!state) return;
      const next = state.placingTowerId === towerId ? null : towerId;
      cancelModes();
      state.placingTowerId = next;
      if (state.placingTowerId) { state.selectedTower = null; state.selectedWall = null; }
      emitUI();
    },
    setPlacingWall() {
      if (!state) return;
      const next = !state.placingWall;
      cancelModes();
      state.placingWall = next;
      if (next) { state.selectedTower = null; state.selectedWall = null; }
      emitUI();
    },
    cancelModes() {
      cancelModes();
      emitUI();
    },
    setSelectedTower(t) {
      if (!state) return;
      state.selectedTower = t;
      state.selectedEnemy = null;
      if (!t) state.selectedWall = null;
      emitUI();
    },
    togglePause() {
      if (!state) return;
      state.paused = !state.paused;
      emitUI();
    },
    cycleSpeed() {
      if (!state) return;
      state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 3 : 1;
      emitUI();
    },
    enterEndless() {
      if (!state) return;
      state.endless = true;
      state.victory = false;
      emitUI();
    }
  };
})();
