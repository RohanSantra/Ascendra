import { forwardRef } from "react";
// Keep one import surface for the branded icon set and the remaining Lucide glyphs.
// eslint-disable-next-line react-refresh/only-export-components
export * from "lucide-react";

/** Ascendra's interface glyphs. Brand marks deliberately remain outside this set. */
function icon(name, outline, shade = "") {
  const Component = forwardRef(function InterfaceIcon(
    {
      size = 24,
      color = "currentColor",
      strokeWidth = 1.65,
      absoluteStrokeWidth = false,
      className = "",
      title,
      children,
      ...props
    },
    ref
  ) {
    const labelled = title || props["aria-label"] || props["aria-labelledby"];
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke={color}
        strokeWidth={
          absoluteStrokeWidth
            ? (Number(strokeWidth) * 24) / Number(size || 24)
            : strokeWidth
        }
        strokeLinecap="round"
        strokeLinejoin="round"
        color={color}
        focusable="false"
        aria-hidden={labelled ? undefined : true}
        role={labelled ? "img" : undefined}
        className={`ascendra-icon ${className}`.trim()}
        data-icon={name}
        {...props}
      >
        {title && <title>{title}</title>}
        {shade && (
          <path d={shade} fill="currentColor" stroke="none" opacity="0.15" />
        )}
        <path d={outline} />
        {children}
      </svg>
    );
  });
  Component.displayName = `Ascendra${name}`;
  return Component;
}

// Navigation and learning: softly filled surfaces with crisp foreground details.
export const LayoutDashboard = icon(
  "LayoutDashboard",
  "M3 4.5A1.5 1.5 0 0 1 4.5 3H10v8H3V4.5ZM14 3h5.5A1.5 1.5 0 0 1 21 4.5V7h-7V3ZM3 15h7v6H4.5A1.5 1.5 0 0 1 3 19.5V15ZM14 11h7v8.5a1.5 1.5 0 0 1-1.5 1.5H14V11Z",
  "M3 3h7v8H3ZM14 11h7v10h-7Z"
);
export const Building2 = icon(
  "Building2",
  "M4 21V5l10-2v18M14 9h6v12M2 21h20M8 7h2M8 11h2M8 15h2M17 12v1M17 16v1M8 21v-2h2v2",
  "M4 5l10-2v18H4Z"
);
export const Building = icon(
  "Building",
  "M3 21V9l6-3v15M9 21V3h7v18M16 21V11h5v10M1 21h22M12 7h1M12 11h1M12 15h1M5 12v1M19 15v2",
  "M9 3h7v18H9Z"
);
export const OrganizationCard = icon(
  "OrganizationCard",
  "M3 6h18v14H3V6ZM7 6V3h6v3M6 17v-6l5-2v8M5 17h8M9 12v1M16 10h2M16 14h2",
  "M3 6h18v4H3ZM6 11l5-2v8H6Z"
);
export const BuildingPlus = icon(
  "BuildingPlus",
  "M3 21V5l10-2v18M7 8h2M7 12h2M7 16h2M2 21h13M18 11v8M14 15h8",
  "M3 5l10-2v18H3Z"
);
export const ApplicationStack = icon(
  "ApplicationStack",
  "M6 7V3h11l4 4v12h-4M17 3v4h4M3 7h10l4 4v10H3V7ZM13 7v4h4M6 15h4M6 18h7",
  "M3 7h10l4 4v10H3Z"
);
export const MembershipCard = icon(
  "MembershipCard",
  "M3 5h18v14H3V5ZM3 9h18M7 14a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM6 19v-1c0-2 6-2 6 0v1M15 13h3M15 16h2",
  "M3 5h18v4H3ZM7 14a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z"
);
export const ApprovalStamp = icon(
  "ApprovalStamp",
  "M8 4a4 4 0 0 1 8 0v3l-2 4v2h4l3 4H3l3-4h4v-2L8 7V4ZM5 21h14M10 4l1.5 1.5L14 3",
  "M8 4a4 4 0 0 1 8 0v3l-2 4v2h-4v-2L8 7ZM6 13h12l3 4H3Z"
);
export const BookOpen = icon(
  "BookOpen",
  "M12 6C9 3 5 3 2.5 4v15c3-1 6-1 9.5 2 3.5-3 6.5-3 9.5-2V4C19 3 15 3 12 6ZM12 6v15M6 8l3 1M6 12l3 1M16 8l2-1M16 12l2-1",
  "M2.5 4C5 3 9 3 12 6v15c-3.5-3-6.5-3-9.5-2Z"
);
export const LearningPath = icon(
  "LearningPath",
  "M3 4h7v7H3V4ZM14 14h7v7h-7v-7ZM14 5h3a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h3M6 7h1M17 17l1 1 2-2",
  "M3 4h7v7H3ZM14 14h7v7h-7Z"
);
export const GraduationCap = icon(
  "GraduationCap",
  "m2 8 10-5 10 5-10 5L2 8ZM6 10v7c3 3 9 3 12 0v-7M22 8v7M20 18h4",
  "m2 8 10-5 10 5-10 5L2 8ZM6 10v7c3 3 9 3 12 0v-7Z"
);
export const FolderOpen = icon(
  "FolderOpen",
  "M3 18V5h6l2 3h10v3M3 11h19l-3 10H5L3 11ZM7 8V3h9v5M10 6h3",
  "M3 11h19l-3 10H5ZM7 3h9v5H7Z"
);
export const FileText = icon(
  "FileText",
  "M5 3h9l5 5v13H5V3ZM14 3v5h5M8 12h8M8 16h8M8 19h4",
  "M5 3h9v5h5v13H5Z"
);
export const FileCheck = icon(
  "FileCheck",
  "M5 21H3V3h10l5 5v3M13 3v5h5M7 7h3M7 11h3M11 17l3 3 7-8M7 21h1",
  "M3 3h10l5 5v3l-7 10H3Z"
);
export const FileCheck2 = icon(
  "FileCheck2",
  "M4 3h11l4 4v14H4V3ZM15 3v4h4M8 13l2.5 2.5L16 10M8 18h7",
  "M4 3h11l4 4v14H4Z"
);
export const FileSearch = icon(
  "FileSearch",
  "M10 21H4V3h10l4 4v3M14 3v4h4M8 7h2M8 11h2M12 16a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM19 19l3 3",
  "M4 3h10l4 4v5l-6 9H4Z"
);
export const FileEdit = icon(
  "FileEdit",
  "M10 21H4V3h11l4 4v4M15 3v4h4M8 8h3M8 12h3M12 17l7-7 3 3-7 7-4 1 1-4Z",
  "M4 3h11l4 4v4l-9 10H4Z"
);
export const ClipboardList = icon(
  "ClipboardList",
  "M8 5H4v16h16V5h-4M8 3h8v4H8V3ZM8 11h1M12 11h4M8 15h1M12 15h4M8 18h1M12 18h4",
  "M4 5h16v16H4ZM8 3h8v4H8Z"
);
export const ClipboardCheck = icon(
  "ClipboardCheck",
  "M7 5H4v16h16V5h-3M8 3h8v4H8V3ZM8 14l3 3 6-7",
  "M4 5h16v16H4Z"
);
export const ListChecks = icon(
  "ListChecks",
  "M3 5l1.5 1.5L7 3M3 12l1.5 1.5L7 10M3 19l1.5 1.5L7 17M11 5h10M11 12h10M11 19h10",
  "M10 3h12v4H10ZM10 10h12v4H10ZM10 17h12v4H10Z"
);
export const CalendarCheck = icon(
  "CalendarCheck",
  "M3 5h18v16H3V5ZM7 3v4M17 3v4M3 10h18M8 15l3 3 5-5",
  "M3 5h18v5H3ZM3 10h18v11H3Z"
);
export const CalendarDays = icon(
  "CalendarDays",
  "M3 5h18v16H3V5ZM7 3v4M17 3v4M3 10h18M7 14h1M12 14h1M17 14h1M7 18h1M12 18h1",
  "M3 5h18v5H3Z"
);

// People, matching and competency glyphs.
export const UserRound = icon(
  "UserRound",
  "M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM4 21v-3a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3M8 21v-3M16 21v-3",
  "M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM4 18a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3H4Z"
);
export const UsersRound = icon(
  "UsersRound",
  "M9 6a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM5 20v-3a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3M3 7a2 2 0 0 0 0 4M21 7a2 2 0 0 1 0 4M2 20v-4a3 3 0 0 1 2-3M22 20v-4a3 3 0 0 0-2-3",
  "M5 17a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3H5Z"
);
export const Users = icon(
  "Users",
  "M5 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM2 21v-4a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v4M16 4a3 3 0 0 1 0 6M17 13a4 4 0 0 1 5 4v4",
  "M2 17a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v4H2Z"
);
export const UserRoundPlus = icon(
  "UserRoundPlus",
  "M5 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 21v-3a5 5 0 0 1 5-5h4M18 12v8M14 16h8",
  "M5 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 18a5 5 0 0 1 5-5h4v8H2Z"
);
export const UserCheck = icon(
  "UserCheck",
  "M5 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 21v-3a5 5 0 0 1 5-5h3M14 17l3 3 5-7",
  "M5 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 18a5 5 0 0 1 5-5h3v8H2Z"
);
export const GitCompareArrows = icon(
  "GitCompareArrows",
  "M3 6h4c5 0 5 12 10 12h4M18 15l3 3-3 3M3 18h4c5 0 5-12 10-12h4M18 3l3 3-3 3",
  "M2 3h6v6H2ZM16 15h6v6h-6Z"
);
export const Target = icon(
  "Target",
  "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8M16 3h5v5M10 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z",
  "M12 3a9 9 0 1 0 9 9h-9V3Z"
);
export const Lightbulb = icon(
  "Lightbulb",
  "M8 17v-2c-6-5-3-12 4-12s10 7 4 12v2M8 17h8M9 20h6M11 23h2M13 7l-4 5h6l-3 4",
  "M8 17v-2c-6-5-3-12 4-12s10 7 4 12v2Z"
);
export const Network = icon(
  "Network",
  "M9 9h6v6H9V9ZM3 3h4v4H3V3ZM17 3h4v4h-4V3ZM3 17h4v4H3v-4ZM17 17h4v4h-4v-4ZM7 7l2 2M15 9l2-2M7 17l2-2M15 15l2 2",
  "M9 9h6v6H9ZM3 3h4v4H3ZM17 17h4v4h-4Z"
);
export const Workflow = icon(
  "Workflow",
  "M8 2h8v5H8V2ZM3 17h6v5H3v-5ZM15 17h6v5h-6v-5ZM12 7v5M6 17v-5h12v5",
  "M8 2h8v5H8ZM3 17h6v5H3ZM15 17h6v5h-6Z"
);
export const Layers3 = icon(
  "Layers3",
  "m2 7 10-5 10 5-10 5L2 7ZM3 12l9 5 9-5M3 17l9 5 9-5",
  "m2 7 10-5 10 5-10 5Z"
);
export const BadgeCheck = icon(
  "BadgeCheck",
  "m12 2 3 2 4 1 1 4 2 3-2 3-1 4-4 1-3 2-3-2-4-1-1-4-2-3 2-3 1-4 4-1 3-2ZM8 12l3 3 5-6",
  "m12 2 3 2 4 1 1 4 2 3-2 3-1 4-4 1-3 2-3-2-4-1-1-4-2-3 2-3 1-4 4-1Z"
);

// Reporting, communication, appearance and security.
export const ChartNoAxesCombined = icon(
  "ChartNoAxesCombined",
  "M3 21V11h4v10M10 21V7h4v14M17 21V3h4v18M2 21h20",
  "M3 11h4v10H3ZM17 3h4v18h-4Z"
);
export const LineChart = icon(
  "LineChart",
  "M3 3v18h18M6 15l4-6 5 3 6-8M17 4h4v4",
  "M6 21v-6l4-6 5 3 6-8v17Z"
);
export const TrendingUp = icon(
  "TrendingUp",
  "M3 18h4v-5h5V8h8M16 4l4 4-4 4M3 22h18",
  "M3 22v-4h4v-5h5V8h8v14Z"
);
export const Bell = icon(
  "Bell",
  "M5 11a7 7 0 0 1 14 0v4l2 3H3l2-3v-4ZM9 21h6M12 2v2",
  "M5 11a7 7 0 0 1 14 0v4l2 3H3l2-3Z"
);
export const BellOff = icon(
  "BellOff",
  "M9 4a7 7 0 0 1 10 7v3M5 8v7l-2 3h14M9 21h6M3 3l18 18",
  "M5 8v7l-2 3h14Z"
);
export const Mail = icon(
  "Mail",
  "M3 5h18v14H3V5ZM3 6l9 8 9-8M3 19l6-6M21 19l-6-6",
  "M3 5h18l-9 9Z"
);
export const MailCheck = icon(
  "MailCheck",
  "M10 19H3V5h18v6M3 6l9 8 9-8M14 18l3 3 5-7",
  "M3 5h18l-9 9Z"
);
export const Megaphone = icon(
  "Megaphone",
  "M3 9h6l11-5v16L9 15H3V9ZM9 9v6M5 15l2 6h4l-2-6M23 9v6",
  "M9 9l11-5v16L9 15Z"
);
export const MessageSquareText = icon(
  "MessageSquareText",
  "M3 3h18v14H9l-6 5V3ZM7 8h10M7 12h7",
  "M3 3h18v14H9l-6 5Z"
);
export const ShieldCheck = icon(
  "ShieldCheck",
  "m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6l9-4ZM8 12l3 3 5-6",
  "m12 2 9 4v6c0 5-5 8-9 10V2Z"
);
export const ShieldAlert = icon(
  "ShieldAlert",
  "m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6l9-4ZM12 7v6M12 17h.01",
  "m12 2 9 4v6c0 5-5 8-9 10V2Z"
);
export const LockKeyhole = icon(
  "LockKeyhole",
  "M4 10h16v12H4V10ZM7 10V7a5 5 0 0 1 10 0v3M12 14v4M10.5 14a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0Z",
  "M4 10h16v12H4Z"
);
export const KeyRound = icon(
  "KeyRound",
  "M3 8a5 5 0 1 0 10 0A5 5 0 0 0 3 8ZM12 12l9 9M17 17l3-3M20 20l3-3M6 7h.01",
  "M3 8a5 5 0 1 0 10 0A5 5 0 0 0 3 8Z"
);
export const Settings2 = icon(
  "Settings2",
  "m12 2 3 3h4v4l3 3-3 3v4h-4l-3 3-3-3H5v-4l-3-3 3-3V5h4l3-3ZM8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z",
  "m12 2 3 3h4v4l3 3-3 3v4h-4l-3 3-3-3H5v-4l-3-3 3-3V5h4Z"
);
export const SlidersHorizontal = icon(
  "SlidersHorizontal",
  "M3 5h7M15 5h6M3 12h12M20 12h1M3 19h2M10 19h11M10 3h5v4h-5V3ZM15 10h5v4h-5v-4ZM5 17h5v4H5v-4Z",
  "M10 3h5v4h-5ZM15 10h5v4h-5ZM5 17h5v4H5Z"
);
export const Sun = icon(
  "Sun",
  "M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0ZM12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5M18.5 5.5 20 4",
  "M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0Z"
);
export const Moon = icon(
  "Moon",
  "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 3v4M15 5h4",
  "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"
);
export const Monitor = icon(
  "Monitor",
  "M3 3h18v14H3V3ZM3 13h18M12 17v4M8 21h8M7 6h4",
  "M3 3h18v10H3Z"
);
export const Compass = icon(
  "Compass",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM8 16l2-6 6-2-2 6-6 2Z",
  "m8 16 2-6 6-2-2 6Z"
);
export const Globe2 = icon(
  "Globe2",
  "M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0ZM12 2c-6 5-6 15 0 20 6-5 6-15 0-20ZM3 8h18M3 16h18",
  "M2 12a10 10 0 0 0 10 10V2A10 10 0 0 0 2 12Z"
);
export const MapPin = icon(
  "MapPin",
  "M4 9a8 8 0 0 1 16 0c0 6-8 13-8 13S4 15 4 9ZM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z",
  "M4 9a8 8 0 0 1 16 0c0 6-8 13-8 13S4 15 4 9Z"
);
export const Phone = icon(
  "Phone",
  "m5 2 5 5-3 3c1 4 3 6 7 7l3-3 5 5-3 3C9 22 2 15 2 5l3-3Z",
  "m5 2 5 5-3 3-5-5ZM14 17l3-3 5 5-3 3Z"
);
export const Save = icon(
  "Save",
  "M3 3h15l3 3v15H3V3ZM7 3v6h9V3M7 21v-8h10v8M13 5v2",
  "M7 13h10v8H7ZM7 3h9v6H7Z"
);
export const Search = icon(
  "Search",
  "M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0ZM15 15l6 6M6 9a4 4 0 0 1 3-3",
  "M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0Z"
);
export const Eye = icon(
  "Eye",
  "M2 12C7 3 17 3 22 12c-5 9-15 9-20 0ZM9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z",
  "M2 12C7 3 17 3 22 12c-5 9-15 9-20 0Z"
);
export const EyeOff = icon(
  "EyeOff",
  "M3 3l18 18M9 6c5-2 10 1 13 6l-3 4M15 18c-5 2-10-1-13-6l3-4M9 9a4 4 0 0 0 6 6",
  "M2 12l3-4 10 10c-5 2-10-1-13-6Z"
);

// Status and small action glyphs keep familiar directional cues.
export const Check = icon("Check", "m4 12 5 5L20 6");
export const CheckCheck = icon("CheckCheck", "m2 12 4 4L16 5M10 15l3 3L23 8");
export const CheckCircle2 = icon(
  "CheckCircle2",
  "M21 12a9 9 0 1 1-6-8M8 11l4 4 9-10",
  "M21 12a9 9 0 1 1-6-8l-3 11Z"
);
export const Info = icon(
  "Info",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM12 11v6M12 7h.01",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Z"
);
export const AlertCircle = icon(
  "AlertCircle",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM12 6v7M12 17h.01",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Z"
);
export const AlertTriangle = icon(
  "AlertTriangle",
  "m12 2 10 19H2L12 2ZM12 9v5M12 18h.01",
  "m12 2 10 19H2Z"
);
export const CircleHelp = icon(
  "CircleHelp",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM9 8a3 3 0 1 1 5 3c-2 1-2 2-2 3M12 18h.01",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Z"
);
export const Clock3 = icon(
  "Clock3",
  "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM12 6v6l4 2",
  "M12 3a9 9 0 0 1 9 9h-9Z"
);
export const History = icon(
  "History",
  "M3 9a9 9 0 1 1 0 6M3 3v6h6M12 7v5l4 3",
  "M12 3a9 9 0 0 1 9 9h-9Z"
);
export const ScrollText = icon(
  "ScrollText",
  "M6 3h14v14a4 4 0 0 1-4 4H6a3 3 0 0 1-3-3v-2h10v2a3 3 0 0 0 3 3M6 16V3a3 3 0 0 0-3 3v1h3M10 7h6M10 11h6",
  "M6 3h14v14a4 4 0 0 1-4 4 3 3 0 0 1-3-3v-2H6Z"
);
export const Sparkles = icon(
  "Sparkles",
  "m14 3 2.5 6.5L23 12l-6.5 2.5L14 21l-2.5-6.5L5 12l6.5-2.5L14 3ZM4 2v5M1.5 4.5h5M4 18v4M2 20h4",
  "m14 3 2.5 6.5L23 12l-6.5 2.5L14 21l-2.5-6.5L5 12l6.5-2.5Z"
);
export const Activity = icon(
  "Activity",
  "M2 12h5l3-8 4 16 3-8h5",
  "M2 12h5l3-8 4 16 3-8h5v10H2Z"
);
export const RefreshCw = icon(
  "RefreshCw",
  "M20 8a9 9 0 0 0-15-3L2 8M2 3v5h5M4 16a9 9 0 0 0 15 3l3-3M22 21v-5h-5"
);
export const LoaderCircle = icon(
  "LoaderCircle",
  "M12 3a9 9 0 1 1-9 9M3.5 8.5h.01M6 5.5h.01"
);
export const ArrowRight = icon("ArrowRight", "M3 12h17M14 5l7 7-7 7");
export const ArrowLeft = icon("ArrowLeft", "M21 12H4M10 5l-7 7 7 7");
export const ArrowDown = icon("ArrowDown", "M12 3v17M5 14l7 7 7-7");
export const ArrowUpRight = icon("ArrowUpRight", "M5 19 19 5M7 5h12v12");
export const ChevronDown = icon("ChevronDown", "m6 9 6 6 6-6");
export const ChevronRight = icon("ChevronRight", "m9 6 6 6-6 6");
export const ChevronLeft = icon("ChevronLeft", "m15 6-6 6 6 6");
export const X = icon("X", "m6 6 12 12M6 18 18 6");
export const Menu = icon("Menu", "M3 6h18M3 12h13M3 18h18");
export const LogIn = icon(
  "LogIn",
  "M13 3h8v18h-8M2 12h13M10 7l5 5-5 5",
  "M13 3h8v18h-8Z"
);
export const LogOut = icon(
  "LogOut",
  "M11 3H3v18h8M9 12h13M17 7l5 5-5 5",
  "M3 3h8v18H3Z"
);
export const PanelLeft = icon(
  "PanelLeft",
  "M2 4h20v16H2V4ZM8 4v16M5 8v3",
  "M2 4h6v16H2Z"
);
export const PanelLeftClose = icon(
  "PanelLeftClose",
  "M2 4h20v16H2V4ZM8 4v16M17 8l-4 4 4 4",
  "M2 4h6v16H2Z"
);
export const PanelLeftOpen = icon(
  "PanelLeftOpen",
  "M2 4h20v16H2V4ZM8 4v16M13 8l4 4-4 4",
  "M2 4h6v16H2Z"
);
