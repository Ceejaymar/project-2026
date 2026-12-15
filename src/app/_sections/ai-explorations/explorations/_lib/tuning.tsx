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
 * Live tuning for the explorations, built on DialKit.
 *
 * Each exploration declares a `DIALS` config (DialKit's format) whose defaults are its
 * shipped values, reads them through `useTuning`, and renders a small `…Dials` component
 * that calls `useDialKit` only while its tile is selected. Anyone can open a panel from
 * the button on a tile; one panel is open at a time, and closing it (the panel's X or the
 * tile button again) unmounts it. The panel UI is loaded on first open.
 */

export type Tune<T extends DialConfig> = RefObject<ResolvedValues<T>>;

/** In development the open panel survives reloads while you tune. */
const STORAGE_KEY = 'ai-explorations:tuning';
const REMEMBER = process.env.NODE_ENV === 'development';

const DialPanel = dynamic(() => import('./dial-root'), { ssr: false });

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

  useEffect(() => {
    if (REMEMBER) setActive(sessionStorage.getItem(STORAGE_KEY));
  }, []);

  function select(next: string | null) {
    setActive(next);
    if (!REMEMBER) return;
    if (next) sessionStorage.setItem(STORAGE_KEY, next);
    else sessionStorage.removeItem(STORAGE_KEY);
  }

  function toggle(id: string) {
    select(active === id ? null : id);
  }

  return (
    <TuningContext value={{ active, toggle }}>
      {children}
      {active && <DialPanel panelId={active} onClose={() => select(null)} />}
    </TuningContext>
  );
}

/** True while this exploration's panel is the open one. */
export function useTuningActive(id: string) {
  return useContext(TuningContext).active === id;
}

export function TuningToggle({ id, title }: { id: string; title: string }) {
  const { active, toggle } = useContext(TuningContext);
  const on = active === id;

  return (
    <button
      type="button"
      className={styles.toggle}
      data-on={on}
      aria-pressed={on}
      aria-label={`${on ? 'Close' : 'Open'} the controls for ${title}`}
      title={on ? 'Close controls' : `Tune ${title}`}
      onClick={() => toggle(id)}
    >
      <SlidersHorizontalIcon aria-hidden weight={on ? 'bold' : 'regular'} />
    </button>
  );
}
