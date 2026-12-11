"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { SEGMENT_LABELS } from "@/components/layout/nav-items";

const BreadcrumbContext = createContext({ overrides: null, setOverrides: () => {} });

export function BreadcrumbProvider({ children }) {
  const [overrides, setOverrides] = useState(null);
  const value = useMemo(() => ({ overrides, setOverrides }), [overrides]);
  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>;
}

/**
 * Render inside a page to replace the default breadcrumbs, e.g.
 * <SetBreadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: lead.name }]} />
 */
export function SetBreadcrumbs({ items }) {
  const { setOverrides } = useContext(BreadcrumbContext);
  const pathname = usePathname();
  const key = JSON.stringify(items);
  useEffect(() => {
    setOverrides({ pathname, items: JSON.parse(key) });
    return () => setOverrides(null);
  }, [key, pathname, setOverrides]);
  return null;
}

/** Default crumbs from the URL; IDs are replaced by page overrides when provided. */
function defaultCrumbs(pathname) {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs = [];
  let href = "";
  for (const segment of segments) {
    href += `/${segment}`;
    const label = SEGMENT_LABELS[segment];
    crumbs.push({ label: label ?? "Details", href });
  }
  return crumbs;
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const { overrides } = useContext(BreadcrumbContext);
  const items = overrides?.pathname === pathname ? overrides.items : defaultCrumbs(pathname);
  if (!items.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1">
              {index > 0 && <ChevronRight className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />}
              {last || !item.href ? (
                <span
                  className={last ? "truncate font-semibold text-foreground" : "truncate text-muted-foreground"}
                  aria-current={last ? "page" : undefined}
                >
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="truncate text-muted-foreground hover:text-foreground">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
