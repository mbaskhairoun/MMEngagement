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

type ClipName = "day" | "sunset" | "night" | "fireworks";
/* Each clip comes as a 1600×900 wide cut and a 608×1080 tall cut (the slice
   of the frame that holds the sun and moon), so phones get a sharper,
   lighter file. The right one is chosen on mount. */
const CLIPS: { name: ClipName; file: string; poster: string; loop: boolean }[] = [
  { name: "day", file: "day-loop", poster: "/scenery/beach-day.webp", loop: true },
  { name: "sunset", file: "sunset-loop", poster: "/scenery/beach-sunset.webp", loop: true },
  { name: "night", file: "night-loop", poster: "/scenery/beach-night.webp", loop: true },
  { name: "fireworks", file: "fireworks", poster: "/scenery/beach-night.webp", loop: false },
];
const TALL_QUERY = "(max-aspect-ratio: 1/1)";

const LOOPS: ClipName[] = ["day", "sunset", "night"];
/* The sunset and nightfall are scrubbed from still frames drawn on a canvas:
   seeking a video on every scroll step is too slow on phones and makes the sky
   jump. Frame 0 of each matches its loop's opening frame, and the last frame
   matches the next loop at HANDOFF_S, so the waves take over without a join. */
const SEQUENCES = ["day-to-sunset", "sunset-to-night"] as const;
const SEQ_FRAMES = 105; // every frame of the 3.5s clip, so the rising moon never doubles
/** Transitions (and the fireworks) end blended into the next loop at this point. */
const HANDOFF_S = 0.5;
/** How close to a card (in stops) counts as resting on it. */
const REST = 0.012;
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    /* The cream haze over the prelude: the hero's haze (thick at the top,
       clear over the water) holds steady, then lifts as the timeline arrives. */
    const paintHaze = (y: number) => {
      if (!hasPrelude) return;
      const vh = window.innerHeight;
      const lift = clamp01((timelineTop - vh * 0.25 - y) / (vh * 0.75));
      section.style.setProperty("--haze-hero", lift.toFixed(3));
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

    /* ---------------- still-frame sequences for the scrubbed sky ---------------- */

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    const seqs: HTMLImageElement[][] = SEQUENCES.map(() => []);
    let seqLoading = false;
    const loadSequences = () => {
      if (seqLoading || reduceMotion) return;
      seqLoading = true;
      // Load sparse frames first so a rough scrub works at once, then fill in.
      const order: number[] = [];
      for (let step = 16; step >= 1; step = step === 1 ? 0 : Math.floor(step / 2)) {
        for (let i = 0; i < SEQ_FRAMES; i += step) if (!order.includes(i)) order.push(i);
        if (step === 1) break;
      }
      if (!order.includes(SEQ_FRAMES - 1)) order.splice(1, 0, SEQ_FRAMES - 1);
      order.forEach((i) =>
        SEQUENCES.forEach((name, k) => {
          const img = new window.Image();
          img.decoding = "async";
          img.onload = () => {
            seqs[k][i] = img;
            request();
          };
          img.src = `/scenery/seq/${name}${tall ? "-tall" : ""}/${String(i).padStart(3, "0")}.webp`;
        }),
      );
    };
    const nearestLoaded = (k: number, i: number) => {
      for (let d = 0; d < SEQ_FRAMES; d++) {
        const a = seqs[k][i - d];
        if (a) return a;
        const b = seqs[k][i + d];
        if (b) return b;
      }
      return null;
    };
    let canvasW = 0;
    let canvasH = 0;
    const sizeCanvas = () => {
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvasW = Math.round(canvas.clientWidth * dpr);
      canvasH = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== canvasW) canvas.width = canvasW;
      if (canvas.height !== canvasH) canvas.height = canvasH;
    };
    /** object-fit: cover, centred (the tall frames are already cut to the sun's slice). */
    const drawCover = (img: HTMLImageElement, alpha: number) => {
      if (!ctx) return;
      const scale = Math.max(canvasW / img.naturalWidth, canvasH / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (canvasW - w) / 2, (canvasH - h) / 2, w, h);
    };
    let drawnKey = "";
    /** Draw sequence k at position f (0..1), blending the two nearest frames. */
    const drawSeq = (k: number, f: number) => {
      if (!ctx || !canvas) return false;
      const x = clamp01(f) * (SEQ_FRAMES - 1);
      const i = Math.floor(x);
      const t = x - i;
      const a = seqs[k][i] ?? nearestLoaded(k, i);
      if (!a) return false;
      const b = t > 0.02 ? seqs[k][i + 1] : null;
      const key = `${k}:${x.toFixed(3)}:${a.src}:${b?.src ?? ""}`;
      if (key === drawnKey) return true;
      drawnKey = key;
      drawCover(a, 1);
      if (b) drawCover(b, t);
      ctx.globalAlpha = 1;
      return true;
    };

    /* ---------------- playback ---------------- */

    let videoOK = !reduceMotion;
    let visible = false;
    let target = 0; // where the scroll is
    let shown = 0; // where the picture is (eased toward target)
    let activeLoop = -1; // loop on show, -1 while scrubbing
    let lastSeg = -1; // the transition last scrubbed, to know which frame a loop should resume on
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
      activeLoop = -1;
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
      if (!p) return Promise.resolve(false);
      return p.then(
        () => true,
        (err: DOMException) => {
          // Only a refusal means "no video here"; an AbortError is a harmless
          // interruption (a pause, or a clip still loading).
          if (err?.name === "NotAllowedError") blocked();
          else if (err?.name === "NotSupportedError") toPhotos();
          return false;
        },
      );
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

    /** Show loop k, resuming on the frame the canvas is showing so the swap is invisible. */
    const showLoop = (k: number) => {
      if (activeLoop === k) return;
      activeLoop = k;
      const v = videos[LOOPS[k]];
      if (!v) return;
      // Arriving at the end of a transition resumes at HANDOFF_S; at its start, from the top.
      const resumeAt = lastSeg >= 0 && k === lastSeg + 1 ? HANDOFF_S : 0;
      if (lastSeg >= 0 && Math.abs(v.currentTime - resumeAt) > 0.04) v.currentTime = resumeAt;
      play(v).then((ok) => {
        if (!ok || activeLoop !== k) return;
        v.dataset.on = "1";
      });
      LOOPS.forEach((name, j) => {
        const o = videos[name];
        if (!o || j === k) return;
        o.dataset.on = "0";
        window.setTimeout(() => activeLoop !== j && o.pause(), 450);
      });
    };
    const hideLoops = () => {
      if (activeLoop === -1) return;
      activeLoop = -1;
      LOOPS.forEach((name, j) => {
        const o = videos[name];
        if (!o) return;
        o.dataset.on = "0";
        window.setTimeout(() => activeLoop !== j && o.pause(), 450);
      });
    };

    /** Draw the scene for the current eased position. */
    const render = () => {
      const p = shown;

      // Loose text and the photo fallback follow the same position.
      const i0 = Math.min(STAGES.length - 2, Math.floor(p));
      const ha = LOOKS[STAGES[i0]].heading;
      const hb = LOOKS[STAGES[i0 + 1]].heading;
      const ht = clamp01(p - i0);
      section.style.setProperty("--sky-ink", rgb([lerp(ha[0], hb[0], ht), lerp(ha[1], hb[1], ht), lerp(ha[2], hb[2], ht)]));
      section.style.setProperty("--photo-sunset", clamp01(p).toFixed(3));
      section.style.setProperty("--photo-night", clamp01(p - 1).toFixed(3));

      if (!videoOK) return;
      if (!visible) {
        all().forEach((v) => !v.paused && v.pause());
        activeLoop = -1;
        setFinale(false);
        return;
      }
      if (window.scrollY > (stops[0]?.y ?? 0) - window.innerHeight * 2.5) loadSequences();

      const rest = Math.round(p);
      if (p >= 2 - REST) {
        showLoop(2); // the night loop carries the reception and the finale
      } else if (Math.abs(p - rest) < REST) {
        // Resting on a card: keep the canvas on the matching frame under the loop.
        if (lastSeg >= 0) drawSeq(lastSeg, rest > lastSeg ? 1 : 0);
        showLoop(rest);
      } else {
        const seg = Math.min(1, Math.floor(p));
        const drawn = drawSeq(seg, p - seg);
        if (drawn) {
          lastSeg = seg;
          if (canvas) canvas.dataset.on = "1";
          hideLoops();
        } else {
          // Frames not loaded yet: hold the nearest loop rather than show nothing.
          showLoop(Math.round(p));
        }
      }
      setFinale(p > 2.85);
    };

    const tick = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      visible = rect.bottom > 0 && rect.top < window.innerHeight;
      target = positionAt(window.scrollY);
      paintHaze(window.scrollY);
      // Ease the picture toward the finger so scrubbing glides rather than steps.
      shown = Math.abs(target - shown) < 0.001 ? target : shown + (target - shown) * 0.2;
      render();
      updateSnap(window.scrollY);
      if (shown !== target) request();
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onResize = () => {
      measure();
      sizeCanvas();
      drawnKey = "";
      request();
    };

    /* Snapping: inside the timeline the page snaps hard (mandatory) to each
       card, so a swipe ends on a card in one native motion with its momentum.
       Outside it, scrolling is free. */
    let snapOn = false;
    let snapPausedUntil = 0;
    const updateSnap = (y: number) => {
      if (!stops.length) return;
      if (performance.now() < snapPausedUntil) return;
      const vh = window.innerHeight;
      const on = y > stops[0].y - vh * 0.3 && y < stops[stops.length - 1].y + vh * 0.3;
      if (on === snapOn) return;
      snapOn = on;
      document.documentElement.classList.toggle("snap-timeline", on);
    };

    // An in-page link (menu, RSVP button) must not be caught by the snapping.
    const onLinkClick = (ev: MouseEvent) => {
      const a = (ev.target as HTMLElement | null)?.closest?.("a[href^='#']");
      if (!a) return;
      snapOn = false;
      snapPausedUntil = performance.now() + 1500;
      document.documentElement.classList.remove("snap-timeline");
      document.removeEventListener("click", onLinkClick, true);
    };
    document.addEventListener("click", onLinkClick, true);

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
    sizeCanvas();
    shown = positionAt(window.scrollY);
    tick();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(section);
    // Coming back to the tab: resume whatever should be on screen.
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      activeLoop = -1;
      request();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("scroll", request);
      document.documentElement.classList.remove("snap-timeline");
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
        <canvas ref={canvasRef} className={styles.sequence} />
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
            data-on={i === 0 ? "1" : "0"}
          />
        ))}
        <div className={styles.shade} />
        {prelude ? (
          <>
            <div className={styles.hazeHero} />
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
