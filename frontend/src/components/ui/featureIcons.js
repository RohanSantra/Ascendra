import {
  LayoutDashboard,
  Activity,
  ArrowUpRight,
  Globe2,
  Archive,
  Building,
  BuildingPlus,
  OrganizationCard,
  ApplicationStack,
  MembershipCard,
  ApprovalStamp,
  UserRound,
  UserRoundPlus,
  UserCheck,
  Users,
  UsersRound,
  GraduationCap,
  Settings2,
  LearningPath,
  BookOpen,
  FolderOpen,
  Target,
  Lightbulb,
  FileCheck,
  FileSearch,
  ClipboardList,
  ClipboardCheck,
  CalendarCheck,
  ListChecks,
  GitCompareArrows,
  History,
  ScrollText,
  SlidersHorizontal,
  TrendingUp,
  CheckCircle2,
  Check,
  MessageSquareText,
  Megaphone,
  Bell,
  BadgeCheck,
  ChartNoAxesCombined,
  KeyRound,
  Award,
  BellRing,
  BookMarked,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  ChartPie,
  FileBadge,
  FileText,
  FileEdit,
  Download,
  Eye,
  LifeBuoy,
  LibraryBig,
  ListTodo,
  Mail,
  MailPlus,
  CircleX,
  Copy,
  LogOut,
  Plus,
  Route,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserRoundCheck,
  UserRoundCog,
  Video,
  Workflow
} from "./icons.jsx";

const features = {
  "workspace overview": LayoutDashboard,
  overview: LayoutDashboard,
  "platform dashboard": Globe2,
  "platform overview": Globe2,
  "platform users": UsersRound,
  "platform audit logs": ScrollText,
  "platform settings": Settings2,
  organizations: Building,
  "discover organizations": Building,
  "organization profile": OrganizationCard,
  "organization applications": ApplicationStack,
  "organization application": BuildingPlus,
  "organization members": UsersRound,
  "organization member details": UserRoundCheck,
  "organization settings": Building,
  "apply for an organization": BuildingPlus,
  "my memberships": MembershipCard,
  "my journey": Route,
  journey: Route,
  approvals: ApprovalStamp,
  "membership requests": UserRoundPlus,
  "trainer approvals": UserCheck,
  "audit logs": ScrollText,
  "audit event details": FileSearch,
  "my profile": UserRound,
  profile: UserRound,
  "account settings": Settings2,
  "professional profile": FileBadge,
  "your professional profile": FileBadge,
  "my trainer profile": GraduationCap,
  "trainer profile": GraduationCap,
  "trainer dashboard": BriefcaseBusiness,
  "my learning": LearningPath,
  "your learning, all in one place": LearningPath,
  courses: BookOpen,
  "course management": BookMarked,
  "course catalogue": LibraryBig,
  "course catalog": LibraryBig,
  "course details": BookOpen,
  "course study": BookOpenCheck,
  "course materials": FolderOpen,
  "learning resources": FolderOpen,
  "document viewer": FileText,
  "video viewer": Video,
  "curriculum builder": Workflow,
  "curriculum preview": BookOpenCheck,
  competencies: Target,
  "competency catalogue": Target,
  skills: Lightbulb,
  "skill catalogue": Lightbulb,
  "my competency evidence": FileCheck,
  "competency evidence": FileCheck,
  "evidence review": FileCheck,
  "evidence verification": FileSearch,
  "training requirements": ClipboardList,
  "trainer requirements": ClipboardList,
  assignments: CalendarCheck,
  "my training assignments": ListTodo,
  "trainer assignments": CalendarCheck,
  "trainer matching": GitCompareArrows,
  "matching history": History,
  "matching configuration": SlidersHorizontal,
  enrollments: UsersRound,
  "enrollment records": UsersRound,
  assessments: ClipboardCheck,
  "assessment attempts": ListChecks,
  "attempt history": History,
  "attempt details": FileCheck,
  "take assessment": ClipboardCheck,
  "learning progress": TrendingUp,
  "my learning progress": TrendingUp,
  "learning insights": ChartPie,
  feedback: MessageSquareText,
  "feedback details": MessageSquareText,
  announcements: Megaphone,
  notifications: Bell,
  "account notifications": Bell,
  "notification preferences": BellRing,
  "notification delivery": BellRing,
  "notification operations": BellRing,
  invitations: MailPlus,
  calendar: CalendarDays,
  certificates: Award,
  "my certificates": Award,
  "certification management": Award,
  "certificate verification": BadgeCheck,
  reports: ChartNoAxesCombined,
  "support & reports": LifeBuoy,
  support: LifeBuoy,
  "learning activity": Activity,
  "question bank": BookMarked,
  questionnaires: ClipboardList,
  "privacy & security": ShieldCheck,
  "account security": ShieldCheck,
  "profile picture": UserRoundCog,
  "course schedule": CalendarClock,
  "course completion": CheckCircle2,
  "application status": ApplicationStack,
  "send invitation": MailPlus,
  "organization support": LifeBuoy,
  "change password": KeyRound
};

export function getFeatureIcon(title) {
  if (typeof title !== "string") return null;

  const normalizedTitle = title.trim().toLowerCase();
  const exactMatch = features[normalizedTitle];
  if (exactMatch) return exactMatch;

  // Dynamic page titles such as a course or member name still use the icon
  // assigned to their feature area without adding icon logic to each page.
  if (normalizedTitle.includes("attempt")) return ListChecks;
  if (normalizedTitle.includes("certificat")) return Award;
  if (normalizedTitle.includes("curriculum")) return Workflow;
  if (normalizedTitle.includes("course material")) return FolderOpen;
  if (normalizedTitle.includes("learning resource")) return FolderOpen;
  if (normalizedTitle.includes("video")) return Video;
  if (
    normalizedTitle.includes("document") ||
    normalizedTitle.includes("resume")
  )
    return FileText;
  if (normalizedTitle.includes("course")) return BookOpen;
  if (normalizedTitle.includes("assignment")) return CalendarClock;
  if (
    normalizedTitle.includes("calendar") ||
    normalizedTitle.includes("schedule")
  )
    return CalendarDays;
  if (normalizedTitle.includes("notification")) return Bell;
  if (normalizedTitle.includes("audit")) return ScrollText;
  if (normalizedTitle.includes("member")) return UserRoundCheck;
  if (normalizedTitle.includes("invitation")) return MailPlus;
  if (normalizedTitle.includes("application")) return ApplicationStack;
  if (
    normalizedTitle.includes("organization") ||
    normalizedTitle.includes("organisation")
  )
    return Building;
  if (normalizedTitle.includes("enroll")) return UsersRound;
  if (
    normalizedTitle.includes("assessment") ||
    normalizedTitle.includes("question")
  )
    return ClipboardCheck;
  if (normalizedTitle.includes("evidence")) return FileCheck;
  if (normalizedTitle.includes("competenc")) return Target;
  if (normalizedTitle.includes("skill")) return Lightbulb;
  if (normalizedTitle.includes("matching")) return GitCompareArrows;
  if (normalizedTitle.includes("trainer")) return GraduationCap;
  if (
    normalizedTitle.includes("trainee") ||
    normalizedTitle.includes("learner")
  )
    return UsersRound;
  if (
    normalizedTitle.includes("learning") ||
    normalizedTitle.includes("progress")
  )
    return LearningPath;
  if (normalizedTitle.includes("insight") || normalizedTitle.includes("report"))
    return ChartNoAxesCombined;
  if (
    normalizedTitle.includes("feedback") ||
    normalizedTitle.includes("review")
  )
    return MessageSquareText;
  if (normalizedTitle.includes("announcement")) return Megaphone;
  if (normalizedTitle.includes("support") || normalizedTitle.includes("help"))
    return LifeBuoy;
  if (normalizedTitle.includes("profile")) return UserRound;
  if (normalizedTitle.includes("setting")) return Settings2;
  if (
    normalizedTitle.includes("password") ||
    normalizedTitle.includes("security")
  )
    return KeyRound;
  if (
    normalizedTitle.includes("dashboard") ||
    normalizedTitle.includes("overview")
  )
    return LayoutDashboard;

  return null;
}

export function getMetricIcon(label = "") {
  const text = label.toLowerCase();
  if (text.includes("complet"))
    return text.includes("course") ? CheckCircle2 : TrendingUp;
  if (text.includes("progress")) return TrendingUp;
  if (text.includes("approval")) return UserCheck;
  if (text.includes("certificate")) return Award;
  if (text.includes("assessment")) return ClipboardCheck;
  if (text.includes("assignment")) return CalendarCheck;
  if (text.includes("feedback")) return MessageSquareText;
  if (text.includes("notification")) return Bell;
  if (text.includes("organization") || text.includes("organisation"))
    return Building;
  if (text.includes("application")) return ApplicationStack;
  if (text.includes("competenc")) return Target;
  if (text.includes("evidence")) return FileCheck;
  if (text.includes("skill")) return Lightbulb;
  if (text.includes("audit")) return ScrollText;
  if (text.includes("trainer")) return GraduationCap;
  if (text.includes("member")) return MembershipCard;
  if (text.includes("trainee")) return Users;
  if (text.includes("enroll")) return UsersRound;
  if (text.includes("course")) return BookOpen;
  return ChartNoAxesCombined;
}

/** Small, consistent field cues for compact table cards on narrow screens. */
export function getColumnIcon(label = "", key = "") {
  const text = `${label} ${key}`.toLowerCase();
  if (/action|option/.test(text)) return null;
  if (/assignment|event/.test(text)) return CalendarCheck;
  if (/trainer|instructor/.test(text)) return GraduationCap;
  if (/organization|organisation/.test(text)) return Building;
  if (/course|curriculum|lesson/.test(text)) return BookOpen;
  if (/email|message|invitation/.test(text)) return Mail;
  if (/role|permission|access/.test(text)) return ShieldCheck;
  if (/status|state|result|verification/.test(text)) return BadgeCheck;
  if (/date|time|created|updated|due|expiry|issued|schedule/.test(text))
    return CalendarDays;
  if (/document|file|resume|certificate|evidence/.test(text)) return FileText;
  if (/score|progress|completion|count|total|rating/.test(text))
    return ChartNoAxesCombined;
  if (/trainee|learner|member|applicant|user|name/.test(text)) return UserRound;
  return null;
}

/** Shared action glyphs keep labels recognizable across all row menus. */
export function getActionIcon(label = "", danger = false) {
  const text = String(label).toLowerCase();
  if (/\b(delete|remove|revoke)\b/.test(text)) return Trash2;
  if (/\b(reject|decline)\b/.test(text)) return CircleX;
  if (/\b(cancel|close)\b/.test(text)) return CircleX;
  if (/\b(view|details|preview|open|inspect)\b/.test(text)) return Eye;
  if (/\b(edit|update|modify|rename)\b/.test(text)) return FileEdit;
  if (/\b(download|export)\b/.test(text)) return Download;
  if (/\b(invite|email|send)\b/.test(text)) return MailPlus;
  if (/\b(approve|accept|verify|publish)\b/.test(text)) return Check;
  if (/\barchive\b/.test(text)) return Archive;
  if (/\bassign\b|\badd member\b/.test(text)) return UserRoundPlus;
  if (/\bsave\b/.test(text)) return Save;
  if (/\b(create|add|new)\b/.test(text)) return Plus;
  if (/\b(copy|duplicate)\b/.test(text)) return Copy;
  if (/\b(manage|configure|settings)\b/.test(text)) return Settings2;
  if (/\b(sign out|log out)\b/.test(text)) return LogOut;
  if (/\bpassword\b/.test(text)) return KeyRound;
  if (/\b(refresh|retry|reload)\b/.test(text)) return RefreshCw;
  return danger ? CircleX : ArrowUpRight;
}
