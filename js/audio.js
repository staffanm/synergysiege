window.TD = window.TD || {};

window.TD.Audio = (function () {
  let ctx = null;
  let sfxEnabled = true;
  let musicEnabled = false;
  let musicTimer = null;
  let step = 0;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, type, dur, vol, slideTo) {
    if (!sfxEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(vol || 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function playNoise(dur, vol, filterFreq) {
    if (!sfxEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 1200, now);

    const gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  const sfx = {
    pop() {
      const f = 520 + Math.random() * 110;
      playTone(f, 'triangle', 0.065, 0.07, f * 0.45);
    },
    paper() {
      playNoise(0.07, 0.06, 2400);
      playTone(320 + Math.random() * 60, 'sine', 0.05, 0.04, 180);
    },
    zap() {
      const f = 780 + Math.random() * 220;
      playTone(f, 'sawtooth', 0.09, 0.055, 190);
    },
    quack() {
      // Comedic rubber duck sniper chirp!
      const f = 620 + Math.random() * 90;
      playTone(f, 'sawtooth', 0.09, 0.065, f * 0.62);
      setTimeout(() => playTone(f * 0.72, 'triangle', 0.07, 0.05, f * 0.48), 35);
    },
    laser() {
      playTone(260, 'sawtooth', 0.14, 0.05, 120);
      playTone(520, 'sine', 0.12, 0.04, 240);
    },
    build() {
      playTone(190, 'triangle', 0.08, 0.12, 340);
      setTimeout(() => playTone(380, 'sine', 0.09, 0.1, 520), 45);
    },
    cash() {
      playTone(880, 'sine', 0.08, 0.08, 920);
      setTimeout(() => playTone(1320, 'sine', 0.12, 0.08, 1360), 55);
    },
    tech() {
      [440, 554, 659, 880].forEach((n, i) => {
        setTimeout(() => playTone(n, 'triangle', 0.18, 0.09), i * 55);
      });
    },
    wave() {
      playTone(392, 'triangle', 0.14, 0.09);
      setTimeout(() => playTone(523.25, 'triangle', 0.22, 0.1), 110);
    },
    boss() {
      playTone(110, 'sawtooth', 0.45, 0.13, 82);
      setTimeout(() => playTone(98, 'sawtooth', 0.55, 0.14, 65), 220);
    },
    leak() {
      playTone(240, 'sawtooth', 0.2, 0.12, 95);
    },
    stamp() {
      playNoise(0.12, 0.16, 400);
      playTone(150, 'square', 0.16, 0.1, 60);
    },
    coffee() {
      [330, 440, 554, 659, 880].forEach((n, i) => {
        setTimeout(() => playTone(n, 'sine', 0.12, 0.07), i * 40);
      });
    },
    alarm() {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          playTone(880, 'square', 0.12, 0.08, 660);
        }, i * 160);
      }
    },
    kill() {
      playTone(300 + Math.random() * 80, 'sine', 0.05, 0.04, 520);
    }
  };

  // Dynamic 90s Telephone Hold Muzak — varies every Sprint + Ominous Boss Overtones!
  let phoneBus = null;
  let currentWave = 1;
  let isBossWave = false;
  let currentTempoMs = 235;

  function getPhoneBus(c) {
    if (phoneBus && phoneBus.context === c) return phoneBus;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    lp.Q.value = 1.45;
    const gain = c.createGain();
    gain.gain.value = 0.92;
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(c.destination);
    phoneBus = hp;
    return phoneBus;
  }

  // 4 Distinct Hold-Music "Departments" (chords, bass, lead melodies)
  const DEPARTMENTS = [
    {
      // 0: Sales Dept Bossa (Fmaj7 -> Dm7 -> Gm7 -> C9)
      chords: [
        [349.23, 440.0, 523.25, 659.25],
        [293.66, 349.23, 440.0, 523.25],
        [392.0, 466.16, 587.33, 698.46],
        [329.63, 466.16, 523.25, 587.33]
      ],
      bass: [
        174.61, 0, 0, 261.63, 174.61, 0, 261.63, 0,
        146.83, 0, 0, 220.0, 146.83, 0, 220.0, 0,
        196.0, 0, 0, 293.66, 196.0, 0, 293.66, 0,
        130.81, 0, 0, 196.0, 130.81, 0, 196.0, 0
      ],
      lead: [
        659.25, 0, 587.33, 523.25, 0, 440.0, 523.25, 0,
        587.33, 0, 523.25, 440.0, 0, 349.23, 440.0, 0,
        587.33, 698.46, 0, 659.25, 587.33, 0, 466.16, 0,
        523.25, 0, 587.33, 659.25, 0, 523.25, 0, 0
      ],
      clave: [1, 0, 0, 1, 0, 0, 1, 0],
      leadWave: 'triangle'
    },
    {
      // 1: IT Support Cisco-Style Arpeggio (Cmaj7 -> Am7 -> Dm9 -> G13)
      chords: [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [293.66, 349.23, 440.0, 523.25],
        [246.94, 329.63, 392.0, 440.0]
      ],
      bass: [
        130.81, 0, 196.0, 0, 130.81, 0, 196.0, 164.81,
        110.0, 0, 164.81, 0, 110.0, 0, 164.81, 130.81,
        146.83, 0, 220.0, 0, 146.83, 0, 220.0, 174.61,
        196.0, 0, 146.83, 0, 196.0, 0, 246.94, 0
      ],
      lead: [
        523.25, 659.25, 783.99, 0, 659.25, 493.88, 523.25, 0,
        440.0, 523.25, 659.25, 0, 523.25, 392.0, 440.0, 0,
        587.33, 698.46, 880.0, 0, 698.46, 523.25, 587.33, 0,
        783.99, 0, 659.25, 587.33, 493.88, 0, 392.0, 0
      ],
      clave: [1, 0, 1, 0, 0, 1, 0, 1],
      leadWave: 'sine'
    },
    {
      // 2: HR Wellness Spa Lounge (Ebmaj7 -> Cm7 -> Fm7 -> Bb9)
      chords: [
        [311.13, 392.0, 466.16, 587.33],
        [261.63, 311.13, 392.0, 466.16],
        [349.23, 415.3, 523.25, 622.25],
        [293.66, 415.3, 466.16, 523.25]
      ],
      bass: [
        155.56, 0, 0, 233.08, 0, 155.56, 233.08, 0,
        130.81, 0, 0, 196.0, 0, 130.81, 196.0, 0,
        174.61, 0, 0, 261.63, 0, 174.61, 261.63, 0,
        116.54, 0, 0, 174.61, 0, 116.54, 174.61, 0
      ],
      lead: [
        587.33, 0, 466.16, 0, 392.0, 466.16, 587.33, 622.25,
        466.16, 0, 392.0, 0, 311.13, 392.0, 466.16, 0,
        622.25, 0, 523.25, 466.16, 415.3, 0, 523.25, 0,
        466.16, 0, 523.25, 587.33, 0, 466.16, 0, 0
      ],
      clave: [1, 0, 0, 0, 1, 0, 1, 0],
      leadWave: 'triangle'
    },
    {
      // 3: Accounting Elevator Funk (Gmaj7 -> Em7 -> Am7 -> D9)
      chords: [
        [392.0, 493.88, 587.33, 739.99],
        [329.63, 392.0, 493.88, 587.33],
        [440.0, 523.25, 659.25, 783.99],
        [369.99, 523.25, 587.33, 659.25]
      ],
      bass: [
        196.0, 0, 196.0, 293.66, 0, 246.94, 196.0, 0,
        164.81, 0, 164.81, 246.94, 0, 196.0, 164.81, 0,
        220.0, 0, 220.0, 329.63, 0, 261.63, 220.0, 0,
        146.83, 0, 146.83, 220.0, 0, 185.0, 146.83, 0
      ],
      lead: [
        739.99, 659.25, 587.33, 0, 493.88, 587.33, 0, 659.25,
        587.33, 0, 493.88, 392.0, 0, 493.88, 587.33, 0,
        659.25, 783.99, 0, 739.99, 659.25, 523.25, 659.25, 0,
        587.33, 0, 659.25, 739.99, 0, 587.33, 0, 0
      ],
      clave: [1, 0, 0, 1, 0, 1, 0, 0],
      leadWave: 'sine'
    }
  ];

  // OMINOUS BOSS HOLD MUZAK (D Phrygian / Tritone Executive Dread on Hold!)
  const BOSS_TRACK = {
    chords: [
      [293.66, 349.23, 440.0, 554.37],  // Dm(maj7) ominous
      [233.08, 293.66, 349.23, 415.3],  // Bbm / tritone tension
      [392.0, 466.16, 554.37, 659.25],  // Gdim7
      [220.0, 277.18, 329.63, 466.16]   // A7b9 dread resolve
    ],
    bass: [
      146.83, 0, 146.83, 0, 155.56, 0, 146.83, 0,
      116.54, 0, 116.54, 0, 130.81, 0, 116.54, 0,
      196.0, 0, 185.0, 0, 174.61, 0, 155.56, 0,
      110.0, 0, 110.0, 116.54, 110.0, 0, 103.83, 0
    ],
    lead: [
      587.33, 0, 622.25, 587.33, 0, 554.37, 440.0, 0,
      466.16, 0, 440.0, 415.3, 0, 349.23, 0, 0,
      554.37, 0, 587.33, 659.25, 0, 622.25, 554.37, 0,
      440.0, 466.16, 440.0, 0, 415.3, 0, 329.63, 0
    ],
    clave: [1, 0, 1, 0, 1, 0, 0, 1]
  };

  function restartMusicTimer() {
    if (!musicEnabled) return;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = setInterval(musicTick, currentTempoMs);
  }

  function musicTick() {
    if (!musicEnabled) return;
    const c = ensureCtx();
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    const bus = getPhoneBus(c);

    const barStep = step % 8;
    const chordIdx = Math.floor((step % 32) / 8);

    const track = isBossWave ? BOSS_TRACK : DEPARTMENTS[(currentWave - 1) % DEPARTMENTS.length];
    // Subtle key transposition per sprint for continuous freshness!
    const semiShift = isBossWave ? 0 : ((Math.floor((currentWave - 1) / 4) % 5) - 2);
    const pitchMult = Math.pow(2, semiShift / 12);

    // 0. Ominous Boss Sub-Drone & Low Timpani Pulse (bypasses highpass slightly for dread!)
    if (isBossWave && barStep === 0) {
      const droneFreq = (track.bass[chordIdx * 8] || 110) * 0.5;
      const drone = c.createOscillator();
      const dFilt = c.createBiquadFilter();
      const dg = c.createGain();
      drone.type = 'sawtooth';
      drone.frequency.setValueAtTime(droneFreq, now);
      dFilt.type = 'lowpass';
      dFilt.frequency.setValueAtTime(240, now);
      dg.gain.setValueAtTime(0.085, now);
      dg.gain.exponentialRampToValueAtTime(0.004, now + 1.45);
      drone.connect(dFilt);
      dFilt.connect(dg);
      dg.connect(c.destination);
      drone.start(now);
      drone.stop(now + 1.5);
    }

    // 1. Bossa / Ominous Bass
    const bFreq = track.bass[step % 32] * pitchMult;
    if (bFreq > 0) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = isBossWave ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(bFreq, now);
      g.gain.setValueAtTime(isBossWave ? 0.045 : 0.065, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.34);
    }

    // 2. Electric-Piano / Rhodes comping (or tense staccato boss chords)
    if (barStep === 0 || barStep === 3 || barStep === 6) {
      const ch = track.chords[chordIdx];
      ch.forEach((f) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = isBossWave ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f * pitchMult, now);
        g.gain.setValueAtTime(isBossWave ? 0.026 : 0.022, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + (isBossWave ? 0.28 : 0.42));
        osc.connect(g);
        g.connect(bus);
        osc.start(now);
        osc.stop(now + 0.45);
      });
    }

    // 3. Lead Melody with Vibrato (flute/vibraphone normally, eerie detuned synth on Boss!)
    const leadFreq = track.lead[step % 32] * pitchMult;
    if (leadFreq > 0) {
      const osc = c.createOscillator();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      const g = c.createGain();

      osc.type = isBossWave ? 'sawtooth' : (track.leadWave || 'triangle');
      osc.frequency.setValueAtTime(leadFreq, now);

      lfo.frequency.setValueAtTime(isBossWave ? 6.8 : 5.2, now);
      lfoGain.gain.setValueAtTime(isBossWave ? 7.5 : 4.2, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isBossWave ? 0.036 : 0.046, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.39);
      lfo.stop(now + 0.39);
    }

    // 4. Bossa Clave / Rimshot + Brushed Shaker
    if (track.clave[barStep]) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isBossWave ? 1150 : 1650, now);
      osc.frequency.exponentialRampToValueAtTime(isBossWave ? 520 : 980, now + 0.028);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.038);
    }

    // Soft shaker
    const bufSize = Math.floor(c.sampleRate * 0.032);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(isBossWave ? 1900 : 2600, now);
    const sg = c.createGain();
    sg.gain.setValueAtTime(barStep % 2 === 0 ? 0.013 : 0.007, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    src.connect(flt);
    flt.connect(sg);
    sg.connect(bus);
    src.start(now);
    src.stop(now + 0.036);

    // 5. Hold Chime (cheerful ding-dong normally, ominous tritone escalation chime on Boss!)
    if (step === 62 || step === 63) {
      const chimeFreq = isBossWave
        ? (step === 62 ? 622.25 : 440.0) // Tritone dread!
        : (step === 62 ? 880.0 : 659.25); // Classic elevator ding-dong!
      const chime = c.createOscillator();
      const dg = c.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(chimeFreq, now);
      dg.gain.setValueAtTime(0.048, now);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      chime.connect(dg);
      dg.connect(bus);
      chime.start(now);
      chime.stop(now + 0.38);
    }

    step = (step + 1) % 64;
  }

  return {
    play(name) {
      if (sfx[name]) sfx[name]();
    },
    setWaveContext(waveNum, boss) {
      currentWave = Math.max(1, waveNum || 1);
      isBossWave = !!boss;
      // Gently tighten tempo across 50 sprints (and tense pace on bosses)
      const targetMs = isBossWave
        ? 200
        : Math.max(185, 245 - Math.floor(currentWave * 1.1));
      if (Math.abs(targetMs - currentTempoMs) >= 4) {
        currentTempoMs = targetMs;
        restartMusicTimer();
      }
    },
    toggleSfx() {
      sfxEnabled = !sfxEnabled;
      return sfxEnabled;
    },
    toggleMusic() {
      musicEnabled = !musicEnabled;
      if (musicEnabled) {
        ensureCtx();
        restartMusicTimer();
      } else if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
      return musicEnabled;
    },
    isSfxOn: () => sfxEnabled,
    isMusicOn: () => musicEnabled
  };
})();
