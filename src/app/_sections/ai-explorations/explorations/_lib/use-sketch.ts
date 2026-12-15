'use client';

import { useEffect, useRef } from 'react';
import { readThemeColors, type ThemeColors } from './theme-colors';

export type SketchPointer = {
  /** Position in CSS pixels, relative to the canvas. */
  x: number;
  y: number;
  /** Smoothed velocity in CSS pixels per second. */
  vx: number;
  vy: number;
  inside: boolean;
  down: boolean;
  downX: number;
  downY: number;
  /** True once a press has travelled far enough to count as a drag. */
  dragged: boolean;
};

export type SketchEvent = {
  type: 'down' | 'up' | 'tap' | 'doubletap' | 'key';
  x: number;
  y: number;
  key?: string;
};

export type SketchEnv<C> = {
  canvas: HTMLCanvasElement;
  ctx: C;
  /** Size in CSS pixels. */
  width: number;
  height: number;
  dpr: number;
  /** Seconds of simulated time; only advances while the sketch is on screen. */
  time: number;
  /** Seconds since the previous frame, capped so a background tab does not explode the sim. */
  dt: number;
  colors: ThemeColors;
  reducedMotion: boolean;
  pointer: SketchPointer;
  /** Pointer and key events since the previous frame. Cleared after every frame. */
  events: SketchEvent[];
  /**
   * Keys held down while the canvas has focus, by `KeyboardEvent.key`. Emptied on key up, blur
   * and teardown, so a key can never stay stuck. Only a focusable canvas ever receives keys.
   */
  keys: Set<string>;
};

export type Sketch<C> = {
  frame: (env: SketchEnv<C>) => void;
  resize?: (env: SketchEnv<C>) => void;
  /** Theme changed or web fonts finished loading: rebuild anything that caches colors or text. */
  restyle?: (env: SketchEnv<C>) => void;
  dispose?: () => void;
};

export type SketchFactory<C> = (env: SketchEnv<C>) => Sketch<C>;

const MAX_DT = 1 / 30;
const DRAG_THRESHOLD = 5;
const TAP_MAX_SECONDS = 0.4;
const DOUBLE_TAP_SECONDS = 0.32;

function get2d(canvas: HTMLCanvasElement) {
  return canvas.getContext('2d');
}

function getGL(canvas: HTMLCanvasElement) {
  return canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
}

function prepare2d(env: SketchEnv<CanvasRenderingContext2D>) {
  env.ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
}

function useSketchCore<C>(
  factory: SketchFactory<C>,
  getContext: (canvas: HTMLCanvasElement) => C | null,
  beforeFrame?: (env: SketchEnv<C>) => void,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = getContext(canvas);
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const env: SketchEnv<C> = {
      canvas,
      ctx,
      width: 0,
      height: 0,
      dpr: 1,
      time: 0,
      dt: 1 / 60,
      colors: readThemeColors(canvas),
      reducedMotion: motionQuery.matches,
      pointer: {
        x: -9999,
        y: -9999,
        vx: 0,
        vy: 0,
        inside: false,
        down: false,
        downX: 0,
        downY: 0,
        dragged: false,
      },
      events: [],
      keys: new Set(),
    };

    const sketch = factory(env);
    const pointer = env.pointer;

    let raf = 0;
    let lastNow = 0;
    let visible = false;
    let prevX = pointer.x;
    let prevY = pointer.y;
    let downAt = 0;
    let lastTapAt = -1;
    let lastTapX = 0;
    let lastTapY = 0;
    let activePointer: number | null = null;

    const draw = () => {
      beforeFrame?.(env);
      sketch.frame(env);
      env.events.length = 0;
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = lastNow ? Math.min((now - lastNow) / 1000, MAX_DT) : 1 / 60;
      lastNow = now;
      env.dt = dt;
      env.time += dt;

      const instantVx = pointer.inside ? (pointer.x - prevX) / dt : 0;
      const instantVy = pointer.inside ? (pointer.y - prevY) / dt : 0;
      pointer.vx = pointer.vx * 0.55 + instantVx * 0.45;
      pointer.vy = pointer.vy * 0.55 + instantVy * 0.45;
      prevX = pointer.x;
      prevY = pointer.y;

      draw();
    };

    const start = () => {
      if (raf || !visible || env.width === 0) return;
      lastNow = 0;
      raf = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    // Size ---------------------------------------------------------------
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      env.dpr = Math.min(window.devicePixelRatio || 1, 2);
      env.width = rect.width;
      env.height = rect.height;
      canvas.width = Math.round(rect.width * env.dpr);
      canvas.height = Math.round(rect.height * env.dpr);
      sketch.resize?.(env);
      // Paint immediately so a resize never flashes an empty canvas.
      draw();
      start();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    // Visibility: only animate while on screen ----------------------------
    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
        else stop();
      },
      { rootMargin: '120px 0px' },
    );
    intersectionObserver.observe(canvas);

    // Theme + fonts ------------------------------------------------------
    const restyle = () => {
      env.colors = readThemeColors(canvas);
      sketch.restyle?.(env);
      if (env.width) draw();
    };
    const themeObserver = new MutationObserver(restyle);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style'],
    });
    let disposed = false;
    document.fonts?.ready.then(() => {
      if (!disposed) restyle();
    });

    const onMotionChange = () => {
      env.reducedMotion = motionQuery.matches;
    };
    motionQuery.addEventListener('change', onMotionChange);

    // Pointer --------------------------------------------------------------
    const locate = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };

    const onPointerEnter = (event: PointerEvent) => {
      locate(event);
      prevX = pointer.x;
      prevY = pointer.y;
      pointer.inside = true;
    };

    const onPointerMove = (event: PointerEvent) => {
      locate(event);
      pointer.inside = true;
      if (
        pointer.down &&
        !pointer.dragged &&
        Math.hypot(pointer.x - pointer.downX, pointer.y - pointer.downY) > DRAG_THRESHOLD
      ) {
        pointer.dragged = true;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || activePointer !== null) return;
      activePointer = event.pointerId;
      locate(event);
      if (!pointer.inside) {
        prevX = pointer.x;
        prevY = pointer.y;
      }
      pointer.inside = true;
      pointer.down = true;
      pointer.dragged = false;
      pointer.downX = pointer.x;
      pointer.downY = pointer.y;
      downAt = performance.now() / 1000;
      canvas.setPointerCapture(event.pointerId);
      env.events.push({ type: 'down', x: pointer.x, y: pointer.y });
    };

    const release = (event: PointerEvent, cancelled: boolean) => {
      if (event.pointerId !== activePointer) return;
      activePointer = null;
      locate(event);
      pointer.down = false;
      env.events.push({ type: 'up', x: pointer.x, y: pointer.y });

      const now = performance.now() / 1000;
      if (!cancelled && !pointer.dragged && now - downAt < TAP_MAX_SECONDS) {
        env.events.push({ type: 'tap', x: pointer.x, y: pointer.y });
        if (
          now - lastTapAt < DOUBLE_TAP_SECONDS &&
          Math.hypot(pointer.x - lastTapX, pointer.y - lastTapY) < 30
        ) {
          env.events.push({ type: 'doubletap', x: pointer.x, y: pointer.y });
          lastTapAt = -1;
        } else {
          lastTapAt = now;
          lastTapX = pointer.x;
          lastTapY = pointer.y;
        }
      }
      pointer.dragged = false;

      // Touch has no hover: once the finger lifts, the pointer is gone.
      if (event.pointerType !== 'mouse') pointer.inside = false;
    };

    const onPointerUp = (event: PointerEvent) => release(event, false);
    const onPointerCancel = (event: PointerEvent) => release(event, true);

    const onPointerLeave = () => {
      if (!pointer.down) pointer.inside = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      env.keys.add(event.key);
      env.events.push({ type: 'key', key: event.key, x: pointer.x, y: pointer.y });
      if (event.key.startsWith('Arrow') || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      env.keys.delete(event.key);
    };

    const onBlur = () => {
      env.keys.clear();
    };

    canvas.addEventListener('pointerenter', onPointerEnter);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('blur', onBlur);

    return () => {
      disposed = true;
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      canvas.removeEventListener('pointerenter', onPointerEnter);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('blur', onBlur);
      env.keys.clear();
      sketch.dispose?.();
    };
  }, [factory, getContext, beforeFrame]);

  return canvasRef;
}

/**
 * Runs a 2D canvas sketch: sizes the canvas for the device pixel ratio, animates only while
 * on screen, keeps theme colors current and normalises mouse + touch input.
 * Pass a factory defined at module scope so it stays referentially stable.
 */
export function useSketch(factory: SketchFactory<CanvasRenderingContext2D>) {
  return useSketchCore(factory, get2d, prepare2d);
}

/** Same lifecycle as `useSketch`, with a WebGL2 context instead of 2D. */
export function useGLSketch(factory: SketchFactory<WebGL2RenderingContext>) {
  return useSketchCore(factory, getGL);
}

export type Sketch2D = Sketch<CanvasRenderingContext2D>;
export type Env2D = SketchEnv<CanvasRenderingContext2D>;
