import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext';

function buildConstellation(count = 26) {
  const nodes = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const tones = ['primary', 'cyan', 'secondary'];

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    nodes.push({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
      tone: tones[i % tones.length],
      radius: i % 5 === 0 ? 4.2 : 2.6,
    });
  }

  const edges = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 0.72) {
        edges.push([i, j]);
      }
    }
  }

  return { nodes, edges };
}

const CONSTELLATION = buildConstellation(26);

export function ProjectNetwork({
  className = '',
  size = 240,
}) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const prefersReducedMotion = useReducedMotion();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let angleY = 0.45;
    let angleX = 0.28;
    let frameId = 0;
    let visible = true;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    const drawFrame = () => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.36;
      const fov = size * 1.45;

      const rotY = angleY + pointerRef.current.x * 0.35;
      const rotX = angleX - pointerRef.current.y * 0.25;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // Ambient orbital halo behind sphere
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius * 1.38);
      halo.addColorStop(0, isDark ? 'rgba(41, 168, 240, 0.24)' : 'rgba(34, 154, 230, 0.16)');
      halo.addColorStop(0.55, isDark ? 'rgba(26, 111, 179, 0.12)' : 'rgba(31, 78, 120, 0.08)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.38, 0, Math.PI * 2);
      ctx.fill();

      // Tilted equatorial orbit rings
      for (const tilt of [0.35, -0.52]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt + rotY * 0.12);
        ctx.scale(1, 0.32);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
        ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.24)' : 'rgba(14, 138, 201, 0.22)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // Project 3D coordinates to 2D
      const projected = CONSTELLATION.nodes.map((node) => {
        const x1 = node.x * cosY - node.z * sinY;
        const z1 = node.z * cosY + node.x * sinY;
        const y2 = node.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + node.y * sinX;

        const worldZ = z2 * radius;
        const scale = fov / (fov - worldZ);
        return {
          sx: cx + x1 * radius * scale,
          sy: cy + y2 * radius * scale,
          z: z2,
          scale,
          tone: node.tone,
          radius: node.radius,
        };
      });

      // Draw spatial edges
      for (const [a, b] of CONSTELLATION.edges) {
        const p1 = projected[a];
        const p2 = projected[b];
        const avgDepth = (p1.z + p2.z) * 0.5;
        const alpha = Math.max(0.08, Math.min(0.48, 0.22 + avgDepth * 0.22));
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.strokeStyle = isDark
          ? `rgba(41, 168, 240, ${alpha})`
          : `rgba(34, 154, 230, ${alpha * 0.85})`;
        ctx.lineWidth = avgDepth > 0 ? 1.15 : 0.75;
        ctx.stroke();
      }

      // Sort back-to-front and draw nodes
      const sorted = [...projected].sort((a, b) => a.z - b.z);
      for (const p of sorted) {
        const depthAlpha = Math.max(0.35, Math.min(1, 0.65 + p.z * 0.4));
        const r = Math.max(1.4, p.radius * p.scale);
        const color =
          p.tone === 'cyan'
            ? isDark
              ? `rgba(56, 189, 248, ${depthAlpha})`
              : `rgba(14, 138, 201, ${depthAlpha})`
            : p.tone === 'secondary'
            ? isDark
              ? `rgba(26, 111, 179, ${depthAlpha})`
              : `rgba(31, 78, 120, ${depthAlpha})`
            : isDark
            ? `rgba(41, 168, 240, ${depthAlpha})`
            : `rgba(34, 154, 230, ${depthAlpha})`;

        if (p.z > 0.15) {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r * 2.1, 0, Math.PI * 2);
          ctx.fillStyle = isDark
            ? `rgba(56, 189, 248, ${depthAlpha * 0.16})`
            : `rgba(34, 154, 230, ${depthAlpha * 0.14})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    };

    const loop = () => {
      if (visible && !document.hidden) {
        angleY += 0.0042;
        drawFrame();
      }
      frameId = window.requestAnimationFrame(loop);
    };

    drawFrame();
    if (!prefersReducedMotion) {
      frameId = window.requestAnimationFrame(loop);
    }

    return () => {
      observer.disconnect();
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [isDark, prefersReducedMotion, size]);

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      onMouseMove={(e) => {
        if (prefersReducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      onMouseLeave={() => {
        pointerRef.current = { x: 0, y: 0 };
      }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block max-w-full h-auto"
      />
    </div>
  );
}
