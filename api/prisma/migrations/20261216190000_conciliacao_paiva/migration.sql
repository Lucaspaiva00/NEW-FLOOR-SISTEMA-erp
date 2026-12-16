CREATE TABLE IF NOT EXISTS "MovimentoExtrato" (
  "movimentosextratoid" SERIAL PRIMARY KEY,
  "empresaId" INTEGER NOT NULL,
  "contaId" INTEGER NOT NULL,
  "fitId" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "valorCentavos" BIGINT NOT NULL,
  "descricao" TEXT NOT NULL,
  "pagamentoId" INTEGER,
  "evento" TEXT,
  "conciliadoEm" TIMESTAMP(3),
  "conciliadoPor" INTEGER,
  FOREIGN KEY ("empresaId") REFERENCES "Empresa"("empresaid"),
  FOREIGN KEY ("contaId") REFERENCES "ContaFinanceira"("contafinanceiraid"),
  FOREIGN KEY ("pagamentoId") REFERENCES "PagamentoFinanceiro"("pagamentofinanceiroid") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS "MovimentoExtrato_empresaId_contaId_fitId_key" ON "MovimentoExtrato"("empresaId", "contaId", "fitId");
CREATE UNIQUE INDEX IF NOT EXISTS "MovimentoExtrato_pagamentoId_evento_key" ON "MovimentoExtrato"("pagamentoId", "evento");
CREATE INDEX IF NOT EXISTS "MovimentoExtrato_empresaId_contaId_data_idx" ON "MovimentoExtrato"("empresaId", "contaId", "data");
