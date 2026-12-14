'use client';

import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import styles from './split-flap.module.css';

const CHARSET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:-!?';
const WIDTH = 12;
const STEP_MS = 70;
const STAGGER_MS = 45;

const BOARDS: [string, string][] = [
  ['NOW BOARDING', 'GATE 07'],
  ['MAKE THINGS', 'THAT MOVE'],
  ['HELLO,', 'WORLD!'],
  ['LEAVES 09:41', 'ON TIME'],
  ['STAY', 'CURIOUS'],
];

const COLUMNS = Array.from({ length: WIDTH }, (_, i) => `col-${i}`);
const ROW_KEYS = ['row-top', 'row-bottom'];

function fit(text: string) {
  const trimmed = text.slice(0, WIDTH);
  const left = Math.floor((WIDTH - trimmed.length) / 2);
  return trimmed.padStart(trimmed.length + left).padEnd(WIDTH);
}

function indexOf(char: string) {
  return Math.max(0, CHARSET.indexOf(char));
}

type FlapProps = { target: string; delay: number; onMotion: (moving: boolean) => void };

function Flap({ target, delay, onMotion }: FlapProps) {
  const [current, setCurrent] = useState(target);
  const [previous, setPrevious] = useState(target);
  const [flips, setFlips] = useState(0);
  const [spins, setSpins] = useState(0);
  const moving = useRef(false);

  useEffect(() => {
    if (current === target && spins === 0) {
      if (moving.current) {
        moving.current = false;
        onMotion(false);
      }
      return;
    }
    const wait = moving.current ? STEP_MS : delay;
    if (!moving.current) {
      moving.current = true;
      onMotion(true);
    }
    const id = window.setTimeout(() => {
      const next = CHARSET[(indexOf(current) + 1) % CHARSET.length];
      setPrevious(current);
      setCurrent(next);
      setFlips((count) => count + 1);
      if (next === target && spins > 0) setSpins((count) => count - 1);
    }, wait);
    return () => window.clearTimeout(id);
  }, [current, target, spins, delay, onMotion]);

  function spin() {
    if (spins === 0 && current === target) setSpins(1);
  }

  return (
    <span
      className={styles.flap}
      onPointerEnter={spin}
      style={{ '--step': `${STEP_MS}ms` } as CSSProperties}
    >
      <span className={styles.top}>
        <span>{current}</span>
      </span>
      <span className={styles.bottom}>
        <span>{previous}</span>
      </span>
      {flips > 0 ? (
        <>
          <span key={`top-${flips}`} className={`${styles.top} ${styles.leafTop}`}>
            <span>{previous}</span>
          </span>
          <span key={`bottom-${flips}`} className={`${styles.bottom} ${styles.leafBottom}`}>
            <span>{current}</span>
          </span>
        </>
      ) : null}
    </span>
  );
}

export default function SplitFlap() {
  const [board, setBoard] = useState(0);
  const [movingCount, setMovingCount] = useState(0);
  const rows = BOARDS[board].map(fit);

  // Stable across renders so Flap effects don't restart.
  const onMotion = useCallback((moving: boolean) => {
    setMovingCount((count) => Math.max(0, count + (moving ? 1 : -1)));
  }, []);

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.board}
        onClick={() => setBoard((index) => (index + 1) % BOARDS.length)}
        aria-label={`Departure board reading "${BOARDS[board].join(' ')}". Activate for the next message.`}
      >
        {rows.map((row, r) => (
          <span key={ROW_KEYS[r]} className={styles.row} aria-hidden="true">
            {COLUMNS.map((column, c) => (
              <Flap
                key={column}
                target={row[c]}
                delay={(r * WIDTH + c) * STAGGER_MS * 0.5}
                onMotion={onMotion}
              />
            ))}
          </span>
        ))}
      </button>

      <p className={styles.meta} aria-hidden="true">
        <span className={styles.lamp} data-on={movingCount > 0} />
        <span>
          {String(board + 1).padStart(2, '0')} / {String(BOARDS.length).padStart(2, '0')}
        </span>
      </p>
    </div>
  );
}
