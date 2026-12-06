// The city outside the windows, built in 3D and always at night: real depth and parallax as the visitor moves.
// Paris: Haussmann facades with zinc mansard roofs and chimneys, the sparkling Eiffel Tower.
// New York: layered towers with lit windows, the Empire State Building and One World Trade Center.
// Tokyo: the garden with stone lanterns, low tiled roofs, the skyline and Tokyo Tower behind.
// Amalfi: terraced pastel houses on the cliffs, the sea with the moon on it, boats and harbour lights.
// nightCity(THREE, city, { z }) returns { group, tick(t) }. Everything sits beyond the window wall at z.
export function nightCity(THREE, city, { z: Z0 = -3 } = {}) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[(rnd() * a.length) | 0];
  const group = new THREE.Group(); const ticks = [];
  const canvasTex = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const basic = (o) => new THREE.MeshBasicMaterial({ fog: true, ...o });
  const at = (m, x, y, z) => { m.position.set(x, y, z); group.add(m); return m; };

  /* ---- night sky, stars, moon ---- */
  const skyCols = { paris: ['#0b1230', '#2a2f5c', '#5a4a6e'], ny: ['#081028', '#1d2f5e', '#3d5a8c'], tokyo: ['#0a1028', '#24305a', '#5b4f72'], amalfi: ['#07112a', '#1b2d5a', '#45608f'] }[city];
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(skyCols[0]) }, b: { value: new THREE.Color(skyCols[1]) }, c: { value: new THREE.Color(skyCols[2]) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 a, b, c; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 col = mix(c, b, smoothstep(-.05, .18, h)); col = mix(col, a, smoothstep(.18, .7, h)); gl_FragColor = vec4(col, 1.0); }' }));
  sky.renderOrder = -10; group.add(sky);
  { const P = [], S = []; for (let i = 0; i < 900; i++) { const th = rnd() * Math.PI * 2, ph = .08 + rnd() * 1.3, r = 1300; P.push(Math.cos(th) * Math.cos(ph) * r, Math.sin(ph) * r, Math.sin(th) * Math.cos(ph) * r - 200); S.push(rnd()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(S, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { time: { value: 0 } },
      vertexShader: 'attribute float ph; uniform float time; varying float vA; void main(){ vA = .45 + .55 * abs(sin(time * (.4 + ph) + ph * 30.0)); gl_PointSize = 1.2 + ph * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vec3(1.0, .97, .9), vA * (1.0 - d * 2.0)); }' });
    const st = new THREE.Points(g, m); st.renderOrder = -9; group.add(st); ticks.push(t => { m.uniforms.time.value = t; }); }
  const moonTex = canvasTex(256, 256, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(.17, 'rgba(255,248,230,1)'); g.addColorStop(.2, 'rgba(255,240,215,.35)'); g.addColorStop(.5, 'rgba(200,210,255,.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(190,180,165,.35)'; for (const [a, b, r] of [[.45, .44, .03], [.53, .52, .022], [.48, .56, .018]]) { x.beginPath(); x.arc(a * w, b * h, r * w, 0, 7); x.fill(); } });
  const moonPos = { paris: [-260, 260, -900], ny: [330, 300, -1000], tokyo: [-300, 240, -900], amalfi: [180, 170, -900] }[city];
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, transparent: true })); moon.scale.set(260, 260, 1); at(moon, ...moonPos); moon.renderOrder = -8;

  /* ---- lit-window facades ---- */
  const facade = ({ base, lit = .45, cols = 6, rows = 8, warm = ['#ffd48a', '#ffc46a', '#ffe6b0', '#f7b45a'], frame = null, glass = '#141a26', stone = 0 }) => canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    if (stone) for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(255,240,210,${rnd() * .05})`; x.fillRect(rnd() * w, rnd() * h, 3, 2); }
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const on = rnd() < lit, px = c * cw + cw * .22, py = r * rh + rh * .2, pw = cw * .56, ph = rh * .6;
      x.fillStyle = on ? pick(warm) : glass; x.fillRect(px, py, pw, ph);
      if (on) { x.fillStyle = 'rgba(255,220,160,.18)'; x.fillRect(px - 3, py - 3, pw + 6, ph + 6); }
      if (frame) { x.strokeStyle = frame; x.lineWidth = 2; x.strokeRect(px, py, pw, ph); x.beginPath(); x.moveTo(px + pw / 2, py); x.lineTo(px + pw / 2, py + ph); x.stroke(); }
      if (stone && r % 2 === 1) { x.fillStyle = 'rgba(20,18,16,.55)'; x.fillRect(c * cw + cw * .12, py + ph, cw * .76, rh * .05); } // iron balcony rails
    }
  });
  const tower = (w, h, d, mat, x, y, z) => at(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y + h / 2, z);
  const prismRoof = (w, h, d, inset, mat) => { const g = new THREE.BoxGeometry(w, h, d); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * (1 - inset)); p.setX(i, p.getX(i) * (1 - inset * .3)); } g.computeVertexNormals(); return new THREE.Mesh(g, mat); };
  const glowSprite = (col, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.set(size, size, 1); return s; };
  const dotTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const lightsPoints = (P, C, size, twinkle = .3) => { const g = new THREE.BufferGeometry(); const ph = P.map(() => rnd()).slice(0, P.length / 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: size }, tw: { value: twinkle } },
      vertexShader: 'attribute float ph; attribute vec3 color; uniform float time, size, tw; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = color; vA = 1.0 - tw + tw * sin(time * (2.0 + ph * 5.0) + ph * 60.0); gl_PointSize = max(1.5, size * 400.0 / -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC, pow(1.0 - d, 1.6) * vA); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts); ticks.push(t => { m.uniforms.time.value = t; }); return pts; };
  // a lattice tower (Eiffel / Tokyo Tower) as glowing lines, with sparkles
  const lattice = ({ x, y, z, h, hw, col, levels = 46, sparkle = 0, decks = [] }) => {
    const P = [], corner = (l, k) => { const yy = l / levels, w = hw(yy); return [x + (k & 1 ? w : -w), y + yy * h, z + (k & 2 ? w : -w)]; }, order = [0, 1, 3, 2];
    for (let l = 0; l < levels; l++) for (let i = 0; i < 4; i++) { const a = order[i], b = order[(i + 1) % 4];
      P.push(...corner(l, a), ...corner(l + 1, a)); P.push(...corner(l, a), ...corner(l, b)); P.push(...corner(l, a), ...corner(l + 1, b)); P.push(...corner(l, b), ...corner(l + 1, a)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: .95, fog: false })); group.add(lines);
    // a soft body so the tower reads as a solid silhouette with light on it
    for (let l = 0; l < levels; l += 1) { const yy = l / levels, w = hw(yy) * 1.9, sh = h / levels; const m = new THREE.Mesh(new THREE.BoxGeometry(w, sh, w), basic({ color: col, transparent: true, opacity: .22, depthWrite: false, fog: false })); at(m, x, y + (yy + .5 / levels) * h, z); }
    for (const dk of decks) { const w = hw(dk) * 2.3; at(new THREE.Mesh(new THREE.BoxGeometry(w, h * .012, w), basic({ color: col, fog: false })), x, y + dk * h, z); }
    if (sparkle) { const SP = [], SC = []; for (let i = 0; i < sparkle; i++) { const yy = Math.pow(rnd(), 1.3) * .97, w = hw(yy), k = rnd(); const side = (rnd() * 4) | 0, u = rnd() * 2 - 1;
        SP.push(x + (side < 2 ? (side ? w : -w) : u * w), y + yy * h, z + (side >= 2 ? (side === 3 ? w : -w) : u * w)); SC.push(1, 1, 1); }
      const sp = lightsPoints(SP, SC, .25, 1.0); sp.material.uniforms.tw.value = 1; }
    const beacon = glowSprite('#fff4d6', h * .08); at(beacon, x, y + h * 1.01, z);
    return lines;
  };

  if (city === 'paris') {
    const ground = -15;
    const stoneMats = [0, 1, 2, 3].map(i => basic({ map: facade({ base: ['#4a4238', '#544a3e', '#3f3830', '#4d453a'][i], lit: .5, cols: 5, rows: 6, frame: 'rgba(230,220,200,.5)', stone: 1, glass: '#1c1f2a' }) }));
    const zinc = basic({ color: '#2a3140' }), chim = basic({ color: '#3a332d' }), pot = basic({ color: '#6a4030' });
    const dormer = basic({ map: facade({ base: '#2a3140', lit: .6, cols: 1, rows: 1, glass: '#121620' }) });
    const block = (x0, x1, zf, hMin, hMax) => { for (let x = x0; x < x1;) { const w = 7 + rnd() * 6, h = hMin + rnd() * (hMax - hMin), d = 12, zc = zf - d / 2;
        const m = tower(w - .3, h, d, pick(stoneMats), x + w / 2, ground, zc); m.material.map.repeat.set(1, 1);
        const roof = prismRoof(w - .3, 3.2, d, .55, zinc); at(roof, x + w / 2, ground + h + 1.6, zc);
        for (let k = 0; k < Math.floor(w / 2.6); k++) at(new THREE.Mesh(new THREE.BoxGeometry(.9, 1.2, .8), dormer), x + 1.4 + k * 2.6, ground + h + 1.1, zf - 1.4);
        for (let k = 0; k < 2; k++) { const cx = x + 1 + rnd() * (w - 2); at(new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, .6), chim), cx, ground + h + 3.6, zc); for (let p = 0; p < 3; p++) at(new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .5, 6), pot), cx - .4 + p * .4, ground + h + 4.8, zc); }
        x += w; } };
    block(-70, -9, -20, 15, 18); block(9, 70, -20, 15, 18);     // across the street, framing the side windows
    block(-120, -14, -55, 12, 17); block(14, 120, -55, 12, 17);
    block(-160, 160, -95, 8, 13);                                // further rows, lower towards the tower
    block(-260, 260, -150, 6, 10);
    // street lamps below
    const LP = [], LC = []; for (let x = -70; x < 70; x += 6) for (const zz of [-12, -24]) { LP.push(x + rnd(), ground + 5, zz); LC.push(1, .78, .45); } lightsPoints(LP, LC, .5, .05);
    // trees along the avenue (dark, lit from below)
    const treeM = basic({ color: '#1d2a20' }); for (let x = -9; x < 9; x += 3) { const t = new THREE.Mesh(new THREE.SphereGeometry(2.3, 10, 8), treeM); t.scale.y = .8; at(t, x, ground + 6, -30 - rnd() * 8); }
    // the Eiffel Tower, golden lattice that sparkles
    const hw = y => y < .18 ? .5 - y * 1.5 + Math.sin(y / .18 * Math.PI) * -.02 : y < .45 ? .23 - (y - .18) * .55 : Math.max(.012, .082 - (y - .45) * .14);
    lattice({ x: 0, y: ground, z: -230, h: 76, hw: y => hw(y) * 36, col: '#ffb45c', sparkle: 420, decks: [.18, .45, .9] });
    const beamM = basic({ color: '#fff3d0', transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beams = new THREE.Group(); beams.position.set(0, ground + 77, -230); group.add(beams);
    for (const s of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(260, 3), beamM); b.position.x = 130; const piv = new THREE.Group(); piv.rotation.y = s; piv.add(b); beams.add(piv); }
    ticks.push(t => { beams.rotation.y = t * .35; });
  }

  if (city === 'ny') {
    const ground = -170;
    const mats = [0, 1, 2, 3, 4].map(i => basic({ map: facade({ base: ['#141924', '#1a1f2b', '#10141d', '#1e2330', '#171b26'][i], lit: .32 + i * .06, cols: 12, rows: 40, glass: '#0b0f18', warm: ['#ffd9a0', '#fff0c8', '#ffc978', '#cfe2ff', '#ffe2b0'] }) }));
    const place = (n, zMin, zMax, xSpan, hMin, hMax) => { for (let i = 0; i < n; i++) { const z = zMin + rnd() * (zMax - zMin), x = (rnd() * 2 - 1) * xSpan * (1 + (-z) / 600); if (Math.abs(x) < 40 && z > -420 && z < -280) continue;
        const w = 14 + rnd() * 22, h = hMin + rnd() * (hMax - hMin) * (Math.abs(x) < 120 ? 1 : .6); const m = tower(w, h, w * (.7 + rnd() * .5), pick(mats), x, ground, z); m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping; } };
    place(40, -200, -300, 260, 60, 140); place(120, -300, -520, 420, 70, 210); place(140, -420, -900, 900, 40, 160);
    // the Empire State Building: setbacks, the lit crown and spire
    const es = basic({ map: facade({ base: '#2b2a2c', lit: .5, cols: 10, rows: 24, glass: '#15151a', warm: ['#ffe2a8', '#fff2cf', '#ffd27e'] }) });
    const ex = 6, ez = -360; let yy = ground;
    for (const [w, d, h] of [[26, 20, 44], [20, 15, 70], [15, 11, 36], [10, 8, 18]]) { tower(w, h, d, es, ex, yy, ez); yy += h; }
    const crown = basic({ color: '#e8b45a', fog: false }); tower(7, 10, 6, crown, ex, yy, ez); yy += 10;
    for (let i = 0; i < 4; i++) tower(6 - i * 1.2, 3, 5 - i * 1.0, basic({ color: ['#f2c46e', '#f6d088', '#fadca0', '#fde8bc'][i], fog: false }), ex, yy + i * 3, ez); yy += 12;
    at(new THREE.Mesh(new THREE.ConeGeometry(1.2, 30, 8), basic({ color: '#fff6dc', fog: false })), ex, yy + 15, ez);
    at(glowSprite('#ffd27a', 26), ex, yy - 8, ez + 4); at(glowSprite('#ff5a4a', 6), ex, yy + 31, ez);
    // One World Trade Center, far right
    const owtc = new THREE.Mesh(new THREE.CylinderGeometry(7, 22, 260, 4, 1), basic({ map: facade({ base: '#1b2433', lit: .25, cols: 10, rows: 30, glass: '#0f1622', warm: ['#d9e6ff', '#ffffff', '#cfe0ff'] }) })); owtc.rotation.y = Math.PI / 4; at(owtc, 190, ground + 130, -520);
    at(new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 60, 6), basic({ color: '#e8f0ff', fog: false })), 190, ground + 290, -520); at(glowSprite('#ffffff', 9), 190, ground + 320, -520);
    // the river with bridge lights, and the city glow on the ground
    const river = new THREE.Mesh(new THREE.PlaneGeometry(3000, 400), basic({ color: '#0d1626' })); river.rotation.x = -Math.PI / 2; at(river, 0, ground + .5, -1150);
    const BP = [], BC = []; for (let i = 0; i < 160; i++) { BP.push(-900 + i * 11, ground + 20 + Math.sin(i / 160 * Math.PI) * 30, -1000); BC.push(1, .9, .7); } lightsPoints(BP, BC, 1.2, .15);
    const GP = [], GC = []; for (let i = 0; i < 2500; i++) { const z = -60 - rnd() * 1100, x = (rnd() * 2 - 1) * (300 + -z); GP.push(x, ground + 1 + rnd() * 3, z); const c = pick([[1, .8, .5], [1, .9, .7], [.8, .85, 1], [1, .6, .35]]); GC.push(...c); } lightsPoints(GP, GC, .9, .25);
  }

  if (city === 'tokyo') {
    const ground = -7;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), basic({ color: '#141c16' })); lawn.rotation.x = -Math.PI / 2; at(lawn, 0, ground, -32);
    const leaf = [basic({ color: '#1c2a1d' }), basic({ color: '#22331f' }), basic({ color: '#18241a' })];
    for (let i = 0; i < 26; i++) { const x = (rnd() * 2 - 1) * 30, z = -10 - rnd() * 18; if (Math.abs(x) < 9) continue; const s = 1.1 + rnd() * 1.6; const g = new THREE.Group(); g.position.set(x, ground, z); group.add(g);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.12, .18, s * 1.4, 6), basic({ color: '#16110d' })); trunk.position.y = s * .7; g.add(trunk);
      for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(s * (.5 + rnd() * .3), 9, 7), pick(leaf)); b.position.set((rnd() - .5) * s, s * 1.4 + rnd() * s * .6, (rnd() - .5) * s); b.scale.y = .6; g.add(b); } }
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(80, 1.6, 1.2), leaf[1]); at(hedge, 0, ground + .8, -26);
    // stone lanterns glowing in the garden
    const stone = basic({ color: '#4a4740' }), glowM = basic({ color: '#ffcf7a', fog: false });
    for (const [x, z] of [[-6, -9], [5, -13], [-2, -18], [9, -8]]) { at(new THREE.Mesh(new THREE.CylinderGeometry(.15, .25, 1, 8), stone), x, ground + .5, z); at(new THREE.Mesh(new THREE.BoxGeometry(.45, .35, .45), glowM), x, ground + 1.2, z); at(new THREE.Mesh(new THREE.ConeGeometry(.5, .35, 4), stone), x, ground + 1.55, z).rotation.y = Math.PI / 4; at(glowSprite('#ffc46a', 2.6), x, ground + 1.2, z); }
    // low houses with tiled roofs beyond the hedge
    const walls = [0, 1, 2].map(i => basic({ map: facade({ base: ['#3d3a35', '#45403a', '#36332f'][i], lit: .45, cols: 3, rows: 2, glass: '#1a1d24', frame: 'rgba(30,24,18,.8)' }) })), roofM = basic({ color: '#22252b' });
    for (let i = 0; i < 70; i++) { const x = (rnd() * 2 - 1) * (40 + i * 1.6), z = -32 - rnd() * 70, w = 6 + rnd() * 5, d = 6 + rnd() * 4, h = 3 + (rnd() < .4 ? 3 : 0);
      tower(w, h, d, pick(walls), x, ground, z); const r = prismRoof(w + .8, 1.8, d + .8, .92, roofM); at(r, x, ground + h + .9, z); r.rotation.y = rnd() < .5 ? 0 : Math.PI / 2; }
    // the skyline behind
    const mats = [0, 1, 2].map(i => basic({ map: facade({ base: ['#1a1f2a', '#202634', '#161a24'][i], lit: .35, cols: 6, rows: 14, glass: '#0d1118', warm: ['#ffe8c0', '#d9e6ff', '#ffd08a', '#ffffff'] }) }));
    for (let i = 0; i < 110; i++) { const x = (rnd() * 2 - 1) * 520, z = -260 - rnd() * 420; tower(12 + rnd() * 18, 20 + rnd() * 60, 12 + rnd() * 14, pick(mats), x, ground, z); }
    // Tokyo Tower, orange-red lattice lit warm
    lattice({ x: 70, y: ground, z: -320, h: 110, hw: y => (y < .12 ? .5 - y * 1.6 : y < .62 ? .31 - (y - .12) * .48 : Math.max(.015, .07 - (y - .62) * .14)) * 30, col: '#ff7a3a', sparkle: 120, decks: [.42, .62] });
    // red aircraft lights blinking on tall towers
    const AP = [], AC = []; for (let i = 0; i < 30; i++) { AP.push((rnd() * 2 - 1) * 380, ground + 60 + rnd() * 40, -160 - rnd() * 340); AC.push(1, .2, .15); } lightsPoints(AP, AC, 1.2, 1);
  }

  if (city === 'amalfi') {
    const sea = -45;
    // the sea, with the moon's glitter path
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2400, 1, 1), new THREE.ShaderMaterial({ fog: false, uniforms: { time: { value: 0 }, mx: { value: moonPos[0] / 900 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float time, mx; varying vec3 vW; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } void main(){ vec3 deep = vec3(.02, .05, .11), far = vec3(.09, .14, .26); float d = clamp(-vW.z / 1200.0, 0.0, 1.0); vec3 col = mix(deep, far, pow(d, .7)); float path = exp(-pow((vW.x / -vW.z - mx * .75) * 6.0, 2.0)); vec2 c = floor(vW.xz * vec2(.6, .25) + vec2(0.0, time * .6)); float g = step(.86, h(c + floor(time * 3.0))); col += vec3(1.0, .93, .78) * path * (g * .9 + .08); gl_FragColor = vec4(col, 1.0); }' }));
    water.rotation.x = -Math.PI / 2; at(water, 0, sea, -1200); ticks.push(t => { water.material.uniforms.time.value = t; });
    // the cliffs across the bay: terrain with terraced pastel houses
    const hgt = (x, z) => { const u = x / 140, v = (z + 260) / 120; return Math.max(-8, 150 * Math.exp(-((u - .9) ** 2) * 1.4) * (.65 + .35 * Math.sin(u * 2.3 + v)) + 40 * Math.sin(u * 4.1) * Math.cos(v * 2.7) - 30 + v * -20); };
    const tg = new THREE.PlaneGeometry(900, 500, 120, 70); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position, colA = [];
    for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i) - 330, y = Math.max(0, hgt(x, z)); tp.setY(i, sea + y); const k = Math.min(1, y / 140); colA.push(.004 + k * .006, .007 + k * .008, .014 + k * .01); }
    tg.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, basic({ vertexColors: true })); at(terrain, 0, 0, -330);
    const pastel = ['#e8c9a0', '#efd9b0', '#e6b8a2', '#f0e2c4', '#d9b48f', '#ecc7b8', '#f4ead2'];
    const house = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), basic({ map: facade({ base: '#ffffff', lit: .55, cols: 2, rows: 2, glass: '#384050', warm: ['#ffd48a', '#ffe0a8', '#ffc56a'] }) }), 900);
    const mm = new THREE.Object3D(), cc = new THREE.Color(); let n = 0; const HP = [], HC = [];
    for (let i = 0; i < 4000 && n < 900; i++) { const x = (rnd() * 2 - 1) * 330, z = -130 - rnd() * 330, y = hgt(x, z); if (y < 3 || y > 130 || rnd() > .8 - y / 300) continue;
      const s = 1.6 + rnd() * 2; mm.position.set(x, sea + y + s * .4, z); mm.scale.set(s * (1 + rnd() * .6), s * .9, s); mm.rotation.y = (rnd() - .5) * .5; mm.updateMatrix(); house.setMatrixAt(n, mm.matrix); house.setColorAt(n, cc.set(pick(pastel)).multiplyScalar(.55)); n++;
      if (rnd() < .5) { HP.push(x, sea + y + s * .9, z + s * .55); HC.push(1, .82, .52); } }
    house.count = n; group.add(house); lightsPoints(HP, HC, .7, .2);
    // harbour lights along the shore, boats on the water
    const SP = [], SC = []; for (let i = 0; i < 260; i++) { const x = -330 + i * 2.6, z = -130 - Math.abs(Math.sin(i * .07)) * 60 - (x > 0 ? x * .35 : 0); SP.push(x, sea + 1.5, z); SC.push(1, .78, .45); } lightsPoints(SP, SC, .9, .1);
    const hull = basic({ color: '#e9e4da' }); const BP = [], BC = [];
    for (let i = 0; i < 9; i++) { const x = (rnd() * 2 - 1) * 160, z = -60 - rnd() * 260; at(new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 2), hull), x, sea + .6, z).rotation.y = rnd() * 3; at(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 6, 4), hull), x, sea + 3.6, z); BP.push(x, sea + 6.6, z); BC.push(1, .95, .85); }
    lightsPoints(BP, BC, .8, .5);
    // the near cliff and lemon trees just under the balcony
    const near = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 10), basic({ color: '#0f1712' })); near.scale.set(1.6, .7, .8); at(near, 0, -32, -28);
    for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(2 + rnd() * 2, 8, 6), basic({ color: '#1a2a18' })); at(b, (rnd() * 2 - 1) * 24, -10 - rnd() * 4, -14 - rnd() * 10); }
    const LP = [], LC = []; for (let i = 0; i < 60; i++) { LP.push((rnd() * 2 - 1) * 22, -9 - rnd() * 4, -13 - rnd() * 10); LC.push(1, .85, .3); } lightsPoints(LP, LC, .25, .1);
  }

  group.position.z = Z0; // everything above was laid out from the window wall outwards
  return { group, tick: t => { for (const f of ticks) f(t); } };
}
