import React, { useEffect, useRef } from 'react';
import type { MimiExpression } from '../types/mimo';

interface MimiCharacterProps {
  expression: MimiExpression;
  size?: number;
  interactiveLook?: boolean;
  showHalo?: boolean;
  darkBackdrop?: boolean;
  className?: string;
}

const STATES: MimiExpression[] = [
  'idle',
  'happy',
  'sleepy',
  'sleeping',
  'waking_up',
  'talking',
  'excited',
  'caring',
  'concerned',
  'strict',
];

const PARTS = ['arms', 'eyes', 'mouth', 'details'] as const;

export const MimiCharacter: React.FC<MimiCharacterProps> = ({
  expression,
  size = 160,
  interactiveLook = true,
  showHalo = true,
  darkBackdrop = false,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const targetLook = useRef({ x: 0, y: 0 });
  const currentLook = useRef({ x: 0, y: 0 });
  const centersRef = useRef<Record<string, [number, number, number]>>({});
  const stateRef = useRef<MimiExpression>(expression);

  stateRef.current = expression;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    STATES.forEach((s) => {
      PARTS.forEach((p) => {
        const el = svg.querySelector(`#${p}_${s}`) as SVGGraphicsElement | null;
        if (el) {
          try {
            const b = el.getBBox();
            centersRef.current[p + s] = [b.x + b.width / 2, b.y + b.height / 2, b.y + b.height];
          } catch {
            centersRef.current[p + s] = [110, 110, 110];
          }
        }
      });
    });

    let rafId = 0;

    const applyTransform = (
      el: Element | null,
      tx: number,
      ty: number,
      sx: number,
      sy: number,
      c: [number, number, ...number[]]
    ) => {
      if (!el) return;
      const [cx, cy] = c;
      el.setAttribute(
        'transform',
        `translate(${tx} ${ty}) translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`
      );
    };

    const tick = (ms: number) => {
      const s = stateRef.current;
      const t = ms / 1000;
      const allGroup = svg.querySelector('#mimi-rig-root');
      if (allGroup) {
        const slow = s === 'sleepy' || s === 'sleeping';
        const amp = s === 'strict' ? 0.008 : 0.015;
        const br = 1 + amp * Math.sin((2 * Math.PI * t) / (slow ? 4.5 : s === 'strict' ? 2.4 : 3.2));
        let bounce = 0;
        if (s === 'happy') bounce = -Math.abs(Math.sin(t * 3)) * 5.5;
        if (s === 'excited') bounce = -Math.abs(Math.sin(t * 5)) * 7.5;
        const sh = s === 'concerned' ? Math.sin(t * 40) * 0.8 : 0;
        allGroup.setAttribute(
          'transform',
          `translate(${sh} ${bounce}) translate(110 200) scale(1 ${br}) translate(-110 -200)`
        );
      }

      currentLook.current.x += (targetLook.current.x - currentLook.current.x) * 0.15;
      currentLook.current.y += (targetLook.current.y - currentLook.current.y) * 0.15;

      const canBlink = ['idle', 'talking', 'concerned', 'caring', 'strict'].includes(s);
      const ph = t % 4;
      const bl = canBlink && ph > 3.7 && ph < 3.9 ? (Math.abs(ph - 3.8) < 0.02 ? 0.1 : 0.1 + Math.abs(ph - 3.8) * 8) : 1;
      const lk = s === 'sleeping' ? 0 : s === 'strict' ? 0.45 : 1;

      const eyeCenter = centersRef.current[`eyes${s}`] ?? [110, 107, 115];
      applyTransform(
        svg.querySelector(`#eyes_${s}`),
        currentLook.current.x * 4 * lk,
        currentLook.current.y * 3 * lk,
        1,
        bl,
        [eyeCenter[0], eyeCenter[1]]
      );

      const mouthCenter = centersRef.current[`mouth${s}`] ?? [110, 123, 130];
      const ms2 = s === 'talking' ? 0.55 + 0.65 * Math.abs(Math.sin(t * 9)) : 1;
      applyTransform(
        svg.querySelector(`#mouth_${s}`),
        currentLook.current.x * 2 * lk,
        currentLook.current.y * 1.5 * lk,
        1,
        ms2,
        [mouthCenter[0], mouthCenter[1]]
      );

      const detailCenter = centersRef.current[`details${s}`] ?? [110, 100, 100];
      let dy = 0;
      let dsx = 1;
      if (s === 'sleeping' || s === 'caring') dy = -((t * 8) % 14);
      if (s === 'excited') dsx = 1 + 0.12 * Math.sin(t * 6);
      const detailEl = svg.querySelector(`#details_${s}`);
      if (detailEl) {
        applyTransform(detailEl, 0, dy, dsx, dsx, [detailCenter[0], detailCenter[1]]);
        detailEl.setAttribute(
          'opacity',
          String(s === 'sleeping' || s === 'caring' ? 1 - ((t * 8) % 14) / 14 : 1)
        );
      }

      const armCenter = centersRef.current[`arms${s}`] ?? [110, 120, 140];
      applyTransform(
        svg.querySelector(`#arms_${s}`),
        0,
        s === 'waking_up' ? -4 * Math.abs(Math.sin(t * 2)) : 0,
        1,
        s === 'waking_up' ? 1 + 0.04 * Math.abs(Math.sin(t * 2)) : 1,
        [armCenter[0], armCenter[2]]
      );

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveLook) return;
    const rect = e.currentTarget.getBoundingClientRect();
    targetLook.current.x = Math.max(-1, Math.min(1, (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)));
    targetLook.current.y = Math.max(-1, Math.min(1, (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)));
  };

  const resetLook = () => {
    targetLook.current = { x: 0, y: 0 };
  };

  const op = (s: MimiExpression) => (expression === s ? 1 : 0);

  return (
    <div
      className={`mimi-stage-wrap ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: '9999px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        background: showHalo
          ? darkBackdrop
            ? 'radial-gradient(circle, rgba(140,89,255,0.22) 0%, rgba(35,22,81,0.55) 70%)'
            : 'radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(235,228,255,0.72) 72%)'
          : 'transparent',
        boxShadow: showHalo
          ? darkBackdrop
            ? '0 0 0 1px rgba(255,255,255,0.12), 0 18px 40px rgba(0,0,0,0.35)'
            : '0 14px 36px rgba(83,44,232,0.12)'
          : 'none',
        touchAction: 'none',
      }}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerMove}
      onPointerLeave={resetLook}
      aria-label={`Mimi character feeling ${expression.replace('_', ' ')}`}
      data-expression={expression}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 220 220"
        xmlns="http://www.w3.org/2000/svg"
        style={{ width: '92%', height: '92%', overflow: 'visible' }}
      >
        <defs>
          <radialGradient id="mimi-body-grad" cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#E4ACFF" />
            <stop offset="42%" stopColor="#8C59FF" />
            <stop offset="82%" stopColor="#4B2BD6" />
            <stop offset="100%" stopColor="#351BA8" />
          </radialGradient>
          <linearGradient id="mimi-limb-grad" x1="25%" y1="0%" x2="75%" y2="100%">
            <stop offset="0%" stopColor="#9A6DFF" />
            <stop offset="100%" stopColor="#4B2BD6" />
          </linearGradient>
          <linearGradient id="mimi-visor-grad" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#271C54" />
            <stop offset="100%" stopColor="#130D2E" />
          </linearGradient>
          <filter id="mimi-eye-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g id="mimi-rig-root">
          <g id="mimi-glow">
            <ellipse cx="110" cy="186" rx="34" ry="6" fill="#4B2BD6" opacity="0.14" />
          </g>

          <g id="mimi-feet">
            <rect x="82" y="158" width="18" height="22" rx="9" fill="url(#mimi-limb-grad)" />
            <rect x="120" y="158" width="18" height="22" rx="9" fill="url(#mimi-limb-grad)" />
          </g>

          {/* Arms per expression */}
          <g id="arms_idle" opacity={op('idle')}>
            <rect x="38" y="104" width="22" height="32" rx="11" transform="rotate(18 49 120)" fill="url(#mimi-limb-grad)" />
            <rect x="160" y="104" width="22" height="32" rx="11" transform="rotate(-18 171 120)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_happy" opacity={op('happy')}>
            <rect x="34" y="92" width="22" height="32" rx="11" transform="rotate(40 45 108)" fill="url(#mimi-limb-grad)" />
            <rect x="164" y="92" width="22" height="32" rx="11" transform="rotate(-40 175 108)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_sleepy" opacity={op('sleepy')}>
            <rect x="38" y="108" width="22" height="32" rx="11" transform="rotate(14 49 124)" fill="url(#mimi-limb-grad)" />
            <rect x="160" y="108" width="22" height="32" rx="11" transform="rotate(-14 171 124)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_sleeping" opacity={op('sleeping')}>
            <rect x="40" y="110" width="22" height="32" rx="11" transform="rotate(10 51 126)" fill="url(#mimi-limb-grad)" />
            <rect x="158" y="110" width="22" height="32" rx="11" transform="rotate(-10 169 126)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_waking_up" opacity={op('waking_up')}>
            <rect x="36" y="96" width="22" height="32" rx="11" transform="rotate(32 47 112)" fill="url(#mimi-limb-grad)" />
            <rect x="162" y="96" width="22" height="32" rx="11" transform="rotate(-32 173 112)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_talking" opacity={op('talking')}>
            <rect x="38" y="102" width="22" height="32" rx="11" transform="rotate(24 49 118)" fill="url(#mimi-limb-grad)" />
            <rect x="162" y="95" width="22" height="32" rx="11" transform="rotate(-36 173 111)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_excited" opacity={op('excited')}>
            <rect x="34" y="88" width="22" height="32" rx="11" transform="rotate(48 45 104)" fill="url(#mimi-limb-grad)" />
            <rect x="164" y="88" width="22" height="32" rx="11" transform="rotate(-48 175 104)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_caring" opacity={op('caring')}>
            <rect x="40" y="106" width="22" height="32" rx="11" transform="rotate(16 51 122)" fill="url(#mimi-limb-grad)" />
            <rect x="158" y="106" width="22" height="32" rx="11" transform="rotate(-16 169 122)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_concerned" opacity={op('concerned')}>
            <rect x="38" y="108" width="22" height="32" rx="11" transform="rotate(14 49 124)" fill="url(#mimi-limb-grad)" />
            <rect x="160" y="108" width="22" height="32" rx="11" transform="rotate(-14 171 124)" fill="url(#mimi-limb-grad)" />
          </g>
          <g id="arms_strict" opacity={op('strict')}>
            <rect x="38" y="104" width="22" height="32" rx="11" transform="rotate(8 49 120)" fill="url(#mimi-limb-grad)" />
            <rect x="160" y="104" width="22" height="32" rx="11" transform="rotate(-8 171 120)" fill="url(#mimi-limb-grad)" />
          </g>

          {/* Orbit subtle ring */}
          <ellipse
            cx="110"
            cy="118"
            rx="78"
            ry="20"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="2.2"
          />

          {/* Body */}
          <g id="mimi-body">
            <ellipse cx="110" cy="112" rx="62" ry="59" fill="url(#mimi-body-grad)" />
            <ellipse cx="82" cy="76" rx="16" ry="9" transform="rotate(-32 82 76)" fill="#FFFFFF" opacity="0.46" />
          </g>

          {/* Visor */}
          <g id="mimi-visor">
            <rect
              x="65"
              y="81"
              width="90"
              height="60"
              rx="24"
              fill="url(#mimi-visor-grad)"
              stroke="#3D22B5"
              strokeWidth="2.5"
            />
            <path d="M 80 86 Q 110 83 140 86" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.14" />
          </g>

          {/* 01 Idle */}
          <g id="eyes_idle" opacity={op('idle')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="107" rx="6.5" ry="7.5" fill="#FFC933" />
            <ellipse cx="129" cy="107" rx="6.5" ry="7.5" fill="#FFC933" />
          </g>
          <g id="mouth_idle" opacity={op('idle')}>
            <path d="M 103 121 Q 110 127 117 121" fill="none" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
          </g>

          {/* 02 Happy */}
          <g id="eyes_happy" opacity={op('happy')} filter="url(#mimi-eye-glow)">
            <path d="M 82 110 Q 91 98 100 110" fill="none" stroke="#FFC933" strokeWidth="5" strokeLinecap="round" />
            <path d="M 120 110 Q 129 98 138 110" fill="none" stroke="#FFC933" strokeWidth="5" strokeLinecap="round" />
          </g>
          <g id="mouth_happy" opacity={op('happy')}>
            <path d="M 101 120 Q 110 129 119 120" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
          </g>
          <g id="details_happy" opacity={op('happy')}>
            <ellipse cx="79" cy="118" rx="6" ry="3.5" fill="#FF9B91" opacity="0.42" />
            <ellipse cx="141" cy="118" rx="6" ry="3.5" fill="#FF9B91" opacity="0.42" />
          </g>

          {/* 03 Sleepy */}
          <g id="eyes_sleepy" opacity={op('sleepy')}>
            <path d="M 83 108 A 8 7 0 0 0 99 108 Z" fill="#FFC933" opacity="0.9" />
            <path d="M 82 108 L 100 108" stroke="#9F93C9" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 121 108 A 8 7 0 0 0 137 108 Z" fill="#FFC933" opacity="0.9" />
            <path d="M 120 108 L 138 108" stroke="#9F93C9" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <g id="mouth_sleepy" opacity={op('sleepy')}>
            <ellipse cx="110" cy="123" rx="4.2" ry="3.2" fill="none" stroke="#E6E0FF" strokeWidth="2.6" />
          </g>
          <g id="details_sleepy" opacity={op('sleepy')}>
            <text x="166" y="64" fill="#7D62D6" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="700" fontSize="14" opacity="0.85">
              z
            </text>
          </g>

          {/* 04 Sleeping */}
          <g id="eyes_sleeping" opacity={op('sleeping')}>
            <line x1="83" y1="108" x2="99" y2="108" stroke="#C5B6FF" strokeWidth="4.2" strokeLinecap="round" />
            <line x1="121" y1="108" x2="137" y2="108" stroke="#C5B6FF" strokeWidth="4.2" strokeLinecap="round" />
          </g>
          <g id="mouth_sleeping" opacity={op('sleeping')}>
            <line x1="105" y1="122" x2="115" y2="122" stroke="#C5B6FF" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <g id="details_sleeping" opacity={op('sleeping')} fill="#7D62D6" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="700">
            <text x="162" y="72" fontSize="13" opacity="0.75">Z</text>
            <text x="173" y="58" fontSize="16" opacity="0.85">Z</text>
            <text x="186" y="42" fontSize="19" opacity="0.95">Z</text>
          </g>

          {/* 05 Waking Up */}
          <g id="eyes_waking_up" opacity={op('waking_up')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="108" rx="7.5" ry="3.2" fill="#FFC933" />
            <ellipse cx="129" cy="108" rx="7.5" ry="3.2" fill="#FFC933" />
            <path d="M 82 105 Q 91 103 100 105" fill="none" stroke="#B6A6F5" strokeWidth="2" strokeLinecap="round" />
            <path d="M 120 105 Q 129 103 138 105" fill="none" stroke="#B6A6F5" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g id="mouth_waking_up" opacity={op('waking_up')}>
            <path d="M 105 122 Q 110 125 115 122" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          </g>
          <g id="details_waking_up" opacity={op('waking_up')}>
            <path d="M 46 54 L 48 60 L 54 62 L 48 64 L 46 70 L 44 64 L 38 62 L 44 60 Z" fill="#FFC933" opacity="0.9" />
          </g>

          {/* 06 Talking */}
          <g id="eyes_talking" opacity={op('talking')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="105" rx="6.5" ry="7.2" fill="#FFC933" />
            <ellipse cx="129" cy="105" rx="6.5" ry="7.2" fill="#FFC933" />
          </g>
          <g id="mouth_talking" opacity={op('talking')}>
            <path d="M 101 118 L 119 118 Q 119 130 110 130 Q 101 130 101 118 Z" fill="#FFFFFF" />
            <ellipse cx="110" cy="127" rx="4.5" ry="2.2" fill="#FF9B91" />
          </g>
          <g id="details_talking" opacity={op('talking')} fill="none" stroke="#8C59FF" strokeWidth="2.5" strokeLinecap="round">
            <path d="M 178 82 Q 184 88 178 94" />
            <path d="M 185 77 Q 194 88 185 99" />
          </g>

          {/* 07 Excited */}
          <g id="eyes_excited" opacity={op('excited')} filter="url(#mimi-eye-glow)">
            <path d="M 91 96 L 94 103 L 101 105 L 94 107 L 91 114 L 88 107 L 81 105 L 88 103 Z" fill="#FFD84D" />
            <path d="M 129 96 L 132 103 L 139 105 L 132 107 L 129 114 L 126 107 L 119 105 L 126 103 Z" fill="#FFD84D" />
          </g>
          <g id="mouth_excited" opacity={op('excited')}>
            <path d="M 99 118 L 121 118 Q 121 132 110 132 Q 99 132 99 118 Z" fill="#FFFFFF" />
            <ellipse cx="110" cy="128" rx="5.5" ry="2.5" fill="#FF9B91" />
          </g>
          <g id="details_excited" opacity={op('excited')} fill="#FFC933">
            <path d="M 46 52 L 48.5 58.5 L 55 61 L 48.5 63.5 L 46 70 L 43.5 63.5 L 37 61 L 43.5 58.5 Z" />
            <path d="M 176 48 L 178 53 L 183 55 L 178 57 L 176 62 L 174 57 L 169 55 L 174 53 Z" />
            <circle cx="182" cy="76" r="3" />
            <circle cx="38" cy="80" r="2.5" />
          </g>

          {/* 08 Caring */}
          <g id="eyes_caring" opacity={op('caring')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="107" rx="6.2" ry="6.8" fill="#FFC933" />
            <ellipse cx="129" cy="107" rx="6.2" ry="6.8" fill="#FFC933" />
            <path d="M 83 97 Q 91 93 99 97" fill="none" stroke="#FFD84D" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
            <path d="M 121 97 Q 129 93 137 97" fill="none" stroke="#FFD84D" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
          </g>
          <g id="mouth_caring" opacity={op('caring')}>
            <path d="M 103 121 Q 110 126 117 121" fill="none" stroke="#FFFFFF" strokeWidth="3.3" strokeLinecap="round" />
          </g>
          <g id="details_caring" opacity={op('caring')}>
            <ellipse cx="78" cy="117" rx="6.5" ry="3.8" fill="#FF9B91" opacity="0.5" />
            <ellipse cx="142" cy="117" rx="6.5" ry="3.8" fill="#FF9B91" opacity="0.5" />
            <path
              d="M 176 62 C 176 57 170 55 167 59 C 164 55 158 57 158 62 C 158 68 167 74 167 74 C 167 74 176 68 176 62 Z"
              fill="#FF9B91"
            />
          </g>

          {/* 09 Concerned */}
          <g id="eyes_concerned" opacity={op('concerned')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="109" rx="6" ry="6.5" fill="#FFC933" />
            <ellipse cx="129" cy="109" rx="6" ry="6.5" fill="#FFC933" />
            <path d="M 82 99 L 97 95" fill="none" stroke="#FFD84D" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 138 99 L 123 95" fill="none" stroke="#FFD84D" strokeWidth="2.8" strokeLinecap="round" />
          </g>
          <g id="mouth_concerned" opacity={op('concerned')}>
            <path d="M 102 124 Q 110 119 118 124" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <g id="details_concerned" opacity={op('concerned')}>
            <path
              d="M 173 60 C 173 60 179 68 179 72 C 179 75.3 176.3 78 173 78 C 169.7 78 167 75.3 167 72 C 167 68 173 60 173 60 Z"
              fill="#A6D8FF"
              opacity="0.9"
            />
          </g>

          {/* 10 Strict */}
          <g id="eyes_strict" opacity={op('strict')} filter="url(#mimi-eye-glow)">
            <ellipse cx="91" cy="108" rx="6.2" ry="5.4" fill="#FFC933" />
            <ellipse cx="129" cy="108" rx="6.2" ry="5.4" fill="#FFC933" />
            <path d="M 81 96 L 99 101" fill="none" stroke="#FFD84D" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M 139 96 L 121 101" fill="none" stroke="#FFD84D" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <g id="mouth_strict" opacity={op('strict')}>
            <line x1="102" y1="123" x2="118" y2="123" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
          </g>
          <g id="details_strict" opacity={op('strict')}>
            <circle cx="176" cy="58" r="10" fill="#EA580C" opacity="0.92" />
            <path d="M 176 53 L 176 59" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="176" cy="63" r="1.4" fill="#FFFFFF" />
          </g>
        </g>
      </svg>
    </div>
  );
};
