import { cn } from "@/lib/utils";

/** Custom SVG art (no stock photos, no fake logos). Palette: navy / trust-blue / emerald. */

export function OrbitRings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 600" fill="none" className={cn("pointer-events-none", className)} aria-hidden="true">
      <defs>
        <radialGradient id="og" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="var(--color-brand)" stopOpacity=".18" />
          <stop offset="1" stopColor="var(--color-brand)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ol" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--color-brand)" stopOpacity=".35" />
        </linearGradient>
      </defs>
      <circle cx="300" cy="300" r="290" fill="url(#og)" />
      {[130, 190, 250].map((r, i) => (
        <circle
          key={r}
          cx="300"
          cy="300"
          r={r}
          stroke="url(#ol)"
          strokeWidth="1.2"
          strokeDasharray={i === 1 ? "4 8" : i === 2 ? "1 10" : undefined}
          opacity={0.8 - i * 0.2}
        />
      ))}
      {[
        [300, 50, "var(--color-brand)"],
        [530, 380, "var(--color-brand)"],
        [90, 420, "var(--color-brand-muted)"],
        [470, 120, "var(--color-amber)"],
      ].map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x as number} cy={y as number} r="9" fill={c as string} opacity=".18" />
          <circle cx={x as number} cy={y as number} r="4" fill={c as string} />
        </g>
      ))}
    </svg>
  );
}

export function DocumentShield({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 260" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ds1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-2)" />
          <stop offset="1" stopColor="var(--color-brand)" />
        </linearGradient>
        <linearGradient id="ds2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-white)" />
          <stop offset="1" stopColor="var(--color-illo-wash)" />
        </linearGradient>
      </defs>
      <rect x="30" y="20" width="130" height="170" rx="14" fill="url(#ds2)" stroke="var(--color-illo-line-soft)" />
      {[50, 70, 90].map((y) => (
        <rect key={y} x="48" y={y} width={y === 50 ? 70 : 94} height="7" rx="3.5" fill="var(--color-illo-line)" />
      ))}
      <rect x="48" y="110" width="50" height="7" rx="3.5" fill="var(--color-illo-line)" />
      <path
        d="M142 112c0-4 3-7 7-7h26c4 0 7 3 7 7v45c0 22-16 38-33 46-17-8-33-24-33-46v-45c0-4 3-7 7-7h19Z"
        fill="url(#ds1)"
        transform="translate(-8 4)"
      />
      <path
        d="m141 155 14 14 28-31"
        stroke="var(--color-white)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(-8 4)"
      />
    </svg>
  );
}

export function EmptyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" fill="none" className={className} aria-hidden="true">
      <ellipse cx="80" cy="104" rx="52" ry="8" fill="var(--color-chart-grid)" opacity=".7" />
      <rect
        x="40"
        y="22"
        width="60"
        height="76"
        rx="9"
        fill="var(--color-white)"
        stroke="var(--color-illo-paper-line)"
        strokeWidth="1.5"
        transform="rotate(-6 70 60)"
      />
      <rect
        x="62"
        y="16"
        width="62"
        height="80"
        rx="9"
        fill="var(--color-white)"
        stroke="var(--color-illo-line)"
        strokeWidth="1.5"
      />
      {[34, 46, 58].map((y, i) => (
        <rect key={y} x="74" y={y} width={i === 0 ? 30 : 38} height="5" rx="2.5" fill="var(--color-illo-fill)" />
      ))}
      <circle cx="108" cy="82" r="15" fill="var(--color-brand-soft)" stroke="var(--color-brand)" strokeWidth="1.5" />
      <path
        d="m101 82 5 5 9-10"
        stroke="var(--color-brand)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NetworkArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 320" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="na" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand)" />
          <stop offset="1" stopColor="var(--color-brand)" />
        </linearGradient>
      </defs>
      {[
        [240, 160, 90, 70],
        [240, 160, 390, 90],
        [240, 160, 110, 250],
        [240, 160, 380, 250],
        [90, 70, 110, 250],
        [390, 90, 380, 250],
      ].map(([x1, y1, x2, y2], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="url(#na)"
          strokeOpacity=".45"
          strokeWidth="1.5"
          strokeDasharray="5 6"
        />
      ))}
      <circle cx="240" cy="160" r="42" fill="var(--color-ink-deep)" />
      <path
        d="m222 162 12 12 24-26"
        stroke="var(--color-white)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [90, 70, "Candidate"],
        [390, 90, "HR"],
        [110, 250, "Company"],
        [380, 250, "Reviewer"],
      ].map(([x, y, l]) => (
        <g key={l as string}>
          <circle
            cx={x as number}
            cy={y as number}
            r="30"
            fill="var(--color-white)"
            stroke="var(--color-illo-line)"
            strokeWidth="1.5"
          />
          <circle cx={x as number} cy={y as number} r="8" fill="var(--color-brand)" opacity=".9" />
          <text
            x={x as number}
            y={(y as number) + 50}
            textAnchor="middle"
            fontSize="12"
            fill="var(--color-chart-axis)"
            fontFamily="sans-serif"
          >
            {l as string}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Full-bleed decorative scene for dark hero surfaces: soft skyline of documents, shield and network. Purely decorative. */
export function SceneBackdrop({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 400"
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sb1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-vivid)" stopOpacity=".35" />
          <stop offset="1" stopColor="var(--color-info)" stopOpacity=".10" />
        </linearGradient>
        <radialGradient id="sb2" cx="80%" cy="30%" r="60%">
          <stop offset="0" stopColor="var(--color-brand-vivid)" stopOpacity=".30" />
          <stop offset="1" stopColor="var(--color-brand-vivid)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="400" fill="url(#sb2)" />
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx="930"
          cy="170"
          r={70 + i * 55}
          stroke="var(--color-brand-bright)"
          strokeOpacity={0.22 - i * 0.04}
        />
      ))}
      <g transform="translate(790 60) rotate(-8)">
        <rect
          width="150"
          height="196"
          rx="14"
          fill="url(#sb1)"
          stroke="var(--color-brand-bright)"
          strokeOpacity=".35"
        />
        {[34, 56, 78, 100].map((y, i) => (
          <rect
            key={y}
            x="20"
            y={y}
            width={i % 2 ? 80 : 110}
            height="8"
            rx="4"
            fill="var(--color-white)"
            fillOpacity=".25"
          />
        ))}
      </g>
      <g transform="translate(900 120) rotate(6)">
        <rect
          width="150"
          height="196"
          rx="14"
          fill="var(--color-ink)"
          fillOpacity=".55"
          stroke="var(--color-brand-bright)"
          strokeOpacity=".4"
        />
        {[34, 56, 78].map((y, i) => (
          <rect
            key={y}
            x="20"
            y={y}
            width={i === 1 ? 70 : 105}
            height="8"
            rx="4"
            fill="var(--color-white)"
            fillOpacity=".3"
          />
        ))}
        <path
          d="M75 120c0-4 3-7 7-7h26c4 0 7 3 7 7v28c0 14-12 25-27 31-15-6-27-17-27-31v-28c0-4 3-7 7-7h7Z"
          transform="translate(-14 4)"
          fill="var(--color-brand-vivid)"
        />
        <path
          d="m68 148 11 11 20-23"
          stroke="var(--color-white)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform="translate(-14 4)"
        />
      </g>
      {[
        [1040, 90],
        [1110, 230],
        [1000, 320],
        [780, 300],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="14" fill="var(--color-brand-bright)" fillOpacity=".16" />
          <circle cx={x} cy={y} r="5" fill="var(--color-brand-bright)" />
        </g>
      ))}
      <path
        d="M1040 90 L1110 230 L1000 320 L780 300"
        stroke="var(--color-brand-bright)"
        strokeOpacity=".3"
        strokeDasharray="4 7"
      />
    </svg>
  );
}
