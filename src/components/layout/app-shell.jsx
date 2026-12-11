"use client";

import { useState } from "react";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SidebarContent } from "@/components/layout/sidebar";
import { Breadcrumbs, BreadcrumbProvider } from "@/components/layout/breadcrumbs";
import { CommandPalette, SearchTrigger } from "@/components/layout/command-palette";
import { NotificationBell } from "@/components/layout/notification-bell";
import { TopbarUserMenu } from "@/components/layout/user-menu";
import { cn } from "@/lib/utils";
import { SIDEBAR_COOKIE } from "@/components/layout/nav-items";
import { CurrentUserProvider } from "@/components/layout/current-user";
import { QuickActionsProvider } from "@/components/layout/quick-actions";

/**
 * Dashboard frame: collapsible sidebar (remembered in a cookie so the server
 * renders the right width), mobile drawer, sticky top bar.
 */
export function AppShell({ user, initialCollapsed, maxRecordingMb, children }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <CurrentUserProvider user={user}>
    <QuickActionsProvider maxRecordingMb={maxRecordingMb}>
    <BreadcrumbProvider>
      <div className="min-h-screen">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden border-r bg-sidebar transition-[width] duration-200 lg:block",
            collapsed ? "w-[72px]" : "w-64"
          )}
        >
          <SidebarContent user={user} collapsed={collapsed} onToggle={toggleSidebar} />
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
            <SidebarContent user={user} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className={cn("flex min-h-screen flex-col transition-[padding] duration-200", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-white/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/80 sm:px-6 lg:px-8">
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
              <Menu />
            </Button>
            <div className="min-w-0 flex-1">
              <Breadcrumbs />
            </div>
            <div className="hidden flex-1 justify-end md:flex">
              <SearchTrigger onOpen={() => setSearchOpen(true)} />
            </div>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Search" onClick={() => setSearchOpen(true)}>
              <Search />
            </Button>
            <NotificationBell />
            <TopbarUserMenu user={user} />
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </main>
        </div>

        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
      </div>
    </BreadcrumbProvider>
    </QuickActionsProvider>
    </CurrentUserProvider>
  );
}

