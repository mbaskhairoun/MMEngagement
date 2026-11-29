"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import styles from "./SkyScene.module.css";

/* --------------------------------------------------------------------------
   A filmed evening on the beach behind the timeline.

   Each stop is marked data-scene="day|sunset|night|finale" and snaps to the
   middle of the screen. When a card is settled, that hour's loop plays (the
   waves never stop). Between two cards the scroll position scrubs the
   transition clip like a slider: swipe up and the sun sets, swipe back and it
   rises again. On the finale the fireworks play in real time.

   The three photographs underneath are the fallback for reduced motion,
   iOS Low Power Mode or anything that blocks autoplay.
   -------------------------------------------------------------------------- */

type RGB = [number, number, number];
export type SceneName = "day" | "sunset" | "night" | "finale";
type Look = { heading: RGB };

/** Loose text on the scene (section heading, "Save the date") re-colours with the light. */
const LOOKS: Record<SceneName, Look> = {
  day: { heading: [47, 79, 95] },
  sunset: { heading: [58, 40, 52] },
  night: { heading: [251, 248, 241] },
  finale: { heading: [251, 248, 241] },
};
const STAGES: SceneName[] = ["day", "sunset", "night", "finale"];

const PHOTOS: { scene: "day" | "sunset" | "night"; src: string }[] = [
  { scene: "day", src: "/scenery/beach-day.webp" },
  { scene: "sunset", src: "/scenery/beach-sunset.webp" },
  { scene: "night", src: "/scenery/beach-night.webp" },
];

type ClipName = "day" | "daySunset" | "sunset" | "sunsetNight" | "night" | "fireworks";
/* Each clip comes as a 1600×900 wide cut and a 608×1080 tall cut (the slice
   of the frame that holds the sun and moon), so phones get a sharper,
   lighter file. The right one is chosen on mount. */
const CLIPS: { name: ClipName; file: string; poster: string; loop: boolean }[] = [
  { name: "day", file: "day-loop", poster: "/scenery/beach-day.webp", loop: true },
  { name: "daySunset", file: "day-to-sunset", poster: "/scenery/beach-day.webp", loop: false },
  { name: "sunset", file: "sunset-loop", poster: "/scenery/beach-sunset.webp", loop: true },
  { name: "sunsetNight", file: "sunset-to-night", poster: "/scenery/beach-sunset.webp", loop: false },
  { name: "night", file: "night-loop", poster: "/scenery/beach-night.webp", loop: true },
  { name: "fireworks", file: "fireworks", poster: "/scenery/beach-night.webp", loop: false },
];
const TALL_QUERY = "(max-aspect-ratio: 1/1)";

const LOOPS: ClipName[] = ["day", "sunset", "night"];
const TRANSITIONS: ClipName[] = ["daySunset", "sunsetNight"];
/** Share of each swipe spent blending between a loop and the scrubbed clip. */
const EDGE = 0.12;
/** The fireworks' tail is blended (in the file) into the night loop from this point. */
const HANDOFF_S = 0.5;
/** Calm sea between firework shows; the next show starts on the loop's wrap. */
const FIREWORKS_PAUSE_MS = 1500;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const rgb = (c: RGB) => `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`;

type Props = {
  id?: string;
  className?: string;
  "aria-labelledby"?: string;
  /** Sections that come before the timeline, shown over the same midday shore under a cream haze. */
  prelude?: ReactNode;
  children: ReactNode;
};

export function SkyScene({ children, className, prelude, ...rest }: Props) {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const hasPrelude = !!prelude;
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRefs = useRef<Partial<Record<ClipName, HTMLVideoElement | null>>>({});

  useEffect(() => {
    const scene = sceneRef.current;
    const timeline = sectionRef.current;
    if (!scene || !timeline) return;
    // Scene-wide state (colours, photo fades, video flags) lives on the outer wrapper.
    const section = scene;
    const videos = videoRefs.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Pick the wide or tall cut for this screen.
    const tall = window.matchMedia(TALL_QUERY).matches;
    if (!reduceMotion) {
      for (const c of CLIPS) {
        const v = videos[c.name];
        if (v) v.src = `/scenery/${c.file}${tall ? "-tall" : ""}.mp4`;
      }
    }
    const all = () => CLIPS.map((c) => videos[c.name]).filter(Boolean) as HTMLVideoElement[];

    /* ---------------- scroll → position along the day (0 = noon … 3 = finale) ---------------- */

    let stops: { y: number; stage: number }[] = [];
    const measure = () => {
      const vh = window.innerHeight;
      stops = Array.from(section.querySelectorAll<HTMLElement>("[data-scene]"))
        .map((el) => {
          const r = el.getBoundingClientRect();
          // Scroll offset at which this stop sits in the middle of the screen.
          return {
            y: r.top + window.scrollY + r.height / 2 - vh / 2,
            stage: Math.max(0, STAGES.indexOf(el.dataset.scene as SceneName)),
          };
        })
        .sort((a, b) => a.y - b.y);
      timelineTop = timeline.getBoundingClientRect().top + window.scrollY;
    };
    let timelineTop = 0;

    /* The cream haze over the prelude: thin at first (the hero shows the water),
       even through the welcome and countdown, then lifting as the timeline arrives. */
    const paintHaze = (y: number) => {
      if (!hasPrelude) return;
      const vh = window.innerHeight;
      const veil = clamp01(y / (vh * 0.75));
      const lift = clamp01((timelineTop - vh * 0.25 - y) / (vh * 0.75));
      section.style.setProperty("--haze-hero", lift.toFixed(3));
      section.style.setProperty("--haze-veil", (veil * lift).toFixed(3));
    };
    const positionAt = (y: number) => {
      if (!stops.length) return 0;
      if (y <= stops[0].y) return stops[0].stage;
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i];
        const b = stops[i + 1];
        if (y <= b.y) return a.stage + (b.stage - a.stage) * ((y - a.y) / Math.max(1, b.y - a.y));
      }
      return stops[stops.length - 1].stage;
    };

    /* ---------------- playback ---------------- */

    let videoOK = !reduceMotion;
    let primed = false;
    let visible = false;
    let target = 0; // where the scroll is
    let shown = 0; // where the picture is (eased toward target)
    let base = -1; // loop currently underneath
    let frame = 0;

    const toPhotos = () => {
      videoOK = false;
      section.dataset.video = "off";
      all().forEach((v) => v.pause());
    };

    /* Autoplay refused (iOS Low Power Mode, data saver…): show the photos, and
       try the film again on the visitor's first tap — a tap counts as consent. */
    const onGesture = () => {
      window.removeEventListener("touchend", onGesture);
      window.removeEventListener("click", onGesture);
      if (reduceMotion || videoOK) return;
      videoOK = true;
      primed = false;
      base = -1;
      delete section.dataset.video;
      render(); // must run inside the tap to count
    };
    const blocked = () => {
      if (!videoOK) return;
      toPhotos();
      window.addEventListener("touchend", onGesture, { passive: true });
      window.addEventListener("click", onGesture);
    };
    const play = (v: HTMLVideoElement) => {
      const p = v.play();
      if (!p) return;
      p.catch((err: DOMException) => {
        // Only a refusal means "no video here"; an AbortError is a harmless
        // interruption (a pause, or a clip still loading).
        if (err?.name === "NotAllowedError") blocked();
        else if (err?.name === "NotSupportedError") toPhotos();
      });
    };

    /* Fireworks: real time, on a loop with calm sea in between. */
    let finale = false;
    let fireworksTimer = 0;
    const launch = () => {
      const fw = videos.fireworks;
      const night = videos.night;
      if (!finale || !fw || !night || !videoOK) return;
      fw.currentTime = 0;
      play(fw);
      fw.dataset.on = "1";
      fw.onended = () => {
        night.currentTime = HANDOFF_S; // the frame the show ends on
        fw.dataset.on = "0";
        fireworksTimer = window.setTimeout(() => {
          // The show opens on the frame the night loop wraps on, so wait for the wrap.
          const left = night.duration ? night.duration - night.currentTime : 0;
          fireworksTimer = window.setTimeout(launch, Math.max(0, left * 1000 - 60));
        }, FIREWORKS_PAUSE_MS);
      };
    };
    const setFinale = (on: boolean) => {
      if (on === finale) return;
      finale = on;
      window.clearTimeout(fireworksTimer);
      const fw = videos.fireworks;
      if (on) launch();
      else if (fw) {
        fw.onended = null;
        fw.dataset.on = "0";
        window.setTimeout(() => !finale && fw.pause(), 400);
      }
    };

    /** Draw the scene for the current eased position. Returns true while a seek is still catching up. */
    const render = (): boolean => {
      const p = shown;

      // Loose text and the photo fallback follow the same position.
      const i0 = Math.min(STAGES.length - 2, Math.floor(p));
      const ha = LOOKS[STAGES[i0]].heading;
      const hb = LOOKS[STAGES[i0 + 1]].heading;
      const ht = clamp01(p - i0);
      section.style.setProperty("--sky-ink", rgb([lerp(ha[0], hb[0], ht), lerp(ha[1], hb[1], ht), lerp(ha[2], hb[2], ht)]));
      section.style.setProperty("--photo-sunset", clamp01(p).toFixed(3));
      section.style.setProperty("--photo-night", clamp01(p - 1).toFixed(3));

      if (!videoOK) return false;
      if (!visible) {
        all().forEach((v) => !v.paused && v.pause());
        base = -1;
        setFinale(false);
        return false;
      }

      // The scrubbed clips only show frames once they have been started once.
      if (!primed && window.scrollY > (stops[0]?.y ?? 0) - window.innerHeight * 2) {
        primed = true;
        for (const name of TRANSITIONS) {
          const v = videos[name];
          if (!v) continue;
          v.preload = "auto";
          const pr = v.play();
          if (pr) pr.then(() => v.pause()).catch(() => {});
        }
      }

      let pending = false;
      const seg = p < 2 ? Math.min(1, Math.floor(p)) : -1; // which transition, if any
      const f = seg >= 0 ? p - seg : 0;
      const nextBase = seg >= 0 ? (f < 0.5 ? seg : seg + 1) : 2;
      const blend = seg >= 0 ? clamp01(Math.min(f / EDGE, (1 - f) / EDGE)) : 0;

      // The loop underneath: playing whenever any of it shows.
      if (nextBase !== base) {
        base = nextBase;
        LOOPS.forEach((name, k) => {
          const v = videos[name];
          if (!v) return;
          v.style.opacity = k === base ? "1" : "0";
          if (k === base) play(v);
          else v.pause();
        });
      }

      // The transition on top, parked on the frame the scroll position asks for.
      TRANSITIONS.forEach((name, k) => {
        const v = videos[name];
        if (!v) return;
        if (k !== seg || blend === 0) {
          v.style.opacity = "0";
          return;
        }
        v.style.opacity = blend.toFixed(3);
        if (!v.paused) v.pause();
        if (v.readyState >= 1 && v.duration) {
          const want = clamp01((f - EDGE / 2) / (1 - EDGE)) * (v.duration - 0.05);
          if (Math.abs(v.currentTime - want) > 0.02) {
            if (v.seeking) pending = true;
            else v.currentTime = want;
          }
        } else pending = true;
      });

      setFinale(p > 2.85);
      return pending;
    };

    const tick = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      visible = rect.bottom > 0 && rect.top < window.innerHeight;
      target = positionAt(window.scrollY);
      paintHaze(window.scrollY);
      // Ease the picture toward the finger so scrubbing glides rather than steps.
      shown = Math.abs(target - shown) < 0.002 ? target : shown + (target - shown) * 0.22;
      const pending = render();
      if (shown !== target || pending) request();
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onResize = () => {
      measure();
      request();
    };

    /* Settle: CSS snapping only catches a card that is already nearly centred.
       When a swipe ends anywhere between two cards, glide on to the nearest one. */
    let touching = false;
    let settleTimer = 0;
    const settle = () => {
      if (touching || reduceMotion || !stops.length) return;
      const y = window.scrollY;
      const reach = window.innerHeight * 0.5;
      if (y < stops[0].y - reach || y > stops[stops.length - 1].y + reach) return;
      const nearest = stops.reduce((best, s) => (Math.abs(s.y - y) < Math.abs(best.y - y) ? s : best));
      if (Math.abs(nearest.y - y) > 2) window.scrollTo({ top: nearest.y, behavior: "smooth" });
    };
    const queueSettle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 140);
    };
    const onTouchStart = () => {
      touching = true;
      window.clearTimeout(settleTimer);
    };
    const onTouchEnd = () => {
      touching = false;
      queueSettle();
    };
    window.addEventListener("scroll", queueSettle, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    // Start loading the film once the section is close.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          all().forEach((v) => {
            if (v.preload !== "auto") v.preload = "auto";
          });
          io.disconnect();
        }
      },
      { rootMargin: "150% 0px" },
    );
    io.observe(section);

    if (reduceMotion) section.dataset.video = "off";

    measure();
    shown = positionAt(window.scrollY);
    tick();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(section);
    // Coming back to the tab: resume whatever should be on screen.
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      base = -1;
      request();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("scroll", request);
      window.removeEventListener("scroll", queueSettle);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("touchend", onGesture);
      window.removeEventListener("click", onGesture);
      ro?.disconnect();
      io.disconnect();
      window.clearTimeout(fireworksTimer);
      if (frame) cancelAnimationFrame(frame);
      all().forEach((v) => {
        v.onended = null;
        v.pause();
      });
    };
  }, [hasPrelude]);

  return (
    <div
      ref={sceneRef}
      className={[styles.scene, prelude ? styles.withPrelude : ""].filter(Boolean).join(" ")}
    >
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
              className={styles.media}
            />
          </div>
        ))}
        {CLIPS.map((clip, i) => (
          <video
            key={clip.name}
            ref={(el) => {
              videoRefs.current[clip.name] = el;
            }}
            className={`${styles.media} ${styles.video}`}
            poster={clip.poster}
            muted
            playsInline
            loop={clip.loop}
            preload={i === 0 ? "auto" : "metadata"}
            disablePictureInPicture
            tabIndex={-1}
            data-clip={clip.name}
            style={clip.name === "fireworks" ? undefined : { opacity: i === 0 ? 1 : 0 }}
          />
        ))}
        <div className={styles.shade} />
        {prelude ? (
          <>
            <div className={styles.hazeHero} />
            <div className={styles.hazeVeil} />
          </>
        ) : null}
      </div>

      {prelude ? <div className={styles.prelude}>{prelude}</div> : null}
      <section ref={sectionRef} className={[styles.content, className].filter(Boolean).join(" ")} {...rest}>
        {children}
      </section>
    </div>
  );
}
