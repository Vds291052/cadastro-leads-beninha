DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  benefit TEXT NOT NULL DEFAULT 'salario-maternidade',
  stage TEXT NOT NULL DEFAULT 'novo',
  origin TEXT NOT NULL DEFAULT 'anuncio',
  due_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
