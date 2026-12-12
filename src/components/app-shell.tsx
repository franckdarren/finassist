"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, ViewTransition } from "react";
import { Home, ListOrdered, Plus, Gift, Sparkles, Settings } from "lucide-react";
import type { Transaction } from "@/db/schema";
import { TransactionSheet } from "./transaction-sheet";

type Ctx = {
  openAdd: (opts?: { edit?: Transaction; type?: "expense" | "income" }) => void;
  toast: (msg: string, tone?: "ok" | "error") => void;
};
const ShellContext = createContext<Ctx>({ openAdd: () => {}, toast: () => {} });
export const useShell = () => useContext(ShellContext);

const NAV = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/operations", label: "Opérations", icon: ListOrdered },
  { href: "/souhaits", label: "Souhaits", icon: Gift },
  { href: "/assistant", label: "Fina IA", icon: Sparkles },
];
const SETTINGS = { href: "/reglages", label: "Réglages", icon: Settings };
// Ordre des onglets : détermine le sens du glissement lors d'une navigation.
const TAB_ORDER = [...NAV, SETTINGS].map((n) => n.href);

/** Animation de page déclenchée seulement par les liens de navigation (types posés via `transitionTypes`). */
const PAGE_TRANSITION = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const bare = pathname === "/login" || pathname === "/offline";
  // Les écrans dépendent de la date et des données de l'appareil : rendu côté client uniquement.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [sheet, setSheet] = useState<{ open: boolean; edit?: Transaction; type?: "expense" | "income" }>({ open: false });
  const [toastState, setToast] = useState<{ msg: string; tone: "ok" | "error"; id: number } | null>(null);

  const openAdd = useCallback<Ctx["openAdd"]>((opts) => setSheet({ open: true, ...opts }), []);
  const toast = useCallback<Ctx["toast"]>((msg, tone = "ok") => setToast({ msg, tone, id: Date.now() }), []);

  useEffect(() => {
    if (!toastState) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toastState]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);

  if (bare) return <>{mounted ? children : null}</>;

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const currentTab = TAB_ORDER.findIndex(isActive);
  const navTypes = (href: string) => {
    const target = TAB_ORDER.indexOf(href);
    if (currentTab < 0 || target === currentTab) return undefined;
    return [target > currentTab ? "nav-forward" : "nav-back"];
  };

  return (
    <ShellContext.Provider value={{ openAdd, toast }}>
      <div className="md:flex md:min-h-screen">
        {/* Rail latéral (tablette / ordinateur) */}
        <aside className="hidden md:flex md:w-56 md:flex-col md:gap-1 md:border-r md:border-line md:p-4 md:sticky md:top-0 md:h-screen">
          <div className="font-heading text-2xl font-extrabold tracking-tight text-forest px-3 pb-4">fina</div>
          <button onClick={() => openAdd()} className="btn btn-primary mb-3">
            <Plus size={18} /> Ajouter
          </button>
          {[...NAV, SETTINGS].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              transitionTypes={navTypes(href)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-colors ${
                isActive(href) ? "bg-forest-soft text-forest" : "text-muted hover:text-ink"
              }`}
            >
              <Icon size={19} /> {label}
            </Link>
          ))}
        </aside>

        <main className="mx-auto w-full max-w-2xl px-4 md:mx-0 md:max-w-6xl md:px-8 pb-28 pt-[max(1rem,env(safe-area-inset-top))] md:pb-10 md:pt-8">
          {mounted ? (
            <ViewTransition update={PAGE_TRANSITION} default="none">
              <div>{children}</div>
            </ViewTransition>
          ) : (
            <div className="space-y-4" aria-busy="true">
              <div className="h-10 w-40 animate-pulse rounded-full bg-line/60" />
              <div className="h-52 animate-pulse rounded-[2rem] bg-forest/20" />
              <div className="h-20 animate-pulse rounded-2xl bg-line/60" />
            </div>
          )}
        </main>
      </div>

      {/* Barre du bas (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center">
          {NAV.slice(0, 2).map((n) => (
            <NavItem key={n.href} {...n} active={isActive(n.href)} types={navTypes(n.href)} />
          ))}
          <div className="flex justify-center">
            <button
              aria-label="Ajouter une opération"
              onClick={() => openAdd()}
              className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-forest text-paper shadow-lg shadow-forest/30 active:scale-95 transition"
            >
              <Plus size={28} strokeWidth={2.4} />
            </button>
          </div>
          {NAV.slice(2).map((n) => (
            <NavItem key={n.href} {...n} active={isActive(n.href)} types={navTypes(n.href)} />
          ))}
        </div>
      </nav>

      <TransactionSheet
        open={sheet.open}
        edit={sheet.edit}
        defaultType={sheet.type}
        onClose={() => setSheet({ open: false })}
        onSaved={(m) => toast(m)}
      />

      {toastState && (
        <div
          key={toastState.id}
          role="status"
          className={`toast-anim fixed left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-medium shadow-lg bottom-24 md:bottom-8 ${
            toastState.tone === "error" ? "bg-danger text-white" : "bg-ink text-paper"
          }`}
        >
          {toastState.msg}
        </div>
      )}
    </ShellContext.Provider>
  );
}

function NavItem({
  href,
  label,
  icon: Icon,
  active,
  types,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  types?: string[];
}) {
  return (
    <Link
      href={href}
      transitionTypes={types}
      className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${active ? "text-forest" : "text-muted"}`}
    >
      <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
      {label}
    </Link>
  );
}
