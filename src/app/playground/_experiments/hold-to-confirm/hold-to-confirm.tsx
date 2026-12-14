'use client';

import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import styles from './hold-to-confirm.module.css';

const HOLD_SECONDS = 1.4;
const RESET_MS = 1800;
const SPARKS = 18;

type Status = 'idle' | 'holding' | 'done';

const LABELS: Record<Status, string> = {
  idle: 'Hold to confirm',
  holding: 'Keep holding',
  done: 'Confirmed',
};

const SPARK_ANGLES = Array.from({ length: SPARKS }, (_, i) => ({
  id: `spark-${i}`,
  angle: (i / SPARKS) * Math.PI * 2 + (i % 2) * 0.12,
  distance: 70 + (i % 3) * 22,
  tone: i % 3,
}));

export default function HoldToConfirm() {
  const progress = useMotionValue(0);
  const [status, setStatus] = useState<Status>('idle');
  const [burst, setBurst] = useState(0);
  const controls = useRef<AnimationPlaybackControls | null>(null);
  const resetTimer = useRef<number | undefined>(undefined);
  const percentRef = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();

  const inverse = useTransform(progress, (value) => (1 - value) * 100);
  const clipPath = useMotionTemplate`inset(0 ${inverse}% 0 0)`;
  const scale = useTransform(progress, [0, 1], [1, 0.955]);

  useMotionValueEvent(progress, 'change', (value) => {
    if (percentRef.current) {
      percentRef.current.textContent = `${String(Math.round(value * 100)).padStart(3, '0')}%`;
    }
  });

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  function complete() {
    setStatus('done');
    setBurst((count) => count + 1);
    resetTimer.current = window.setTimeout(() => {
      controls.current = animate(progress, 0, { duration: 0.5, ease: [0.22, 1, 0.36, 1] });
      setStatus('idle');
    }, RESET_MS);
  }

  function begin() {
    if (status !== 'idle') return;
    setStatus('holding');
    controls.current?.stop();
    controls.current = animate(progress, 1, {
      duration: HOLD_SECONDS * (1 - progress.get()),
      ease: 'linear',
      onComplete: complete,
    });
  }

  function cancel() {
    if (status !== 'holding' || progress.get() >= 1) return;
    controls.current?.stop();
    controls.current = animate(progress, 0, { type: 'spring', stiffness: 320, damping: 30 });
    setStatus('idle');
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault();
      begin();
    }
  }

  function onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      cancel();
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.wrap}>
        <AnimatePresence>
          {status === 'done' && !reduceMotion
            ? SPARK_ANGLES.map((spark) => (
                <motion.span
                  key={`${burst}-${spark.id}`}
                  className={styles.spark}
                  data-tone={spark.tone}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{
                    x: Math.cos(spark.angle) * spark.distance * 1.6,
                    y: Math.sin(spark.angle) * spark.distance,
                    opacity: 0,
                    scale: 0.3,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                />
              ))
            : null}
        </AnimatePresence>

        <motion.button
          type="button"
          className={styles.button}
          data-status={status}
          style={{ scale }}
          onPointerDown={begin}
          onPointerUp={cancel}
          onPointerLeave={cancel}
          onPointerCancel={cancel}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onContextMenu={(event) => event.preventDefault()}
          aria-label={status === 'done' ? 'Confirmed' : 'Press and hold to confirm'}
        >
          <span className={styles.label} aria-hidden="true">
            {LABELS[status]}
          </span>
          <motion.span className={styles.fill} style={{ clipPath }} aria-hidden="true">
            <span className={styles.label}>{LABELS[status]}</span>
          </motion.span>
        </motion.button>
      </div>

      <p className={styles.meta} aria-hidden="true">
        <span ref={percentRef}>000%</span>
        <span>{status === 'holding' ? 'release to cancel' : `${HOLD_SECONDS}s hold`}</span>
      </p>
      <span className="visuallyHidden" aria-live="polite">
        {status === 'done' ? 'Confirmed' : ''}
      </span>
    </div>
  );
}
