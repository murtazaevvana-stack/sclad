"use client";

import { Truck } from "lucide-react";
import { useEffect, useRef } from "react";

type TrailPoint = { x: number; y: number; createdAt: number };

const TRAIL_LIFETIME = 430;
const MAX_POINTS = 22;

export function WarehouseCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vehicleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const vehicle = vehicleRef.current;
    if (!canvas || !vehicle) return;

    const desktopPointer = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (min-width: 900px)",
    );
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!desktopPointer.matches || reducedMotion.matches) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const points: TrailPoint[] = [];
    const target = { x: -60, y: -60 };
    const current = { x: -60, y: -60 };
    let animationFrame = 0;
    let pixelRatio = 1;
    let lastMoveAt = 0;
    let direction = 1;
    let tilt = 0;
    let initialized = false;
    let blocked = false;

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

    const drawTrail = (now: number) => {
      while (points.length && now - points[0].createdAt > TRAIL_LIFETIME) {
        points.shift();
      }
      context.lineCap = "round";
      context.lineJoin = "round";
      context.setLineDash([2.5, 5]);

      for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1];
        const point = points[index];
        const age = now - point.createdAt;
        const life = Math.max(0, 1 - age / TRAIL_LIFETIME);
        const distance = Math.max(
          1,
          Math.hypot(point.x - previous.x, point.y - previous.y),
        );
        const offsetX = (-(point.y - previous.y) / distance) * 3.2;
        const offsetY = ((point.x - previous.x) / distance) * 3.2;

        context.strokeStyle = `rgba(56, 91, 130, ${life * 0.34})`;
        context.lineWidth = 1.25;
        context.beginPath();
        context.moveTo(previous.x - offsetX, previous.y - offsetY);
        context.lineTo(point.x - offsetX, point.y - offsetY);
        context.stroke();
        context.beginPath();
        context.moveTo(previous.x + offsetX, previous.y + offsetY);
        context.lineTo(point.x + offsetX, point.y + offsetY);
        context.stroke();
      }
      context.setLineDash([]);
    };

    const draw = (now: number) => {
      clear();
      drawTrail(now);
      current.x += (target.x - current.x) * 0.17;
      current.y += (target.y - current.y) * 0.17;
      vehicle.style.transform = `translate3d(${current.x - 15}px, ${current.y - 18}px, 0) scaleX(${direction}) rotate(${tilt * direction}deg)`;

      const recentlyMoved = now - lastMoveAt < 680;
      vehicle.classList.toggle("is-visible", recentlyMoved && !blocked);
      const distance = Math.hypot(target.x - current.x, target.y - current.y);

      if (points.length || distance > 0.35 || recentlyMoved) {
        animationFrame = window.requestAnimationFrame(draw);
      } else {
        animationFrame = 0;
        clear();
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      blocked = Boolean(
        element?.closest(
          "button, a, input, textarea, select, .modal-backdrop, .drawer-backdrop, .details",
        ),
      );

      if (!initialized) {
        current.x = event.clientX;
        current.y = event.clientY;
        initialized = true;
      }

      const deltaX = event.clientX - target.x;
      const deltaY = event.clientY - target.y;
      if (Math.abs(deltaX) > 1.5) direction = deltaX < 0 ? -1 : 1;
      tilt = Math.max(-11, Math.min(11, deltaY * 0.32));
      target.x = event.clientX;
      target.y = event.clientY;
      lastMoveAt = performance.now();

      const previous = points.at(-1);
      if (
        !blocked &&
        (!previous ||
          Math.hypot(event.clientX - previous.x, event.clientY - previous.y) > 5)
      ) {
        points.push({ x: event.clientX, y: event.clientY, createdAt: lastMoveAt });
        if (points.length > MAX_POINTS) points.shift();
      }
      if (!animationFrame) animationFrame = window.requestAnimationFrame(draw);
    };

    const hide = () => {
      points.length = 0;
      blocked = true;
      vehicle.classList.remove("is-visible");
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

  return (
    <>
      <canvas ref={canvasRef} className="warehouse-cursor-trail" aria-hidden="true" />
      <span ref={vehicleRef} className="warehouse-cursor-vehicle" aria-hidden="true">
        <Truck />
      </span>
    </>
  );
}
