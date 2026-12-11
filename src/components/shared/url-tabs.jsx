"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs } from "@/components/ui/tabs";

/** Tabs whose active value is kept in ?tab= so it survives reloads and links. */
export function UrlTabs({ defaultValue, values, className, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("tab");
  const value = values.includes(current) ? current : defaultValue;

  return (
    <Tabs
      value={value}
      className={className}
      onValueChange={(next) => {
        const params = new URLSearchParams(searchParams.toString());
        if (next === defaultValue) params.delete("tab");
        else params.set("tab", next);
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
      }}
    >
      {children}
    </Tabs>
  );
}
