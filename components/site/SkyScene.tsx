"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import styles from "./SkyScene.module.css";

/* --------------------------------------------------------------------------
   A filmed evening on the beach behind the timeline.

   Each stop is marked data-scene="day|sunset|night|finale". While a stop is
   in view its loop plays (the waves never stop). Scrolling on to the next
   stop plays the transition clip for real — the sun sets, night rises, the
   fireworks go up — then hands off to the next loop on the exact frame the
   transition ends on. Scrolling back cross-fades to the earlier scene.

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

/** The loop that holds each stage, and the clip that carries you into it. */
const LOOP_FOR: ClipName[] = ["day", "sunset", "night", "night"];
const INTO: (ClipName | null)[] = [null, "daySunset", "sunsetNight", "fireworks"];
/** Each transition's last half second is blended (in the file itself) into the
 *  opening of the loop it leads to, so the loop picks up from this point on the
 *  very frame the transition ends on. */
const HANDOFF_S = 0.5;
/** Calm sea between firework shows; the next show starts on the loop's wrap. */
const FIREWORKS_PAUSE_MS = 1500;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rgb = (c: RGB) => `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`;
const smooth = (t: number) => t * t * (3 - 2 * t);

type Props = {
  id?: string;
  className?: string;
  "aria-labelledby"?: string;
  children: ReactNode;
};

export function SkyScene({ children, className, ...rest }: Props) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRefs = useRef<Partial<Record<ClipName, HTMLVideoElement | null>>>({});

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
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

    /* ---------------- scroll → stage + colours ---------------- */

    let marks: { p: number; stage: number }[] = [];
    let frame = 0;

    const measure = () => {
      const vh = window.innerHeight;
      const top = section.getBoundingClientRect().top + window.scrollY;
      const range = Math.max(1, section.offsetHeight - vh);
      marks = Array.from(section.querySelectorAll<HTMLElement>("[data-scene]")).map((el) => {
        const r = el.getBoundingClientRect();
        // A stop "arrives" as its top edge reaches ~70% down the screen, so the
        // transition plays while the card slides into view.
        const arrive = r.top + window.scrollY - top - vh * 0.7;
        return {
          p: Math.min(1, Math.max(0, arrive / range)),
          stage: Math.max(0, STAGES.indexOf(el.dataset.scene as SceneName)),
        };
      });
    };

    const stageAt = (progress: number) => {
      let stage = 0;
      for (const m of marks) if (progress >= m.p) stage = Math.max(stage, m.stage);
      return stage;
    };

    /* ---------------- clip playback ---------------- */

    let visualStage = 0; // what the screen currently shows
    let targetStage = 0; // what the scroll position asks for
    let playing: ClipName | null = null; // a transition in progress
    let videoOK = !reduceMotion;
    let started = false;
    let fireworksTimer = 0;

    const all = () => CLIPS.map((c) => videos[c.name]).filter(Boolean) as HTMLVideoElement[];

    const toPhotos = () => {
      videoOK = false;
      started = false;
      playing = null;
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
      delete section.dataset.video;
      started = true;
      settle(targetStage, true); // must run inside the tap to count
    };
    const blocked = () => {
      if (!videoOK) return;
      toPhotos();
      window.addEventListener("touchend", onGesture, { passive: true });
      window.addEventListener("click", onGesture);
    };

    const play = (v: HTMLVideoElement, from0: boolean) => {
      if (from0 && v.currentTime !== 0) v.currentTime = 0;
      const p = v.play();
      if (!p) return;
      p.catch((err: DOMException) => {
        // Only a refusal means "no video here". An AbortError just means a
        // play was interrupted (by a pause, or a clip still loading on a slow
        // connection) and is harmless.
        if (err?.name === "NotAllowedError") blocked();
        else if (err?.name === "NotSupportedError") toPhotos();
      });
    };

    /** Put one clip on top: `cut` is a quick 0.35s blend for hand-offs between
     *  clips of the same moment; otherwise a slower cross-fade. */
    let wanted: ClipName | null = null;
    const show = (name: ClipName, cut: boolean) => {
      wanted = name;
      const target = videos[name];
      // On a slow connection, keep the current picture until the next clip
      // actually has a frame to show, rather than flashing its poster.
      if (target && target.readyState < 2) {
        const go = () => {
          target.removeEventListener("loadeddata", go);
          target.removeEventListener("playing", go);
          if (wanted === name) reveal(name, cut);
        };
        target.addEventListener("loadeddata", go);
        target.addEventListener("playing", go);
        return;
      }
      reveal(name, cut);
    };

    const reveal = (name: ClipName, cut: boolean) => {
      for (const c of CLIPS) {
        const v = videos[c.name];
        if (!v) continue;
        const on = c.name === name;
        v.dataset.cut = cut ? "1" : "0";
        v.dataset.on = on ? "1" : "0";
      }
      // Pause what is hidden once it has faded out, to spare phone batteries.
      window.setTimeout(() => {
        for (const c of CLIPS) {
          const v = videos[c.name];
          if (v && v.dataset.on !== "1" && !v.paused) v.pause();
        }
      }, cut ? 450 : 700);
    };

    const settle = (stage: number, cut: boolean, handoff = false) => {
      visualStage = stage;
      playing = null;
      const loop = videos[LOOP_FOR[stage]];
      if (!loop) return;
      // After a transition the loop is already parked on the matching frame.
      play(loop, !handoff);
      show(LOOP_FOR[stage], cut);
      scheduleFireworks();
    };

    const scheduleFireworks = () => {
      window.clearTimeout(fireworksTimer);
      if (visualStage === 3 && targetStage === 3) {
        const launch = () => {
          if (visualStage === 3 && targetStage === 3 && !playing) runInto(3);
        };
        fireworksTimer = window.setTimeout(() => {
          // The show opens on the same frame the night loop wraps on, so wait for the wrap.
          const loop = videos[LOOP_FOR[3]];
          const left = loop && loop.duration ? loop.duration - loop.currentTime : 0;
          fireworksTimer = window.setTimeout(launch, Math.max(0, left * 1000 - 60));
        }, FIREWORKS_PAUSE_MS);
      }
    };

    const runInto = (stage: number) => {
      const name = INTO[stage];
      const clip = name ? videos[name] : null;
      if (!name || !clip) return settle(stage, false);
      playing = name;
      // Park the next loop on the frame this clip ends on, ready to take over.
      const next = videos[LOOP_FOR[stage]];
      const park = () => {
        if (!next || playing !== name) return;
        next.pause();
        next.currentTime = HANDOFF_S;
      };
      // If that loop is the one on screen now (fireworks over the night sea),
      // let it blend out first.
      if (next === videos[LOOP_FOR[visualStage]]) window.setTimeout(park, 500);
      else park();
      clip.onended = () => {
        clip.onended = null;
        if (playing !== name) return;
        settle(stage, true, true);
        advance();
      };
      play(clip, true);
      show(name, true); // the transition opens on the current loop's frame
    };

    const advance = () => {
      if (!videoOK || playing) return;
      if (targetStage > visualStage + 1) {
        // Scrolled past a whole stop: fade straight to the scene just before
        // where they landed, then play only the last transition.
        settle(targetStage - 1, false);
        window.setTimeout(advance, 650);
      } else if (targetStage > visualStage) {
        runInto(visualStage + 1);
      } else if (targetStage < visualStage) {
        settle(targetStage, false);
      } else {
        scheduleFireworks();
      }
    };

    const setTarget = (stage: number) => {
      if (stage === targetStage && started) return;
      targetStage = stage;
      if (!videoOK) return;
      if (!started) {
        started = true;
        settle(stage, true);
        return;
      }
      // Scrolling back mid-transition: abandon it and fade to where they are.
      if (playing && stage < visualStage + 1) {
        const clip = videos[playing];
        if (clip) {
          clip.onended = null;
          clip.pause();
        }
        playing = null;
        settle(stage, false);
        return;
      }
      advance();
    };

    /* ---------------- per-frame paint ---------------- */

    const paint = () => {
      frame = 0;
      const vh = window.innerHeight;
      const rect = section.getBoundingClientRect();
      const range = Math.max(1, section.offsetHeight - vh);
      const progress = Math.min(1, Math.max(0, -rect.top / range));

      // Text colour eases between the stops on either side.
      let i = 0;
      while (i < marks.length - 1 && progress > marks[i + 1].p) i++;
      const a = marks[i] ?? { p: 0, stage: 0 };
      const b = marks[i + 1] ?? a;
      const t = b.p === a.p ? 1 : smooth(Math.min(1, Math.max(0, (progress - a.p) / (b.p - a.p))));
      const ha = LOOKS[STAGES[a.stage]].heading;
      const hb = LOOKS[STAGES[b.stage]].heading;
      section.style.setProperty("--sky-ink", rgb([lerp(ha[0], hb[0], t), lerp(ha[1], hb[1], t), lerp(ha[2], hb[2], t)]));

      // Photo fallback follows the same stages.
      const level = Math.min(2, a.stage + (Math.min(2, b.stage) - Math.min(2, a.stage)) * t);
      section.style.setProperty("--photo-sunset", Math.min(1, Math.max(0, level)).toFixed(3));
      section.style.setProperty("--photo-night", Math.min(1, Math.max(0, level - 1)).toFixed(3));

      const visible = rect.bottom > 0 && rect.top < vh;
      if (visible) setTarget(stageAt(progress));
      else if (videoOK && started) all().forEach((v) => v.pause());
    };

    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onResize = () => {
      measure();
      request();
    };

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
    paint();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(section);
    // Coming back to the tab: resume whatever should be on screen.
    const onVisibility = () => {
      if (document.visibilityState === "visible" && videoOK && started && !playing) settle(visualStage, true);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      ro?.disconnect();
      io.disconnect();
      window.clearTimeout(fireworksTimer);
      window.removeEventListener("touchend", onGesture);
      window.removeEventListener("click", onGesture);
      if (frame) cancelAnimationFrame(frame);
      all().forEach((v) => {
        v.onended = null;
        v.pause();
      });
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
            preload={i < 2 ? "auto" : "metadata"}
            disablePictureInPicture
            tabIndex={-1}
            data-on={i === 0 ? "1" : "0"}
          />
        ))}
        <div className={styles.shade} />
      </div>

      <div className={styles.content}>{children}</div>
    </section>
  );
}
