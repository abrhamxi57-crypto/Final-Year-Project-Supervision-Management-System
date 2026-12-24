import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

export function LiquidReveal({
  baseSrc,
  revealSrc,
  alt,
  brushRadius = 143,
  decay = 0.016,
  className = '',
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coverCanvas = document.createElement('canvas');
    const coverCtx = coverCanvas.getContext('2d');
    const brushCanvas = document.createElement('canvas');
    const brushCtx = brushCanvas.getContext('2d');
    if (!coverCtx || !brushCtx) return;

    const revealImg = new Image();
    revealImg.crossOrigin = 'anonymous';

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let radius = brushRadius * dpr;
    let diameter = Math.ceil(radius * 2);
    let coverReady = false;

    const drawCoverImage = () => {
      if (!revealImg.complete || revealImg.naturalWidth === 0 || width <= 0 || height <= 0) {
        return;
      }
      coverCanvas.width = width;
      coverCanvas.height = height;
      const imgRatio = revealImg.naturalWidth / revealImg.naturalHeight;
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;

      if (imgRatio > canvasRatio) {
        drawH = height;
        drawW = height * imgRatio;
        offsetX = (width - drawW) * 0.5;
      } else {
        drawW = width;
        drawH = width / imgRatio;
        offsetY = (height - drawH) * 0.5;
      }

      coverCtx.clearRect(0, 0, width, height);
      coverCtx.drawImage(revealImg, offsetX, offsetY, drawW, drawH);
      coverReady = true;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width * dpr));
      height = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      radius = brushRadius * dpr;
      diameter = Math.ceil(radius * 2);
      brushCanvas.width = diameter;
      brushCanvas.height = diameter;
      drawCoverImage();
    };

    revealImg.onload = () => {
      drawCoverImage();
    };
    revealImg.src = revealSrc;

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const points = [];
    let lastPt = null;
    let idle = 121;
    let rafId = 0;

    const onPointerMove = (e) => {
      if (!coverReady) return;
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) * dpr;
      const y = (e.clientY - rect.top) * dpr;

      if (x < -radius || y < -radius || x > width + radius || y > height + radius) {
        lastPt = null;
        return;
      }

      if (lastPt) {
        const dx = x - lastPt.x;
        const dy = y - lastPt.y;
        const dist = Math.hypot(dx, dy);
        const step = Math.max(radius * 0.3, 1);
        const n = Math.min(Math.ceil(dist / step), 60);
        for (let i = 1; i <= n; i++) {
          points.push({
            x: lastPt.x + (dx * i) / n,
            y: lastPt.y + (dy * i) / n,
          });
        }
      } else {
        points.push({ x, y });
      }
      lastPt = { x, y };
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const stamp = (px, py) => {
      const center = diameter / 2;
      brushCtx.clearRect(0, 0, diameter, diameter);
      brushCtx.globalCompositeOperation = 'source-over';
      const grad = brushCtx.createRadialGradient(center, center, 0, center, center, radius);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.82)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      brushCtx.fillStyle = grad;
      brushCtx.fillRect(0, 0, diameter, diameter);

      brushCtx.globalCompositeOperation = 'source-in';
      const sx = px - center;
      const sy = py - center;
      brushCtx.drawImage(coverCanvas, sx, sy, diameter, diameter, 0, 0, diameter, diameter);

      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(brushCanvas, sx, sy);
    };

    const tick = () => {
      const drawing = points.length > 0;
      if (drawing) {
        idle = 0;
      } else {
        idle += 1;
      }

      if (idle <= 120) {
        const fade = drawing ? decay : Math.min(decay + idle * 0.004, 0.5);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgba(0,0,0,${fade})`;
        ctx.fillRect(0, 0, width, height);

        if (drawing && coverReady) {
          for (const pt of points) {
            stamp(pt.x, pt.y);
          }
          points.length = 0;
        }

        if (idle === 120) {
          ctx.clearRect(0, 0, width, height);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      ro.disconnect();
    };
  }, [brushRadius, decay, prefersReducedMotion, revealSrc]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      <img
        src={baseSrc}
        alt={alt}
        loading="eager"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover"
      />
      {!prefersReducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full"
        />
      )}
    </div>
  );
}
