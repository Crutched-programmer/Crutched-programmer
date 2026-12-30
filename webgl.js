/* ── WebGL hero backgrounds ──────────────────────────────────────────────
   Zero-dependency. Samples the site's cat GIF into a texture by drawing
   each animation frame to an offscreen 2D canvas, then applies a liquid
   warp / parallax / duotone shader per section. Falls back to a subtle
   procedural shader if the GIF can't be sampled (CORS), and to plain CSS
   if WebGL itself is unavailable. */
(() => {
  const canvases = [...document.querySelectorAll('canvas.gl-bg')];
  if (!canvases.length) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CAT_URL = getComputedStyle(document.documentElement)
    .getPropertyValue('--hero-cat').trim().replace(/^url\(["']?|["']?\)$/g, '');

  const ACCENTS = {
    mint:  [0.659, 0.902, 0.812],
    lime:  [0.863, 0.929, 0.757],
    peach: [1.0,   0.827, 0.714],
    coral: [1.0,   0.667, 0.647],
    rose:  [1.0,   0.545, 0.580],
  };

  const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){ v_uv = a_pos * .5 + .5; gl_Position = vec4(a_pos, 0., 1.); }`;

  const FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_time, u_dark, u_warp, u_mode, u_tintmix, u_gain;
uniform vec2 u_res, u_img, u_mouse;
uniform vec3 u_tint;

vec2 coverUv(vec2 uv){
  float ca = u_res.x / max(u_res.y, 1.0);
  float ia = u_img.x / max(u_img.y, 1.0);
  vec2 s = (ca > ia) ? vec2(1.0, ia / ca) : vec2(ca / ia, 1.0);
  return (uv - .5) * s + .5;
}

void main(){
  vec2 uv = v_uv;
  vec3 col;

  if (u_mode > .5) {
    vec2 cuv = coverUv(uv);
    cuv += (u_mouse - .5) * .035;
    float w1 = sin(cuv.y * 6.0 + u_time * .55);
    float w2 = sin(cuv.x * 8.0 - u_time * .38);
    cuv += vec2(w1, w2) * .012 * u_warp;
    float d  = distance(uv, u_mouse);
    cuv += normalize(vec2(cuv - u_mouse) + 1e-4)
         * sin(d * 22.0 - u_time * 2.1) * .006 * u_warp;
    col = texture2D(u_tex, clamp(cuv, 0.0, 1.0)).rgb;
    float lum = dot(col, vec3(.299, .587, .114));
    col = mix(col, mix(col * .3, vec3(1.), lum * lum) * u_tint, u_tintmix);
  } else {
    vec2 p = uv * vec2(u_res.x / u_res.y, 1.0) * 3.0;
    float flow = sin(p.x * 1.7 + u_time * .4)
               + sin(p.y * 2.3 - u_time * .3)
               + sin((p.x + p.y) * 1.1 + u_time * .22);
    float band = smoothstep(.4, 1.4, flow * .33 + .5);
    col = mix(vec3(.02), u_tint * .5, band * .55);
    col += u_tint * pow(max(0.0, 1.0 - distance(uv, u_mouse)), 3.0) * .10;
  }

  float vig = smoothstep(1.3, .3, length(uv - .5));
  col *= mix(mix(.72, 1.0, vig), 1.0, 1.0 - u_warp);   /* low-warp scenes keep the cat clear */
  col *= 1.0 - u_dark * (1.0 - smoothstep(.05, .95, uv.x) * .35);
  col *= 1.0 - .05 * u_warp * step(1.0, mod(gl_FragCoord.y, 3.0));
  col *= u_gain;
  gl_FragColor = vec4(col, 1.0);
}`;

  /* Shared animated-GIF frame pump (one <img>, one offscreen canvas). */
  const pump = { img: null, ready: false, tainted: false, cv: null, ctx: null };
  function initPump(onReady, onFail) {
    if (pump.img) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = 384; cv.height = 384;
        const ctx = cv.getContext('2d', { willReadFrequently: false });
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        pump.img = img; pump.cv = cv; pump.ctx = ctx; pump.ready = true;
        onReady();
      } catch (e) { onFail(); }
    };
    img.onerror = onFail;
    img.src = CAT_URL;
  }

  function makeScene(canvas) {
    const opts = { alpha: false, antialias: false, depth: false, stencil: false };
    const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return null;

    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([10, 10, 10]));

    const U = {};
    ['u_tex','u_time','u_dark','u_warp','u_mode','u_res','u_img','u_mouse','u_tint','u_tintmix','u_gain']
      .forEach(n => U[n] = gl.getUniformLocation(prog, n));

    const cfg = {
      dark: parseFloat(canvas.dataset.dark || '0.6'),
      warp: parseFloat(canvas.dataset.warp || '1'),
      tintmix: parseFloat(canvas.dataset.tintmix || '0.18'),
      gain: parseFloat(canvas.dataset.gain || '1'),
      tint: ACCENTS[canvas.dataset.tint] || ACCENTS.mint,
    };

    gl.uniform1i(U.u_tex, 0);
    gl.uniform1f(U.u_dark, cfg.dark);
    gl.uniform1f(U.u_warp, cfg.warp);
    gl.uniform1f(U.u_tintmix, cfg.tintmix);
    gl.uniform1f(U.u_gain, cfg.gain);
    gl.uniform3f(U.u_tint, cfg.tint[0], cfg.tint[1], cfg.tint[2]);
    gl.uniform2f(U.u_mouse, .5, .45);
    gl.uniform2f(U.u_img, 1, 1);

    return {
      canvas, gl, U,
      mode: 0, hasTex: false,
      mouse: { x: .5, y: .45, tx: .5, ty: .45 },
      resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w; canvas.height = h;
          gl.viewport(0, 0, w, h);
          gl.uniform2f(U.u_res, w, h);
        }
      },
      useTex() {
        if (!pump.ready) return false;
        try {
          pump.ctx.drawImage(pump.img, 0, 0, pump.cv.width, pump.cv.height);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pump.cv);
          this.hasTex = true; this.mode = 1;
          gl.uniform1f(U.u_mode, 1);
          gl.uniform2f(U.u_img, pump.img.naturalWidth || 1, pump.img.naturalHeight || 1);
          return true;
        } catch (e) { return false; }
      },
      draw(t) {
        this.resize();
        const m = this.mouse;
        m.x += (m.tx - m.x) * .06; m.y += (m.ty - m.y) * .06;
        gl.uniform1f(U.u_time, t);
        gl.uniform2f(U.u_mouse, m.x, m.y);
        if (this.hasTex) this.useTex();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  const scenes = [];
  const visible = new Set();
  const hasIO = typeof IntersectionObserver === 'function';

  canvases.forEach(canvas => {
    const scene = makeScene(canvas);
    if (!scene) { canvas.remove(); return; }   // CSS ::before fallback shows
    scenes.push(scene);
    if (!hasIO) visible.add(scene);

    const io = new IntersectionObserver(entries => {
      entries.forEach(e => e.isIntersecting ? visible.add(scene) : visible.delete(scene));
    }, { rootMargin: '80px' });
    io.observe(canvas);

    const section = canvas.closest('section') || canvas.parentElement;
    if (section && matchMedia('(pointer: fine)').matches) {
      section.addEventListener('pointermove', e => {
        const r = canvas.getBoundingClientRect();
        scene.mouse.tx = (e.clientX - r.left) / Math.max(r.width, 1);
        scene.mouse.ty = 1 - (e.clientY - r.top) / Math.max(r.height, 1);
      }, { passive: true });
    }
  });

  if (!scenes.length) return;

  const start = performance.now();
  let last = 0;
  const loop = now => {
    const t = (now - start) / 1000;
    if (now - last > 33) {                    // cap ~30fps — it's a background
      last = now;
      visible.forEach(s => s.draw(t));
    }
    requestAnimationFrame(loop);
  };

  initPump(
    () => { if (reduced) visible.forEach(s => s.draw(0)); },
    () => { /* procedural mode is already active */ }
  );

  if (reduced) {
    visible.forEach(s => s.draw(0));
    window.addEventListener('resize', () => visible.forEach(s => s.draw(0)), { passive: true });
  } else {
    requestAnimationFrame(loop);
  }
})();
