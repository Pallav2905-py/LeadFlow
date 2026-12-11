"use client";

import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useDebounce } from "@/hooks/use-debounce";
import { apiFetch } from "@/lib/client-api";
import { cn } from "@/lib/utils";

/**
 * Searchable lead picker. Searches the server as you type.
 * @param {{ value: string, onChange: (id: string, lead: object) => void, initialLead?: {id,name,company} }} props
 */
export function LeadCombobox({ id, value, onChange, initialLead, disabled, invalid, placeholder = "Select a lead" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(initialLead ?? null);
  const debounced = useDebounce(query, 250);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // Loading flag is set right before the request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    apiFetch(`/api/leads/options?q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
      .then((data) => setOptions(data.leads))
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debounced, open]);

  const current = selected && selected.id === value ? selected : options.find((o) => o.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="secondary"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          {current ? (
            <span className="flex min-w-0 items-center gap-2">
              <UserAvatar name={current.name} size="xs" />
              <span className="truncate">{current.name}</span>
              {current.company && <span className="truncate text-muted-foreground">· {current.company}</span>}
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-[280px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search leads by name, company or email…" value={query} onValueChange={setQuery} />
          <CommandList>
            {loading && (
              <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Searching…
              </div>
            )}
            {!loading && <CommandEmpty>No leads found.</CommandEmpty>}
            <CommandGroup>
              {options.map((lead) => (
                <CommandItem
                  key={lead.id}
                  value={lead.id}
                  onSelect={() => {
                    setSelected(lead);
                    onChange(lead.id, lead);
                    setOpen(false);
                  }}
                >
                  <UserAvatar name={lead.name} size="xs" />
                  <span className="truncate">{lead.name}</span>
                  {lead.company && <span className="truncate text-xs text-muted-foreground">{lead.company}</span>}
                  <Check className={cn("ml-auto", value === lead.id ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
