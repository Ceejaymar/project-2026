'use client';

import { useEffect, useRef } from 'react';
import styles from './weight-wave.module.css';

const LINES = ['HEAVY WHERE', 'YOU LOOK,', 'LIGHT WHERE', "YOU DON'T."];
const MIN_WEIGHT = 100;
const MAX_WEIGHT = 900;
const RIPPLE_SPEED = 700;
const RIPPLE_LIFE = 1.3;

// Characters repeat within a line, so their position is their identity.
const GLYPH_LINES = LINES.map((line, l) => ({
  id: `line-${l}`,
  glyphs: Array.from(line).map((char, c) => ({ char, id: `${l}-${c}` })),
}));

type Ripple = { x: number; y: number; t: number };

export default function WeightWave() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const chars = Array.from(root.querySelectorAll<HTMLSpanElement>('[data-char]'));
    const n = chars.length;
    const cx = new Float32Array(n);
    const cy = new Float32Array(n);
    const weight = new Float32Array(n).fill(300);
    const written = new Float32Array(n).fill(-1);
    const writtenAccent = new Float32Array(n).fill(-1);
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const pointer = { x: 0, y: 0, inside: false };
    const ripples: Ripple[] = [];
    let width = 1;
    let raf = 0;
    let last = 0;
    let time = 0;
    let visible = false;

    const measure = () => {
      const rootRect = root.getBoundingClientRect();
      width = rootRect.width || 1;
      chars.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        cx[i] = r.left - rootRect.left + r.width / 2;
        cy[i] = r.top - rootRect.top + r.height / 2;
      });
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      time += dt;

      while (ripples.length && time - ripples[0].t > RIPPLE_LIFE) ripples.shift();

      const sigma = width * 0.13;
      const ease = 1 - Math.exp(-11 * dt);
      const breathing = !motionQuery.matches;

      for (let i = 0; i < n; i++) {
        let target: number;
        if (pointer.inside) {
          const dx = cx[i] - pointer.x;
          const dy = (cy[i] - pointer.y) * 1.4;
          const falloff = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
          target = MIN_WEIGHT + (MAX_WEIGHT - MIN_WEIGHT) * falloff;
        } else {
          target = breathing ? 320 + 160 * Math.sin(time * 1.3 - i * 0.28) : 320;
        }

        let accent = 0;
        for (const ripple of ripples) {
          const age = time - ripple.t;
          const d = Math.hypot(cx[i] - ripple.x, cy[i] - ripple.y);
          const band = Math.exp(-((d - age * RIPPLE_SPEED) ** 2) / (2 * 34 * 34));
          const fade = 1 - age / RIPPLE_LIFE;
          target += (MAX_WEIGHT - target) * band * fade;
          accent = Math.max(accent, band * fade);
        }

        weight[i] += (target - weight[i]) * ease;

        const rounded = Math.round(weight[i]);
        if (Math.abs(rounded - written[i]) >= 2) {
          written[i] = rounded;
          chars[i].style.fontWeight = String(rounded);
          chars[i].style.setProperty(
            '--p',
            ((rounded - MIN_WEIGHT) / (MAX_WEIGHT - MIN_WEIGHT)).toFixed(3),
          );
        }
        const a = Math.round(accent * 50) / 50;
        if (a !== writtenAccent[i]) {
          writtenAccent[i] = a;
          chars[i].style.setProperty('--a', String(a));
        }
      }
    };

    const start = () => {
      if (raf || !visible) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const locate = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };
    const onMove = (event: PointerEvent) => {
      locate(event);
      pointer.inside = true;
    };
    const onLeave = () => {
      pointer.inside = false;
    };
    const onDown = (event: PointerEvent) => {
      locate(event);
      ripples.push({ x: pointer.x, y: pointer.y, t: time });
      if (ripples.length > 4) ripples.shift();
    };

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(root);
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    intersectionObserver.observe(root);
    document.fonts?.ready.then(measure);

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointerdown', onDown);

    return () => {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <div ref={rootRef} className={styles.root}>
      <p className={styles.text}>
        <span className="visuallyHidden">{LINES.join(' ')}</span>
        {GLYPH_LINES.map((line) => (
          <span key={line.id} className={styles.line} aria-hidden="true">
            {line.glyphs.map((glyph) => (
              <span key={glyph.id} data-char="" className={styles.char}>
                {glyph.char}
              </span>
            ))}
          </span>
        ))}
      </p>
    </div>
  );
}
