"use client";

import { useEffect, useRef } from "react";

type Node = { x: number; y: number; vx: number; vy: number; r: number };

const LINK_DISTANCE = 170; // px: nodes closer than this get a line
const SPEED = 0.12; // px per frame

/**
 * Decorative background: gold dots joined by thin lines that drift slowly.
 * Fixed behind the page, faded in the middle so text stays readable, and
 * frozen for people who ask their device to reduce motion.
 */
export function NetworkBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
    let nodes: Node[] = [];
    let width = 0;
    let height = 0;
    let color = "";
    let frame = 0;

    function readColor() {
      color =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--gold")
          .trim() || "#8a6a1f";
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = width * dpr;
      canvas!.height = height * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(140, Math.round((width * height) / 14000));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 2 * SPEED,
        vy: (Math.random() - 0.5) * 2 * SPEED,
        r: Math.random() < 0.12 ? 2.4 : 1.4,
      }));
    }

    function draw() {
      ctx!.clearRect(0, 0, width, height);
      ctx!.strokeStyle = color;
      ctx!.fillStyle = color;
      ctx!.lineWidth = 0.8;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > LINK_DISTANCE) continue;
          ctx!.globalAlpha = (1 - dist / LINK_DISTANCE) * 0.8;
          ctx!.beginPath();
          ctx!.moveTo(a.x, a.y);
          ctx!.lineTo(b.x, b.y);
          ctx!.stroke();
        }
      }
      ctx!.globalAlpha = 0.8;
      for (const n of nodes) {
        ctx!.beginPath();
        ctx!.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
    }

    function step() {
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;
      }
      draw();
      frame = requestAnimationFrame(step);
    }

    function start() {
      cancelAnimationFrame(frame);
      if (reduceMotion.matches) draw();
      else frame = requestAnimationFrame(step);
    }

    function onResize() {
      resize();
      start();
    }
    function onSchemeChange() {
      readColor();
      if (reduceMotion.matches) draw();
    }

    readColor();
    resize();
    start();
    window.addEventListener("resize", onResize);
    darkMode.addEventListener("change", onSchemeChange);
    reduceMotion.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      darkMode.removeEventListener("change", onSchemeChange);
      reduceMotion.removeEventListener("change", start);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full opacity-90 [mask-image:linear-gradient(to_right,#000_0%,rgb(0_0_0/0.35)_35%,rgb(0_0_0/0.35)_65%,#000_100%)] dark:opacity-80"
    />
  );
}
