'use client';

import { TAU, wrapAngle } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './detent-dial.module.css';

const DETENTS = 24;
const STEP = TAU / DETENTS;
const DETENT_TORQUE = 70;
const FRICTION = 1.3;
const SETTLE_DAMPING = 16;
const KNURLS = 72;

function createDetentDial(env: Env2D): Sketch2D {
  let theta = 0;
  let omega = 0;
  let dragging = false;
  let lastAngle = 0;
  let index = 0;
  let pulse = 0;
  let keyTarget: number | null = null;
  const flash = new Float32Array(DETENTS);
  let cursor = '';

  const detentValue = (i: number) => ((i % DETENTS) + DETENTS) % DETENTS;

  return {
    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, canvas } = env;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.28;
      const overKnob = pointer.inside && Math.hypot(pointer.x - cx, pointer.y - cy) < radius * 1.3;

      for (const event of env.events) {
        if (event.type === 'down' && Math.hypot(event.x - cx, event.y - cy) < radius * 1.3) {
          dragging = true;
          keyTarget = null;
          lastAngle = Math.atan2(event.y - cy, event.x - cx);
          omega = 0;
        } else if (event.type === 'up') {
          dragging = false;
        } else if (event.type === 'key' && event.key) {
          const delta =
            event.key === 'ArrowRight' || event.key === 'ArrowUp'
              ? 1
              : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
                ? -1
                : 0;
          if (delta) keyTarget = (Math.round(theta / STEP) + delta) * STEP;
        }
      }

      if (dragging && pointer.down) {
        const angle = Math.atan2(pointer.y - cy, pointer.x - cx);
        const delta = wrapAngle(angle - lastAngle);
        lastAngle = angle;
        theta += delta;
        omega = omega * 0.5 + (delta / dt) * 0.5;
      } else {
        let alpha: number;
        if (keyTarget !== null) {
          alpha = -(theta - keyTarget) * 260 - omega * 26;
          if (Math.abs(theta - keyTarget) < 0.0005 && Math.abs(omega) < 0.01) keyTarget = null;
        } else {
          // Detents: a periodic torque with stable zeros on every step. Coast freely when
          // spinning fast, damp hard when slow so it clicks into place instead of ringing.
          const friction = Math.abs(omega) < 4 ? SETTLE_DAMPING : FRICTION;
          alpha = -DETENT_TORQUE * Math.sin(DETENTS * theta) - friction * omega;
        }
        omega += alpha * dt;
        theta += omega * dt;
      }

      const nextIndex = Math.round(theta / STEP);
      if (nextIndex !== index) {
        index = nextIndex;
        flash[detentValue(index)] = 1;
        pulse = 1;
        canvas.setAttribute('aria-valuenow', String(detentValue(index)));
        canvas.setAttribute('aria-valuetext', `${detentValue(index)} of ${DETENTS}`);
      }
      pulse = Math.max(0, pulse - dt * 6);
      for (let i = 0; i < DETENTS; i++) flash[i] = Math.max(0, flash[i] - dt * 2.5);

      const nextCursor = dragging ? 'grabbing' : overKnob ? 'grab' : 'default';
      if (nextCursor !== cursor) {
        cursor = nextCursor;
        canvas.style.cursor = cursor;
      }

      ctx.clearRect(0, 0, w, h);
      const active = detentValue(index);

      // Scale ticks (fixed)
      for (let i = 0; i < DETENTS; i++) {
        const a = i * STEP - Math.PI / 2;
        const major = i % 6 === 0;
        const inner = radius * 1.16;
        const outer = radius * (major ? 1.3 : 1.24) + flash[i] * radius * 0.06;
        const color = i === active ? colors.accent : i === 0 ? colors.gold : colors.muted;
        ctx.strokeStyle = rgba(color, i === active ? 1 : 0.45 + flash[i] * 0.55);
        ctx.lineWidth = major ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.stroke();
        if (major) {
          ctx.fillStyle = rgba(colors.muted);
          ctx.font = `10px ${colors.fontMono}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const label = radius * 1.44;
          ctx.fillText(
            String(i).padStart(2, '0'),
            cx + Math.cos(a) * label,
            cy + Math.sin(a) * label,
          );
        }
      }

      // Knob body
      ctx.fillStyle = rgba(colors.raised);
      ctx.strokeStyle = overKnob || dragging ? rgba(colors.fg, 0.6) : rgba(colors.borderStrong);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Knurling turns with the knob.
      ctx.strokeStyle = rgba(colors.muted, 0.45);
      ctx.beginPath();
      for (let i = 0; i < KNURLS; i++) {
        const a = theta + (i / KNURLS) * TAU;
        ctx.moveTo(cx + Math.cos(a) * radius * 0.88, cy + Math.sin(a) * radius * 0.88);
        ctx.lineTo(cx + Math.cos(a) * radius * 0.97, cy + Math.sin(a) * radius * 0.97);
      }
      ctx.stroke();

      // Indicator
      const ia = theta - Math.PI / 2;
      ctx.strokeStyle = rgba(colors.fg);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ia) * radius * 0.6, cy + Math.sin(ia) * radius * 0.6);
      ctx.lineTo(cx + Math.cos(ia) * radius * 0.8, cy + Math.sin(ia) * radius * 0.8);
      ctx.stroke();
      ctx.fillStyle = rgba(colors.accent);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ia) * radius * 0.8, cy + Math.sin(ia) * radius * 0.8, 2.5, 0, TAU);
      ctx.fill();

      // Value
      const size = radius * 0.5 * (1 + pulse * 0.06);
      ctx.fillStyle = rgba(colors.fg);
      ctx.font = `${size}px ${colors.fontDisplay}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(active).padStart(2, '0'), cx, cy + size * 0.04);

      ctx.fillStyle = rgba(colors.muted);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`ω ${omega.toFixed(1).padStart(5, ' ')} rad/s`, 12, h - 12);
    },
  };
}

export default function DetentDial() {
  const canvasRef = useSketch(createDetentDial);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      tabIndex={0}
      role="slider"
      aria-label="Detent dial"
      aria-valuemin={0}
      aria-valuemax={23}
      aria-valuenow={0}
    />
  );
}
