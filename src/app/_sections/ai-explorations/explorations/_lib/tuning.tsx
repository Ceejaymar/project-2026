'use client';

import { SlidersHorizontalIcon } from '@phosphor-icons/react';
import type { DialConfig, ResolvedValues } from 'dialkit';
import dynamic from 'next/dynamic';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import styles from './tuning.module.css';

/**
 * Dev-only tuning for the explorations, built on DialKit.
 *
 * Each exploration declares a `DIALS` config (DialKit's format) whose defaults are its
 * production values, reads them through `useTuning`, and renders a small `…Dials`
 * component that calls `useDialKit` only while its tile is selected. One panel is
 * open at a time. In production none of this renders and DialKit is never loaded.
 */

export type Tune<T extends DialConfig> = RefObject<ResolvedValues<T>>;

const STORAGE_KEY = 'ai-explorations:tuning';

const DevDialRoot =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('./dial-root'), { ssr: false })
    : null;

function defaultsOf(config: DialConfig): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [key, control] of Object.entries(config)) {
    if (key === '_collapsed') continue;
    if (Array.isArray(control)) values[key] = control[0];
    else if (control && typeof control === 'object') {
      if (!('type' in control)) values[key] = defaultsOf(control as DialConfig);
      else if ('default' in control) values[key] = control.default;
      else if ('options' in control && Array.isArray(control.options))
        values[key] = control.options[0];
      else values[key] = control;
    } else values[key] = control;
  }
  return values;
}

/** Live values for a sketch: the config's defaults until a DialKit panel overrides them. */
export function useTuning<T extends DialConfig>(config: T): Tune<T> {
  const ref = useRef<ResolvedValues<T> | null>(null);
  if (ref.current === null) ref.current = defaultsOf(config) as ResolvedValues<T>;
  return ref as Tune<T>;
}

/** Push a panel's values into the sketch's tuning ref. */
export function useDialSync<T extends DialConfig>(tune: Tune<T>, values: ResolvedValues<T>) {
  useLayoutEffect(() => {
    tune.current = values;
  }, [tune, values]);
}

type TuningState = { active: string | null; toggle: (id: string) => void };

const TuningContext = createContext<TuningState>({ active: null, toggle: () => {} });

export function TuningProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<string | null>(null);

  // Keep the open panel across reloads while tuning.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    setActive(sessionStorage.getItem(STORAGE_KEY));
  }, []);

  function toggle(id: string) {
    const next = active === id ? null : id;
    setActive(next);
    if (next) sessionStorage.setItem(STORAGE_KEY, next);
    else sessionStorage.removeItem(STORAGE_KEY);
  }

  if (process.env.NODE_ENV !== 'development') return children;

  return (
    <TuningContext value={{ active, toggle }}>
      {children}
      {active && DevDialRoot && <DevDialRoot />}
    </TuningContext>
  );
}

/** True while this exploration's panel is the open one. Always false in production. */
export function useTuningActive(id: string) {
  const { active } = useContext(TuningContext);
  return process.env.NODE_ENV === 'development' && active === id;
}

export function TuningToggle({ id, title }: { id: string; title: string }) {
  const { active, toggle } = useContext(TuningContext);
  if (process.env.NODE_ENV !== 'development') return null;

  const on = active === id;
  return (
    <button
      type="button"
      className={styles.toggle}
      data-on={on}
      aria-pressed={on}
      aria-label={`${on ? 'Close' : 'Open'} DialKit for ${title}`}
      title={`${on ? 'Close' : 'Tune'} ${title}`}
      onClick={() => toggle(id)}
    >
      <SlidersHorizontalIcon aria-hidden weight={on ? 'bold' : 'regular'} />
    </button>
  );
}
