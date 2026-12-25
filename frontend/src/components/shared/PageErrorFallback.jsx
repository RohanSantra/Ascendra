import { useId } from "react";

import { Button } from "@/components/ui/Button.jsx";
import { RefreshCw } from "@/components/ui/icons.jsx";

/**
 * Page-level error illustration.
 *
 * The Ascendra mark sits at the centre of a workspace that has lost one
 * of its connections: the left module is still linked, the right one has
 * dropped out. Every colour comes from the theme, so the artwork follows
 * light/dark mode and any future palette change.
 */
function PageErrorArtwork() {
  const id = useId();
  const sheenId = `${id}-sheen`;
  const shadowId = `${id}-shadow`;

  return (
    <div
      className="relative mx-auto flex w-full max-w-[440px] items-center justify-center"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 440 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative h-auto w-full overflow-visible"
      >
        <defs>
          <linearGradient
            id={sheenId}
            x1="154"
            y1="114"
            x2="286"
            y2="246"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" style={{ stopColor: "#fff", stopOpacity: 0.32 }} />
            <stop offset=".55" style={{ stopColor: "#fff", stopOpacity: 0 }} />
            <stop offset="1" style={{ stopColor: "#000", stopOpacity: 0.16 }} />
          </linearGradient>
          <radialGradient id={shadowId}>
            <stop
              offset="0"
              style={{
                stopColor: "var(--color-foreground)",
                stopOpacity: 0.26
              }}
            />
            <stop
              offset="1"
              style={{ stopColor: "var(--color-foreground)", stopOpacity: 0 }}
            />
          </radialGradient>
        </defs>

        {/* Orbit rings */}
        <circle
          cx="220"
          cy="180"
          r="150"
          className="stroke-foreground"
          strokeOpacity=".14"
          strokeDasharray="3 8"
        />
        <circle
          cx="220"
          cy="180"
          r="112"
          className="stroke-foreground"
          strokeOpacity=".09"
        />

        {/* Floating accents */}
        <circle
          cx="338"
          cy="74"
          r="4.5"
          className="fill-secondary"
          fillOpacity=".75"
        />
        <circle
          cx="92"
          cy="284"
          r="6"
          className="fill-primary"
          fillOpacity=".35"
        />
        <path
          d="M62 204Q63 210 69 211Q63 212 62 218Q61 212 55 211Q61 210 62 204Z"
          className="fill-primary"
          fillOpacity=".8"
        />

        {/* Left card: still connected */}
        <path
          d="M114 96C136 96 134 168 154 168"
          fill="none"
          className="stroke-primary"
          strokeOpacity=".6"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="1 7"
        />
        <circle cx="114" cy="96" r="3.5" className="fill-primary" />
        <rect
          x="10"
          y="64"
          width="104"
          height="64"
          rx="16"
          className="fill-card stroke-border"
          strokeWidth="1.5"
        />
        <rect
          x="24"
          y="82"
          width="28"
          height="28"
          rx="9"
          className="fill-primary"
          fillOpacity=".14"
        />
        <path
          d="M31 102V97M38 102V92M45 102V87"
          className="stroke-primary"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <rect
          x="62"
          y="85"
          width="38"
          height="6"
          rx="3"
          className="fill-muted-foreground"
          fillOpacity=".34"
        />
        <rect
          x="62"
          y="98"
          width="26"
          height="5"
          rx="2.5"
          className="fill-muted-foreground"
          fillOpacity=".18"
        />

        {/* Right card: connection lost */}
        <path
          d="M326 264C308 264 304 240 297 228"
          fill="none"
          className="stroke-muted-foreground"
          strokeOpacity=".5"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="1 7"
        />
        <circle
          cx="326"
          cy="264"
          r="3.5"
          className="fill-muted-foreground"
          fillOpacity=".5"
        />
        <circle
          cx="296"
          cy="226"
          r="4"
          className="fill-card stroke-destructive"
          strokeWidth="2"
        />
        <rect
          x="326"
          y="232"
          width="104"
          height="64"
          rx="16"
          className="fill-card stroke-border"
          strokeWidth="1.5"
        />
        <rect
          x="340"
          y="250"
          width="28"
          height="28"
          rx="9"
          fill="none"
          className="stroke-muted-foreground"
          strokeOpacity=".5"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <rect
          x="378"
          y="253"
          width="38"
          height="6"
          rx="3"
          className="fill-muted-foreground"
          fillOpacity=".2"
        />
        <rect
          x="378"
          y="266"
          width="26"
          height="5"
          rx="2.5"
          className="fill-muted-foreground"
          fillOpacity=".12"
        />

        {/* Brand tile */}
        <ellipse cx="220" cy="268" rx="68" ry="11" fill={`url(#${shadowId})`} />
        <rect
          x="154"
          y="114"
          width="132"
          height="132"
          rx="40"
          className="fill-primary"
        />
        <rect
          x="154"
          y="114"
          width="132"
          height="132"
          rx="40"
          fill={`url(#${sheenId})`}
        />
        <g
          transform="translate(154 114) scale(3.3)"
          className="fill-primary-foreground"
        >
          <path d="M19.2 8.2C18.5 16 13.5 22.5 8 33C12.6 30 16 30 19.2 33.2Z" />
          <path
            d="M20.8 8.2C21.5 16 26.5 22.5 32 33C27.4 30 24 30 20.8 33.2Z"
            fillOpacity=".58"
          />
          <path d="M20 2.6Q20.5 5.2 23 5.7Q20.5 6.2 20 8.8Q19.5 6.2 17 5.7Q19.5 5.2 20 2.6Z" />
        </g>

        {/* Alert badge */}
        <circle
          cx="286"
          cy="114"
          r="22"
          className="fill-card stroke-border"
          strokeWidth="1.5"
        />
        <circle
          cx="286"
          cy="114"
          r="15"
          className="fill-destructive"
          fillOpacity=".14"
        />
        <path
          d="M286 106.5V114.5"
          className="stroke-destructive"
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="286" cy="122" r="2.3" className="fill-destructive" />
      </svg>
    </div>
  );
}

/**
 * Full-page error fallback.
 *
 * Shown when a page cannot be rendered or loaded. Offers a reload action
 * and accepts optional secondary actions (for example a "Go home" link)
 * through `children`.
 *
 * @param {{ children?: import("react").ReactNode }} props
 */
export function PageErrorFallback({ children }) {
  return (
    <main className="bg-background relative isolate flex min-h-dvh w-full items-center justify-center overflow-hidden px-5 py-12 sm:px-8">
      {/* Backdrop: soft brand glows and a fading dot grid */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <div className="bg-primary/10 absolute -top-32 -left-32 size-[28rem] rounded-full blur-3xl" />
        <div className="bg-secondary/10 absolute -right-24 -bottom-40 size-[30rem] rounded-full blur-3xl" />
        <div className="text-foreground/10 absolute inset-0 [background-image:radial-gradient(currentColor_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)] [background-size:24px_24px]" />
      </div>

      <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
        {/* Message and actions */}
        <section
          role="alert"
          className="order-2 flex flex-col items-center text-center lg:order-1 lg:items-start lg:text-left"
        >
          <p className="border-border bg-card/80 text-muted-foreground mb-6 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-[0.14em] uppercase shadow-sm backdrop-blur-sm">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="bg-destructive/50 absolute inline-flex size-full rounded-full motion-safe:animate-ping" />
              <span className="bg-destructive relative inline-flex size-2 rounded-full" />
            </span>
            Page unavailable
          </p>

          <h1 className="text-foreground max-w-md text-4xl font-bold tracking-tight text-balance sm:text-5xl sm:leading-[1.1]">
            We couldn&apos;t load{" "}
            <span className="text-primary">this page.</span>
          </h1>

          <p className="text-muted-foreground mt-5 max-w-md text-base leading-7 text-pretty sm:text-lg">
            Something went wrong on our side while opening your workspace.
            Reloading usually fixes it. If it keeps happening, please contact
            support.
          </p>

          <div className="mt-8 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Button
              onClick={() => window.location.reload()}
              className="min-h-11 gap-2"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Reload page
            </Button>

            {children}
          </div>
        </section>

        {/* Illustration */}
        <section
          className="order-1 mx-auto w-full max-w-[320px] sm:max-w-[400px] lg:order-2 lg:max-w-[440px]"
          aria-hidden="true"
        >
          <PageErrorArtwork />
        </section>
      </div>
    </main>
  );
}
