"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./OceanSound.module.css";

/* The sound of the shore, off until the guest asks for it (browsers only allow
   sound after a tap). Played through Web Audio so the 20-second loop has no
   gap, and faded in and out rather than switched. If a guest turned it on
   before, the next visit resumes it on their first tap anywhere. */

const SRC = "/audio/ocean-waves.m4a";
const VOLUME = 0.45;
const STORE = "mm-ocean-sound";

export function OceanSound() {
  const [on, setOn] = useState(false);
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

  const start = async () => {
    wantOn.current = true;
    setOn(true);
    const e = ensureEngine();
    if (e.ctx.state === "suspended") await e.ctx.resume(); // inside the tap
    if (!e.buffer) {
      const data = await (await fetch(SRC)).arrayBuffer();
      e.buffer = await e.ctx.decodeAudioData(data);
    }
    if (!wantOn.current) return;
    if (!e.source) {
      const src = e.ctx.createBufferSource();
      src.buffer = e.buffer;
      src.loop = true;
      // Skip any encoder padding at either end so the loop is seamless.
      const ch = e.buffer.getChannelData(0);
      let a = 0;
      while (a < ch.length && Math.abs(ch[a]) < 1e-4) a++;
      let z = ch.length - 1;
      while (z > a && Math.abs(ch[z]) < 1e-4) z--;
      src.loopStart = a / e.buffer.sampleRate;
      src.loopEnd = (z + 1) / e.buffer.sampleRate;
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
    setOn(false);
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
    const next = !wantOn.current;
    try {
      localStorage.setItem(STORE, next ? "on" : "off");
    } catch {}
    if (next) start();
    else stop();
  };

  useEffect(() => {
    // Returning guest who had the sea on: resume on their first tap.
    let remembered = false;
    try {
      remembered = localStorage.getItem(STORE) === "on";
    } catch {}
    const resume = (ev: Event) => {
      window.removeEventListener("pointerdown", resume, true);
      if ((ev.target as HTMLElement | null)?.closest?.("[data-ocean-toggle]")) return;
      if (!wantOn.current) start();
    };
    if (remembered) window.addEventListener("pointerdown", resume, true);

    // Quiet while the tab is hidden.
    const onVis = () => {
      const e = engine.current;
      if (!e || !wantOn.current) return;
      if (document.visibilityState === "hidden") e.ctx.suspend();
      else e.ctx.resume();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", resume, true);
      document.removeEventListener("visibilitychange", onVis);
      engine.current?.ctx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      className={styles.toggle}
      data-ocean-toggle
      data-on={on ? "1" : "0"}
      aria-pressed={on}
      onClick={toggle}
    >
      <svg className={styles.icon} viewBox="0 0 32 20" aria-hidden="true">
        <path className={styles.w1} d="M1 7c3.5-4 7-4 10.5 0s7 4 10.5 0 7-4 9 0" />
        <path className={styles.w2} d="M1 13c3.5-4 7-4 10.5 0s7 4 10.5 0 7-4 9 0" />
      </svg>
      <span className={styles.label}>{on ? "Sound on" : "Sound off"}</span>
      <span className="visually-hidden">{on ? ", tap to mute the sea" : ", tap to hear the sea"}</span>
    </button>
  );
}
