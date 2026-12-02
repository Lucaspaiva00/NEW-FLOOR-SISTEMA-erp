CREATE TABLE IF NOT EXISTS "Mecanico" (
  "id" SERIAL PRIMARY KEY,
  "empresaId" INTEGER NOT NULL REFERENCES "Empresa"("empresaid"),
  "nome" TEXT NOT NULL,
  "cnpj" TEXT NOT NULL,
  "comissao" DECIMAL(5,2) NOT NULL CHECK ("comissao" >= 0 AND "comissao" < 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS "Mecanico_empresaId_cnpj_key" ON "Mecanico"("empresaId", "cnpj");
ALTER TABLE "Proposta" ADD COLUMN IF NOT EXISTS "intermediacaoMecanico" JSONB;
