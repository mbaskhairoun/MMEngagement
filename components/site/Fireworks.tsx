"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/* Canvas fireworks for the end of the timeline. Rockets rise from the sea,
   burst into soft pastel and gold sparks, and fall with a little gravity.
   The loop only runs while active, and never for reduced-motion visitors. */

type Rocket = { x: number; y: number; vy: number; targetY: number; hue: string; trail: { x: number; y: number }[] };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; hue: string; size: number };

const PALETTE = [
  "255, 236, 190", // champagne
  "255, 214, 140", // gold
  "190, 222, 245", // sea blue
  "255, 196, 206", // blush
  "255, 252, 240", // cream white
  "205, 196, 250", // lilac
];

export type FireworksHandle = { setActive: (on: boolean) => void };

type Props = { className?: string; horizon: number };

export const Fireworks = forwardRef<FireworksHandle, Props>(function Fireworks({ className, horizon }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const api = useRef<FireworksHandle>({ setActive: () => {} });

  useImperativeHandle(ref, () => ({ setActive: (on) => api.current.setActive(on) }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let active = false;
    let raf = 0;
    let last = 0;
    let nextLaunch = 0;
    let launched = 0;
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const launch = () => {
      const hue = PALETTE[(Math.random() * PALETTE.length) | 0];
      rockets.push({
        x: w * (0.12 + Math.random() * 0.76),
        y: h * horizon,
        vy: -(h * (0.75 + Math.random() * 0.35)),
        targetY: h * (0.1 + Math.random() * 0.28),
        hue,
        trail: [],
      });
      launched++;
    };

    const burst = (x: number, y: number, hue: string) => {
      const big = Math.random() < 0.3;
      const count = (big ? 90 : 60) * (w < 600 ? 0.7 : 1);
      const speed = Math.min(w, h) * (big ? 0.5 : 0.38);
      const second = Math.random() < 0.35 ? PALETTE[(Math.random() * PALETTE.length) | 0] : hue;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.1;
        const v = speed * (0.55 + Math.random() * 0.45);
        const max = 1.3 + Math.random() * 0.9;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: max,
          max,
          hue: i % 2 ? hue : second,
          size: (w < 600 ? 1.4 : 1.6) + Math.random() * 1.4,
        });
      }
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;

      if (active && now >= nextLaunch) {
        launch();
        // A quick opening flurry, then a steady rhythm.
        if (launched < 4) nextLaunch = now + 260;
        else nextLaunch = now + 650 + Math.random() * 900;
        if (Math.random() < 0.25) launch();
      }

      // Fade the previous frame for soft trails.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();
        r.y += r.vy * dt;
        r.vy *= 0.985;
        ctx.strokeStyle = `rgba(${r.hue}, 0.7)`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        r.trail.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
        if (r.y <= r.targetY) {
          burst(r.x, r.y, r.hue);
          rockets.splice(i, 1);
        }
      }

      const gravity = h * 0.16;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= 0.965;
        s.vy = s.vy * 0.965 + gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const a = Math.max(0, s.life / s.max);
        const flicker = a < 0.35 ? (Math.random() < 0.5 ? 0.4 : 1) : 1;
        ctx.fillStyle = `rgba(${s.hue}, ${(a * flicker).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (0.6 + a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      if (active || rockets.length || sparks.length) {
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
        last = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };

    api.current.setActive = (on: boolean) => {
      active = on;
      if (on) {
        launched = 0;
        nextLaunch = performance.now() + 250;
      }
      if (on && !raf) raf = requestAnimationFrame(step);
    };

    resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
      api.current.setActive = () => {};
    };
  }, [horizon]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
});
