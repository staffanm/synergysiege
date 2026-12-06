window.TD = window.TD || {};

window.TD.UI = (function () {
  const Data = window.TD.Data;
  const Engine = window.TD.Engine;
  const Audio = window.TD.Audio;

  let chosenMap = 'startup';
  let chosenDiff = 'standard';
  let lastTickUI = 0;
  let lastOfferKey = '';

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function init() {
    els.budget = $('ui-budget');
    els.lives = $('ui-lives');
    els.wave = $('ui-wave');
    els.sp = $('ui-sp');
    els.score = $('ui-score');
    els.techBadge = $('tech-badge');
    els.btnNextWave = $('btn-next-wave');
    els.wavePreview = $('wave-preview');
    els.offerRow = $('offer-row');
    els.shopGrid = $('tower-shop-grid');
    els.panelShop = $('panel-shop');
    els.panelInspector = $('panel-inspector');
    els.panelWall = $('panel-wall');
    els.panelEnemy = $('panel-enemy');
    els.placementHint = $('placement-hint');
    els.slackMsg = $('slack-msg');

    els.modalStart = $('modal-start');
    els.modalTech = $('modal-tech');
    els.modalEnd = $('modal-end');
    els.modalDraft = $('modal-draft');

    renderDiffCards();
    renderMapCards();
    renderShopSkeleton();
    renderCombos();
    renderStartExtras();
    bindEvents();

    Engine.init($('webgl-container'), $('overlay-canvas'), {
      onChange: syncAll,
      onTick: syncFast,
      onSlack: setSlack,
      onEnd: showEndModal,
      onDraft: showDraftModal,
      onCombo: renderCombos
    });

    Engine.startGame(chosenMap, chosenDiff);

    // Optional URL preview mode for visual verification (?demo=1&map=cubicle_farm)
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      const m = params.get('map') || 'cubicle_farm';
      chosenMap = m;
      els.modalStart.classList.add('hidden');
      Engine.startGame(m, 'standard');
      const st = Engine.getState();
      st.demo = true;
      st.budget = 5000;
      const plat0 = st.map.platforms[0];
      if (plat0) Engine.placeTower('duck', plat0.x, plat0.y);
      const plat1 = st.map.platforms[1];
      if (plat1) Engine.placeTower('firewall', plat1.x, plat1.y);
      const plat2 = st.map.platforms[2];
      if (plat2) Engine.placeTower('hr', plat2.x, plat2.y);
      for (const [id, x, y] of [['postit', 4.0, 2.8], ['airpods', 9.0, 4.0], ['coffee', 8.0, 5.2]]) {
        Engine.placeTower(id, x, y);
      }
      Engine.startNextWave();
    }
  }

  function setSlack(msg) {
    if (els.slackMsg) els.slackMsg.textContent = msg;
  }

  function recordFor(key) {
    return Engine.getRecords()[key] || null;
  }

  function renderDiffCards() {
    const wrap = $('diff-cards');
    wrap.innerHTML = '';
    for (const [id, d] of Object.entries(Data.DIFFICULTIES)) {
      const btn = document.createElement('button');
      btn.className = 'diff-btn' + (id === chosenDiff ? ' active' : '');
      btn.dataset.diff = id;
      const extras = [];
      if (d.hpMult !== 1) extras.push(`Enemy HP ×${d.hpMult}`);
      if (d.spMult !== 1) extras.push(`+${Math.round((d.spMult - 1) * 100)}% SP`);
      btn.innerHTML = `
        <strong>${d.name}</strong>
        <span>${d.lives} Espresso HP • $${d.startBudget} Budget</span>
        <span>${extras.join(' • ')}</span>
      `;
      btn.addEventListener('click', () => {
        chosenDiff = id;
        renderDiffCards();
        renderMapCards();
        Engine.startGame(chosenMap, chosenDiff);
      });
      wrap.appendChild(btn);
    }
  }

  function renderMapCards() {
    const wrap = $('map-cards');
    wrap.innerHTML = '';
    for (const m of Data.MAPS) {
      const rec = recordFor(`${m.id}|${chosenDiff}`);
      const card = document.createElement('button');
      card.className = 'map-card' + (m.id === chosenMap ? ' active' : '');
      card.innerHTML = `
        <div class="map-card-head">
          <h4>${m.name}</h4>
          <span class="map-diff">${m.difficulty}</span>
        </div>
        <p>${m.desc}</p>
        <div class="map-record">${rec ? `🏆 Best: Sprint ${rec.bestWave} • ${rec.bestScore.toLocaleString()} pts` : 'No record yet'}</div>
      `;
      card.addEventListener('click', () => {
        chosenMap = m.id;
        renderMapCards();
        Engine.startGame(chosenMap, chosenDiff);
      });
      wrap.appendChild(card);
    }
  }

  function renderStartExtras() {
    const save = Engine.getSaveInfo();
    $('resume-wrap').classList.toggle('hidden', !save);
    if (save) {
      $('resume-info').textContent = `${save.daily ? 'Daily ' + save.daily : save.mapName + ' • ' + save.diffName} • Sprint ${save.wave} cleared • ${save.score.toLocaleString()} pts`;
    }
    const daily = Engine.getDailyInfo();
    const rec = recordFor(`daily|${daily.date}`);
    $('daily-date').textContent = daily.date;
    $('daily-info').textContent = `${daily.map.name} • Rule: ${daily.rule.name} — ${daily.rule.desc}${rec ? ` • Your best today: ${rec.bestScore.toLocaleString()} pts` : ''}`;
  }

  function openStartModal() {
    renderMapCards();
    renderStartExtras();
    els.modalStart.classList.remove('hidden');
  }

  const TOWER_SVGS = {
    airpods: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#38bdf8" stroke-width="2"><path d="M4 13a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="7" rx="2" fill="#38bdf8"/><rect x="17" y="13" width="4" height="7" rx="2" fill="#38bdf8"/></svg>',
    postit: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 4h16v11l-5 5H4z" fill="#facc15"/><path d="M15 15h5l-5 5z" fill="#ca8a04"/><path d="M7 8h10M7 12h7" stroke="#713f12" stroke-width="1.8"/></svg>',
    firewall: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#a78bfa" stroke-width="2"><path d="M5 10a10 10 0 0 1 14 0M8 13a6 6 0 0 1 8 0"/><circle cx="12" cy="17" r="2" fill="#38bdf8" stroke="none"/><rect x="9" y="19" width="6" height="3" rx="1" fill="#a78bfa" stroke="none"/></svg>',
    duck: '<svg viewBox="0 0 24 24" width="22" height="22"><ellipse cx="11" cy="15" rx="7" ry="4.5" fill="#facc15"/><circle cx="15" cy="9" r="4" fill="#facc15"/><path d="M18.5 8.5l3.5 1-3.5 1.5z" fill="#f97316"/><rect x="15" y="7" width="3.5" height="1.8" fill="#ef4444"/></svg>',
    coffee: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#34d399" stroke-width="2"><path d="M5 9h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V9z" fill="rgba(52,211,153,0.22)"/><path d="M16 11h2a2 2 0 0 1 0 4h-2"/><path d="M8 5c0-1 1-2 1-2M12 5c0-1 1-2 1-2" stroke="#fde68a"/></svg>',
    hr: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#f87171" stroke-width="2"><polygon points="12,3 20,12 12,21 4,12" fill="rgba(248,113,113,0.25)"/><circle cx="12" cy="12" r="3" fill="#fde047" stroke="none"/></svg>',
    auditor: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z" fill="#fee2e2"/><path d="M9 8h6M9 11h6M9 14h3" stroke="#475569" stroke-width="1.4"/><path d="M13 16l6-8" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round"/></svg>',
    printer: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="6" y="3" width="12" height="5" fill="#f8fafc"/><rect x="3" y="8" width="18" height="8" rx="2" fill="#334155"/><rect x="6" y="14" width="12" height="7" fill="#f8fafc"/><circle cx="17.5" cy="11" r="1.2" fill="#22d3ee"/><path d="M8 17h8M8 19h5" stroke="#22d3ee" stroke-width="1.2"/></svg>',
    wall: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="7" width="18" height="11" rx="1" fill="#475569"/><rect x="3" y="5" width="18" height="2" fill="#94a3b8"/><rect x="6" y="10" width="3" height="3" fill="#fde047"/><rect x="14" y="11" width="3" height="3" fill="#f9a8d4"/></svg>'
  };

  function renderShopSkeleton() {
    els.shopGrid.innerHTML = '';
    for (const id of Object.keys(Data.TOWERS)) {
      const t = Data.TOWERS[id];
      const card = document.createElement('div');
      card.className = 'tower-card';
      card.dataset.tower = id;
      card.innerHTML = `
        <span class="tc-key">${t.key}</span>
        <div class="tc-top">
          <span class="tc-icon">${TOWER_SVGS[id] || t.icon}</span>
          <span class="tc-cost" id="cost-${id}">$${t.cost}</span>
        </div>
        <div class="tc-name">${t.name}</div>
        <div class="tc-role">${t.role}</div>
      `;
      card.addEventListener('click', () => {
        const st = Engine.getState();
        if (!st || st.budget < Engine.getTowerBuildCost(id)) return;
        Engine.setPlacing(id);
      });
      els.shopGrid.appendChild(card);
    }
    const wall = document.createElement('div');
    wall.className = 'tower-card wall-card';
    wall.dataset.wall = '1';
    wall.innerHTML = `
      <span class="tc-key">G</span>
      <div class="tc-top">
        <span class="tc-icon">${TOWER_SVGS.wall}</span>
        <span class="tc-cost">$${Engine.WALL_MOVE_COST}</span>
      </div>
      <div class="tc-name">Move Partition</div>
      <div class="tc-role">Pick up a wall, put it elsewhere • Between Sprints</div>
    `;
    wall.addEventListener('click', () => Engine.setPlacingWall());
    els.shopGrid.appendChild(wall);
  }

  function renderCombos() {
    const found = new Set(Engine.getDiscoveredCombos());
    const list = $('combo-list');
    list.innerHTML = '';
    for (const c of Data.COMBOS) {
      const li = document.createElement('li');
      li.className = found.has(c.id) ? 'found' : 'unknown';
      li.innerHTML = found.has(c.id)
        ? `<span class="combo-name">${c.name}</span> ${c.desc}`
        : `<span class="combo-name">???</span> Undiscovered combo. Try mixing towers.`;
      list.appendChild(li);
    }
    $('combo-count').textContent = `${found.size} / ${Data.COMBOS.length}`;
  }

  function bindEvents() {
    $('btn-launch-game').addEventListener('click', () => {
      els.modalStart.classList.add('hidden');
      Engine.startGame(chosenMap, chosenDiff);
      Audio.play('wave');
    });

    $('btn-resume').addEventListener('click', () => {
      if (Engine.loadGame()) {
        const st = Engine.getState();
        chosenMap = st.mapId;
        chosenDiff = st.diffId;
        els.modalStart.classList.add('hidden');
        setSlack(`Welcome back! Resuming after Sprint ${st.wave}.`);
        Audio.play('wave');
      }
    });

    $('btn-daily').addEventListener('click', () => {
      els.modalStart.classList.add('hidden');
      Engine.startDaily();
      const st = Engine.getState();
      setSlack(`📅 Daily Challenge ${st.daily}: ${st.rule.name} — ${st.rule.desc}`);
      Audio.play('wave');
    });

    $('btn-menu').addEventListener('click', openStartModal);
    $('btn-cam').addEventListener('click', () => Engine.resetCamera());

    els.btnNextWave.addEventListener('click', () => {
      Engine.startNextWave();
    });

    $('btn-pause').addEventListener('click', () => Engine.togglePause());
    $('btn-speed').addEventListener('click', () => Engine.cycleSpeed());

    $('btn-audio').addEventListener('click', (e) => {
      const on = Audio.toggleSfx();
      e.currentTarget.textContent = on ? 'SFX' : 'OFF';
      e.currentTarget.classList.toggle('active', !on);
    });

    $('btn-music').addEventListener('click', (e) => {
      const on = Audio.toggleMusic();
      e.currentTarget.classList.toggle('active', on);
    });

    $('btn-tech').addEventListener('click', openTechModal);
    $('btn-close-tech').addEventListener('click', () => els.modalTech.classList.add('hidden'));
    els.modalTech.addEventListener('click', (e) => {
      if (e.target === els.modalTech) els.modalTech.classList.add('hidden');
    });

    document.querySelectorAll('.ability-btn').forEach((btn) => {
      btn.addEventListener('click', () => Engine.useAbility(btn.dataset.ability));
    });

    $('insp-close').addEventListener('click', () => Engine.setSelectedTower(null));
    $('wall-close').addEventListener('click', () => Engine.setSelectedTower(null));
    $('enemy-close').addEventListener('click', () => Engine.setSelectedTower(null));
    $('btn-move-wall').addEventListener('click', () => {
      const st = Engine.getState();
      if (st && st.selectedWall) Engine.startMoveWall(st.selectedWall);
    });
    document.querySelectorAll('#insp-target-pills button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = Engine.getState();
        if (st && st.selectedTower) {
          st.selectedTower.targetMode = btn.dataset.target;
          syncInspector(st);
        }
      });
    });
    $('btn-sell-tower').addEventListener('click', () => {
      const st = Engine.getState();
      if (!st || !st.selectedTower) return;
      const t = st.selectedTower;
      if (t.rank >= 2 && !window.confirm(`${t.name} is a ${Engine.RANKS[t.rank].name}. Selling loses its rank. Sell anyway?`)) return;
      Engine.sellTower(t);
    });

    $('btn-endless').addEventListener('click', () => {
      els.modalEnd.classList.add('hidden');
      Engine.enterEndless();
    });
    $('btn-restart').addEventListener('click', () => {
      els.modalEnd.classList.add('hidden');
      const st = Engine.getState();
      if (st && st.daily) Engine.startDaily();
      else Engine.startGame(chosenMap, chosenDiff);
    });
    $('btn-change-map').addEventListener('click', () => {
      els.modalEnd.classList.add('hidden');
      openStartModal();
    });

    window.addEventListener('keydown', (e) => {
      if (!els.modalStart.classList.contains('hidden')) return;
      if (!els.modalDraft.classList.contains('hidden')) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (!els.modalTech.classList.contains('hidden')) {
          els.modalTech.classList.add('hidden');
          return;
        }
        Engine.cancelModes();
        Engine.setSelectedTower(null);
        return;
      }
      if (key === ' ') {
        e.preventDefault();
        Engine.togglePause();
        return;
      }
      if (key === 'f') { Engine.cycleSpeed(); return; }
      if (key === 'c') { Engine.resetCamera(); return; }
      if (key === 'g') { Engine.setPlacingWall(); return; }
      if (key === 'u') {
        if (els.modalTech.classList.contains('hidden')) openTechModal();
        else els.modalTech.classList.add('hidden');
        return;
      }
      if (key === '1') { Engine.useAbility('decline'); return; }
      if (key === '2') { Engine.useAbility('coffee'); return; }
      if (key === '3') { Engine.useAbility('alarm'); return; }

      const towerHotkeys = { q: 'airpods', w: 'postit', e: 'firewall', r: 'duck', t: 'coffee', y: 'hr', i: 'auditor', o: 'printer' };
      if (towerHotkeys[key]) {
        const id = towerHotkeys[key];
        const st = Engine.getState();
        if (st && st.budget >= Engine.getTowerBuildCost(id)) {
          Engine.setPlacing(id);
        }
      }
    });
  }

  function hasAffordableTech(st) {
    if (!st || st.storyPoints <= 0) return false;
    for (const br of Data.TECH_TREE) {
      for (const n of br.nodes) {
        const owned = !n.repeatable && st.unlockedTech.has(n.id);
        if (!owned && (!n.req || st.unlockedTech.has(n.req)) && st.storyPoints >= Engine.getTechCost(n)) {
          return true;
        }
      }
    }
    return false;
  }

  function syncFast(st) {
    const now = performance.now();
    if (now - lastTickUI < 120 || !st) return;
    lastTickUI = now;

    syncEnemyPanel(st);
    els.budget.textContent = `$${Math.floor(st.budget)}`;
    els.lives.textContent = st.lives;
    els.sp.textContent = st.storyPoints;
    els.score.textContent = st.score.toLocaleString();

    ['decline', 'coffee', 'alarm'].forEach((ab) => {
      const btn = document.querySelector(`.ability-btn[data-ability="${ab}"]`);
      const cdEl = $('cd-' + ab);
      const data = st.abilities[ab];
      btn.classList.toggle('aiming', st.aiming === ab);
      if (data.cd > 0) {
        btn.disabled = true;
        btn.classList.add('on-cd');
        cdEl.textContent = `${Math.ceil(data.cd)}s`;
      } else {
        btn.disabled = false;
        btn.classList.remove('on-cd');
        cdEl.textContent = st.aiming === ab ? 'AIM' : 'READY';
      }
    });

    document.querySelectorAll('.tower-card').forEach((card) => {
      if (card.dataset.wall) {
        card.classList.toggle('unaffordable', st.budget < Engine.WALL_MOVE_COST || st.waveActive);
        card.classList.toggle('selected', st.placingWall);
        return;
      }
      const id = card.dataset.tower;
      const cost = Engine.getTowerBuildCost(id);
      const costEl = $('cost-' + id);
      if (costEl) costEl.textContent = `$${cost}`;
      card.classList.toggle('unaffordable', st.budget < cost);
      card.classList.toggle('selected', st.placingTowerId === id);
    });

    const canCallEarly = st.waveActive && st.spawnQueue.length === 0;
    if (st.pendingDraft) {
      els.btnNextWave.disabled = true;
      els.btnNextWave.classList.remove('pulse-glow');
      els.btnNextWave.textContent = 'CHOOSE A PERK FIRST';
    } else if (st.gameOver) {
      els.btnNextWave.disabled = true;
      els.btnNextWave.textContent = 'GAME OVER';
    } else if (!st.waveActive) {
      els.btnNextWave.disabled = false;
      els.btnNextWave.classList.add('pulse-glow');
      els.btnNextWave.textContent = `▶ START SPRINT ${st.wave + 1}`;
    } else if (canCallEarly) {
      els.btnNextWave.disabled = false;
      els.btnNextWave.classList.remove('pulse-glow');
      els.btnNextWave.textContent = `⏩ CALL SPRINT ${st.wave + 1} (+$${Engine.getEarlyCallBonus()})`;
    } else {
      els.btnNextWave.disabled = true;
      els.btnNextWave.classList.remove('pulse-glow');
      els.btnNextWave.textContent = `SPRINT ${st.wave} IN PROGRESS...`;
    }
    syncOffers(st);

    if (st.selectedTower) {
      $('insp-kills').textContent = `${st.selectedTower.kills} KPIs`;
      syncRank(st.selectedTower);
      document.querySelectorAll('#insp-upgrades .upg-btn').forEach((btn) => {
        const cost = Number(btn.dataset.cost || 0);
        if (cost > 0) btn.disabled = st.budget < cost;
      });
    }
    if (st.selectedWall) syncWallPanel(st);
    els.techBadge.classList.toggle('hidden', !hasAffordableTech(st));
  }

  function syncAll(st) {
    if (!st) return;
    els.budget.textContent = `$${Math.floor(st.budget)}`;
    els.lives.textContent = st.lives;
    els.wave.textContent = st.endless ? `${st.wave} (OT)` : `${st.wave} / ${st.maxWaves}`;
    els.sp.textContent = st.storyPoints;
    els.score.textContent = st.score.toLocaleString();
    els.techBadge.classList.toggle('hidden', !hasAffordableTech(st));

    $('btn-pause').textContent = st.paused ? '▶' : '||';
    $('btn-pause').classList.toggle('active', st.paused);
    $('btn-speed').textContent = `${st.speed}x`;

    let hint = '';
    if (st.placingTowerId) hint = 'Click an open tile to deploy • Gold Mezzanines grant +22% Range & +12% DMG • ESC to cancel';
    else if (st.placingWall) {
      if (st.waveActive) hint = 'Partitions can only be moved between Sprints • ESC to cancel';
      else if (st.movingWall) hint = `Click to put the partition down ($${Engine.WALL_MOVE_COST}) • Scroll to rotate • ESC to cancel`;
      else hint = 'Click a partition to pick it up • ESC to cancel';
    }
    else if (st.aiming === 'alarm') hint = 'Click to pull the Fire Alarm at that spot • Right-click or ESC to cancel';
    els.placementHint.textContent = hint;
    els.placementHint.classList.toggle('hidden', !hint);

    syncWavePreview(st);
    syncOffers(st);
    syncInspector(st);
    syncWallPanel(st);
    if (!els.modalTech.classList.contains('hidden')) renderTechModal(st);
    if (!st.pendingDraft && !els.modalDraft.classList.contains('hidden')) els.modalDraft.classList.add('hidden');
    syncFast(st);
  }

  function syncWavePreview(st) {
    const nextNum = st.wave + 1;
    const waveDef = nextNum <= Data.WAVES.length
      ? Data.WAVES[nextNum - 1]
      : Data.generateEndlessWave(nextNum);

    const counts = {};
    const offers = Engine.getNextOffers();
    const mod = offers ? offers[st.chosenOffer] : null;
    for (const g of waveDef.groups) counts[g.type] = (counts[g.type] || 0) + Engine.getSpawnCount(g, mod);

    let html = `<span>Next: <b>${waveDef.name}</b></span>`;
    for (const [typeId, cnt] of Object.entries(counts)) {
      const e = Data.ENEMIES[typeId];
      html += `<span class="wave-chip ${e.boss ? 'boss' : ''}" title="${e.name}">${e.icon} ${e.name.split(' ')[0]} ×${cnt}</span>`;
    }
    if (st.streak > 0) {
      html += `<span class="wave-chip streak" title="Perfect Sprints in a row. Every 3rd gives +1 SP.">🔥 ${st.streak}</span>`;
    }
    if (st.daily) html += `<span class="wave-chip daily" title="${st.rule.desc}">📅 ${st.rule.name}</span>`;
    els.wavePreview.innerHTML = html;
  }

  // Two Sprint modifier cards (safe / risky) shown before each Sprint
  function syncOffers(st) {
    const showOffers = !st.gameOver && !st.pendingDraft && (!st.waveActive || st.spawnQueue.length === 0);
    const offers = showOffers ? Engine.getNextOffers() : null;
    const key = offers ? `${st.wave}|${st.chosenOffer}|${offers.map((o) => o.id).join(',')}` : 'none';
    if (key === lastOfferKey) return;
    lastOfferKey = key;
    els.offerRow.classList.toggle('hidden', !offers);
    if (!offers) {
      els.offerRow.innerHTML = '';
      return;
    }
    els.offerRow.innerHTML = '';
    offers.forEach((o, idx) => {
      const card = document.createElement('button');
      card.className = `offer-card ${o.kind}` + (st.chosenOffer === idx ? ' chosen' : '');
      card.innerHTML = `
        <div class="offer-head"><span>${o.icon} ${o.name}</span><span class="offer-kind">${o.kind === 'risky' ? 'RISKY +25% SCORE' : 'SAFE'}</span></div>
        <div class="offer-desc">${o.desc}</div>
      `;
      card.addEventListener('click', () => Engine.chooseOffer(idx));
      els.offerRow.appendChild(card);
    });
  }

  function syncRank(t) {
    const info = Engine.getRankInfo(t);
    $('insp-rank').textContent = `${'★'.repeat(info.rank) || '☆'} ${info.name}`;
    if (info.nextXp) {
      const prev = Engine.RANKS[info.rank].xp;
      $('insp-xp').textContent = `${info.xp} / ${info.nextXp} XP → ${info.nextName}`;
      $('insp-xp-fill').style.width = `${Math.min(100, ((info.xp - prev) / (info.nextXp - prev)) * 100)}%`;
    } else {
      $('insp-xp').textContent = 'MAX RANK';
      $('insp-xp-fill').style.width = '100%';
    }
  }

  function syncWallPanel(st) {
    const w = st.selectedWall;
    els.panelWall.classList.toggle('hidden', !w);
    if (!w) return;
    $('wall-title').textContent = 'Cubicle Partition';
    $('wall-desc').textContent = 'Blocks ground-level line of sight for towers and blocks Sync jamming signals.';
    const btn = $('btn-move-wall');
    btn.disabled = st.waveActive || st.budget < Engine.WALL_MOVE_COST;
    btn.textContent = st.waveActive ? 'Move (between Sprints only)' : `Move ($${Engine.WALL_MOVE_COST})`;
  }

  // What an enemy type can do, in plain words
  function enemyAbilities(e) {
    const d = e.def;
    const out = [];
    if (d.stealth) out.push('Stealth: invisible until revealed by Firewall radar or Post-it splash');
    if (d.shield) out.push('NDA Shield: absorbs damage first; burst hits do only 28% to it');
    if (d.auraSpeed) out.push(`Speeds up allies within ${d.auraRadius} tiles by ${Math.round(d.auraSpeed * 100)}%`);
    if (d.jamRange) out.push(`Jams the nearest tower within ${d.jamRange} tiles (-${Math.round(d.jamAmount * 100)}% fire rate)`);
    if (d.healRate) out.push(`Heals allies within ${d.healRadius} tiles`);
    if (d.splitsInto) out.push(`Splits into ${d.splitCount || 2} ${Data.ENEMIES[d.splitsInto].name}s when killed`);
    if (d.summonType) out.push(`Calls in a ${Data.ENEMIES[d.summonType].name} every ${d.summonInterval}s`);
    if (d.slowResist) out.push(`Resists ${Math.round(d.slowResist * 100)}% of slows`);
    if (d.phase) out.push(`At 50% HP — ${d.phase.name}: ${d.phase.desc}${e.phaseDone ? ' (ACTIVE)' : ''}`);
    if (!out.length) out.push('No special abilities');
    return out;
  }

  function syncEnemyPanel(st) {
    const e = st.selectedEnemy;
    els.panelEnemy.classList.toggle('hidden', !e);
    if (!e) return;
    // The enemy panel replaces the tower and wall panels while it is open
    els.panelInspector.classList.add('hidden');
    els.panelWall.classList.add('hidden');
    $('enemy-name').textContent = `${e.icon} ${e.name}`;
    $('enemy-kind').textContent = e.boss ? 'BOSS' : (e.pack > 1 ? `Squad leader ×${e.pack.toFixed(1)}` : 'Enemy');
    $('enemy-lives').textContent = `-${e.lives} ☕ if it leaks`;
    $('enemy-hp').textContent = `${Math.ceil(e.hp)} / ${e.maxHp}`;
    $('enemy-hp-fill').style.width = `${Math.max(0, 100 * e.hp / e.maxHp)}%`;
    $('enemy-shield-row').classList.toggle('hidden', !e.maxShield);
    if (e.maxShield) {
      $('enemy-shield').textContent = `${Math.ceil(e.shield)} / ${e.maxShield}`;
      $('enemy-shield-fill').style.width = `${Math.max(0, 100 * e.shield / e.maxShield)}%`;
    }
    const armor = Math.max(0, e.armor - e.armorShred);
    const stat = (k, v) => `<div class="insp-stat"><span>${k}</span><span>${v}</span></div>`;
    $('enemy-stats').innerHTML = [
      stat('Armor', `${Math.round(armor * 100)}%${e.armorShred > 0 ? ` (−${Math.round(Math.min(e.armor, e.armorShred) * 100)}% shred)` : ''}`),
      stat('Flat armor', `${e.flatArmor} per hit`),
      stat('Speed', `${(e.curSpeed !== undefined ? e.curSpeed : e.baseSpeed).toFixed(2)} / ${e.baseSpeed.toFixed(2)}`),
      stat('Bounty', `$${e.bounty}`)
    ].join('');
    $('enemy-abilities').innerHTML = enemyAbilities(e).map((a) => `<li>${a}</li>`).join('');
    const status = [];
    if (e.stunTimer > 0) status.push(['Stunned', 'cyan']);
    if (e.slow > 0 && e.slowTimer > 0) status.push([`Slowed ${Math.round(e.slow * 100)}%`, 'blue']);
    if (e.hasted) status.push(['Hurried by a manager', 'gold']);
    if (e.markTimer > 0) status.push(['Marked', 'gold']);
    if (e.dotTimer > 0) status.push([`Burning ${Math.round(e.dotDps)}/s`, 'red']);
    if (e.distractTimer > 0) status.push(['Distracted', 'blue']);
    if (e.stealth) status.push([e.revealedTimer > 0 || e.radarRevealed ? 'Revealed' : 'Hidden', 'cyan']);
    $('enemy-status').innerHTML = status.length
      ? status.map(([t, c]) => `<span class="syn-tag ${c}">${t}</span>`).join(' ')
      : '<span class="enemy-none">No status effects</span>';
    $('enemy-quote').textContent = `"${e.def.quip}"`;
  }

  function syncInspector(st) {
    const t = st.selectedTower;
    if (!t) {
      els.panelInspector.classList.add('hidden');
      return;
    }
    els.panelInspector.classList.remove('hidden');

    const def = Data.TOWERS[t.defId];
    const eff = Engine.getTowerEffectiveStats(t);

    $('insp-name').textContent = t.name;
    $('insp-tier').textContent = t.tier === 3 ? 'Tier 3 Spec' : `Tier ${t.tier}`;
    $('insp-hg').classList.toggle('hidden', !t.highGround);
    $('insp-kills').textContent = `${t.kills} KPIs`;
    $('insp-quote').textContent = t.quote;
    syncRank(t);

    const statsHtml = [];
    if (eff.damage > 0) {
      statsHtml.push(`<div class="insp-stat"><span>${eff.type === 'beam' ? 'Base DPS' : 'Damage'}</span><span>${Math.round(eff.damage)}</span></div>`);
    }
    if (eff.fireRate > 0 && eff.type !== 'beam') {
      statsHtml.push(`<div class="insp-stat"><span>Rate</span><span>${eff.fireRate.toFixed(2)}/s</span></div>`);
    }
    statsHtml.push(`<div class="insp-stat"><span>Range</span><span>${eff.range.toFixed(1)}</span></div>`);
    if (eff.pctDmg) {
      const pct = eff.pctDmg * eff.damage / (t.stats.damage || 1);
      statsHtml.push(`<div class="insp-stat"><span>Max-HP cut</span><span>${(pct * 100).toFixed(1)}% (max ${Math.round(eff.damage * (eff.auditCap || 25))})</span></div>`);
    }
    if (eff.critChance > 0) {
      statsHtml.push(`<div class="insp-stat"><span>Crit</span><span>${Math.round(eff.critChance * 100)}%</span></div>`);
    }
    if (eff.income) {
      statsHtml.push(`<div class="insp-stat"><span>Income</span><span>+$${eff.income}/Spr</span></div>`);
    }
    if (eff.radar) {
      statsHtml.push(`<div class="insp-stat"><span>Radar</span><span>Stealth ✓</span></div>`);
    }
    $('insp-stats').innerHTML = statsHtml.join('');

    const showTarget = eff.type !== 'aura' && eff.type !== 'pulse';
    $('insp-target-wrap').classList.toggle('hidden', !showTarget);
    document.querySelectorAll('#insp-target-pills button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.target === t.targetMode);
    });

    const upgWrap = $('insp-upgrades');
    upgWrap.innerHTML = '';

    if (t.tier === 1) {
      const cost = Engine.getUpgradeCost(def.tier2.cost);
      const btn = document.createElement('button');
      btn.className = 'upg-btn';
      btn.dataset.cost = cost;
      btn.disabled = st.budget < cost;
      btn.innerHTML = `
        <div class="upg-head"><span>⬆ ${def.tier2.name}</span><span class="upg-cost">$${cost}</span></div>
        <div class="upg-desc">${def.tier2.desc}</div>
      `;
      btn.addEventListener('click', () => Engine.upgradeTower(t));
      upgWrap.appendChild(btn);
    } else if (t.tier === 2) {
      def.specs.forEach((sp, idx) => {
        const cost = Engine.getUpgradeCost(sp.cost);
        const btn = document.createElement('button');
        btn.className = 'upg-btn spec';
        btn.dataset.cost = cost;
        btn.disabled = st.budget < cost;
        btn.innerHTML = `
          <div class="upg-head"><span>★ ${sp.name}</span><span class="upg-cost">$${cost}</span></div>
          <div class="upg-desc">${sp.desc}</div>
        `;
        btn.addEventListener('click', () => Engine.upgradeTower(t, idx));
        upgWrap.appendChild(btn);
      });
    } else {
      upgWrap.innerHTML = `<div class="max-badge">★ MAX EXECUTIVE TIER REACHED ★</div>`;
    }

    const refundRate = st.unlockedTech.has('fin3') ? 0.82 : 0.65;
    const refund = Math.round(t.spent * refundRate);
    $('btn-sell-tower').textContent = `Downsize (+$${refund})`;
  }

  function openTechModal() {
    const st = Engine.getState();
    if (!st) return;
    renderTechModal(st);
    els.modalTech.classList.remove('hidden');
  }

  function renderTechModal(st) {
    $('modal-sp').textContent = st.storyPoints;
    const wrap = $('tech-branches');
    wrap.innerHTML = '';

    for (const br of Data.TECH_TREE) {
      const col = document.createElement('div');
      col.className = 'tech-branch';
      col.innerHTML = `<div class="branch-title" style="color:${br.color}">${br.title}</div>`;

      for (const node of br.nodes) {
        const count = st.techRepeats[node.id] || 0;
        const unlocked = !node.repeatable && st.unlockedTech.has(node.id);
        const reqMet = !node.req || st.unlockedTech.has(node.req);
        const cost = Engine.getTechCost(node);
        const canBuy = !unlocked && reqMet && st.storyPoints >= cost;

        const btn = document.createElement('button');
        btn.className = 'tech-node' + (unlocked ? ' unlocked' : !reqMet ? ' locked-req' : '');
        btn.disabled = unlocked || !canBuy;
        btn.innerHTML = `
          <div class="tn-head">
            <span>${unlocked ? '✅ ' : ''}${node.name}${node.repeatable && count ? ` ×${count}` : ''}</span>
            <span class="tn-cost">${unlocked ? 'UNLOCKED' : `⚡ ${cost} SP`}</span>
          </div>
          <div class="tn-desc">${node.desc}</div>
        `;
        btn.addEventListener('click', () => {
          if (Engine.unlockTech(node.id)) renderTechModal(Engine.getState());
        });
        col.appendChild(btn);
      }
      wrap.appendChild(col);
    }
  }

  function showDraftModal(st) {
    const wrap = $('draft-cards');
    wrap.innerHTML = '';
    for (const id of st.pendingDraft || []) {
      const p = Data.PERKS.find((x) => x.id === id);
      if (!p) continue;
      const owned = st.perks[id] || 0;
      const card = document.createElement('button');
      card.className = 'draft-card';
      card.innerHTML = `
        <div class="draft-icon">${p.icon}</div>
        <div class="draft-name">${p.name}${owned ? ` <span class="draft-owned">(owned ×${owned})</span>` : ''}</div>
        <div class="draft-desc">${p.desc}</div>
      `;
      card.addEventListener('click', () => {
        if (Engine.pickPerk(id)) els.modalDraft.classList.add('hidden');
      });
      wrap.appendChild(card);
    }
    els.modalDraft.classList.remove('hidden');
  }

  function showEndModal(isVictory) {
    const st = Engine.getState();
    $('end-icon').textContent = isVictory ? '🏆' : '☕💥';
    $('end-title').textContent = isVictory
      ? 'QUARTERLY TARGETS EXCEEDED!'
      : 'THE ESPRESSO MACHINE HAS FALLEN!';
    $('end-desc').textContent = isVictory
      ? 'You defeated Private Equity, survived all 50 Tactical Sprints, and defended the sacred espresso bar!'
      : `Bureaucracy overwhelmed the office on Sprint ${st.wave}. Everyone has switched to lukewarm instant decaf.`;

    const prev = st.prevRecord;
    const recEl = $('end-record');
    const newBest = !prev || st.score > prev.bestScore;
    recEl.classList.remove('hidden');
    recEl.classList.toggle('new', newBest);
    recEl.textContent = newBest
      ? `★ NEW RECORD: ${st.score.toLocaleString()} pts${st.daily ? ' (Daily ' + st.daily + ')' : ''}`
      : `Score ${st.score.toLocaleString()} pts • Best: ${prev.bestScore.toLocaleString()} pts (Sprint ${prev.bestWave})`;

    $('btn-endless').classList.toggle('hidden', !isVictory);
    $('end-stats').innerHTML = `
      <div class="end-stat"><div>Sprints Cleared</div><div>${isVictory ? st.wave : Math.max(0, st.wave - 1)}</div></div>
      <div class="end-stat"><div>Threats Declined</div><div>${st.stats.kills}</div></div>
      <div class="end-stat"><div>Bosses Defeated</div><div>${st.bossesKilled}</div></div>
      <div class="end-stat"><div>Perfect Sprints</div><div>${st.stats.perfectWaves}</div></div>
      <div class="end-stat"><div>Combos Landed</div><div>${st.stats.combos}</div></div>
      <div class="end-stat"><div>Total Budget Earned</div><div>$${Math.round(st.stats.earned)}</div></div>
    `;
    els.modalEnd.classList.remove('hidden');
  }

  window.addEventListener('DOMContentLoaded', init);

  return { openTechModal };
})();
