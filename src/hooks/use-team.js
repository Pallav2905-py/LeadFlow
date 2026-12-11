"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

let cache = null;
let inflight = null;

/** Active teammates for assignee pickers (fetched once per page load). */
export function useTeam(enabled = true) {
  const [users, setUsers] = useState(cache ?? []);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    if (!enabled || cache) return;
    inflight ??= apiFetch("/api/users").then((data) => (cache = data.users));
    inflight
      .then((list) => setUsers(list))
      .catch(() => {
        inflight = null;
      })
      .finally(() => setLoading(false));
  }, [enabled]);

  return { users, loading };
}

/** Forget the cached team (after adding or deactivating a user). */
export function invalidateTeam() {
  cache = null;
  inflight = null;
}
