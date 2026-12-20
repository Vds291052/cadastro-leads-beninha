import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Lead = ApiResponse<typeof api, "listLeads">["leads"][number];
type Benefit = Lead["benefit"];
type Stage = Lead["stage"];
type Origin = Lead["origin"];

const BENEFIT_LABELS: Record<Benefit, string> = {
  "salario-maternidade": "Salário-maternidade",
  "bpc-loas": "BPC/LOAS",
  aposentadoria: "Aposentadoria",
  "inss-acima-teto": "Restituição INSS acima do teto",
  outro: "Outro benefício",
};

const STAGE_LABELS: Record<Stage, string> = {
  novo: "Novo",
  aguardando: "Aguardando resposta",
  qualificado: "Qualificado",
  "aguardando-assinatura": "Aguardando assinatura",
  fechado: "Fechado",
  perdido: "Perdido",
};

const ORIGIN_LABELS: Record<Origin, string> = {
  anuncio: "Anúncio",
  instagram: "Instagram",
  indicacao: "Indicação",
  whatsapp: "WhatsApp",
  captacao: "Página de captação",
  outro: "Outro",
};

const STAGE_STYLE: Record<Stage, string> = {
  novo: "bg-pink-100 text-pink-800 dark:bg-pink-900/50 dark:text-pink-200",
  aguardando: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  qualificado: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200",
  "aguardando-assinatura": "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
  fechado: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
  perdido: "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-sm font-semibold text-[var(--text)] mb-1.5";

/** Formata o WhatsApp enquanto a mamãe digita: (61) 99999-9999. */
function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Janela do alerta: parto nos próximos 30 dias, ou data que passou há até 30 dias. */
const ALERT_WINDOW_DAYS = 30;

function daysUntilDue(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${iso}T00:00:00`);
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
}

function dueLabel(days: number): string {
  if (days < -1) return `Data passou há ${-days} dias — conferir se o bebê já nasceu`;
  if (days === -1) return "Data foi ontem — conferir se o bebê já nasceu";
  if (days === 0) return "Parto previsto para hoje";
  if (days === 1) return "Parto previsto para amanhã";
  return `Parto em ${days} dias`;
}

function dueBadgeClass(days: number): string {
  if (days < 0)
    return "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200";
  if (days <= 7) return "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200";
  if (days <= 15) return "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200";
  return "bg-pink-100 text-pink-800 dark:bg-pink-900/50 dark:text-pink-200";
}

function isDueSoon(lead: Lead): boolean {
  if (!lead.dueDate || lead.stage === "fechado" || lead.stage === "perdido") return false;
  const days = daysUntilDue(lead.dueDate);
  return days >= -ALERT_WINDOW_DAYS && days <= ALERT_WINDOW_DAYS;
}

const BENEFIT_MESSAGE_LABELS: Record<Benefit, string> = {
  "salario-maternidade": "salário-maternidade",
  "bpc-loas": "BPC/LOAS",
  aposentadoria: "aposentadoria",
  "inss-acima-teto": "restituição de INSS acima do teto",
  outro: "benefício do INSS",
};

/**
 * Monta o link de conversa do WhatsApp a partir do telefone cadastrado.
 * Número brasileiro sem código do país (10 ou 11 dígitos) ganha o 55 na
 * frente; número já com 55 é usado como está. Qualquer outro formato
 * devolve null, para a tela avisar em vez de abrir conversa errada.
 */
function whatsappHref(lead: Lead): string | null {
  const digits = lead.phone.replace(/\D/g, "");
  let normalized: string;
  if (digits.length === 10 || digits.length === 11) {
    normalized = `55${digits}`;
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    normalized = digits;
  } else {
    return null;
  }
  const firstName = lead.name.trim().split(/\s+/)[0] ?? lead.name;
  const message =
    `Olá, ${firstName}! Aqui é a Dra. Vanessa, da Bernardo & Fernandes. ` +
    `Podemos conversar sobre a análise do seu caso de ${BENEFIT_MESSAGE_LABELS[lead.benefit]}?`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function WhatsAppButton({ lead }: { lead: Lead }) {
  const href = whatsappHref(lead);
  if (!href) {
    return (
      <button
        type="button"
        disabled
        aria-label={`WhatsApp de ${lead.name} indisponível: confira o telefone com DDD`}
        title="Confira o telefone com DDD para liberar o WhatsApp"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-200 px-4 py-2 text-sm font-bold whitespace-nowrap text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
      >
        WhatsApp indisponível
      </button>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Chamar ${lead.name} no WhatsApp`}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#128c7e] px-4 py-2 text-sm font-bold whitespace-nowrap text-white"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4.5 w-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5Z" />
        <path d="M8.5 10.5c.5 2 3 4.5 5 5l1.5-1.5 2.5 1c-.3 1.2-1.2 2-2.5 2C10 17 7 14 7 9.5 7 8.2 7.8 7.3 9 7l1 2.5-1.5 1Z" fill="currentColor" stroke="none" />
      </svg>
      WhatsApp
    </a>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const leadsQuery = useQuery({ queryKey: ["leads"], queryFn: () => api.listLeads({}) });
  const leads = useMemo(() => leadsQuery.data?.leads ?? [], [leadsQuery.data]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [benefit, setBenefit] = useState<Benefit>("salario-maternidade");
  const [stage, setStage] = useState<Stage>("novo");
  const [origin, setOrigin] = useState<Origin>("anuncio");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"todas" | Stage>("todas");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Página de captação (teste): o que a mamãe veria e preencheria.
  const [view, setView] = useState<"cadastro" | "captacao">("cadastro");
  const [capName, setCapName] = useState("");
  const [capPhone, setCapPhone] = useState("");
  const [capBenefit, setCapBenefit] = useState<Benefit>("salario-maternidade");
  const [capSituation, setCapSituation] = useState<"gestante" | "bebe-nasceu">("gestante");
  const [capDueDate, setCapDueDate] = useState("");
  const [capMessage, setCapMessage] = useState("");
  const [capConsent, setCapConsent] = useState(false);
  const [capError, setCapError] = useState("");
  const [capDone, setCapDone] = useState<{
    name: string;
    phone: string;
    alreadyRegistered: boolean;
  } | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["leads"] });

  const resetForm = () => {
    setName("");
    setPhone("");
    setBenefit("salario-maternidade");
    setStage("novo");
    setOrigin("anuncio");
    setDueDate("");
    setNotes("");
    setEditingId(null);
    setFormError("");
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        benefit,
        stage,
        origin,
        dueDate: dueDate || null,
        notes: notes.trim(),
      };
      return editingId != null
        ? await api.updateLead({ id: editingId, ...payload })
        : await api.addLead(payload);
    },
    onSuccess: ({ lead }) => {
      setNotice(
        editingId != null
          ? `${lead.name} atualizada e salva no banco de dados.`
          : `${lead.name} cadastrada e salva no banco de dados.`,
      );
      resetForm();
    },
    onError: (error) => setFormError(error.message),
    onSettled: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteLead({ id }),
    onSuccess: () => {
      setNotice("Lead apagado do cadastro.");
      setConfirmDeleteId(null);
    },
    onError: (error) => setNotice(error.message),
    onSettled: invalidate,
  });

  const changeStage = useMutation({
    mutationFn: ({ lead, next }: { lead: Lead; next: Stage }) =>
      api.updateLead({
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        benefit: lead.benefit,
        stage: next,
        origin: lead.origin,
        dueDate: lead.dueDate,
        notes: lead.notes,
      }),
    onSuccess: ({ lead }) => setNotice(`${lead.name} agora está em: ${STAGE_LABELS[lead.stage]}.`),
    onError: (error) => setNotice(error.message),
    onSettled: invalidate,
  });

  const submitCapture = useMutation({
    mutationFn: () =>
      api.submitCapture({
        name: capName.trim(),
        phone: capPhone.trim(),
        benefit: capBenefit,
        situation: capBenefit === "salario-maternidade" ? capSituation : null,
        dueDate: capBenefit === "salario-maternidade" ? capDueDate : null,
        message: capMessage.trim(),
        consent: true,
      }),
    onSuccess: ({ name, phone, alreadyRegistered }) => {
      setCapDone({ name, phone, alreadyRegistered });
      setCapError("");
    },
    onError: (error) => setCapError(error.message),
    onSettled: invalidate,
  });

  const onCaptureSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (capName.trim().length < 2) {
      setCapError("Escreve seu nome completo para a Dra. Vanessa te chamar pelo nome.");
      return;
    }
    const digits = capPhone.replace(/\D/g, "");
    if (digits.length !== 10 && digits.length !== 11) {
      setCapError("Escreve seu WhatsApp com DDD: é por ele que a Dra. Vanessa vai te chamar.");
      return;
    }
    if (capBenefit === "salario-maternidade" && !capDueDate) {
      setCapError(
        capSituation === "gestante"
          ? "Escolhe a data prevista do parto: é ela que mostra a urgência da análise."
          : "Escolhe a data de nascimento do bebê: é ela que mostra o prazo da análise.",
      );
      return;
    }
    if (!capConsent) {
      setCapError("Marca a autorização para a Dra. Vanessa te chamar no WhatsApp.");
      return;
    }
    setCapError("");
    submitCapture.mutate();
  };

  const resetCapture = () => {
    setCapName("");
    setCapPhone("");
    setCapBenefit("salario-maternidade");
    setCapSituation("gestante");
    setCapDueDate("");
    setCapMessage("");
    setCapConsent(false);
    setCapError("");
    setCapDone(null);
  };

  const seeCapturedLead = () => {
    if (!capDone) return;
    setView("cadastro");
    setStageFilter("todas");
    setSearch(capDone.name);
    setNotice(
      capDone.alreadyRegistered
        ? `${capDone.name} já estava no cadastro: nada foi duplicado nem alterado pela página pública.`
        : `${capDone.name} caiu no seu banco de dados pela página de captação, etapa Novo.`,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const captureCount = leads.filter((lead) => lead.origin === "captacao").length;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Escreve o nome da lead para salvar.");
      return;
    }
    if (phone.trim().length < 8) {
      setFormError("Escreve o telefone com DDD para salvar.");
      return;
    }
    setFormError("");
    save.mutate();
  };

  const startEdit = (lead: Lead) => {
    setEditingId(lead.id);
    setName(lead.name);
    setPhone(lead.phone);
    setBenefit(lead.benefit);
    setStage(lead.stage);
    setOrigin(lead.origin);
    setDueDate(lead.dueDate ?? "");
    setNotes(lead.notes);
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filtered = leads.filter((lead) => {
    if (stageFilter !== "todas" && lead.stage !== stageFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || q)
    );
  });

  const counts = useMemo(() => {
    const map = new Map<Stage, number>();
    for (const lead of leads) map.set(lead.stage, (map.get(lead.stage) ?? 0) + 1);
    return map;
  }, [leads]);

  const alertLeads = useMemo(
    () =>
      leads
        .filter(isDueSoon)
        .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "")),
    [leads],
  );

  const showLead = (lead: Lead) => {
    setStageFilter("todas");
    setSearch(lead.name);
    document.getElementById("leads-list")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        <nav aria-label="Telas do projeto" className="flex gap-2 pt-6">
          <button
            type="button"
            onClick={() => setView("cadastro")}
            aria-pressed={view === "cadastro"}
            className={`flex-1 rounded-full px-4 py-3 text-sm font-bold sm:text-base ${
              view === "cadastro"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            Meu cadastro
          </button>
          <button
            type="button"
            onClick={() => setView("captacao")}
            aria-pressed={view === "captacao"}
            className={`flex-1 rounded-full px-4 py-3 text-sm font-bold sm:text-base ${
              view === "captacao"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            Página de captação (teste)
            {captureCount > 0 ? ` · ${captureCount}` : ""}
          </button>
        </nav>

        {view === "cadastro" && (
          <>
        <header className="pt-6 pb-2">
          <p className="text-4xl" aria-hidden="true">🐱🎀</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text)]">
            Cadastro de Leads da Beninha
          </h1>
          <p className="mt-1 text-base text-[var(--dim)]">
            Seu primeiro projeto fullstack, Nessinha: a tela cadastra, o backend guarda e o banco
            de dados lembra.
          </p>
        </header>

        {notice && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100"
          >
            {notice}
          </p>
        )}

        <section
          aria-label="Alerta de parto chegando"
          className="mt-4 rounded-3xl border border-pink-200 bg-pink-50 p-5 dark:border-pink-900/60 dark:bg-pink-950/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-[var(--text)]">Alerta de parto chegando</h2>
            <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold text-[var(--on-accent)]">
              {alertLeads.length === 1 ? "1 mamãe" : `${alertLeads.length} mamães`}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Partos previstos nos próximos {ALERT_WINDOW_DAYS} dias, do mais perto para o mais
            longe. Datas que acabaram de passar também aparecem, para conferir se o bebê já
            nasceu. Leads fechados ou perdidos ficam de fora.
          </p>
          {alertLeads.length === 0 ? (
            <p className="mt-3 text-sm font-medium text-[var(--text)]">
              Nenhum parto chegando nos próximos {ALERT_WINDOW_DAYS} dias. Quando uma mamãe tiver
              a data prevista perto, ela aparece aqui automaticamente.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {alertLeads.map((lead) => {
                const days = daysUntilDue(lead.dueDate ?? "");
                return (
                  <li
                    key={lead.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface)] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--text)]">{lead.name}</p>
                      <p className="text-sm text-[var(--dim)]">
                        {lead.dueDate ? formatDate(lead.dueDate) : ""} ·{" "}
                        {STAGE_LABELS[lead.stage]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${dueBadgeClass(days)}`}
                      >
                        {dueLabel(days)}
                      </span>
                      <WhatsAppButton lead={lead} />
                      <button
                        type="button"
                        onClick={() => showLead(lead)}
                        className="shrink-0 rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold whitespace-nowrap text-[var(--text)]"
                      >
                        Ver na lista
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label={editingId != null ? "Editar lead" : "Novo lead"}
          className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm"
        >
          <h2 className="text-xl font-bold text-[var(--text)]">
            {editingId != null ? "Editar lead" : "Novo lead"}
          </h2>
          <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lead-name" className={labelCls}>Nome</label>
              <input
                id="lead-name"
                {...FIELDS.addLead.name}
                className={inputCls}
                placeholder="Nome da mamãe"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="lead-phone" className={labelCls}>Telefone (WhatsApp)</label>
              <input
                id="lead-phone"
                {...FIELDS.addLead.phone}
                type="tel"
                inputMode="tel"
                className={inputCls}
                placeholder="(61) 99999-9999"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="lead-benefit" className={labelCls}>Benefício</label>
              <select
                id="lead-benefit"
                className={inputCls}
                value={benefit}
                onChange={(e) => setBenefit(e.target.value as Benefit)}
              >
                {(Object.keys(BENEFIT_LABELS) as Benefit[]).map((key) => (
                  <option key={key} value={key}>{BENEFIT_LABELS[key]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lead-stage" className={labelCls}>Etapa</label>
              <select
                id="lead-stage"
                className={inputCls}
                value={stage}
                onChange={(e) => setStage(e.target.value as Stage)}
              >
                {(Object.keys(STAGE_LABELS) as Stage[]).map((key) => (
                  <option key={key} value={key}>{STAGE_LABELS[key]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lead-origin" className={labelCls}>De onde veio</label>
              <select
                id="lead-origin"
                className={inputCls}
                value={origin}
                onChange={(e) => setOrigin(e.target.value as Origin)}
              >
                {(Object.keys(ORIGIN_LABELS) as Origin[]).map((key) => (
                  <option key={key} value={key}>{ORIGIN_LABELS[key]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lead-due" className={labelCls}>Parto previsto / nascimento</label>
              <input
                id="lead-due"
                type="date"
                className={inputCls}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <p className="mt-1.5 text-xs text-[var(--dim)]">
                É essa data que alimenta o alerta de parto chegando aqui em cima.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="lead-notes" className={labelCls}>Observações</label>
              <textarea
                id="lead-notes"
                {...FIELDS.addLead.notes}
                className={`${inputCls} min-h-20`}
                placeholder="Ex.: pediu para chamar depois das 18h"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            {formError && (
              <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400 sm:col-span-2">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={save.isPending}
                className="rounded-full bg-black px-6 py-3 text-base font-bold text-white disabled:opacity-50 dark:bg-white dark:text-black"
              >
                {save.isPending
                  ? "Salvando…"
                  : editingId != null
                    ? "Salvar alterações"
                    : "Cadastrar lead"}
              </button>
              {editingId != null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-full border border-[var(--border)] px-6 py-3 text-base font-semibold text-[var(--text)]"
                >
                  Cancelar edição
                </button>
              )}
            </div>
          </form>
        </section>

        <section aria-label="Resumo por etapa" className="mt-6">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStageFilter("todas")}
              aria-pressed={stageFilter === "todas"}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                stageFilter === "todas"
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface)] text-[var(--text)]"
              }`}
            >
              Todas ({leads.length})
            </button>
            {(Object.keys(STAGE_LABELS) as Stage[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStageFilter(key)}
                aria-pressed={stageFilter === key}
                className={`rounded-full px-4 py-2 text-sm font-bold ${
                  stageFilter === key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface)] text-[var(--text)]"
                }`}
              >
                {STAGE_LABELS[key]} ({counts.get(key) ?? 0})
              </button>
            ))}
          </div>
          <div className="mt-3">
            <label htmlFor="lead-search" className="sr-only">Buscar por nome ou telefone</label>
            <input
              id="lead-search"
              type="search"
              className={inputCls}
              placeholder="Buscar por nome ou telefone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </section>

        <section id="leads-list" aria-label="Leads cadastrados" className="mt-4 grid scroll-mt-4 gap-3">
          {leadsQuery.isPending && <p className="text-[var(--dim)]">Carregando leads…</p>}
          {leadsQuery.error && (
            <p role="alert" className="text-red-600 dark:text-red-400">
              Não consegui carregar os leads. Fecha e abre de novo, por favor.
            </p>
          )}
          {!leadsQuery.isPending && leads.length === 0 && (
            <div className="rounded-3xl bg-[var(--surface)] p-6 text-center">
              <p className="text-lg font-bold text-[var(--text)]">Nenhum lead ainda</p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Cadastra a primeira mamãe no formulário aqui em cima e ela fica salva no banco de
                dados, mesmo fechando o aplicativo.
              </p>
            </div>
          )}
          {leads.length > 0 && filtered.length === 0 && (
            <p className="rounded-3xl bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)]">
              Nenhum lead nessa busca ou etapa.
            </p>
          )}
          {filtered.map((lead) => (
            <article key={lead.id} className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[var(--text)]">{lead.name}</h3>
                  <p className="text-sm text-[var(--dim)]">{lead.phone}</p>
                </div>
                <span className="flex flex-wrap gap-1.5">
                  {lead.origin === "captacao" && (
                    <span className="rounded-full bg-pink-500 px-3 py-1 text-xs font-bold text-white">
                      💗 Veio da captação
                    </span>
                  )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${STAGE_STYLE[lead.stage]}`}
                  >
                    {STAGE_LABELS[lead.stage]}
                  </span>
                </span>
              </div>
              <p className="mt-2 text-sm text-[var(--text)]">
                {BENEFIT_LABELS[lead.benefit]} · veio de {ORIGIN_LABELS[lead.origin]}
                {lead.dueDate ? ` · parto/nascimento: ${formatDate(lead.dueDate)}` : ""}
              </p>
              {isDueSoon(lead) && lead.dueDate && (
                <p className="mt-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${dueBadgeClass(daysUntilDue(lead.dueDate))}`}
                  >
                    {dueLabel(daysUntilDue(lead.dueDate))}
                  </span>
                </p>
              )}
              {lead.notes && <p className="mt-1 text-sm text-[var(--dim)]">{lead.notes}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <WhatsAppButton lead={lead} />
                <label htmlFor={`stage-${lead.id}`} className="text-sm font-semibold text-[var(--text)]">
                  Mudar etapa
                </label>
                <select
                  id={`stage-${lead.id}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
                  value={lead.stage}
                  disabled={changeStage.isPending}
                  onChange={(e) =>
                    changeStage.mutate({ lead, next: e.target.value as Stage })
                  }
                >
                  {(Object.keys(STAGE_LABELS) as Stage[]).map((key) => (
                    <option key={key} value={key}>{STAGE_LABELS[key]}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => startEdit(lead)}
                  className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                >
                  Editar
                </button>
                {confirmDeleteId === lead.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => remove.mutate(lead.id)}
                      disabled={remove.isPending}
                      className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      Apagar mesmo
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                    >
                      Manter
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(lead.id)}
                    className="rounded-full px-4 py-2 text-sm font-semibold text-red-600 dark:text-red-400"
                  >
                    Apagar
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>

          </>
        )}

        {view === "captacao" && (
          <section aria-label="Página de captação de benefícios" className="mt-4">
            <p className="rounded-2xl border-2 border-dashed border-[var(--accent)] px-4 py-3 text-sm font-medium text-[var(--text)]">
              <strong>Modo teste, Nessinha:</strong> esta página ainda não está divulgada para
              ninguém. Preenche como se você fosse a pessoa interessada e depois volta para{" "}
              <strong>Meu cadastro</strong> para ver o lead caindo no seu banco de dados. Quando
              você aprovar, a gente publica o link de verdade.
            </p>

            {capDone ? (
              <div className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
                <p className="text-5xl" aria-hidden="true">💗</p>
                <h2 className="mt-3 text-2xl font-extrabold text-[var(--text)]">
                  Recebido, {capDone.name.split(" ")[0]}!
                </h2>
                <p className="mx-auto mt-2 max-w-md text-base text-[var(--dim)]">
                  {capDone.alreadyRegistered
                    ? "Seu cadastro já estava aqui, a Dra. Vanessa já tem seus dados. "
                    : ""}
                  A Dra. Vanessa vai te chamar no WhatsApp{" "}
                  <strong className="text-[var(--text)]">{capDone.phone}</strong> para analisar
                  seu caso com calma, um passo de cada vez.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={seeCapturedLead}
                    className="rounded-full bg-[var(--accent)] px-6 py-3 text-base font-bold text-[var(--on-accent)]"
                  >
                    Ver como caiu no meu cadastro
                  </button>
                  <button
                    type="button"
                    onClick={resetCapture}
                    className="rounded-full border border-[var(--border)] px-6 py-3 text-base font-semibold text-[var(--text)]"
                  >
                    Preencher de novo (teste)
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm">
                <div className="bg-pink-100 px-6 py-7 text-center dark:bg-pink-950/50">
                  <p className="text-4xl" aria-hidden="true">💗</p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
                    Você pode ter um direito no INSS e ainda não saber
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-base text-[var(--dim)]">
                    Salário-maternidade, BPC/LOAS, aposentadoria ou restituição de INSS acima do
                    teto: muita gente tem direito e não sabe. Deixa seus dados que a Dra.
                    Vanessa analisa seu caso e te chama no WhatsApp, um passo de cada vez.
                  </p>
                </div>

                <form onSubmit={onCaptureSubmit} className="grid gap-4 p-6" noValidate>
                  <div>
                    <label htmlFor="cap-name" className={labelCls}>
                      Seu nome completo *
                    </label>
                    <input
                      id="cap-name"
                      {...FIELDS.submitCapture.name}
                      className={inputCls}
                      placeholder="Como a Dra. Vanessa pode te chamar"
                      autoComplete="name"
                      value={capName}
                      onChange={(e) => setCapName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="cap-phone" className={labelCls}>
                      Seu WhatsApp com DDD *
                    </label>
                    <input
                      id="cap-phone"
                      {...FIELDS.submitCapture.phone}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      className={inputCls}
                      placeholder="(61) 99999-9999"
                      value={capPhone}
                      onChange={(e) => setCapPhone(formatPhone(e.target.value))}
                    />
                    <p className="mt-1.5 text-xs text-[var(--dim)]">
                      É por esse número que a Dra. Vanessa entra em contato com você.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="cap-benefit" className={labelCls}>
                      Qual benefício você quer analisar? *
                    </label>
                    <select
                      id="cap-benefit"
                      className={inputCls}
                      value={capBenefit}
                      onChange={(e) => setCapBenefit(e.target.value as Benefit)}
                    >
                      {(Object.keys(BENEFIT_LABELS) as Benefit[]).map((key) => (
                        <option key={key} value={key}>{BENEFIT_LABELS[key]}</option>
                      ))}
                    </select>
                  </div>
                  {capBenefit === "salario-maternidade" && (
                    <>
                  <fieldset>
                    <legend className={labelCls}>Você está… *</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCapSituation("gestante")}
                        aria-pressed={capSituation === "gestante"}
                        className={`rounded-2xl border px-4 py-3 text-base font-bold ${
                          capSituation === "gestante"
                            ? "border-[var(--accent)] bg-pink-100 text-pink-900 dark:bg-pink-900/50 dark:text-pink-100"
                            : "border-[var(--border)] text-[var(--text)]"
                        }`}
                      >
                        🤰 Gestante
                      </button>
                      <button
                        type="button"
                        onClick={() => setCapSituation("bebe-nasceu")}
                        aria-pressed={capSituation === "bebe-nasceu"}
                        className={`rounded-2xl border px-4 py-3 text-base font-bold ${
                          capSituation === "bebe-nasceu"
                            ? "border-[var(--accent)] bg-pink-100 text-pink-900 dark:bg-pink-900/50 dark:text-pink-100"
                            : "border-[var(--border)] text-[var(--text)]"
                        }`}
                      >
                        👶 Bebê já nasceu
                      </button>
                    </div>
                  </fieldset>
                  <div>
                    <label htmlFor="cap-due" className={labelCls}>
                      {capSituation === "gestante"
                        ? "Data prevista do parto *"
                        : "Data de nascimento do bebê *"}
                    </label>
                    <input
                      id="cap-due"
                      type="date"
                      aria-label={
                        capSituation === "gestante"
                          ? "Data prevista do parto"
                          : "Data de nascimento do bebê"
                      }
                      className={inputCls}
                      value={capDueDate}
                      onChange={(e) => setCapDueDate(e.target.value)}
                    />
                    <p className="mt-1.5 text-xs text-[var(--dim)]">
                      Essa data mostra o prazo do seu caso e alimenta o alerta de parto chegando
                      no cadastro.
                    </p>
                  </div>
                    </>
                  )}
                  <div>
                    <label htmlFor="cap-message" className={labelCls}>
                      {capBenefit === "salario-maternidade"
                        ? "Quer contar algo do seu caso? (opcional)"
                        : "Observação curta sobre seu caso (opcional)"}
                    </label>
                    <textarea
                      id="cap-message"
                      {...FIELDS.submitCapture.message}
                      className={`${inputCls} min-h-20`}
                      placeholder={
                        capBenefit === "salario-maternidade"
                          ? "Ex.: trabalhei de carteira assinada até o ano passado"
                          : "Ex.: contribuí por anos e nunca pedi análise"
                      }
                      value={capMessage}
                      onChange={(e) => setCapMessage(e.target.value)}
                    />
                  </div>
                  <label
                    htmlFor="cap-consent"
                    className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text)]"
                  >
                    <input
                      id="cap-consent"
                      type="checkbox"
                      aria-label="Autorizo a Dra. Vanessa a entrar em contato comigo pelo WhatsApp"
                      className="mt-0.5 h-5 w-5 shrink-0 accent-pink-500"
                      checked={capConsent}
                      onChange={(e) => setCapConsent(e.target.checked)}
                    />
                    <span>
                      Autorizo a Dra. Vanessa a entrar em contato comigo pelo WhatsApp sobre a
                      análise do meu caso. *
                    </span>
                  </label>
                  {capError && (
                    <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                      {capError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitCapture.isPending}
                    className="rounded-full bg-[var(--accent)] px-6 py-4 text-lg font-bold text-[var(--on-accent)] disabled:opacity-50"
                  >
                    {submitCapture.isPending
                      ? "Enviando…"
                      : "Quero a análise do meu caso"}
                  </button>
                  <p className="text-center text-xs text-[var(--dim)]">
                    Seus dados ficam só com a Dra. Vanessa, para a análise do seu caso. Sem
                    compromisso: você decide depois de entender seus direitos.
                  </p>
                </form>
              </div>
            )}
          </section>
        )}

        <footer className="mt-8 text-center text-sm text-[var(--dim)]">
          <p>
            {view === "captacao"
              ? "A pessoa preenche aqui · a API leva · o banco guarda · você chama no WhatsApp. 💗"
              : "Front-end mostra · API conversa · backend guarda · banco de dados lembra. Você fez os quatro, Nessinha. 💗"}
          </p>
        </footer>
      </main>
    </div>
  );
}
