// Astra V1 : le plan 3D à manipuler, version pleine page. Géométrie en mm, axe z vers le haut, issue du plan 3D de la console.
import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene');
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), RAD = Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .05, 60);
const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; root.scale.setScalar(.01); scene.add(root);
const reflet = new THREE.Group(); root.add(reflet);            // ce qui se reflète dans le sol
const pile = new THREE.Group(); reflet.add(pile);              // la console

// ---------- Studio photo : grandes boîtes à lumière à bords fondus, qui glissent sur l'ABS poli
function studio() {
  const s = new THREE.Scene(); s.background = new THREE.Color('#0d0907');
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(12px)'; x.fillStyle = '#fff'; x.fillRect(22, 22, 84, 84); const soft = new THREE.CanvasTexture(c);
  const box = (w, h, x, y, z, col, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(col).multiplyScalar(i), transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(15, 3.4, 1, 8, -5.5, '#fff1e2', 5.2); box(3, 12, -9.5, 4, 1, '#ffe3c4', 7); box(2.4, 11, 9.5, 3.4, 2, '#ffe2c0', 6); box(16, 1.6, 0, 2.2, 10, '#ffffff', 3.2); box(12, 2.2, 0, 3.4, -10, '#ffe9d2', 5); box(9, 9, -3, 10, 5, '#fff', .7); box(30, 30, 0, -9, 0, '#5a2a12', .3);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .012).texture; p.dispose(); return t;
}
const envStudio = studio(); let envSalon = null; scene.environment = envStudio;
const key = new THREE.DirectionalLight('#fff1e0', 1.5); key.position.set(-3.4, 7.5, 3.2); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0004; key.shadow.normalBias = .014; Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 18 }); scene.add(key);
const rim = new THREE.DirectionalLight('#cfe0ff', 1.1); rim.position.set(3, 3.5, -7); scene.add(rim);
const lampe = new THREE.PointLight('#ffb070', 0, 0, 2); lampe.position.set(760, 60, 330); root.add(lampe);
const lueur = new THREE.PointLight('#ffb27a', 0, 0, 2); lueur.position.set(0, -240, 130); root.add(lueur);
const ecranL = new THREE.DirectionalLight('#dcd8ea', 0); ecranL.position.set(0, 4.4, -3.4); scene.add(ecranL);

// ---------- Textures et matières PBR
const tex = (u, srgb, rep, ch = 0) => new Promise((ok, no) => new THREE.TextureLoader().load(u, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.channel = ch; ok(t); }, undefined, no));
const js = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
const [data, wood, woodN, woodR, pcb, ombre, sol] = await Promise.all([js('console.json'), tex('../noyer.jpg', 1, 1), tex('../noyer-n.jpg', 0, 1), tex('../noyer-r.jpg', 0, 1), tex('../carte.jpg', 1), tex('../ombre.jpg', 0, 0, 1), tex('../sol.jpg', 0)]);
ombre.flipY = true;
const plan = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e3);   // plan de coupe : garde ce qui est derrière
const U = { uCut: { value: 0 }, uPx: { value: 9 }, uMir: { value: 0 } };
function fx(m, cap = '#c98a55') { // atténuation, verre à bord lumineux et tranche coloriée de la coupe
  const u = m.userData.u = { uDim: { value: 1 }, uGhost: { value: 0 }, uCap: { value: new THREE.Color(cap) } }; m.userData.cap = cap; m.side = THREE.DoubleSide; m.shadowSide = THREE.FrontSide; m.clippingPlanes = [plan]; m.dithering = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, U);
    s.fragmentShader = 'uniform float uDim,uGhost,uCut,uPx,uMir;uniform vec3 uCap;\n' + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(!gl_FrontFacing&&uCut<.5)discard;')
      .replace('#include <opaque_fragment>', `outgoingLight*=uDim;if(uMir>.5){float wn=inverseTransformDirection(normalize(vNormal),viewMatrix).y;outgoingLight*=smoothstep(.95,.5,abs(wn));}
        if(uGhost>0.){float f=pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.4);diffuseColor.a*=mix(1.,.035+.42*f,uGhost);outgoingLight=mix(outgoingLight,vec3(.62,.70,.82)*(.35+f),uGhost*.75);}
        if(!gl_FrontFacing){float h=step(.62,fract((gl_FragCoord.x+gl_FragCoord.y)/uPx));outgoingLight=uCap*(.62+.3*h);}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'astra'; return m;
}
const std = o => new THREE.MeshPhysicalMaterial(o);
const abs = (color, o = {}) => std({ color, roughness: .34, clearcoat: 1, clearcoatRoughness: .09, aoMap: ombre, aoMapIntensity: 1.1, ...o });
const mattes = (color, o = {}) => std({ color, roughness: .6, aoMap: ombre, ...o });
const DEDANS = { roughness: .5, clearcoat: .4, clearcoatRoughness: .3 };
const CAPS = { plastic: '#b9713f', plate: '#b9713f', walnut: '#e0a878', grave: '#e0a878', accu: '#e8dcc0', trappe: '#b9713f', pcb: '#3f9a6c', pcbBlue: '#4a72c4', chip: '#6b6f76', copper: '#f0a070', alu: '#c9ced4', steel: '#c9ced4', black: '#7d8188', blade: '#7d8188', brass: '#e6c070', glow: '#ffd9a8', ram: '#3f9a6c', usb: '#5a8ae0', orange: '#ff8a5a', orangeDark: '#e0683a', rubber: '#55585e' };
const MATS = {
  plastic: abs('#141518'), plate: abs('#131417'), black: mattes('#111214', { roughness: .42 }), blade: mattes('#191b1f', { roughness: .36, clearcoat: .4 }), rubber: std({ color: '#0c0c0d', roughness: .9 }),
  walnut: std({ map: wood, normalMap: woodN, normalScale: new THREE.Vector2(.55, .55), roughnessMap: woodR, roughness: 1, clearcoat: .55, clearcoatRoughness: .1, aoMap: ombre }),
  glow: std({ color: '#7a4a20', emissive: '#ff8f33', emissiveIntensity: 1, roughness: .5 }),
  pcb: std({ map: pcb, roughness: .4, clearcoat: .6, clearcoatRoughness: .22, aoMap: ombre }), pcbBlue: mattes('#0f2f6c', { roughness: .4, clearcoat: .5 }), ram: mattes('#0c3f29', { roughness: .4, clearcoat: .5 }),
  chip: mattes('#0e0f11', { roughness: .42 }), comp: mattes('#1c2630', { roughness: .4 }), usb: mattes('#1b5fc4', { roughness: .45 }),
  steel: mattes('#c4c9cf', { metalness: 1, roughness: .28 }), screw: std({ color: '#d3d6d9', metalness: 1, roughness: .22 }), alu: mattes('#bcc1c6', { metalness: 1, roughness: .33 }),
  copper: mattes('#d6703f', { metalness: 1, roughness: .22 }), brass: std({ color: '#d9ad55', metalness: 1, roughness: .25 }), white: std({ color: '#ece6d6', roughness: .5 }),
  orange: mattes('#fa4a0a', { roughness: .3, clearcoat: 1, clearcoatRoughness: .06 }), orangeDark: mattes('#c83404', { roughness: .32, clearcoat: 1, clearcoatRoughness: .08 }),
  cap: std({ color: '#b9925c', roughness: .6 }), res: std({ color: '#141516', roughness: .5 }), coil: std({ color: '#3d3f42', roughness: .5, metalness: .4 }), can: std({ color: '#c8cdd1', metalness: 1, roughness: .28 }),
  blanc: std({ color: '#e9e9e6', emissive: '#f4f6ff', emissiveIntensity: 1.5, roughness: .5 }), trappe: abs('#2b2d31'), accu: mattes('#4a4d52', { roughness: .45 }),
  grave: std({ map: wood, color: '#3a2a20', normalMap: woodN, roughness: .75, aoMap: ombre })
};

// ---------- Géométrie de la console
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const P = {}, part = n => P[n] ??= (() => { const g = new THREE.Group(); pile.add(g); return { g, mats: [], box: new THREE.Box3(), spin: null }; })();
const addMat = (p, k) => { const m = fx(MATS[k].clone(), CAPS[k] ?? '#9a9da3'); m.userData.k = k; if (m.aoMap) m.aoMap = ombre; if (k === 'plastic' && (p === P.tub_left || p === P.tub_right)) Object.assign(m, DEDANS); p.mats.push(m); return m; };
for (const m of data.meshes) {
  const p = part(m.part === 'fan_blades' ? 'fan' : m.part === 'blower_blades' ? 'cooler' : m.part), n = m.n, uv = new Float32Array(n * 2);
  const pos = Float32Array.from(new Int16Array(bytes(m.p)), v => v * data.scale), nor = Float32Array.from(new Int16Array(bytes(m.q)), v => v / 32000);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let u = x / 26, v = y / 26;
    if (m.part === 'plank') { u = (x + 200) / 400; v = (z + y + 150) / 100; } else if (m.mat === 'pcb') { u = (x + 163) / 201; v = (y + 104) / 235.6; }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(m.u ? Float32Array.from(new Int16Array(bytes(m.u)), v => v / 32000) : new Float32Array(n * 2).fill(.93), 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i)), 1)); g.computeBoundingBox(); p.box.union(g.boundingBox);
  const mesh = new THREE.Mesh(g, addMat(p, m.mat)); mesh.castShadow = m.mat !== 'glow'; mesh.receiveShadow = true; mesh.userData.part = m.part.replace('_blades', '');
  if (m.part.endsWith('_blades')) {
    const c = g.boundingBox.getCenter(new THREE.Vector3()); if (m.part === 'blower_blades') c.set(-131.5, 78, c.z); else c.set(95, -30, c.z);
    g.translate(-c.x, -c.y, -c.z); const h = new THREE.Group(); h.position.copy(c); if (m.part === 'fan_blades') h.rotation.x = -.0488; h.add(mesh); p.g.add(h); p.spin = mesh;
  } else p.g.add(mesh);
}
for (const [mat, t] of [['chip', 0], ['coil', 1], ['can', 2], ['cap', 3], ['res', 4], ['chip', 6]]) { // petits composants imaginés pour l'image
  const L = data.smd.filter(s => s[5] === t), o = new THREE.Object3D(); if (!L.length) continue; const g = new THREE.BoxGeometry(1, 1, 1); g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(48).fill(.93), 2));
  const im = new THREE.InstancedMesh(g, addMat(P.board, mat), L.length); L.forEach(([x, y, w, h, z], i) => { o.position.set(x, y, 21.2 + z / 2); o.scale.set(w, h, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.receiveShadow = true; im.userData.part = 'board'; P.board.g.add(im);
}
pile.position.z = 23;   // la console repose sur ses pieds
const names = Object.keys(P);

// ---------- Halo doux autour des lumières
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), G = x.createRadialGradient(64, 64, 0, 64, 64, 64); G.addColorStop(0, '#fff'); G.addColorStop(.25, '#fff6'); G.addColorStop(1, '#fff0'); x.fillStyle = G; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const glowMat = (c) => new THREE.MeshBasicMaterial({ map: halo, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
const nappe = new THREE.Mesh(new THREE.PlaneGeometry(420, 54), glowMat('#ff9a45')); nappe.rotation.x = Math.PI / 2; nappe.position.set(0, -163.5, 55); P.light_left.g.add(nappe);
const aura = new THREE.Mesh(new THREE.PlaneGeometry(62, 62), glowMat('#dfe8ff')); aura.rotation.x = Math.PI / 2; aura.position.set(-150, -163.5, 28.8); P.logo_glow.g.add(aura);

// ---------- Sol noir laqué : reflet flou de la console, et le dessus du meuble dans le salon
const RT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const solU = { tR: { value: RT.texture }, tA: { value: sol }, res: { value: new THREE.Vector2() }, pool: { value: 1 }, amt: { value: 1 }, ao: { value: 1 } };
const solMat = new THREE.ShaderMaterial({ uniforms: solU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec2 vP;varying vec3 vW;void main(){vP=position.xy;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `uniform sampler2D tR,tA;uniform vec2 res;uniform float pool,amt,ao;varying vec2 vP;varying vec3 vW;
  void main(){vec2 s=gl_FragCoord.xy/res;vec3 v=normalize(cameraPosition-vW);float fr=mix(.16,.95,pow(1.-clamp(v.y,0.,1.),3.));
    vec3 r=vec3(0.);for(int i=0;i<7;i++){float a=float(i)*2.4;vec2 o=vec2(cos(a),sin(a)*1.9)*sqrt(float(i)/7.)*.0065;r+=min(texture2D(tR,s+o,1.6).rgb,vec3(1.1));}r/=7.;
    vec2 q=vP/vec2(740.,600.)+.5;float oc=mix(1.,texture2D(tA,q).r,ao*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.));
    float d=length(vP*vec2(1.,1.25));vec3 c=r*fr*amt*smoothstep(900.,240.,d)+vec3(.046,.045,.047)*pool*exp(-d*d/170000.)*oc*(.55+fr);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), solMat); floor.renderOrder = -1; root.add(floor);
const dessus = new THREE.Mesh(new THREE.PlaneGeometry(1894, 494), solMat); dessus.position.set(0, 90, .4); dessus.renderOrder = 3; root.add(dessus);
// ---------- Vue éclatée : la console s'ouvre comme un sandwich
const COUCHES = [['planche', 330, ['plank', 'nose_left', 'nose_right', 'logo_face', 'logo_glow', 'button', 'button_nut', 'cap', 'dot_led', 'plank_left_screws', 'plank_right_screws', 'nose_screw_left', 'nose_screw_right']], ['capot', 232, ['lid_left', 'lid_right']], ['ventilateur', 162, ['fan', 'fan_screws']], ['lumiere', 92, ['light_left', 'light_right', 'led_strip', 'rail_left', 'rail_right', 'logo_lamp', 'logo_leds']], ['refroidisseur', 50, ['cooler']], ['memoire', 4, ['memory', 'memory_b']], ['carte', -48, ['board', 'ports', 'port_plate', 'plate_screws', 'board_top_screws', 'standoffs', 'board_washers']], ['modules', -118, ['ssd', 'hub', 'regulator', 'controller', 'esp_holder', 'converter_5v', 'mini_hub', 'usb_board', 'usb_screws', 'esp_cable', 'sata_lead', 'battery_lead']], ['bacs', -215, ['tub_left', 'tub_right', 'join_screws', 'rear_screw', 'ssd_screws', 'board_low_screws']], ['batterie', -292, ['battery', 'hatch', 'hatch_screws', 'tall_feet', 'feet', 'lid_left_screws', 'lid_right_screws']]];
const coucheDe = Object.fromEntries(COUCHES.flatMap(([id, , l], i) => l.map(n => [n, i])));
const extra = { feet: -100, tall_feet: -14, battery: -40, hatch: -108, hatch_screws: -136, lid_left_screws: 24, lid_right_screws: 24, join_screws: -34, board_low_screws: -26, ssd_screws: -26, fan_screws: -26, standoffs: -16, board_top_screws: 22, logo_face: 0 };
const ouvert = (k = 1) => Object.fromEntries(names.map(n => [n, [0, 0, (COUCHES[coucheDe[n]][1] + (extra[n] ?? 0)) * k]]));
const ALL = Object.fromEntries(names.map(n => [n, 1])), NONE = Object.fromEntries(names.map(n => [n, [0, 0, 0]])), OPEN = ouvert();
const dist = n => COUCHES[coucheDe[n]][1];
const rang = Object.fromEntries(names.map(n => [n, (330 - dist(n)) / 622]));   // le haut part en premier

// ---------- Plan unique : la console, posée à droite du panneau
const plein = { t: [0, -3, 48], az: 30, el: 22, r: 272, v: .62 };
let W = 1, H = 1, small = false, dirty = 10, ratio = 1, visible = false, prevT = 0, ombreCle = '', prete = false;
const free = { zoom: 1, zoomTo: 1, yawTo: null, pitchTo: 0, yaw: 0, pitch: 0, boom: 0, boomTo: 0, cut: 0, cutTo: 0, pick: null }, v3 = new THREE.Vector3(), HAUT = new THREE.Vector3(0, 1, 0);
const live = Object.fromEntries(names.map(n => [n, { g: 0 }]));
function measure() {
  W = innerWidth; H = canvas.clientHeight || innerHeight; small = matchMedia('(max-aspect-ratio:1/1)').matches; const pr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75) * ratio;
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false); camera.aspect = W / H; RT.setSize(Math.round(W * pr / 2), Math.round(H * pr / 2)); solU.res.value.set(Math.round(W * pr), Math.round(H * pr)); U.uPx.value = 7 * pr; dirty = 10;
}
function frame(time) {
  const dt = Math.min(.05, Math.max(0, time - prevT)); prevT = time;
  const e = 1 - Math.exp(-dt * 9), suit = (x, y) => reduce || Math.abs(y - x) < .002 ? y : (dirty = Math.max(dirty, 2), lerp(x, y, e));
  free.zoom = suit(free.zoom, free.zoomTo); if (free.yawTo !== null) { free.yaw = suit(free.yaw, free.yawTo); free.pitch = suit(free.pitch, free.pitchTo); if (free.yaw === free.yawTo && free.pitch === free.pitchTo) free.yawTo = null; } free.boom = suit(free.boom, free.boomTo); free.cut = suit(free.cut, free.cutTo); let bouge = '';
  for (const name of names) {
    const s = live[name], p = P[name], bm = ease(clamp(free.boom * 1.45 - rang[name] * .45)); s.g = suit(s.g, free.pick && !GROUPS[free.pick].includes(name) ? 1 : 0);
    p.g.position.set(...OPEN[name].map(v => v * bm * .8));
    for (const m of p.mats) { const tr = s.g > .004; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.depthWrite = s.g < .5; m.userData.u.uGhost.value = s.g; }
    for (const ch of p.g.children) { const mm = ch.isMesh ? ch : ch.children[0]; if (mm.material.userData.u) mm.castShadow = s.g < .5 && mm.material.userData.k !== 'glow'; } bouge += p.g.position.z.toFixed(1) + (s.g > .5 ? 1 : 0);
  }
  const r = small ? { x: 0, y: -.2, w: .96, h: .52 } : { x: .16, y: 0, w: .68, h: .9 }, az = plein.az * RAD + free.yaw, el = clamp(plein.el * RAD + free.pitch, -1.4, 1.5), tan = Math.tan(13 * RAD), D = plein.r * Math.max(plein.v / (tan * r.h), 1 / (tan * camera.aspect * r.w)) * (1 + .75 * free.boom) / free.zoom, tz = plein.t[2] - 14 * free.boom;
  const suivi = az - 24 * RAD; scene.environmentRotation.y = .255 + suivi; rim.position.set(3, 3.5, -7).applyAxisAngle(HAUT, suivi); scene.environmentIntensity = 1.05; key.intensity = 1.5; rim.intensity = 1.1; lampe.intensity = lueur.intensity = ecranL.intensity = 0;
  for (const k of ['light_left', 'light_right']) for (const m of P[k].mats) m.emissiveIntensity = 1.35; nappe.material.opacity = .14 * (1 - live.light_left.g); aura.material.opacity = .15 * (1 - live.logo_glow.g);
  const cut = lerp(-170, 100, free.cut); plan.constant = -cut * .01; U.uCut.value = cut > -160 ? 1 : 0;
  const pose = clamp(1 - Math.abs(P.tub_left.g.position.z) / 40); solU.ao.value = pose; solU.pool.value = 0; solU.amt.value = reflets ? .9 * pose : 0;
  camera.fov = 26; v3.set(D * Math.sin(az) * Math.cos(el), plein.t[1] - D * Math.cos(az) * Math.cos(el), tz + D * Math.sin(el));
  camera.position.set(v3.x, v3.z, -v3.y).multiplyScalar(.01); camera.lookAt(0, tz * .01, -plein.t[1] * .01); camera.setViewOffset(W, H, -r.x * W, -r.y * H, W, H); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (bouge !== ombreCle) { ombreCle = bouge; renderer.shadowMap.needsUpdate = true; }
  if (solU.amt.value > .02 && el > .02 && prete) { reflet.scale.z = -1; U.uMir.value = 1; root.updateMatrixWorld(true); floor.visible = false; const nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(RT); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NeutralToneMapping; reflet.scale.z = 1; U.uMir.value = 0; root.updateMatrixWorld(true); floor.visible = true; renderer.shadowMap.needsUpdate = nu; }
  renderer.render(scene, camera); if (!prete) { prete = true; dirty = 4; }
}
let reflets = true; dessus.visible = false;

// ---------- Explorateur
const GROUPS = { lid_left: ['lid_left', 'lid_right'], plank: ['plank', 'nose_left', 'nose_right', 'plank_left_screws', 'plank_right_screws', 'nose_screw_left', 'nose_screw_right'], cap: ['cap', 'button', 'button_nut', 'dot_led'], logo_face: ['logo_face', 'logo_glow', 'logo_lamp', 'logo_leds', 'light_left', 'light_right', 'led_strip', 'rail_left', 'rail_right'], fan: ['fan', 'fan_screws'], cooler: ['cooler'], board: ['board', 'memory', 'memory_b', 'board_top_screws', 'standoffs', 'board_low_screws', 'board_washers'], ssd: ['ssd', 'ssd_screws'], regulator: ['regulator', 'converter_5v'], controller: ['controller', 'esp_holder', 'esp_cable'], hub: ['hub', 'mini_hub', 'usb_board', 'usb_screws'], ports: ['ports', 'port_plate', 'plate_screws'], tub_left: ['tub_left', 'tub_right', 'join_screws', 'rear_screw'], battery: ['battery', 'hatch', 'hatch_screws', 'feet', 'tall_feet', 'lid_left_screws', 'lid_right_screws'] };
const groupOf = n => Object.keys(GROUPS).find(g => GROUPS[g].includes(n)), stage = $('#manip'), pieces = $$('#pieces button'), texte = $('#piece-texte'), range = $('#demonter'), lame = $('#couper');
function choose(g) { free.pick = free.pick === g ? null : g; pieces.forEach(b => b.setAttribute('aria-pressed', b.dataset.p === free.pick)); const b = pieces.find(b => b.dataset.p === free.pick); texte.textContent = b ? b.dataset.t : texte.dataset.vide; dirty = 40; }
pieces.forEach(b => b.addEventListener('click', () => choose(b.dataset.p))); range.addEventListener('input', () => { free.boomTo = range.value / 100; dirty = 20; }); lame.addEventListener('input', () => { free.cutTo = lame.value / 100; dirty = 20; });
let drag = null; const doigts = new Map(); let pince = 0; const zoome = z => { free.zoomTo = clamp(z, .7, 5); dirty = 20; };
stage.addEventListener('wheel', e => { e.preventDefault(); zoome(free.zoomTo * Math.exp(-e.deltaY * .0014)); }, { passive: false });
const ecart = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
stage.addEventListener('pointerdown', e => { doigts.set(e.pointerId, [e.clientX, e.clientY]); free.yawTo = null; if (doigts.size === 2) { pince = free.zoomTo / ecart(); if (drag) drag.move = 99; } drag = { x: e.clientX, y: e.clientY, yaw: free.yaw, pitch: free.pitch, move: doigts.size > 1 ? 99 : 0 }; stage.setPointerCapture(e.pointerId); stage.classList.add('tient'); });
stage.addEventListener('pointermove', e => { if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size > 1) { zoome(pince * ecart()); return; } if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.move = Math.max(drag.move, Math.hypot(dx, dy)); free.yaw = drag.yaw - dx * .0075; free.pitch = clamp(drag.pitch + dy * .005, -1.2, 1.12); dirty = 4; });
const ray = new THREE.Raycaster(), release = e => { doigts.delete(e.pointerId); if (doigts.size) { const [x, y] = [...doigts.values()][0]; drag = { x, y, yaw: free.yaw, pitch: free.pitch, move: 99 }; return; } stage.classList.remove('tient'); if (drag && drag.move < 5 && e.type === 'pointerup') { ray.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), camera); const hit = ray.intersectObjects(names.map(n => P[n].g).filter(g => g.visible), true).find(h => h.object.userData.part), g = hit && groupOf(hit.object.userData.part); if (g) choose(g); else if (free.pick) choose(free.pick); } drag = null; };
stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
stage.addEventListener('keydown', e => { const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (k) { e.preventDefault(); free.yaw += k[0]; free.pitch = clamp(free.pitch + k[1], -1.2, 1.12); dirty = 4; } });
const VUES = { coin: [0, 0], avant: [-30, -12], arriere: [150, 0], dessus: [-30, 64], dessous: [-30, -68] };
$$('[data-vue]').forEach(b => b.addEventListener('click', () => { const [y, p] = VUES[b.dataset.vue]; free.yaw = Math.atan2(Math.sin(free.yaw), Math.cos(free.yaw)); let t = y * RAD; if (t - free.yaw > Math.PI) t -= 2 * Math.PI; if (t - free.yaw < -Math.PI) t += 2 * Math.PI; free.yawTo = t; free.pitchTo = p * RAD; zoome(1); }));

// ---------- Boucle : on ne dessine que si la rubrique est à l'écran et que quelque chose bouge
measure(); addEventListener('resize', measure);
let last = 0, lent = 0, vite = 0;
const loop = ms => { requestAnimationFrame(loop); const d = ms - last; last = ms; if (!visible || dirty <= 0) { prevT = ms / 1000; return; } dirty--; frame(ms / 1000);
  if (d > 4 && d < 200) { if (d > 24) lent++; else vite++; if (lent + vite >= 50) { if (lent > 30) { if (ratio > .62) { ratio *= .82; measure(); } else reflets = false; } lent = vite = 0; } } };
await renderer.compileAsync(scene, camera); frame(0); requestAnimationFrame(loop);
export const montrer = o => { const v = o > .01; canvas.style.opacity = o; if (v !== visible) { visible = v; canvas.style.visibility = v ? 'visible' : 'hidden'; dirty = 10; } };
export const essai = { free, frame, bouge() { dirty = 10; } };

montrer(1); document.documentElement.classList.add('pret');
