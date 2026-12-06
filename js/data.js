window.TD = window.TD || {};

window.TD.Data = (function () {
  const DIFFICULTIES = {
    casual: {
      name: '4-Day Workweek',
      lives: 22,
      startBudget: 380,
      hpMult: 0.92,
      speedMult: 0.96,
      bountyMult: 1.08,
      spMult: 1.0
    },
    standard: {
      name: '9-to-5 Tactical',
      lives: 18,
      startBudget: 330,
      hpMult: 1.18,
      speedMult: 1.04,
      bountyMult: 0.95,
      spMult: 1.0
    },
    crunch: {
      name: 'Crunch Mode',
      lives: 12,
      startBudget: 300,
      hpMult: 1.48,
      speedMult: 1.1,
      bountyMult: 0.88,
      spMult: 1.2
    }
  };

  // Enemy pacing and strength.
  // packCount: share of non-boss enemies that spawn. Each one gets the HP and bounty of the enemies it replaces.
  // packHp, bounty: extra multipliers on top of that. bossRamp: extra boss HP per Sprint after Sprint 10.
  // Each map also has its own enemyHp factor, tuned with a balance bot.
  // armorPerWave, armorFromWave: flat armor that every enemy gains per Sprint.
  // maxGroup: most enemies one spawn group can have after packing.
  // headcount: each tower on the map raises the cost of new towers by this share.
  // hpRamp, hpRamp2: extra HP for normal enemies after Sprint 8 (linear and squared terms).
  const BALANCE = { packCount: 0.55, maxGroup: 12, packHp: 1.0, bounty: 1.0, bossRamp: 0.015, armorPerWave: 0.25, armorFromWave: 6, headcount: 0.06, hpRamp: 0.2, hpRamp2: 0.006 };

  const TOWERS = {
    airpods: {
      id: 'airpods',
      name: 'Noise-Canceller',
      shortName: 'AirPods Turret',
      icon: '🎧',
      key: 'Q',
      role: 'Rapid shield-shredder',
      quote: '"Sorry, I had my headphones on for 4 hours."',
      color: '#38bdf8',
      cost: 85,
      range: 2.65,
      damage: 12,
      fireRate: 2.65,
      projSpeed: 14,
      shieldMult: 1.55,
      type: 'projectile',
      tier2: {
        name: 'Spatial Audio Pro',
        cost: 130,
        desc: '+7 DMG, +35% fire rate, +0.35 range. Shreds NDA Shields.',
        mods: { damage: 19, fireRate: 3.6, range: 3.0, shieldMult: 1.75 }
      },
      specs: [
        {
          id: 'twin',
          name: 'Active Cancellation Max',
          cost: 290,
          desc: 'Twin acoustic bolts, 2.2x Shield shred, rattles enemy speed (-18%).',
          mods: { damage: 28, fireRate: 4.3, range: 3.3, multiShot: 2, microSlow: 0.18, shieldMult: 2.2 }
        },
        {
          id: 'lofi',
          name: 'Lo-Fi Focus Pod',
          cost: 310,
          desc: 'Blazing fire rate + sonic AoE splash that shreds clustered shields!',
          mods: { damage: 25, fireRate: 5.5, range: 3.15, splash: 1.0, shieldMult: 1.9 }
        }
      ]
    },

    postit: {
      id: 'postit',
      name: 'Post-it Mortar',
      shortName: 'Post-it Mortar',
      icon: '📝',
      key: 'W',
      role: 'Lobs over walls • Slows & Marks',
      quote: '"Per my last email, please see attached."',
      color: '#facc15',
      cost: 110,
      range: 2.85,
      damage: 11,
      fireRate: 0.98,
      projSpeed: 8.8,
      type: 'splash',
      lobsOverWalls: true,
      splash: 1.05,
      slow: 0.32,
      slowDur: 2.6,
      dot: 7,
      dotDur: 3.2,
      marks: true,
      reveals: true,
      tier2: {
        name: 'Neon Sticky Notes',
        cost: 150,
        desc: '40% slow, heavier paper-cut DoT, wider splash & stealth reveal.',
        mods: { damage: 17, splash: 1.3, slow: 0.4, slowDur: 3.2, dot: 14, dotDur: 3.8, range: 3.15 }
      },
      specs: [
        {
          id: 'cc_ceo',
          name: "CC'd The CEO",
          cost: 300,
          desc: 'Huge AoE sticky blast over cubicles! 54% slow, Marks & exposes Stealth.',
          mods: { damage: 28, splash: 1.9, slow: 0.54, slowDur: 4.2, dot: 19, fireRate: 1.15 }
        },
        {
          id: 'manifesto',
          name: 'Passive-Aggressive Manifesto',
          cost: 320,
          desc: 'Brutal stacking armor-ignoring DoT burn (48 DPS) that melts tanks.',
          mods: { damage: 26, splash: 1.35, slow: 0.42, dot: 48, dotDur: 5.0, fireRate: 1.2 }
        }
      ]
    },

    firewall: {
      id: 'firewall',
      name: 'IT Firewall',
      shortName: 'Wi-Fi Radar',
      icon: '📡',
      key: 'E',
      role: 'Radar + Chain + BSOD',
      quote: '"Have you tried turning it off and on again?"',
      color: '#a78bfa',
      cost: 140,
      range: 2.85,
      damage: 22,
      fireRate: 1.12,
      type: 'chain',
      radar: true,
      chains: 3,
      chainRange: 2.1,
      armorShred: 0.18,
      shieldMult: 1.45,
      tier2: {
        name: 'Mesh Router 6E',
        cost: 185,
        desc: 'Wider Stealth Radar, +2 chains, +14 DMG, shreds 28% armor.',
        mods: { damage: 36, chains: 5, range: 3.25, fireRate: 1.26, armorShred: 0.28, shieldMult: 1.65 }
      },
      specs: [
        {
          id: 'zerotrust',
          name: 'Zero-Trust Tesla Coil',
          cost: 340,
          desc: 'Chains to 8 foes with 2.1x BSOD crit vs slowed targets & strips shields!',
          mods: { damage: 56, chains: 8, chainRange: 2.6, fireRate: 1.45, bsodMult: 2.1, armorShred: 0.38, shieldMult: 2.2 }
        },
        {
          id: 'reboot',
          name: 'Hard Reboot EMP',
          cost: 330,
          desc: '360° Wi-Fi EMP pierces cubicles, interrupts Jammers & stuns!',
          mods: { type: 'pulse', lobsOverWalls: true, damage: 64, fireRate: 0.92, range: 3.2, stunDur: 0.75, armorShred: 0.42, shieldMult: 2.0 }
        }
      ]
    },

    duck: {
      id: 'duck',
      name: 'Rubber Duck',
      shortName: 'Sniper Duck',
      icon: '🦆',
      key: 'R',
      role: 'Armor-piercing sniper',
      quote: '"Explain your bug to the duck."',
      color: '#fb923c',
      cost: 155,
      range: 4.7,
      damage: 60,
      fireRate: 0.58,
      type: 'sniper',
      critChance: 0.22,
      critMult: 2.0,
      armorPierce: 0.6,
      tier2: {
        name: 'Principal Staff Duck',
        cost: 205,
        desc: '+46 DMG, 34% Crit, +0.9 range, ignores 78% armor.',
        mods: { damage: 106, critChance: 0.34, range: 5.6, fireRate: 0.68, armorPierce: 0.78 }
      },
      specs: [
        {
          id: 'architect',
          name: '10x Architect Duck',
          cost: 390,
          desc: 'Near-global range, 52% Crit (2.5x), 100% armor pierce! Put on High Ground!',
          mods: { damage: 210, critChance: 0.52, critMult: 2.5, range: 9.2, fireRate: 0.82, armorPierce: 1.0 }
        },
        {
          id: 'overflow',
          name: 'Quack-Overflow',
          cost: 370,
          desc: 'Explosive rounds + massive stack-trace shockwave on every kill!',
          mods: { damage: 158, critChance: 0.38, range: 6.2, fireRate: 0.82, splash: 1.25, killBoom: 115 }
        }
      ]
    },

    coffee: {
      id: 'coffee',
      name: 'Coffee Cart',
      shortName: 'Aura & Budget',
      icon: '☕',
      key: 'T',
      role: 'Buffs towers + earns $',
      quote: '"Single-origin oat flat white, $9."',
      color: '#34d399',
      cost: 165,
      range: 2.4,
      damage: 0,
      fireRate: 0,
      type: 'aura',
      lobsOverWalls: true,
      auraSpeed: 0.22,
      auraRange: 0.12,
      auraCrit: 0.06,
      income: 32,
      tier2: {
        name: 'Barista Championship',
        cost: 195,
        desc: '+32% speed aura, +16% range aura, +$60 Budget per Sprint.',
        mods: { range: 2.8, auraSpeed: 0.32, auraRange: 0.16, auraCrit: 0.1, income: 60 }
      },
      specs: [
        {
          id: 'nitro',
          name: 'Nitro Cold Brew Tap',
          cost: 330,
          desc: 'Hyper-caffeinates nearby towers: +48% fire rate, +22% range, +18% crit!',
          mods: { range: 3.15, auraSpeed: 0.48, auraRange: 0.22, auraCrit: 0.18, income: 80 }
        },
        {
          id: 'franchise',
          name: 'VC-Backed Franchise',
          cost: 320,
          desc: 'Generates +$135/Sprint AND splashes scalding espresso at nearby foes!',
          mods: { range: 2.95, auraSpeed: 0.34, auraRange: 0.16, income: 135, damage: 34, fireRate: 1.2, splash: 1.1 }
        }
      ]
    },

    hr: {
      id: 'hr',
      name: 'HR Compliance',
      shortName: 'HR Beam',
      icon: '⚖️',
      key: 'Y',
      role: 'Ramping boss-melter',
      quote: '"Let us take this conversation offline."',
      color: '#f87171',
      cost: 225,
      range: 3.15,
      damage: 36,
      fireRate: 1,
      type: 'beam',
      maxRamp: 2.8,
      armorPierce: 0.6,
      shieldMult: 1.4,
      tier2: {
        name: 'Mandatory Training Beam',
        cost: 265,
        desc: '60 base DPS, ramps up to 3.5x on sustained targets, melts armor & shields.',
        mods: { damage: 60, maxRamp: 3.5, range: 3.5, armorPierce: 0.78, shieldMult: 1.6 }
      },
      specs: [
        {
          id: 'pip',
          name: 'Performance Improvement Plan',
          cost: 440,
          desc: 'Brutal single-target beam ramping up to 5.2x DPS! Vaporizes Bosses.',
          mods: { damage: 98, maxRamp: 5.2, range: 4.0, armorPierce: 0.96, shieldMult: 1.9 }
        },
        {
          id: 'restructure',
          name: 'Company Restructuring',
          cost: 420,
          desc: 'Splits into 3 simultaneous compliance beams hitting multiple targets!',
          mods: { damage: 74, maxRamp: 2.8, range: 3.7, beamTargets: 3, armorPierce: 0.78, shieldMult: 1.6 }
        }
      ]
    },

    auditor: {
      id: 'auditor',
      name: 'Budget Auditor',
      shortName: 'Auditor',
      icon: '🧾',
      key: 'I',
      role: 'Cuts % of max HP • Ignores armor',
      auditCap: 25,
      quote: '"We found some... irregularities."',
      color: '#ef4444',
      cost: 190,
      range: 2.9,
      damage: 8,
      fireRate: 0.55,
      type: 'audit',
      pctDmg: 0.05,
      bossPct: 0.25,
      tier2: {
        name: 'Internal Audit Team',
        cost: 220,
        desc: 'Each red-pen mark cuts 7% of max HP (up to 25x its damage). +0.3 range.',
        mods: { damage: 12, pctDmg: 0.07, fireRate: 0.62, range: 3.2 }
      },
      specs: [
        {
          id: 'forensic',
          name: 'Forensic Accountant',
          cost: 380,
          desc: 'Cuts 10% of max HP per mark (up to 25x its damage). Bosses take half of that instead of a quarter.',
          mods: { damage: 18, pctDmg: 0.1, bossPct: 0.5, fireRate: 0.7, range: 3.4 }
        },
        {
          id: 'zerobased',
          name: 'Zero-Based Budgeting',
          cost: 360,
          desc: 'Every mark audits all enemies near the target for 6% of their max HP.',
          mods: { damage: 14, pctDmg: 0.06, splash: 1.25, fireRate: 0.72, range: 3.3 }
        }
      ]
    },

    printer: {
      id: 'printer',
      name: 'Laser Printer',
      shortName: 'Printer',
      icon: '🖨️',
      key: 'O',
      role: 'Piercing line • Hits every enemy in a row',
      quote: '"PC LOAD LETTER?!"',
      color: '#22d3ee',
      cost: 150,
      range: 3.4,
      damage: 30,
      fireRate: 0.7,
      type: 'pierce',
      lineWidth: 0.32,
      armorPierce: 0.25,
      tier2: {
        name: 'Office Multifunction',
        cost: 200,
        desc: '+22 DMG, longer line, ignores 40% armor.',
        mods: { damage: 52, fireRate: 0.8, range: 3.8, armorPierce: 0.4 }
      },
      specs: [
        {
          id: 'duplex',
          name: 'Duplex Printing',
          cost: 350,
          desc: 'Prints both sides: double fire rate and a wider line.',
          mods: { damage: 64, fireRate: 1.5, range: 4.0, lineWidth: 0.42, armorPierce: 0.45 }
        },
        {
          id: 'toner',
          name: 'Toner Cartridge Leak',
          cost: 340,
          desc: 'Every enemy in the line is slowed and burns with toner for 3.5s.',
          mods: { damage: 60, fireRate: 0.85, range: 4.0, slow: 0.32, slowDur: 1.8, dot: 34, dotDur: 3.5, armorPierce: 0.45 }
        }
      ]
    }
  };

  const ENEMIES = {
    intern: {
      id: 'intern', name: 'Unpaid Intern', icon: '🎒',
      hp: 46, speed: 1.85, armor: 0, bounty: 8, lives: 1, radius: 0.22, color: '#60a5fa',
      quip: 'Is there free snacks?', quips: ['Is there free snacks?', 'Where is the printer?', 'Is this paid?', 'I made a slide deck!']
    },
    spammer: {
      id: 'spammer', name: 'Reply-All Spammer', icon: '📧',
      hp: 30, speed: 2.6, armor: 0, bounty: 6, lives: 1, radius: 0.19, color: '#38bdf8',
      quip: 'Remove me from list!', quips: ['Remove me from list!', 'Per my last email...', 'RE: RE: FW: RE:', '+1']
    },
    ghost: {
      id: 'ghost', name: 'Ghost Consultant', icon: '👻',
      hp: 84, speed: 2.1, armor: 0.05, stealth: true, bounty: 14, lives: 2, radius: 0.22, color: '#67e8f9',
      quip: 'Status: Away on Slack', quips: ['Status: Away on Slack', 'Billing 40 hours...', 'Synergy deck attached', '...']
    },
    lawyer: {
      id: 'lawyer', name: 'Compliance Lawyer', icon: '⚖️',
      hp: 130, shield: 125, speed: 1.3, armor: 0.12, bounty: 19, lives: 2, radius: 0.26, color: '#60a5fa',
      quip: 'Covered by NDA!', quips: ['Covered by NDA!', 'Objection!', 'Read clause 14(b).', 'No comment.']
    },
    manager: {
      id: 'manager', name: 'Middle Manager', icon: '🦺',
      hp: 145, speed: 1.28, armor: 0.24, flatArmor: 3, bounty: 15, lives: 1, radius: 0.26, color: '#f59e0b',
      auraSpeed: 0.24, auraRadius: 1.9, quip: 'Let us circle back!', quips: ['Let us circle back!', 'Move faster, team!', 'Quick win here!', 'Take it offline!']
    },
    scope: {
      id: 'scope', name: 'Scope Creep', icon: '🐙',
      hp: 170, speed: 1.18, armor: 0.12, bounty: 14, lives: 2, radius: 0.28, color: '#c084fc',
      splitsInto: 'subtask', splitCount: 2, quip: 'Just one tiny tweak!', quips: ['Just one tiny tweak!', 'Can it also do this?', 'Small ask...', 'Out of scope? No!']
    },
    subtask: {
      id: 'subtask', name: 'Jira Sub-Task', icon: '📌',
      hp: 50, speed: 2.05, armor: 0, bounty: 5, lives: 1, radius: 0.18, color: '#d8b4fe',
      quip: 'Blocked by API!', quips: ['Blocked by API!', 'Needs grooming', 'Won\'t fix']
    },
    sync: {
      id: 'sync', name: 'Quick 15-Min Sync', icon: '📆',
      hp: 280, speed: 1.04, armor: 0.34, flatArmor: 5, jamRange: 2.6, jamAmount: 0.45,
      bounty: 21, lives: 2, radius: 0.29, color: '#f87171', slowResist: 0.3,
      quip: 'Got a quick sec?', quips: ['Got a quick sec?', 'Can you hear me?', 'You are on mute!', 'Let\'s jam on it']
    },
    coach: {
      id: 'coach', name: 'Agile Coach', icon: '🧘',
      hp: 205, speed: 1.32, armor: 0.1, bounty: 21, lives: 2, radius: 0.26, color: '#34d399',
      healRate: 26, healRadius: 2.1, quip: 'Trust the velocity!', quips: ['Trust the velocity!', 'Fail fast!', 'Breathe in story points', 'Let\'s retro that']
    },
    legacy: {
      id: 'legacy', name: 'Legacy Code Monolith', icon: '🗿',
      hp: 650, speed: 0.72, armor: 0.52, flatArmor: 10, bounty: 40, lives: 3, radius: 0.35, color: '#94a3b8',
      quip: 'DO NOT TOUCH PROD', quips: ['DO NOT TOUCH PROD', 'Written in COBOL', 'Last commit: 1998', 'It works. Somehow.']
    },
    // 5 MAJOR BOSSES (Sprints 10, 20, 30, 40, 50)
    boss_vp: {
      id: 'boss_vp', name: 'VP OF SYNERGY', icon: '👔',
      hp: 2300, shield: 550, speed: 0.74, armor: 0.32, flatArmor: 6, bounty: 180, lives: 5, radius: 0.44, color: '#fbbf24',
      boss: true, auraSpeed: 0.3, auraRadius: 2.6, summonType: 'ghost', summonInterval: 4.5,
      quip: 'SYNERGIZE THE PARADIGM!',
      phase: { name: 'SYNERGY OVERDRIVE', desc: 'Regains a shield and calls in Ghost Consultants!' }
    },
    boss_rto: {
      id: 'boss_rto', name: 'MANDATORY RTO MANDATE', icon: '🏢',
      hp: 5200, shield: 1400, speed: 0.62, armor: 0.44, flatArmor: 9, jamRange: 3.1, jamAmount: 0.42,
      bounty: 280, lives: 6, radius: 0.48, color: '#ef4444',
      boss: true, slowResist: 0.45, summonType: 'sync', summonInterval: 5.2,
      quip: 'CULTURE HAPPENS IN CUBICLES!',
      phase: { name: 'CUBICLE LOCKDOWN', desc: 'Builds new cubicle walls in front of your towers!' }
    },
    boss_reorg: {
      id: 'boss_reorg', name: 'REORG CONSULTANT HYDRA', icon: '🐍',
      hp: 8400, shield: 2200, speed: 0.7, armor: 0.38, flatArmor: 8, bounty: 380, lives: 7, radius: 0.5, color: '#a855f7',
      boss: true, splitsInto: 'manager', splitCount: 4, summonType: 'scope', summonInterval: 4.5,
      quip: 'FLATTENING THE ORG CHART!',
      phase: { name: 'HEADS ROLL', desc: 'Grows new heads: spawns Scope Creeps and moves 35% faster!' }
    },
    boss_ai: {
      id: 'boss_ai', name: 'AI HYPE SINGULARITY', icon: '🤖',
      hp: 13500, shield: 4800, speed: 0.82, armor: 0.42, flatArmor: 10, jamRange: 3.4, jamAmount: 0.45,
      bounty: 500, lives: 8, radius: 0.52, color: '#06b6d4',
      boss: true, slowResist: 0.5, summonType: 'lawyer', summonInterval: 4.2,
      quip: 'DISRUPTING YOUR ESPRESSO!',
      phase: { name: 'SYSTEM TAKEOVER', desc: 'Hacks your strongest towers again and again!' }
    },
    boss_pe: {
      id: 'boss_pe', name: 'PRIVATE EQUITY TAKEOVER', icon: '🦈',
      hp: 21000, shield: 6500, speed: 0.58, armor: 0.48, flatArmor: 12, bounty: 800, lives: 10, radius: 0.56, color: '#e11d48',
      boss: true, slowResist: 0.5, healRate: 110, healRadius: 3.0, summonType: 'legacy', summonInterval: 5.5,
      quip: 'LIQUIDATING THE ESPRESSO BAR!',
      phase: { name: 'LEVERAGED BUYOUT', desc: 'Steals 20% of your Budget! Kill it to get the money back.' }
    }
  };

  const TECH_TREE = [
    {
      branch: 'engineering',
      title: '⚙️ Engineering',
      color: '#38bdf8',
      nodes: [
        { id: 'eng1', name: 'Unit Tests', cost: 2, req: null, desc: 'All towers deal +14% base damage & +18% vs NDA Shields.' },
        { id: 'eng2', name: 'Armor-Piercing PRs', cost: 3, req: 'eng1', desc: 'All towers ignore 35% of enemy armor & 50% of flat armor.' },
        { id: 'eng3', name: 'Critical Code Review', cost: 4, req: 'eng2', desc: 'All towers gain +15% Crit Chance (1.85x dmg).' },
        { id: 'eng4', name: 'Production Overclock', cost: 6, req: 'eng3', desc: 'All towers gain +24% fire rate & +12% range.' }
      ]
    },
    {
      branch: 'ops',
      title: '📋 Operations & HR',
      color: '#a78bfa',
      nodes: [
        { id: 'ops1', name: 'Inbox Zero', cost: 2, req: null, desc: 'Active ability cooldowns -22% & Sync Jamming halved.' },
        { id: 'ops2', name: 'Sticky Policy', cost: 3, req: 'ops1', desc: 'Slows & Marks last 40% longer; Marked bonus +45%.' },
        { id: 'ops3', name: 'Open-Plan Acoustics', cost: 4, req: 'ops2', desc: 'Splash, chain, radar, and Coffee Cart aura radii +24%.' },
        { id: 'ops4', name: 'Executive Override', cost: 6, req: 'ops3', desc: 'Active abilities 50% stronger & Fire Alarm stuns bosses!' }
      ]
    },
    {
      branch: 'finance',
      title: '💵 Finance & VC',
      color: '#f5b942',
      nodes: [
        { id: 'fin1', name: 'Series A Funding', cost: 2, req: null, desc: 'Instant +$180 Budget & +12% enemy bounties.' },
        { id: 'fin2', name: 'Compound Interest', cost: 3, req: 'fin1', desc: 'Earn 7% interest on unspent Budget after every Sprint.' },
        { id: 'fin3', name: 'Severance Optimization', cost: 4, req: 'fin2', desc: 'Towers sell for 82% refund & upgrades cost 14% less.' },
        { id: 'fin4', name: 'Italian Maintenance Plan', cost: 6, req: 'fin3', desc: 'Restore +5 Espresso HP now & +1 HP every 3 Sprints.' }
      ]
    },
    {
      branch: 'repeat',
      title: '🔁 Recurring Initiatives',
      color: '#34d399',
      nodes: [
        { id: 'rep_bonus', name: 'Quarterly Bonus', cost: 3, costStep: 1, repeatable: true, req: null, desc: 'Instant +$150 Budget. Repeatable (+1 SP each time).' },
        { id: 'rep_hp', name: 'Espresso Service Plan', cost: 4, costStep: 2, repeatable: true, req: null, desc: '+2 max Espresso HP and repair 2 HP. Repeatable (+2 SP each time).' },
        { id: 'rep_dmg', name: 'Performance Review', cost: 5, costStep: 2, repeatable: true, req: null, desc: 'All towers +6% damage (stacks). Repeatable (+2 SP each time).' }
      ]
    }
  ];

  // ==================== SPRINT MODIFIERS ====================
  // 'safe' modifiers are mild. 'risky' modifiers make the Sprint harder but pay more.
  const MODIFIERS = {
    // Safe
    casual_friday: { id: 'casual_friday', kind: 'safe', icon: '👕', name: 'Casual Friday', desc: 'Enemies 12% slower. Bounties -20%.', speedMult: 0.88, bountyMult: 0.8 },
    wfh: { id: 'wfh', kind: 'safe', icon: '🏠', name: 'Work From Home', desc: '25% fewer enemies. No Sprint clear cash bonus.', countMult: 0.75, noClearBonus: true },
    budget_cut: { id: 'budget_cut', kind: 'safe', icon: '✂️', name: 'Budget Cuts', desc: 'Enemies -15% HP. Bounties -35%.', hpMult: 0.85, bountyMult: 0.65 },
    standup: { id: 'standup', kind: 'safe', icon: '🧍', name: 'Daily Standup', desc: 'Business as usual. No change.' },
    // Risky
    all_hands: { id: 'all_hands', kind: 'risky', icon: '📣', name: 'All-Hands Ambush', desc: '+60% enemies at 70% HP. +1 SP.', countMult: 1.6, hpMult: 0.7, spBonus: 1 },
    crunch_time: { id: 'crunch_time', kind: 'risky', icon: '⏱️', name: 'Crunch Time', desc: 'Enemies +22% speed. Bounties +50%.', speedMult: 1.22, bountyMult: 1.5 },
    surprise_audit: { id: 'surprise_audit', kind: 'risky', icon: '🧾', name: 'Surprise Audit', desc: 'Every enemy gets an NDA Shield (35% HP). +1 SP, +$60.', shieldAll: 0.35, spBonus: 1, cashBonus: 60 },
    reorg_rumors: { id: 'reorg_rumors', kind: 'risky', icon: '🕵️', name: 'Reorg Rumors', desc: 'All enemies are Stealth. Bounties +40%. +1 SP.', stealthAll: true, bountyMult: 1.4, spBonus: 1 },
    mandatory_ot: { id: 'mandatory_ot', kind: 'risky', icon: '🌙', name: 'Mandatory Overtime', desc: 'Enemies +30% HP. Sprint clear bonus x2.5.', hpMult: 1.3, clearMult: 2.5 },
    kpi_review: { id: 'kpi_review', kind: 'risky', icon: '📊', name: 'KPI Review', desc: 'Each leak costs double HP. Perfect Sprint: +2 SP & +$120.', leakMult: 2, perfectSp: 2, perfectCash: 120 },
    hiring_spree: { id: 'hiring_spree', kind: 'risky', icon: '🤝', name: 'Hiring Spree', desc: 'Two extra groups of Interns & Sub-Tasks. Bounties +25%.', extraSwarm: true, bountyMult: 1.25 },
    jammed_calendar: { id: 'jammed_calendar', kind: 'risky', icon: '📅', name: 'Calendar Lockout', desc: 'Adds 4 extra Quick Syncs. +$90.', extraSyncs: 4, cashBonus: 90 }
  };

  // Each generated Sprint theme now carries a real rule (its risky modifier)
  const THEME_RULES = {
    'Shadow Contractors': 'reorg_rumors', 'Calendar Lockout': 'jammed_calendar', 'Monolith Migration': 'mandatory_ot',
    'All-Hands Ambush': 'all_hands', 'Compliance Crunch': 'surprise_audit', 'Velocity Spike': 'crunch_time',
    'Stakeholder Alignment': 'kpi_review', 'Budget Freeze': 'mandatory_ot', 'Synergy Overload': 'all_hands',
    'Executive Escalation': 'kpi_review', 'Cross-Functional Chaos': 'hiring_spree', 'Quarterly Review': 'kpi_review',
    'Silent Resignation Wave': 'reorg_rumors', 'NDA Wall': 'surprise_audit', 'Scope Avalanche': 'hiring_spree',
    'Sprint Zero Redux': 'crunch_time', 'KPI Ambush': 'kpi_review', 'Parking Lot Items': 'jammed_calendar',
    'Deep Dive Blitz': 'crunch_time', 'Enterprise Pivot': 'all_hands'
  };

  // ==================== POST-BOSS PERK DRAFT ====================
  const PERKS = [
    { id: 'overclock', icon: '⌨️', name: 'Mechanical Keyboards', desc: 'All towers +10% fire rate.' },
    { id: 'long_range', icon: '🖥️', name: 'Ultrawide Monitors', desc: 'All towers +8% range.' },
    { id: 'bounty', icon: '💼', name: 'Commission Structure', desc: 'Enemy bounties +15%.' },
    { id: 'cooldown', icon: '🗓️', name: 'Calendar Blocking', desc: 'Ability cooldowns -15%.' },
    { id: 'espresso', icon: '🔧', name: 'Espresso Warranty', desc: '+4 max Espresso HP and repair 4 HP.' },
    { id: 'veteran', icon: '🎓', name: 'Mentorship Program', desc: 'Towers earn rank XP 50% faster.' },
    { id: 'crit', icon: '🏆', name: 'Hackathon Winners', desc: 'All towers +8% crit chance.' },
    { id: 'cheap', icon: '📦', name: 'Bulk Licensing', desc: 'New towers cost 10% less.' },
    { id: 'shield', icon: '🗂️', name: 'Legal Retainer', desc: '+30% damage against NDA Shields.' },
    { id: 'combo', icon: '🤜', name: 'Team Offsite', desc: 'Tower combos deal +30% extra damage.' }
  ];

  // ==================== TOWER COMBOS ====================
  const COMBOS = [
    { id: 'marked', name: 'MARKED!', desc: 'Rubber Duck or HR Beam hits a Post-it Marked enemy: +30% damage.' },
    { id: 'bsod', name: 'BSOD!', desc: 'IT Firewall hits a slowed or stunned enemy: big crit.' },
    { id: 'sitting_duck', name: 'SITTING DUCK!', desc: 'Rubber Duck hits a stunned enemy: guaranteed crit.' },
    { id: 'not_listening', name: 'NOT LISTENING!', desc: 'HR Beam on an enemy hit by AirPods in the last 2s: +35% damage.' },
    { id: 'reply_all', name: 'REPLY-ALL!', desc: 'IT Firewall chain starts on a Marked enemy: +2 chain jumps.' },
    { id: 'evacuation', name: 'EVACUATION!', desc: 'Fire Alarm hits a slowed enemy: double knockback.' },
    { id: 'paper_cut', name: 'PAPER CUT!', desc: 'AirPods hits an enemy with a Post-it burn: +25% damage.' }
  ];

  // ==================== DAILY CHALLENGE RULES ====================
  const DAILY_RULES = [
    { id: 'rich', name: 'Seed Round', desc: 'Start with +$250, but towers cost +15%.', startBudget: 250, towerCostMult: 1.15 },
    { id: 'fragile', name: 'Glass Espresso', desc: 'Half Espresso HP. Bounties +25%.', livesMult: 0.5, bountyMult: 1.25 },
    { id: 'fast', name: 'Hustle Culture', desc: 'Enemies +12% speed. Abilities recharge 30% faster.', speedMult: 1.12, cdMult: 0.7 },
    { id: 'tanky', name: 'Enterprise Clients', desc: 'Enemies +20% HP. +1 SP every Sprint.', hpMult: 1.2, spPerWave: 1 }
  ];

  // 5 Organic Office Floorplans (world is 16 x 10, smooth splines, cubicle walls, circular & rect high-ground tables!)
  const MAPS = [
    {
      id: 'startup',
      name: 'Startup Loft',
      difficulty: '★☆☆',
      enemyHp: 1.15,
      floorTheme: 'loft',
      desc: 'Organic curved corridor past beanbags & loft standing-desk tables. Cubicle screens guard the flanks.',
      paths: [
        [
          { x: -0.4, y: 2.0 },
          { x: 4.2, y: 1.5 },
          { x: 10.8, y: 1.8 },
          { x: 13.0, y: 3.4 },
          { x: 10.6, y: 4.8 },
          { x: 5.0, y: 4.4 },
          { x: 2.6, y: 6.2 },
          { x: 4.8, y: 8.1 },
          { x: 10.5, y: 7.7 },
          { x: 14.3, y: 7.4 }
        ]
      ],
      platforms: [
        { shape: 'rect', x: 7.2, y: 3.1, w: 2.1, h: 1.15 },
        { shape: 'circle', x: 7.6, y: 6.2, r: 0.95 },
        { shape: 'rect', x: 11.4, y: 6.1, w: 1.5, h: 1.0 }
      ],
      walls: [
        { x1: 4.8, y1: 2.9, x2: 5.8, y2: 3.3, style: 'teal' },
        { x1: 9.2, y1: 5.5, x2: 9.8, y2: 6.7, style: 'slate' },
        { x1: 1.4, y1: 3.6, x2: 3.3, y2: 4.0, style: 'teal' }
      ],
      espresso: { x: 14.4, y: 7.4 },
      props: [
        { type: 'plant', x: 1.2, y: 0.7 },
        { type: 'beanbag', x: 2.4, y: 8.6 },
        { type: 'beanbag', x: 1.3, y: 7.8 },
        { type: 'desk', x: 13.6, y: 1.2, rot: -0.3 },
        { type: 'water', x: 14.7, y: 4.6 },
        { type: 'whiteboard', x: 14.8, y: 2.6, rot: Math.PI / 2 },
        { type: 'plant', x: 13.2, y: 9.1 }
      ]
    },
    {
      id: 'cubicle_farm',
      name: 'Cubicle Labyrinth',
      difficulty: '★★☆',
      enemyHp: 0.9,
      floorTheme: 'carpet',
      desc: 'Dense cubicle bays block ground-level Line-of-Sight! Claim high-ground tables & lob Post-its over partitions.',
      paths: [
        [
          { x: -0.4, y: 1.6 },
          { x: 4.6, y: 1.6 },
          { x: 4.8, y: 5.0 },
          { x: 2.0, y: 5.2 },
          { x: 2.0, y: 8.4 },
          { x: 8.2, y: 8.4 },
          { x: 8.4, y: 2.0 },
          { x: 12.6, y: 2.0 },
          { x: 12.8, y: 6.4 },
          { x: 14.4, y: 6.4 }
        ]
      ],
      platforms: [
        { shape: 'rect', x: 6.5, y: 3.6, w: 1.3, h: 1.5 },
        { shape: 'rect', x: 6.5, y: 6.4, w: 1.3, h: 1.3 },
        { shape: 'rect', x: 10.6, y: 4.4, w: 1.5, h: 1.5 },
        { shape: 'circle', x: 3.4, y: 3.3, r: 0.72 }
      ],
      walls: [
        { x1: 5.7, y1: 1.8, x2: 5.7, y2: 4.6, style: 'beige' },
        { x1: 7.3, y1: 4.8, x2: 7.3, y2: 7.4, style: 'beige' },
        { x1: 9.5, y1: 2.8, x2: 9.5, y2: 6.2, style: 'teal' },
        { x1: 11.7, y1: 3.2, x2: 11.7, y2: 6.8, style: 'teal' },
        { x1: 2.6, y1: 6.8, x2: 5.6, y2: 6.8, style: 'beige' },
        { x1: 1.2, y1: 3.4, x2: 2.5, y2: 3.4, style: 'slate' }
      ],
      espresso: { x: 14.5, y: 6.4 },
      props: [
        { type: 'desk', x: 1.2, y: 0.6, rot: 0 },
        { type: 'printer', x: 10.6, y: 8.6 },
        { type: 'water', x: 14.5, y: 2.2 },
        { type: 'plant', x: 14.6, y: 8.8 },
        { type: 'whiteboard', x: 6.5, y: 0.7, rot: 0 }
      ]
    },
    {
      id: 'atrium',
      name: 'Atrium Rotunda',
      difficulty: '★★☆',
      enemyHp: 1.35,
      floorTheme: 'marble',
      desc: 'A sweeping circular terrazzo atrium! Spiral walkways loop around a massive central Executive Island.',
      paths: [
        [
          { x: -0.4, y: 5.0 },
          { x: 2.2, y: 2.4 },
          { x: 6.2, y: 1.2 },
          { x: 10.6, y: 1.8 },
          { x: 12.6, y: 4.6 },
          { x: 11.4, y: 7.8 },
          { x: 7.4, y: 8.8 },
          { x: 3.8, y: 7.4 },
          { x: 3.4, y: 4.6 },
          { x: 6.2, y: 3.2 },
          { x: 10.2, y: 4.2 },
          { x: 14.3, y: 5.0 }
        ]
      ],
      platforms: [
        { shape: 'circle', x: 7.6, y: 5.6, r: 1.45 },
        { shape: 'circle', x: 1.8, y: 8.2, r: 0.85 },
        { shape: 'circle', x: 13.8, y: 2.0, r: 0.85 }
      ],
      walls: [
        { x1: 5.0, y1: 5.6, x2: 5.6, y2: 7.2, style: 'glass' },
        { x1: 9.6, y1: 5.8, x2: 10.4, y2: 7.0, style: 'glass' },
        { x1: 9.2, y1: 2.4, x2: 10.4, y2: 2.9, style: 'glass' }
      ],
      espresso: { x: 14.5, y: 5.0 },
      props: [
        { type: 'plant', x: 1.4, y: 1.1 },
        { type: 'plant', x: 13.8, y: 8.4 },
        { type: 'beanbag', x: 3.6, y: 1.0 },
        { type: 'water', x: 12.2, y: 9.0 },
        { type: 'desk', x: 14.4, y: 7.6, rot: -0.5 }
      ]
    },
    {
      id: 'openplan',
      name: 'Dual-Wing Merge',
      difficulty: '★★★',
      enemyHp: 0.76,
      floorTheme: 'carpet',
      desc: 'Two organic diagonal wings converge through a cubicle-walled choke point! Balance both lanes.',
      paths: [
        [
          { x: -0.4, y: 1.5 },
          { x: 3.6, y: 1.6 },
          { x: 6.4, y: 3.6 },
          { x: 8.4, y: 5.0 },
          { x: 11.4, y: 4.4 },
          { x: 12.8, y: 2.6 },
          { x: 14.4, y: 4.8 }
        ],
        [
          { x: -0.4, y: 8.5 },
          { x: 3.6, y: 8.4 },
          { x: 6.4, y: 6.4 },
          { x: 8.4, y: 5.0 },
          { x: 11.4, y: 5.6 },
          { x: 12.8, y: 7.4 },
          { x: 14.4, y: 5.2 }
        ]
      ],
      platforms: [
        { shape: 'circle', x: 4.2, y: 5.0, r: 1.05 },
        { shape: 'rect', x: 9.6, y: 2.8, w: 1.6, h: 1.05 },
        { shape: 'rect', x: 9.6, y: 7.2, w: 1.6, h: 1.05 }
      ],
      walls: [
        { x1: 2.0, y1: 3.3, x2: 3.0, y2: 4.1, style: 'teal' },
        { x1: 2.0, y1: 6.7, x2: 3.0, y2: 5.9, style: 'teal' },
        { x1: 7.6, y1: 2.2, x2: 8.4, y2: 3.4, style: 'slate' },
        { x1: 7.6, y1: 7.8, x2: 8.4, y2: 6.6, style: 'slate' }
      ],
      espresso: { x: 14.5, y: 5.0 },
      props: [
        { type: 'desk', x: 1.4, y: 5.0, rot: Math.PI / 2 },
        { type: 'plant', x: 6.5, y: 1.0 },
        { type: 'plant', x: 6.5, y: 9.0 },
        { type: 'whiteboard', x: 13.6, y: 1.0, rot: 0.3 },
        { type: 'printer', x: 13.6, y: 9.0 }
      ]
    },
    {
      id: 'csuite',
      name: 'C-Suite Megaplex',
      difficulty: '★★★',
      enemyHp: 1.22,
      floorTheme: 'marble',
      desc: 'Asymmetrical executive floor with glass boardroom walls, tight cubicles, and dual high-ground conference islands.',
      paths: [
        [
          { x: -0.4, y: 3.2 },
          { x: 2.4, y: 1.8 },
          { x: 5.2, y: 2.4 },
          { x: 4.6, y: 7.8 },
          { x: 8.2, y: 8.4 },
          { x: 8.6, y: 2.2 },
          { x: 12.2, y: 1.8 },
          { x: 11.8, y: 7.6 },
          { x: 14.4, y: 6.2 }
        ]
      ],
      platforms: [
        { shape: 'circle', x: 6.6, y: 5.2, r: 1.0 },
        { shape: 'circle', x: 10.3, y: 4.8, r: 1.0 },
        { shape: 'rect', x: 2.2, y: 5.6, w: 1.4, h: 1.4 }
      ],
      walls: [
        { x1: 3.4, y1: 3.8, x2: 3.4, y2: 6.8, style: 'glass' },
        { x1: 6.5, y1: 2.0, x2: 7.4, y2: 3.5, style: 'slate' },
        { x1: 9.8, y1: 6.5, x2: 10.8, y2: 7.8, style: 'glass' },
        { x1: 13.0, y1: 3.5, x2: 13.0, y2: 5.8, style: 'teal' }
      ],
      espresso: { x: 14.5, y: 6.0 },
      props: [
        { type: 'plant', x: 0.9, y: 0.9 },
        { type: 'beanbag', x: 1.2, y: 8.6 },
        { type: 'desk', x: 14.2, y: 1.6, rot: -0.4 },
        { type: 'water', x: 6.6, y: 0.9 },
        { type: 'plant', x: 14.4, y: 8.8 }
      ]
    },
    {
      id: 'hotdesk',
      name: 'Hot Desk Hub',
      difficulty: '★★★',
      enemyHp: 0.88,
      floorTheme: 'loft',
      desc: 'The Espresso Machine sits in the middle of the floor! Two mirrored lanes close in from opposite corners.',
      paths: [
        [
          { x: -0.4, y: 1.4 },
          { x: 3.2, y: 0.9 },
          { x: 6.4, y: 1.3 },
          { x: 6.6, y: 3.2 },
          { x: 4.2, y: 3.6 },
          { x: 2.0, y: 4.2 },
          { x: 1.6, y: 6.6 },
          { x: 2.6, y: 8.6 },
          { x: 5.4, y: 8.8 },
          { x: 6.4, y: 7.4 },
          { x: 7.4, y: 5.4 }
        ],
        [
          { x: 16.4, y: 8.6 },
          { x: 12.8, y: 9.1 },
          { x: 9.6, y: 8.7 },
          { x: 9.4, y: 6.8 },
          { x: 11.8, y: 6.4 },
          { x: 14.0, y: 5.8 },
          { x: 14.4, y: 3.4 },
          { x: 13.4, y: 1.4 },
          { x: 10.6, y: 1.2 },
          { x: 9.6, y: 2.6 },
          { x: 8.6, y: 4.6 }
        ]
      ],
      platforms: [
        { shape: 'circle', x: 4.9, y: 6.0, r: 0.85 },
        { shape: 'circle', x: 11.1, y: 4.0, r: 0.85 },
        { shape: 'rect', x: 8.0, y: 0.9, w: 1.6, h: 0.9 },
        { shape: 'rect', x: 8.0, y: 9.1, w: 1.6, h: 0.9 }
      ],
      walls: [
        { x1: 3.8, y1: 2.0, x2: 4.8, y2: 2.2, style: 'teal' },
        { x1: 12.2, y1: 8.0, x2: 11.2, y2: 7.8, style: 'teal' }
      ],
      espresso: { x: 8.0, y: 5.0 },
      props: [
        { type: 'plant', x: 0.5, y: 3.0 },
        { type: 'plant', x: 15.5, y: 7.0 },
        { type: 'printer', x: 15.3, y: 0.4 },
        { type: 'desk', x: 0.7, y: 9.4, rot: 0.3 }
      ]
    }
  ];

  // Small deterministic RNG so that wave previews, offers and daily runs repeat exactly
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const THREAT_COST = { intern: 1, spammer: 0.7, ghost: 1.8, lawyer: 3, manager: 2.6, scope: 3, sync: 5, coach: 4, legacy: 12 };
  const BASIC_TYPES = Object.keys(THREAT_COST);
  const THREAT_CAP = { sync: 12, coach: 12, legacy: 10 };
  const FEATURES = [
    { id: 'swarm', types: ['spammer', 'intern'] },
    { id: 'stealth', types: ['ghost'] },
    { id: 'shield', types: ['lawyer'] },
    { id: 'jam', types: ['sync'] },
    { id: 'heal', types: ['coach', 'legacy'] },
    { id: 'armor', types: ['legacy'] },
    { id: 'split', types: ['scope'] },
    { id: 'rush', types: ['manager', 'spammer'] }
  ];

  // Build 50 structured, escalating Sprints with 5 major Bosses (10, 20, 30, 40, 50)
  const WAVES = (function build50Waves() {
    const handCrafted = [
      // Sprints 1–10: Act 1 — Q1 Onboarding & First Boss
      { name: 'Onboarding Rush', groups: [{ type: 'intern', count: 9, interval: 0.85 }] },
      { name: 'Reply-All Panic', groups: [{ type: 'intern', count: 8, interval: 0.72 }, { type: 'spammer', count: 8, interval: 0.42, delay: 1.8 }] },
      { name: 'Middle Management', groups: [{ type: 'manager', count: 3, interval: 1.8 }, { type: 'intern', count: 11, interval: 0.58, delay: 1.4 }] },
      { name: 'Unscheduled Syncs', groups: [{ type: 'sync', count: 3, interval: 2.1 }, { type: 'scope', count: 4, interval: 1.6, delay: 1.8 }] },
      { name: 'STEALTH: Ghost Consultants!', groups: [{ type: 'ghost', count: 7, interval: 1.15 }, { type: 'manager', count: 3, interval: 1.6, delay: 1.5 }] },
      { name: 'NDA SHIELD: Legal Audit', groups: [{ type: 'lawyer', count: 5, interval: 1.65 }, { type: 'spammer', count: 14, interval: 0.34, delay: 2.0 }] },
      { name: 'Agile Transformation', groups: [{ type: 'coach', count: 3, interval: 2.0 }, { type: 'scope', count: 6, interval: 1.25, delay: 1.0 }, { type: 'ghost', count: 6, interval: 1.0, delay: 2.5 }] },
      { name: 'Tech Debt Audit', groups: [{ type: 'legacy', count: 2, interval: 3.0 }, { type: 'sync', count: 4, interval: 1.5, delay: 1.2 }, { type: 'lawyer', count: 4, interval: 1.6, delay: 2.5 }] },
      { name: 'Pre-Board Blitz', groups: [{ type: 'ghost', count: 10, interval: 0.75 }, { type: 'lawyer', count: 5, interval: 1.3, delay: 1.2 }, { type: 'legacy', count: 2, interval: 2.6, delay: 3.0 }] },
      { name: 'BOSS 1: VP OF SYNERGY', boss: true, groups: [{ type: 'boss_vp', count: 1, interval: 1.0 }, { type: 'lawyer', count: 4, interval: 1.7, delay: 2.0 }, { type: 'coach', count: 2, interval: 2.2, delay: 3.0 }] }
    ];

    const themes = [
      'Shadow Contractors', 'Calendar Lockout', 'Monolith Migration', 'All-Hands Ambush',
      'Compliance Crunch', 'Velocity Spike', 'Stakeholder Alignment', 'Budget Freeze',
      'Synergy Overload', 'Executive Escalation', 'Cross-Functional Chaos', 'Quarterly Review',
      'Silent Resignation Wave', 'NDA Wall', 'Scope Avalanche', 'Sprint Zero Redux',
      'KPI Ambush', 'Parking Lot Items', 'Deep Dive Blitz', 'Enterprise Pivot'
    ];

    const list = [...handCrafted];

    for (let w = 11; w <= 50; w++) {
      const act = Math.ceil(w / 10); // 2, 3, 4, 5
      const pos = ((w - 1) % 10) + 1; // 1..10

      if (w === 20) {
        list.push({
          name: 'BOSS 2: MANDATORY RTO MANDATE', boss: true,
          groups: [
            { type: 'boss_rto', count: 1, interval: 1.0 },
            { type: 'legacy', count: 3, interval: 2.6, delay: 2.2 },
            { type: 'lawyer', count: 5, interval: 1.5, delay: 2.8 },
            { type: 'coach', count: 3, interval: 2.0, delay: 3.2 }
          ]
        });
        continue;
      }
      if (w === 30) {
        list.push({
          name: 'BOSS 3: REORG CONSULTANT HYDRA', boss: true,
          groups: [
            { type: 'boss_reorg', count: 1, interval: 1.0 },
            { type: 'ghost', count: 14, interval: 0.6, delay: 1.8 },
            { type: 'sync', count: 6, interval: 1.3, delay: 2.5 },
            { type: 'coach', count: 4, interval: 1.8, delay: 3.0 }
          ]
        });
        continue;
      }
      if (w === 40) {
        list.push({
          name: 'BOSS 4: AI HYPE SINGULARITY', boss: true,
          groups: [
            { type: 'boss_ai', count: 1, interval: 1.0 },
            { type: 'lawyer', count: 7, interval: 1.2, delay: 1.8 },
            { type: 'legacy', count: 3, interval: 2.6, delay: 2.5 },
            { type: 'ghost', count: 14, interval: 0.5, delay: 3.5 }
          ]
        });
        continue;
      }
      if (w === 50) {
        list.push({
          name: 'FINAL BOSS: PRIVATE EQUITY TAKEOVER', boss: true,
          groups: [
            { type: 'boss_pe', count: 1, interval: 1.0 },
            { type: 'boss_vp', count: 1, interval: 1.0, delay: 5.5 },
            { type: 'legacy', count: 7, interval: 1.9, delay: 2.2 },
            { type: 'lawyer', count: 10, interval: 1.0, delay: 3.0 },
            { type: 'ghost', count: 16, interval: 0.45, delay: 4.0 }
          ]
        });
        continue;
      }

      const groups = [];
      const baseN = act * 2;
      if (pos === 5) {
        // Mid-Act Mini-Boss / Rush
        if (w >= 25) {
          groups.push({ type: w >= 35 ? 'boss_rto' : 'boss_vp', count: 1, interval: 1.0 });
        }
        groups.push({ type: 'scope', count: 8 + baseN, interval: 0.72, delay: 1.2 });
        groups.push({ type: 'manager', count: 5 + act * 2, interval: 0.9, delay: 2.0 });
        groups.push({ type: 'ghost', count: 8 + act * 2, interval: 0.55, delay: 3.2 });
      } else {
        // Seeded threat-budget mix: one featured threat plus two support threats
        const r = makeRng(w * 7919 + 13);
        const budget = (40 + w * 3.2) * (0.92 + r() * 0.16);
        const feature = FEATURES[(w * 3 + Math.floor(r() * 3)) % FEATURES.length];
        const support = BASIC_TYPES.filter((t) => !feature.types.includes(t));
        const s1 = support.splice(Math.floor(r() * support.length), 1)[0];
        const s2 = support.splice(Math.floor(r() * support.length), 1)[0];
        const alloc = [];
        feature.types.forEach((t) => alloc.push([t, 0.5 / feature.types.length]));
        alloc.push([s1, 0.25], [s2, 0.25]);
        alloc.forEach(([type, share], idx) => {
          const count = Math.min(THREAT_CAP[type] || 99, Math.max(1, Math.round((budget * share) / THREAT_COST[type])));
          const dur = 8 + r() * 6;
          groups.push({ type, count, interval: Math.max(0.16, dur / count), delay: idx * 1.4 });
        });
      }

      list.push({
        name: themes[(w - 11) % themes.length],
        groups
      });
    }
    return list;
  })();

  const SLACK_QUIPS = [
    'Tactical Tip: Cubicle walls block ground-level fire! Use High Ground tables or Post-it Mortars to shoot over them!',
    'Warning: Ghost Consultants are invisible until revealed by IT Firewall radar or Post-it splash!',
    'Warning: Compliance Lawyers carry NDA Shields that block heavy sniper burst hits!',
    'Watch out! Quick 15-Min Syncs jam your nearest tower (-45% fire rate)!',
    'Duplicate towers cost +12% more each, and every tower on the floor adds +6% to new hires. Upgrade instead of spamming!',
    'Pro Tip: Budget Auditors cut a share of max HP. Point them at the biggest threats!',
    'Pro Tip: Laser Printers pierce the whole line. Aim them down long straight corridors!',
    'Pro Tip: Post-it Marks boost Rubber Duck & HR Laser damage by +30%!',
    'Pro Tip: IT Firewalls deal massive BSOD crits to slowed enemies!',
    'Kevin from Sales just sent a "Quick Sync" with 47 attendees.',
    'HR Reminder: The espresso machine is a load-bearing morale asset.'
  ];

  function generateEndlessWave(waveNum) {
    const over = waveNum - 50;
    const isBoss = waveNum % 5 === 0;
    const groups = [];
    if (isBoss) {
      groups.push({ type: over % 10 === 0 ? 'boss_pe' : 'boss_ai', count: 1 + Math.floor(over / 10), interval: 4.0 });
    }
    groups.push({ type: 'legacy', count: 8 + over * 2, interval: 1.0 });
    groups.push({ type: 'lawyer', count: 12 + over * 2, interval: 0.65, delay: 1.2 });
    groups.push({ type: 'ghost', count: 18 + over * 3, interval: 0.35, delay: 2.0 });
    groups.push({ type: 'sync', count: 8 + over, interval: 0.9, delay: 2.6 });
    return {
      name: isBoss ? `OVERTIME BOSS — SPRINT ${waveNum}` : `Overtime Sprint ${waveNum}`,
      boss: isBoss,
      groups
    };
  }

  // Two offers per Sprint: [safe, risky]. Sprints 1-2 and boss Sprints have no offers.
  function getWaveOffers(waveNum, seedBase) {
    const def = waveNum <= WAVES.length ? WAVES[waveNum - 1] : generateEndlessWave(waveNum);
    if (waveNum < 3 || def.boss) return null;
    const r = makeRng((seedBase || 1) * 31 + waveNum * 977);
    const safe = Object.values(MODIFIERS).filter((m) => m.kind === 'safe');
    const risky = Object.values(MODIFIERS).filter((m) => m.kind === 'risky');
    const themed = THEME_RULES[def.name];
    const safePick = safe[Math.floor(r() * safe.length)];
    const riskyPick = themed ? MODIFIERS[themed] : risky[Math.floor(r() * risky.length)];
    return [safePick, riskyPick];
  }

  return {
    BALANCE,
    DIFFICULTIES,
    TOWERS,
    ENEMIES,
    TECH_TREE,
    MAPS,
    WAVES,
    SLACK_QUIPS,
    MODIFIERS,
    THEME_RULES,
    PERKS,
    COMBOS,
    DAILY_RULES,
    makeRng,
    getWaveOffers,
    generateEndlessWave
  };
})();
