'use client';

import type { DialConfig } from 'dialkit';
import dynamic from 'next/dynamic';
import { useCallback } from 'react';
import { clamp } from '../_lib/math';
import { type RGB, rgba } from '../_lib/theme-colors';
import { type Tune, useTuning, useTuningActive } from '../_lib/tuning';
import { type SketchEnv, useGLSketch } from '../_lib/use-sketch';
import styles from './liquid-lens.module.css';

/** Tuning dials. The defaults here are the production values. */
export const DIALS = {
  motion: {
    driftSpeed: [0.75, 0, 3, 0.05],
    driftRange: [0.75, 0, 1.6, 0.05],
    followStiffness: [110, 20, 300, 1],
    followDamping: [15, 4, 40, 0.5],
  },
  lens: {
    size: [0.22, 0.08, 0.35, 0.005],
    zoom: [3, 1, 4, 0.01],
    edgeBend: [0.45, 0, 1.5, 0.01],
  },
  aberration: {
    amount: [2.42, 0, 4, 0.01],
    edgeFocus: [3.1, 1, 8, 0.1],
    rgbSplit: [1, 0, 1, 0.01],
    accentTint: [0.06, 0, 0.3, 0.005],
  },
  deform: {
    stretch: [0.1, 0, 1, 0.01],
    stretchSensitivity: [1, 0.2, 4, 0.05],
    wobble: [1, 0, 5, 0.05],
    wobbleSpeed: [1, 0, 4, 0.05],
  },
  type: {
    headline: [1.15, 0.5, 1.6, 0.01],
    smallPrint: [1.16, 0.6, 2, 0.01],
  },
} satisfies DialConfig;

/** The panel and DialKit itself load only when someone opens this tile's controls. */
const LiquidLensDials = dynamic(() => import('./liquid-lens-dials'), { ssr: false });

/** The words painted under the lens. The DOM repeats them for screen readers. */
const HEADLINE = 'refract';
const SMALL_PRINT = [
  'a drop of glass bends whatever sits under it.',
  'the small print was always meant to be read up close.',
];

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uVel;
uniform float uTime;
uniform float uMag;
uniform vec3 uAccent;
uniform vec3 uGold;
uniform vec3 uRim;
uniform float uShadow;
uniform float uStretch;
uniform float uStretchK;
uniform float uWobble;
uniform float uEdge;
uniform float uSpread;
uniform float uCaAmount;
uniform float uCaFocus;
uniform float uCaMix;

out vec4 outColor;

vec3 sampleAt(vec2 px) {
  return texture(uTex, clamp(px / uRes, vec2(0.0), vec2(1.0))).rgb;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec3 base = sampleAt(frag);
  vec2 p = frag - uCenter;

  // Stretch the drop along its direction of travel, keeping roughly the same area.
  float speed = length(uVel);
  vec2 dir = speed > 1.0 ? uVel / speed : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float stretch = 1.0 + clamp(speed * uStretchK / (uRadius * 10.0), 0.0, uStretch);
  vec2 q = vec2(dot(p, dir) / stretch, dot(p, perp) * stretch);

  float angle = atan(q.y, q.x);
  float wobble = 1.0 + uWobble * (
    0.016 * sin(angle * 3.0 + uTime * 1.6)
    + 0.010 * sin(angle * 5.0 - uTime * 2.2));
  float r = uRadius * wobble;
  float n = length(q) / r;

  // Contact shadow, offset slightly below the drop.
  float shadowN = length(p + vec2(0.0, r * 0.12)) / r;
  float shadow = (1.0 - smoothstep(0.85, 1.45, shadowN)) * uShadow;
  vec3 outside = base * (1.0 - shadow);

  if (n > 1.0) {
    outColor = vec4(outside, 1.0);
    return;
  }

  float z = sqrt(max(0.0, 1.0 - n * n));

  // Magnify the middle, bend hard near the rim.
  float k = mix(uMag, 1.0, n * n) + pow(n, 7.0) * uEdge;
  vec2 offset = p * k;
  vec3 col = sampleAt(uCenter + offset);

  // Chromatic aberration: red bends a little less than blue, strongest toward the rim.
  float edgeWeight = pow(n, uCaFocus);
  float ca = edgeWeight * uCaAmount * 0.06;
  vec3 split = vec3(
    sampleAt(uCenter + offset * (1.0 + ca)).r,
    col.g,
    sampleAt(uCenter + offset * (1.0 - ca)).b
  );
  col = mix(col, split, uCaMix);

  // Dispersion tinted with the theme accents, layered on top of the split.
  float spread = edgeWeight * uSpread;
  float l0 = luma(col);
  float la = luma(sampleAt(uCenter + offset * (1.0 + spread)));
  float lg = luma(sampleAt(uCenter + offset * (1.0 - spread)));
  col = mix(col, uAccent, clamp(abs(la - l0) * 1.3, 0.0, 0.85));
  col = mix(col, uGold, clamp(abs(lg - l0) * 1.1, 0.0, 0.7));

  // Body: a touch darker toward the thick middle.
  col *= mix(1.0, 0.94, z);

  // Rim and specular.
  float rim = smoothstep(0.80, 0.985, n);
  col = mix(col, uRim, rim * 0.5);
  vec2 hl = q / r - vec2(-0.36, 0.40);
  float spec = exp(-dot(hl, hl) * 22.0);
  col = mix(col, vec3(1.0), spec * 0.55);
  vec2 hl2 = q / r - vec2(0.42, -0.5);
  col = mix(col, vec3(1.0), exp(-dot(hl2, hl2) * 60.0) * 0.18);

  float edge = 1.0 - smoothstep(1.0 - 1.5 / r, 1.0, n);

  outColor = vec4(mix(outside, col, edge), 1.0);
}`;

const UNIFORMS = [
  'uTex',
  'uRes',
  'uCenter',
  'uRadius',
  'uVel',
  'uTime',
  'uMag',
  'uAccent',
  'uGold',
  'uRim',
  'uShadow',
  'uStretch',
  'uStretchK',
  'uWobble',
  'uEdge',
  'uSpread',
  'uCaAmount',
  'uCaFocus',
  'uCaMix',
] as const;

type UniformName = (typeof UNIFORMS)[number];

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const vec3 = (c: RGB): [number, number, number] => [c.r / 255, c.g / 255, c.b / 255];

function createLiquidLens(env: SketchEnv<WebGL2RenderingContext>, tune: Tune<typeof DIALS>) {
  const gl = env.ctx;

  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (vs && fs) {
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
  }
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL API, not a React hook
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const location = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);

  const uniforms = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<UniformName, WebGLUniformLocation | null>;

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const source = document.createElement('canvas');
  const sctx = source.getContext('2d');

  const lens = { x: 0, y: 0, vx: 0, vy: 0, r: 0, rv: 0, mag: 1 / tune.current.lens.zoom };
  let placed = false;
  // Own clocks, so changing a speed dial never makes the drift or wobble jump.
  let driftClock = 0;
  let wobbleClock = 0;
  const painted = { headline: 0, smallPrint: 0 };

  function paintSource() {
    const { width: w, height: h, dpr, colors } = env;
    if (!sctx || w === 0 || h === 0) return;
    const { headline, smallPrint } = tune.current.type;
    painted.headline = headline;
    painted.smallPrint = smallPrint;
    source.width = Math.round(w * dpr);
    source.height = Math.round(h * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    sctx.fillStyle = rgba(colors.surface);
    sctx.fillRect(0, 0, w, h);

    // Dot lattice
    sctx.fillStyle = rgba(colors.borderStrong);
    for (let y = 12; y < h; y += 16) {
      for (let x = 12; x < w; x += 16) sctx.fillRect(x, y, 1, 1);
    }

    // Headline
    const size = Math.min(h * 0.34, w * 0.24) * headline;
    sctx.fillStyle = rgba(colors.fg);
    sctx.textAlign = 'center';
    sctx.textBaseline = 'alphabetic';
    sctx.font = `italic ${size}px ${colors.fontDisplay}`;
    sctx.fillText(HEADLINE, w / 2, h * 0.54);

    // Small print, which is what the lens is for.
    const print = Math.max(9, w * 0.016) * smallPrint;
    sctx.font = `${print}px ${colors.fontMono}`;
    sctx.fillStyle = rgba(colors.secondary);
    SMALL_PRINT.forEach((line, i) => {
      sctx.fillText(line, w / 2, h * 0.68 + i * Math.max(14, w * 0.026) * smallPrint);
    });

    sctx.textAlign = 'left';
    sctx.fillStyle = rgba(colors.muted);
    sctx.font = `${Math.max(9, w * 0.015)}px ${colors.fontMono}`;
    // sctx.fillText('n = 1.33', 16, 24);
    sctx.textAlign = 'right';
    // sctx.fillText('ø glass / water', w - 16, h - 16);

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  return {
    resize() {
      gl.viewport(0, 0, env.canvas.width, env.canvas.height);
      if (!placed) {
        lens.x = env.width / 2;
        lens.y = env.height / 2;
        lens.r = Math.min(env.width, env.height) * tune.current.lens.size * 0.78;
        placed = true;
      }
      paintSource();
    },
    restyle: paintSource,
    frame() {
      const { width: w, height: h, dpr, dt, pointer, colors, reducedMotion } = env;
      const { motion, lens: dial, deform, type, aberration } = tune.current;
      if (type.headline !== painted.headline || type.smallPrint !== painted.smallPrint) {
        paintSource();
      }
      driftClock += dt * motion.driftSpeed;
      wobbleClock += dt * deform.wobbleSpeed;
      const base = Math.min(w, h) * dial.size;

      let tx: number;
      let ty: number;
      let targetR: number;
      if (pointer.inside) {
        tx = pointer.x;
        ty = pointer.y;
        targetR = base;
      } else {
        const drift = reducedMotion ? 0 : motion.driftRange;
        tx = w / 2 + Math.sin(driftClock * 0.45) * w * 0.24 * drift;
        ty = h * 0.47 + Math.sin(driftClock * 0.8) * h * 0.08 * drift;
        targetR = base * 0.85;
      }

      // Underdamped springs: the drop lags, then settles with a little wobble.
      const ax = (tx - lens.x) * motion.followStiffness - lens.vx * motion.followDamping;
      const ay = (ty - lens.y) * motion.followStiffness - lens.vy * motion.followDamping;
      lens.vx += ax * dt;
      lens.vy += ay * dt;
      lens.x += lens.vx * dt;
      lens.y += lens.vy * dt;

      const ar = (targetR - lens.r) * 160 - lens.rv * 11;
      lens.rv += ar * dt;
      lens.r += lens.rv * dt;

      const targetMag = 1 / dial.zoom;
      lens.mag += (targetMag - lens.mag) * clamp(dt * 10, 0, 1);

      gl.uniform1i(uniforms.uTex, 0);
      gl.uniform2f(uniforms.uRes, env.canvas.width, env.canvas.height);
      gl.uniform2f(uniforms.uCenter, lens.x * dpr, (h - lens.y) * dpr);
      gl.uniform1f(uniforms.uRadius, Math.max(1, lens.r * dpr));
      gl.uniform2f(uniforms.uVel, lens.vx * dpr, -lens.vy * dpr);
      gl.uniform1f(uniforms.uTime, reducedMotion ? 0 : wobbleClock);
      gl.uniform1f(uniforms.uMag, lens.mag);
      gl.uniform3f(uniforms.uAccent, ...vec3(colors.accent));
      gl.uniform3f(uniforms.uGold, ...vec3(colors.gold));
      gl.uniform3f(uniforms.uRim, ...vec3(colors.fg));
      gl.uniform1f(uniforms.uShadow, colors.isDark ? 0.35 : 0.12);
      gl.uniform1f(uniforms.uStretch, deform.stretch);
      gl.uniform1f(uniforms.uStretchK, deform.stretchSensitivity);
      gl.uniform1f(uniforms.uWobble, deform.wobble);
      gl.uniform1f(uniforms.uEdge, dial.edgeBend);
      gl.uniform1f(uniforms.uSpread, aberration.accentTint);
      gl.uniform1f(uniforms.uCaAmount, aberration.amount);
      gl.uniform1f(uniforms.uCaFocus, aberration.edgeFocus);
      gl.uniform1f(uniforms.uCaMix, aberration.rgbSplit);

      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    },
  };
}

export default function LiquidLens() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('liquid-lens');
  const factory = useCallback(
    (env: SketchEnv<WebGL2RenderingContext>) => createLiquidLens(env, tune),
    [tune],
  );
  const canvasRef = useGLSketch(factory);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="A drop of glass that follows the pointer and magnifies the type beneath it."
      />
      {/* The type lives in a WebGL texture, so repeat its words for assistive technology. */}
      <p className="visually-hidden">
        {HEADLINE}. {SMALL_PRINT.join(' ')}
      </p>
      {tuning && <LiquidLensDials tune={tune} />}
    </>
  );
}
