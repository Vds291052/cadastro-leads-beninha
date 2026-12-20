import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const benefit = z.enum(schema.BENEFITS);
const stage = z.enum(schema.STAGES);
const origin = z.enum(schema.ORIGINS);

const leadShape = z.object({
  id: z.number(),
  name: z.string(),
  phone: z.string(),
  benefit,
  stage,
  origin,
  dueDate: z.string().nullable(),
  notes: z.string(),
  createdAt: z.string(),
});

const leadFields = {
  name: z.string().trim().min(1, "Escreve o nome da lead.").max(120),
  phone: z.string().trim().min(8, "Escreve o telefone com DDD.").max(30),
  benefit: benefit.default("salario-maternidade"),
  stage: stage.default("novo"),
  origin: origin.default("anuncio"),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
    .nullable()
    .default(null),
  notes: z.string().trim().max(1000).default(""),
};

function toLead(row: typeof schema.leads.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    benefit: row.benefit,
    stage: row.stage,
    origin: row.origin,
    dueDate: row.dueDate,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

export const Actions = {
  listLeads: defineAction({
    description: "Lista todos os leads cadastrados, do mais novo para o mais antigo.",
    request: z.object({}),
    response: z.object({ leads: z.array(leadShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.leads).orderBy(desc(schema.leads.id));
      return { leads: rows.map(toLead) };
    },
  }),

  addLead: defineAction({
    description: "Cadastra um novo lead no banco de dados.",
    request: z.object(leadFields),
    response: z.object({ lead: leadShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.leads)
        .values({ ...args, updatedAt: new Date() })
        .returning();
      if (!inserted) throw new Error("Não consegui salvar o lead. Tenta de novo.");
      ctx.invalidateQueries();
      return { lead: toLead(inserted) };
    },
  }),

  updateLead: defineAction({
    description: "Atualiza os dados e a etapa de um lead já cadastrado.",
    request: z.object({ id: z.number().int().positive(), ...leadFields }),
    response: z.object({ lead: leadShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      const [updated] = await db
        .update(schema.leads)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(schema.leads.id, id))
        .returning();
      if (!updated) throw new Error("Esse lead não foi encontrado.");
      ctx.invalidateQueries();
      return { lead: toLead(updated) };
    },
  }),

  submitCapture: defineAction({
    description:
      "Recebe o cadastro da página pública de captação para qualquer benefício: a pessoa preenche nome, WhatsApp, benefício e consentimento (data do parto só no salário-maternidade), e o lead cai no banco como novo. Quem já está cadastrada não é alterada nem duplicada, e a resposta é só uma confirmação mínima, sem devolver dados guardados.",
    request: z
      .object({
        name: z.string().trim().min(2, "Escreve seu nome completo.").max(120),
        phone: z
          .string()
          .trim()
          .max(30)
          .refine((value) => {
            const digits = value.replace(/\D/g, "");
            return digits.length === 10 || digits.length === 11;
          }, "Escreve seu WhatsApp com DDD, só números do celular."),
        benefit: benefit.default("salario-maternidade"),
        situation: z.enum(["gestante", "bebe-nasceu"]).nullable().default(null),
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolhe a data do parto ou do nascimento.")
          .nullable()
          .default(null),
        message: z.string().trim().max(500).default(""),
        consent: z.literal(true, {
          error: "Marca a autorização para a Dra. Vanessa te chamar no WhatsApp.",
        }),
      })
      .superRefine((args, ctx) => {
        if (args.benefit === "salario-maternidade" && !args.dueDate) {
          ctx.addIssue({
            code: "custom",
            path: ["dueDate"],
            message: "Escolhe a data do parto ou do nascimento.",
          });
        }
        if (args.benefit === "salario-maternidade" && !args.situation) {
          ctx.addIssue({
            code: "custom",
            path: ["situation"],
            message: "Conta se você está gestante ou se o bebê já nasceu.",
          });
        }
      }),
    // Confirmação mínima: devolve só o que a própria pessoa acabou de
    // digitar, nunca o registro guardado no banco.
    response: z.object({
      ok: z.boolean(),
      name: z.string(),
      phone: z.string(),
      alreadyRegistered: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const digits = args.phone.replace(/\D/g, "");
      const benefitLabels: Record<typeof args.benefit, string> = {
        "salario-maternidade": "Salário-maternidade",
        "bpc-loas": "BPC/LOAS",
        aposentadoria: "Aposentadoria",
        "inss-acima-teto": "Restituição INSS acima do teto",
        outro: "Outro benefício",
      };
      const captureNote = [
        "Veio da página de captação.",
        `Benefício de interesse: ${benefitLabels[args.benefit]}.`,
        args.situation === "gestante"
          ? "Gestante."
          : args.situation === "bebe-nasceu"
            ? "Bebê já nasceu."
            : "",
        "Consentimento para contato no WhatsApp registrado.",
        args.message ? `Mensagem dela: ${args.message}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      const rows = await db.select().from(schema.leads);
      const existing = rows.find(
        (row) => row.phone.replace(/\D/g, "") === digits,
      );

      // Segurança: a página pública não prova quem está preenchendo, então
      // ela nunca altera um cadastro que já existe. Só confirma o
      // recebimento; qualquer mudança é a Nessinha quem faz no cadastro.
      if (existing) {
        return {
          ok: true,
          name: args.name,
          phone: args.phone,
          alreadyRegistered: true,
        };
      }

      const [inserted] = await db
        .insert(schema.leads)
        .values({
          name: args.name,
          phone: args.phone,
          benefit: args.benefit,
          stage: "novo",
          origin: "captacao",
          dueDate: args.benefit === "salario-maternidade" ? args.dueDate : null,
          notes: captureNote,
          updatedAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("Não consegui salvar seu cadastro. Tenta de novo.");
      ctx.invalidateQueries();
      return {
        ok: true,
        name: args.name,
        phone: args.phone,
        alreadyRegistered: false,
      };
    },
  }),

  deleteLead: defineAction({
    description: "Apaga um lead do cadastro.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.leads).where(eq(schema.leads.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
