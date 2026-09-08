import { useEffect, useState, useSyncExternalStore } from "react";

const KEY = "documind:currentWorkspaceId";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function useCurrentWorkspaceId(): [string | null, (id: string | null) => void] {
  const id = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const set = (v: string | null) => {
    if (typeof window === "undefined") return;
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
    listeners.forEach((l) => l());
  };
  return [id, set];
}

export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
