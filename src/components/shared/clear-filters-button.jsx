"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUrlParams } from "@/hooks/use-url-params";

/** Removes every URL filter except the keys in `keep`. */
export function ClearFiltersButton({ keep = [] }) {
  const { clearParams } = useUrlParams();
  return (
    <Button variant="secondary" onClick={() => clearParams(keep)}>
      <X /> Clear filters
    </Button>
  );
}
