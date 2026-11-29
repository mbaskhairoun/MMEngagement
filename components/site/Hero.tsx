import { wedding } from "@/content/wedding";
import { COUNTRY, RECEPTION_TOWN } from "./constants";
import { Monogram } from "./Monogram";
import styles from "./Hero.module.css";

/** One seamless sine-like period repeated twice so the layer can loop by -50%. */
function wavePath(baseline: number, amplitude: number, height: number): string {
  const p = 1440;
  let d = `M0 ${baseline}`;
  for (let x = 0; x < p * 2; x += p) {
    d += ` C${x + p * 0.17} ${baseline - amplitude} ${x + p * 0.33} ${baseline - amplitude} ${x + p * 0.5} ${baseline}`;
    d += ` C${x + p * 0.67} ${baseline + amplitude} ${x + p * 0.83} ${baseline + amplitude} ${x + p} ${baseline}`;
  }
  return `${d} V${height} H0 Z`;
}

/* A single cream swell carries the film into the page below. */
const LAYERS = [
  { d: wavePath(120, 16, 180), fill: "var(--cream-100)", opacity: 0.55, className: styles.layerMid },
  { d: wavePath(142, 12, 180), fill: "var(--cream-100)", opacity: 1, className: styles.layerFront },
];

export function Hero() {
  const { couple, date, rsvp } = wedding;
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      {/* The same midday shore the timeline later plays through to night */}
      <div className={styles.film} aria-hidden="true">
        <video
          className={styles.filmVideo}
          poster="/scenery/beach-day.webp"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          tabIndex={-1}
        >
          <source src="/scenery/day-loop-tall.mp4" type="video/mp4" media="(max-aspect-ratio: 1/1)" />
          <source src="/scenery/day-loop.mp4" type="video/mp4" />
        </video>
      </div>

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

      <div className={styles.waves} aria-hidden="true">
        {LAYERS.map((layer) => (
          <svg
            key={layer.d}
            className={`${styles.layer} ${layer.className}`}
            viewBox="0 0 2880 180"
            preserveAspectRatio="none"
            focusable="false"
          >
            <path d={layer.d} fill={layer.fill} opacity={layer.opacity} />
          </svg>
        ))}
      </div>
    </section>
  );
}
