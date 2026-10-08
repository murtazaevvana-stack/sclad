"use client";

import { useEffect, useRef } from "react";

type TrailPoint = {
  x: number;
  y: number;
  createdAt: number;
};

const TRAIL_LIFETIME = 520;
const MAX_POINTS = 28;

export function RainbowCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const desktopPointer = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (min-width: 900px)",
    );
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!desktopPointer.matches || reducedMotion.matches) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const points: TrailPoint[] = [];
    let animationFrame = 0;
    let pixelRatio = 1;

    const resize = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * pixelRatio);
      canvas.height = Math.round(window.innerHeight * pixelRatio);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const clear = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    };

    const draw = (now: number) => {
      clear();

      while (points.length && now - points[0].createdAt > TRAIL_LIFETIME) {
        points.shift();
      }

      context.lineCap = "round";
      context.lineJoin = "round";

      for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1];
        const current = points[index];
        const age = now - current.createdAt;
        const life = Math.max(0, 1 - age / TRAIL_LIFETIME);
        const progress = index / points.length;
        const distance = Math.max(
          1,
          Math.hypot(current.x - previous.x, current.y - previous.y),
        );
        const offsetX = (-(current.y - previous.y) / distance) * 2.5;
        const offsetY = ((current.x - previous.x) / distance) * 2.5;
        const lineWidth = 1.05 + progress * 2.15;

        context.beginPath();
        context.moveTo(previous.x - offsetX, previous.y - offsetY);
        context.lineTo(current.x - offsetX, current.y - offsetY);
        context.strokeStyle = `rgba(38, 105, 211, ${life * 0.7})`;
        context.lineWidth = lineWidth;
        context.stroke();

        context.beginPath();
        context.moveTo(previous.x + offsetX, previous.y + offsetY);
        context.lineTo(current.x + offsetX, current.y + offsetY);
        context.strokeStyle = `rgba(52, 190, 220, ${life * 0.62})`;
        context.lineWidth = lineWidth;
        context.stroke();
      }

      if (points.length > 0) {
        animationFrame = window.requestAnimationFrame(draw);
      } else {
        animationFrame = 0;
        clear();
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const previous = points.at(-1);
      if (
        previous &&
        Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 3
      ) {
        return;
      }

      points.push({
        x: event.clientX,
        y: event.clientY,
        createdAt: performance.now(),
      });
      if (points.length > MAX_POINTS) points.shift();
      if (!animationFrame) animationFrame = window.requestAnimationFrame(draw);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        points.length = 0;
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        clear();
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      points.length = 0;
      clear();
    };
  }, []);

  return <canvas ref={canvasRef} className="rainbow-cursor" aria-hidden="true" />;
}
