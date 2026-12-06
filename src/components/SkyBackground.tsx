"use client";

import { useEffect, useRef, useState } from "react";

export function SkyBackground() {
  const particlesRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState({ x: 0.5, y: 0.5 });
  const [isClicking, setIsClicking] = useState(false);

  // Mouse parallax tracking
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      setMousePos({
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
      });
      // Show cursor glow
      if (glowRef.current) {
        glowRef.current.classList.add("active");
        glowRef.current.style.left = `${e.clientX}px`;
        glowRef.current.style.top = `${e.clientY}px`;
      }
    };

    const handleLeave = () => {
      if (glowRef.current) {
        glowRef.current.classList.remove("active");
      }
    };

    const handleMouseDown = () => setIsClicking(true);
    const handleMouseUp = () => setIsClicking(false);

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseleave", handleLeave);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseleave", handleLeave);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      if (glowRef.current) glowRef.current.classList.remove("active");
    };
  }, []);

  // Subtle parallax on the sky background
  useEffect(() => {
    const bg = document.querySelector(".sky-background") as HTMLElement;
    if (!bg) return;

    let frame = 0;
    let animationId: number;

    const animate = () => {
      frame += 1;

      // Very subtle parallax on the whole sky scene
      const offsetX = (mousePos.x - 0.5) * 20;
      const offsetY = (mousePos.y - 0.5) * 12;
      const driftX = Math.sin(frame * 0.0005) * 10;
      const driftY = Math.cos(frame * 0.0004) * 6;

      bg.style.transform = `translate(${offsetX + driftX}px, ${offsetY + driftY}px) scale(1.03)`;

      // Also move road overlay for depth
      const roadOverlay = document.querySelector(".road-overlay") as HTMLElement;
      if (roadOverlay) {
        const roadOffsetX = (mousePos.x - 0.5) * 30;
        const roadOffsetY = (mousePos.y - 0.5) * 18;
        roadOverlay.style.transform = `translate(${roadOffsetX + driftX * 1.2}px, ${roadOffsetY + driftY * 1.2}px) scale(1.04)`;
      }

      animationId = requestAnimationFrame(animate);
    };

    animate();

    return () => cancelAnimationFrame(animationId);
  }, [mousePos]);

  // Particle system - subtle dust/light particles in sunlight
  useEffect(() => {
    if (!particlesRef.current) return;

    const container = particlesRef.current;
    const count = 30;

    for (let i = 0; i < count; i++) {
      const p = document.createElement("div");
      p.className = "sky-particle";
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDelay = `${Math.random() * 50}s`;
      p.style.animationDuration = `${40 + Math.random() * 50}s`;
      p.style.setProperty("--drift", `${(Math.random() - 0.5) * 300}px`);

      // Warm atmospheric particles - subtle golden/white for sunlight feel
      const colors = [
        "rgba(255,248,230,0.6)",
        "rgba(255,245,220,0.5)",
        "rgba(255,250,240,0.55)",
        "rgba(245,240,230,0.45)",
        "rgba(255,248,235,0.5)",
      ];
      p.style.background = colors[Math.floor(Math.random() * colors.length)];

      const sizeRoll = Math.random();
      if (sizeRoll < 0.15) {
        p.style.width = "1px";
        p.style.height = "1px";
      } else if (sizeRoll < 0.4) {
        p.style.width = "2px";
        p.style.height = "2px";
      } else if (sizeRoll < 0.8) {
        p.style.width = "3px";
        p.style.height = "3px";
      } else {
        p.style.width = "4px";
        p.style.height = "4px";
      }

      container.appendChild(p);
    }

    return () => {
      container.innerHTML = "";
    };
  }, []);

  return (
    <>
      {/* Main sky background - deep blue sky with clouds from photo */}
      <div className="sky-background" aria-hidden="true" />

      {/* Cloud shadows for atmospheric depth */}
      <div className="cloud-shadows" aria-hidden="true" />

      {/* Road overlay with sun rays */}
      <div className="road-overlay" aria-hidden="true" />

      {/* Floating atmospheric particles (dust motes in sunlight) */}
      <div className="sky-particles" ref={particlesRef} aria-hidden="true" />

      {/* Cursor glow - warm sunlight tone */}
      <div
        className={`cursor-glow ${isClicking ? "clicking" : ""}`}
        ref={glowRef}
        id="cursorGlow"
        aria-hidden="true"
      />
    </>
  );
}