import type { ReactNode } from 'react';
import styles from './experiment-card.module.css';

type ExperimentCardProps = {
  number: number;
  slug: string;
  title: string;
  hint: string;
  tags: readonly string[];
  children: ReactNode;
};

export function formatNumber(number: number) {
  return String(number).padStart(2, '0');
}

export default function ExperimentCard({
  number,
  slug,
  title,
  hint,
  tags,
  children,
}: ExperimentCardProps) {
  const titleId = `${slug}-title`;

  return (
    <article className={styles.card} id={slug} aria-labelledby={titleId}>
      <header className={styles.header}>
        <a className={styles.number} href={`#${slug}`} aria-label={`Experiment ${number}`}>
          {formatNumber(number)}
        </a>
        <h2 className={styles.title} id={titleId}>
          {title}
        </h2>
        <ul className={styles.tags} aria-label="Interactions">
          {tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </header>

      <div className={styles.stage}>{children}</div>

      <p className={styles.hint}>{hint}</p>
    </article>
  );
}
