"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { Fireworks } from "./Fireworks";
import styles from "./SkyScene.module.css";

/* --------------------------------------------------------------------------
   A real beach behind the timeline. As the visitor scrolls past each stop
   (marked with data-scene="day|sunset|night"), photographs of the same shore
   at midday, sunset and night cross-fade, the loose text re-colours to stay
   legible, and fireworks open once the final stop is reached.
   -------------------------------------------------------------------------- */

type RGB = [number, number, number];
type Palette = {
  skyTop: RGB;
  skyMid: RGB;
  skyLow: RGB;
  sun: RGB;
  sunY: number; // 0 = top of viewport, 1 = bottom; horizon sits at HORIZON
  glow: number;
  seaTop: RGB;
  seaLow: RGB;
  foam: RGB;
  sandTop: RGB;
  sandLow: RGB;
  stars: number;
  moon: number;
  heading: RGB; // text colour for loose copy sitting on the sky
};

export type SceneName = "day" | "sunset" | "night";

const HORIZON = 0.44; // where the sea meets the sky in the photos

const SCENES: Record<SceneName, Palette> = {
  day: {
    skyTop: [120, 189, 230],
    skyMid: [172, 218, 241],
    skyLow: [228, 243, 250],
    sun: [255, 248, 222],
    sunY: 0.14,
    glow: 0.75,
    seaTop: [104, 176, 206],
    seaLow: [62, 136, 172],
    foam: [255, 255, 255],
    sandTop: [243, 229, 201],
    sandLow: [228, 208, 170],
    stars: 0,
    moon: 0,
    heading: [47, 79, 95],
  },
  sunset: {
    skyTop: [104, 112, 176],
    skyMid: [236, 150, 128],
    skyLow: [255, 205, 150],
    sun: [255, 170, 100],
    sunY: HORIZON - 0.035,
    glow: 1,
    seaTop: [196, 140, 140],
    seaLow: [86, 90, 136],
    foam: [255, 226, 205],
    sandTop: [232, 184, 146],
    sandLow: [196, 140, 116],
    stars: 0.15,
    moon: 0,
    heading: [47, 52, 80],
  },
  night: {
    skyTop: [7, 14, 34],
    skyMid: [18, 34, 70],
    skyLow: [38, 58, 98],
    sun: [255, 130, 90],
    sunY: HORIZON + 0.12,
    glow: 0,
    seaTop: [20, 38, 70],
    seaLow: [8, 18, 38],
    foam: [170, 196, 230],
    sandTop: [52, 58, 84],
    sandLow: [30, 34, 54],
    stars: 1,
    moon: 1,
    heading: [251, 248, 241],
  },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c: RGB, alpha = 1) =>
  alpha === 1
    ? `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`
    : `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${alpha})`;
const smooth = (t: number) => t * t * (3 - 2 * t);

function blend(a: Palette, b: Palette, t: number): Palette {
  const out = {} as Palette;
  for (const key of Object.keys(a) as (keyof Palette)[]) {
    const va = a[key];
    const vb = b[key];
    (out as Record<string, unknown>)[key] = Array.isArray(va)
      ? mix(va as RGB, vb as RGB, t)
      : lerp(va as number, vb as number, t);
  }
  return out;
}

/** Deterministic star field so server and client markup match. */
function makeStars(count: number) {
  let seed = 23;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, () => ({
    x: rand() * 100,
    y: rand() * HORIZON * 92,
    r: rand() < 0.12 ? 1.6 : 0.6 + rand() * 0.7,
    d: (rand() * 4).toFixed(2),
  }));
}
const STARS = makeStars(90);

/** Photographs of the same beach at three times of day, cross-faded on scroll. */
const PHOTOS: { scene: SceneName; src: string }[] = [
  { scene: "day", src: "/scenery/beach-day.webp" },
  { scene: "sunset", src: "/scenery/beach-sunset.webp" },
  { scene: "night", src: "/scenery/beach-night.webp" },
];
const SCENE_ORDER: SceneName[] = ["day", "sunset", "night"];

type Props = {
  id?: string;
  className?: string;
  "aria-labelledby"?: string;
  children: ReactNode;
};

export function SkyScene({ children, className, ...rest }: Props) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const finaleRef = useRef(false);
  const fireworksRef = useRef<{ setActive: (on: boolean) => void } | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let stops: { p: number; scene: SceneName }[] = [];
    let frame = 0;

    const measure = () => {
      const vh = window.innerHeight;
      const top = section.getBoundingClientRect().top + window.scrollY;
      const range = Math.max(1, section.offsetHeight - vh);
      const marks = Array.from(section.querySelectorAll<HTMLElement>("[data-scene]")).map((el) => {
        const r = el.getBoundingClientRect();
        const centre = r.top + window.scrollY + r.height / 2 - top;
        // Progress at which this stop's centre crosses ~55% of the viewport.
        const p = Math.min(1, Math.max(0, (centre - vh * 0.55) / range));
        return { p, scene: el.dataset.scene as SceneName };
      });
      stops = marks.length
        ? [{ p: 0, scene: marks[0].scene }, ...marks, { p: 1, scene: marks[marks.length - 1].scene }]
        : [{ p: 0, scene: "day" }, { p: 1, scene: "night" }];
    };

    const paint = () => {
      frame = 0;
      const vh = window.innerHeight;
      const rect = section.getBoundingClientRect();
      const range = Math.max(1, section.offsetHeight - vh);
      const progress = Math.min(1, Math.max(0, -rect.top / range));

      let i = 0;
      while (i < stops.length - 2 && progress > stops[i + 1].p) i++;
      const a = stops[i];
      const b = stops[i + 1];
      const t = b.p === a.p ? 1 : smooth(Math.min(1, Math.max(0, (progress - a.p) / (b.p - a.p))));
      const s = blend(SCENES[a.scene], SCENES[b.scene], t);

      const st = section.style;
      st.setProperty("--sky-top", rgb(s.skyTop));
      st.setProperty("--sky-mid", rgb(s.skyMid));
      st.setProperty("--sky-low", rgb(s.skyLow));
      st.setProperty("--sun", rgb(s.sun));
      st.setProperty("--sun-glow", rgb(s.sun, 0.55 * s.glow));
      st.setProperty("--sun-y", `${(s.sunY * 100).toFixed(2)}%`);
      st.setProperty("--glint", String(Math.max(0, s.glow) * 0.85));
      st.setProperty("--sea-top", rgb(s.seaTop));
      st.setProperty("--sea-low", rgb(s.seaLow));
      st.setProperty("--foam", rgb(s.foam));
      st.setProperty("--sand-top", rgb(s.sandTop));
      st.setProperty("--sand-low", rgb(s.sandLow));
      st.setProperty("--stars", s.stars.toFixed(3));
      st.setProperty("--moon", (s.moon * s.moon * s.moon).toFixed(3));
      st.setProperty("--sky-ink", rgb(s.heading));

      // Photos stack day < sunset < night; each later photo fades in over the one before.
      const ia = SCENE_ORDER.indexOf(a.scene);
      const ib = SCENE_ORDER.indexOf(b.scene);
      const level = ia + (ib - ia) * t; // 0 = day, 1 = sunset, 2 = night
      st.setProperty("--photo-sunset", Math.min(1, Math.max(0, level)).toFixed(3));
      st.setProperty("--photo-night", Math.min(1, Math.max(0, level - 1)).toFixed(3));

      // Fireworks start once the last stop has fully turned to night.
      const last = stops[stops.length - 2];
      const finale = progress >= last.p - 0.02 && rect.bottom > 0 && rect.top < vh;
      if (finale !== finaleRef.current) {
        finaleRef.current = finale;
        fireworksRef.current?.setActive(finale);
      }
    };

    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onResize = () => {
      measure();
      request();
    };

    measure();
    paint();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", onResize);
    // Reveal animations and web fonts shift layout after first paint.
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(section);

    return () => {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={sectionRef} className={[styles.scene, className].filter(Boolean).join(" ")} {...rest}>
      <div className={styles.backdrop} aria-hidden="true">
        {PHOTOS.map((photo, i) => (
          <div key={photo.scene} className={styles.photo} data-photo={photo.scene}>
            <Image
              src={photo.src}
              alt=""
              fill
              sizes="100vw"
              quality={80}
              priority={i === 0}
              className={styles.photoImg}
            />
          </div>
        ))}
        <svg className={styles.stars} viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          {STARS.map((s, i) => (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={s.r * 0.12}
              className={styles.star}
              style={{ animationDelay: `${s.d}s` }}
            />
          ))}
        </svg>
        <Fireworks ref={fireworksRef} className={styles.fireworks} horizon={HORIZON} />
        <div className={styles.shade} />
      </div>

      <div className={styles.content}>{children}</div>
    </section>
  );
}
