"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PhoneCall, Search, User } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { LeadStatusBadge } from "@/components/shared/status-badge";
import { NAV_GROUPS, SETTINGS_ITEM } from "@/components/layout/nav-items";
import { useDebounce } from "@/hooks/use-debounce";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/format";

/** Search field in the top bar; opens the palette (also Ctrl/Cmd + K). */
export function SearchTrigger({ onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-9 w-full max-w-[340px] items-center gap-2 rounded-md border bg-white px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label="Search leads and calls (Ctrl+K)"
    >
      <Search className="size-4" aria-hidden="true" />
      <span className="flex-1 truncate text-left">Search leads and calls…</span>
      <kbd className="hidden rounded border bg-subtle px-1.5 font-sans text-[11px] text-muted-foreground sm:inline">Ctrl K</kbd>
    </button>
  );
}

/** Global search across leads and calls in the database, with keyboard navigation. */
export function CommandPalette({ open, onOpenChange }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState({ leads: [], calls: [] });
  const [loading, setLoading] = useState(false);
  const debounced = useDebounce(query.trim(), 250);

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (debounced.length < 2) {
      // Clearing stale results when the query becomes too short.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults({ leads: [], calls: [] });
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    apiFetch(`/api/search?q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
      .then(setResults)
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debounced]);

  function go(href) {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  }

  const pages = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM].filter(
    (p) => !query || p.label.toLowerCase().includes(query.toLowerCase())
  );
  const hasResults = results.leads.length > 0 || results.calls.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[20%] translate-y-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Search leads, calls and pages</DialogDescription>
        <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
          <CommandInput placeholder="Search leads, calls (e.g. CL-1042) or pages…" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[420px]">
            {loading && (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Searching…
              </div>
            )}
            {!loading && debounced.length >= 2 && !hasResults && pages.length === 0 && (
              <CommandEmpty>No results for “{debounced}”.</CommandEmpty>
            )}
            {results.leads.length > 0 && (
              <CommandGroup heading="Leads">
                {results.leads.map((lead) => (
                  <CommandItem key={lead.id} value={`lead-${lead.id}`} onSelect={() => go(`/leads/${lead.id}`)}>
                    <User />
                    <span className="min-w-0 flex-1 truncate">
                      {lead.name}
                      {lead.company && <span className="text-muted-foreground"> · {lead.company}</span>}
                    </span>
                    <LeadStatusBadge status={lead.status} />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {results.calls.length > 0 && (
              <CommandGroup heading="Calls">
                {results.calls.map((call) => (
                  <CommandItem key={call.id} value={`call-${call.id}`} onSelect={() => go(`/calls/${call.id}`)}>
                    <PhoneCall />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium tabular-nums">{call.displayId}</span> · {call.lead.name}
                    </span>
                    <CommandShortcut>{formatDate(call.callDate)}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {pages.length > 0 && (
              <CommandGroup heading="Go to">
                {pages.map((page) => (
                  <CommandItem key={page.href} value={`page-${page.href}`} onSelect={() => go(page.href)}>
                    <page.icon />
                    {page.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
