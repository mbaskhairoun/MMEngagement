import { wedding } from "@/content/wedding";
import { COUNTRY, RECEPTION_TOWN } from "./constants";
import { Monogram } from "./Monogram";
import styles from "./Hero.module.css";

export function Hero() {
  const { couple, date, rsvp } = wedding;
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.content}>
        <Monogram size={132} priority decorative className={styles.monogram} />
        <p className={`eyebrow ${styles.eyebrow}`}>The wedding of</p>

        <h1 id="hero-title" className={styles.names}>
          <span className={styles.name}>{couple.bride}</span>
          <span className={styles.amp}>&amp;</span>
          <span className={styles.name}>{couple.groom}</span>
        </h1>

        <div className={styles.meta}>
          <span className={styles.line} aria-hidden="true" />
          <p className={styles.date}>
            <span>{date.weekday}</span>
            <span className={styles.dot} aria-hidden="true" />
            <time dateTime={date.iso}>{date.display}</time>
          </p>
          <span className={styles.line} aria-hidden="true" />
        </div>

        <p className={styles.place}>
          {RECEPTION_TOWN}, {COUNTRY}
        </p>

        <div className={styles.actions}>
          <a href="#rsvp" className={styles.button}>
            RSVP
          </a>
          <p className={styles.deadline}>Kindly reply by {rsvp.deadlineDisplay}</p>
        </div>
      </div>

      <a href="#welcome" className={styles.cue}>
        <span>Scroll</span>
        <span className={styles.cueLine} aria-hidden="true" />
      </a>

    </section>
  );
}
