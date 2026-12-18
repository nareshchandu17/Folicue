import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  signUpWithEmail,
  signInWithEmail,
  signInWithGoogle,
  sendPasswordReset,
} from '../services/firebase';

declare global {
  interface Window {
    gsap?: any;
    ScrollTrigger?: any;
    Lenis?: any;
  }
}

/* =========================================================================
 * STATIC DATA & BOTANICAL CONTENT
 * ========================================================================= */

const NAV_ITEMS = [
  { id: 'what-it-detects', label: 'Detections' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'diagnose', label: 'AI Diagnosis' },
  { id: 'recovery-demo', label: 'Recovery' },
  { id: 'care-pillars', label: 'Care Guide' },
  { id: 'faq', label: 'FAQ' },
];

const HERO_HOTSPOTS = [
  {
    id: 'chlorophyll',
    top: '28%',
    left: '32%',
    title: 'Chlorophyll Vitality',
    status: 'Optimal • 96%',
    detail:
      'Uniform deep green pigment across upper canopy indicates balanced nitrogen and bright indirect light. Tap any pulsing point above to inspect.',
  },
  {
    id: 'margin',
    top: '54%',
    left: '64%',
    title: 'Leaf Margin Integrity',
    status: 'Hydrated • Firm',
    detail:
      'Crisp, uncurled edges with zero necrotic halo show steady root aeration and healthy ambient humidity.',
  },
  {
    id: 'petiole',
    top: '72%',
    left: '38%',
    title: 'Petiole & Stem Strength',
    status: 'No Pest Activity',
    detail:
      'Clean undersides and sturdy petioles confirm absence of scale, spider mites, or sap-sucking stress.',
  },
];

const PATHOLOGY_PLATES = [
  {
    badge: '01 / Fungal & Bacterial',
    title: 'Leaf Spot & Powdery Mildew',
    description:
      'Detects concentric brown lesions, yellow halos, and dusty white fungal colonies early so you can isolate affected foliage immediately.',
    img: 'https://images.unsplash.com/photo-1509423350716-97f9360b4e09?auto=format&fit=crop&w=900&q=85',
    alt: 'Fungal leaf spotting',
    bgClass: 'bg-[#EBF7F6]',
  },
  {
    badge: '02 / Nutrient Balance',
    title: 'Chlorosis & Mineral Gaps',
    description:
      'Distinguishes iron or magnesium interveinal yellowing from normal lower-leaf aging, recommending exact feeding adjustments.',
    img: 'https://images.unsplash.com/photo-1463936575829-25148e1db1b8?auto=format&fit=crop&w=900&q=85',
    alt: 'Nutrient deficiency chlorosis',
    bgClass: 'bg-[#E2FECE]/60',
  },
  {
    badge: '03 / Micro-Pests',
    title: 'Spider Mites, Thrips & Scale',
    description:
      'Identifies fine stippling, silvery trails, and sticky residue along stems—paired with gentle, indoor-safe eradication steps.',
    img: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=900&q=85',
    alt: 'Pest stress inspection',
    bgClass: 'bg-[#C6F7EC]/45',
  },
  {
    badge: '04 / Environment',
    title: 'Root Rot, Scorch & Dry Air',
    description:
      'Reads crispy tips, drooping petioles, and bleached sunburn patches to recalibrate watering cadence, window placement, and humidity.',
    img: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?auto=format&fit=crop&w=900&q=85',
    alt: 'Watering and light stress',
    bgClass: 'bg-[#F5F9F9]',
  },
];

const WORKFLOW_STEPS = [
  {
    num: '1',
    eyebrow: 'Step 01 • Capture',
    title: 'Upload or snap in natural daylight',
    desc: 'Drag and drop a photo, capture directly from your phone camera, or test instantly with one of our curated botanical specimens.',
  },
  {
    num: '2',
    eyebrow: 'Step 02 • Vision Analysis',
    title: 'Folicue AI checks your leaf photo',
    desc: 'Our smart scanner identifies your plant, checks photo clarity first, and spots discoloration, spots, or pest signs.',
  },
  {
    num: '3',
    eyebrow: 'Step 03 • Diagnosis',
    title: 'Honest severity & cause breakdown',
    desc: 'Receive an evidence-based summary with confidence scoring, observed symptoms, and likely environmental or biological causes.',
  },
  {
    num: '4',
    eyebrow: 'Step 04 • Recovery',
    title: 'Actionable treatment & care blueprint',
    desc: 'Follow step-by-step recovery actions plus tailored watering, sunlight, soil mix, and preventive habits—printable as a clean dossier.',
  },
];

const SAMPLE_SPECIMENS = [
  {
    label: 'Monstera',
    name: 'Monstera Leaf Sample',
    note: 'Indoor Monstera Deliciosa in bright indirect light',
    url: 'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=800&q=80',
    thumb: 'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=240&q=70',
    alt: 'Monstera sample',
  },
  {
    label: 'Fiddle Fig',
    name: 'Fiddle Leaf Fig Sample',
    note: 'Noticed slight browning near lower leaf edges',
    url: 'https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=800&q=80',
    thumb: 'https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=240&q=70',
    alt: 'Ficus sample',
  },
  {
    label: 'Succulent',
    name: 'Succulent Rosette Sample',
    note: 'South-facing windowsill succulent, watered every 14 days',
    url: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?auto=format&fit=crop&w=800&q=80',
    thumb: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?auto=format&fit=crop&w=240&q=70',
    alt: 'Succulent sample',
  },
];

const RECOVERY_PINS = {
  1: {
    id: 1,
    top: '32%',
    left: '24%',
    btnClass: 'bg-[#FFFCE0] text-[#94752D]',
    badge: 'Marker 01',
    title: 'Yellowing Margin Halo',
    desc: 'A pale yellow ring bordering darkened tissue points to early fungal leaf spot rather than dry air. Trimming the affected edge and improving airflow stopped the spread within 72 hours.',
  },
  2: {
    id: 2,
    top: '62%',
    left: '38%',
    btnClass: 'bg-[#FEFEFE] text-[#2C4718]',
    badge: 'Marker 02',
    title: 'Overwatering Stress Near Midrib',
    desc: 'Dense potting soil trapped excess moisture around the roots. Extending watering intervals from 5 to 11 days and adding chunky pine bark restored root oxygen.',
  },
  3: {
    id: 3,
    top: '45%',
    left: '74%',
    btnClass: 'bg-[#E2FECE] text-[#2C4718]',
    badge: 'Marker 03',
    title: 'Restored Chlorophyll Density',
    desc: 'By Day 28, consistent bright indirect light and aerated soil restored deep green pigmentation and firm leaf structure, followed by a healthy new leaf unfurling.',
  },
};

const CARE_PILLARS = {
  water: {
    label: 'Watering',
    badge: 'Hydration & Humidity',
    badgeClass: 'inline-block bg-[#FFF0DC] text-[#202B26] px-4 py-1.5 rounded-full text-[12px] font-semibold',
    title: 'Water by soil moisture, never a rigid calendar.',
    desc: 'Most indoor plants decline from overwatering rather than drought. Folicue translates visible leaf cues into simple soil-depth checks so roots stay oxygenated and healthy.',
    m1: 'Top 2–3 in. dry',
    m2: 'Deep Drain Flush',
    img: 'https://images.unsplash.com/photo-1466692476868-aef1dfb1e735?auto=format&fit=crop&w=1200&q=85',
  },
  light: {
    label: 'Sunlight',
    badge: 'Sunlight Calibration',
    badgeClass: 'inline-block bg-[#FFFCE0] text-[#94752D] px-4 py-1.5 rounded-full text-[12px] font-semibold',
    title: 'Match every species to its ideal window light.',
    desc: 'Leaf thickness and variegation determine how much light a plant needs. Get clear placement guidance—bright indirect, filtered east sun, or low-light tolerance—without scorching.',
    m1: '400–800 fc Bright',
    m2: 'Filtered East / South',
    img: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=1200&q=85',
  },
  soil: {
    label: 'Soil Mix',
    badge: 'Soil & Root Health',
    badgeClass: 'inline-block bg-[#E9E9E9] text-[#202B26] px-4 py-1.5 rounded-full text-[12px] font-semibold',
    title: 'Thriving leaves always begin in airy soil.',
    desc: 'Compacted soil suffocates fine roots and invites rot. Folicue recommends tailored potting mixes blending orchid bark, perlite, and coco coir for your exact plant family.',
    m1: '35% Aeration Mix',
    m2: 'pH 6.0 – 6.5',
    img: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=1200&q=85',
  },
  prevent: {
    label: 'Prevention',
    badge: 'Preventive Care',
    badgeClass: 'inline-block bg-[#DDFCE5] text-[#327A49] px-4 py-1.5 rounded-full text-[12px] font-semibold',
    title: 'Simple weekly habits keep pests and disease away.',
    desc: 'From wiping dust off leaves for better photosynthesis to seasonal fertilizing pauses and gentle neem oil checks, build calm routines that prevent problems before they start.',
    m1: 'Bi-Weekly Leaf Wipe',
    m2: 'Gentle Airflow',
    img: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?auto=format&fit=crop&w=1200&q=85',
  },
};

const FAQ_ITEMS = [
  {
    id: 1,
    num: '01',
    category: 'photo',
    tag: 'Photography',
    tagClass: 'bg-[#E2FECE]/80 text-[#2C4718]',
    question: 'What kind of photo gives the most accurate diagnosis?',
    answer:
      'Take a sharp, well-lit photograph in natural indirect daylight. Focus directly on the affected leaf or stem and avoid harsh shadows or camera flash glare. If you suspect micro-pests like spider mites or subtle spotting, hold your phone as close as it can cleanly focus.',
  },
  {
    id: 2,
    num: '02',
    category: 'accuracy',
    tag: 'AI Accuracy',
    tagClass: 'bg-[#C6F7EC] text-[#2C4718]',
    question: 'What happens if my photo is blurry or not a plant?',
    answer:
      'Folicue never fabricates a diagnosis. When an image lacks sufficient visual evidence, is underexposed, or does not depict botanical foliage, the report surfaces a transparent Photo Clarity Notice explaining exactly how to retake a usable frame.',
  },
  {
    id: 3,
    num: '03',
    category: 'care',
    tag: 'Care & Species',
    tagClass: 'bg-[#FFF0DC] text-[#2C4718]',
    question: 'Does Folicue work for both indoor houseplants and outdoor gardens?',
    answer:
      'Yes. Folicue AI recognizes thousands of indoor plants, succulents, bonsai, kitchen herbs, vegetables, and outdoor plants—tailoring watering, light, and soil tips to each plant.',
  },
  {
    id: 4,
    num: '04',
    category: 'accuracy',
    tag: 'AI Accuracy',
    tagClass: 'bg-[#C6F7EC] text-[#2C4718]',
    question: 'Are the treatment plans safe around pets and indoor living spaces?',
    answer:
      'Folicue prioritizes gentle, home-friendly interventions first—such as pruning isolated leaves, improving airflow, adjusting soil drainage, and mild horticultural remedies—before suggesting harsher treatments. Always check species toxicity if you share your home with curious pets.',
  },
  {
    id: 5,
    num: '05',
    category: 'photo',
    tag: 'Photography',
    tagClass: 'bg-[#E2FECE]/80 text-[#2C4718]',
    question: "Can I save or print my plant's diagnostic report for later?",
    answer:
      "Absolutely. Every completed scan includes a one-click Print Dossier button that formats your plant's species profile, watering schedule, sunlight targets, and step-by-step recovery checklist into a clean printable sheet or PDF.",
  },
];

/* =========================================================================
 * UTILITIES
 * ========================================================================= */

/**
 * Exponential backoff fetch wrapper for resilient Gemini API calls.
 */
async function fetchWithBackoff(url, options, retries = 4) {
  let delay = 1000;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return res;
      if ((res.status === 429 || res.status >= 500) && i < retries) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
    }
  }
}

/**
 * Dynamically loads an external CDN script once and resolves when ready.
 */
function loadExternalScript(src: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.getAttribute('data-loaded') === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.setAttribute('data-loaded', 'true');
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

/* =========================================================================
 * REUSABLE MAGNETIC INTERACTION COMPONENT
 * ========================================================================= */

function MagneticControl({
  as = 'button',
  className = '',
  children,
  onClick,
  ...props
}: {
  as?: React.ElementType;
  className?: string;
  children?: React.ReactNode;
  onClick?: (...args: any[]) => void;
  [key: string]: any;
}) {
  const ref = useRef<any>(null);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!ref.current || !window.matchMedia('(pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) * 0.14;
    const dy = (e.clientY - (r.top + r.height / 2)) * 0.18;
    ref.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const handleMouseLeave = () => {
    if (ref.current) {
      ref.current.style.transform = 'translate(0px, 0px)';
    }
  };

  const Tag = as;
  return (
    <Tag
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`magnetic-btn ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

/* =========================================================================
 * INTERACTIVE WEBGL LIQUID FLUID SIGN-IN BUTTON
 * ========================================================================= */

const LIQUID_VERT_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const LIQUID_FRAG_SHADER = `
  precision mediump float;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_hover;
  uniform vec2 u_clickPos;
  uniform float u_clickTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    vec2 m = vec2((u_mouse.x - 0.5) * aspect, u_mouse.y - 0.5);

    // Interactive pointer fluid attraction & swirl
    vec2 toMouse = p - m;
    float dist = length(toMouse);
    float mouseInfluence = exp(-dist * 3.2) * u_hover;

    // Expanding click ripple wave
    vec2 cPos = vec2((u_clickPos.x - 0.5) * aspect, u_clickPos.y - 0.5);
    float cDist = length(p - cPos);
    float rippleWave = sin(cDist * 26.0 - u_clickTime * 10.0) * exp(-cDist * 4.0) * exp(-u_clickTime * 2.8);
    float clickActive = step(0.001, u_clickTime) * step(u_clickTime, 2.5);
    vec2 rippleOffset = normalize(p - cPos + vec2(0.0001)) * rippleWave * 0.06 * clickActive;

    float t = u_time * (0.45 + 0.35 * u_hover);

    // Domain-warped liquid advection
    vec2 q = vec2(
      fbm(p * 2.4 + vec2(t * 0.4, -t * 0.3) + rippleOffset * 3.0),
      fbm(p * 2.4 + vec2(-t * 0.35, t * 0.45) + vec2(5.2, 1.3))
    );

    vec2 r = vec2(
      fbm(p * 3.0 + 1.8 * q + vec2(1.7, 9.2) + t * 0.25 - toMouse * mouseInfluence * 1.4),
      fbm(p * 3.0 + 1.8 * q + vec2(8.3, 2.8) - t * 0.22 + toMouse * mouseInfluence * 1.4)
    );

    float fluid = fbm(p * 2.6 + 2.2 * r + rippleOffset * 4.5);

    // Floravia botanical liquid palette
    vec3 colDeep = vec3(0.133, 0.224, 0.075);   // Deepest forest
    vec3 colPrimary = vec3(0.173, 0.278, 0.094); // #2C4718
    vec3 colEmerald = vec3(0.196, 0.478, 0.286); // #327A49
    vec3 colMint = vec3(0.776, 0.969, 0.925);    // #C6F7EC
    vec3 colLime = vec3(0.886, 0.996, 0.808);    // #E2FECE

    vec3 color = mix(colDeep, colPrimary, smoothstep(0.15, 0.55, fluid));
    color = mix(color, colEmerald, smoothstep(0.42, 0.78, fluid + 0.18 * u_hover));

    // Specular caustic highlights reacting to cursor & ripples
    float caustic = smoothstep(0.62, 0.92, fluid + mouseInfluence * 0.38 + abs(rippleWave) * 0.4 * clickActive);
    color = mix(color, colMint, caustic * (0.42 + 0.35 * u_hover));

    float sheen = smoothstep(0.78, 0.98, fluid + mouseInfluence * 0.45);
    color = mix(color, colLime, sheen * (0.35 + 0.3 * u_hover));

    // Subtle glass rim glow at top edge
    float topGlint = smoothstep(0.72, 1.0, uv.y) * 0.16;
    color += vec3(0.85, 1.0, 0.94) * topGlint;

    gl_FragColor = vec4(color, 1.0);
  }
`;

function LiquidSignInButton({
  onClick,
  className = '',
  label = 'Sign In',
  type = 'button' as 'button' | 'submit' | 'reset',
  disabled = false,
}: {
  onClick?: () => void;
  className?: string;
  label?: string;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
}) {
  const btnRef = useRef(null);
  const canvasRef = useRef(null);
  const [webglFallback, setWebglFallback] = useState(false);

  const stateRef = useRef({
    mouseX: 0.5,
    mouseY: 0.5,
    targetMouseX: 0.5,
    targetMouseY: 0.5,
    hover: 0,
    targetHover: 0,
    clickPosX: 0.5,
    clickPosY: 0.5,
    clickStart: -10,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' }) ||
      canvas.getContext('experimental-webgl');

    if (!gl) {
      setWebglFallback(true);
      return;
    }

    const compileShader = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vert = compileShader(gl.VERTEX_SHADER, LIQUID_VERT_SHADER);
    const frag = compileShader(gl.FRAGMENT_SHADER, LIQUID_FRAG_SHADER);
    if (!vert || !frag) {
      setWebglFallback(true);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFallback(true);
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'u_time');
    const uRes = gl.getUniformLocation(program, 'u_resolution');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uHover = gl.getUniformLocation(program, 'u_hover');
    const uClickPos = gl.getUniformLocation(program, 'u_clickPos');
    const uClickTime = gl.getUniformLocation(program, 'u_clickTime');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas);

    let rafId = 0;
    const startTime = performance.now();

    const render = (now) => {
      const t = (now - startTime) * 0.001;
      const s = stateRef.current;

      // Smooth fluid inertia
      s.mouseX += (s.targetMouseX - s.mouseX) * 0.12;
      s.mouseY += (s.targetMouseY - s.mouseY) * 0.12;
      s.hover += (s.targetHover - s.hover) * 0.09;

      const clickElapsed = s.clickStart > 0 ? (now - s.clickStart) * 0.001 : 0;

      gl.uniform1f(uTime, t);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, s.mouseX, s.mouseY);
      gl.uniform1f(uHover, s.hover);
      gl.uniform2f(uClickPos, s.clickPosX, s.clickPosY);
      gl.uniform1f(uClickTime, clickElapsed);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, []);

  const updatePointer = (clientX, clientY) => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const ny = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    stateRef.current.targetMouseX = nx;
    stateRef.current.targetMouseY = ny;

    if (
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const dx = (clientX - (r.left + r.width / 2)) * 0.14;
      const dy = (clientY - (r.top + r.height / 2)) * 0.18;
      btnRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  };

  const handleMouseEnter = (e) => {
    stateRef.current.targetHover = 1;
    updatePointer(e.clientX, e.clientY);
  };

  const handleMouseMove = (e) => {
    updatePointer(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    stateRef.current.targetHover = 0;
    stateRef.current.targetMouseX = 0.5;
    stateRef.current.targetMouseY = 0.5;
    if (btnRef.current) {
      btnRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  const handlePointerDown = (e) => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    stateRef.current.clickPosX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    stateRef.current.clickPosY = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    stateRef.current.clickStart = performance.now();
  };

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      className={`magnetic-btn group relative overflow-hidden inline-flex items-center justify-center gap-2.5 px-6 py-2.5 rounded-full text-[13.5px] font-semibold text-[#FEFEFE] shadow-float ring-1 ring-[#E2FECE]/35 hover:ring-[#C6F7EC]/70 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
        webglFallback ? 'bg-gradient-to-r from-[#2C4718] via-[#327A49] to-[#2C4718]' : 'bg-[#2C4718]'
      } ${className}`}
    >
      {!webglFallback && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full block"
        />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/20 via-transparent to-black/15"
      />
      <span className="relative z-10 flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(20,35,12,0.45)]">
        <svg
          viewBox="0 0 20 20"
          fill="none"
          className="w-3.5 h-3.5 text-[#E2FECE]"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
          <path d="M3.5 17a6.5 6.5 0 0 1 13 0" />
        </svg>
        <span>{label}</span>
      </span>
    </button>
  );
}

/* =========================================================================
 * MAIN APPLICATION COMPONENT
 * ========================================================================= */

export default function LandingPage(props: {
  onSignIn?: () => void;
  onNavigateLegal?: (page: 'privacy' | 'terms' | 'refund-policy' | 'cookie-policy' | 'community-guidelines' | 'about') => void;
  onOpenCookieSettings?: () => void;
} = {}) {
  const { onNavigateLegal, onOpenCookieSettings } = props;
  const goToLegal = (e: React.MouseEvent<HTMLAnchorElement>, page: 'privacy' | 'terms' | 'refund-policy' | 'cookie-policy' | 'community-guidelines' | 'about') => {
    if (onNavigateLegal) {
      e.preventDefault();
      onNavigateLegal(page);
    }
  };
  // Navigation & Scroll State
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const [navIndicator, setNavIndicator] = useState({ width: 0, left: 0, opacity: 0 });
  const [gsapReady, setGsapReady] = useState(false);

  // Sign In Modal State
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInMode, setSignInMode] = useState<'login' | 'signup' | 'forgot-password'>('login');
  const [signInName, setSignInName] = useState('');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInLoading, setSignInLoading] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [signInSuccess, setSignInSuccess] = useState('');

  // Hero Interactive Hotspots State
  const [activeHotspot, setActiveHotspot] = useState(HERO_HOTSPOTS[0]);
  const [hotspotPulseKey, setHotspotPulseKey] = useState(0);

  // Before/After Recovery Slider State
  const [sliderPct, setSliderPct] = useState(50);
  const [activePinId, setActivePinId] = useState(1);

  // Care Pillars State
  const [activeCareTab, setActiveCareTab] = useState('water');
  const [displayedCareImg, setDisplayedCareImg] = useState(CARE_PILLARS.water.img);
  const [careImgFading, setCareImgFading] = useState(false);

  // FAQ State
  const [faqFilter, setFaqFilter] = useState('all');
  const [openFaqIds, setOpenFaqIds] = useState({ 1: true });

  // Newsletter State
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const [newsletterError, setNewsletterError] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);

  // AI Diagnosis Studio State
  const [isDropActive, setIsDropActive] = useState(false);
  const [base64Image, setBase64Image] = useState(null);
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileName, setFileName] = useState('plant.jpg');
  const [fileMeta, setFileMeta] = useState('Ready for analysis');
  const [contextNotes, setContextNotes] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanPct, setScanPct] = useState(15);
  const [scanStage, setScanStage] = useState('Identifying botanical species...');
  const [report, setReport] = useState<any>(null);
  const [reportId, setReportId] = useState(104);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [openReportAcc, setOpenReportAcc] = useState({
    treatment: true,
    symptoms: false,
    prevention: false,
  });

  // DOM & Animation Refs
  const appRootRef = useRef(null);
  const desktopNavRef = useRef(null);
  const navLinkRefs = useRef({});
  const lenisRef = useRef(null);
  const horizontalPinRef = useRef(null);
  const horizontalTrackRef = useRef(null);
  const workflowBarRef = useRef(null);
  const compareStageRef = useRef(null);
  const isDraggingRef = useRef(false);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const scanIntervalRef = useRef(null);
  const reportActiveRef = useRef(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  /* -----------------------------------------------------------------------
   * NAVIGATION INDICATOR & SMOOTH SCROLL HELPERS
   * ----------------------------------------------------------------------- */
  const moveNavIndicator = useCallback((sectionId) => {
    const el = navLinkRefs.current[sectionId];
    const nav = desktopNavRef.current;
    if (!el || !nav || window.innerWidth < 1024) {
      setNavIndicator((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setNavIndicator({
      width: elRect.width,
      left: elRect.left - navRect.left - 4,
      opacity: 1,
    });
  }, []);

  const scrollToSection = useCallback((e, id) => {
    if (e) e.preventDefault();
    setMobileMenuOpen(false);
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: -72, duration: 1.05 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  // Load GSAP, ScrollTrigger, and Lenis scripts dynamically
  useEffect(() => {
    let cancelled = false;
    async function initLibraries() {
      try {
        await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js');
        await Promise.all([
          loadExternalScript(
            'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js'
          ),
          loadExternalScript('https://unpkg.com/lenis@1.1.14/dist/lenis.min.js'),
        ]);
        if (!cancelled) setGsapReady(true);
      } catch {
        // Fallback cleanly if offline
      }
    }
    initLibraries();
    return () => {
      cancelled = true;
    };
  }, []);

  // Scroll Progress, Adaptive Navbar & Active Section Tracking
  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setIsScrolled(y > 24);

      const docH = document.documentElement.scrollHeight - window.innerHeight;
      if (docH > 0) {
        setScrollProgress(Math.min(100, (y / docH) * 100));
      }

      const midpoint = window.innerHeight * 0.45;
      let current = '';
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= midpoint && rect.bottom >= midpoint) {
          current = item.id;
          break;
        }
      }
      if (current && current !== activeSection) {
        setActiveSection(current);
        moveNavIndicator(current);
      }
    };

    const handleResize = () => {
      if (activeSection) moveNavIndicator(activeSection);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeSection, moveNavIndicator]);

  // Close Sign In modal on Escape key
  useEffect(() => {
    if (!signInOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSignInOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [signInOpen]);

  /* -----------------------------------------------------------------------
   * GSAP + SCROLLTRIGGER + LENIS MOTION ENGINE
   * ----------------------------------------------------------------------- */
  useEffect(() => {
    if (!gsapReady || !appRootRef.current) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    const Lenis = window.Lenis;
    if (!gsap || !ScrollTrigger) return;

    gsap.registerPlugin(ScrollTrigger);

    let lenis = null;
    let rafCallback = null;

    if (!reducedMotion && typeof Lenis !== 'undefined') {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      rafCallback = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(rafCallback);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      if (reducedMotion) return;

      // Hero Entrance Timeline
      const heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      heroTl
        .from('#hero-headline .word-inner', {
          yPercent: 115,
          opacity: 0,
          duration: 0.9,
          stagger: 0.045,
        })
        .from('.hero-fade', { y: 22, opacity: 0, duration: 0.75, stagger: 0.1 }, '-=0.55')
        .from(
          '#hero-visual-frame',
          {
            clipPath: 'inset(12% 0% 0% 0% round 220px 220px 36px 36px)',
            opacity: 0,
            duration: 1.0,
          },
          '-=0.75'
        )
        .from(
          '.hero-parallax-fast, .hero-parallax-mid',
          { y: 26, opacity: 0, duration: 0.75, stagger: 0.14 },
          '-=0.55'
        );

      // Subtle SVG Botanical Stem Draw
      const stem = document.getElementById('hero-stem-svg') as unknown as SVGGeometryElement | null;
      if (stem && stem.getTotalLength) {
        const len = stem.getTotalLength();
        gsap.set(stem, { strokeDasharray: len, strokeDashoffset: len });
        gsap.to(stem, { strokeDashoffset: 0, duration: 2.2, ease: 'power2.out', delay: 0.25 });
      }

      // Desktop Scroll-Linked Parallax & Pinned Horizontal Showcase
      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px)', () => {
        gsap.to('#hero-plant-img', {
          yPercent: 10,
          ease: 'none',
          scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true },
        });
        gsap.to('.hero-parallax-fast', {
          y: -55,
          ease: 'none',
          scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true },
        });
        gsap.to('.hero-parallax-mid', {
          y: -30,
          ease: 'none',
          scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true },
        });

        // Pinned Horizontal Pathology Track
        const track = horizontalTrackRef.current;
        const pinWrap = horizontalPinRef.current;
        if (track && pinWrap) {
          const getDistance = () => Math.max(0, track.scrollWidth - window.innerWidth + 96);
          gsap.to(track, {
            x: () => -getDistance(),
            ease: 'none',
            scrollTrigger: {
              trigger: pinWrap,
              pin: true,
              scrub: 0.85,
              start: 'top top',
              end: () => `+=${getDistance()}`,
              invalidateOnRefresh: true,
            },
          });
        }

        // Workflow Vertical Progress Scrub
        if (workflowBarRef.current) {
          gsap.to(workflowBarRef.current, {
            height: '100%',
            ease: 'none',
            scrollTrigger: {
              trigger: '#how-it-works',
              start: 'top 55%',
              end: 'bottom 70%',
              scrub: true,
            },
          });
        }

        // Closing CTA Botanical Photo Parallax & Monumental Footer Wordmark
        const ctaPhoto = document.getElementById('cta-botanical-photo');
        if (ctaPhoto) {
          gsap.to(ctaPhoto, {
            yPercent: -8,
            ease: 'none',
            scrollTrigger: {
              trigger: '#cta-footer',
              start: 'top bottom',
              end: 'center center',
              scrub: true,
            },
          });
        }

        const footerWordmark = document.getElementById('footer-wordmark');
        if (footerWordmark) {
          gsap.fromTo(
            footerWordmark,
            { yPercent: 24, opacity: 0.4 },
            {
              yPercent: 0,
              opacity: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: '#footer-wordmark',
                start: 'top bottom',
                end: 'bottom bottom',
                scrub: true,
              },
            }
          );
        }
      });

      // Scroll-Triggered Section Reveals
      gsap.utils.toArray('.reveal-up').forEach((el) => {
        gsap.from(el, {
          y: 34,
          opacity: 0,
          duration: 0.85,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 86%', once: true },
        });
      });

      gsap.utils.toArray('.workflow-step').forEach((step, idx) => {
        gsap.from(step, {
          x: 28,
          opacity: 0,
          duration: 0.8,
          delay: idx * 0.06,
          ease: 'power3.out',
          scrollTrigger: { trigger: step, start: 'top 84%', once: true },
        });
      });
    }, appRootRef);

    ScrollTrigger.refresh();

    return () => {
      ctx.revert();
      if (rafCallback) gsap.ticker.remove(rafCallback);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [gsapReady]);

  // Refresh ScrollTrigger & animate report blocks when dynamic content changes
  useEffect(() => {
    if (!gsapReady || !window.ScrollTrigger) return;
    window.ScrollTrigger.refresh();
    if (
      report &&
      reportActiveRef.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      window.gsap.fromTo(
        reportActiveRef.current.querySelectorAll('.report-block'),
        { y: 16, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: 'power3.out' }
      );
    }
  }, [gsapReady, faqFilter, report]);

  /* -----------------------------------------------------------------------
   * BEFORE / AFTER COMPARISON SLIDER DRAG LOGIC
   * ----------------------------------------------------------------------- */
  const updateSlider = useCallback((clientX) => {
    if (!compareStageRef.current) return;
    const rect = compareStageRef.current.getBoundingClientRect();
    const pct = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    setSliderPct(pct);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (isDraggingRef.current) updateSlider(e.clientX);
    };
    const handleTouchMove = (e) => {
      if (isDraggingRef.current && e.touches[0]) updateSlider(e.touches[0].clientX);
    };
    const stopDrag = () => {
      isDraggingRef.current = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', stopDrag);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', stopDrag);
    };
  }, [updateSlider]);

  /* -----------------------------------------------------------------------
   * CARE PILLARS TAB SWITCHER
   * ----------------------------------------------------------------------- */
  const handleCareTabChange = (tabKey) => {
    if (tabKey === activeCareTab) return;
    setActiveCareTab(tabKey);
    setCareImgFading(true);
    setTimeout(() => {
      setDisplayedCareImg(CARE_PILLARS[tabKey].img);
      setCareImgFading(false);
    }, 180);
  };

  /* -----------------------------------------------------------------------
   * IMAGE PROCESSING & GEMINI VISION AI ENGINE
   * ----------------------------------------------------------------------- */
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    };
  }, []);

  const prepareImage = (dataUrl, name, meta) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const normalized = canvas.toDataURL('image/jpeg', 0.88);
      setBase64Image(normalized.split(',')[1]);
      setImageMime('image/jpeg');
      setPreviewUrl(normalized);
      setFileName(name);
      setFileMeta(meta);
    };
    img.onerror = () =>
      setAlertMessage('Unable to decode this image. Please try another photo.');
    img.src = dataUrl;
  };

  const handleFile = (file) => {
    setAlertMessage('');
    if (!file.type || !file.type.startsWith('image/')) {
      setAlertMessage('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAlertMessage('File is larger than 10 MB. Please choose a smaller image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      prepareImage(
        ev.target.result,
        file.name,
        `${(file.size / 1048576).toFixed(2)} MB • Ready`
      );
    };
    reader.onerror = () =>
      setAlertMessage('Could not read the selected file. Please try another image.');
    reader.readAsDataURL(file);
  };

  const handleSampleSelect = (sample) => {
    setAlertMessage('');
    setContextNotes(sample.note);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const out = canvas.toDataURL('image/jpeg', 0.88);
      setBase64Image(out.split(',')[1]);
      setImageMime('image/jpeg');
      setPreviewUrl(out);
      setFileName(sample.name);
      setFileMeta('Sample Specimen • Ready');
    };
    img.onerror = () =>
      setAlertMessage(
        'Could not load the sample image. Please upload a photo from your device.'
      );
    img.src = sample.url;
  };

  const handleRetake = () => {
    setAlertMessage('');
    setBase64Image(null);
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const startScanUI = () => {
    setIsScanning(true);
    let pct = 15;
    const stages = [
      'Identifying botanical species...',
      'Inspecting leaf margins and texture...',
      'Checking for fungal spots and pest signs...',
      'Building your personalized care plan...',
    ];
    setScanPct(pct);
    setScanStage(stages[0]);

    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    scanIntervalRef.current = setInterval(() => {
      pct = Math.min(94, pct + Math.floor(Math.random() * 10 + 5));
      setScanPct(pct);
      if (pct > 32 && pct <= 60) setScanStage(stages[1]);
      else if (pct > 60 && pct <= 82) setScanStage(stages[2]);
      else if (pct > 82) setScanStage(stages[3]);
    }, 580);
  };

  const stopScanUI = () => {
    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    setScanPct(100);
    setTimeout(() => {
      setIsScanning(false);
    }, 250);
  };

  const stopReportAudio = useCallback(() => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {
        // ignore
      }
      audioSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsAudioPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopReportAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopReportAudio]);

  const handleToggleReportAudio = async () => {
    if (isAudioPlaying) {
      stopReportAudio();
      return;
    }
    if (!report) return;

    const score = typeof report.healthScore === 'number' ? report.healthScore : 88;
    const summaryText = `${report.commonName || 'Your plant'}. Biometric health score ${score} percent. ${report.executiveSummary || ''}`.slice(0, 550);

    setIsAudioLoading(true);
    try {
      const res = await fetch('/api/guest/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: summaryText }),
      });

      if (!res.ok) {
        throw new Error('Speech proxy unavailable');
      }

      const data = await res.json();
      const base64Audio = data?.audio;
      if (!base64Audio) throw new Error('Empty audio payload');

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const binaryString = window.atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const pcm16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32768.0;
      }

      const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
      audioBuffer.getChannelData(0).set(float32);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      audioSourceRef.current = source;
      setIsAudioPlaying(true);

      source.onended = () => {
        if (audioSourceRef.current === source) {
          audioSourceRef.current = null;
          setIsAudioPlaying(false);
        }
      };
      source.start(0);
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(summaryText);
        utterance.rate = 0.98;
        utterance.onend = () => setIsAudioPlaying(false);
        utterance.onerror = () => setIsAudioPlaying(false);
        setIsAudioPlaying(true);
        window.speechSynthesis.speak(utterance);
      } else {
        setAlertMessage('Audio playback is unavailable in this browser.');
      }
    } finally {
      setIsAudioLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!base64Image) {
      setAlertMessage('Please upload or choose a plant photo before clicking Analyze Plant.');
      return;
    }
    stopReportAudio();
    setAlertMessage('');
    startScanUI();

    const notes = contextNotes.trim();

    try {
      const response = await fetch('/api/guest/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: base64Image,
          mimeType: imageMime,
          contextNotes: notes,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 429) {
        setAlertMessage(
          'You have used your 1 free guest scan for today. Sign up or sign in to unlock 5 free monthly scans and save your garden.'
        );
        setSignInMode('signup');
        setSignInOpen(true);
        return;
      }

      if (response.status === 404) {
        throw new Error('Guest scan service is not active yet. Please restart your local server and refresh.');
      }

      if (!response.ok) {
        throw new Error(data?.error || 'Guest analysis failed');
      }

      setReportId(Math.floor(100 + Math.random() * 899));
      setReport(data);
      setOpenReportAcc({ treatment: true, symptoms: false, prevention: false });

      if (window.innerWidth < 1024 && reportActiveRef.current) {
        setTimeout(() => {
          reportActiveRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    } catch (err: any) {
      setAlertMessage(
        err?.message && err.message !== 'Guest analysis failed'
          ? err.message
          : 'We could not complete the analysis right now. Please try again or upload a clearer daylight photo.'
      );
    } finally {
      stopScanUI();
    }
  };

  /* -----------------------------------------------------------------------
   * DERIVED HELPERS
   * ----------------------------------------------------------------------- */
  const activeCare = CARE_PILLARS[activeCareTab];
  const activePin = RECOVERY_PINS[activePinId];
  const visibleFaqs = FAQ_ITEMS.filter(
    (item) => faqFilter === 'all' || item.category === faqFilter
  );

  const getSeverityStyles = (severity) => {
    if (severity === 'Healthy' || severity === 'Low') {
      return { badge: 'bg-[#DDFCE5] text-[#327A49]', dot: 'bg-[#327A49]' };
    }
    if (severity === 'Moderate' || severity === 'High' || severity === 'Critical') {
      return { badge: 'bg-[#FFFCE0] text-[#94752D]', dot: 'bg-[#94752D]' };
    }
    return { badge: 'bg-[#E9E9E9] text-[#202B26]', dot: 'bg-[#4B5E52]' };
  };

  const severityStyles = getSeverityStyles(report?.severity || 'Undetermined');

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newsletterEmail.trim();
    if (!email || newsletterSubmitting) return;

    setNewsletterMsg('');
    setNewsletterError('');
    setNewsletterSubmitting(true);

    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Could not subscribe right now.');
      }
      setNewsletterMsg(data?.message || `Thank you! Seasonal care notes will be sent to ${email}.`);
      setNewsletterEmail('');
    } catch (err: any) {
      setNewsletterError(err?.message || 'Could not subscribe right now. Please try again.');
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    switch (code) {
      case 'auth/email-already-in-use':
        return 'An account already exists with this email. Please sign in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters long.';
      case 'auth/user-not-found':
      case 'auth/invalid-credential':
        return 'Invalid email or password. Please verify your details.';
      case 'auth/wrong-password':
        return 'Incorrect password. Try again or use Forgot Password.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment before trying again.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Google Sign-in was dismissed.';
      case 'auth/unauthorized-domain':
        return 'Domain unauthorized: Please add this domain to Authorized Domains in Firebase Console.';
      default:
        return err?.message || 'Authentication encountered an issue. Please try again.';
    }
  };

  const openSignInModal = (mode: 'login' | 'signup' | 'forgot-password' = 'login') => {
    setSignInMode(mode);
    setSignInError('');
    setSignInSuccess('');
    setSignInOpen(true);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError('');
    setSignInSuccess('');

    const trimmedEmail = signInEmail.trim();
    if (!trimmedEmail) {
      setSignInError('Please enter your email address.');
      return;
    }

    if (signInMode === 'forgot-password') {
      setSignInLoading(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setSignInSuccess(`Password reset instructions sent to ${trimmedEmail}. Check your inbox.`);
      } catch (err: any) {
        setSignInError(mapAuthError(err));
      } finally {
        setSignInLoading(false);
      }
      return;
    }

    if (!signInPassword) {
      setSignInError('Please enter your password.');
      return;
    }

    if (signInMode === 'signup' && signInPassword.length < 6) {
      setSignInError('Password must be at least 6 characters long.');
      return;
    }

    setSignInLoading(true);
    try {
      if (signInMode === 'signup') {
        await signUpWithEmail(trimmedEmail, signInPassword, signInName.trim() || undefined);
      } else {
        await signInWithEmail(trimmedEmail, signInPassword);
      }
      setSignInPassword('');
      setSignInOpen(false);
    } catch (err: any) {
      setSignInError(mapAuthError(err));
    } finally {
      setSignInLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSignInError('');
    setSignInSuccess('');
    setSignInLoading(true);
    try {
      await signInWithGoogle();
      setSignInOpen(false);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return;
      }
      setSignInError(mapAuthError(err));
    } finally {
      setSignInLoading(false);
    }
  };

  return (
    <div
      ref={appRootRef}
      className="min-h-screen bg-[#EBF7F6] text-[#202B26] antialiased selection:bg-[#E2FECE] selection:text-[#2C4718] overflow-x-hidden font-sans"
    >
      {/* Embedded Editorial Fonts, Custom Shadows, Keyframes & Print Styles */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&family=Inter:wght@300;400;500;600;700&display=swap');

        .font-sans { font-family: 'Inter', 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif; }
        .font-display { font-family: 'DM Sans', 'Inter', sans-serif; }

        .word-mask {
          display: inline-block;
          overflow: hidden;
          vertical-align: bottom;
          padding-bottom: 0.08em;
          margin-bottom: -0.08em;
        }
        .word-inner {
          display: inline-block;
          will-change: transform, opacity;
        }

        .shadow-soft {
          box-shadow: 0 12px 36px -12px rgba(32, 43, 38, 0.07), 0 2px 10px -2px rgba(32, 43, 38, 0.03);
        }
        .shadow-float {
          box-shadow: 0 24px 56px -16px rgba(44, 71, 24, 0.14), 0 6px 18px -4px rgba(32, 43, 38, 0.05);
        }

        .hero-atmosphere {
          background:
            radial-gradient(62% 58% at 78% 28%, rgba(198, 247, 236, 0.85) 0%, rgba(198, 247, 236, 0) 70%),
            radial-gradient(50% 50% at 15% 82%, rgba(226, 254, 206, 0.72) 0%, rgba(226, 254, 206, 0) 68%),
            linear-gradient(180deg, #EBF7F6 0%, #F3FAF9 60%, #EBF7F6 100%);
        }

        .botanical-arch {
          border-radius: 220px 220px 36px 36px;
        }

        @keyframes pulseRing {
          0% { transform: scale(1); opacity: 0.7; }
          75% { transform: scale(2.15); opacity: 0; }
          100% { transform: scale(2.15); opacity: 0; }
        }
        .hotspot-ring {
          position: absolute;
          inset: 0;
          border-radius: 999px;
          border: 1.5px solid #2C4718;
          animation: pulseRing 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }

        @keyframes scanSweep {
          0%   { top: 4%; opacity: 0; }
          15%  { opacity: 1; }
          85%  { opacity: 1; }
          100% { top: 94%; opacity: 0; }
        }
        .scan-beam {
          position: absolute;
          left: 0;
          right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent, #2C4718 20%, #C6F7EC 50%, #2C4718 80%, transparent);
          box-shadow: 0 0 22px 4px rgba(198, 247, 236, 0.9);
          animation: scanSweep 2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
        }

        @keyframes fadeSlideUp {
          from { opacity: 0.65; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-up {
          animation: fadeSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .acc-body {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.42s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .acc-item[data-open="true"] .acc-body {
          grid-template-rows: 1fr;
        }
        .acc-inner {
          overflow: hidden;
        }
        .acc-chevron {
          transition: transform 0.36s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .acc-item[data-open="true"] .acc-chevron {
          transform: rotate(180deg);
        }

        .faq-item {
          transition: background-color 0.35s cubic-bezier(0.16, 1, 0.3, 1),
                      border-color 0.35s ease,
                      box-shadow 0.35s ease;
        }
        .faq-item[data-open="true"] {
          background-color: #F5F9F9;
          border-color: rgba(44, 71, 24, 0.22);
          box-shadow: 0 14px 36px -16px rgba(44, 71, 24, 0.1);
        }
        .faq-item .faq-plus-wrap {
          transition: background-color 0.32s ease, transform 0.38s cubic-bezier(0.16, 1, 0.3, 1), color 0.32s ease;
        }
        .faq-item[data-open="true"] .faq-plus-wrap {
          background-color: #2C4718;
          color: #E2FECE;
          transform: rotate(45deg);
        }
        .faq-item[data-open="true"] .faq-num {
          color: #2C4718;
        }

        .cta-botanical-mesh {
          background-image:
            radial-gradient(circle at 82% 20%, rgba(198, 247, 236, 0.18) 0%, transparent 48%),
            radial-gradient(circle at 12% 92%, rgba(226, 254, 206, 0.16) 0%, transparent 46%),
            radial-gradient(rgba(254, 254, 254, 0.08) 1px, transparent 1px);
          background-size: 100% 100%, 100% 100%, 26px 26px;
        }

        .footer-link {
          position: relative;
          display: inline-flex;
          align-items: center;
        }
        .footer-link::after {
          content: '';
          position: absolute;
          left: 0;
          bottom: -2px;
          width: 100%;
          height: 1px;
          background-color: currentColor;
          transform: scaleX(0);
          transform-origin: right center;
          transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .footer-link:hover::after {
          transform: scaleX(1);
          transform-origin: left center;
        }

        .magnetic-btn {
          transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.25s ease, box-shadow 0.3s ease;
          will-change: transform;
        }
        .magnetic-btn .btn-arrow {
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .magnetic-btn:hover .btn-arrow {
          transform: translateX(4px);
        }

        .plate-img {
          transition: transform 0.8s cubic-bezier(0.16, 1, 0.3, 1);
          will-change: transform;
        }
        .plate-group:hover .plate-img {
          transform: scale(1.05);
        }

        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

        @media (prefers-reduced-motion: reduce) {
          .scan-beam, .hotspot-ring { animation: none !important; }
          .plate-group:hover .plate-img { transform: none !important; }
          .magnetic-btn { transition: none !important; }
        }

        @media print {
          #scroll-progress, #nav-wrapper, #hero, #what-it-detects, #how-it-works, #recovery-demo, #care-pillars, #faq, #cta-footer, #upload-column {
            display: none !important;
          }
          body { background: #fff !important; }
          #diagnose { padding: 0 !important; background: #fff !important; border: none !important; }
          .acc-body { grid-template-rows: 1fr !important; }
        }
      `}</style>

      {/* Top Reading Progress Hairline */}
      <div
        id="scroll-progress"
        aria-hidden="true"
        className="fixed top-0 left-0 h-[2px] z-[60] pointer-events-none"
        style={{
          width: `${scrollProgress}%`,
          background: 'linear-gradient(90deg, #2C4718 0%, #327A49 60%, #B2EBDD 100%)',
        }}
      />

      {/* =================================================================== */}
      {/* 1. FLOATING EDITORIAL NAVIGATION                                    */}
      {/* =================================================================== */}
      <div
        id="nav-wrapper"
        className="fixed top-4 inset-x-0 z-50 px-4 sm:px-6 lg:px-10 pointer-events-none"
      >
        <header
          className={`pointer-events-auto max-w-[1380px] mx-auto rounded-full border px-4 sm:px-6 py-3 flex items-center justify-between transition-all duration-300 ${
            isScrolled
              ? 'bg-[#FEFEFE]/88 backdrop-blur-xl shadow-[0_16px_40px_-14px_rgba(32,43,38,0.09)] border-[#E8EFEC]'
              : 'border-transparent bg-transparent'
          }`}
        >
          {/* Brand */}
          <a
            href="#hero"
            onClick={(e) => scrollToSection(e, 'hero')}
            className="inline-flex items-center gap-2.5 group shrink-0"
          >
            <img
              src="/logo-dark.svg"
              alt="Folicue"
              className="h-8 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </a>

          {/* Desktop Center Nav with Sliding Pill Indicator */}
          <nav
            ref={desktopNavRef}
            onMouseLeave={() => {
              if (activeSection) moveNavIndicator(activeSection);
              else setNavIndicator((prev) => ({ ...prev, opacity: 0 }));
            }}
            className="hidden lg:flex items-center relative bg-[#FEFEFE]/75 backdrop-blur-md border border-[#E8EFEC] rounded-full p-1 shadow-soft"
            aria-label="Primary Navigation"
          >
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#C6F7EC] pointer-events-none z-0 transition-all duration-300"
              style={{
                width: `${navIndicator.width}px`,
                transform: `translateX(${navIndicator.left}px)`,
                opacity: navIndicator.opacity,
              }}
            />
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                ref={(el) => {
                  navLinkRefs.current[item.id] = el;
                }}
                onMouseEnter={() => moveNavIndicator(item.id)}
                onClick={(e) => scrollToSection(e, item.id)}
                className="relative z-10 px-4 py-1.5 text-[13.5px] font-medium text-[#202B26]/85 hover:text-[#2C4718] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right CTA + Mobile Trigger */}
          <div className="flex items-center gap-2.5">
            <LiquidSignInButton
              onClick={() => openSignInModal('login')}
              className="hidden sm:inline-flex"
            />

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden w-10 h-10 rounded-full bg-[#FEFEFE] border border-[#E8EFEC] flex items-center justify-center text-[#2C4718] shadow-soft"
            >
              {mobileMenuOpen ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-5 h-5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-5 h-5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden pointer-events-auto mt-2.5 max-w-[1380px] mx-auto bg-[#FEFEFE]/95 backdrop-blur-xl border border-[#E8EFEC] rounded-[26px] p-5 shadow-float">
            <div className="flex flex-col space-y-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => scrollToSection(e, item.id)}
                  className="px-4 py-3 rounded-[14px] text-[15px] font-medium text-[#202B26] hover:bg-[#EBF7F6] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="pt-4 mt-3 border-t border-[#E8EFEC]">
              <LiquidSignInButton
                onClick={() => {
                  setMobileMenuOpen(false);
                  openSignInModal('login');
                }}
                className="w-full py-3.5 text-[14.5px]"
              />
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 2. CINEMATIC HERO WITH INTERACTIVE LEAF HOTSPOTS                    */}
      {/* =================================================================== */}
      <section
        id="hero"
        className="hero-atmosphere relative pt-28 sm:pt-36 pb-20 sm:pb-28 overflow-hidden"
      >
        {/* Subtle Decorative Botanical Stem SVG */}
        <svg
          className="pointer-events-none absolute top-12 right-[4%] w-[420px] h-[520px] text-[#2C4718]/[0.07] hidden lg:block"
          viewBox="0 0 420 520"
          fill="none"
          aria-hidden="true"
        >
          <path
            id="hero-stem-svg"
            d="M360 500 C300 380, 280 260, 190 160 C130 95, 90 50, 40 20"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>

        <div className="relative z-10 max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Editorial Typography */}
            <div className="lg:col-span-6 space-y-7">
              <div className="hero-fade inline-flex items-center gap-2.5 bg-[#FEFEFE]/85 backdrop-blur-sm border border-[#E8EFEC] px-4 py-1.5 rounded-full shadow-soft">
                <span className="w-2 h-2 rounded-full bg-[#327A49] animate-pulse" />
                <span className="text-[12px] font-semibold tracking-[0.04em] text-[#2C4718]">
                  Powered by Folicue AI
                </span>
              </div>

              <h1
                id="hero-headline"
                className="font-display font-normal text-[42px] sm:text-[54px] lg:text-[62px] leading-[1.05] tracking-[-0.03em] text-[#202B26]"
              >
                {['Your', 'plants', 'have', 'a', 'story.'].map((word, idx) => (
                  <React.Fragment key={idx}>
                    <span className="word-mask">
                      <span className="word-inner">{word}</span>
                    </span>{' '}
                  </React.Fragment>
                ))}
                <span className="word-mask">
                  <span className="word-inner text-[#2C4718] italic font-light">
                    Let’s read every leaf.
                  </span>
                </span>
              </h1>

              <p className="hero-fade text-[16px] sm:text-[17.5px] text-[#202B26]/75 leading-[1.7] max-w-xl">
                Upload a photograph of any houseplant or garden leaf. Folicue identifies the
                species, detects subtle diseases or pests, and builds a calm, actionable recovery
                plan in seconds.
              </p>

              <div className="hero-fade flex flex-wrap items-center gap-3.5 pt-1">
                <MagneticControl
                  as="a"
                  href="#diagnose"
                  onClick={(e) => scrollToSection(e, 'diagnose')}
                  className="inline-flex items-center gap-3 bg-[#2C4718] text-[#FEFEFE] px-7 py-4 rounded-full text-[14.5px] font-medium hover:bg-[#2C4718]/90 shadow-float"
                >
                  <span>Diagnose Your Plant</span>
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="btn-arrow w-4 h-4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 10h12M11 5l5 5-5 5" />
                  </svg>
                </MagneticControl>

                <MagneticControl
                  as="a"
                  href="#what-it-detects"
                  onClick={(e) => scrollToSection(e, 'what-it-detects')}
                  className="inline-flex items-center gap-2 bg-[#FEFEFE]/90 border border-[#E8EFEC] text-[#202B26] px-6 py-4 rounded-full text-[14.5px] font-medium hover:border-[#2C4718]/40 shadow-soft"
                >
                  <span>Explore Capabilities</span>
                </MagneticControl>
              </div>

              {/* Clean Trust Metrics */}
              <div className="hero-fade pt-6 border-t border-[#2C4718]/10 grid grid-cols-3 gap-5 max-w-md">
                <div>
                  <span className="block font-display text-[22px] font-semibold text-[#2C4718]">
                    12,000+
                  </span>
                  <span className="block text-[12px] text-[#4B5E52] mt-0.5">Species profiles</span>
                </div>
                <div>
                  <span className="block font-display text-[22px] font-semibold text-[#2C4718]">
                    &lt; 5 sec
                  </span>
                  <span className="block text-[12px] text-[#4B5E52] mt-0.5">Optical analysis</span>
                </div>
                <div>
                  <span className="block font-display text-[22px] font-semibold text-[#2C4718]">
                    Evidence
                  </span>
                  <span className="block text-[12px] text-[#4B5E52] mt-0.5">Honest AI scoring</span>
                </div>
              </div>
            </div>

            {/* Right Layered Botanical Arch + Interactive Hotspots */}
            <div className="lg:col-span-6 relative flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[490px]">
                {/* Arch Specimen Frame */}
                <div
                  id="hero-visual-frame"
                  className="botanical-arch relative overflow-hidden border-[6px] border-[#FEFEFE] shadow-float aspect-[4/4.7] bg-[#2C4718]/10"
                >
                  <img
                    id="hero-plant-img"
                    src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=1000&q=85"
                    alt="Healthy Monstera Deliciosa botanical foliage"
                    className="w-full h-full object-cover scale-105 will-change-transform"
                  />

                  {/* Interactive Hotspots */}
                  {HERO_HOTSPOTS.map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        setActiveHotspot(spot);
                        setHotspotPulseKey((k) => k + 1);
                      }}
                      style={{ top: spot.top, left: spot.left }}
                      className={`absolute w-8 h-8 rounded-full bg-[#FEFEFE]/95 text-[#2C4718] flex items-center justify-center shadow-float hover:scale-110 transition-transform ${
                        activeHotspot.id === spot.id ? 'ring-2 ring-[#2C4718]' : ''
                      }`}
                      aria-label={`Inspect ${spot.title}`}
                    >
                      <span className="hotspot-ring" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2C4718]" />
                    </button>
                  ))}
                </div>

                {/* Floating Soft-Lime Growth Pill (Top Left) */}
                <div className="hero-parallax-fast hidden sm:flex items-center gap-3 absolute -top-4 -left-8 bg-[#E2FECE] border border-[#2C4718]/15 rounded-[20px] px-4 py-3 shadow-float">
                  <span className="w-9 h-9 rounded-full bg-[#2C4718] text-[#E2FECE] flex items-center justify-center shrink-0">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="w-4 h-4"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 20V10M18 20V4M6 20v-4" />
                    </svg>
                  </span>
                  <div className="leading-tight">
                    <span className="block text-[11px] uppercase tracking-wider font-semibold text-[#2C4718]/70">
                      Botanical Index
                    </span>
                    <span className="block text-[14px] font-semibold text-[#2C4718]">
                      Monstera Deliciosa
                    </span>
                  </div>
                </div>

                {/* Interactive Floating AI Inspection Readout (Bottom) */}
                <div
                  key={hotspotPulseKey}
                  className="hero-parallax-mid animate-fade-up relative sm:absolute sm:-bottom-6 sm:-left-10 sm:right-6 mt-4 sm:mt-0 bg-[#FEFEFE]/95 backdrop-blur-md border border-[#E8EFEC] rounded-[24px] p-5 shadow-float"
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="text-[14px] font-semibold text-[#202B26]">
                      {activeHotspot.title}
                    </span>
                    <span className="bg-[#C6F7EC] text-[#2C4718] px-3 py-0.5 rounded-full text-[11.5px] font-semibold">
                      {activeHotspot.status}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#202B26]/70 leading-relaxed">
                    {activeHotspot.detail}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. PINNED HORIZONTAL PATHOLOGY SHOWCASE (FULL-BLEED PURE WHITE)     */}
      {/* =================================================================== */}
      <section
        id="what-it-detects"
        className="bg-[#FEFEFE] border-y border-[#E8EFEC] overflow-hidden"
      >
        <div
          ref={horizontalPinRef}
          id="horizontal-pin-wrapper"
          className="py-20 sm:py-24 lg:h-screen lg:flex lg:flex-col lg:justify-center"
        >
          <div className="max-w-[1380px] w-full mx-auto px-5 sm:px-8 lg:px-12 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-3 max-w-xl">
              <span className="inline-block bg-[#C6F7EC] text-[#2C4718] px-3.5 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.1em]">
                What Folicue Detects
              </span>
              <h2 className="font-display font-normal text-[32px] sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-[#202B26]">
                Subtle signals caught before they spread.
              </h2>
            </div>
            <p className="text-[14.5px] text-[#4B5E52] max-w-xs">
              Scroll to explore the four primary stress patterns our vision engine inspects on every
              upload.
            </p>
          </div>

          {/* Horizontal Track (Pinned on Desktop via GSAP ScrollTrigger) */}
          <div
            ref={horizontalTrackRef}
            id="horizontal-track"
            className="flex gap-6 px-5 sm:px-8 lg:px-12 overflow-x-auto lg:overflow-visible no-scrollbar pb-4 lg:pb-0"
          >
            {PATHOLOGY_PLATES.map((plate) => (
              <article
                key={plate.badge}
                className={`plate-group shrink-0 w-[84vw] sm:w-[400px] lg:w-[420px] ${plate.bgClass} rounded-[28px] border border-[#E8EFEC] overflow-hidden flex flex-col`}
              >
                <div className="aspect-[16/10] overflow-hidden relative">
                  <img
                    loading="lazy"
                    src={plate.img}
                    alt={plate.alt}
                    className="plate-img w-full h-full object-cover"
                  />
                  <span className="absolute top-4 left-4 bg-[#FEFEFE]/90 backdrop-blur-sm text-[#2C4718] px-3 py-1 rounded-full text-[11.5px] font-semibold">
                    {plate.badge}
                  </span>
                </div>
                <div className="p-6 space-y-2.5 flex-1">
                  <h3 className="font-display text-[21px] font-medium text-[#202B26]">
                    {plate.title}
                  </h3>
                  <p className="text-[14px] text-[#202B26]/70 leading-relaxed">
                    {plate.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. SCROLL-SYNCED SPLIT-SCREEN WORKFLOW                              */}
      {/* =================================================================== */}
      <section id="how-it-works" className="py-24 sm:py-32 bg-[#EBF7F6]">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* Sticky Left Narrative */}
            <div className="lg:col-span-5 lg:sticky lg:top-32 space-y-5 reveal-up">
              <span className="inline-block bg-[#FEFEFE] border border-[#E8EFEC] text-[#2C4718] px-3.5 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.1em]">
                How It Works
              </span>
              <h2 className="font-display font-normal text-[34px] sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-[#202B26]">
                From a single phone photo to a clear recovery dossier.
              </h2>
              <p className="text-[15.5px] text-[#202B26]/70 leading-[1.7]">
                No technical jargon, no guesswork, and no fabricated certainty. Just calm botanical
                intelligence in four transparent steps.
              </p>
              <div className="pt-2">
                <MagneticControl
                  as="a"
                  href="#diagnose"
                  onClick={(e) => scrollToSection(e, 'diagnose')}
                  className="inline-flex items-center gap-2.5 bg-[#2C4718] text-[#FEFEFE] px-6 py-3.5 rounded-full text-[14px] font-medium hover:bg-[#2C4718]/90 shadow-soft"
                >
                  <span>Try It Live Now</span>
                  <span className="btn-arrow">&rarr;</span>
                </MagneticControl>
              </div>
            </div>

            {/* Right Scrubbed Vertical Timeline */}
            <div className="lg:col-span-7 relative pl-8 sm:pl-12">
              <div className="absolute left-2.5 sm:left-3.5 top-2 bottom-2 w-[2px] bg-[#2C4718]/15 rounded-full overflow-hidden">
                <div
                  ref={workflowBarRef}
                  id="workflow-progress-bar"
                  className="w-full h-0 bg-[#2C4718] rounded-full"
                />
              </div>

              <div className="space-y-12">
                {WORKFLOW_STEPS.map((step) => (
                  <div key={step.num} className="workflow-step relative">
                    <span className="absolute -left-[31px] sm:-left-[43px] top-1 w-5 h-5 rounded-full bg-[#2C4718] text-[#E2FECE] text-[10px] font-bold flex items-center justify-center ring-4 ring-[#EBF7F6]">
                      {step.num}
                    </span>
                    <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#4B5E52]">
                      {step.eyebrow}
                    </span>
                    <h3 className="font-display text-[22px] font-medium text-[#202B26] mt-1">
                      {step.title}
                    </h3>
                    <p className="text-[14.5px] text-[#202B26]/70 leading-relaxed mt-2">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. CORE PRODUCT: LIVE GEMINI VISION AI DIAGNOSIS STUDIO             */}
      {/* =================================================================== */}
      <section id="diagnose" className="py-24 sm:py-32 bg-[#FEFEFE] border-y border-[#E8EFEC]">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          {/* Studio Header */}
          <div className="max-w-2xl mb-12 space-y-3 reveal-up">
            <span className="inline-flex items-center gap-2 bg-[#C6F7EC] text-[#2C4718] px-3.5 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.1em]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2C4718]" />
              Live AI Diagnostic Studio
            </span>
            <h2 className="font-display font-normal text-[34px] sm:text-[44px] leading-[1.08] tracking-[-0.025em] text-[#202B26]">
              Diagnose your plant in seconds.
            </h2>
            <p className="text-[15.5px] text-[#202B26]/70 leading-relaxed">
              Upload a clear photo of an affected leaf or whole plant. Folicue AI will identify
              the plant, check visible health signs, and create a simple care report.
            </p>
          </div>

          {/* Alert Banner */}
          {alertMessage && (
            <div className="mb-6 bg-[#FFFCE0] border border-[#94752D]/20 text-[#94752D] rounded-[20px] px-5 py-3.5 flex items-center justify-between gap-4">
              <span className="text-[14px] font-medium">{alertMessage}</span>
              <button
                type="button"
                onClick={() => setAlertMessage('')}
                className="text-[#94752D]/80 hover:text-[#94752D] font-semibold text-[13px] shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: Upload & Sample Specimens */}
            <div id="upload-column" className="lg:col-span-5 space-y-5">
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsDropActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDropActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDropActive(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDropActive(false);
                  if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
                }}
                className={`relative bg-[#EBF7F6] border-2 border-dashed rounded-[28px] p-6 transition-all ${
                  isDropActive
                    ? 'border-[#2C4718] bg-[#E2FECE]/65 scale-[1.008]'
                    : 'border-[#2C4718]/25'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFile(e.target.files[0]);
                  }}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFile(e.target.files[0]);
                  }}
                  className="hidden"
                />

                {!previewUrl ? (
                  /* Empty Upload State */
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="py-10 text-center cursor-pointer space-y-4"
                  >
                    <div className="w-14 h-14 mx-auto rounded-full bg-[#FEFEFE] border border-[#E8EFEC] shadow-soft flex items-center justify-center text-[#2C4718]">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="w-6 h-6"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-[18px] font-medium text-[#202B26]">
                        Drop your plant photo here
                      </p>
                      <p className="text-[13px] text-[#4B5E52]">
                        JPG, PNG, or WEBP up to 10 MB • Natural daylight works best
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                        className="bg-[#2C4718] text-[#FEFEFE] px-5 py-2.5 rounded-full text-[13.5px] font-medium hover:bg-[#2C4718]/90 transition-colors"
                      >
                        Browse Files
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          cameraInputRef.current?.click();
                        }}
                        className="bg-[#FEFEFE] border border-[#E8EFEC] text-[#202B26] px-5 py-2.5 rounded-full text-[13.5px] font-medium hover:border-[#2C4718]/40 transition-colors"
                      >
                        Use Camera
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Preview & Scanning State */
                  <div className="space-y-4">
                    <div className="relative rounded-[20px] overflow-hidden bg-[#FEFEFE] border border-[#E8EFEC] aspect-[4/3]">
                      <img
                        src={previewUrl}
                        alt="Uploaded plant preview"
                        className="w-full h-full object-cover"
                      />
                      {isScanning && (
                        <div className="absolute inset-0 bg-[#2C4718]/55 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-[#FEFEFE]">
                          <div className="scan-beam" />
                          <span className="font-display text-[32px] font-medium text-[#E2FECE]">
                            {scanPct}%
                          </span>
                          <span className="text-[13.5px] text-[#FEFEFE]/90 mt-1 text-center">
                            {scanStage}
                          </span>
                          <div className="w-48 h-1.5 bg-[#FEFEFE]/25 rounded-full overflow-hidden mt-4">
                            <div
                              className="h-full bg-[#E2FECE] rounded-full transition-all duration-300"
                              style={{ width: `${scanPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 px-1">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#202B26] truncate">
                          {fileName}
                        </p>
                        <p className="text-[12px] text-[#4B5E52]">{fileMeta}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={handleRetake}
                        className="text-[13px] font-medium text-[#2C4718] hover:underline shrink-0 disabled:opacity-50"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Context Input */}
              <div className="space-y-2">
                <label
                  htmlFor="context-input"
                  className="block text-[12.5px] font-semibold text-[#202B26]/80"
                >
                  Optional notes (watering, light, recent changes)
                </label>
                <input
                  id="context-input"
                  type="text"
                  value={contextNotes}
                  onChange={(e) => setContextNotes(e.target.value)}
                  placeholder="e.g., Indoor Monstera, watered twice a week near east window..."
                  className="w-full bg-[#F5F9F9] border border-[#E8EFEC] rounded-full px-5 py-3 text-[13.5px] text-[#202B26] placeholder:text-[#4B5E52] focus:outline-none focus:border-[#2C4718] focus:bg-[#FEFEFE] transition-colors"
                />
              </div>

              {/* Primary Analyze CTA */}
              <MagneticControl
                as="button"
                type="button"
                disabled={isScanning}
                onClick={handleAnalyze}
                className="w-full bg-[#2C4718] text-[#FEFEFE] py-4 px-6 rounded-full text-[15px] font-semibold hover:bg-[#2C4718]/90 shadow-float flex items-center justify-center gap-2.5 disabled:opacity-60"
              >
                <span>{isScanning ? 'Analyzing Plant...' : 'Scan Plant'}</span>
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  className="btn-arrow w-4 h-4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 10h12M11 5l5 5-5 5" />
                </svg>
              </MagneticControl>

              {/* Instant Sample Specimens */}
              <div className="pt-2">
                <span className="block text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[#4B5E52] mb-2.5">
                  Or test with a sample specimen
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {SAMPLE_SPECIMENS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => handleSampleSelect(sample)}
                      className="group bg-[#F5F9F9] hover:bg-[#C6F7EC]/50 border border-[#E8EFEC] rounded-[16px] p-2 text-left transition-colors"
                    >
                      <img
                        src={sample.thumb}
                        alt={sample.alt}
                        className="w-full h-14 object-cover rounded-[10px] mb-1.5"
                      />
                      <span className="block text-[12px] font-medium text-[#202B26] truncate">
                        {sample.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Diagnostic Report Dossier */}
            <div ref={reportActiveRef} className="lg:col-span-7">
              {!report ? (
                /* Idle State */
                <div className="bg-[#EBF7F6] border border-[#E8EFEC] rounded-[28px] p-8 sm:p-12 min-h-[460px] flex flex-col items-center justify-center text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-[#C6F7EC] text-[#2C4718] flex items-center justify-center shadow-soft">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="w-7 h-7"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                    </svg>
                  </div>
                  <div className="max-w-md space-y-2">
                    <h3 className="font-display text-[22px] font-medium text-[#202B26]">
                      Your Plant Health Report
                    </h3>
                    <p className="text-[14.5px] text-[#202B26]/70 leading-relaxed">
                      Upload a photo on the left or pick a sample specimen to receive species
                      identification, symptom analysis, severity scoring, and a complete recovery
                      guide.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2 text-[12px] font-medium text-[#2C4718]/80">
                    <span className="bg-[#FEFEFE] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full">
                      Species ID
                    </span>
                    <span className="bg-[#FEFEFE] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full">
                      Pathology &amp; Pests
                    </span>
                    <span className="bg-[#FEFEFE] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full">
                      Water &amp; Light Plan
                    </span>
                    <span className="bg-[#FEFEFE] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full">
                      Printable Sheet
                    </span>
                  </div>
                </div>
              ) : (
                /* Active Report State */
                <div className="bg-[#FEFEFE] border border-[#E8EFEC] rounded-[28px] p-6 sm:p-8 shadow-soft space-y-6">
                  {/* Top Meta Row */}
                  <div className="report-block flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8EFEC]">
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${severityStyles.dot}`} />
                      <span className="text-[12.5px] font-semibold text-[#4B5E52]">
                        Report #{reportId}
                      </span>
                      <span className="text-[#E8EFEC]">&bull;</span>
                      <span className="text-[12.5px] font-medium text-[#2C4718]">
                        Confidence: {report.confidenceLabel || 'Moderate'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleReportAudio}
                        disabled={isAudioLoading}
                        className="bg-[#E2FECE] border border-[#2C4718]/20 hover:border-[#2C4718]/45 text-[#2C4718] px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <span>
                          {isAudioLoading
                            ? 'Generating Voice...'
                            : isAudioPlaying
                              ? 'Stop Audio'
                              : 'Listen to Sage'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="bg-[#F5F9F9] border border-[#E8EFEC] hover:border-[#2C4718]/40 text-[#202B26] px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors"
                      >
                        Print Dossier
                      </button>
                    </div>
                  </div>

                  {/* Photo Clarity Notice */}
                  {(!report.isPlant || report.imageSufficiency !== 'sufficient') && (
                    <div className="report-block bg-[#FFFCE0] border border-[#94752D]/20 rounded-[18px] p-4 text-[13.5px] text-[#94752D]">
                      <strong className="block font-semibold mb-0.5">Photo Clarity Notice</strong>
                      <span>
                        {report.sufficiencyNote ||
                          'The image framing or lighting limits full diagnostic certainty. Try taking a closer photo in natural light.'}
                      </span>
                    </div>
                  )}

                  {/* Species + Severity Header */}
                  <div className="report-block flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <span className="text-[12.5px] italic text-[#4B5E52]">
                        {report.scientificName || 'Species Unconfirmed'}
                      </span>
                      <h3 className="font-display text-[28px] font-medium text-[#202B26] leading-tight">
                        {report.commonName || 'Unidentified Plant'}
                      </h3>
                      <p className="text-[15px] font-semibold text-[#2C4718] mt-1">
                        {report.conditionTitle || 'Visual Check Complete'}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="block text-[11px] uppercase tracking-wider font-semibold text-[#4B5E52]">
                        Severity Level
                      </span>
                      <span
                        className={`inline-block mt-1.5 px-3 py-1 rounded-full text-[13px] font-semibold ${severityStyles.badge}`}
                      >
                        {report.severity || 'Undetermined'}
                      </span>
                    </div>
                  </div>

                  {/* Executive Summary */}
                  <p className="report-block text-[14.5px] text-[#202B26]/80 leading-[1.7] bg-[#EBF7F6] rounded-[18px] p-4 border border-[#E8EFEC]">
                    {report.executiveSummary}
                  </p>

                  {/* Biometric Health Score & Indicators */}
                  <div className="report-block bg-[#F5F9F9] border border-[#E8EFEC] rounded-[18px] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5E52]">
                          Plant Health Score
                        </span>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="font-display text-[28px] leading-none text-[#202B26]">
                            {typeof report.healthScore === 'number' ? report.healthScore : 88}%
                          </span>
                          <span className="text-[12.5px] font-semibold text-[#2C4718]">
                            · {report.mood || 'Observant'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 justify-end text-[11.5px]">
                        <span className="px-2.5 py-1 rounded-full bg-[#FEFEFE] border border-[#E8EFEC] text-[#202B26]">
                          Hydration: <strong>{report.indicators?.hydration || 'Balanced'}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#FEFEFE] border border-[#E8EFEC] text-[#202B26]">
                          Risk: <strong>{report.indicators?.diseaseRisk || report.severity || 'Low'}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#FEFEFE] border border-[#E8EFEC] text-[#202B26]">
                          Stress: <strong>{report.indicators?.stressLevel || 'Minimal'}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-[#E8EFEC] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#2C4718] rounded-full transition-all duration-700"
                        style={{ width: `${Math.max(5, Math.min(100, typeof report.healthScore === 'number' ? report.healthScore : 88))}%` }}
                      />
                    </div>
                  </div>

                  {/* Care Pillars Mini Grid */}
                  <div className="report-block grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-[#FFF0DC]/75 rounded-[16px] p-4">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#2C4718]/70 mb-1">
                        Watering
                      </span>
                      <p className="text-[13px] text-[#202B26] leading-snug">
                        {report.wateringGuidance || 'Check top 2 inches of soil before watering.'}
                      </p>
                    </div>
                    <div className="bg-[#FFFCE0]/85 rounded-[16px] p-4">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#94752D] mb-1">
                        Sunlight
                      </span>
                      <p className="text-[13px] text-[#202B26] leading-snug">
                        {report.sunlightRequirements || 'Bright, filtered indirect daylight.'}
                      </p>
                    </div>
                    <div className="bg-[#E9E9E9]/75 rounded-[16px] p-4">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#202B26]/70 mb-1">
                        Soil Mix
                      </span>
                      <p className="text-[13px] text-[#202B26] leading-snug">
                        {report.soilRecommendations || 'Well-draining, aerated potting mix.'}
                      </p>
                    </div>
                  </div>

                  {/* Progressive Disclosure Accordions */}
                  <div className="report-block space-y-2.5 pt-1">
                    {/* Treatment Steps */}
                    <div
                      className="acc-item border border-[#E8EFEC] rounded-[18px] bg-[#F5F9F9]/50"
                      data-open={String(openReportAcc.treatment)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReportAcc((prev) => ({ ...prev, treatment: !prev.treatment }))
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[14.5px] font-semibold text-[#202B26]">
                          Recommended Treatment Steps
                        </span>
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          className="acc-chevron w-4 h-4 text-[#2C4718]"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <path d="M6 8l4 4 4-4" />
                        </svg>
                      </button>
                      <div className="acc-body">
                        <div className="acc-inner px-5 pb-4">
                          <ul className="space-y-2 text-[14px] text-[#202B26]/80">
                            {(report.treatmentSteps?.length
                              ? report.treatmentSteps
                              : ['No specific findings noted.']
                            ).map((step, i) => (
                              <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                                <span className="w-5 h-5 rounded-full bg-[#2C4718] text-[#E2FECE] text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                                  {i + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Symptoms & Causes */}
                    <div
                      className="acc-item border border-[#E8EFEC] rounded-[18px] bg-[#F5F9F9]/50"
                      data-open={String(openReportAcc.symptoms)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReportAcc((prev) => ({ ...prev, symptoms: !prev.symptoms }))
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[14.5px] font-semibold text-[#202B26]">
                          Observed Symptoms &amp; Possible Causes
                        </span>
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          className="acc-chevron w-4 h-4 text-[#2C4718]"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <path d="M6 8l4 4 4-4" />
                        </svg>
                      </button>
                      <div className="acc-body">
                        <div className="acc-inner px-5 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-[#4B5E52] mb-2">
                              Symptoms
                            </span>
                            <ul className="space-y-1.5 text-[13.5px] text-[#202B26]/80">
                              {(report.symptomsObserved?.length
                                ? report.symptomsObserved
                                : ['No specific findings noted.']
                              ).map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C4718]/50 shrink-0 mt-2" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-[#4B5E52] mb-2">
                              Likely Causes
                            </span>
                            <ul className="space-y-1.5 text-[13.5px] text-[#202B26]/80">
                              {(report.possibleCauses?.length
                                ? report.possibleCauses
                                : ['No specific findings noted.']
                              ).map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C4718]/50 shrink-0 mt-2" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Prevention */}
                    <div
                      className="acc-item border border-[#E8EFEC] rounded-[18px] bg-[#F5F9F9]/50"
                      data-open={String(openReportAcc.prevention)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReportAcc((prev) => ({
                            ...prev,
                            prevention: !prev.prevention,
                          }))
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between text-left"
                      >
                        <span className="text-[14.5px] font-semibold text-[#202B26]">
                          Long-Term Prevention
                        </span>
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          className="acc-chevron w-4 h-4 text-[#2C4718]"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <path d="M6 8l4 4 4-4" />
                        </svg>
                      </button>
                      <div className="acc-body">
                        <div className="acc-inner px-5 pb-4">
                          <ul className="space-y-1.5 text-[13.5px] text-[#202B26]/80">
                            {(report.preventionStrategies?.length
                              ? report.preventionStrategies
                              : ['No specific findings noted.']
                            ).map((item, i) => (
                              <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#2C4718]/50 shrink-0 mt-2" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="report-block rounded-[18px] bg-[#E2FECE]/55 border border-[#2C4718]/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#202B26]">
                        Save this plant dossier &amp; unlock 5 free monthly scans
                      </div>
                      <p className="text-[12px] text-[#4B5E52] mt-0.5">
                        Create a free account to track plant health over time and set watering reminders.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSignInMode('signup');
                        setSignInOpen(true);
                      }}
                      className="px-4 py-2 rounded-full bg-[#2C4718] hover:bg-[#213712] text-[#FEFEFE] text-[12.5px] font-semibold transition-colors shrink-0"
                    >
                      Save to My Plants
                    </button>
                  </div>

                  <p className="report-block text-[11.5px] text-[#4B5E52] pt-2 border-t border-[#E8EFEC]">
                    AI visual assessments are informational guidance based on visible foliage
                    evidence and are not a substitute for laboratory plant pathology testing.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6. DEEP BOTANICAL GREEN 28-DAY RECOVERY BEFORE/AFTER SHOWCASE       */}
      {/* =================================================================== */}
      <section
        id="recovery-demo"
        className="py-24 sm:py-32 bg-[#2C4718] text-[#FEFEFE] overflow-hidden"
      >
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Interactive Before/After Stage */}
            <div className="lg:col-span-7 reveal-up">
              <div
                ref={compareStageRef}
                onMouseDown={(e) => {
                  if ((e.target as HTMLElement | null)?.closest('button')) return;
                  isDraggingRef.current = true;
                  updateSlider(e.clientX);
                }}
                onTouchStart={(e) => {
                  if ((e.target as HTMLElement | null)?.closest('button')) return;
                  isDraggingRef.current = true;
                  if (e.touches[0]) updateSlider(e.touches[0].clientX);
                }}
                className="relative select-none touch-pan-y rounded-[28px] overflow-hidden border border-[#FEFEFE]/15 shadow-float aspect-[16/11] cursor-ew-resize bg-[#2C4718]/50"
              >
                {/* Before Image (Stressed Filter) */}
                <img
                  src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=1200&q=85"
                  alt="Day 1 stressed leaf before recovery"
                  className="w-full h-full object-cover pointer-events-none"
                  style={{
                    filter: 'sepia(0.45) saturate(0.75) brightness(0.88) hue-rotate(-14deg)',
                  }}
                />
                <span className="absolute top-4 left-4 z-10 bg-[#2C4718]/80 backdrop-blur-sm text-[#FFFCE0] px-3.5 py-1 rounded-full text-[12px] font-semibold">
                  Day 01 • Stressed
                </span>

                {/* After Image (Healthy) */}
                <div
                  className="absolute inset-0 will-change-[clip-path]"
                  style={{ clipPath: `inset(0 0 0 ${sliderPct}%)` }}
                >
                  <img
                    src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=1200&q=85"
                    alt="Day 28 thriving leaf after Folicue recovery plan"
                    className="w-full h-full object-cover pointer-events-none"
                  />
                  <span className="absolute top-4 right-4 z-10 bg-[#E2FECE] text-[#2C4718] px-3.5 py-1 rounded-full text-[12px] font-semibold">
                    Day 28 • Thriving
                  </span>
                </div>

                {/* Divider Handle */}
                <div
                  className="absolute top-0 bottom-0 w-[2px] bg-[#FEFEFE] pointer-events-none z-20"
                  style={{ left: `${sliderPct}%` }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[#FEFEFE] text-[#2C4718] shadow-float flex items-center justify-center font-semibold text-[13px]">
                    &harr;
                  </div>
                </div>

                {/* Clickable Diagnostic Pins */}
                {Object.values(RECOVERY_PINS).map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePinId(pin.id);
                    }}
                    style={{ top: pin.top, left: pin.left }}
                    className={`absolute z-30 w-8 h-8 rounded-full font-semibold text-[12px] shadow-float hover:scale-110 transition-transform ${
                      pin.btnClass
                    } ${activePinId === pin.id ? 'ring-2 ring-[#FEFEFE]' : ''}`}
                    aria-label={`View ${pin.badge}`}
                  >
                    {pin.id}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Interactive Annotation Readout */}
            <div className="lg:col-span-5 space-y-6 reveal-up">
              <span className="inline-block bg-[#FEFEFE]/10 border border-[#FEFEFE]/15 text-[#E2FECE] px-3.5 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.1em]">
                Experience the Recovery
              </span>
              <h2 className="font-display font-normal text-[34px] sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-[#FEFEFE]">
                See how targeted care transforms stressed foliage.
              </h2>
              <p className="text-[15px] text-[#FEFEFE]/75 leading-[1.7]">
                Drag the divider across the leaf to compare Day 1 against Day 28, or tap markers 1–3
                to read each diagnostic milestone.
              </p>

              {/* Selected Marker Card */}
              <div
                key={activePin.id}
                className="animate-fade-up bg-[#FEFEFE]/10 backdrop-blur-md border border-[#FEFEFE]/15 rounded-[24px] p-6 space-y-2.5"
              >
                <span className="inline-block bg-[#E2FECE] text-[#2C4718] px-3 py-0.5 rounded-full text-[11.5px] font-semibold">
                  {activePin.badge}
                </span>
                <h3 className="font-display text-[21px] font-medium text-[#FEFEFE]">
                  {activePin.title}
                </h3>
                <p className="text-[14px] text-[#FEFEFE]/80 leading-relaxed">{activePin.desc}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 7. PERSONALIZED PLANT CARE PILLARS                                  */}
      {/* =================================================================== */}
      <section id="care-pillars" className="py-24 sm:py-32 bg-[#EBF7F6]">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 reveal-up">
            <div className="space-y-3 max-w-xl">
              <span className="inline-block bg-[#FEFEFE] border border-[#E8EFEC] text-[#2C4718] px-3.5 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.1em]">
                Personalized Care
              </span>
              <h2 className="font-display font-normal text-[34px] sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-[#202B26]">
                Intelligent routines built around your space.
              </h2>
            </div>

            {/* Tab Switcher */}
            <div
              className="inline-flex flex-wrap gap-1.5 bg-[#FEFEFE] border border-[#E8EFEC] p-1.5 rounded-full shadow-soft self-start lg:self-auto"
              role="tablist"
            >
              {Object.entries(CARE_PILLARS).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeCareTab === key}
                  onClick={() => handleCareTabChange(key)}
                  className={`px-5 py-2 rounded-full text-[13px] font-medium transition-all ${
                    activeCareTab === key
                      ? 'bg-[#2C4718] text-[#FEFEFE]'
                      : 'text-[#202B26]/80 hover:text-[#2C4718]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center reveal-up">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-5">
              <span className={activeCare.badgeClass}>{activeCare.badge}</span>
              <h3 className="font-display text-[28px] sm:text-[34px] font-normal leading-[1.15] text-[#202B26]">
                {activeCare.title}
              </h3>
              <p className="text-[15.5px] text-[#202B26]/75 leading-[1.7]">{activeCare.desc}</p>

              <div className="grid grid-cols-2 gap-3.5 pt-2">
                <div className="bg-[#FEFEFE] border border-[#E8EFEC] rounded-[20px] p-4 shadow-soft">
                  <span className="block text-[11px] uppercase tracking-wider font-semibold text-[#4B5E52]">
                    Target Cue
                  </span>
                  <span className="block font-display text-[17px] font-semibold text-[#2C4718] mt-1">
                    {activeCare.m1}
                  </span>
                </div>
                <div className="bg-[#E2FECE]/75 border border-[#2C4718]/10 rounded-[20px] p-4">
                  <span className="block text-[11px] uppercase tracking-wider font-semibold text-[#2C4718]/70">
                    Method
                  </span>
                  <span className="block font-display text-[17px] font-semibold text-[#2C4718] mt-1">
                    {activeCare.m2}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Visual */}
            <div className="lg:col-span-7">
              <div className="rounded-[28px] overflow-hidden border border-[#E8EFEC] shadow-float aspect-[16/10] bg-[#FEFEFE]">
                <img
                  loading="lazy"
                  src={displayedCareImg}
                  alt="Botanical care guidance"
                  className={`w-full h-full object-cover transition-all duration-500 ${
                    careImgFading ? 'opacity-35 scale-[1.03]' : 'opacity-100 scale-100'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 8. EDITORIAL INTERACTIVE FAQ                                        */}
      {/* =================================================================== */}
      <section
        id="faq"
        className="relative py-24 sm:py-32 bg-[#FEFEFE] border-t border-[#E8EFEC] overflow-hidden"
      >
        <div className="pointer-events-none absolute -top-24 right-0 w-[440px] h-[440px] rounded-full bg-[#C6F7EC]/35 blur-3xl" />

        <div className="relative z-10 max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* Sticky Editorial Left Column */}
            <div className="lg:col-span-4 lg:sticky lg:top-32 space-y-6 reveal-up">
              <div className="inline-flex items-center gap-2 bg-[#F5F9F9] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2C4718]" />
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#2C4718]">
                  Knowledge &amp; Clarity
                </span>
              </div>

              <h2 className="font-display font-normal text-[34px] sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-[#202B26]">
                Honest answers before your first scan.
              </h2>

              <p className="text-[15px] text-[#202B26]/70 leading-[1.7]">
                Clear, transparent details on photography tips, AI diagnostic honesty, privacy, and
                plant species coverage.
              </p>

              {/* Interactive Category Filter Pills */}
              <div className="pt-1">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4B5E52] mb-2.5">
                  Filter by topic
                </span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="FAQ topic filters">
                  {[
                    { key: 'all', label: 'All (5)' },
                    { key: 'photo', label: 'Photography' },
                    { key: 'accuracy', label: 'AI Accuracy' },
                    { key: 'care', label: 'Care & Species' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFaqFilter(f.key)}
                      className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
                        faqFilter === f.key
                          ? 'bg-[#2C4718] text-[#FEFEFE]'
                          : 'bg-[#F5F9F9] border border-[#E8EFEC] text-[#202B26]/80 hover:border-[#2C4718]/35'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editorial Quick-Action Note */}
              <div className="bg-[#C6F7EC]/55 border border-[#B2EBDD]/70 rounded-[22px] p-5 mt-4 flex items-center justify-between gap-4">
                <div>
                  <span className="block text-[12px] font-semibold text-[#2C4718]">
                    Still unsure about a leaf?
                  </span>
                  <span className="block text-[13px] text-[#202B26]/75 mt-0.5">
                    Test the live studio in 5 seconds.
                  </span>
                </div>
                <MagneticControl
                  as="a"
                  href="#diagnose"
                  onClick={(e) => scrollToSection(e, 'diagnose')}
                  className="w-10 h-10 rounded-full bg-[#2C4718] text-[#E2FECE] flex items-center justify-center shrink-0 hover:bg-[#2C4718]/90 shadow-soft"
                  aria-label="Jump to AI Diagnosis Studio"
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="btn-arrow w-4 h-4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 10h12M11 5l5 5-5 5" />
                  </svg>
                </MagneticControl>
              </div>
            </div>

            {/* Right Interactive Architectural Index */}
            <div className="lg:col-span-8 space-y-3.5 reveal-up">
              <div className="flex items-center justify-between pb-3 border-b border-[#E8EFEC] text-[12px] font-medium text-[#4B5E52]">
                <span>Frequently Asked Questions</span>
                <span>
                  Showing 0{visibleFaqs.length} of 0{FAQ_ITEMS.length}
                </span>
              </div>

              {visibleFaqs.map((faq) => {
                const isOpen = !!openFaqIds[faq.id];
                return (
                  <div
                    key={faq.id}
                    className="acc-item faq-item animate-fade-up rounded-[22px] border border-[#E8EFEC] bg-[#FEFEFE] overflow-hidden"
                    data-open={String(isOpen)}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIds((prev) => ({ ...prev, [faq.id]: !prev[faq.id] }))
                      }
                      className="w-full p-5 sm:p-6 flex items-center justify-between gap-4 text-left group"
                    >
                      <div className="flex items-start sm:items-center gap-4 min-w-0">
                        <span className="faq-num font-display text-[13px] font-semibold text-[#4B5E52] tracking-wider shrink-0 pt-0.5 sm:pt-0">
                          {faq.num}
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`inline-block text-[10.5px] font-semibold uppercase tracking-[0.08em] px-2.5 py-0.5 rounded-full mb-1.5 ${faq.tagClass}`}
                          >
                            {faq.tag}
                          </span>
                          <span className="block text-[16.5px] sm:text-[17.5px] font-medium text-[#202B26] group-hover:text-[#2C4718] transition-colors leading-snug">
                            {faq.question}
                          </span>
                        </div>
                      </div>
                      <span className="faq-plus-wrap w-10 h-10 rounded-full bg-[#F5F9F9] border border-[#E8EFEC] flex items-center justify-center shrink-0 text-[#2C4718]">
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          className="w-4 h-4"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <path d="M10 4v12M4 10h12" />
                        </svg>
                      </span>
                    </button>
                    <div className="acc-body">
                      <div className="acc-inner px-5 sm:px-6 pb-6 sm:pl-[60px] pr-6 sm:pr-14 text-[15px] text-[#202B26]/75 leading-[1.72]">
                        {faq.answer}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 9. SCULPTURAL BOTANICAL CTA & MONUMENTAL FOOTER                     */}
      {/* =================================================================== */}
      <footer
        id="cta-footer"
        className="relative bg-[#EBF7F6] pt-16 sm:pt-24 pb-8 overflow-hidden border-t border-[#E8EFEC]"
      >
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
          {/* ACT 1: Sculptural Editorial CTA Showcase */}
          <div className="cta-botanical-mesh relative rounded-[36px] bg-[#2C4718] text-[#FEFEFE] p-7 sm:p-12 lg:p-16 overflow-hidden shadow-float mb-20 reveal-up border border-[#FEFEFE]/10">
            <svg
              className="pointer-events-none absolute -left-12 -bottom-12 w-72 h-72 text-[#E2FECE]/[0.08]"
              viewBox="0 0 260 260"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="130"
                cy="130"
                r="118"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeDasharray="4 6"
              />
              <circle cx="130" cy="130" r="78" stroke="currentColor" strokeWidth="1" />
            </svg>

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Editorial Copy & Dual Magnetic Actions */}
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2.5 bg-[#FEFEFE]/10 backdrop-blur-md border border-[#FEFEFE]/15 px-4 py-1.5 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-[#E2FECE] animate-pulse" />
                  <span className="text-[12px] font-semibold tracking-[0.04em] text-[#E2FECE]">
                    Instant Botanical Intelligence
                  </span>
                </div>

                <h2 className="font-display font-normal text-[36px] sm:text-[48px] lg:text-[54px] leading-[1.06] tracking-[-0.03em] text-[#FEFEFE]">
                  Every leaf deserves a{' '}
                  <span className="text-[#E2FECE] italic font-light">second spring.</span>
                </h2>

                <p className="text-[15.5px] sm:text-[16.5px] text-[#FEFEFE]/80 max-w-xl leading-[1.68]">
                  Upload a photo in seconds. Folicue reads subtle leaf signs, identifies
                  your plant with Folicue AI, and gives you a clear, simple recovery plan.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <MagneticControl
                    as="a"
                    href="#diagnose"
                    onClick={(e) => scrollToSection(e, 'diagnose')}
                    className="inline-flex items-center gap-3 bg-[#E2FECE] text-[#2C4718] px-8 py-4 rounded-full text-[14.5px] font-semibold hover:bg-[#C6F7EC] shadow-float"
                  >
                    <span>Diagnose Your Plant</span>
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      className="btn-arrow w-4 h-4"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 10h12M11 5l5 5-5 5" />
                    </svg>
                  </MagneticControl>

                  <MagneticControl
                    as="a"
                    href="#recovery-demo"
                    onClick={(e) => scrollToSection(e, 'recovery-demo')}
                    className="inline-flex items-center gap-2 bg-[#FEFEFE]/10 backdrop-blur-sm border border-[#FEFEFE]/20 text-[#FEFEFE] px-6 py-4 rounded-full text-[14px] font-medium hover:bg-[#FEFEFE]/20 transition-colors"
                  >
                    <span>View 28-Day Study</span>
                  </MagneticControl>
                </div>

                <div className="pt-6 mt-2 border-t border-[#FEFEFE]/15 grid grid-cols-3 gap-4 max-w-lg">
                  <div>
                    <span className="block font-display text-[20px] sm:text-[22px] font-medium text-[#E2FECE]">
                      &lt; 5 sec
                    </span>
                    <span className="block text-[11.5px] text-[#FEFEFE]/65 mt-0.5">
                      Visual diagnosis
                    </span>
                  </div>
                  <div>
                    <span className="block font-display text-[20px] sm:text-[22px] font-medium text-[#C6F7EC]">
                      100% Free
                    </span>
                    <span className="block text-[11.5px] text-[#FEFEFE]/65 mt-0.5">
                      No account needed
                    </span>
                  </div>
                  <div>
                    <span className="block font-display text-[20px] sm:text-[22px] font-medium text-[#FEFEFE]">
                      Folicue AI
                    </span>
                    <span className="block text-[11.5px] text-[#FEFEFE]/65 mt-0.5">
                      Vision pathology
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Layered Botanical Arch Visual */}
              <div className="lg:col-span-5 relative flex justify-center lg:justify-end">
                <div className="relative w-full max-w-[360px]">
                  <div className="rounded-[180px_180px_28px_28px] overflow-hidden border-[5px] border-[#FEFEFE]/20 shadow-float aspect-[4/4.6] bg-[#2C4718]/60">
                    <img
                      id="cta-botanical-photo"
                      loading="lazy"
                      src="https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=900&q=85"
                      alt="Thriving indoor botanical foliage"
                      className="w-full h-full object-cover scale-105 will-change-transform"
                    />
                  </div>

                  {/* Floating Soft-Lime Badge */}
                  <div className="absolute -bottom-4 -left-4 sm:-left-8 bg-[#FEFEFE] text-[#202B26] rounded-[20px] p-4 shadow-float border border-[#E8EFEC] flex items-center gap-3.5 max-w-[240px]">
                    <span className="w-10 h-10 rounded-full bg-[#E2FECE] text-[#2C4718] flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="w-5 h-5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                    <div className="leading-tight">
                      <span className="block text-[12.5px] font-semibold text-[#202B26]">
                        Recovery Ready
                      </span>
                      <span className="block text-[11.5px] text-[#4B5E52] mt-0.5">
                        Species + Care Dossier
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ACT 2: Tactile Editorial Footer Architecture */}
          <div className="reveal-up">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-14 border-b border-[#2C4718]/12 items-start">
              {/* Brand Identity & Live Beacon */}
              <div className="lg:col-span-5 space-y-5">
                <a
                  href="#hero"
                  onClick={(e) => scrollToSection(e, 'hero')}
                  className="inline-flex flex-col items-start gap-1.5 group"
                >
                  <img
                    src="/logo-dark.svg"
                    alt="Folicue"
                    className="h-8 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-[#4B5E52] font-medium">
                    Botanical AI Studio
                  </span>
                </a>

                <p className="text-[14.5px] text-[#202B26]/70 leading-[1.7] max-w-sm">
                  Thoughtful optical intelligence designed to help plant owners read subtle leaf
                  signals, diagnose stress early, and cultivate calmer indoor sanctuaries.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 bg-[#FEFEFE] border border-[#E8EFEC] px-3.5 py-1.5 rounded-full text-[12px] font-medium text-[#327A49] shadow-soft">
                    <span className="w-2 h-2 rounded-full bg-[#327A49] animate-pulse" />
                    <span>Folicue AI Ready</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 bg-[#FEFEFE]/70 border border-[#E8EFEC] px-3.5 py-1.5 rounded-full text-[12px] font-medium text-[#4B5E52]">
                    Crafted for living spaces
                  </span>
                </div>
              </div>

              {/* Navigation Columns */}
              <div className="lg:col-span-3 grid grid-cols-2 gap-8">
                <div className="space-y-3.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4B5E52]">
                    Platform
                  </span>
                  <ul className="space-y-2.5 text-[14px] text-[#202B26]/85">
                    <li>
                      <a
                        href="#what-it-detects"
                        onClick={(e) => scrollToSection(e, 'what-it-detects')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        Detections
                      </a>
                    </li>
                    <li>
                      <a
                        href="#how-it-works"
                        onClick={(e) => scrollToSection(e, 'how-it-works')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        How It Works
                      </a>
                    </li>
                    <li>
                      <a
                        href="#diagnose"
                        onClick={(e) => scrollToSection(e, 'diagnose')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        AI Diagnosis
                      </a>
                    </li>
                    <li>
                      <a
                        href="#recovery-demo"
                        onClick={(e) => scrollToSection(e, 'recovery-demo')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        Recovery Study
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4B5E52]">
                    Botanical Care
                  </span>
                  <ul className="space-y-2.5 text-[14px] text-[#202B26]/85">
                    <li>
                      <a
                        href="#care-pillars"
                        onClick={(e) => scrollToSection(e, 'care-pillars')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        Watering
                      </a>
                    </li>
                    <li>
                      <a
                        href="#care-pillars"
                        onClick={(e) => scrollToSection(e, 'care-pillars')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        Sunlight
                      </a>
                    </li>
                    <li>
                      <a
                        href="#care-pillars"
                        onClick={(e) => scrollToSection(e, 'care-pillars')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        Soil Mixes
                      </a>
                    </li>
                    <li>
                      <a
                        href="#faq"
                        onClick={(e) => scrollToSection(e, 'faq')}
                        className="footer-link hover:text-[#2C4718] transition-colors"
                      >
                        FAQ
                      </a>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Seasonal Care Dispatch Surface */}
              <div className="lg:col-span-4 bg-[#FEFEFE] border border-[#E8EFEC] rounded-[26px] p-6 shadow-soft space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2C4718] bg-[#E2FECE] px-3 py-1 rounded-full">
                    Monthly Dispatch
                  </span>
                  <span className="text-[11.5px] text-[#4B5E52]">Zero spam</span>
                </div>
                <h3 className="font-display text-[19px] font-medium text-[#202B26] tracking-tight">
                  Seasonal Care Notes
                </h3>
                <p className="text-[13.5px] text-[#202B26]/70 leading-relaxed">
                  One concise botanical note each month on light shifts, repotting windows, and
                  natural pest prevention.
                </p>
                <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="you@garden.com"
                    className="flex-1 bg-[#F5F9F9] border border-[#E8EFEC] rounded-full px-4 py-2.5 text-[13.5px] text-[#202B26] placeholder:text-[#4B5E52] focus:outline-none focus:border-[#2C4718] focus:bg-[#FEFEFE] transition-colors"
                  />
                  <MagneticControl
                    as="button"
                    type="submit"
                    className="bg-[#2C4718] text-[#FEFEFE] px-5 py-2.5 rounded-full text-[13px] font-medium hover:bg-[#2C4718]/90 shrink-0"
                  >
                    Join &rarr;
                  </MagneticControl>
                </form>
                {newsletterMsg && (
                  <p className="text-[12.5px] font-medium text-[#327A49] bg-[#DDFCE5] px-3.5 py-2 rounded-[16px]">
                    {newsletterMsg}
                  </p>
                )}
                {newsletterError && (
                  <p className="text-[12.5px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3.5 py-2 rounded-[16px]">
                    {newsletterError}
                  </p>
                )}
                <p className="text-[11px] text-[#4B5E52] leading-relaxed">
                  Informational guidance only — verify pet toxicity or critical plant issues with a specialist.
                </p>
              </div>
            </div>

            {/* Middle Utility Bar */}
            <div className="py-7 flex flex-col md:flex-row items-center justify-between gap-4 text-[13px] text-[#4B5E52]">
              <span>&copy; 2026 Folicue Botanical Technologies &middot; Operated by Chandu Naresh &middot; support@folicue.com</span>
              <div className="flex flex-wrap items-center justify-center gap-5">
                <a
                  href="/privacy"
                  onClick={(e) => goToLegal(e, 'privacy')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Privacy Policy
                </a>
                <a
                  href="/terms"
                  onClick={(e) => goToLegal(e, 'terms')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Terms &amp; Conditions
                </a>
                <a
                  href="/refund-policy"
                  onClick={(e) => goToLegal(e, 'refund-policy')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Refund &amp; Cancellation Policy
                </a>
                <a
                  href="/cookie-policy"
                  onClick={(e) => goToLegal(e, 'cookie-policy')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Cookie Policy
                </a>
                <a
                  href="/community-guidelines"
                  onClick={(e) => goToLegal(e, 'community-guidelines')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Community Guidelines
                </a>
                <a
                  href="/about"
                  onClick={(e) => goToLegal(e, 'about')}
                  className="footer-link hover:text-[#2C4718] transition-colors"
                >
                  Contact Us
                </a>
                {onOpenCookieSettings && (
                  <button
                    type="button"
                    onClick={onOpenCookieSettings}
                    className="footer-link hover:text-[#2C4718] transition-colors cursor-pointer"
                  >
                    Cookie Settings
                  </button>
                )}
                <MagneticControl
                  as="a"
                  href="#hero"
                  onClick={(e) => scrollToSection(e, 'hero')}
                  className="inline-flex items-center gap-2 bg-[#FEFEFE] border border-[#E8EFEC] text-[#2C4718] px-4 py-2 rounded-full text-[12.5px] font-semibold hover:bg-[#2C4718] hover:text-[#E2FECE] shadow-soft transition-colors"
                >
                  <span>Top</span>
                  <span>&uarr;</span>
                </MagneticControl>
              </div>
            </div>

            {/* Monumental Editorial Signature Wordmark */}
            <div
              className="pt-2 select-none pointer-events-none overflow-hidden text-center"
              aria-hidden="true"
            >
              <span
                id="footer-wordmark"
                className="font-display font-medium tracking-[-0.045em] text-[18.5vw] leading-[0.8] bg-gradient-to-b from-[#2C4718]/[0.11] via-[#2C4718]/[0.06] to-transparent bg-clip-text text-transparent block will-change-transform"
              >
                FOLICUE
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* SIGN IN MODAL                                                       */}
      {/* =================================================================== */}
      {signInOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#202B26]/45 backdrop-blur-md"
          onClick={() => setSignInOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up relative w-full max-w-md bg-[#FEFEFE] border border-[#E8EFEC] rounded-[30px] p-7 sm:p-8 shadow-float space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setSignInOpen(false)}
              aria-label="Close sign in dialog"
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-[#F5F9F9] border border-[#E8EFEC] text-[#202B26] hover:text-[#2C4718] flex items-center justify-center transition-colors"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-4 h-4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>

            <div className="space-y-2 pr-8">
              <span className="inline-flex items-center gap-2 bg-[#E2FECE] text-[#2C4718] px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.1em]">
                Folicue Sanctuary
              </span>
              <h3
                id="signin-modal-title"
                className="font-display text-[26px] font-medium text-[#202B26] leading-tight"
              >
                {signInMode === 'signup'
                  ? 'Create your garden account'
                  : signInMode === 'forgot-password'
                  ? 'Reset your password'
                  : 'Sign in to your garden'}
              </h3>
              <p className="text-[14px] text-[#202B26]/70">
                {signInMode === 'signup'
                  ? 'Join Folicue to save diagnostic dossiers, track plant recoveries, and sync care reminders.'
                  : signInMode === 'forgot-password'
                  ? 'Enter your email address and we will send you a password reset link.'
                  : 'Save diagnostic dossiers, track 28-day plant recoveries, and sync care reminders.'}
              </p>
            </div>

            {signInMode !== 'forgot-password' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F5F9F9] border border-[#E8EFEC] rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    setSignInMode('login');
                    setSignInError('');
                    setSignInSuccess('');
                  }}
                  className={`py-2 rounded-full text-[13px] font-semibold transition-all ${
                    signInMode === 'login'
                      ? 'bg-[#FEFEFE] text-[#2C4718] shadow-soft'
                      : 'text-[#202B26]/65 hover:text-[#202B26]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSignInMode('signup');
                    setSignInError('');
                    setSignInSuccess('');
                  }}
                  className={`py-2 rounded-full text-[13px] font-semibold transition-all ${
                    signInMode === 'signup'
                      ? 'bg-[#FEFEFE] text-[#2C4718] shadow-soft'
                      : 'text-[#202B26]/65 hover:text-[#202B26]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {signInError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-[18px] px-4 py-3 text-[13px] font-medium">
                {signInError}
              </div>
            )}

            {signInSuccess && (
              <div className="bg-[#DDFCE5] border border-[#327A49]/20 text-[#327A49] rounded-[18px] px-4 py-3 text-[13px] font-medium">
                {signInSuccess}
              </div>
            )}

            <form onSubmit={handleSignInSubmit} className="space-y-4">
              {signInMode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="signin-name"
                    className="block text-[12.5px] font-semibold text-[#202B26]/80"
                  >
                    Full Name <span className="text-[#202B26]/45 font-normal">(optional)</span>
                  </label>
                  <input
                    id="signin-name"
                    type="text"
                    value={signInName}
                    onChange={(e) => setSignInName(e.target.value)}
                    placeholder="Alex Gardener"
                    className="w-full bg-[#F5F9F9] border border-[#E8EFEC] rounded-full px-5 py-3 text-[14px] text-[#202B26] placeholder:text-[#4B5E52] focus:outline-none focus:border-[#2C4718] focus:bg-[#FEFEFE] transition-colors"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="signin-email"
                  className="block text-[12.5px] font-semibold text-[#202B26]/80"
                >
                  Email Address
                </label>
                <input
                  id="signin-email"
                  type="email"
                  required
                  value={signInEmail}
                  onChange={(e) => setSignInEmail(e.target.value)}
                  placeholder="you@garden.com"
                  className="w-full bg-[#F5F9F9] border border-[#E8EFEC] rounded-full px-5 py-3 text-[14px] text-[#202B26] placeholder:text-[#4B5E52] focus:outline-none focus:border-[#2C4718] focus:bg-[#FEFEFE] transition-colors"
                />
              </div>

              {signInMode !== 'forgot-password' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="signin-password"
                      className="block text-[12.5px] font-semibold text-[#202B26]/80"
                    >
                      Password
                    </label>
                    {signInMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSignInMode('forgot-password');
                          setSignInError('');
                          setSignInSuccess('');
                        }}
                        className="text-[12px] font-medium text-[#2C4718] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showSignInPassword ? 'text' : 'password'}
                      required
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-[#F5F9F9] border border-[#E8EFEC] rounded-full px-5 py-3 pr-16 text-[14px] text-[#202B26] placeholder:text-[#4B5E52] focus:outline-none focus:border-[#2C4718] focus:bg-[#FEFEFE] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword((prev) => !prev)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-[#202B26]/60 hover:text-[#2C4718]"
                    >
                      {showSignInPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-1">
                <LiquidSignInButton
                  type="submit"
                  disabled={signInLoading}
                  label={
                    signInLoading
                      ? signInMode === 'signup'
                        ? 'Creating Account...'
                        : signInMode === 'forgot-password'
                        ? 'Sending Link...'
                        : 'Signing In...'
                      : signInMode === 'signup'
                      ? 'Create Account'
                      : signInMode === 'forgot-password'
                      ? 'Send Reset Link'
                      : 'Sign In'
                  }
                  className="w-full py-3.5 text-[14.5px]"
                />
              </div>
            </form>

            {signInMode !== 'forgot-password' ? (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#E8EFEC]" />
                  <span className="px-3 text-[11.5px] font-medium uppercase tracking-wider text-[#202B26]/45">
                    or
                  </span>
                  <div className="flex-grow border-t border-[#E8EFEC]" />
                </div>

                <button
                  type="button"
                  disabled={signInLoading}
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-2.5 bg-[#F5F9F9] hover:bg-[#EBF7F6] border border-[#E8EFEC] text-[#202B26] rounded-full px-5 py-3 text-[13.5px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </>
            ) : (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSignInMode('login');
                    setSignInError('');
                    setSignInSuccess('');
                  }}
                  className="text-[13px] font-semibold text-[#2C4718] hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}