window.TD = window.TD || {};

// Cel-shading: a toon material with three hard light bands, and a screen pass that draws ink outlines.
window.TD.Cel = (function () {
  // Light ramp: shadow, mid-tone, lit
  const ramp = new THREE.DataTexture(new Uint8Array([
    95, 95, 95, 255,
    175, 175, 175, 255,
    255, 255, 255, 255
  ]), 3, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;

  // Takes the same parameters as MeshStandardMaterial. The toon material has no roughness or metalness.
  // Hex colors in the game are sRGB, so they are converted to linear here. Color objects are used as given.
  class Material extends THREE.MeshToonMaterial {
    constructor(params) {
      const p = Object.assign({}, params);
      for (const key of ['color', 'emissive']) {
        if (typeof p[key] === 'number' || typeof p[key] === 'string') p[key] = new THREE.Color(p[key]).convertSRGBToLinear();
      }
      delete p.roughness;
      delete p.metalness;
      delete p.envMapIntensity;
      super(p);
      this.gradientMap = ramp;
    }
  }

  // The scene renders straight to the screen, so the browser's MSAA smooths all edges.
  // A cheap pass first writes view-space normals and depth. A full-screen quad then draws ink on top
  // where the depth bends sharply (silhouettes) or the surface normal turns (creases on boxes).
  // (A multisampled render target does not work here: three.js r147 does not resolve its depth texture.)
  function createOutlinePass(renderer) {
    const depthTarget = new THREE.WebGLRenderTarget(1, 1);
    depthTarget.depthTexture = new THREE.DepthTexture(1, 1);
    depthTarget.depthTexture.type = THREE.UnsignedIntType;
    // Two-sided, so open shapes seen from behind (the firewall's radar dish) still count
    const normalPass = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });

    const material = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: depthTarget.depthTexture },
        tNormal: { value: depthTarget.texture },
        texel: { value: new THREE.Vector2(1, 1) },
        near: { value: 0.1 },
        far: { value: 100 },
        ink: { value: new THREE.Color(0x0b1220) },
        strength: { value: 0.85 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDepth;
        uniform sampler2D tNormal;
        uniform vec2 texel;
        uniform float near;
        uniform float far;
        uniform vec3 ink;
        uniform float strength;
        varying vec2 vUv;

        float viewZ(vec2 uv) {
          float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
          return (2.0 * near * far) / (far + near - z * (far - near));
        }
        // Second difference: zero on flat or sloped planes, large at depth steps and creases
        float edgeAt(vec2 o, float z) {
          float lap = abs(viewZ(vUv - vec2(o.x, 0.0)) + viewZ(vUv + vec2(o.x, 0.0)) - 2.0 * z)
                    + abs(viewZ(vUv - vec2(0.0, o.y)) + viewZ(vUv + vec2(0.0, o.y)) - 2.0 * z);
          return smoothstep(0.004, 0.012, lap / z);
        }
        vec3 normalAt(vec2 uv) {
          return texture2D(tNormal, uv).xyz * 2.0 - 1.0;
        }
        // Creases: the normal turns sharply between neighbouring pixels
        float creaseAt(vec2 o) {
          vec3 n = normalAt(vUv);
          float d = 0.0;
          d = max(d, 1.0 - dot(n, normalAt(vUv + vec2(o.x, 0.0))));
          d = max(d, 1.0 - dot(n, normalAt(vUv - vec2(o.x, 0.0))));
          d = max(d, 1.0 - dot(n, normalAt(vUv + vec2(0.0, o.y))));
          d = max(d, 1.0 - dot(n, normalAt(vUv - vec2(0.0, o.y))));
          return smoothstep(0.25, 0.45, d);
        }

        void main() {
          float z = viewZ(vUv);
          // Two sample distances give the line a soft edge
          float edge = 0.5 * edgeAt(texel, z) + 0.5 * edgeAt(texel * 0.5, z);
          edge = max(edge, 0.8 * creaseAt(texel * 0.5));
          // No outlines against the empty background
          if (z > far * 0.95) edge = 0.0;
          gl_FragColor = vec4(ink, edge * strength);
        }
      `,
      transparent: true,
      toneMapped: false,
      depthTest: false,
      depthWrite: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const postScene = new THREE.Scene();
    postScene.add(quad);
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const hidden = [];

    return {
      setSize(w, h, dpr) {
        const pw = Math.max(1, Math.floor(w * dpr));
        const ph = Math.max(1, Math.floor(h * dpr));
        depthTarget.setSize(pw, ph);
        // Lines are about 1.6 CSS pixels wide on every screen
        material.uniforms.texel.value.set(1.6 * dpr / pw, 1.6 * dpr / ph);
      },
      render(scene, camera) {
        material.uniforms.near.value = camera.near;
        material.uniforms.far.value = camera.far;

        // Normal and depth pass: objects that do not write depth (rings, previews, glows) get no outline
        scene.traverseVisible((o) => {
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (m && m.depthWrite === false) hidden.push(o);
        });
        for (const o of hidden) o.visible = false;
        const autoShadow = renderer.shadowMap.autoUpdate;
        const background = scene.background;
        renderer.shadowMap.autoUpdate = false;
        scene.overrideMaterial = normalPass;
        scene.background = null;
        renderer.setRenderTarget(depthTarget);
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        scene.background = background;
        renderer.shadowMap.autoUpdate = autoShadow;
        for (const o of hidden) o.visible = true;
        hidden.length = 0;

        // Color pass to the screen, then ink on top
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        renderer.render(postScene, postCamera);
        renderer.autoClear = autoClear;
      }
    };
  }

  return { Material, createOutlinePass };
})();
