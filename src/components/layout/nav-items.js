import {
  BarChart3,
  Bot,
  CalendarClock,
  FlaskConical,
  LayoutDashboard,
  PhoneCall,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";

/** Sidebar navigation groups. */
export const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/leads", label: "Leads", icon: Users },
      { href: "/calls", label: "Calls", icon: PhoneCall },
      { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/ai-insights", label: "AI Insights", icon: Sparkles },
      { href: "/assistant", label: "AI Assistant", icon: Bot },
      { href: "/research", label: "Research · RA-CMF", icon: FlaskConical },
    ],
  },
  {
    label: "Reports",
    items: [{ href: "/analytics", label: "Analytics", icon: BarChart3 }],
  },
];

export const SETTINGS_ITEM = { href: "/settings", label: "Settings", icon: Settings };

/** Labels for path segments, used to build default breadcrumbs. */
export const SEGMENT_LABELS = {
  dashboard: "Dashboard",
  leads: "Leads",
  import: "Import",
  calls: "Calls",
  "follow-ups": "Follow-ups",
  "ai-insights": "AI Insights",
  assistant: "AI Assistant",
  research: "Research · RA-CMF",
  analytics: "Analytics",
  settings: "Settings",
};

/** Cookie that remembers whether the sidebar is collapsed. */
export const SIDEBAR_COOKIE = "lf_sidebar";
