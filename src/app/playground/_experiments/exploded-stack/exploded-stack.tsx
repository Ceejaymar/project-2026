'use client';

import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { type PointerEvent, useState } from 'react';
import styles from './exploded-stack.module.css';

const LAYERS = [
  { id: 'shadow', label: '01 elevation' },
  { id: 'surface', label: '02 surface' },
  { id: 'content', label: '03 content' },
  { id: 'type', label: '04 type' },
  { id: 'focus', label: '05 focus' },
] as const;

type LayerId = (typeof LAYERS)[number]['id'];

const GAP = 46;
const TILT_SPRING = { stiffness: 160, damping: 18 };
const LAYER_SPRING = { type: 'spring', stiffness: 170, damping: 20 } as const;

function LayerContent({ id }: { id: LayerId }) {
  switch (id) {
    case 'shadow':
      return <span className={styles.shadow} />;
    case 'surface':
      return <span className={styles.surface} />;
    case 'content':
      return (
        <span className={styles.content}>
          <span className={styles.media} />
          <span className={styles.bar} data-size="lg" />
          <span className={styles.bar} data-size="md" />
          <span className={styles.bar} data-size="sm" />
        </span>
      );
    case 'type':
      return (
        <span className={styles.type}>
          <span className={styles.heading}>Exploded view</span>
          <span className={styles.caption}>every interface is a stack</span>
        </span>
      );
    case 'focus':
      return (
        <span className={styles.focusLayer}>
          <span className={styles.ring} />
          <span className={styles.cursor} />
        </span>
      );
  }
}

export default function ExplodedStack() {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const reduceMotion = useReducedMotion();
  const exploded = hovered || pinned;

  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(tiltX, TILT_SPRING);
  const rotateY = useSpring(tiltY, TILT_SPRING);

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    tiltX.set(py * -16);
    tiltY.set(px * 20);
  }

  function onPointerLeave() {
    setHovered(false);
    tiltX.set(0);
    tiltY.set(0);
  }

  const transition = reduceMotion ? { duration: 0 } : LAYER_SPRING;

  return (
    <button
      type="button"
      className={styles.root}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => setPinned((value) => !value)}
      aria-pressed={pinned}
      aria-label="Exploded view of a card's layers. Activate to pin it open."
    >
      <motion.span className={styles.tilt} style={{ rotateX, rotateY }}>
        <motion.span
          className={styles.stack}
          initial={false}
          animate={
            exploded ? { rotateX: 56, rotateZ: -34, y: 10 } : { rotateX: 0, rotateZ: 0, y: 0 }
          }
          transition={transition}
        >
          {LAYERS.map((layer, i) => (
            <motion.span
              key={layer.id}
              className={styles.layer}
              initial={false}
              animate={{ z: exploded ? (i - (LAYERS.length - 1) / 2) * GAP : i * 0.5 }}
              transition={{ ...transition, delay: reduceMotion ? 0 : i * 0.03 }}
            >
              <LayerContent id={layer.id} />
              <motion.span
                className={styles.label}
                data-accent={layer.id === 'focus'}
                initial={false}
                animate={{ opacity: exploded ? 1 : 0, x: exploded ? 0 : -8 }}
                transition={{ duration: reduceMotion ? 0 : 0.25, delay: exploded ? 0.12 : 0 }}
              >
                {layer.label}
              </motion.span>
            </motion.span>
          ))}
        </motion.span>
      </motion.span>
    </button>
  );
}
