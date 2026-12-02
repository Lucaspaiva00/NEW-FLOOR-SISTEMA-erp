ALTER TABLE "Proposta" ADD COLUMN IF NOT EXISTS "dataEntregaQap" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Proposta_empresaId_dataEntregaQap_idx" ON "Proposta"("empresaId", "dataEntregaQap");
