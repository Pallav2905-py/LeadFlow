"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Copy text to the clipboard. Shows a label when `label` is set, else an icon button. */
export function CopyButton({ text, label, size = "icon-xs", variant = "ghost", className, ariaLabel = "Copy" }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy. Select the text and copy it manually.");
    }
  }

  const Icon = copied ? Check : Copy;
  if (label) {
    return (
      <Button type="button" size="sm" variant="secondary" onClick={copy} className={className}>
        <Icon /> {label}
      </Button>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" size={size} variant={variant} onClick={copy} aria-label={ariaLabel} className={className}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{ariaLabel}</TooltipContent>
    </Tooltip>
  );
}
