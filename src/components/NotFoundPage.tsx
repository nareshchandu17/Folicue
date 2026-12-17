import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import gsap from 'gsap';

interface WebGLPrimaryButtonProps {
  onClick: () => void;
  children: React.ReactNode;
}

/**
 * WebGL-Powered Botanical Primary Button
 * Renders a real-time fragment shader with flowing plant-green liquid light
 * and pointer-reactive sheen, with a smooth CSS gradient fallback.
 */
function WebGLPrimaryButton({ onClick, children }: WebGLPrimaryButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const hoverStateRef = useRef({ mx: 0.5, my: 0.5, hover: 0, targetHover: 0 });

  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' }) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return; // Gracefully uses the CSS botanical gradient background

    const vertSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision mediump float;
      varying vec2 v_uv;
      uniform float u_time;
      uniform vec2 u_mouse;
      uniform float u_hover;

      void main() {
        vec2 uv = v_uv;
        float t = u_time * 0.75;

        // Flowing organic botanical waves
        float w1 = sin(uv.x * 4.2 + t + sin(uv.y * 3.1 - t * 0.6));
        float w2 = cos(uv.x * 2.8 - uv.y * 3.6 + t * 0.85);
        float blend = clamp(0.5 + 0.28 * w1 + 0.22 * w2, 0.0, 1.0);

        vec3 deepForest = vec3(0.086, 0.247, 0.161);   // #163f29
        vec3 leafGreen  = vec3(0.169, 0.459, 0.278);   // #2b7547
        vec3 freshMint  = vec3(0.282, 0.675, 0.388);   // #48ac63

        vec3 col = mix(deepForest, leafGreen, blend);

        // Pointer-reactive specular WebGL glow
        vec2 aspectUv = vec2(uv.x * 2.6, uv.y);
        vec2 aspectMouse = vec2(u_mouse.x * 2.6, 1.0 - u_mouse.y);
        float dist = distance(aspectUv, aspectMouse);
        float spot = exp(-dist * dist * 2.2) * (0.35 + 0.65 * u_hover);
        col = mix(col, freshMint, clamp(spot * 0.85, 0.0, 0.85));

        // Subtle top glass highlight rim
        float rim = smoothstep(0.72, 1.0, uv.y) * 0.12;
        col += vec3(0.45, 0.85, 0.55) * rim;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse');
    const hoverLoc = gl.getUniformLocation(program, 'u_hover');

    const syncSize = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(btn.clientWidth * dpr));
      const h = Math.max(1, Math.floor(btn.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    syncSize();
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (resizeObs && buttonRef.current) resizeObs.observe(buttonRef.current);

    let rafId: number | null = null;
    const start = performance.now();

    const render = (now: number) => {
      const st = hoverStateRef.current;
      st.hover += (st.targetHover - st.hover) * 0.12;

      gl.uniform1f(timeLoc, (now - start) / 1000);
      gl.uniform2f(mouseLoc, st.mx, st.my);
      gl.uniform1f(hoverLoc, st.hover);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeObs) resizeObs.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    hoverStateRef.current.mx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    hoverStateRef.current.my = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  };

  return (
    <motion.button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => {
        hoverStateRef.current.targetHover = 1;
      }}
      onPointerLeave={() => {
        hoverStateRef.current.targetHover = 0;
      }}
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 440, damping: 26 }}
      className="group relative overflow-hidden inline-flex items-center gap-2.5 px-6 py-3 rounded-full text-white text-[14px] font-medium tracking-[-0.01em] bg-gradient-to-r from-[#163f29] via-[#266b41] to-[#1b4d32] border border-[#43a057]/40 shadow-[0_10px_28px_rgba(27,77,50,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] hover:shadow-[0_14px_34px_rgba(27,77,50,0.38),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2d7a47]/40"
    >
      <canvas
        ref={glCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full block"
      />
      <span className="relative z-10 inline-flex items-center gap-2.5">{children}</span>
    </motion.button>
  );
}

export interface NotFoundPageProps {
  onGoHome?: () => void;
  onAskSage?: () => void;
}

/**
 * Interactive Halftone 404 Page Component
 */
export function NotFoundPage({ onGoHome, onAskSage }: NotFoundPageProps) {
  const containerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const animStateRef = useRef({
    mouseX: 0.5,
    mouseY: 0.45,
    mousePxX: -9999,
    mousePxY: -9999,
    mouseVelX: 0,
    mouseVelY: 0,
    mouseActive: 0,
    rippleX: 0,
    rippleY: 0,
    rippleRadius: 0,
    rippleStrength: 0,
    time: 0,
  });

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => setStatusMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  /**
   * GSAP Interactive Pointer Tracking, Cursor Wake & Click Shockwave Ripples
   */
  useEffect(() => {
    let lastClientX: number | null = null;
    let lastClientY: number | null = null;

    const gsapCtx = gsap.context(() => {
      // Scoped context for clean unmount
    }, containerRef);

    const setMouseX = gsap.quickTo(animStateRef.current, 'mouseX', {
      duration: 0.45,
      ease: 'power3.out',
    });
    const setMouseY = gsap.quickTo(animStateRef.current, 'mouseY', {
      duration: 0.45,
      ease: 'power3.out',
    });
    const setMousePxX = gsap.quickTo(animStateRef.current, 'mousePxX', {
      duration: 0.22,
      ease: 'power3.out',
    });
    const setMousePxY = gsap.quickTo(animStateRef.current, 'mousePxY', {
      duration: 0.22,
      ease: 'power3.out',
    });
    const setMouseActive = gsap.quickTo(animStateRef.current, 'mouseActive', {
      duration: 0.4,
      ease: 'power2.out',
    });

    const handlePointerMove = (e: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (lastClientX !== null && lastClientY !== null) {
        const vx = Math.max(-45, Math.min(45, px - lastClientX));
        const vy = Math.max(-45, Math.min(45, py - lastClientY));
        animStateRef.current.mouseVelX = animStateRef.current.mouseVelX * 0.55 + vx * 0.45;
        animStateRef.current.mouseVelY = animStateRef.current.mouseVelY * 0.55 + vy * 0.45;
      }
      lastClientX = px;
      lastClientY = py;

      setMouseX(px / Math.max(rect.width, 1));
      setMouseY(py / Math.max(rect.height, 1));
      setMousePxX(px);
      setMousePxY(py);
      setMouseActive(1);
    };

    const handlePointerLeave = () => {
      lastClientX = null;
      lastClientY = null;
      setMouseActive(0);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const state = animStateRef.current;
      state.rippleX = px;
      state.rippleY = py;
      setMousePxX(px);
      setMousePxY(py);
      setMouseActive(1);

      gsap.killTweensOf(state, 'rippleRadius,rippleStrength');
      state.rippleRadius = 12;
      state.rippleStrength = 1;
      gsap.to(state, {
        rippleRadius: Math.max(rect.width, rect.height) * 0.55,
        duration: 0.95,
        ease: 'power3.out',
      });
      gsap.to(state, {
        rippleStrength: 0,
        duration: 0.9,
        ease: 'power2.out',
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerleave', handlePointerLeave);
      gsapCtx.revert();
    };
  }, []);

  const handleGoHome = useCallback(() => {
    if (typeof onGoHome === 'function') {
      onGoHome();
      return;
    }
    if (window.location.pathname !== '/') {
      window.location.href = '/';
    } else {
      showToast('Returning to home (/).');
    }
  }, [onGoHome, showToast]);

  const handleAskSage = useCallback(() => {
    if (typeof onAskSage === 'function') {
      onAskSage();
      return;
    }
    showToast('Connecting you with Sage for guidance...');
  }, [onAskSage, showToast]);

  /**
   * Core Halftone Rendering Engine (60fps Canvas Loop + Responsive Masking)
   */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (!maskCanvasRef.current) {
      maskCanvasRef.current = document.createElement('canvas');
    }

    const maskCanvas = maskCanvasRef.current;
    const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!maskCtx) return;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let spacing = 7;
    let animFrameId: number | null = null;

    let dotCount = 0;
    let dotHomeX = new Float32Array(0);
    let dotHomeY = new Float32Array(0);
    let dotOffX = new Float32Array(0);
    let dotOffY = new Float32Array(0);
    let dotVelX = new Float32Array(0);
    let dotVelY = new Float32Array(0);
    let dotAlpha = new Float32Array(0);
    let dotNx = new Float32Array(0);
    let dotNy = new Float32Array(0);

    const drawGeometricFour = (
      targetCtx: CanvasRenderingContext2D,
      {
        leftX,
        rightX,
        stemLeft,
        stemRight,
        topY,
        barTop,
        barBottom,
        bottomY,
        apexLeft,
      }: {
        leftX: number;
        rightX: number;
        stemLeft: number;
        stemRight: number;
        topY: number;
        barTop: number;
        barBottom: number;
        bottomY: number;
        apexLeft: number;
      }
    ) => {
      targetCtx.fillRect(stemLeft, topY, stemRight - stemLeft, bottomY - topY);
      targetCtx.fillRect(leftX, barTop, rightX - leftX, barBottom - barTop);

      const diagThickness = (stemRight - stemLeft) * 1.12;
      targetCtx.beginPath();
      targetCtx.moveTo(apexLeft, topY);
      targetCtx.lineTo(stemLeft + (stemRight - stemLeft) * 0.15, topY);
      targetCtx.lineTo(stemLeft + (stemRight - stemLeft) * 0.15, topY + diagThickness * 0.65);
      targetCtx.lineTo(leftX + diagThickness, barTop + (barBottom - barTop) * 0.15);
      targetCtx.lineTo(leftX, barTop + (barBottom - barTop) * 0.15);
      targetCtx.lineTo(leftX, barTop);
      targetCtx.closePath();
      targetCtx.fill();
    };

    const traceGeometricZero = (
      targetCtx: CanvasRenderingContext2D,
      {
        cx,
        topY,
        bottomY,
        outerW,
        innerW,
        strokeW,
      }: {
        cx: number;
        topY: number;
        bottomY: number;
        outerW: number;
        innerW: number;
        strokeW: number;
      }
    ) => {
      const halfOutW = outerW / 2;
      const halfInW = innerW / 2;
      const outerH = bottomY - topY;
      const outerRadius = Math.min(halfOutW, outerH * 0.44);
      const innerTop = topY + strokeW * 1.05;
      const innerBottom = bottomY - strokeW * 1.45;
      const innerH = Math.max(innerBottom - innerTop, 10);
      const innerRadius = Math.min(halfInW, innerH * 0.44);

      const traceRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
        targetCtx.moveTo(x + r, y);
        targetCtx.lineTo(x + w - r, y);
        targetCtx.quadraticCurveTo(x + w, y, x + w, y + r);
        targetCtx.lineTo(x + w, y + h - r);
        targetCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        targetCtx.lineTo(x + r, y + h);
        targetCtx.quadraticCurveTo(x, y + h, x, y + h - r);
        targetCtx.lineTo(x, y + r);
        targetCtx.quadraticCurveTo(x, y, x + r, y);
        targetCtx.closePath();
      };

      targetCtx.beginPath();
      traceRoundedRect(cx - halfOutW, topY, outerW, outerH, outerRadius);
      traceRoundedRect(cx - halfInW, innerTop, innerW, innerH, innerRadius);
    };

    const buildTypographyMask = () => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      width = Math.max(Math.floor(rect.width), 320);
      height = Math.max(Math.floor(rect.height), 480);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width < 768;

      spacing = isMobile
        ? Math.max(4.5, Math.min(width / 74, 6))
        : Math.max(5.5, Math.min(width / 195, 8));

      cols = Math.ceil(width / spacing);
      rows = Math.ceil(height / spacing);

      maskCanvas.width = cols;
      maskCanvas.height = rows;

      maskCtx.clearRect(0, 0, cols, rows);
      maskCtx.fillStyle = '#000000';

      if (isMobile) {
        const topY = rows * 0.34;
        const bottomY = rows * 0.62;
        const digitH = bottomY - topY;
        const stemW = cols * 0.075;
        const barH = digitH * 0.145;
        const gap = Math.max(1.8, cols * 0.014);

        const zeroCx = cols * 0.5;
        const zeroOuterW = cols * 0.35;
        const zeroInnerW = cols * 0.16;

        drawGeometricFour(maskCtx, {
          leftX: cols * 0.03,
          rightX: cols * 0.34,
          stemLeft: cols * 0.23,
          stemRight: cols * 0.23 + stemW,
          topY: topY + digitH * 0.12,
          barTop: bottomY - barH * 1.45,
          barBottom: bottomY - barH * 0.45,
          bottomY: bottomY + digitH * 0.16,
          apexLeft: cols * 0.20,
        });

        drawGeometricFour(maskCtx, {
          leftX: cols * 0.65,
          rightX: cols * 0.97,
          stemLeft: cols * 0.85,
          stemRight: cols * 0.85 + stemW,
          topY: topY + digitH * 0.04,
          barTop: bottomY - barH * 1.9,
          barBottom: bottomY - barH * 0.9,
          bottomY: bottomY + digitH * 0.08,
          apexLeft: cols * 0.82,
        });

        const zeroSpec = {
          cx: zeroCx,
          topY: topY - digitH * 0.06,
          bottomY: bottomY - digitH * 0.04,
          outerW: zeroOuterW,
          innerW: zeroInnerW,
          strokeW: stemW * 1.15,
        };

        maskCtx.save();
        maskCtx.globalCompositeOperation = 'destination-out';
        maskCtx.lineWidth = gap * 2;
        maskCtx.lineJoin = 'round';
        traceGeometricZero(maskCtx, zeroSpec);
        maskCtx.stroke();
        maskCtx.restore();

        maskCtx.save();
        traceGeometricZero(maskCtx, zeroSpec);
        maskCtx.fill('evenodd');
        maskCtx.restore();
      } else {
        const topCrop = rows * 0.025;
        const stemW = cols * 0.068;
        const barH = rows * 0.105;
        const moatGap = Math.max(1.6, cols * 0.009);

        drawGeometricFour(maskCtx, {
          leftX: 0,
          rightX: cols * 0.368,
          stemLeft: cols * 0.232,
          stemRight: cols * 0.232 + stemW,
          topY: topCrop,
          barTop: rows * 0.805,
          barBottom: rows * 0.805 + barH,
          bottomY: rows,
          apexLeft: cols * 0.205,
        });

        drawGeometricFour(maskCtx, {
          leftX: cols * 0.638,
          rightX: cols,
          stemLeft: cols * 0.885,
          stemRight: cols * 0.885 + stemW,
          topY: topCrop,
          barTop: rows * 0.66,
          barBottom: rows * 0.66 + barH,
          bottomY: rows,
          apexLeft: cols * 0.858,
        });

        const zeroSpec = {
          cx: cols * 0.498,
          topY: topCrop,
          bottomY: rows * 0.79,
          outerW: cols * 0.372,
          innerW: cols * 0.168,
          strokeW: stemW * 1.48,
        };

        maskCtx.save();
        maskCtx.globalCompositeOperation = 'destination-out';
        maskCtx.lineWidth = moatGap * 2;
        maskCtx.lineJoin = 'round';
        traceGeometricZero(maskCtx, zeroSpec);
        maskCtx.stroke();
        maskCtx.restore();

        maskCtx.save();
        traceGeometricZero(maskCtx, zeroSpec);
        maskCtx.fill('evenodd');
        maskCtx.restore();
      }

      const maskData = maskCtx.getImageData(0, 0, cols, rows).data;
      let count = 0;
      for (let i = 0; i < cols * rows; i++) {
        if (maskData[i * 4 + 3] >= 40) count++;
      }

      dotCount = count;
      dotHomeX = new Float32Array(count);
      dotHomeY = new Float32Array(count);
      dotOffX = new Float32Array(count);
      dotOffY = new Float32Array(count);
      dotVelX = new Float32Array(count);
      dotVelY = new Float32Array(count);
      dotAlpha = new Float32Array(count);
      dotNx = new Float32Array(count);
      dotNy = new Float32Array(count);

      let ptr = 0;
      for (let r = 0; r < rows; r++) {
        const ny = r / rows;
        const cy = (r + 0.5) * spacing;
        const rowOffset = r * cols;
        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c;
          const a = maskData[idx * 4 + 3];
          if (a < 40) continue;

          dotHomeX[ptr] = (c + 0.5) * spacing;
          dotHomeY[ptr] = cy;
          dotAlpha[ptr] = a / 255;
          dotNx[ptr] = c / cols;
          dotNy[ptr] = ny;
          ptr++;
        }
      }
    };

    buildTypographyMask();

    const handleResize = () => {
      buildTypographyMask();
    };

    window.addEventListener('resize', handleResize);

    const computeSteadyHalftoneLuminance = (nx: number, ny: number, t: number, mx: number, my: number) => {
      const wave1 = Math.sin(nx * 3.8 + ny * 2.4 - t * 0.35);
      const wave2 = Math.cos(nx * 5.8 - ny * 4.2 + t * 0.25);

      const dx = (nx - (0.42 + (mx - 0.5) * 0.14)) * 1.25;
      const dy = (ny - (0.48 + (my - 0.5) * 0.12)) * 1.1;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const focalRing = Math.sin(dist * 11.0 - t * 0.5) * Math.exp(-dist * 2.6);

      let lum = 0.36 + wave1 * 0.16 + wave2 * 0.1 + focalRing * 0.12;
      lum = Math.max(0.06, Math.min(0.72, lum));
      return lum;
    };

    let lastTime = performance.now();

    const renderLoop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const state = animStateRef.current;
      state.time += dt;

      state.mouseVelX *= 0.88;
      state.mouseVelY *= 0.88;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      if (state.mouseActive > 0.02 && state.mousePxX > -500) {
        const auraRadius = Math.max(150, Math.min(width, height) * 0.24);
        const grad = ctx.createRadialGradient(
          state.mousePxX,
          state.mousePxY,
          0,
          state.mousePxX,
          state.mousePxY,
          auraRadius
        );
        grad.addColorStop(0, `rgba(46, 139, 87, ${0.075 * state.mouseActive})`);
        grad.addColorStop(0.55, `rgba(67, 160, 71, ${0.025 * state.mouseActive})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      const maxRadius = spacing * 0.49;
      const t = state.time;
      const mx = state.mouseX;
      const my = state.mouseY;
      const px = state.mousePxX;
      const py = state.mousePxY;
      const mvx = state.mouseVelX;
      const mvy = state.mouseVelY;
      const active = state.mouseActive;

      const interactRadius = Math.max(115, Math.min(width, height) * 0.21);
      const interactRadiusSq = interactRadius * interactRadius;
      const springK = 0.085;
      const damping = 0.8;

      const ripX = state.rippleX;
      const ripY = state.rippleY;
      const ripR = state.rippleRadius;
      const ripStr = state.rippleStrength;
      const ripBand = 68;

      const basePath = new Path2D();
      const midPath = new Path2D();
      const brightPath = new Path2D();

      for (let i = 0; i < dotCount; i++) {
        const hx = dotHomeX[i];
        const hy = dotHomeY[i];
        let ox = dotOffX[i];
        let oy = dotOffY[i];
        let vx = dotVelX[i];
        let vy = dotVelY[i];

        const curX = hx + ox;
        const curY = hy + oy;
        let energy = 0;

        if (active > 0.01) {
          const dx = curX - px;
          const dy = curY - py;
          const distSq = dx * dx + dy * dy;

          if (distSq < interactRadiusSq && distSq > 0.001) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / interactRadius;
            const eased = falloff * falloff;

            const nxDir = dx / dist;
            const nyDir = dy / dist;
            const scatterForce = eased * 5.2 * active;
            const swirlForce = eased * 1.15 * active;

            vx += nxDir * scatterForce - nyDir * swirlForce + mvx * eased * 0.16;
            vy += nyDir * scatterForce + nxDir * swirlForce + mvy * eased * 0.16;
            energy = Math.max(energy, eased * active);
          }
        }

        if (ripStr > 0.01) {
          const rdx = curX - ripX;
          const rdy = curY - ripY;
          const rDist = Math.sqrt(rdx * rdx + rdy * rdy);
          const bandDelta = Math.abs(rDist - ripR);

          if (bandDelta < ripBand && rDist > 0.001) {
            const waveFactor = (1 - bandDelta / ripBand) * ripStr;
            const impulse = waveFactor * 7.5;
            vx += (rdx / rDist) * impulse;
            vy += (rdy / rDist) * impulse;
            energy = Math.max(energy, waveFactor);
          }
        }

        vx += -ox * springK;
        vy += -oy * springK;
        vx *= damping;
        vy *= damping;
        ox += vx;
        oy += vy;

        if (Math.abs(ox) < 0.02 && Math.abs(vx) < 0.02) {
          ox = 0;
          vx = 0;
        }
        if (Math.abs(oy) < 0.02 && Math.abs(vy) < 0.02) {
          oy = 0;
          vy = 0;
        }

        dotOffX[i] = ox;
        dotOffY[i] = oy;
        dotVelX[i] = vx;
        dotVelY[i] = vy;

        const lum = computeSteadyHalftoneLuminance(dotNx[i], dotNy[i], t, mx, my);

        const displacement = Math.sqrt(ox * ox + oy * oy);
        const motionEnergy = Math.min(1, Math.max(energy, displacement / (spacing * 2.4)));

        const darkness = 1 - lum;
        const radius =
          maxRadius *
          Math.pow(darkness, 0.82) *
          dotAlpha[i] *
          (1 + motionEnergy * 0.24);

        if (radius > 0.4) {
          const drawX = hx + ox;
          const drawY = hy + oy;
          if (motionEnergy > 0.42) {
            brightPath.moveTo(drawX + radius, drawY);
            brightPath.arc(drawX, drawY, radius, 0, Math.PI * 2);
          } else if (motionEnergy > 0.14) {
            midPath.moveTo(drawX + radius, drawY);
            midPath.arc(drawX, drawY, radius, 0, Math.PI * 2);
          } else {
            basePath.moveTo(drawX + radius, drawY);
            basePath.arc(drawX, drawY, radius, 0, Math.PI * 2);
          }
        }
      }

      ctx.fillStyle = '#1b4d32';
      ctx.fill(basePath);

      ctx.fillStyle = '#2d7a47';
      ctx.fill(midPath);

      ctx.fillStyle = '#43a057';
      ctx.fill(brightPath);

      animFrameId = requestAnimationFrame(renderLoop);
    };

    animFrameId = requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animFrameId) cancelAnimationFrame(animFrameId);
    };
  }, []);

  const containerVariants = {
    hidden: { opacity: 0, y: 18 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.7,
        delay: 0.45,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
        staggerChildren: 0.08,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
    },
  };

  return (
    <main
      ref={containerRef}
      className="relative w-full min-h-screen h-screen overflow-hidden bg-white select-none flex flex-col justify-end items-center font-sans"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block pointer-events-none"
        aria-label="404 Not Found halftone artwork"
      />

      <AnimatePresence>
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-[#1b4d32]/95 text-white text-xs font-medium shadow-lg backdrop-blur-md"
            role="status"
          >
            {statusMessage}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.section
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full max-w-lg px-6 pb-8 sm:pb-10 md:pb-11 flex flex-col items-center text-center"
      >
        <div
          className="pointer-events-none absolute -inset-x-10 -inset-y-5 -z-10 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(255,255,255,0.92) 42%, rgba(255,255,255,0) 78%)',
          }}
        />

        <motion.div
          variants={itemVariants}
          className="flex flex-wrap items-center justify-center gap-5 sm:gap-7"
        >
          <WebGLPrimaryButton onClick={handleGoHome}>
            <ArrowLeft
              className="w-4 h-4 text-emerald-100 transition-transform duration-200 group-hover:-translate-x-1"
              strokeWidth={2}
            />
            <span>Return to home</span>
          </WebGLPrimaryButton>

          <motion.button
            type="button"
            onClick={handleAskSage}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 450, damping: 28 }}
            className="group relative inline-flex items-center gap-1.5 py-1.5 text-[14px] font-medium text-[#163d28] hover:text-[#2d7a47] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2d7a47]/30 rounded"
          >
            <span>Ask Sage for guidance</span>
            <ArrowUpRight
              className="w-4 h-4 text-[#2d7a47] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              strokeWidth={2}
            />
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 bottom-0.5 h-[1.5px] bg-[#1b4d32]/75 transition-all duration-300 group-hover:bg-[#2d7a47] group-hover:h-[2px]"
            />
          </motion.button>
        </motion.div>
      </motion.section>
    </main>
  );
}

export default NotFoundPage;
