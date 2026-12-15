import { GearSixIcon } from '@phosphor-icons/react/ssr';

import { aiExplorations } from './ai-explorations-content';
import styles from './ai-explorations-section.module.css';
import { TuningProvider, TuningToggle } from './explorations/_lib/tuning';

export default function AIExplorationsSection() {
  return (
    <section
      id="ai-explorations"
      aria-labelledby="ai-explorations-title"
      className={styles.section}
    >
      <div className={styles.container}>
        <header className={styles.header}>
          <h2 id="ai-explorations-title" className={styles.title}>
            AI Visual Explorations
          </h2>

          <p className={styles.description}>
            Letting AI take on more of the building while I guide, experiment, and refine the
            results. From practical interactions to playful, purely visual experiences.{' '}
            <strong className={styles.interactionHint}>
              <GearSixIcon size={16} aria-hidden="true" />
              Adjust to your liking.
            </strong>{' '}
            Use the settings icon in the bottom-right corner of each experiment to make it your own.
          </p>
        </header>

        <TuningProvider>
          <div className={styles.gridContainer}>
            <div className={styles.grid}>
              {aiExplorations.map((exploration) => {
                const Component = exploration.component;

                return (
                  <article
                    key={exploration.id}
                    data-size={exploration.size}
                    className={styles.tile}
                    aria-label={exploration.title}
                  >
                    <div className={styles.visual}>
                      {Component ? (
                        <Component />
                      ) : (
                        <span className={styles.placeholder}>Experiment preview</span>
                      )}
                    </div>

                    <TuningToggle id={exploration.id} title={exploration.title} />

                    {/* <div className={styles.meta}>
                    <h3 className={styles.experimentTitle}>{exploration.title}</h3>
                    <p className={styles.experimentDescription}>{exploration.description}</p>
                  </div> */}
                  </article>
                );
              })}
            </div>
          </div>
        </TuningProvider>
      </div>
    </section>
  );
}
