// Les images de passage, lues par la puce vidéo de l'appareil et gardées sur la puce graphique : le défilement n'attend plus rien.
export function creerVideo(c, { nb, reveille, abandon }) {
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') return null;
  let gl, p, U, mort = false, perdu = false, verif = 2, T = new Map(), S = new Map(), dec = null, conf = '', rates = 0, attente = [], enVol = new Map(), G = [], ici = 0, sens = 1, dernier = '';
  function graphique() {
    gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform vec4 r;uniform vec3 m,n;varying highp vec2 v;void main(){vec3 q=vec3((vec2(p.x,1.-p.y)-r.xy)/r.zw,1.);v=vec2(dot(m,q),dot(n,q));gl_Position=vec4(p*2.-1.,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D a;uniform vec2 e;uniform float k;void main(){vec3 c=texture2D(a,v).rgb;if(k>0.){vec2 x=vec2(e.x,0.),y=vec2(0.,e.y);vec3 n=texture2D(a,v+x).rgb+texture2D(a,v-x).rgb+texture2D(a,v+y).rgb+texture2D(a,v-y).rgb-4.*c;c-=clamp(n*k,-.09,.09);}gl_FragColor=vec4(c,1.);}'));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = {}; for (const n of ['r', 'a', 'e', 'k', 'm', 'n']) U[n] = gl.getUniformLocation(p, n); gl.uniform1i(U.a, 0); return true;
  }
  try { if (!graphique()) return null; } catch { return null; }
  const fini = () => { if (mort) return; mort = true; vide(); try { dec?.close(); } catch { } dec = null; abandon(); };
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; T.clear(); S.clear(); }); c.addEventListener('webglcontextrestored', () => { dernier = ''; perdu = false; verif = 2; if (!graphique()) fini(); reveille(); });
  const envoie = (o, src) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); if (!o.w) for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); o.w = src.displayWidth ?? src.width; o.h = src.displayHeight ?? src.height; };
  const plusLoin = M => { let v = null, d = -1; for (const k of M.keys()) { const e = Math.abs(k - ici); if (e > d) { d = e; v = k; } } return [v, d]; };
  function vide() { for (const f of attente) f.close(); attente = []; enVol.clear(); if (!perdu) for (const M of [T, S]) for (const o of M.values()) gl.deleteTexture(o.t); T.clear(); S.clear(); dernier = ''; }
  function decodeur(g) {
    if (dec?.state === 'closed') dec = null;
    if (!dec) { conf = ''; dec = new VideoDecoder({ output: f => { rates = 0; if (mort || !enVol.size) { f.close(); return; } attente.push(f); reveille(); }, error: () => { dec = null; enVol.clear(); if (++rates > 6) fini(); else reveille(); } }); }
    if (conf !== g.cle) { conf = g.cle; dec.configure({ codec: g.codec, description: g.avcC, codedWidth: g.l, codedHeight: g.h, optimizeForLatency: true }); }
  }
  function sert() { // le groupe d'images le plus urgent d'abord : celui qu'on regarde, puis la suite dans le sens du geste, puis l'arrière
    while (!mort && enVol.size < 2) {
      let best = null, bd = 1e9;
      for (const g of G) { if (!g.d || enVol.has(g.i)) continue; const e0 = (g.i - ici) * sens, e1 = (g.i + g.n - 1 - ici) * sens, a = Math.min(e0, e1), b = Math.max(e0, e1), d = a <= 0 && b >= 0 ? 0 : a > 0 ? (a <= 18 ? a : 1e9) : (-b <= 9 ? -b * 2.5 : 1e9); if (d >= bd) continue; let manque = false; for (let k = 0; k < g.n && !manque; k++) manque = !T.has(g.i + k); if (manque) { bd = d; best = g; } }
      if (!best) return;
      try { decodeur(best); const g = best, D = dec; enVol.set(g.i, 1); let o = g.o; for (let k = 0; k < g.n; k++) { D.decode(new EncodedVideoChunk({ type: k ? 'delta' : 'key', timestamp: (g.i + k) * 1000, data: g.d.subarray(o, o + g.t[k]) })); o += g.t[k]; }
        D.flush().then(() => { g.fait = 1; if (!attente.some(f => dans(g, f))) enVol.delete(g.i); reveille(); }, () => { enVol.delete(g.i); reveille(); }); } catch { enVol.clear(); dec = null; if (++rates > 6) fini(); return; }
    }
  }
  const num = f => Math.round(f.timestamp / 1000), dans = (g, f) => num(f) >= g.i && num(f) < g.i + g.n;
  return {
    get mort() { return mort; }, get etat() { return { textures: T.size, arrets: S.size, attente: attente.length, enVol: enVol.size, prets: G.filter(g => g.d).length + '/' + G.length }; }, vide,
    passage(i, n, q, l, h) { let o = 0; for (let k = 0; k < n - 1; k += 8) { const m = Math.min(8, n - 1 - k), t = q.t.slice(k, k + m); G.push({ i: i + 1 + k, n: m, o, t, d: q.d, codec: q.codec, avcC: q.avcC, cle: q.cle, l, h }); o += t.reduce((a, b) => a + b, 0); } reveille(); },
    oublie() { G = []; vide(); },
    avance(x, s) { // une fois par image affichée : quelques copies vers la puce, jamais plus
      ici = x; sens = s; if (mort || perdu) return; attente.sort((a, b) => Math.abs(num(a) - ici) - Math.abs(num(b) - ici));
      for (let n = 0; n < 2 && attente.length; n++) { const f = attente.shift(), k = num(f); let o = T.get(k);
        if (!o) { if (T.size >= nb) { const [v, d] = plusLoin(T); if (d > Math.abs(k - ici)) { o = T.get(v); T.delete(v); } } else o = { t: gl.createTexture() }; if (o) { try { envoie(o, f); T.set(k, o); } catch { gl.deleteTexture(o.t); if (++rates > 6) { f.close(); fini(); return; } } } }
        f.close(); if (verif > 0 && verif-- && gl.getError()) { fini(); return; } }
      for (const g of G) if (g.fait && enVol.has(g.i) && !attente.some(f => dans(g, f))) { g.fait = 0; enVol.delete(g.i); }
      if (attente.length) reveille(); sert();
    },
    a: k => T.has(k) || S.has(k),
    arret(k, bmp) { if (mort || S.has(k) || perdu) return; let o; if (S.size >= 4) { const [v] = plusLoin(S); o = S.get(v); S.delete(v); } o ??= { t: gl.createTexture() }; envoie(o, bmp); S.set(k, o); },
    dessine(k, A, C, W, H) {
      if (mort || perdu) return false; const o = S.get(k) ?? T.get(k); if (!o) return false; const cle = [k, S.has(k), A, C.x, C.y, C.w, C.h, W, H, c.width, c.height].join(); if (cle === dernier) return true; dernier = cle;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.viewport(0, 0, c.width, c.height); gl.uniform4f(U.r, C.x / W, C.y / H, C.w / W, C.h / H); gl.uniform3f(U.m, A[0], A[1], A[2]); gl.uniform3f(U.n, A[3], A[4], A[5]); gl.uniform2f(U.e, 1 / o.w, 1 / o.h); gl.uniform1f(U.k, S.has(k) ? 0 : .2); gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
    }
  };
}
