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
  "inss-acima-teto": "INSS acima do teto",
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

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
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

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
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

        <section aria-label="Leads cadastrados" className="mt-4 grid gap-3">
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
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${STAGE_STYLE[lead.stage]}`}
                >
                  {STAGE_LABELS[lead.stage]}
                </span>
              </div>
              <p className="mt-2 text-sm text-[var(--text)]">
                {BENEFIT_LABELS[lead.benefit]} · veio de {ORIGIN_LABELS[lead.origin]}
                {lead.dueDate ? ` · parto/nascimento: ${formatDate(lead.dueDate)}` : ""}
              </p>
              {lead.notes && <p className="mt-1 text-sm text-[var(--dim)]">{lead.notes}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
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

        <footer className="mt-8 text-center text-sm text-[var(--dim)]">
          <p>
            Front-end mostra · API conversa · backend guarda · banco de dados lembra. Você fez os
            quatro, Nessinha. 💗
          </p>
        </footer>
      </main>
    </div>
  );
}
