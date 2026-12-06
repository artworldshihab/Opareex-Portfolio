/* ==========================================================================
   OPAREEX HERO ENGINES — 4 MODULAR 120FPS 3D WORLDS (HALO, FACET, CUBE, VALLEY)
   ========================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mountHeroEngine(stageEl, initialMode = 'halo', speedScale = 1) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const glCanvas = document.createElement('canvas');
  const fxCanvas = document.createElement('canvas');
  glCanvas.id = 'hero-gl';
  fxCanvas.id = 'hero-fx';
  Object.assign(glCanvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
  Object.assign(fxCanvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', mixBlendMode: 'screen' });

  stageEl.innerHTML = '';
  stageEl.appendChild(glCanvas);
  stageEl.appendChild(fxCanvas);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return { setMode() {}, setSpeed() {}, triggerAction() {}, destroy() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  let cleanupMode = () => {};
  let rafId = 0;
  let currentMode = initialMode || 'halo';
  let speed = Number(speedScale) || 1;
  let triggerFn = null;

  const pointer = { x: window.innerWidth * 0.65, y: window.innerHeight * 0.45, nx: 0.3, ny: 0.1, inside: false };

  function onPointerMove(e) {
    const r = stageEl.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.nx = (pointer.x / Math.max(1, r.width)) * 2 - 1;
    pointer.ny = -((pointer.y / Math.max(1, r.height)) * 2 - 1);
    pointer.inside = true;
  }
  function onPointerLeave() { pointer.inside = false; }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  stageEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // ENGINE A: HALO PRISM + RAINBOW
  function startHalo() {
    const scene = new THREE.Scene();
    scene.environment = envTex;
    scene.environmentIntensity = 0.85;

    let W = stageEl.clientWidth || window.innerWidth;
    let H = stageEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(44, W / H, 0.1, 2000);
    const fxCtx = fxCanvas.getContext('2d');

    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const key = new THREE.DirectionalLight(0xf4f3ee, 2.2);
    key.position.set(4, 6, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xc9f300, 1.4);
    rim.position.set(-6, -2, 4);
    scene.add(rim);

    function makePrism(side = 2.6, depth = 1.45) {
      const R = side / Math.sqrt(3);
      const pts = [
        new THREE.Vector2(0, R),
        new THREE.Vector2(side / 2, -R / 2),
        new THREE.Vector2(-side / 2, -R / 2)
      ];
      const shape = new THREE.Shape();
      const rad = 0.12;
      for (let i = 0; i < 3; i++) {
        const prev = pts[(i + 2) % 3];
        const curr = pts[i];
        const next = pts[(i + 1) % 3];
        const v1 = prev.clone().sub(curr).normalize().multiplyScalar(rad);
        const v2 = next.clone().sub(curr).normalize().multiplyScalar(rad);
        const p1 = curr.clone().add(v1);
        const p2 = curr.clone().add(v2);
        if (i === 0) shape.moveTo(p1.x, p1.y);
        else shape.lineTo(p1.x, p1.y);
        shape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.07,
        bevelSegments: 5,
        curveSegments: 12
      });
      geo.center();
      return geo;
    }

    const prismGeo = makePrism(2.6, 1.5);
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0x161920,
      roughness: 0.07,
      metalness: 0.02,
      transmission: 0.9,
      ior: 1.56,
      thickness: 2.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 0.55,
      iridescenceIOR: 1.32,
      envMapIntensity: 1.3
    });
    const prism = new THREE.Mesh(prismGeo, prismMat);
    scene.add(prism);

    const WAVES = [];
    for (let i = 0; i < 42; i++) {
      const t = i / 41;
      const wl = 415 + t * 270;
      const um = wl / 1000;
      const ior = 1.24 + 0.095 / (um * um);
      const hue = 270 - t * 265;
      WAVES.push({ ior, color: `hsla(${hue}, 96%, 62%, 0.24)` });
    }

    const motes = Array.from({ length: 45 }, () => ({
      t: Math.random(),
      off: (Math.random() - 0.5) * 34,
      r: 0.7 + Math.random() * 1.4,
      ph: Math.random() * 6.28
    }));

    function layout() {
      W = stageEl.clientWidth || window.innerWidth;
      H = stageEl.clientHeight || window.innerHeight;
      renderer.setSize(W, H);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      fxCanvas.width = Math.floor(W * dpr);
      fxCanvas.height = Math.floor(H * dpr);
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      camera.aspect = W / H;
      const mobile = W < 860;
      const cx = mobile ? W * 0.5 : W * 0.69;
      const cy = mobile ? H * 0.68 : H * 0.5;
      camera.position.set(0, 0, 8.2);
      camera.setViewOffset(W, H, W * 0.5 - cx, H * 0.5 - cy, W, H);
      camera.updateProjectionMatrix();
    }
    layout();
    window.addEventListener('resize', layout, { passive: true });

    function intersectSeg(ox, oy, dx, dy, ax, ay, bx, by) {
      const sx = bx - ax, sy = by - ay;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-6) return null;
      const qpx = ax - ox, qpy = ay - oy;
      const t = (qpx * sy - qpy * sx) / denom;
      const u = (qpx * dy - qpy * dx) / denom;
      if (t > 0.5 && u >= 0 && u <= 1) return { t, x: ox + dx * t, y: oy + dy * t };
      return null;
    }

    function refract2D(dx, dy, nx, ny, eta) {
      const dot = dx * nx + dy * ny;
      const k = 1 - eta * eta * (1 - dot * dot);
      if (k < 0) return null;
      const sq = Math.sqrt(k);
      return { x: eta * dx - (eta * dot + sq) * nx, y: eta * dy - (eta * dot + sq) * ny };
    }

    let aimX = 0.5, aimY = 0.48;
    let orbX = 0, orbY = 0;
    let prev = performance.now();

    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) { prev = now; return; }
      const dt = Math.min((now - prev) / 1000, 0.05) * speed;
      prev = now;
      const tSec = now * 0.001 * speed;

      const mobile = W < 860;
      const tx = pointer.inside && !mobile ? Math.max(0.05, Math.min(0.95, pointer.x / W)) : 0.5 + Math.sin(tSec * 0.4) * 0.28;
      const ty = pointer.inside && !mobile ? Math.max(0.05, Math.min(0.95, pointer.y / H)) : 0.48 + Math.cos(tSec * 0.55) * 0.24;

      const k = 1 - Math.exp(-8 * dt);
      aimX += (tx - aimX) * k;
      aimY += (ty - aimY) * k;

      orbX += ((pointer.inside ? pointer.nx * 0.14 : Math.sin(tSec * 0.35) * 0.06) - orbX) * k;
      orbY += ((pointer.inside ? pointer.ny * 0.1 : Math.cos(tSec * 0.3) * 0.05) - orbY) * k;

      prism.rotation.set(0.18 + orbY * 0.85, -0.28 + orbX * 1.15, Math.sin(tSec * 0.35) * 0.04);
      renderer.render(scene, camera);

      fxCtx.clearRect(0, 0, W, H);
      const cx = mobile ? W * 0.5 : W * 0.69;
      const cy = mobile ? H * 0.68 : H * 0.5;
      const S = mobile ? Math.min(W * 0.58, H * 0.32) : Math.min(W * 0.3, H * 0.52);
      const R = S / Math.sqrt(3);

      const vTop = { x: cx, y: cy - R };
      const vRight = { x: cx + S * 0.5, y: cy + R * 0.5 };
      const vLeft = { x: cx - S * 0.5, y: cy + R * 0.5 };

      const uEntry = 0.2 + aimX * 0.58;
      const ex = vTop.x + (vRight.x - vTop.x) * uEntry;
      const ey = vTop.y + (vRight.y - vTop.y) * uEntry;

      const incAngle = -0.35 + aimY * 0.95;
      const nRight = { x: Math.sqrt(3) / 2, y: -0.5 };
      const inDx = -nRight.x * Math.cos(incAngle) + nRight.y * Math.sin(incAngle);
      const inDy = -nRight.y * Math.cos(incAngle) - nRight.x * Math.sin(incAngle);
      const far = Math.hypot(W, H) * 0.8;
      const srcX = ex - inDx * far;
      const srcY = ey - inDy * far;

      fxCtx.save();
      fxCtx.globalCompositeOperation = 'lighter';
      fxCtx.lineCap = 'round';

      fxCtx.strokeStyle = 'rgba(244, 243, 238, 0.16)';
      fxCtx.lineWidth = 14;
      fxCtx.beginPath(); fxCtx.moveTo(srcX, srcY); fxCtx.lineTo(ex, ey); fxCtx.stroke();

      fxCtx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      fxCtx.lineWidth = 3.2;
      fxCtx.beginPath(); fxCtx.moveTo(srcX, srcY); fxCtx.lineTo(ex, ey); fxCtx.stroke();

      motes.forEach((m) => {
        m.t = (m.t + dt * 0.08) % 1;
        const mxp = srcX + (ex - srcX) * (0.35 + m.t * 0.65);
        const myp = srcY + (ey - srcY) * (0.35 + m.t * 0.65) + m.off * (1 - m.t * 0.6);
        const alpha = (0.35 + 0.4 * Math.sin(tSec * 2.5 + m.ph)) * Math.sin(m.t * Math.PI);
        fxCtx.fillStyle = `rgba(244, 243, 238, ${Math.max(0, alpha * 0.65)})`;
        fxCtx.beginPath(); fxCtx.arc(mxp, myp, m.r, 0, Math.PI * 2); fxCtx.fill();
      });

      const nLeft = { x: -Math.sqrt(3) / 2, y: -0.5 };
      const nBase = { x: 0, y: 1 };

      WAVES.forEach((wv) => {
        const r1 = refract2D(inDx, inDy, nRight.x, nRight.y, 1 / wv.ior);
        if (!r1) return;
        let hit = intersectSeg(ex, ey, r1.x, r1.y, vTop.x, vTop.y, vLeft.x, vLeft.y);
        let exitN = nLeft;
        if (!hit) {
          hit = intersectSeg(ex, ey, r1.x, r1.y, vLeft.x, vLeft.y, vRight.x, vRight.y);
          exitN = nBase;
        }
        if (!hit) return;

        fxCtx.strokeStyle = wv.color;
        fxCtx.lineWidth = 3.5;
        fxCtx.beginPath(); fxCtx.moveTo(ex, ey); fxCtx.lineTo(hit.x, hit.y); fxCtx.stroke();

        const r2 = refract2D(r1.x, r1.y, -exitN.x, -exitN.y, wv.ior);
        if (!r2) return;
        const endX = hit.x + r2.x * far;
        const endY = hit.y + r2.y * far;
        const grad = fxCtx.createLinearGradient(hit.x, hit.y, hit.x + r2.x * S * 2.6, hit.y + r2.y * S * 2.6);
        grad.addColorStop(0, wv.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        fxCtx.strokeStyle = grad;
        fxCtx.lineWidth = 9;
        fxCtx.beginPath(); fxCtx.moveTo(hit.x, hit.y); fxCtx.lineTo(endX, endY); fxCtx.stroke();
      });

      const glint = fxCtx.createRadialGradient(ex, ey, 0, ex, ey, 28);
      glint.addColorStop(0, 'rgba(255,255,255,0.9)');
      glint.addColorStop(0.4, 'rgba(201,243,0,0.35)');
      glint.addColorStop(1, 'rgba(0,0,0,0)');
      fxCtx.fillStyle = glint;
      fxCtx.beginPath(); fxCtx.arc(ex, ey, 28, 0, Math.PI * 2); fxCtx.fill();

      fxCtx.restore();
    }
    rafId = requestAnimationFrame(frame);

    cleanupMode = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', layout);
      prismGeo.dispose();
      prismMat.dispose();
    };
  }

  // ENGINE B: FACET SHARDS
  function startFacet() {
    const scene = new THREE.Scene();
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;

    let W = stageEl.clientWidth || window.innerWidth;
    let H = stageEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(32, W / H, 10, 4000);
    const fxCtx = fxCanvas.getContext('2d');
    fxCtx.clearRect(0, 0, W, H);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xdce8ff, 2.0);
    key.position.set(-400, 600, 800);
    scene.add(key);
    const limeRim = new THREE.DirectionalLight(0xc9f300, 1.3);
    limeRim.position.set(500, -300, 400);
    scene.add(limeRim);

    const slabGroup = new THREE.Group();
    scene.add(slabGroup);

    const cellsDef = [
      [[0,0],[0.34,0],[0.385,0.68],[0.26,1],[0,1]],
      [[0.34,0],[0.62,0],[0.52,0.58],[0.385,0.68]],
      [[0.62,0],[0.86,0],[0.74,0.48],[0.52,0.58]],
      [[0.385,0.68],[0.52,0.58],[0.74,0.48],[0.85,1],[0.26,1]],
      [[0.86,0],[1,0],[1,1],[0.85,1],[0.74,0.48]]
    ];

    function makeShardMesh(normPts, pw, ph) {
      let cx = 0, cy = 0;
      const pts = normPts.map(([nx, ny]) => {
        const x = (nx - 0.5) * pw;
        const y = (0.5 - ny) * ph;
        cx += x; cy += y;
        return new THREE.Vector2(x, y);
      });
      cx /= pts.length; cy /= pts.length;

      const shape = new THREE.Shape();
      const insetScale = 0.94;
      const localPts = pts.map((p) => p.clone().sub(new THREE.Vector2(cx, cy)).multiplyScalar(insetScale));
      const r = 14;
      for (let i = 0; i < localPts.length; i++) {
        const prev = localPts[(i - 1 + localPts.length) % localPts.length];
        const curr = localPts[i];
        const next = localPts[(i + 1) % localPts.length];
        const v1 = prev.clone().sub(curr).normalize().multiplyScalar(r);
        const v2 = next.clone().sub(curr).normalize().multiplyScalar(r);
        const p1 = curr.clone().add(v1);
        const p2 = curr.clone().add(v2);
        if (i === 0) shape.moveTo(p1.x, p1.y);
        else shape.lineTo(p1.x, p1.y);
        shape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
      }
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 18,
        bevelEnabled: true,
        bevelThickness: 4,
        bevelSize: 3.5,
        bevelSegments: 3
      });
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0x17181d,
        roughness: 0.28,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
        iridescence: 0.58,
        iridescenceIOR: 1.32,
        iridescenceThicknessRange: [240, 620],
        envMapIntensity: 1.1
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, cy, 0);
      return {
        mesh, geo, mat, baseX: cx, baseY: cy, lift: 0, vLift: 0,
        shatterVec: new THREE.Vector3((cx / pw) * 650, (cy / ph) * 520 - 120, 420 + Math.random() * 280),
        rotAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      };
    }

    let shards = [];
    function buildShards() {
      shards.forEach((s) => { slabGroup.remove(s.mesh); s.geo.dispose(); s.mat.dispose(); });
      const mobile = W < 860;
      const pw = mobile ? W * 0.88 : Math.min(W * 0.44, 620);
      const ph = mobile ? H * 0.34 : Math.min(H * 0.58, 440);
      shards = cellsDef.map((c) => {
        const s = makeShardMesh(c, pw, ph);
        slabGroup.add(s.mesh);
        return s;
      });
    }

    function layout() {
      W = stageEl.clientWidth || window.innerWidth;
      H = stageEl.clientHeight || window.innerHeight;
      renderer.setSize(W, H);
      camera.aspect = W / H;
      const D = (H / 2) / Math.tan((32 * Math.PI) / 360);
      camera.position.set(0, 0, D);
      const mobile = W < 860;
      const cx = mobile ? W * 0.5 : W * 0.69;
      const cy = mobile ? H * 0.72 : H * 0.5;
      camera.setViewOffset(W, H, W * 0.5 - cx, H * 0.5 - cy, W, H);
      camera.updateProjectionMatrix();
      buildShards();
    }
    layout();
    window.addEventListener('resize', layout, { passive: true });

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let shattered = false;
    let shatterProg = 0;

    triggerFn = () => { shattered = !shattered; };
    stageEl.addEventListener('click', triggerFn);

    let prev = performance.now();
    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) { prev = now; return; }
      const dt = Math.min((now - prev) / 1000, 0.05) * speed;
      prev = now;

      const kTilt = 1 - Math.exp(-7 * dt);
      const tRY = pointer.inside ? pointer.nx * 0.14 - 0.03 : Math.sin(now * 0.0005) * 0.08;
      const tRX = pointer.inside ? -pointer.ny * 0.1 + 0.02 : Math.cos(now * 0.0004) * 0.06;
      slabGroup.rotation.y += (tRY - slabGroup.rotation.y) * kTilt;
      slabGroup.rotation.x += (tRX - slabGroup.rotation.x) * kTilt;

      shatterProg += ((shattered ? 1 : 0) - shatterProg) * (1 - Math.exp(-4.5 * dt));

      let hovered = null;
      if (pointer.inside && !shattered) {
        ndc.set(pointer.nx, pointer.ny);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(shards.map((s) => s.mesh));
        if (hits.length > 0) hovered = hits[0].object;
      }

      shards.forEach((s) => {
        const isHov = hovered === s.mesh;
        const targetLift = isHov ? 46 : 0;
        s.vLift += ((targetLift - s.lift) * 170 - s.vLift * 19) * dt;
        s.lift += s.vLift * dt;

        s.mat.iridescence = isHov ? 1.0 : 0.55;
        s.mat.envMapIntensity = isHov ? 1.9 : 1.05;

        const sh = shatterProg * shatterProg;
        s.mesh.position.set(
          s.baseX + s.shatterVec.x * sh,
          s.baseY + s.shatterVec.y * sh,
          s.lift + s.shatterVec.z * sh
        );
        s.mesh.rotation.set(
          s.rotAxis.x * sh * 2.4 + (isHov ? -pointer.ny * 0.14 : 0),
          s.rotAxis.y * sh * 2.4 + (isHov ? pointer.nx * 0.14 : 0),
          s.rotAxis.z * sh * 2.0
        );
      });

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(frame);

    cleanupMode = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', layout);
      stageEl.removeEventListener('click', triggerFn);
      shards.forEach((s) => { s.geo.dispose(); s.mat.dispose(); });
    };
  }

  // ENGINE C: DESIGN WORLD CUBE
  function startCube() {
    const scene = new THREE.Scene();
    scene.environment = envTex;
    scene.environmentIntensity = 1.1;

    let W = stageEl.clientWidth || window.innerWidth;
    let H = stageEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
    const fxCtx = fxCanvas.getContext('2d');
    fxCtx.clearRect(0, 0, W, H);

    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-3, 5, 6);
    scene.add(key);
    const limeL = new THREE.DirectionalLight(0xc9f300, 1.8);
    limeL.position.set(5, -3, 3);
    scene.add(limeL);

    const textCanvas = document.createElement('canvas');
    textCanvas.width = 1024; textCanvas.height = 512;
    const tctx = textCanvas.getContext('2d');
    tctx.fillStyle = '#07080a';
    tctx.fillRect(0, 0, 1024, 512);
    tctx.fillStyle = '#f4f3ee';
    tctx.font = '900 138px "Archivo Black", sans-serif';
    tctx.textAlign = 'center';
    tctx.fillText('OPAREEX', 512, 230);
    tctx.fillStyle = '#c9f300';
    tctx.font = '900 96px "Archivo Black", sans-serif';
    tctx.fillText('DIGITAL LAB', 512, 345);

    const bgTex = new THREE.CanvasTexture(textCanvas);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgPlaneGeo = new THREE.PlaneGeometry(7.2, 3.6);
    const bgPlaneMat = new THREE.MeshBasicMaterial({ map: bgTex, transparent: true, opacity: 0.92 });
    const bgPlane = new THREE.Mesh(bgPlaneGeo, bgPlaneMat);
    bgPlane.position.set(0, 0, -2.5);
    scene.add(bgPlane);

    const cubeGeo = new RoundedBoxGeometry(2.1, 2.1, 2.1, 8, 0.22);
    const cubeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0.0,
      transmission: 0.97,
      ior: 1.48,
      thickness: 2.6,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.85,
      iridescenceIOR: 1.35,
      attenuationColor: new THREE.Color(0xdcf56c),
      attenuationDistance: 4.5
    });
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    cube.rotation.set(-0.42, 0.62, 0.18);
    scene.add(cube);

    function layout() {
      W = stageEl.clientWidth || window.innerWidth;
      H = stageEl.clientHeight || window.innerHeight;
      renderer.setSize(W, H);
      camera.aspect = W / H;
      const mobile = W < 860;
      const cx = mobile ? W * 0.5 : W * 0.69;
      const cy = mobile ? H * 0.68 : H * 0.5;
      camera.position.set(0, 0, 10);
      camera.setViewOffset(W, H, W * 0.5 - cx, H * 0.5 - cy, W, H);
      camera.updateProjectionMatrix();
    }
    layout();
    window.addEventListener('resize', layout, { passive: true });

    let dragging = false, lx = 0, ly = 0, vx = 0.004, vy = 0.002;
    function onDown(e) { dragging = true; lx = e.clientX; ly = e.clientY; }
    function onMove(e) {
      if (!dragging) return;
      vx = (e.clientX - lx) * 0.008;
      vy = (e.clientY - ly) * 0.008;
      lx = e.clientX; ly = e.clientY;
    }
    function onUp() { dragging = false; }
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    let prev = performance.now();
    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) { prev = now; return; }
      const dt = Math.min((now - prev) / 1000, 0.05) * speed;
      prev = now;
      if (!dragging && !reducedMotion) {
        vx = vx * Math.pow(0.94, dt * 60) + 0.0032 * (1 - Math.pow(0.94, dt * 60));
        vy = vy * Math.pow(0.94, dt * 60) + 0.0011 * (1 - Math.pow(0.94, dt * 60));
      }
      cube.rotation.y += vx;
      cube.rotation.x += vy;
      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(frame);

    cleanupMode = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', layout);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      cubeGeo.dispose(); cubeMat.dispose(); bgPlaneGeo.dispose(); bgPlaneMat.dispose(); bgTex.dispose();
    };
  }

  // ENGINE D: NIGHT VALLEY MEADOW
  function startValley() {
    const scene = new THREE.Scene();
    let W = stageEl.clientWidth || window.innerWidth;
    let H = stageEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(52, W / H, 0.1, 140);
    const fxCtx = fxCanvas.getContext('2d');
    fxCtx.clearRect(0, 0, W, H);

    const COUNT = 4500, LOOP = 110;
    const pos = new Float32Array(COUNT * 3), seeds = new Float32Array(COUNT), colors = new Float32Array(COUNT * 3);
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const cLime = new THREE.Color('#c9f300'), cCream = new THREE.Color('#f4f3ee'), cSlate = new THREE.Color('#39423a');

    for (let i = 0; i < COUNT; i++) {
      const sign = rnd() > 0.5 ? 1 : -1;
      const dist = Math.pow(rnd(), 0.78) * 26;
      pos[i * 3] = sign * (1.2 + dist);
      pos[i * 3 + 1] = Math.pow(Math.max(0, dist - 2) * 0.11, 1.65) + (rnd() - 0.5) * 0.5 - 0.5;
      pos[i * 3 + 2] = rnd() * LOOP;
      seeds[i] = rnd();
      const p = rnd(), col = p > 0.7 ? cLime : p > 0.3 ? cCream : cSlate;
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const uniforms = {
      uTime: { value: 0 }, uCamZ: { value: 0 },
      uMouse: { value: new THREE.Vector2(99, 99) }, uAspect: { value: W / H },
      uPR: { value: Math.min(window.devicePixelRatio || 1, 1.5) }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSeed; attribute vec3 aColor;
        uniform float uTime, uCamZ, uAspect, uPR; uniform vec2 uMouse;
        varying vec3 vCol; varying float vAlpha, vGlow;
        void main() {
          float z = uCamZ + mod(position.z - uCamZ + 96.0, 110.0) - 96.0;
          vec3 p = vec3(sin(z * 0.034) * 5.2 + position.x + sin(uTime * 0.7 + aSeed * 15.0) * 0.15, position.y, z);
          float ang = aSeed * 6.2831;
          p += vec3(cos(ang) * 3.5, 1.8 + sin(aSeed * 12.0 + uTime) * 1.4, sin(ang) * 2.0) * uDisperse;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float depth = -mv.z;
          vec4 clip = projectionMatrix * mv;
          vec2 diff = (clip.xy / max(clip.w, 0.001)) - uMouse; diff.x *= uAspect;
          float inf = smoothstep(0.36, 0.0, length(diff)) * step(0.2, depth);
          clip.xy += normalize(diff + vec2(0.0001)) * vec2(1.0 / uAspect, 1.0) * inf * 0.12 * clip.w;
          gl_Position = clip;
          gl_PointSize = (1.5 + aSeed * 1.8) * uPR * (150.0 / max(depth, 2.0)) * (1.0 + inf * 0.5);
          vCol = aColor; vGlow = inf;
          vAlpha = smoothstep(1.0, 4.5, depth) * smoothstep(95.0, 40.0, depth) * 0.85;
        }
      `,
      fragmentShader: `
        varying vec3 vCol; varying float vAlpha, vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.1, d) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vCol, vec3(0.79, 0.95, 0.0), vGlow * 0.85), a);
        }
      `
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);

    function layout() {
      W = stageEl.clientWidth || window.innerWidth;
      H = stageEl.clientHeight || window.innerHeight;
      renderer.setSize(W, H);
      camera.aspect = W / H;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      uniforms.uAspect.value = W / H;
    }
    layout();
    window.addEventListener('resize', layout, { passive: true });

    let scrollPos = 0, prev = performance.now();
    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) { prev = now; return; }
      const dt = Math.min((now - prev) / 1000, 0.05) * speed;
      prev = now;
      scrollPos += 1.35 * dt;
      const cz = -scrollPos - window.scrollY * 0.01;
      uniforms.uMouse.value.set(pointer.nx, pointer.ny);
      uniforms.uTime.value = now * 0.001;
      uniforms.uCamZ.value = cz;
      camera.position.set(Math.sin(cz * 0.034) * 5.2 + pointer.nx * 0.5, 2.2 + pointer.ny * 0.3, cz);
      camera.lookAt(Math.sin((cz - 18) * 0.034) * 5.2 + pointer.nx, 1.1 + pointer.ny * 0.45, cz - 18);
      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(frame);

    cleanupMode = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', layout);
      geo.dispose(); mat.dispose();
    };
  }

  function setMode(mode) {
    cleanupMode();
    triggerFn = null;
    currentMode = mode;
    if (mode === 'facet') startFacet();
    else if (mode === 'cube') startCube();
    else if (mode === 'valley') startValley();
    else startHalo();
  }

  setMode(currentMode);

  return {
    setMode,
    setSpeed(s) { speed = Number(s) || 1; },
    triggerAction() { if (triggerFn) triggerFn(); },
    destroy() {
      cleanupMode();
      window.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    }
  };
}
