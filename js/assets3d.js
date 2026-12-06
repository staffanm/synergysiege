window.TD = window.TD || {};

window.TD.Assets3D = (function () {
  let texCache = null;

  function makeCanvasTex(w, h, drawFn, repeatX, repeatY) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    if (repeatX || repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    tex.anisotropy = 4;
    return tex;
  }

  function getTextures() {
    if (texCache) return texCache;

    const carpet = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#253145';
      ctx.fillRect(0, 0, w, h);
      // Tile quadrant subtle variation
      ctx.fillStyle = '#29374d';
      ctx.fillRect(0, 0, w / 2, h / 2);
      ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
      // Woven fiber speckle
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.strokeStyle = 'rgba(10,16,28,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();
    }, 8, 5);

    const loftWood = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3b332d';
      ctx.fillRect(0, 0, w, h);
      const planks = 6;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#443a33' : '#39302a';
        ctx.fillRect(0, i * ph, w, ph - 1);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.moveTo(0, i * ph); ctx.lineTo(w, i * ph); ctx.stroke();
        // Grain lines
        ctx.strokeStyle = 'rgba(255,220,180,0.04)';
        for (let g = 0; g < 6; g++) {
          ctx.beginPath();
          ctx.moveTo(0, i * ph + g * 7);
          ctx.lineTo(w, i * ph + g * 7 + (Math.random() - 0.5) * 4);
          ctx.stroke();
        }
      }
    }, 6, 4);

    const marble = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#333f52';
      ctx.fillRect(2, 2, w / 2 - 4, h / 2 - 4);
      ctx.fillRect(w / 2 + 2, h / 2 + 2, w / 2 - 4, h / 2 - 4);
      // Terrazzo flecks
      const cols = ['#64748b', '#94a3b8', '#f5b942', '#38bdf8', '#1e293b'];
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }, 7, 5);

    const wood = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#8b623f';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(60,32,12,0.12)' : 'rgba(255,215,165,0.08)';
        ctx.fillRect(0, i * 6.4, w, 3);
      }
    }, 1, 1);

    function makeFabric(baseHex, stripeHex) {
      return makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = stripeHex;
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
        for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
      }, 2, 1);
    }

    const fabricTeal = makeFabric('#335c67', 'rgba(255,255,255,0.06)');
    const fabricBeige = makeFabric('#8d8274', 'rgba(0,0,0,0.07)');
    const fabricSlate = makeFabric('#475569', 'rgba(255,255,255,0.05)');

    const whiteboard = makeCanvasTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(20, 95); ctx.lineTo(75, 55); ctx.lineTo(130, 82); ctx.lineTo(195, 32); ctx.lineTo(235, 22);
      ctx.stroke();
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(24, 18, 68, 10);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(24, 34, 44, 8);
    });

    const codeScreen = makeCanvasTex(128, 96, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#38bdf8', '#a78bfa', '#34d399', '#facc15', '#f87171'];
      for (let y = 10; y < h - 10; y += 9) {
        ctx.fillStyle = colors[(y / 9) % colors.length | 0];
        ctx.fillRect(10 + (y % 3) * 8, y, 25 + ((y * 17) % 60), 4);
      }
    });

    const skyline = makeCanvasTex(512, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#1e3a5f');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Distant skyscrapers with warm lit office windows
      for (let x = 0; x < w; x += 26) {
        const bh = 30 + ((x * 37) % 72);
        const bw = 20 + ((x * 13) % 14);
        ctx.fillStyle = '#0b1322';
        ctx.fillRect(x, h - bh, bw, bh);
        for (let wy = h - bh + 6; wy < h - 6; wy += 9) {
          for (let wx = x + 3; wx < x + bw - 5; wx += 6) {
            if ((wx * 7 + wy * 3) % 5 !== 0) {
              ctx.fillStyle = (wx + wy) % 4 === 0 ? '#fde68a' : '#7dd3fc';
              ctx.globalAlpha = 0.7;
              ctx.fillRect(wx, wy, 3, 4);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
      // Subtle glass reflection diagonal streak
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, h); ctx.lineTo(140, 0); ctx.lineTo(190, 0); ctx.lineTo(50, h);
      ctx.fill();
    });

    texCache = { carpet, loftWood, marble, wood, fabricTeal, fabricBeige, fabricSlate, whiteboard, codeScreen, skyline };
    return texCache;
  }

  // Seamless continuous 3D curved ribbon mesh along any spline!
  function buildPathRibbon(pts, width, y, mat, gxToWx, gyToWz) {
    const positions = [];
    const normals = [];
    const indices = [];
    const half = width / 2;

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx;

      const lx = gxToWx(pts[i].x + nx * half);
      const lz = gyToWz(pts[i].y + ny * half);
      const rx = gxToWx(pts[i].x - nx * half);
      const rz = gyToWz(pts[i].y - ny * half);

      positions.push(lx, y, lz, rx, y, rz);
      normals.push(0, 1, 0, 0, 1, 0);

      if (i < pts.length - 1) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // ==================== CUBICLE WALL BUILDER ====================
  function buildCubicleWall(wall, gxToWx, gyToWz) {
    const tex = getTextures();
    const g = new THREE.Group();
    const x1 = gxToWx(wall.x1), z1 = gyToWz(wall.y1);
    const x2 = gxToWx(wall.x2), z2 = gyToWz(wall.y2);
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(z2 - z1, x2 - x1);

    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = -ang;

    const frameMat = new window.TD.Cel.Material({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
    const h = 0.78;
    const thick = 0.11;

    if (wall.style === 'glass') {
      // Modern Executive Frosted Glass Partition
      const glassMat = new window.TD.Cel.Material({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.42,
        roughness: 0.12,
        metalness: 0.2
      });
      const pane = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.06), glassMat);
      pane.position.y = h / 2 + 0.06;
      g.add(pane);
      const baseRail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.09, 0.1), frameMat);
      baseRail.position.y = 0.045; baseRail.castShadow = true;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.05, 0.09), frameMat);
      topRail.position.y = h + 0.07;
      g.add(baseRail, topRail);
    } else {
      // Classic Fabric Acoustic Cubicle Divider + Frosted Topper + Sticky Notes!
      const fabMap = wall.style === 'teal' ? tex.fabricTeal : wall.style === 'beige' ? tex.fabricBeige : tex.fabricSlate;
      const panelMat = new window.TD.Cel.Material({ map: fabMap, roughness: 0.9 });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 0.62, thick), panelMat);
      panel.position.y = 0.34;
      panel.castShadow = true;
      panel.receiveShadow = true;
      g.add(panel);

      // Frosted glass privacy topper
      const glassTop = new THREE.Mesh(
        new THREE.BoxGeometry(len - 0.06, 0.2, 0.04),
        new window.TD.Cel.Material({ color: 0xe0f2fe, transparent: true, opacity: 0.36, roughness: 0.15 })
      );
      glassTop.position.y = 0.75;
      g.add(glassTop);

      // Brushed metal top/bottom rails & end posts
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.04, thick + 0.02), frameMat);
      midRail.position.y = 0.65;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.035, 0.07), frameMat);
      topRail.position.y = 0.86;
      g.add(midRail, topRail);

      // Tiny colorful sticky notes on the cubicle wall!
      const noteCols = [0xfef08a, 0xf9a8d4, 0x67e8f9, 0xbef264];
      const count = Math.max(2, Math.floor(len * 1.4));
      for (let i = 0; i < count; i++) {
        const note = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.11, 0.01),
          new THREE.MeshBasicMaterial({ color: noteCols[i % noteCols.length] })
        );
        const side = i % 2 === 0 ? 1 : -1;
        note.position.set((i / count - 0.45) * (len * 0.8), 0.42 + (i % 3) * 0.06, side * (thick / 2 + 0.008));
        note.rotation.z = (Math.random() - 0.5) * 0.25;
        g.add(note);
      }
    }

    // End aluminum posts
    const postGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.88, 10);
    const p1 = new THREE.Mesh(postGeo, frameMat); p1.position.set(-len / 2, 0.44, 0); p1.castShadow = true;
    const p2 = new THREE.Mesh(postGeo, frameMat); p2.position.set(len / 2, 0.44, 0); p2.castShadow = true;
    g.add(p1, p2);

    return g;
  }

  // ==================== HIGH GROUND PLATFORM BUILDER ====================
  function buildPlatform(plat, highY, gxToWx, gyToWz) {
    const tex = getTextures();
    const g = new THREE.Group();
    g.position.set(gxToWx(plat.x), 0, gyToWz(plat.y));

    const topMat = new window.TD.Cel.Material({ map: tex.wood, roughness: 0.45, metalness: 0.1 });
    const legMat = new window.TD.Cel.Material({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const goldMat = new window.TD.Cel.Material({ color: 0xf5b942, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.3 });

    let hitMesh;
    if (plat.shape === 'circle') {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(plat.r, plat.r * 0.98, 0.12, 32), topMat);
      top.position.y = highY - 0.06;
      top.castShadow = true; top.receiveShadow = true;
      hitMesh = top;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(plat.r, 0.035, 10, 36), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = highY - 0.02;

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(plat.r * 0.32, plat.r * 0.48, highY - 0.12, 16), legMat);
      ped.position.y = (highY - 0.12) / 2;
      ped.castShadow = true;
      g.add(top, rim, ped);
    } else {
      const top = new THREE.Mesh(new THREE.BoxGeometry(plat.w, 0.12, plat.h), topMat);
      top.position.y = highY - 0.06;
      top.castShadow = true; top.receiveShadow = true;
      hitMesh = top;

      const rim = new THREE.Mesh(new THREE.BoxGeometry(plat.w + 0.06, 0.05, plat.h + 0.06), goldMat);
      rim.position.y = highY - 0.11;

      const legGeo = new THREE.CylinderGeometry(0.055, 0.055, highY - 0.12, 10);
      const dx = plat.w / 2 - 0.15, dz = plat.h / 2 - 0.15;
      [[-dx, -dz], [dx, -dz], [-dx, dz], [dx, dz]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, (highY - 0.12) / 2, lz);
        leg.castShadow = true;
        g.add(leg);
      });
      g.add(top, rim);
    }

    return { group: g, hitMesh };
  }

  // ==================== HIGH-DETAIL OFFICE PROPS ====================
  function buildPropMesh(pr, gxToWx, gyToWz) {
    const tex = getTextures();
    const g = new THREE.Group();
    g.position.set(gxToWx(pr.x), 0, gyToWz(pr.y));
    if (pr.rot) g.rotation.y = pr.rot;

    if (pr.type === 'desk') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.56), new window.TD.Cel.Material({ map: tex.wood, roughness: 0.5 }));
      top.position.y = 0.44; top.castShadow = true; top.receiveShadow = true;
      const legMat = new window.TD.Cel.Material({ color: 0x334155, metalness: 0.6 });
      const legGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.44, 8);
      [[-0.4, -0.22], [0.4, -0.22], [-0.4, 0.22], [0.4, 0.22]].forEach(([lx, lz]) => {
        const l = new THREE.Mesh(legGeo, legMat); l.position.set(lx, 0.22, lz); g.add(l);
      });
      // Ultrawide monitor + keyboard + office chair
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.04), new window.TD.Cel.Material({ color: 0x0f172a, roughness: 0.3 }));
      mon.position.set(0, 0.66, -0.1); mon.castShadow = true;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), new THREE.MeshBasicMaterial({ map: tex.codeScreen }));
      scr.position.set(0, 0.66, -0.078);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.06), legMat);
      stand.position.set(0, 0.51, -0.1);
      const chair = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), new window.TD.Cel.Material({ color: 0x1e293b }));
      chair.position.set(0, 0.26, 0.34);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.06), new window.TD.Cel.Material({ color: 0x1e293b }));
      back.position.set(0, 0.45, 0.48);
      g.add(top, mon, scr, stand, chair, back);
    } else if (pr.type === 'plant') {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.36, 16), new window.TD.Cel.Material({ color: 0xb45309, roughness: 0.7 }));
      pot.position.y = 0.18; pot.castShadow = true;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 14), new window.TD.Cel.Material({ color: 0x291c14 }));
      soil.position.y = 0.35;
      g.add(pot, soil);
      const leafMat = new window.TD.Cel.Material({ color: 0x15803d, roughness: 0.45, side: THREE.DoubleSide });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), leafMat);
        leaf.scale.set(0.55, 1.5, 0.18);
        leaf.position.set(Math.cos(a) * 0.17, 0.54 + (i % 2) * 0.1, Math.sin(a) * 0.17);
        leaf.rotation.y = -a;
        leaf.rotation.z = -0.5;
        leaf.castShadow = true;
        g.add(leaf);
      }
    } else if (pr.type === 'beanbag') {
      const bb = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 12),
        new window.TD.Cel.Material({ color: pr.x < 2 ? 0xe11d48 : 0x0ea5e9, roughness: 0.85 })
      );
      bb.scale.set(1.15, 0.62, 1.05);
      bb.position.y = 0.19; bb.castShadow = true; bb.receiveShadow = true;
      g.add(bb);
    } else if (pr.type === 'water') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.38), new window.TD.Cel.Material({ color: 0xf1f5f9, roughness: 0.3 }));
      body.position.y = 0.31; body.castShadow = true;
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 16), new window.TD.Cel.Material({ color: 0x38bdf8, transparent: true, opacity: 0.68, roughness: 0.1 }));
      jug.position.y = 0.8; jug.castShadow = true;
      g.add(body, jug);
    } else if (pr.type === 'printer') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 0.48), new window.TD.Cel.Material({ color: 0xcbd5e1, roughness: 0.45 }));
      base.position.y = 0.28; base.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.44), new window.TD.Cel.Material({ color: 0x334155 }));
      lid.position.y = 0.6;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.2), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
      tray.position.set(0.28, 0.42, 0);
      g.add(base, lid, tray);
    } else if (pr.type === 'whiteboard') {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.05), new window.TD.Cel.Material({ map: tex.whiteboard, roughness: 0.25 }));
      board.position.y = 0.65; board.castShadow = true;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.06, 0.1), new window.TD.Cel.Material({ color: 0x64748b, metalness: 0.6 }));
      frame.position.y = 0.34;
      const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65), frame.material); l1.position.set(-0.42, 0.32, 0);
      const l2 = l1.clone(); l2.position.x = 0.42;
      g.add(board, frame, l1, l2);
    }
    return g;
  }

  // ==================== HIGH-DETAIL ESPRESSO MACHINE ====================
  function buildEspressoMesh() {
    const tex = getTextures();
    const g = new THREE.Group();

    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.46, 0.96), new window.TD.Cel.Material({ map: tex.wood, roughness: 0.45 }));
    counter.position.y = 0.23; counter.castShadow = true; counter.receiveShadow = true;
    const marbleTop = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.07, 1.02), new window.TD.Cel.Material({ color: 0xf1f5f9, roughness: 0.2, metalness: 0.1 }));
    marbleTop.position.y = 0.48; marbleTop.castShadow = true;

    const chrome = new window.TD.Cel.Material({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.15 });
    const brass = new window.TD.Cel.Material({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.54), chrome);
    chassis.position.y = 0.78; chassis.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.56), brass);
    trim.position.y = 1.04;

    // Brass eagle/boiler dome + pressure gauges
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    dome.position.y = 1.08; dome.castShadow = true;
    const gaugeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12);
    gaugeGeo.rotateX(Math.PI / 2);
    const g1 = new THREE.Mesh(gaugeGeo, new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    g1.position.set(-0.18, 0.86, 0.28);
    const g2 = g1.clone(); g2.position.x = 0.18;

    // Stacked porcelain cups on top
    const cupMat = new window.TD.Cel.Material({ color: 0xffffff, roughness: 0.2 });
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.08, 10), cupMat);
      cup.position.set(-0.24 + i * 0.24, 1.13, -0.14);
      g.add(cup);
    }

    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    glow.position.set(0, 0.72, 0.27);

    g.add(counter, marbleTop, chassis, trim, dome, g1, g2, glow);
    return g;
  }

  // ==================== HIGH-DETAIL 3D TOWER MODELS ====================
  function buildTowerMesh(t, baseY, gxToWx, gyToWz, createRingMesh) {
    const tex = getTextures();
    const g = new THREE.Group();
    g.position.set(gxToWx(t.x), baseY, gyToWz(t.y));

    const col = new THREE.Color(t.color);
    const darkMetal = new window.TD.Cel.Material({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });
    const brushedSteel = new window.TD.Cel.Material({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 });

    // Beveled multi-tier base pedestal
    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.45, 0.12, 24), darkMetal);
    ped1.position.y = 0.06; ped1.castShadow = true; ped1.receiveShadow = true;
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.37, 0.08, 24), brushedSteel);
    ped2.position.y = 0.15; ped2.castShadow = true;
    g.add(ped1, ped2);

    const tierRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.03, 10, 28),
      new window.TD.Cel.Material({ color: col, emissive: col, emissiveIntensity: 0.55 })
    );
    tierRing.rotation.x = Math.PI / 2;
    tierRing.position.y = 0.13;
    g.add(tierRing);
    t.tierRing = tierRing;

    const head = new THREE.Group();
    head.position.y = 0.2;
    g.add(head);
    t.headGroup = head;

    if (t.defId === 'airpods') {
      const ceramic = new window.TD.Cel.Material({ color: 0xf8fafc, roughness: 0.18, metalness: 0.1 });
      const grille = new window.TD.Cel.Material({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 });
      const glow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

      const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.26, 16), darkMetal);
      gimbal.position.y = 0.13; gimbal.castShadow = true;
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 12), brushedSteel);
      crossbar.rotation.x = Math.PI / 2; crossbar.position.set(0.02, 0.32, 0);

      [-0.2, 0.2].forEach((zOff) => {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), ceramic);
        pod.scale.set(1.2, 1.0, 0.88); pod.position.set(0.08, 0.32, zOff); pod.castShadow = true;
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.16, 14), grille);
        nozzle.rotation.z = Math.PI / 2; nozzle.position.set(0.23, 0.32, zOff);
        const waveRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 8, 16), glow);
        waveRing.rotation.y = Math.PI / 2; waveRing.position.set(0.32, 0.32, zOff);
        head.add(pod, nozzle, waveRing);
      });
      head.add(gimbal, crossbar);
    } else if (t.defId === 'postit') {
      const brass = new window.TD.Cel.Material({ color: 0xd97706, metalness: 0.72, roughness: 0.28 });
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.42), darkMetal);
      carriage.position.y = 0.1; carriage.castShadow = true;

      // Colorful stacked Post-it magazine
      const stackColors = [0xfef08a, 0xf9a8d4, 0x67e8f9, 0xbef264];
      stackColors.forEach((sc, idx) => {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.24), new window.TD.Cel.Material({ color: sc, roughness: 0.6 }));
        pad.position.set(-0.08, 0.22 + idx * 0.055, 0);
        pad.rotation.y = idx * 0.12;
        pad.castShadow = true;
        head.add(pad);
      });

      // Angled brass mortar barrel with flared rim
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.48, 16), brass);
      barrel.position.set(0.15, 0.38, 0); barrel.rotation.z = -0.62; barrel.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 8, 18), brass);
      rim.position.set(0.28, 0.56, 0); rim.rotation.x = Math.PI / 2; rim.rotation.y = 0.62;
      head.add(carriage, barrel, rim);
    } else if (t.defId === 'firewall') {
      const rackMat = new window.TD.Cel.Material({ color: 0x17153b, metalness: 0.55, roughness: 0.35 });
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.38), rackMat);
      rack.position.y = 0.3; rack.castShadow = true;

      // Blinking server LED rows
      const ledColors = [0x34d399, 0x38bdf8, 0xa78bfa, 0x34d399];
      ledColors.forEach((lc, idx) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.4), new THREE.MeshBasicMaterial({ color: lc }));
        bar.position.y = 0.15 + idx * 0.12;
        head.add(bar);
      });

      // Rotating parabolic radar dish + glowing sweep cone!
      const radarGroup = new THREE.Group();
      radarGroup.position.y = 0.64;
      const dishPts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.14, 0.03),
        new THREE.Vector2(0.24, 0.1),
        new THREE.Vector2(0.28, 0.17)
      ];
      const dish = new THREE.Mesh(
        new THREE.LatheGeometry(dishPts, 20),
        new window.TD.Cel.Material({ color: 0xc4b5fd, metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide })
      );
      dish.rotation.z = -0.9;
      dish.castShadow = true;
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      emitter.position.set(0.16, 0.14, 0);

      // Holographic radar sweep wedge
      const sweepGeo = new THREE.ConeGeometry(0.55, 1.3, 12, 1, true);
      sweepGeo.rotateZ(-Math.PI / 2);
      const sweep = new THREE.Mesh(sweepGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      sweep.position.set(0.75, 0.14, 0);
      radarGroup.add(dish, emitter, sweep);
      head.add(rack, radarGroup);
      t.radarGroup = radarGroup;
    } else if (t.defId === 'duck') {
      // Carbon-fiber sniper tripod + Sculpted 3D Rubber Duck!
      const legGeo = new THREE.CylinderGeometry(0.025, 0.02, 0.34, 8);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(legGeo, darkMetal);
        leg.position.set(Math.cos(a) * 0.14, 0.14, Math.sin(a) * 0.14);
        leg.rotation.z = Math.cos(a) * 0.4;
        leg.rotation.x = -Math.sin(a) * 0.4;
        head.add(leg);
      }

      const yellow = new window.TD.Cel.Material({ color: 0xfacc15, roughness: 0.25, metalness: 0.05 });
      const orange = new window.TD.Cel.Material({ color: 0xf97316, roughness: 0.35 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), yellow);
      body.scale.set(1.32, 0.86, 0.96); body.position.set(-0.04, 0.34, 0); body.castShadow = true;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 12), yellow);
      tail.position.set(-0.34, 0.42, 0); tail.rotation.z = 0.85;
      const wL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), yellow);
      wL.scale.set(1.2, 0.6, 0.35); wL.position.set(-0.04, 0.35, -0.22);
      const wR = wL.clone(); wR.position.z = 0.22;

      const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), yellow);
      dHead.position.set(0.15, 0.56, 0); dHead.castShadow = true;
      const bill = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), orange);
      bill.scale.set(1.4, 0.45, 0.95); bill.position.set(0.33, 0.53, 0);

      // Tactical sniper visor + red laser emitter
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.26), darkMetal);
      visor.position.set(0.25, 0.6, 0);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      lens.rotation.z = Math.PI / 2; lens.position.set(0.32, 0.6, 0.08);
      head.add(body, tail, wL, wR, dHead, bill, visor, lens);
    } else if (t.defId === 'coffee') {
      const cartBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.46), new window.TD.Cel.Material({ map: tex.wood, roughness: 0.55 }));
      cartBody.position.y = 0.2; cartBody.castShadow = true;
      const brass = new window.TD.Cel.Material({ color: 0xf59e0b, metalness: 0.8, roughness: 0.2 });

      // Spoked wheels
      const wheelGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 16);
      [[-0.22, -0.25], [0.22, -0.25], [-0.22, 0.25], [0.22, 0.25]].forEach(([wx, wz]) => {
        const wh = new THREE.Mesh(wheelGeo, brass);
        wh.position.set(wx, 0.11, wz);
        head.add(wh);
      });

      // Mini espresso boiler on cart + striped awning canopy
      const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 14), brass);
      boiler.position.set(-0.08, 0.47, 0); boiler.castShadow = true;
      const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8);
      [[-0.24, -0.18], [0.24, -0.18], [-0.24, 0.18], [0.24, 0.18]].forEach(([px, pz]) => {
        const p = new THREE.Mesh(poleGeo, brushedSteel); p.position.set(px, 0.56, pz); head.add(p);
      });
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.22, 4), new window.TD.Cel.Material({ color: 0x10b981, roughness: 0.5 }));
      canopy.position.y = 0.86; canopy.rotation.y = Math.PI / 4; canopy.castShadow = true;

      const auraRing = createRingMesh(t.stats.range, 0x34d399, 0.28);
      auraRing.position.y = 0.04 - baseY;
      g.add(auraRing);
      t.auraRing = auraRing;
      head.add(cartBody, boiler, canopy);
    } else if (t.defId === 'hr') {
      const obMat = new window.TD.Cel.Material({ color: 0x111827, metalness: 0.75, roughness: 0.2 });
      const gold = new window.TD.Cel.Material({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 });
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.29, 0.64, 8), obMat);
      obelisk.position.y = 0.32; obelisk.castShadow = true;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 20), gold);
      collar.rotation.x = Math.PI / 2; collar.position.y = 0.62;

      const gyro1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 8, 24), gold);
      gyro1.position.y = 0.88;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.17, 1),
        new window.TD.Cel.Material({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.15 })
      );
      crystal.position.y = 0.88;
      head.add(obelisk, collar, gyro1, crystal);
      t.crystal = crystal;
      t.gyro = gyro1;
    } else if (t.defId === 'auditor') {
      // Stack of ledgers, a magnifying glass aimed forward (+x) and a giant red pen
      const ledgerCols = [0x7f1d1d, 0x1e3a8a, 0x14532d, 0x7f1d1d];
      ledgerCols.forEach((c, i) => {
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.46 - i * 0.03, 0.1, 0.36 - i * 0.02), new window.TD.Cel.Material({ color: c, roughness: 0.7 }));
        book.position.set(0, 0.06 + i * 0.105, 0);
        book.rotation.y = (i % 2 ? 0.12 : -0.08);
        book.castShadow = true;
        const pages = new THREE.Mesh(new THREE.BoxGeometry(0.44 - i * 0.03, 0.07, 0.34 - i * 0.02), new window.TD.Cel.Material({ color: 0xf8fafc, roughness: 0.9 }));
        pages.position.set(0.012, 0.06 + i * 0.105, 0);
        pages.rotation.y = book.rotation.y;
        head.add(book, pages);
      });
      const brass = new window.TD.Cel.Material({ color: 0xd4a017, metalness: 0.6, roughness: 0.3 });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 10, 24), brass);
      rim.position.set(0.26, 0.66, 0); rim.rotation.y = Math.PI / 2; rim.castShadow = true;
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), new window.TD.Cel.Material({ color: 0xbae6fd, transparent: true, opacity: 0.45, roughness: 0.05, side: THREE.DoubleSide }));
      glass.position.copy(rim.position); glass.rotation.y = Math.PI / 2;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.26, 10), new window.TD.Cel.Material({ color: 0x3f2a14, roughness: 0.6 }));
      handle.position.set(0.12, 0.5, 0); handle.rotation.z = -0.8;
      const penBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12), new window.TD.Cel.Material({ color: 0xdc2626, roughness: 0.35 }));
      penBody.position.set(-0.08, 0.72, 0.16); penBody.rotation.z = 0.55; penBody.castShadow = true;
      const penTip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 12), new window.TD.Cel.Material({ color: 0xf1f5f9, metalness: 0.5, roughness: 0.3 }));
      penTip.position.set(0.1, 0.45, 0.16); penTip.rotation.z = 0.55 + Math.PI;
      head.add(rim, glass, handle, penBody, penTip);
    } else if (t.defId === 'printer') {
      // Office laser printer with a paper tray, a sheet coming out and a glowing laser slot facing forward (+x)
      const shell = new window.TD.Cel.Material({ color: 0xe2e8f0, roughness: 0.45 });
      const charcoal = new window.TD.Cel.Material({ color: 0x334155, roughness: 0.5 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.5), shell);
      body.position.y = 0.2; body.castShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.44), charcoal);
      top.position.y = 0.4;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.4), charcoal);
      tray.position.set(-0.3, 0.46, 0); tray.rotation.z = -0.5;
      const paperIn = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.34), new window.TD.Cel.Material({ color: 0xffffff, roughness: 0.9 }));
      paperIn.position.set(-0.3, 0.49, 0); paperIn.rotation.z = -0.5;
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.3), new window.TD.Cel.Material({ color: 0xffffff, roughness: 0.9 }));
      sheet.position.set(0.32, 0.28, 0); sheet.rotation.z = -0.25;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.36), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      slot.position.set(0.285, 0.33, 0);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.14), new window.TD.Cel.Material({ color: 0x0f172a, emissive: 0x22d3ee, emissiveIntensity: 0.6 }));
      panel.position.set(0.12, 0.445, 0.14);
      head.add(body, top, tray, paperIn, sheet, slot, panel);
    }

    return g;
  }

  // ==================== 3D ENEMY MODELS ====================
  // Each enemy type has its own silhouette and animation.
  // Local +x is the walking direction. The engine calls userData.animate(e, dt, time) every frame.
  const geoCache = {};
  function G(key, fn) {
    if (!geoCache[key]) geoCache[key] = fn();
    return geoCache[key];
  }
  // Hex colors are sRGB. Convert them so that enemy colors stay saturated after tone mapping.
  function lin(hex) {
    return new THREE.Color(hex).convertSRGBToLinear();
  }
  function std(color, o) {
    o = o || {};
    const m = new window.TD.Cel.Material({
      color: lin(color),
      roughness: o.rough !== undefined ? o.rough : 0.55,
      metalness: o.metal || 0,
      emissive: o.emissive ? lin(o.emissive) : 0x000000,
      emissiveIntensity: o.ei !== undefined ? o.ei : 1,
      side: o.side || THREE.FrontSide
    });
    if (o.map) m.map = o.map;
    return m;
  }
  function basic(color) {
    return new THREE.MeshBasicMaterial({ color: lin(color) });
  }
  function add(parent, geo, mat, x, y, z, shadow) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (shadow) m.castShadow = true;
    parent.add(m);
    return m;
  }
  function pivot(parent, x, y, z) {
    const p = new THREE.Group();
    p.position.set(x || 0, y || 0, z || 0);
    parent.add(p);
    return p;
  }
  const sphere = (rad, w, h) => G(`s${rad.toFixed(4)}_${w || 12}`, () => new THREE.SphereGeometry(rad, w || 12, h || 10));
  const box = (x, y, z) => G(`b${x.toFixed(4)}_${y.toFixed(4)}_${z.toFixed(4)}`, () => new THREE.BoxGeometry(x, y, z));
  const cyl = (rt, rb, h, seg) => G(`c${rt.toFixed(4)}_${rb.toFixed(4)}_${h.toFixed(4)}_${seg || 10}`, () => new THREE.CylinderGeometry(rt, rb, h, seg || 10));
  const cone = (rad, h, seg) => G(`k${rad.toFixed(4)}_${h.toFixed(4)}_${seg || 10}`, () => new THREE.ConeGeometry(rad, h, seg || 10));
  const torus = (rad, tube) => G(`t${rad.toFixed(4)}_${tube.toFixed(4)}`, () => new THREE.TorusGeometry(rad, tube, 8, 22));

  const enemyTex = {};
  function getEnemyTex(key) {
    if (enemyTex[key]) return enemyTex[key];
    let t = null;
    if (key === 'calendar') {
      t = makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(0, 0, w, 34);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('SYNC', w / 2, 25);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 58px sans-serif';
        ctx.fillText('15', w / 2, 94);
        ctx.fillStyle = '#ef4444'; ctx.font = 'bold 13px sans-serif';
        ctx.fillText('MIN (2 HRS)', w / 2, 117);
      });
    } else if (key === 'windows' || key === 'windows_red') {
      const lit = key === 'windows' ? '#fde68a' : '#f87171';
      t = makeCanvasTex(128, 256, (ctx, w, h) => {
        ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, w, h);
        for (let y = 10; y < h - 8; y += 20) {
          for (let x = 10; x < w - 8; x += 22) {
            ctx.fillStyle = ((x * 7 + y * 3) % 5 === 0) ? '#0f172a' : lit;
            ctx.fillRect(x, y, 14, 12);
          }
        }
      });
    } else if (key === 'sign_synergy' || key === 'sign_pivot') {
      const pivotSign = key === 'sign_pivot';
      t = makeCanvasTex(256, 96, (ctx, w, h) => {
        ctx.fillStyle = pivotSign ? '#ef4444' : '#fef3c7'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = pivotSign ? '#fff' : '#1e3a8a'; ctx.font = 'bold 50px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(pivotSign ? 'PIVOT!!' : 'SYNERGY!', w / 2, 66);
      });
    } else if (key === 'caution') {
      t = makeCanvasTex(128, 16, (ctx, w, h) => {
        ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#111827';
        for (let x = -16; x < w; x += 16) {
          ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 8, 0); ctx.lineTo(x + 14, 0); ctx.lineTo(x + 6, h); ctx.fill();
        }
      }, 3, 1);
    } else if (key === 'clock') {
      t = makeCanvasTex(64, 64, (ctx, w, h) => {
        ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(32, 10); ctx.moveTo(32, 32); ctx.lineTo(48, 32); ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('9:00', 32, 52);
      });
    }
    enemyTex[key] = t;
    return t;
  }

  // Shared rig for office-worker style enemies
  function buildHumanoid(rig, r, o) {
    const hs = o.headScale || 1;
    const bw = o.bodyW || 1;
    const legH = r * 0.75;
    const pantsMat = std(o.pants || 0x1e293b, { rough: 0.7 });
    const shoeMat = std(o.shoe || 0x111827, { rough: 0.4 });
    const skinMat = std(o.skin || 0xfcd9b8, { rough: 0.6 });
    const suitMat = std(o.suit, { rough: 0.55 });
    const legs = [];
    [-1, 1].forEach((side) => {
      const hip = pivot(rig, 0, legH, side * r * 0.26);
      add(hip, cyl(r * 0.17, r * 0.15, legH, 8), pantsMat, 0, -legH / 2, 0, true);
      add(hip, box(r * 0.42, r * 0.14, r * 0.26), shoeMat, r * 0.08, -legH + r * 0.06, 0);
      legs.push(hip);
    });
    const torsoH = r * 1.05;
    const torso = add(rig, cyl(r * 0.5 * bw, r * 0.6 * bw, torsoH, 14), suitMat, 0, legH + torsoH / 2, 0, true);
    const shoulderY = legH + torsoH * 0.92;
    const arms = [];
    [-1, 1].forEach((side) => {
      const sh = pivot(rig, 0, shoulderY, side * r * (0.56 * bw + 0.08));
      add(sh, cyl(r * 0.13, r * 0.12, r * 0.8, 8), suitMat, 0, -r * 0.4, 0);
      add(sh, sphere(r * 0.13, 8, 6), skinMat, 0, -r * 0.84, 0);
      arms.push(sh);
    });
    const headR = r * 0.45 * hs;
    const headY = shoulderY + headR * 1.05;
    const head = pivot(rig, 0, headY, 0);
    add(head, sphere(headR, 16, 14), skinMat, 0, 0, 0, true);
    if (!o.noEyes) {
      const eyeMat = basic(0x0f172a);
      [-1, 1].forEach((side) => add(head, sphere(headR * 0.14, 8, 6), eyeMat, headR * 0.9, headR * 0.12, side * headR * 0.36));
    }
    return { legs, arms, torso, head, headR, shoulderY, legH, torsoH, top: headY + headR, suitMat, skinMat, bw };
  }

  function walkAnim(h, phase, amt) {
    const s = Math.sin(phase);
    h.legs[0].rotation.z = s * amt;
    h.legs[1].rotation.z = -s * amt;
    h.arms[0].rotation.z = -s * amt * 0.8;
    h.arms[1].rotation.z = s * amt * 0.8;
  }

  function groundAura(g, radius, color) {
    const geo = G(`aura${radius}`, () => {
      const rg = new THREE.RingGeometry(radius - 0.05, radius, 48);
      rg.rotateX(-Math.PI / 2);
      return rg;
    });
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    return add(g, geo, mat, 0, 0.03, 0);
  }

  function buildEnemyMesh(e, gxToWx, gyToWz) {
    const g = new THREE.Group();
    const rig = new THREE.Group();
    g.add(rig);
    const r = e.radius;
    const id = e.defId;
    const seed = (e.id || 1) * 1.37;
    let height = r * 2.6;
    let animate = null;
    let onPhase = null;

    if (id === 'intern') {
      // Oversized head, backwards cap, backpack, and a wobbling tower of coffee orders
      const h = buildHumanoid(rig, r, { suit: 0x3b82f6, pants: 0x334155, headScale: 1.3, skin: 0xfde2c4 });
      const capMat = std(0xf97316);
      const cap = add(h.head, G(`cap${r}`, () => new THREE.SphereGeometry(h.headR * 1.05, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), capMat, 0, h.headR * 0.08, 0);
      cap.castShadow = true;
      add(h.head, box(h.headR * 0.8, h.headR * 0.08, h.headR * 1.0), capMat, -h.headR * 1.05, h.headR * 0.42, 0);
      add(rig, box(r * 0.4, r * 0.75, r * 0.75), std(0xfacc15), -r * 0.66, h.legH + h.torsoH * 0.55, 0, true);
      add(rig, box(r * 0.04, r * 0.26, r * 0.2), basic(0xffffff), r * 0.55, h.legH + h.torsoH * 0.45, 0);
      const cups = pivot(rig, r * 0.85, h.shoulderY - r * 0.15, 0);
      const cupMat = std(0xffffff, { rough: 0.3 });
      for (let i = 0; i < 3; i++) add(cups, cyl(r * 0.15, r * 0.1, r * 0.3, 10), cupMat, 0, i * r * 0.31, 0);
      add(cups, cyl(r * 0.16, r * 0.16, r * 0.05, 10), std(0x78350f), 0, r * 0.78, 0);
      height = h.top + r * 0.4;
      animate = (en) => {
        walkAnim(h, en.bob, 0.75);
        h.arms[0].rotation.z = 1.35; h.arms[1].rotation.z = 1.35;
        rig.position.y = Math.abs(Math.sin(en.bob)) * r * 0.25;
        cups.rotation.x = Math.sin(en.bob * 0.5) * 0.3;
      };
    } else if (id === 'spammer') {
      // A flying envelope with flapping paper wings and a notification badge
      const env = pivot(rig, 0, r * 2.2, 0);
      add(env, box(r * 2.0, r * 0.12, r * 1.4), std(0xf8fafc, { rough: 0.75 }), 0, 0, 0, true);
      const lineMat = basic(0x94a3b8);
      [-1, 1].forEach((s) => {
        const l = add(env, box(r * 1.2, r * 0.02, r * 0.05), lineMat, -r * 0.45, r * 0.07, s * r * 0.35);
        l.rotation.y = s * 0.61;
      });
      add(env, cyl(r * 0.2, r * 0.2, r * 0.05, 12), std(0xdc2626), r * 0.1, r * 0.08, 0);
      const wingMat = std(0x7dd3fc, { rough: 0.4, side: THREE.DoubleSide });
      const wings = [-1, 1].map((s) => {
        const p = pivot(env, -r * 0.2, 0, s * r * 0.7);
        add(p, box(r * 1.1, r * 0.04, r * 0.9), wingMat, 0, 0, s * r * 0.45);
        return p;
      });
      const badge = pivot(rig, r * 0.5, r * 2.9, 0);
      add(badge, sphere(r * 0.3, 12, 10), std(0xef4444, { emissive: 0xb91c1c, ei: 0.7 }));
      add(badge, box(r * 0.32, r * 0.22, r * 0.07), basic(0xffffff), 0, r * 0.05, 0);
      height = r * 3.5;
      animate = (en, dt, t) => {
        const f = Math.sin(t * 18 + seed);
        wings[0].rotation.x = f * 0.75;
        wings[1].rotation.x = -f * 0.75;
        env.position.y = r * 2.2 + Math.sin(t * 4 + seed) * r * 0.3;
        env.rotation.z = -0.12;
        badge.position.y = env.position.y + r * 0.75;
        badge.scale.setScalar(1 + Math.max(0, Math.sin(t * 7 + seed)) * 0.25);
      };
    } else if (id === 'ghost') {
      // Sheet ghost with a tie, a laptop, and an "Away" status light
      const sheetMat = std(0xe0fbff, { rough: 0.35, emissive: 0x22d3ee, ei: 0.2, side: THREE.DoubleSide });
      const body = pivot(rig, 0, 0, 0);
      const latheGeo = G(`ghost${r}`, () => {
        const pts = [];
        pts.push(new THREE.Vector2(r * 0.95, r * 0.2));
        pts.push(new THREE.Vector2(r * 0.85, r * 0.75));
        for (let i = 8; i >= 0; i--) {
          const a = (i / 8) * Math.PI / 2;
          pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * r * 0.78), r * 1.5 + Math.cos(a) * r * 0.8));
        }
        return new THREE.LatheGeometry(pts, 20);
      });
      add(body, latheGeo, sheetMat, 0, 0, 0, true);
      const tails = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const tl = add(body, cone(r * 0.24, r * 0.42, 8), sheetMat, Math.cos(a) * r * 0.78, r * 0.05, Math.sin(a) * r * 0.78);
        tl.rotation.x = Math.PI;
        tails.push(tl);
      }
      const eyeMat = basic(0x0f172a);
      [-1, 1].forEach((s) => {
        const eye = add(body, sphere(r * 0.12, 8, 8), eyeMat, r * 0.72, r * 1.68, s * r * 0.26);
        eye.scale.set(0.5, 1.4, 1);
      });
      add(body, sphere(r * 0.08, 8, 6), eyeMat, r * 0.8, r * 1.35, 0);
      add(body, box(r * 0.08, r * 0.45, r * 0.14), std(0x0e7490), r * 0.86, r * 1.0, 0);
      add(body, box(r * 0.55, r * 0.04, r * 0.5), std(0x334155, { metal: 0.6 }), r * 1.05, r * 0.82, 0);
      const screen = add(body, box(r * 0.04, r * 0.38, r * 0.5), basic(0x67e8f9), r * 0.8, r * 1.0, 0);
      screen.rotation.z = 0.25;
      const status = add(rig, sphere(r * 0.14, 10, 8), std(0xfacc15, { emissive: 0xfacc15, ei: 0.9 }), 0, r * 2.75, 0);
      height = r * 3.2;
      animate = (en, dt, t) => {
        rig.position.y = r * 0.4 + Math.sin(t * 2.5 + seed) * r * 0.18;
        body.rotation.z = Math.sin(t * 2 + seed) * 0.12;
        tails.forEach((tl, i) => { tl.rotation.z = Math.sin(t * 6 + i) * 0.35; });
        status.scale.setScalar(0.8 + Math.abs(Math.sin(t * 2 + seed)) * 0.4);
      };
    } else if (id === 'lawyer') {
      // Navy suit, powdered barrister wig, round glasses, and a stack of contracts
      const h = buildHumanoid(rig, r, { suit: 0x1e3a8a, pants: 0x172554 });
      add(rig, box(r * 0.05, r * 0.5, r * 0.3), basic(0xf8fafc), r * 0.5, h.legH + h.torsoH * 0.7, 0);
      add(rig, box(r * 0.07, r * 0.5, r * 0.12), std(0xdc2626), r * 0.53, h.legH + h.torsoH * 0.6, 0);
      const wigMat = std(0xf1f5f9, { rough: 0.95 });
      add(h.head, sphere(h.headR * 0.85, 12, 10), wigMat, -h.headR * 0.18, h.headR * 0.5, 0, true);
      [-1, 1].forEach((s) => {
        for (let k = 0; k < 3; k++) add(h.head, sphere(h.headR * 0.26, 8, 6), wigMat, -h.headR * 0.25, h.headR * (0.1 - k * 0.38), s * h.headR * 0.92);
      });
      const glassMat = basic(0x0f172a);
      [-1, 1].forEach((s) => {
        const ring = add(h.head, torus(h.headR * 0.22, h.headR * 0.045), glassMat, h.headR * 0.98, h.headR * 0.12, s * h.headR * 0.36);
        ring.rotation.y = Math.PI / 2;
      });
      const papers = pivot(rig, r * 0.15, h.shoulderY - r * 0.6, r * 0.78);
      const paperMat = std(0xf8fafc, { rough: 0.8 });
      for (let i = 0; i < 5; i++) {
        const p = add(papers, box(r * 0.55, r * 0.07, r * 0.42), paperMat, ((i * 37) % 5 - 2) * r * 0.02, i * r * 0.075, 0);
        p.rotation.y = ((i * 53) % 7 - 3) * 0.05;
      }
      add(papers, box(r * 0.57, r * 0.08, r * 0.08), std(0xdc2626), 0, r * 0.2, 0);
      height = h.top + r * 0.5;
      animate = (en) => {
        walkAnim(h, en.bob, 0.45);
        h.arms[1].rotation.z = 0.25;
        rig.position.y = Math.abs(Math.sin(en.bob)) * r * 0.08;
      };
    } else if (id === 'manager') {
      // Hi-vis vest, moustache, megaphone, clipboard, and a visible speed aura
      const h = buildHumanoid(rig, r, { suit: 0xf97316, pants: 0x475569, bodyW: 1.25, skin: 0xf1c27d });
      const refl = std(0xe5e7eb, { metal: 0.6, rough: 0.2, emissive: 0x94a3b8, ei: 0.5 });
      [0.3, 0.68].forEach((f) => {
        const rad = r * (0.6 - 0.1 * f) * h.bw * 1.03;
        add(rig, cyl(rad, rad, r * 0.09, 14), refl, 0, h.legH + h.torsoH * f, 0);
      });
      add(h.head, box(h.headR * 0.2, h.headR * 0.16, h.headR * 0.7), std(0x3f2a1d), h.headR * 0.92, -h.headR * 0.25, 0);
      add(h.head, G(`bald${r}`, () => new THREE.SphereGeometry(h.headR * 1.03, 12, 6, Math.PI * 0.5, Math.PI, Math.PI * 0.3, Math.PI * 0.35)), std(0x3f2a1d), 0, 0, 0);
      const mega = pivot(h.arms[0], 0, -r * 0.86, 0);
      const megaMat = std(0xf8fafc, { rough: 0.3 });
      add(mega, G(`mega${r}`, () => new THREE.ConeGeometry(r * 0.28, r * 0.6, 14, 1, true)), megaMat, 0, -r * 0.3, 0).material.side = THREE.DoubleSide;
      add(mega, cyl(r * 0.29, r * 0.29, r * 0.06, 14), std(0xef4444), 0, -r * 0.58, 0);
      const clip = pivot(h.arms[1], r * 0.1, -r * 0.8, 0);
      add(clip, box(r * 0.05, r * 0.5, r * 0.38), std(0x92400e), 0, 0, 0);
      add(clip, box(r * 0.06, r * 0.4, r * 0.3), basic(0xffffff), 0.004, -r * 0.02, 0);
      const aura = groundAura(g, e.def.auraRadius || 1.9, 0xf59e0b);
      height = h.top + r * 0.3;
      animate = (en, dt, t) => {
        walkAnim(h, en.bob, 0.5);
        h.arms[0].rotation.z = 1.9 + Math.sin(t * 3 + seed) * 0.15;
        h.arms[1].rotation.z = 0.7;
        rig.position.y = Math.abs(Math.sin(en.bob)) * r * 0.1;
        aura.material.opacity = 0.12 + Math.abs(Math.sin(t * 2.4 + seed)) * 0.18;
      };
    } else if (id === 'scope') {
      // Purple octopus waving sticky-note feature requests on every tentacle
      const purple = std(0xa855f7, { rough: 0.35 });
      const body = pivot(rig, 0, r * 1.25, 0);
      const dome = add(body, sphere(r * 0.75, 18, 14), purple, 0, r * 0.15, 0, true);
      dome.scale.set(1, 1.2, 1);
      const spotMat = std(0xd8b4fe);
      [[0.3, 0.7, 0.4], [-0.2, 0.85, -0.35], [-0.5, 0.45, 0.3]].forEach(([x, y, z]) => add(body, sphere(r * 0.12, 8, 6), spotMat, x * r, y * r, z * r));
      const eyeW = basic(0xffffff), eyeB = basic(0x0f172a);
      [-1, 1].forEach((s) => {
        add(body, sphere(r * 0.24, 12, 10), eyeW, r * 0.55, r * 0.1, s * r * 0.3);
        add(body, sphere(r * 0.12, 8, 6), eyeB, r * 0.76, r * 0.1, s * r * 0.3);
      });
      const noteCols = [0xfde047, 0xf9a8d4, 0x67e8f9, 0xbef264];
      const tents = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const segs = [];
        for (let k = 0; k < 5; k++) segs.push(add(body, sphere(r * (0.24 - k * 0.035), 8, 6), purple));
        const note = add(body, box(r * 0.3, r * 0.03, r * 0.3), basic(noteCols[i % 4]));
        tents.push({ a, segs, note, i });
      }
      height = r * 2.9;
      animate = (en, dt, t) => {
        body.position.y = r * 1.25 + Math.sin(t * 3 + seed) * r * 0.1;
        for (const tn of tents) {
          const a = tn.a + Math.sin(t * 3 + tn.i) * 0.15;
          for (let k = 0; k < 5; k++) {
            const d = r * (0.4 + k * 0.2) + Math.sin(t * 5 + tn.i + k * 0.9) * r * 0.06;
            tn.segs[k].position.set(Math.cos(a) * d, -r * (0.35 + k * 0.18) + Math.sin(t * 5 + tn.i + k) * r * 0.08, Math.sin(a) * d);
          }
          const tip = tn.segs[4].position;
          tn.note.position.set(tip.x * 1.15, tip.y + r * 0.12, tip.z * 1.15);
          tn.note.rotation.y = a + t;
        }
      };
    } else if (id === 'subtask') {
      // A hopping pushpin with a tiny Jira ticket tag
      const pinMat = std(0xd946ef, { rough: 0.25 });
      const pin = pivot(rig, 0, 0, 0);
      add(pin, cyl(r * 0.05, r * 0.005, r * 0.9, 6), std(0xcbd5e1, { metal: 0.9, rough: 0.2 }), 0, r * 0.45, 0);
      add(pin, cyl(r * 0.45, r * 0.45, r * 0.16, 16), pinMat, 0, r * 0.95, 0, true);
      add(pin, cyl(r * 0.24, r * 0.34, r * 0.5, 14), pinMat, 0, r * 1.25, 0, true);
      add(pin, sphere(r * 0.42, 14, 10), pinMat, 0, r * 1.62, 0, true);
      const eyeMat = basic(0x0f172a);
      [-1, 1].forEach((s) => add(pin, sphere(r * 0.08, 6, 6), eyeMat, r * 0.38, r * 1.7, s * r * 0.15));
      const tag = add(pin, box(r * 0.05, r * 0.35, r * 0.5), std(0x2563eb), 0, r * 1.05, r * 0.75);
      tag.rotation.x = 0.3;
      height = r * 2.8;
      animate = (en) => {
        const hop = Math.abs(Math.sin(en.bob * 0.8));
        rig.position.y = hop * r * 0.7;
        pin.rotation.z = Math.cos(en.bob * 0.8) * 0.25;
        pin.scale.set(1, 0.8 + hop * 0.25, 1);
      };
    } else if (id === 'sync') {
      // A walking desk calendar with binder rings and a blinking jammer antenna
      const calMat = std(0xffffff, { map: getEnemyTex('calendar'), rough: 0.6 });
      const sideMat = std(0xe2e8f0);
      const body = pivot(rig, 0, r * 1.3, 0);
      const cube = new THREE.Mesh(box(r * 0.7, r * 1.5, r * 1.4), [calMat, calMat, std(0xef4444), sideMat, sideMat, sideMat]);
      cube.castShadow = true;
      body.add(cube);
      const ringMat = std(0x94a3b8, { metal: 0.9, rough: 0.2 });
      [-0.35, 0.35].forEach((z) => add(body, torus(r * 0.2, r * 0.04), ringMat, 0, r * 0.78, z * r));
      const flap = pivot(body, r * 0.37, r * 0.75, 0);
      add(flap, box(r * 0.02, r * 1.45, r * 1.36), calMat, 0, -r * 0.72, 0);
      add(body, cyl(r * 0.03, r * 0.03, r * 0.7, 6), std(0x334155), 0, r * 1.1, 0);
      const beacon = add(body, sphere(r * 0.12, 10, 8), std(0xef4444, { emissive: 0xef4444, ei: 1 }), 0, r * 1.48, 0);
      const legMat = std(0x111827);
      const legs = [-1, 1].map((s) => {
        const hip = pivot(rig, 0, r * 0.6, s * r * 0.35);
        add(hip, cyl(r * 0.08, r * 0.08, r * 0.55, 6), legMat, 0, -r * 0.28, 0);
        add(hip, box(r * 0.34, r * 0.12, r * 0.24), legMat, r * 0.08, -r * 0.55, 0);
        return hip;
      });
      height = r * 3.1;
      animate = (en, dt, t) => {
        const s = Math.sin(en.bob);
        legs[0].rotation.z = s * 0.6; legs[1].rotation.z = -s * 0.6;
        body.rotation.x = s * 0.1;
        beacon.material.emissiveIntensity = Math.sin(t * 10 + seed) > 0 ? 1.4 : 0.1;
        const cyc = (t * 0.6 + seed) % 2;
        flap.rotation.z = cyc < 0.4 ? (cyc / 0.4) * Math.PI : 0;
      };
    } else if (id === 'coach') {
      // Floating cross-legged guru with a headband, a man-bun, and orbiting story points
      const body = pivot(rig, 0, 0, 0);
      const gi = std(0x10b981);
      const pants = std(0x065f46);
      [-1, 1].forEach((s) => {
        const lp = pivot(body, r * 0.2, r * 0.32, s * r * 0.1);
        lp.rotation.y = s * 0.5;
        const leg = add(lp, cyl(r * 0.17, r * 0.17, r * 1.05, 8), pants, 0, 0, 0, true);
        leg.rotation.x = Math.PI / 2;
      });
      add(body, cyl(r * 0.42, r * 0.52, r * 0.9, 12), gi, 0, r * 0.85, 0, true);
      const skin = std(0xd6a77a);
      const headY = r * 1.62;
      add(body, sphere(r * 0.36, 14, 12), skin, 0, headY, 0, true);
      add(body, sphere(r * 0.17, 8, 6), std(0x3f2a1d), -r * 0.2, headY + r * 0.34, 0);
      const band = add(body, torus(r * 0.36, r * 0.05), std(0xef4444), 0, headY + r * 0.1, 0);
      band.rotation.x = Math.PI / 2;
      const lidMat = basic(0x0f172a);
      [-1, 1].forEach((s) => add(body, box(r * 0.04, r * 0.03, r * 0.13), lidMat, r * 0.34, headY + r * 0.04, s * r * 0.13));
      add(body, box(r * 0.04, r * 0.03, r * 0.16), basic(0x7f1d1d), r * 0.34, headY - r * 0.14, 0);
      [-1, 1].forEach((s) => {
        const sh = pivot(body, 0, r * 1.2, s * r * 0.5);
        sh.rotation.x = -s * 0.75;
        add(sh, cyl(r * 0.11, r * 0.1, r * 0.75, 8), gi, 0, -r * 0.37, 0);
        add(sh, sphere(r * 0.11, 8, 6), skin, 0, -r * 0.78, 0);
      });
      const mat = add(body, cyl(r * 0.16, r * 0.16, r * 1.2, 12), std(0x8b5cf6), -r * 0.55, r * 1.0, 0, true);
      mat.rotation.x = Math.PI / 2;
      const halo = pivot(body, 0, r * 2.2, 0);
      const orbMat = std(0xa7f3d0, { emissive: 0x34d399, ei: 0.9 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(halo, sphere(r * 0.09, 8, 6), orbMat, Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5);
      }
      height = r * 3.0;
      animate = (en, dt, t) => {
        rig.position.y = r * 0.5 + Math.sin(t * 2 + seed) * r * 0.15;
        halo.rotation.y = t * 1.6;
        body.rotation.x = Math.sin(t * 1.3 + seed) * 0.06;
      };
    } else if (id === 'legacy') {
      // A moai-faced server monolith wrapped in caution tape, with glowing red eyes
      const stone = std(0x8b95a5, { rough: 0.95 });
      const dark = std(0x3f4756, { rough: 0.95 });
      const body = pivot(rig, 0, 0, 0);
      const headBlock = add(body, cyl(r * 0.85, r * 1.0, r * 2.6, 4), stone, 0, r * 1.3, 0, true);
      headBlock.rotation.y = Math.PI / 4;
      headBlock.receiveShadow = true;
      add(body, box(r * 0.35, r * 0.24, r * 1.1), stone, r * 0.62, r * 1.95, 0, true);
      [-1, 1].forEach((s) => {
        add(body, box(r * 0.1, r * 0.2, r * 0.32), dark, r * 0.66, r * 1.74, s * r * 0.27);
        add(body, sphere(r * 0.07, 6, 6), basic(0xef4444), r * 0.72, r * 1.74, s * r * 0.27);
      });
      add(body, box(r * 0.32, r * 0.8, r * 0.3), stone, r * 0.75, r * 1.35, 0, true);
      add(body, box(r * 0.22, r * 0.12, r * 0.6), dark, r * 0.72, r * 0.82, 0);
      add(body, box(r * 0.3, r * 0.25, r * 0.7), stone, r * 0.68, r * 0.55, 0);
      const ledCols = [0x34d399, 0xf59e0b, 0x34d399, 0xef4444];
      const leds = [];
      [-1, 1].forEach((s) => {
        for (let k = 0; k < 4; k++) {
          leds.push(add(body, box(r * 0.5, r * 0.05, r * 0.02), basic(ledCols[k]), -r * 0.05, r * (0.9 + k * 0.32), s * r * 0.66));
        }
      });
      const tapeTex = getEnemyTex('caution');
      const tape = add(body, G(`tape${r}`, () => new THREE.CylinderGeometry(r * 0.99, r * 1.0, r * 0.22, 4, 1, true)), std(0xffffff, { map: tapeTex, side: THREE.DoubleSide }), 0, r * 0.42, 0);
      tape.rotation.y = Math.PI / 4;
      height = r * 3.0;
      animate = (en, dt, t) => {
        body.rotation.x = Math.sin(en.bob * 0.5) * 0.12;
        rig.position.y = Math.abs(Math.sin(en.bob * 0.5)) * r * 0.1;
        leds.forEach((l, i) => { l.visible = Math.sin(t * 7 + i * 1.7 + seed) > -0.3; });
      };
    } else if (id === 'boss_vp') {
      // Big-headed executive with sunglasses, a gold tie, and a giant SYNERGY sign
      const h = buildHumanoid(rig, r, { suit: 0x1f2937, pants: 0x111827, headScale: 1.35, bodyW: 1.15, skin: 0xf3c99b, noEyes: true });
      add(rig, box(r * 0.05, r * 0.55, r * 0.34), basic(0xf8fafc), r * 0.57, h.legH + h.torsoH * 0.68, 0);
      add(rig, box(r * 0.08, r * 0.6, r * 0.15), std(0xfacc15, { metal: 0.6, rough: 0.25, emissive: 0xb45309, ei: 0.3 }), r * 0.6, h.legH + h.torsoH * 0.58, 0);
      add(h.head, sphere(h.headR * 1.02, 14, 8), std(0x111827, { rough: 0.25, metal: 0.3 }), -h.headR * 0.12, h.headR * 0.22, 0).scale.set(1, 0.75, 1.02);
      add(h.head, box(h.headR * 0.2, h.headR * 0.28, h.headR * 1.3), std(0x020617, { metal: 0.8, rough: 0.1 }), h.headR * 0.9, h.headR * 0.12, 0);
      add(h.head, box(h.headR * 0.1, h.headR * 0.12, h.headR * 0.7), basic(0xffffff), h.headR * 0.93, -h.headR * 0.38, 0);
      add(h.arms[0], cyl(r * 0.15, r * 0.15, r * 0.1, 12), std(0xfacc15, { metal: 0.35, rough: 0.3, emissive: 0x92400e, ei: 0.4 }), 0, -r * 0.68, 0);
      const signTex = getEnemyTex('sign_synergy');
      const signMat = std(0xffffff, { map: signTex, rough: 0.5 });
      const signPivot = pivot(rig, r * 0.1, 0, r * 0.95);
      add(signPivot, cyl(r * 0.05, r * 0.05, h.top + r * 0.6, 8), std(0x78350f), 0, (h.top + r * 0.6) / 2, 0);
      const board = new THREE.Mesh(box(r * 0.06, r * 0.75, r * 2.0), [signMat, signMat, std(0xf59e0b), std(0xf59e0b), std(0xf59e0b), std(0xf59e0b)]);
      board.position.set(0, h.top + r * 0.85, 0);
      board.castShadow = true;
      signPivot.add(board);
      const aura = groundAura(g, e.def.auraRadius || 2.6, 0xfbbf24);
      height = h.top + r * 1.35;
      animate = (en, dt, t) => {
        walkAnim(h, en.bob, 0.4);
        h.arms[1].rotation.z = 0.5;
        h.arms[1].rotation.x = -0.4;
        signPivot.rotation.x = Math.sin(t * 2.2) * 0.12;
        rig.position.y = Math.abs(Math.sin(en.bob)) * r * 0.08;
        aura.material.opacity = 0.14 + Math.abs(Math.sin(t * 2)) * 0.2;
      };
      onPhase = () => {
        signMat.map = getEnemyTex('sign_pivot');
        signMat.needsUpdate = true;
      };
    } else if (id === 'boss_rto') {
      // A stomping office tower with lit windows, a 9:00 clock, and a red beacon
      const winTex = getEnemyTex('windows');
      const wallMat = std(0xffffff, { map: winTex, rough: 0.4 });
      wallMat.emissive.setHex(0xffffff);
      wallMat.emissiveMap = winTex;
      wallMat.emissiveIntensity = 0.45;
      const roofMat = std(0x334155, { metal: 0.5 });
      const legH = r * 0.6;
      const bodyH = r * 2.6;
      const bld = pivot(rig, 0, legH, 0);
      const tower = new THREE.Mesh(box(r * 1.5, bodyH, r * 1.5), [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]);
      tower.position.y = bodyH / 2;
      tower.castShadow = true;
      bld.add(tower);
      add(bld, box(r * 1.6, r * 0.12, r * 1.6), roofMat, 0, bodyH, 0);
      const clock = add(bld, cyl(r * 0.32, r * 0.32, r * 0.06, 20), std(0xffffff, { map: getEnemyTex('clock') }), r * 0.78, bodyH - r * 0.45, 0);
      clock.rotation.z = -Math.PI / 2;
      clock.rotation.y = Math.PI / 2;
      add(bld, box(r * 0.05, r * 0.55, r * 0.5), std(0x0ea5e9, { metal: 0.6, rough: 0.1 }), r * 0.76, r * 0.28, 0);
      add(bld, cyl(r * 0.04, r * 0.04, r * 0.7, 6), roofMat, -r * 0.3, bodyH + r * 0.35, -r * 0.3);
      const beacon = add(bld, sphere(r * 0.13, 10, 8), std(0xef4444, { emissive: 0xef4444, ei: 1.2 }), -r * 0.3, bodyH + r * 0.72, -r * 0.3);
      const flag = add(bld, box(r * 0.4, r * 0.25, r * 0.02), std(0xef4444, { side: THREE.DoubleSide }), r * 0.1, bodyH + r * 0.5, r * 0.4);
      add(bld, cyl(r * 0.025, r * 0.025, r * 0.6, 6), roofMat, -r * 0.1, bodyH + r * 0.3, r * 0.4);
      const legMat = std(0x475569);
      const legs = [-1, 1].map((s) => {
        const hip = pivot(rig, 0, legH, s * r * 0.4);
        add(hip, cyl(r * 0.2, r * 0.18, legH, 10), legMat, 0, -legH / 2, 0, true);
        add(hip, box(r * 0.6, r * 0.2, r * 0.38), std(0x111827), r * 0.12, -legH + r * 0.08, 0);
        return hip;
      });
      height = legH + bodyH + r * 0.9;
      animate = (en, dt, t) => {
        const s = Math.sin(en.bob);
        legs[0].rotation.z = s * 0.35; legs[1].rotation.z = -s * 0.35;
        bld.rotation.x = s * 0.05;
        rig.position.y = Math.abs(s) * r * 0.06;
        beacon.material.emissiveIntensity = Math.sin(t * 8) > 0 ? 1.6 : 0.15;
        flag.rotation.y = Math.sin(t * 6) * 0.3;
      };
      onPhase = () => {
        const red = getEnemyTex('windows_red');
        wallMat.map = red; wallMat.emissiveMap = red; wallMat.emissiveIntensity = 0.9; wallMat.needsUpdate = true;
      };
    } else if (id === 'boss_reorg') {
      // A purple hydra: every head wears a tie. Two more heads grow at 50% HP.
      const scaleMat = std(0x7e22ce, { rough: 0.35 });
      const bellyMat = std(0xd8b4fe);
      const body = pivot(rig, 0, 0, 0);
      const torsoM = add(body, sphere(r * 1.0, 18, 14), scaleMat, 0, r * 0.85, 0, true);
      torsoM.scale.set(1.3, 0.8, 1.0);
      const bellyM = add(body, sphere(r * 0.75, 14, 10), bellyMat, r * 0.45, r * 0.75, 0);
      bellyM.scale.set(0.9, 0.7, 0.9);
      const tail = add(body, cone(r * 0.35, r * 1.1, 10), scaleMat, -r * 1.5, r * 0.6, 0);
      tail.rotation.z = Math.PI / 2 + 0.3;
      const legs = [];
      [[0.6, -0.6], [0.6, 0.6], [-0.6, -0.6], [-0.6, 0.6]].forEach(([x, z]) => {
        const hip = pivot(body, x * r, r * 0.45, z * r);
        add(hip, cyl(r * 0.16, r * 0.2, r * 0.45, 8), scaleMat, 0, -r * 0.22, 0);
        legs.push(hip);
      });
      const tieCols = [0xef4444, 0x2563eb, 0xfacc15, 0x10b981, 0xf97316];
      const necks = [];
      const zs = [0, -0.55, 0.55, -0.95, 0.95];
      zs.forEach((z, i) => {
        const grp = pivot(body, 0, 0, 0);
        const segs = [];
        for (let k = 0; k < 4; k++) segs.push(add(grp, sphere(r * (0.24 - k * 0.02), 10, 8), scaleMat));
        const head = pivot(grp, 0, 0, 0);
        const hm = add(head, sphere(r * 0.28, 14, 10), scaleMat, r * 0.1, 0, 0, true);
        hm.scale.set(1.2, 0.9, 0.95);
        const snout = add(head, cone(r * 0.2, r * 0.5, 10), scaleMat, r * 0.5, -r * 0.04, 0);
        snout.rotation.z = -Math.PI / 2;
        snout.scale.set(1, 1, 0.8);
        const jaw = add(head, box(r * 0.45, r * 0.06, r * 0.26), std(0xf9a8d4), r * 0.45, -r * 0.16, 0);
        jaw.rotation.z = -0.15;
        [-1, 1].forEach((s) => {
          add(head, sphere(r * 0.1, 8, 6), basic(0xfef08a), r * 0.22, r * 0.16, s * r * 0.17);
          add(head, box(r * 0.04, r * 0.12, r * 0.03), basic(0x0f172a), r * 0.31, r * 0.16, s * r * 0.17);
        });
        add(head, box(r * 0.08, r * 0.32, r * 0.12), std(tieCols[i]), -r * 0.05, -r * 0.4, 0);
        const base = new THREE.Vector3(r * 0.4, r * 1.3, z * r * 0.6);
        if (i >= 3) grp.visible = false;
        necks.push({ grp, segs, head, base, z, i, grow: i >= 3 ? 0 : 1 });
      });
      height = r * 3.2;
      const tmp = new THREE.Vector3();
      animate = (en, dt, t) => {
        const s = Math.sin(en.bob * 0.7);
        legs[0].rotation.z = s * 0.4; legs[3].rotation.z = s * 0.4;
        legs[1].rotation.z = -s * 0.4; legs[2].rotation.z = -s * 0.4;
        tail.rotation.y = Math.sin(t * 2) * 0.3;
        for (const n of necks) {
          if (!n.grp.visible) continue;
          if (n.grow < 1) n.grow = Math.min(1, n.grow + dt * 1.5);
          const sw = Math.sin(t * 2 + n.i * 1.3);
          const hx = r * (1.05 + sw * 0.15);
          const hy = r * (2.5 + Math.cos(t * 1.7 + n.i) * 0.15 - (n.i >= 3 ? 0.35 : 0));
          const hz = n.z * r * 1.15 + sw * r * 0.12;
          n.head.position.set(hx, hy, hz);
          n.head.rotation.y = -sw * 0.25;
          for (let k = 0; k < 4; k++) {
            const f = (k + 1) / 5;
            tmp.set(
              n.base.x + (hx - n.base.x) * f,
              n.base.y + (hy - n.base.y) * Math.sqrt(f),
              n.base.z + (hz - n.base.z) * f
            );
            n.segs[k].position.copy(tmp);
          }
          n.grp.scale.setScalar(n.grow);
        }
      };
      onPhase = () => {
        necks.forEach((n) => { n.grp.visible = true; });
      };
    } else if (id === 'boss_ai') {
      // A floating black orb with one huge glowing eye, spinning halos, and hype coins
      const core = pivot(rig, 0, r * 1.6, 0);
      add(core, sphere(r * 0.8, 24, 18), std(0x0f172a, { metal: 0.8, rough: 0.15 }), 0, 0, 0, true);
      const glowMat = std(0x22d3ee, { emissive: 0x06b6d4, ei: 1.2 });
      const eyeRing = add(core, torus(r * 0.38, r * 0.07), glowMat, r * 0.7, 0, 0);
      eyeRing.rotation.y = Math.PI / 2;
      const iris = add(core, sphere(r * 0.28, 16, 12), std(0x67e8f9, { emissive: 0x22d3ee, ei: 1.4 }), r * 0.62, 0, 0);
      const pupil = add(core, sphere(r * 0.12, 10, 8), basic(0x020617), r * 0.86, 0, 0);
      const equator = add(core, torus(r * 0.81, r * 0.025), glowMat, 0, 0, 0);
      equator.rotation.x = Math.PI / 2;
      const halo1 = add(core, torus(r * 1.25, r * 0.04), glowMat, 0, 0, 0);
      const halo2 = add(core, torus(r * 1.4, r * 0.03), glowMat, 0, 0, 0);
      halo2.rotation.x = Math.PI / 2;
      const coins = pivot(core, 0, 0, 0);
      const coinMat = std(0xfacc15, { metal: 0.3, rough: 0.3, emissive: 0xb45309, ei: 0.6 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const c = add(coins, cyl(r * 0.16, r * 0.16, r * 0.05, 14), coinMat, Math.cos(a) * r * 1.7, Math.sin(a * 2) * r * 0.3, Math.sin(a) * r * 1.7);
        c.rotation.x = Math.PI / 2;
      }
      const cables = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const cp = pivot(core, Math.cos(a) * r * 0.4, -r * 0.65, Math.sin(a) * r * 0.4);
        add(cp, cyl(r * 0.03, r * 0.03, r * 0.8, 6), std(0x334155), 0, -r * 0.4, 0);
        add(cp, sphere(r * 0.06, 6, 6), glowMat, 0, -r * 0.82, 0);
        cables.push(cp);
      }
      height = r * 3.3;
      let spin = 1;
      animate = (en, dt, t) => {
        core.position.y = r * 1.6 + Math.sin(t * 1.5) * r * 0.15;
        halo1.rotation.y += dt * 1.2 * spin;
        halo1.rotation.x = 0.4 + Math.sin(t) * 0.2;
        halo2.rotation.z += dt * 0.9 * spin;
        coins.rotation.y += dt * 1.5 * spin;
        const look = Math.sin(t * 0.9) * r * 0.12;
        iris.position.z = look; pupil.position.z = look * 1.3;
        cables.forEach((c, i) => { c.rotation.x = Math.sin(t * 2 + i) * 0.25; });
      };
      onPhase = () => {
        spin = 3;
        glowMat.color.copy(lin(0xef4444)); glowMat.emissive.copy(lin(0xdc2626));
        iris.material.color.copy(lin(0xf87171)); iris.material.emissive.copy(lin(0xef4444));
      };
    } else if (id === 'boss_pe') {
      // A shark in a top hat, monocle and bow tie, carrying a briefcase of cash
      const sharkMat = std(0x64748b, { rough: 0.4 });
      const bellyMat = std(0xf1f5f9);
      const body = pivot(rig, 0, r * 1.3, 0);
      add(body, sphere(r * 0.8, 20, 16), sharkMat, 0, 0, 0, true).scale.set(1.8, 0.8, 0.85);
      add(body, sphere(r * 0.75, 16, 12), bellyMat, r * 0.15, -r * 0.18, 0).scale.set(1.6, 0.55, 0.75);
      const fin = add(body, cone(r * 0.38, r * 0.85, 4), sharkMat, -r * 0.15, r * 0.8, 0, true);
      fin.scale.set(1, 1, 0.3);
      fin.rotation.z = 0.35;
      const tailP = pivot(body, -r * 1.35, 0, 0);
      const up = add(tailP, cone(r * 0.28, r * 0.85, 4), sharkMat, -r * 0.2, r * 0.32, 0);
      up.scale.set(1, 1, 0.25); up.rotation.z = 0.7;
      const lo = add(tailP, cone(r * 0.22, r * 0.6, 4), sharkMat, -r * 0.15, -r * 0.25, 0);
      lo.scale.set(1, 1, 0.25); lo.rotation.z = Math.PI - 0.7;
      [-1, 1].forEach((s) => {
        const pf = add(body, cone(r * 0.22, r * 0.7, 4), sharkMat, r * 0.35, -r * 0.4, s * r * 0.65);
        pf.scale.set(1, 1, 0.3);
        pf.rotation.x = s * 2.1;
      });
      const eyeMat = basic(0x020617);
      [-1, 1].forEach((s) => add(body, sphere(r * 0.09, 8, 6), eyeMat, r * 1.05, r * 0.18, s * r * 0.42));
      const mono = add(body, torus(r * 0.15, r * 0.025), std(0xfacc15, { metal: 0.35, rough: 0.3, emissive: 0x92400e, ei: 0.4 }), r * 1.08, r * 0.18, r * 0.46);
      mono.rotation.y = 0.5;
      add(body, box(r * 0.5, r * 0.06, r * 0.75), basic(0x450a0a), r * 1.15, -r * 0.18, 0);
      const toothMat = basic(0xffffff);
      for (let i = 0; i < 6; i++) {
        const tooth = add(body, cone(r * 0.05, r * 0.12, 4), toothMat, r * 1.2, -r * 0.1, (i - 2.5) * r * 0.12);
        tooth.rotation.x = Math.PI;
      }
      const hat = pivot(body, r * 0.6, r * 0.62, 0);
      hat.rotation.z = -0.2;
      add(hat, cyl(r * 0.45, r * 0.45, r * 0.05, 18), std(0x020617), 0, 0, 0);
      add(hat, cyl(r * 0.3, r * 0.32, r * 0.6, 18), std(0x020617, { rough: 0.3 }), 0, r * 0.3, 0, true);
      add(hat, cyl(r * 0.325, r * 0.325, r * 0.1, 18), std(0xdc2626), 0, r * 0.08, 0);
      [-1, 1].forEach((s) => {
        const bow = add(body, cone(r * 0.12, r * 0.25, 4), std(0xdc2626), r * 1.0, -r * 0.5, s * r * 0.12);
        bow.rotation.x = s * Math.PI / 2;
      });
      const caseP = pivot(body, r * 0.35, -r * 0.75, r * 0.85);
      add(caseP, box(r * 0.65, r * 0.5, r * 0.18), std(0x14532d), 0, -r * 0.25, 0, true);
      add(caseP, box(r * 0.2, r * 0.08, r * 0.2), std(0xfacc15, { metal: 0.35, rough: 0.3 }), 0, 0.02, 0);
      const cash = pivot(caseP, 0, r * 0.05, 0);
      cash.visible = false;
      for (let i = 0; i < 4; i++) add(cash, box(r * 0.3, r * 0.08, r * 0.14), std(0x22c55e), (i - 1.5) * r * 0.15, i * r * 0.05, 0);
      height = r * 2.8;
      animate = (en, dt, t) => {
        body.position.y = r * 1.3 + Math.sin(t * 1.6) * r * 0.12;
        tailP.rotation.y = Math.sin(t * 5) * 0.45;
        body.rotation.y = Math.sin(t * 5) * 0.06;
        caseP.rotation.x = Math.sin(t * 3) * 0.15;
      };
      onPhase = () => {
        cash.visible = true;
        caseP.scale.setScalar(1.35);
      };
    } else {
      const h = buildHumanoid(rig, r, { suit: e.color });
      height = h.top + r * 0.3;
      animate = (en) => walkAnim(h, en.bob, 0.5);
    }

    // Collect materials for hit flash and stealth fade
    const flashMats = [];
    const fadeMats = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (fadeMats.includes(m)) continue;
        fadeMats.push(m);
        m.userData.baseOpacity = m.opacity;
        if (m.isMeshToonMaterial && m.emissive && m.emissive.getHex() === 0) flashMats.push(m);
      }
    });
    if (e.stealth) {
      for (const m of fadeMats) { m.transparent = true; m.opacity = 0.2; }
    }
    e.flashMats = flashMats;
    e.fadeMats = fadeMats;
    e.barY = height + 0.18;

    // Translucent hex NDA shield dome (also used by the Surprise Audit modifier)
    if (e.maxShield > 0) {
      const shR = Math.max(r * 1.55, height * 0.55);
      const sh = new THREE.Mesh(
        G(`shield${shR.toFixed(3)}`, () => new THREE.IcosahedronGeometry(shR, 1)),
        new window.TD.Cel.Material({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false })
      );
      sh.position.y = height * 0.48;
      const wire = new THREE.Mesh(
        G(`shieldw${shR.toFixed(3)}`, () => new THREE.IcosahedronGeometry(shR * 1.02, 1)),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.45 })
      );
      sh.add(wire);
      g.add(sh);
      e.shieldMesh = sh;
    }

    g.userData.animate = animate;
    g.userData.onPhase = onPhase;
    g.position.set(gxToWx(e.x), 0.02, gyToWz(e.y));
    return g;
  }

  // Gold rank stars that orbit a veteran tower
  function buildRankStars(rank) {
    const grp = new THREE.Group();
    const mat = new window.TD.Cel.Material({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.25 });
    for (let i = 0; i < rank; i++) {
      const a = (i / rank) * Math.PI * 2;
      const s = new THREE.Mesh(G('rankstar', () => new THREE.OctahedronGeometry(0.07, 0)), mat);
      s.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
      s.scale.set(1, 1.4, 1);
      grp.add(s);
    }
    return grp;
  }

  return {
    getTextures,
    buildPathRibbon,
    buildCubicleWall,
    buildPlatform,
    buildPropMesh,
    buildEspressoMesh,
    buildTowerMesh,
    buildEnemyMesh,
    buildRankStars
  };
})();
