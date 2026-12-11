"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Logo } from "@/components/layout/logo";
import { NAV_GROUPS, SETTINGS_ITEM } from "@/components/layout/nav-items";
import { SidebarUserCard } from "@/components/layout/user-menu";
import { cn } from "@/lib/utils";

function isActive(pathname, href) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, collapsed, active, onNavigate }) {
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
        active ? "bg-primary-soft font-medium text-primary" : "text-muted-foreground hover:bg-subtle hover:text-foreground",
        collapsed && "justify-center px-0"
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Sidebar content (shared by the desktop sidebar and the mobile drawer).
 * `collapsed` shows a 72px icon rail with tooltips.
 */
export function SidebarContent({ user, collapsed = false, onToggle, onNavigate }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 shrink-0 items-center border-b px-4", collapsed ? "justify-center px-0" : "justify-between")}>
        <Link href="/dashboard" onClick={onNavigate} className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none">
          <Logo collapsed={collapsed} />
        </Link>
        {onToggle && !collapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-label="Collapse sidebar"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{group.label}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} collapsed={collapsed} active={isActive(pathname, item.href)} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t px-3 py-3">
        <NavLink item={SETTINGS_ITEM} collapsed={collapsed} active={isActive(pathname, SETTINGS_ITEM.href)} onNavigate={onNavigate} />
        {onToggle && collapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggle}
                aria-label="Expand sidebar"
                className="flex h-9 w-full items-center justify-center rounded-lg text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar</TooltipContent>
          </Tooltip>
        )}
        <SidebarUserCard user={user} collapsed={collapsed} />
      </div>
    </div>
  );
}
