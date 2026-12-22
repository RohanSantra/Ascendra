import { useId } from "react";

// The illustration is decorative; keep all product information in real HTML.
export function AscentIllustration({ className }) {
  const id = useId();
  const ref = (name) => `url(#${id}-${name})`;
  return (
    <svg
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 640 480"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop stopColor="#f5d4b1" className="dark:stop-[#273d4b]" />
          <stop offset=".48" stopColor="#fff1d0" />
          <stop offset="1" stopColor="#eeb480" />
        </linearGradient>
        <linearGradient id={`${id}-peak`} x1=".1" y1=".9" x2=".9" y2=".1">
          <stop stopColor="#eeb084" />
          <stop offset="1" stopColor="#c56839" />
        </linearGradient>
        <linearGradient id={`${id}-valley`} x2=".15" y2="1">
          <stop stopColor="#4a8882" />
          <stop offset="1" stopColor="#abc5ab" />
        </linearGradient>
        <linearGradient id={`${id}-ridge`} x2=".2" y2="1">
          <stop stopColor="#255958" />
          <stop offset="1" stopColor="#113c40" />
        </linearGradient>
        <path
          id={`${id}-pine`}
          d="M0 0 -5 22 -2 20 -10 36 -5 33 -14 52 -8 48 -18 68 -10 64 -21 83 -12 80 -25 100 -2 94 -2 108 2 108 2 94 22 102 12 83 19 86 9 65 16 68 7 48 14 53 5 32 10 36 3 19 5 21Z"
        />
        <filter id={`${id}-paper`} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".68"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      <rect width="640" height="480" fill={ref("sky")} />
      <g fill="none" stroke="#fff5d9">
        <circle cx="396" cy="143" r="112" opacity=".7" />
        <circle cx="396" cy="143" r="129" opacity=".5" />
        <circle cx="396" cy="143" r="148" opacity=".32" />
      </g>
      <circle cx="396" cy="143" r="94" fill="#fff9df" />
      <path
        fill="#fff4d8"
        opacity=".8"
        d="M0 88h45c14 0 20-11 31-11h19c11 0 16 8 25 8h33c8 0 11 4 19 4l67 3H0Zm640 21h-31c-12 0-18-8-28-8h-21c-10 0-15 9-32 9h-17l-40 4h169ZM26 163h78c12 0 16-5 27-5h14c13 0 17 6 34 6l81 3H26Z"
      />
      <g fill="none" stroke="#6e4e3b" strokeLinecap="round" strokeWidth="2.5">
        <path d="M130 110q10-2 17 5 3-9 14-13M171 83q8 0 12 4 3-6 11-8M204 99q6-1 10 4 2-6 8-7" />
      </g>
      {/* A succession of ridgelines in the late afternoon light. */}
      <path
        fill="#edbf92"
        d="M0 176 43 146 61 153 96 185l12-1 32 20 41-26 18-5 24-24 32 16 26 5 38 33 106-21 56-37 19 8 45-26 58 28 37-11V480H0Z"
      />
      <path
        fill="#e39866"
        d="M0 180 50 207l19 4 38 30 41-40 37-12 15-15 16 8 15 2 21 17 35 11 65-9 88-16 47-21 24-17 60 41 43-14 26 8v273H0Z"
      />
      <path
        fill={ref("peak")}
        d="M49 324 192 243l31-12 30-25 14-3 32-38 10-2 31-26 24-11 36-37 30 32 24 8 48 52 53 36 85 44V480H0Z"
      />
      <path
        fill="#ab5c42"
        d="m400 89 30 32 24 8 48 52 53 36 85 44v34l-162-41-46-32-17-28 8 28-28-40 14 10-16-46 12 6-13-27Z"
      />
      <path
        fill="#ffdca8"
        d="m400 89-11 34-14 11-8 23-24 18 6-14-34 22 13-21-29 18 15-21 26-22 24-11Zm-68 101-37 44-12 6 15-25Zm38-12-10 31-63 47 45-47 7 1Z"
      />
      <path
        fill="#fff1ce"
        d="m400 89 30 32 24 8 26 28-25-13-12 1-23-18 4 14-19-21-5 12-3-17-26 25-4-3-30 16 8-15 19-12Z"
      />
      <path
        fill="#834937"
        opacity=".42"
        d="m413 144 27 26-1-10 34 40-21-10 15 25-35-27Zm62 38 26 25 19 34-17-13-6-15-6 1Z"
      />
      <path
        fill="#efd09f"
        d="m0 233 84 38 73 12 39-9 52-3 30-13 45 10 59-16 45 13 97-22 116 8v126H0Z"
      />
      <path
        fill={ref("valley")}
        d="M0 196 52 221l22 1 46 31 40 10 62 31 45 8 38 16 74-46 39-10 48-32 22-4 81-54 11-1 60-39v348H0Z"
      />
      <path
        fill="#46716a"
        d="M640 186 608 203l-42 9-31 29-26 7-51 28-25 1-36 23-46 10-51 25-56 16-73 53h469Z"
      />
      <path
        fill="#ebd09f"
        d="M281 317c-23 16-53 11-61 28-7 17 97 11 63 21-42 12-163 21-164 71h175c-73-79 73-56 25-76-27-11-103-10-84-19 10-5 47-17 46-25Z"
      />
      <path
        fill="#346361"
        d="M0 224 27 256l52 11 56 44 42 11 28 19 40 11 28 23-13 105H0Z"
      />
      <g fill="#346361">
        {[
          [9, 121, 1.4],
          [43, 191, 0.8],
          [61, 206, 0.7],
          [85, 239, 0.5],
          [106, 234, 0.7],
          [148, 276, 0.5],
          [174, 300, 0.38],
          [189, 293, 0.5]
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={`#${id}-pine`}
            transform={`translate(${x} ${y}) scale(${s})`}
          />
        ))}
      </g>
      <path
        fill={ref("ridge")}
        d="M640 238 550 293l-40 31-74 12-35 11-25 29-59 10-55 33-83 36-179-27v52h640Z"
      />
      <g fill="#255958">
        {[
          [631, 139, 1.18],
          [598, 200, 0.92],
          [574, 196, 0.98],
          [548, 242, 0.66],
          [532, 264, 0.58],
          [517, 243, 0.85],
          [496, 270, 0.56],
          [477, 287, 0.5],
          [453, 312, 0.26]
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={`#${id}-pine`}
            transform={`translate(${x} ${y}) scale(${s})`}
          />
        ))}
      </g>
      <path
        fill="#efd1a0"
        d="M420 341c42 1 114 8 109 20-5 13-139 2-151 22-14 23 231 26 103 97H376c194-70-45-72-15-101 22-22 147-11 158-20 4-5-59-16-99-18Z"
      />
      <path
        fill="#14383b"
        d="m0 273 45 31 26-2 60 37 41 50 77 26 102 65H0ZM640 326l-34 6-18 23-41 20-32 10 51 40-49 55h123Z"
      />
      <g fill="#14383b">
        {[
          [34, 160, 1.54],
          [66, 212, 1.12],
          [93, 193, 1.52],
          [124, 256, 0.96],
          [153, 305, 0.78],
          [576, 280, 0.95],
          [608, 202, 1.57],
          [636, 230, 1.2]
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={`#${id}-pine`}
            transform={`translate(${x} ${y}) scale(${s})`}
          />
        ))}
      </g>
      {/* Walker, trekking pole, and the light on the ridge. */}
      <g transform="translate(424 341)">
        <path
          fill="#15383b"
          d="M-6-34h14l-2 17 5 15-7 1-6-16-6 17h-9l5-4 3-14Z"
        />
        <path
          fill="#e7692e"
          d="m-7-58 7-3 10 5 3 17-4 9-17-3-1-10-8 6-3-3 8-12Z"
        />
        <path fill="#ffb047" d="m-12-52 5-6 6 1-7 13-8 7-4-3Z" />
        <path fill="#173e41" d="m-8-68 12-1 1 8-3 4-7-2-3-4Z" />
        <path fill="#cc491e" d="m-12-67 4-2 2-4h8l4 6Z" />
        <rect
          x="-2"
          y="-56"
          width="16"
          height="23"
          rx="5"
          fill="#1a4243"
          transform="rotate(-9)"
        />
        <path d="m4-47 11-2m-10 6 11-2" stroke="#658579" strokeWidth="2" />
        <path d="m-19-43-8 45" stroke="#1c4241" strokeWidth="2" />
        <path fill="#f8d799" d="m-50 7 24-10 24 2 31 4-42 1Z" />
      </g>
      <rect
        width="640"
        height="480"
        filter={ref("paper")}
        opacity=".12"
        style={{ mixBlendMode: "multiply" }}
      />
    </svg>
  );
}
