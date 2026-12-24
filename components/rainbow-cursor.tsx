"use client";

import { useEffect, useRef } from "react";

type TrailPoint = { x: number; y: number };

const TRAIL_LIFETIME = 620;
const MAX_POINTS = 38;
const SAMPLE_DISTANCE = 3.5;

export function LiquidNeonCursor() {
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
    let pixelRatio = 1;
    let animationFrame = 0;
    let lastPointerAt = 0;

    const resize = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(window.innerWidth * pixelRatio);
      canvas.height = Math.round(window.innerHeight * pixelRatio);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const clear = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    };

    const traceRibbon = () => {
      const first = points[0];
      const last = points.at(-1);
      if (!first || !last) return;

      context.beginPath();
      context.moveTo(first.x, first.y);
      if (points.length === 1) {
        context.lineTo(last.x + 0.01, last.y + 0.01);
        return;
      }

      for (let index = 1; index < points.length - 1; index += 1) {
        const point = points[index];
        const next = points[index + 1];
        context.quadraticCurveTo(
          point.x,
          point.y,
          (point.x + next.x) / 2,
          (point.y + next.y) / 2,
        );
      }
      context.lineTo(last.x, last.y);
    };

    const draw = (now: number) => {
      clear();
      const idle = now - lastPointerAt;
      const fade = Math.max(0, 1 - Math.max(0, idle - 90) / TRAIL_LIFETIME);

      if (points.length > 1 && fade > 0) {
        traceRibbon();
        context.globalAlpha = fade;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.strokeStyle = "rgba(35, 117, 245, 0.2)";
        context.lineWidth = 10;
        context.shadowColor = "rgba(49, 139, 255, 0.52)";
        context.shadowBlur = 16;
        context.stroke();

        const first = points[0];
        const last = points[points.length - 1];
        const shimmer = 0.35 + (Math.sin(now / 320) + 1) * 0.15;
        const ribbon = context.createLinearGradient(first.x, first.y, last.x, last.y);
        ribbon.addColorStop(0, "rgba(37, 99, 235, 0.26)");
        ribbon.addColorStop(Math.max(0.08, shimmer - 0.16), "rgba(49, 130, 246, 0.78)");
        ribbon.addColorStop(shimmer, "rgba(64, 190, 255, 0.98)");
        ribbon.addColorStop(Math.min(0.92, shimmer + 0.16), "rgba(164, 231, 255, 0.95)");
        ribbon.addColorStop(1, "rgba(87, 148, 255, 0.46)");

        traceRibbon();
        context.shadowBlur = 0;
        context.strokeStyle = ribbon;
        context.lineWidth = 3.2;
        context.stroke();

        traceRibbon();
        context.strokeStyle = "rgba(231, 249, 255, 0.66)";
        context.lineWidth = 0.9;
        context.stroke();
        context.globalAlpha = 1;
      }

      if (idle < TRAIL_LIFETIME + 100) {
        animationFrame = window.requestAnimationFrame(draw);
      } else {
        animationFrame = 0;
        points.length = 0;
        clear();
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const previous = points.at(-1);
      if (
        previous &&
        Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < SAMPLE_DISTANCE
      ) {
        return;
      }

      points.push({ x: event.clientX, y: event.clientY });
      if (points.length > MAX_POINTS) points.shift();
      lastPointerAt = performance.now();
      if (!animationFrame) animationFrame = window.requestAnimationFrame(draw);
    };

    const hide = () => {
      points.length = 0;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      clear();
    };

    const handleVisibility = () => {
      if (document.hidden) hide();
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("blur", hide);
    document.addEventListener("mouseleave", hide);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", hide);
      document.removeEventListener("mouseleave", hide);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      clear();
    };
  }, []);

  return <canvas ref={canvasRef} className="liquid-neon-cursor" aria-hidden="true" />;
}
