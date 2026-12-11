"use client";

import Link from "next/link";
import { useTransition } from "react";
import { ChevronsUpDown, LogOut, Settings, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { logoutAction } from "@/lib/actions/auth-actions";
import { labelOf, ROLES } from "@/constants";
import { cn } from "@/lib/utils";

function MenuItems({ user }) {
  const [pending, startTransition] = useTransition();
  return (
    <>
      <DropdownMenuLabel className="font-normal">
        <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/settings?tab=profile">
          <User /> Profile
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/settings">
          <Settings /> Settings
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={pending}
        onSelect={(event) => {
          event.preventDefault();
          startTransition(() => logoutAction());
        }}
      >
        <LogOut /> {pending ? "Logging out…" : "Log out"}
      </DropdownMenuItem>
    </>
  );
}

/** Sidebar footer card: avatar, name, role, and the profile menu. */
export function SidebarUserCard({ user, collapsed }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
          collapsed && "justify-center"
        )}
        aria-label="Open profile menu"
      >
        <UserAvatar name={user.name} size="sm" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-foreground">{user.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{labelOf(ROLES, user.role)}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={collapsed ? "right" : "top"} align="start" className="w-56">
        <MenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Top-bar avatar button with the same menu. */
export function TopbarUserMenu({ user }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        aria-label="Open profile menu"
      >
        <UserAvatar name={user.name} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <MenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
