/* 3D background for the slides (three.js / WebGL).
   Real streaming-app icons as glossy 3D tiles. Every slide has its own formation
   (orbit, tunnel, wall, sphere, helix, feed, fall, split, vortex, ring, drift); on a
   slide change every tile flips and swoops into its new place while the camera moves.
   Formations are placed by screen position, to the right of the slide text.
   API: WORLD.init(canvas) -> true when WebGL works; WORLD.slide(n); WORLD.theme('warm'|'cool');
        WORLD.bg([r,g,b]). */
(function () {
  'use strict';
  var WORLD = { ok: false };
  window.WORLD = WORLD;
  var T = window.THREE, ICONS = window.OTT_ICONS;
  if (!T || !ICONS) return;

  var TAU = Math.PI * 2, TAN = Math.tan(20 * Math.PI / 180), ASP = 16 / 9;
  var renderer, scene, camera, clock, rim, glow, pGeo, pSpeed = [];
  var tiles = [], N = ICONS.length * 3;
  var formation = 0, trans = null, lastSlide = -1, burst = 0, camKick = 0, camDir = 1;
  var camPos = new T.Vector3(0, 0.6, 14), camLook = new T.Vector3(2.8, 0, -1);
  var camPosT = camPos.clone(), camLookT = camLook.clone();
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var bgCol = new T.Color('#F7F5EF'), bgColT = bgCol.clone();
  var rimCol = new T.Color('#E8763A'), rimColT = rimCol.clone();
  var glowCol = new T.Color('#F2A36B'), glowColT = glowCol.clone();
  var glowPos = new T.Vector3(5, 0.3, -7), glowPosT = glowPos.clone();
  var E = new T.Euler(), V = new T.Vector3(), QS = new T.Quaternion();
  var AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0), AZ = new T.Vector3(0, 0, 1);
  var tp = new T.Vector3(), tq = new T.Quaternion(), out = { s: 1 };
  var FACE_GLOW = 0.52, dpr = 1, perfN = 0, perfAcc = 0;

  function rnd(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function damp(rate, dt) { return 1 - Math.pow(1 - rate, dt * 60); }   // same feel at any frame rate

  /* ---------- formations: f(i, t, p, q, out), positions relative to the formation's anchor ---------- */
  function orbit(i, t, p, q, o) {            // cover: apps circling the phone
    var ring = i % 3, k = Math.floor(i / 3), n = Math.ceil(N / 3);
    var R = [2.9, 4.0, 5.1][ring], sp = [0.24, -0.16, 0.11][ring], tilt = 0.42 + ring * 0.12;
    var a = k / n * TAU + t * sp + ring * 0.7, x = Math.cos(a) * R, z = Math.sin(a) * R;
    p.set(x, -z * Math.sin(tilt) + Math.sin(t * 0.8 + k) * 0.12, z * Math.cos(tilt));
    E.set(Math.sin(t * 0.6 + i) * 0.25, Math.cos(t * 0.5 + i) * 0.35 - x * 0.05, Math.sin(t * 0.4 + i * 2) * 0.2);
    q.setFromEuler(E); o.s = 0.95;
  }
  function tunnel(i, t, p, q, o) {           // hook: flying at the viewer
    var a = i * 2.39996 + t * 0.18, r = 3.6 + rnd(i, 0) * 2.6;
    var z = ((rnd(i, 1) * 44 + t * 11) % 44) - 38;
    p.set(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.85, z);
    E.set(Math.sin(a) * 0.5, -Math.cos(a) * 0.5, t * 0.9 + i);
    q.setFromEuler(E); o.s = 1.15;
  }
  function wall(i, t, p, q, o) {             // background: a wall of apps
    var cols = 10, c = i % cols, r = Math.floor(i / cols), rows = Math.ceil(N / cols), ang = 0.55;
    var sx = (c - (cols - 1) / 2) * 1.3, sy = ((rows - 1) / 2 - r) * 1.3;
    var w = Math.sin(c * 0.6 + t * 1.8) * 0.4 + Math.cos(r * 0.8 + t * 1.3) * 0.3;
    p.set(sx * Math.cos(ang) + w * Math.sin(ang), sy, -sx * Math.sin(ang) + w * Math.cos(ang));
    E.set(Math.cos(r * 0.8 + t * 1.3) * 0.12, ang + Math.cos(c * 0.6 + t * 1.8) * 0.22, 0);
    q.setFromEuler(E); o.s = 0.95;
  }
  function sphere(i, t, p, q, o) {           // claim: a globe of apps
    var k = i + 0.5, phi = Math.acos(1 - 2 * k / N), th = Math.PI * (1 + Math.sqrt(5)) * k;
    V.set(Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi));
    V.applyAxisAngle(AY, t * 0.28).applyAxisAngle(AX, 0.35);
    p.copy(V).multiplyScalar(3.9);
    q.setFromUnitVectors(AZ, V); o.s = 0.95;
  }
  function helix(i, t, p, q, o) {            // argument 1: copy, repeat
    var s = i % 2, k = Math.floor(i / 2), n = Math.ceil(N / 2);
    var a = k * 0.62 + s * Math.PI + t * 0.6, y = (k / (n - 1) - 0.5) * 13;
    V.set(Math.cos(a), 0, Math.sin(a));
    p.set(V.x * 2.7, y, V.z * 2.7);
    q.setFromUnitVectors(AZ, V); o.s = 0.95;
  }
  function feed(i, t, p, q, o) {             // argument 2: endless autoplay feed
    var cols = 6, c = i % cols, r = Math.floor(i / cols), rows = Math.ceil(N / cols), gap = 1.5, L = rows * gap;
    p.set((c - 2.5) * 1.5, ((r * gap + t * (0.9 + c * 0.25)) % L) - L / 2, -c * 0.5);
    E.set(-0.18, -0.28 + c * 0.04, 0);
    q.setFromEuler(E); o.s = 0.95;
  }
  function fall(i, t, p, q, o) {             // evidence: a slow fall
    var H = 17, y = H / 2 - ((rnd(i, 9) * H + t * (0.55 + rnd(i, 8) * 0.5)) % H);
    p.set((rnd(i, 7) - 0.5) * 6.4 + Math.sin(t * 0.5 + i) * 0.3, y, (rnd(i, 10) - 0.5) * 6);
    E.set(Math.sin(t * 0.6 + i) * 0.6, t * (0.25 + rnd(i, 11) * 0.35) + i, Math.sin(t * 0.4 + i) * 0.35);
    q.setFromEuler(E); o.s = 0.9;
  }
  var SPLIT_L = new T.Vector3(), SPLIT_R = new T.Vector3();
  function split(i, t, p, q, o) {            // counterargument: two sides
    var g = i % 2, k = Math.floor(i / 2), n = Math.ceil(N / 2), c = k % 3, r = Math.floor(k / 3), rows = Math.ceil(n / 3);
    var side = g ? 1 : -1, br = Math.sin(t * 0.9) * 0.35;
    p.copy(g ? SPLIT_R : SPLIT_L);
    p.x += side * (c - 1) * 1.05 - side * br; p.y += (r - (rows - 1) / 2) * 1.25 + Math.sin(t * 0.7 + c + r) * 0.12; p.z += (1 - c) * 1.6;
    E.set(0, -side * 0.8, 0);
    q.setFromEuler(E); o.s = 0.95;
  }
  function vortex(i, t, p, q, o) {           // rebuttal: the pull of the algorithm
    var arm = i % 3, k = Math.floor(i / 3), n = Math.ceil(N / 3);
    var u = (k / n + t * 0.06) % 1, r = 0.8 + u * 8.5, a = arm * TAU / 3 + u * 5.5 + t * 0.25;
    p.set(Math.cos(a) * r, Math.sin(a) * r * 0.5, Math.sin(a) * r * 0.45 - (1 - u) * 2);
    E.set(0.3, 0, a + Math.PI / 2);
    q.setFromEuler(E); o.s = Math.min(1, u * 5) * Math.min(1, (1 - u) * 6) * 1.05;
  }
  function ring(i, t, p, q, o) {             // conclusion: guardrails
    var inner = i % 2, k = Math.floor(i / 2), n = Math.ceil(N / 2);
    var R = inner ? 3.0 : 4.3, a = k / n * TAU + (inner ? -1 : 1) * t * 0.16;
    V.set(Math.cos(a), 0, Math.sin(a)).applyAxisAngle(AX, 0.36);
    p.copy(V).multiplyScalar(R);
    q.setFromUnitVectors(AZ, V); o.s = inner ? 0.8 : 0.9;
  }
  function drift(i, t, p, q, o) {            // references: quiet, far away
    p.set((rnd(i, 1) - 0.5) * 16 + Math.sin(t * 0.15 + i) * 0.5, (rnd(i, 2) - 0.5) * 12 + Math.sin(t * 0.3 + i) * 0.4, (rnd(i, 3) - 0.5) * 10);
    E.set(Math.sin(t * 0.2 + i) * 0.4, Math.cos(t * 0.25 + i) * 0.5 + t * 0.1, 0);
    q.setFromEuler(E); o.s = 1;
  }
  var FORMS = [orbit, tunnel, wall, sphere, helix, feed, fall, split, vortex, ring, drift];
  var CAMS = [
    [[0, 0.6, 14], [2.8, 0, -1]], [[0.4, 0, 14], [2.2, 0, -20]], [[-0.5, 0.2, 14], [2.6, 0, -3]],
    [[0, 0, 14], [2.8, 0.6, -3]], [[0, 0, 15], [2.8, 0, -3]], [[0, -0.4, 14], [2.6, 0.4, -3]],
    [[0, 0, 15], [2.4, 0, -3]], [[0, 0, 15], [0.8, 0, -3]], [[0, 1.6, 14], [2.8, 0, -3]],
    [[0, 1, 14], [2.8, 0, -3]], [[0, 0, 16], [1.5, 0, -6]]
  ];
  // where each formation sits: [screen x %, screen y %, depth] for a 16:9 view, or a fixed world point
  var ANCH = [[76, 50, 18], { w: [2.2, 0, 0] }, { w: [5.4, 0.4, -3] }, [79, 56, 18], { w: [5.6, 0, -3] }, [73, 50, 18],
              [84, 50, 18], null, { w: [5, 0.2, -4] }, [80, 70, 18], [74, 50, 30]];
  var CEN = [], GLOWP = [];
  var SPEED = [0.6, 9, 0.8, 0.6, 0.8, 1.2, 0.5, 0.6, 1.4, 0.5, 0.3];

  // world point seen at screen (sx%, sy%) at the given depth from camera preset k
  function unproject(k, sx, sy, depth) {
    var C = new T.Vector3().fromArray(CAMS[k][0]), L = new T.Vector3().fromArray(CAMS[k][1]);
    var f = L.clone().sub(C).normalize(), r = new T.Vector3().crossVectors(f, AY).normalize(), u = new T.Vector3().crossVectors(r, f);
    return C.addScaledVector(f, depth).addScaledVector(r, (sx / 50 - 1) * depth * TAN * ASP).addScaledVector(u, (1 - sy / 50) * depth * TAN);
  }
  function placeFormations() {
    for (var k = 0; k < FORMS.length; k++) {
      var a = ANCH[k];
      CEN[k] = !a ? new T.Vector3() : a.w ? new T.Vector3().fromArray(a.w) : unproject(k, a[0], a[1], a[2]);
      GLOWP[k] = CEN[k].clone().add(new T.Vector3(0, 0, -4));
    }
    SPLIT_L.copy(unproject(7, 4, 50, 18)); SPLIT_R.copy(unproject(7, 93, 50, 18));
    GLOWP[1].set(2.2, 0, -30); GLOWP[7].copy(SPLIT_R).add(new T.Vector3(0, 0, -4));
  }

  /* ---------- building blocks ---------- */
  function roundedRect(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function dotTexture(inner, outer) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)')); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; return tx;
  }
  // soft photo-studio light for reflections: a bright sky gradient and a few softboxes, no hot spots
  function studio() {
    var s = new T.Scene(), g = new T.SphereGeometry(20, 48, 24), pos = g.attributes.position, cols = [];
    var top = new T.Color(1.2, 1.17, 1.12), mid = new T.Color(0.9, 0.88, 0.86), bot = new T.Color(0.42, 0.4, 0.38), c = new T.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 20;
      if (y > 0) c.copy(mid).lerp(top, y); else c.copy(mid).lerp(bot, -y);
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    function box(w, h, x, y, z, k, tint) {
      var m = new T.MeshBasicMaterial({ color: tint || '#ffffff', side: T.DoubleSide });
      m.color.multiplyScalar(k);
      var b = new T.Mesh(new T.PlaneGeometry(w, h), m); b.position.set(x, y, z); b.lookAt(0, 0, 0); s.add(b);
    }
    box(14, 4, 0, 12, 8, 3.4);
    box(3, 12, -13, 2, 8, 3.0);
    box(3, 10, 13, 1, 4, 2.4, '#FFD9B8');
    box(16, 3, 0, -2, -16, 1.6, '#CFE0FF');
    return s;
  }

  function buildTiles() {
    var shape = roundedRect(1, 1, 0.225);
    var body = new T.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 10 });
    body.center();
    var faceZ = 0.07 + 0.035 + 0.002;
    var face = new T.ShapeGeometry(shape, 10), uv = face.attributes.uv, pos = face.attributes.position;
    for (var j = 0; j < uv.count; j++) uv.setXY(j, pos.getX(j) + 0.5, pos.getY(j) + 0.5);
    var loader = new T.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
    var mats = ICONS.map(function (ic) {
      var bodyMat = new T.MeshPhysicalMaterial({ color: 0x9aa3b2, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 });
      // the logo is mostly emissive so its brand colours stay true; clearcoat adds the glossy sheen
      var faceMat = new T.MeshPhysicalMaterial({ color: 0x8c8c8c, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06,
        emissive: 0xffffff, emissiveIntensity: 0 });
      loader.load(ic.src, function (tex) {
        tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = aniso;
        faceMat.map = tex; faceMat.emissiveMap = tex; faceMat.emissiveIntensity = FACE_GLOW; faceMat.needsUpdate = true;
        try {   // side colour = the icon's own border colour
          var c = document.createElement('canvas'); c.width = c.height = 8;
          var g = c.getContext('2d'); g.drawImage(tex.image, 0, 0, 8, 8);
          var d = g.getImageData(0, 0, 8, 8).data, r = 0, gg = 0, b = 0, n = 0;
          for (var k = 0; k < 64; k++) { var x = k % 8, y = (k / 8) | 0; if (x && y && x < 7 && y < 7) continue; r += d[k * 4]; gg += d[k * 4 + 1]; b += d[k * 4 + 2]; n++; }
          bodyMat.color.setRGB(r / n / 255, gg / n / 255, b / n / 255, T.SRGBColorSpace);
        } catch (e) { /* keep the default side colour */ }
      });
      return { body: bodyMat, face: faceMat };
    });
    for (var i = 0; i < N; i++) {
      var m = mats[i % ICONS.length], g = new T.Group();
      g.add(new T.Mesh(body, m.body));
      var f1 = new T.Mesh(face, m.face); f1.position.z = faceZ; g.add(f1);
      var f2 = new T.Mesh(face, m.face); f2.position.z = -faceZ; f2.rotation.y = Math.PI; g.add(f2);
      g.position.set(5 + (rnd(i, 1) - 0.5) * 30, (rnd(i, 2) - 0.5) * 20, -30 - rnd(i, 3) * 30);
      scene.add(g);
      tiles.push({ g: g, base: 0.82 + rnd(i, 4) * 0.42, fp: new T.Vector3(), fq: new T.Quaternion(), fs: 1,
                   delay: rnd(i, 5) * 0.5, spin: i % 2 ? 1 : -1, lift: (rnd(i, 6) - 0.5) * 1.6 });
    }
  }

  function buildParticles() {
    var n = 900, arr = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var c1 = new T.Color('#C2410C'), c2 = new T.Color('#1D4E89'), c3 = new T.Color('#E3B05B');
    for (var i = 0; i < n; i++) {
      arr[i * 3] = -14 + Math.random() * 32; arr[i * 3 + 1] = -9 + Math.random() * 18; arr[i * 3 + 2] = -48 + Math.random() * 60;
      var c = i % 3 === 0 ? c2 : i % 3 === 1 ? c1 : c3;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      pSpeed.push(0.6 + Math.random() * 0.8);
    }
    pGeo = new T.BufferGeometry();
    pGeo.setAttribute('position', new T.BufferAttribute(arr, 3));
    pGeo.setAttribute('color', new T.BufferAttribute(col, 3));
    var mat = new T.PointsMaterial({ size: 0.11, map: dotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), vertexColors: true,
      transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true });
    scene.add(new T.Points(pGeo, mat));
  }

  /* ---------- per frame ---------- */
  function frame() {
    requestAnimationFrame(frame);
    var dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime, i, k;

    var d5 = damp(0.05, dt);
    bgCol.lerp(bgColT, d5); renderer.setClearColor(bgCol, 1); scene.fog.color.copy(bgCol);
    rimCol.lerp(rimColT, d5); rim.color.copy(rimCol);
    glowCol.lerp(glowColT, d5); glow.material.color.copy(glowCol);
    glowPos.lerp(glowPosT, damp(0.04, dt)); glow.position.copy(glowPos);
    burst *= Math.pow(0.12, dt); camKick *= Math.pow(0.2, dt);

    var f = FORMS[formation], cen = CEN[formation], done = true;
    for (i = 0; i < N; i++) {
      var o = tiles[i], g = o.g;
      f(i, t, tp, tq, out);
      tp.add(cen);
      var s = out.s * o.base;
      if (trans) {
        var pr = clamp((t - trans.t0 - o.delay) / trans.dur, 0, 1), e = ease(pr), arc = Math.sin(pr * Math.PI);
        if (pr < 1) done = false;
        g.position.lerpVectors(o.fp, tp, e);
        g.position.z += arc * 2.2; g.position.y += arc * o.lift;
        g.quaternion.slerpQuaternions(o.fq, tq, e);
        g.quaternion.multiply(QS.setFromAxisAngle(AY, e * TAU * o.spin));
        g.scale.setScalar((o.fs + (s - o.fs) * e) * (1 + 0.22 * arc));
      } else {
        g.position.copy(tp); g.quaternion.copy(tq); g.scale.setScalar(s);
      }
    }
    if (trans && done) trans = null;

    var pa = pGeo.attributes.position.array, sp = SPEED[formation] * (1 + burst * 14);
    for (i = 0, k = 0; i < pSpeed.length; i++, k += 3) {
      pa[k + 2] += sp * pSpeed[i] * dt;
      if (pa[k + 2] > 13) { pa[k + 2] -= 60; pa[k] = -14 + Math.random() * 32; pa[k + 1] = -9 + Math.random() * 18; }
    }
    pGeo.attributes.position.needsUpdate = true;

    mouse.x += (mouse.tx - mouse.x) * d5; mouse.y += (mouse.ty - mouse.y) * d5;
    var dc = damp(0.035, dt); camPos.lerp(camPosT, dc); camLook.lerp(camLookT, dc);
    camera.position.set(camPos.x + mouse.x * 0.9 + Math.sin(t * 0.3) * 0.25,
                        camPos.y - mouse.y * 0.6 + Math.cos(t * 0.25) * 0.15,
                        camPos.z + camKick * 1.6);
    var roll = Math.sin(t * 0.2) * 0.015 + camKick * 0.07 * camDir;
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(camLook);
    renderer.render(scene, camera);

    // slow laptop or projector PC: render fewer pixels instead of dropping frames
    perfN++; perfAcc += dt;
    if (perfN >= 90) {
      if (perfAcc / perfN > 0.028 && dpr > 0.8) { dpr = Math.max(0.75, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); }
      perfN = 0; perfAcc = 0;
    }
  }

  // keep the same horizontal framing as 16:9 on narrower screens (16:10 laptops, 4:3 projectors),
  // which is how the slide itself is letterboxed
  function resize() {
    var w = window.innerWidth, h = window.innerHeight, a = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = a;
    camera.fov = a < ASP ? 2 * Math.atan(TAN * ASP / a) * 180 / Math.PI : 40;
    camera.updateProjectionMatrix();
  }

  WORLD.init = function (canvas) {
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!renderer.getContext()) return false;
    } catch (e) { return false; }
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NoToneMapping;
    scene = new T.Scene();
    scene.fog = new T.Fog(bgCol.clone(), 18, 54);
    camera = new T.PerspectiveCamera(40, ASP, 0.1, 200);
    clock = new T.Clock();
    var pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(studio(), 0.03).texture;
    pm.dispose();
    var key = new T.DirectionalLight(0xfff4e8, 1.4); key.position.set(4, 8, 12); scene.add(key);
    scene.add(new T.HemisphereLight(0xffffff, 0xd9d2c5, 0.4));
    rim = new T.DirectionalLight(rimCol.clone(), 2.6); rim.position.set(-8, 3, -6); scene.add(rim);
    glow = new T.Sprite(new T.SpriteMaterial({ map: dotTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), color: glowCol.clone(),
      transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    glow.scale.set(22, 22, 1); glow.position.copy(glowPos); scene.add(glow);
    placeFormations();
    buildParticles();
    buildTiles();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', function (e) {
      mouse.tx = e.clientX / window.innerWidth - 0.5; mouse.ty = e.clientY / window.innerHeight - 0.5;
    });
    WORLD.ok = true;
    requestAnimationFrame(frame);
    return true;
  };

  WORLD.slide = function (n) {
    if (!WORLD.ok || n === lastSlide) return;
    var first = lastSlide < 0; lastSlide = n;
    formation = ((n % FORMS.length) + FORMS.length) % FORMS.length;
    var c = CAMS[formation];
    camPosT.fromArray(c[0]); camLookT.fromArray(c[1]); glowPosT.copy(GLOWP[formation]);
    var t = clock.getElapsedTime();
    for (var i = 0; i < N; i++) {
      var o = tiles[i]; o.fp.copy(o.g.position); o.fq.copy(o.g.quaternion); o.fs = o.g.scale.x || 0.001;
    }
    trans = { t0: t, dur: first ? 1.8 : 1.25 };
    burst = 1; camKick = 1; camDir = -camDir;
  };
  WORLD.theme = function (name) {
    rimColT.set(name === 'cool' ? '#3B7BD8' : '#E8763A');
    glowColT.set(name === 'cool' ? '#9DBBE6' : '#F2A36B');
  };
  WORLD.bg = function (c) { bgColT.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, T.SRGBColorSpace); };
})();
