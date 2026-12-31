// Entre deux images calculées, chaque point suit son vrai trajet : la puce graphique dessine l'instant exact, sans fondu ni saut.
export function creerGlisse(c) {
  const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!hp?.precision) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform vec4 r;varying highp vec2 v;void main(){v=(vec2(p.x,1.-p.y)-r.xy)/r.zw;gl_Position=vec4(p*2.-1.,0.,1.);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D a,b,f;uniform float t;uniform vec2 s,e;void main(){vec4 m=(texture2D(f,v)*255.-128.)/127.;vec2 F=m.xy*s,B=m.zw*s;float q=1.-t;vec2 A=v-q*t*F+t*t*B,D=v+q*q*F-t*q*B;vec3 c=mix(texture2D(a,A).rgb,texture2D(b,D).rgb,smoothstep(.3,.7,t));vec2 x=vec2(e.x,0.),y=vec2(0.,e.y);vec3 n=t<.5?texture2D(a,A+x).rgb+texture2D(a,A-x).rgb+texture2D(a,A+y).rgb+texture2D(a,A-y).rgb-4.*texture2D(a,A).rgb:texture2D(b,D+x).rgb+texture2D(b,D-x).rgb+texture2D(b,D+y).rgb+texture2D(b,D-y).rgb-4.*texture2D(b,D).rgb;gl_FragColor=vec4(c-clamp(n*.22,-.09,.09),1.);}'));
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['r', 'a', 'b', 'f', 't', 's', 'e']) U[n] = gl.getUniformLocation(p, n); gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1); gl.uniform1i(U.f, 2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const T = new Map(); let tour = 0, mort = false; const nb = 14; c.addEventListener('webglcontextlost', () => { mort = true; });
  const texture = (cle, source, flux) => { // on garde les quatorze dernières sur la puce, réemployées sans nouvelle allocation
    let o = T.get(cle); if (o && o.source === source) { o.tour = tour; return o.t; }
    if (!o && T.size >= nb) { let v = null; for (const [k, q] of T) if (q.tour < tour - 1 && (!v || q.tour < T.get(v).tour)) v = k; if (v) { gl.deleteTexture(T.get(v).t); T.delete(v); } }
    const t = o?.t ?? gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (flux) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, flux[0], flux[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, source); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    T.set(cle, { t, source, tour }); return t;
  };
  return {
    get mort() { return mort; }, vide() { for (const o of T.values()) gl.deleteTexture(o.t); T.clear(); },
    avance(cle, bmp) { if (!mort && !T.has(cle)) { gl.activeTexture(gl.TEXTURE3); texture(cle, bmp); return true; } return false; },
    dessine(ka, a, kb, b, kf, flux, t, C, W, H) {
      tour++; gl.activeTexture(gl.TEXTURE3); const A = texture(ka, a), B = texture(kb, b), F = texture('~' + kf, flux.d, flux.t);
      [A, B, F].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      gl.viewport(0, 0, c.width, c.height); gl.uniform4f(U.r, C.x / W, C.y / H, C.w / W, C.h / H); gl.uniform1f(U.t, t); gl.uniform2f(U.s, flux.s[0], flux.s[1]); gl.uniform2f(U.e, 1 / a.width, 1 / a.height); gl.drawArrays(gl.TRIANGLES, 0, 3); if (tour === 1 && gl.getError()) mort = true; return !mort;
    }
  };
}
