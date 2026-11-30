"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./OceanSound.module.css";

/* The sound of the shore, on by default. Browsers only allow sound after the
   visitor's first tap or key press, so the sea is loaded and waiting and starts
   on that first interaction anywhere on the page (or straight away, where the
   browser allows it). A guest who mutes it stays muted on later visits.
   Played through Web Audio so the 20-second loop has no gap, and faded in and
   out rather than switched. */

const SRC = "/audio/ocean-waves.m4a";
const VOLUME = 0.45;
const STORE = "mm-ocean-sound";

export function OceanSound() {
  // "on" = playing, "waiting" = wanted but held until the first tap, "off" = muted by the guest
  const [state, setState] = useState<"on" | "waiting" | "off">("waiting");
  const engine = useRef<{
    ctx: AudioContext;
    gain: GainNode;
    source: AudioBufferSourceNode | null;
    buffer: AudioBuffer | null;
  } | null>(null);
  const wantOn = useRef(false);

  const ensureEngine = () => {
    if (engine.current) return engine.current;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    engine.current = { ctx, gain, source: null, buffer: null };
    return engine.current;
  };

  const load = async (e: NonNullable<typeof engine.current>) => {
    if (!e.buffer) {
      const data = await (await fetch(SRC)).arrayBuffer();
      e.buffer = await e.ctx.decodeAudioData(data);
    }
    return e.buffer;
  };

  const start = async () => {
    wantOn.current = true;
    const e = ensureEngine();
    // Must be called inside a tap or key press to be allowed.
    if (e.ctx.state === "suspended") await e.ctx.resume().catch(() => {});
    const buffer = await load(e);
    if (!wantOn.current) return;
    if (e.ctx.state !== "running") {
      setState("waiting"); // still blocked until the first interaction
      return;
    }
    setState("on");
    if (!e.source) {
      const src = e.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      // Skip any encoder padding at either end so the loop is seamless.
      const ch = buffer.getChannelData(0);
      let a = 0;
      while (a < ch.length && Math.abs(ch[a]) < 1e-4) a++;
      let z = ch.length - 1;
      while (z > a && Math.abs(ch[z]) < 1e-4) z--;
      src.loopStart = a / buffer.sampleRate;
      src.loopEnd = (z + 1) / buffer.sampleRate;
      src.connect(e.gain);
      src.start(0, src.loopStart);
      e.source = src;
    }
    const t = e.ctx.currentTime;
    e.gain.gain.cancelScheduledValues(t);
    e.gain.gain.setValueAtTime(e.gain.gain.value, t);
    e.gain.gain.linearRampToValueAtTime(VOLUME, t + 2);
  };

  const stop = () => {
    wantOn.current = false;
    setState("off");
    const e = engine.current;
    if (!e) return;
    const t = e.ctx.currentTime;
    e.gain.gain.cancelScheduledValues(t);
    e.gain.gain.setValueAtTime(e.gain.gain.value, t);
    e.gain.gain.linearRampToValueAtTime(0, t + 0.8);
    window.setTimeout(() => {
      if (!wantOn.current) e.ctx.suspend();
    }, 900);
  };

  const toggle = () => {
    // Waiting for a tap: this tap is it, so start rather than mute.
    const next = !(wantOn.current && engine.current?.ctx.state === "running");
    try {
      localStorage.setItem(STORE, next ? "on" : "off");
    } catch {}
    if (next) start();
    else stop();
  };

  useEffect(() => {
    let muted = false;
    try {
      muted = localStorage.getItem(STORE) === "off";
    } catch {}
    if (muted) {
      setState("off");
      return;
    }

    // Load the sea now and try to start; most browsers will hold it until a tap.
    start();
    const firstTouch = (ev: Event) => {
      if ((ev.target as HTMLElement | null)?.closest?.("[data-ocean-toggle]")) return; // the button handles itself
      if (!wantOn.current) return;
      if (engine.current?.ctx.state === "running") return remove();
      start();
    };
    const events = ["pointerdown", "touchend", "keydown"] as const;
    const remove = () => events.forEach((t) => window.removeEventListener(t, firstTouch, true));
    events.forEach((t) => window.addEventListener(t, firstTouch, true));

    // Quiet while the tab is hidden.
    const onVis = () => {
      const e = engine.current;
      if (!e || !wantOn.current || !e.source) return;
      if (document.visibilityState === "hidden") e.ctx.suspend();
      else e.ctx.resume();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      remove();
      document.removeEventListener("visibilitychange", onVis);
      engine.current?.ctx.close();
      engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const label = state === "on" ? "Sound on" : state === "waiting" ? "Tap for sound" : "Sound off";
  const hint = state === "on" ? ", tap to mute the sea" : ", tap to hear the sea";

  return (
    <button
      type="button"
      className={styles.toggle}
      data-ocean-toggle
      data-state={state}
      aria-pressed={state === "on"}
      onClick={toggle}
    >
      <svg className={styles.icon} viewBox="0 0 32 20" aria-hidden="true">
        <path className={styles.w1} d="M1 7c3.5-4 7-4 10.5 0s7 4 10.5 0 7-4 9 0" />
        <path className={styles.w2} d="M1 13c3.5-4 7-4 10.5 0s7 4 10.5 0 7-4 9 0" />
      </svg>
      <span className={styles.label}>{label}</span>
      <span className="visually-hidden">{hint}</span>
    </button>
  );
}
