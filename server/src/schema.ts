import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const BENEFITS = [
  "salario-maternidade",
  "bpc-loas",
  "aposentadoria",
  "inss-acima-teto",
  "outro",
] as const;

export const STAGES = [
  "novo",
  "aguardando",
  "qualificado",
  "aguardando-assinatura",
  "fechado",
  "perdido",
] as const;

export const ORIGINS = [
  "anuncio",
  "instagram",
  "indicacao",
  "whatsapp",
  "captacao",
  "outro",
] as const;

export const leads = sqliteTable("leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  benefit: text("benefit", { enum: BENEFITS }).notNull().default("salario-maternidade"),
  stage: text("stage", { enum: STAGES }).notNull().default("novo"),
  origin: text("origin", { enum: ORIGINS }).notNull().default("anuncio"),
  dueDate: text("due_date"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
