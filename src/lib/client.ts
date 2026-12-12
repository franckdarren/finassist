"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { currentMonth } from "./format";

const CHANGED = "fina:changed";

/** Signale aux écrans qu'il faut recharger leurs données. */
export function notifyChanged() {
  window.dispatchEvent(new Event(CHANGED));
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 401) {
    window.location.href = "/login?next=" + encodeURIComponent(window.location.pathname);
    throw new Error("Session expirée");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data as { error?: string })?.error || `Erreur ${res.status}`);
  return data as T;
}

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Numéro de la dernière requête lancée : une réponse plus ancienne (changement de mois rapide,
  // rechargements successifs) arrivée en retard est ignorée au lieu d'écraser la plus récente.
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const requestId = ++lastRequest.current;
    setLoading(true);
    try {
      const result = await api<T>(url);
      if (requestId !== lastRequest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (requestId !== lastRequest.current) return;
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial
    load();
    const on = () => load();
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

/**
 * Mois (période budgétaire) affiché par un écran. Tant que le jour de début n'est pas connu,
 * `month` vaut null : l'écran attend au lieu d'afficher le mauvais mois (ex. du 25 au 31).
 */
export function useBudgetMonth() {
  const { data, error } = useApi<{ monthStartDay?: number }>("/api/settings");
  const startDay = data?.monthStartDay ?? 1;
  const [chosen, setMonth] = useState<string | null>(null);
  const current = currentMonth(startDay);
  // Réglages illisibles : on retombe sur le mois civil plutôt que de bloquer l'écran.
  const month = data || error ? (chosen ?? current) : null;
  return { month, setMonth, startDay, current };
}

/** Lit une réponse texte streamée et appelle onChunk avec le texte cumulé. */
export async function streamPost(url: string, json: unknown, onChunk: (full: string) => void): Promise<{ text: string; model: string | null }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Session expirée");
  }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error((data as { error?: string })?.error || `Erreur ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += decoder.decode(value, { stream: true });
    onChunk(full);
  }
  return { text: full, model: res.headers.get("X-Model") };
}
