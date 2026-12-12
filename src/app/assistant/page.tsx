"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { History, Loader2, Send, Trash2 } from "lucide-react";
import type { AiReport } from "@/db/schema";
import { api, streamPost, useApi, useBudgetMonth } from "@/lib/client";
import { monthLabel } from "@/lib/format";
import { MonthPicker } from "@/components/month-picker";
import { ErrorNote } from "@/components/ui";

const ACTIONS = [
  { kind: "bilan", icon: "📊", title: "Bilan du mois", desc: "Où est passé l'argent, budgets, points d'attention" },
  { kind: "prevision", icon: "🔮", title: "Prévisions", desc: "Fin de mois et mois prochain, épargne possible" },
  { kind: "souhaits", icon: "🎁", title: "Plan d'achats", desc: "Ordre d'achat et épargne mensuelle par souhait" },
  { kind: "conseils", icon: "✂️", title: "Économies", desc: "Les postes où réduire, chiffrés" },
] as const;
type Kind = (typeof ACTIONS)[number]["kind"];

const KIND_LABEL: Record<string, string> = { bilan: "Bilan", prevision: "Prévisions", souhaits: "Plan d'achats", conseils: "Économies", question: "Question" };

type Msg = { role: "user" | "model"; text: string };

/** Messages envoyés à Gemini à chaque question (les plus récents). */
const CHAT_CONTEXT_MESSAGES = 11;

export default function AssistantPage() {
  const { month, setMonth, startDay, current } = useBudgetMonth();
  const [report, setReport] = useState<{ kind: Kind; text: string; model: string | null } | null>(null);
  const [running, setRunning] = useState<Kind | "chat" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [chat, setChat] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const { data: history, reload: reloadHistory } = useApi<AiReport[]>(showHistory ? "/api/ai/reports" : null);
  const outRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  async function run(kind: Kind) {
    if (!month) return; // période pas encore connue
    setErr(null);
    setRunning(kind);
    setReport({ kind, text: "", model: null });
    setTimeout(() => outRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    try {
      const { text, model } = await streamPost("/api/ai/report", { kind, month }, (t) => setReport({ kind, text: t, model: null }));
      setReport({ kind, text, model });
      if (showHistory) reloadHistory();
    } catch (e) {
      setReport(null);
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setRunning(null);
    }
  }

  async function ask(e?: React.FormEvent) {
    e?.preventDefault();
    const q = input.trim();
    if (!q || running || !month) return;
    const next: Msg[] = [...chat, { role: "user", text: q }];
    setChat([...next, { role: "model", text: "" }]);
    setInput("");
    setErr(null);
    setRunning("chat");
    try {
      // Seuls les derniers échanges sont envoyés (l'API en refuse plus de 40) ; un nombre impair
      // garde une conversation qui commence par une question de l'utilisateur.
      const recent = next.slice(-CHAT_CONTEXT_MESSAGES);
      await streamPost("/api/ai/chat", { messages: recent, month, save: true }, (t) => setChat([...next, { role: "model", text: t }]));
    } catch (e) {
      setChat(next.slice(0, -1));
      setInput(q);
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setRunning(null);
    }
  }

  // Lancement direct depuis un lien (#bilan, #souhaits…)
  // (attend que la période soit connue, sinon run() ne ferait rien)
  useEffect(() => {
    if (started.current || !month) return;
    started.current = true;
    const h = window.location.hash.slice(1) as Kind;
    if (ACTIONS.some((a) => a.kind === h)) {
      history_replace();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lancement unique depuis un lien externe (#bilan)
      run(h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold">Fina, ton analyste</h1>
          <p className="text-sm text-muted">Gemini lit tes chiffres de {monthLabel(month ?? current)} et te répond.</p>
        </div>
        {month && <MonthPicker value={month} onChange={setMonth} current={current} startDay={startDay} />}
      </header>

      <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ACTIONS.map((a) => (
          <button
            key={a.kind}
            onClick={() => run(a.kind)}
            disabled={!!running}
            className={`rounded-2xl border bg-surface p-3.5 text-left transition disabled:opacity-60 ${
              report?.kind === a.kind ? "border-lagoon" : "border-line hover:border-lagoon"
            }`}
          >
            <span className="flex items-center gap-2 font-semibold">
              <span className="text-xl">{a.icon}</span> {a.title}
              {running === a.kind && <Loader2 size={15} className="ml-auto animate-spin text-lagoon" />}
            </span>
            <span className="mt-1 block text-xs leading-snug text-muted">{a.desc}</span>
          </button>
        ))}
      </section>

      {err && <ErrorNote>{err}</ErrorNote>}

      {report && (
        <article ref={outRef} className="scroll-mt-4 rounded-3xl bg-surface p-5">
          <p className="mb-1 text-xs text-muted">
            {KIND_LABEL[report.kind]} · {monthLabel(month ?? current)}
            {report.model ? ` · ${report.model}` : ""}
          </p>
          {report.text ? (
            <div className="prose-fina">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{report.text}</ReactMarkdown>
            </div>
          ) : (
            <p className="flex items-center gap-2 py-6 text-muted">
              <Loader2 size={18} className="animate-spin" /> Fina analyse tes chiffres…
            </p>
          )}
        </article>
      )}

      <section className="rounded-3xl bg-surface p-4">
        <h2 className="font-heading text-lg font-bold">Pose ta question</h2>
        {chat.length === 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {["Puis-je m'acheter un téléphone à 150 000 ce mois-ci ?", "Combien je dépense en transport par semaine ?", "Quel budget fixer pour l'alimentation ?"].map(
              (s) => (
                <button key={s} onClick={() => setInput(s)} className="rounded-full border border-line px-3 py-1.5 text-left text-sm hover:border-lagoon">
                  {s}
                </button>
              ),
            )}
          </div>
        )}
        <div className="mt-3 space-y-3">
          {chat.map((m, i) =>
            m.role === "user" ? (
              <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-forest px-4 py-2.5 text-paper">
                {m.text}
              </p>
            ) : (
              <div key={i} className="prose-fina max-w-[95%] rounded-2xl rounded-bl-md bg-paper px-4 py-2.5">
                {m.text ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown> : <Loader2 size={18} className="my-1 animate-spin text-muted" />}
              </div>
            ),
          )}
        </div>
        <form onSubmit={ask} className="mt-3 flex items-end gap-2">
          <textarea
            rows={3}
            className="field min-h-24 max-h-48 resize-none field-sizing-content"
            placeholder="Ex. Où puis-je économiser 30 000 FCFA ?"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) ask(e);
            }}
          />
          <button className="btn btn-primary !h-12 !w-12 !p-0" disabled={!input.trim() || !!running} aria-label="Envoyer">
            {running === "chat" ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
        {chat.length > 0 && (
          <button className="mt-2 text-xs text-muted underline" onClick={() => setChat([])}>
            Nouvelle conversation
          </button>
        )}
      </section>

      <section>
        <button onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-2 text-sm font-semibold text-lagoon">
          <History size={16} /> {showHistory ? "Masquer l'historique" : "Voir les analyses précédentes"}
        </button>
        {showHistory && (
          <ul className="mt-3 space-y-2">
            {history?.length === 0 && <p className="text-sm text-muted">Aucune analyse enregistrée.</p>}
            {history?.map((h) => (
              <li key={h.id} className="rounded-2xl bg-surface">
                <details>
                  <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm">
                    <strong>{KIND_LABEL[h.kind] ?? h.kind}</strong>
                    <span className="truncate text-muted">
                      {h.question ? `« ${h.question} »` : h.period ? monthLabel(h.period) : ""}
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{new Date(h.createdAt).toLocaleDateString("fr-FR")}</span>
                  </summary>
                  <div className="prose-fina border-t border-line px-4 pb-4">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{h.content}</ReactMarkdown>
                    <button
                      className="mt-2 inline-flex items-center gap-1 text-xs text-danger"
                      onClick={async () => {
                        try {
                          await api(`/api/ai/reports/${h.id}`, { method: "DELETE" });
                          reloadHistory();
                        } catch (e) {
                          setErr(e instanceof Error ? e.message : "Suppression impossible");
                        }
                      }}
                    >
                      <Trash2 size={13} /> Supprimer
                    </button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted">
        Fina s&apos;appuie sur Gemini (offre gratuite). Les analyses peuvent contenir des erreurs : vérifie les chiffres importants. Ce n&apos;est pas un conseil
        financier professionnel.
      </p>
    </div>
  );
}

function history_replace() {
  window.history.replaceState(null, "", window.location.pathname);
}
