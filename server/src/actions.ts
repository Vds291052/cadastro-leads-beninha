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
