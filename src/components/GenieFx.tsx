import React, { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { isTauriRuntime } from '../lib/tauriBridge';

export interface GenieAnimatePayload {
  seq: number;
  direction: 'minimize' | 'restore';
  style: 'genie' | 'scale';
  x: number;
  y: number;
  w: number;
  h: number;
  target_x: number;
  target_y: number;
  target_w: number;
  title: string;
  icon_data_url?: string | null;
  thumbnail_data_url?: string | null;
  duration_ms: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function smoothCos(u: number): number {
  const c = clamp01(u);
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function buildWindowSprite(
  payload: GenieAnimatePayload,
  isLight: boolean
): Promise<HTMLCanvasElement> {
  const spriteW = 420;
  const aspect = Math.max(0.42, Math.min(1.35, payload.h / Math.max(1, payload.w)));
  const spriteH = Math.round(spriteW * aspect);

  const off = document.createElement('canvas');
  off.width = spriteW;
  off.height = spriteH;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const [thumbImg, iconImg] = await Promise.all([
    payload.thumbnail_data_url ? loadImage(payload.thumbnail_data_url) : Promise.resolve(null),
    payload.icon_data_url ? loadImage(payload.icon_data_url) : Promise.resolve(null),
  ]);

  ctx.save();
  drawRoundedRectPath(ctx, 2, 2, spriteW - 4, spriteH - 4, 14);
  ctx.clip();

  if (thumbImg) {
    ctx.drawImage(thumbImg, 2, 2, spriteW - 4, spriteH - 4);
    // Subtle Liquid Glass top sheen over real captured window
    const sheen = ctx.createLinearGradient(0, 0, 0, spriteH * 0.35);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, spriteW, spriteH * 0.35);
  } else {
    // Crisp frosted Liquid Glass window representation when app blocks PrintWindow
    const bg = ctx.createLinearGradient(0, 0, spriteW, spriteH);
    if (isLight) {
      bg.addColorStop(0, 'rgba(246, 249, 255, 0.94)');
      bg.addColorStop(1, 'rgba(224, 234, 248, 0.92)');
    } else {
      bg.addColorStop(0, 'rgba(30, 41, 59, 0.93)');
      bg.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, spriteW, spriteH);

    // macOS-style titlebar band
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 0, spriteW, 30);

    // Traffic lights
    const dots = ['#ff5f57', '#febc2e', '#28c840'];
    dots.forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(18 + i * 16, 15, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    // Centered app icon & title
    const cx = spriteW / 2;
    const cy = spriteH / 2 + 4;
    if (iconImg) {
      ctx.drawImage(iconImg, cx - 26, cy - 34, 52, 52);
    } else {
      const badgeGrad = ctx.createLinearGradient(cx - 24, cy - 32, cx + 24, cy + 16);
      badgeGrad.addColorStop(0, '#38bdf8');
      badgeGrad.addColorStop(1, '#0a84ff');
      ctx.fillStyle = badgeGrad;
      drawRoundedRectPath(ctx, cx - 24, cy - 32, 48, 48, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((payload.title || 'A').trim().charAt(0).toUpperCase(), cx, cy - 8);
    }

    ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clipped =
      payload.title.length > 34 ? `${payload.title.slice(0, 33)}…` : payload.title;
    ctx.fillText(clipped, cx, cy + 32);
  }

  ctx.restore();

  // Crisp outer optical glass rim
  drawRoundedRectPath(ctx, 2, 2, spriteW - 4, spriteH - 4, 14);
  ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();

  return off;
}

export const GenieFx: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const activeSeqRef = useRef<number>(0);

  useEffect(() => {
    const cancelCurrent = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const runAnimation = async (payload: GenieAnimatePayload) => {
      cancelCurrent();
      activeSeqRef.current = payload.seq;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = window.innerWidth;
      const ch = window.innerHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isLight = document.documentElement.classList.contains('theme-light');
      const sprite = await buildWindowSprite(payload, isLight);
      if (activeSeqRef.current !== payload.seq) return;

      const duration = Math.max(220, payload.duration_ms || 380);
      const startTime = performance.now();
      const isMinimize = payload.direction === 'minimize';
      const isScale = payload.style === 'scale';

      const srcX = payload.x;
      const srcY = payload.y;
      const srcW = payload.w;
      const srcH = payload.h;
      const dstCenterX = payload.target_x;
      const dstY = payload.target_y;
      const dstW = Math.max(48, Math.min(130, payload.target_w || 110));
      const dstLeft = dstCenterX - dstW / 2;
      const dstRight = dstCenterX + dstW / 2;

      const SLICES = 38;

      const renderFrame = (now: number) => {
        if (activeSeqRef.current !== payload.seq) return;
        const elapsed = now - startTime;
        const linear = clamp01(elapsed / duration);
        // p goes 0 (full open window) -> 1 (fully sucked into Dock Pill)
        const p = isMinimize ? linear : 1 - linear;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);

        if (isScale) {
          // Authentic macOS Scale Effect
          const e = easeInOutCubic(p);
          const curW = srcW + (dstW - srcW) * e;
          const curH = srcH + (12 - srcH) * e;
          const curX = srcX + (dstLeft - srcX) * e;
          const curY = srcY + (dstY - 12 - srcY) * e;
          const alpha = p > 0.85 ? (1 - p) / 0.15 : 1;

          ctx.save();
          ctx.globalAlpha = clamp01(alpha);
          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = 24 * (1 - e * 0.65);
          ctx.shadowOffsetY = 10 * (1 - e * 0.65);
          ctx.drawImage(sprite, curX, curY, curW, curH);
          ctx.restore();
        } else {
          // Authentic macOS Genie Funnel Warp:
          // Phase A (0..0.48): bottom corners narrow & pinch toward the Pill box first
          // Phase B (0.16..1.0): window slides smoothly down through the curved Bezier funnel
          const pinch = easeOutCubic(clamp01(p / 0.56));
          const topSlide = easeInCubic(clamp01((p - 0.14) / 0.86));
          const botSlide = easeOutCubic(clamp01(p / 0.72));

          const curTopY = srcY + (dstY - srcY) * topSlide;
          const curBotY = Math.max(curTopY + 4, srcY + srcH + (dstY - (srcY + srcH)) * botSlide);
          const spanY = Math.max(4, curBotY - curTopY);

          const funnelTopY = srcY;
          const funnelSpanY = Math.max(20, dstY - funnelTopY);
          const alpha = p > 0.86 ? (1 - p) / 0.14 : 1;

          ctx.save();
          ctx.globalAlpha = clamp01(alpha);

          const sliceSrcH = sprite.height / SLICES;
          for (let i = 0; i < SLICES; i++) {
            const frac0 = i / SLICES;
            const frac1 = (i + 1) / SLICES;
            const y0 = curTopY + frac0 * spanY;
            const y1 = curTopY + frac1 * spanY;
            const yMid = (y0 + y1) * 0.5;

            // Vertical position along the funnel [0 = original window top, 1 = Dock Pill]
            const v = clamp01((yMid - funnelTopY) / funnelSpanY);
            // Smooth S-curve pinching inward toward the Dock Pill
            const curve = smoothCos(v) * pinch;

            const leftX = srcX + (dstLeft - srcX) * curve;
            const rightX = srcX + srcW + (dstRight - (srcX + srcW)) * curve;
            const sliceW = Math.max(8, rightX - leftX);
            const sliceH = Math.max(1, y1 - y0 + 0.75);

            ctx.drawImage(
              sprite,
              0,
              i * sliceSrcH,
              sprite.width,
              sliceSrcH + 0.5,
              leftX,
              y0,
              sliceW,
              sliceH
            );
          }

          // Subtle luminous Dock Pill entry glow as the window reaches the bottom
          if (p > 0.35) {
            const glowAlpha = Math.sin(clamp01((p - 0.35) / 0.65) * Math.PI) * 0.55;
            const grad = ctx.createRadialGradient(
              dstCenterX,
              dstY,
              4,
              dstCenterX,
              dstY,
              dstW * 0.95
            );
            grad.addColorStop(0, `rgba(10, 132, 255, ${glowAlpha.toFixed(3)})`);
            grad.addColorStop(1, 'rgba(10, 132, 255, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(dstCenterX - dstW, dstY - 46, dstW * 2, 54);
          }

          ctx.restore();
        }

        if (linear < 1) {
          rafRef.current = requestAnimationFrame(renderFrame);
        } else {
          ctx.clearRect(0, 0, cw, ch);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    if (!isTauriRuntime()) return undefined;
    let active = true;
    let unlisten: (() => void) | null = null;

    listen<GenieAnimatePayload>('genie-animate', (event) => {
      if (active && event.payload) {
        void runAnimation(event.payload);
      }
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    return () => {
      active = false;
      cancelCurrent();
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block pointer-events-none select-none bg-transparent"
    />
  );
};
