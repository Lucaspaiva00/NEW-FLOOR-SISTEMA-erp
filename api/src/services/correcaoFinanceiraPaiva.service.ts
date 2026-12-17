import prisma from "../prisma";

export async function corrigirBaixasImportadasPaiva() {
  return prisma.$transaction(async tx => {
    const empresa = await tx.empresa.findFirst({
      where: { empresaid: 3, slug: "ceo" },
      select: { empresaid: true },
    });
    if (!empresa) return 0;

    // Mesma ordem de bloqueio usada nas baixas do financeiro.
    await tx.$queryRaw`
      SELECT "lancamentofinanceiroid" FROM "LancamentoFinanceiro"
      WHERE "empresaId" = 3 AND ("lancamentofinanceiroid" BETWEEN 361 AND 375
        OR "lancamentofinanceiroid" IN (7, 185, 234, 235, 425))
      ORDER BY "lancamentofinanceiroid" FOR UPDATE
    `;

    const baixas = await tx.$queryRaw<{ id: number }[]>`
      SELECT p."pagamentofinanceiroid" AS id
      FROM "PagamentoFinanceiro" p
      JOIN "LancamentoFinanceiro" l ON l."lancamentofinanceiroid" = p."lancamentoId"
      WHERE p."empresaId" = 3 AND l."empresaId" = 3
        AND p."estornadoEm" IS NOT NULL
        AND (
          (l."lancamentofinanceiroid" BETWEEN 361 AND 375
            AND l.tipo = 'SAIDA' AND l.status = 'CANCELADO' AND l."valorPago" = 0
            AND l.descricao = 'Financiamento carro — parcela (pessoal) ('
              || (l."lancamentofinanceiroid" - 360)::text || '/48)')
          OR (l."lancamentofinanceiroid" = 7 AND l.descricao = 'Juliano (1/10)'
            AND l.tipo = 'ENTRADA' AND p.valor = 4000 AND l.status = 'CANCELADO' AND l."valorPago" = 0
            AND p."dataPagamento"::date = DATE '2026-10-06'
            AND p."estornadoEm"::date = DATE '2026-12-08'
            AND EXISTS (
              SELECT 1 FROM "PagamentoFinanceiro" atual
              JOIN "LancamentoFinanceiro" conta ON conta."lancamentofinanceiroid" = atual."lancamentoId"
              WHERE atual."empresaId" = 3 AND conta."empresaId" = 3
                AND conta."lancamentofinanceiroid" = 425 AND conta.status = 'PAGO'
                AND atual."estornadoEm" IS NULL AND atual.valor = 4000
                AND atual."dataPagamento"::date = DATE '2026-09-10'
            ))
          OR (l."lancamentofinanceiroid" IN (234, 235, 185)
            AND l.tipo = 'ENTRADA' AND l.status = 'PAGO' AND l."valorPago" = 4000
            AND l.descricao = 'Juliano— parcela ' || CASE l."lancamentofinanceiroid"
              WHEN 234 THEN '2/10' WHEN 235 THEN '3/10' WHEN 185 THEN '4/10' END
            AND p.valor = 4000
            AND (p."estornadoEm" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date = DATE '2026-12-16'
            AND p."motivoEstorno" = 'Renumeracao serie Juliano setembro'
            AND p."dataPagamento"::date = CASE l."lancamentofinanceiroid"
              WHEN 234 THEN DATE '2026-10-10' WHEN 235 THEN DATE '2026-11-10' WHEN 185 THEN DATE '2026-12-10' END
            AND EXISTS (
              SELECT 1 FROM "PagamentoFinanceiro" atual
              WHERE atual."empresaId" = 3 AND atual."lancamentoId" = l."lancamentofinanceiroid"
                AND atual."estornadoEm" IS NULL AND atual.valor = p.valor
                AND atual."dataPagamento"::date = p."dataPagamento"::date
            ))
          OR (l."lancamentofinanceiroid" = 185 AND l.descricao = 'Juliano— parcela 4/10'
            AND l.tipo = 'ENTRADA' AND l.status = 'PAGO' AND l."valorPago" = 4000
            AND p.valor = 4000
            AND normalize(btrim(p."motivoEstorno")) = 'Correção da descrição para parcela 3/10'
            AND p."pagamentofinanceiroid" = (
              SELECT CASE WHEN count(*) = 1 THEN min(c."pagamentofinanceiroid") END
              FROM "PagamentoFinanceiro" c
              WHERE c."empresaId" = 3 AND c."lancamentoId" = 185 AND c.valor = 4000
                AND c."estornadoEm" IS NOT NULL
                AND normalize(btrim(c."motivoEstorno")) = 'Correção da descrição para parcela 3/10'
            )
            AND 1 = (
              SELECT count(*) FROM "PagamentoFinanceiro" vigente
              WHERE vigente."empresaId" = 3 AND vigente."lancamentoId" = 185
                AND vigente."estornadoEm" IS NULL AND vigente.valor = 4000
                AND vigente."pagamentofinanceiroid" = 123
            ))
        )
      FOR UPDATE OF p
    `;
    const ids = baixas.map(baixa => baixa.id);
    if (!ids.length) return 0;
    const conciliadas = await tx.movimentoExtrato.count({ where: { pagamentoId: { in: ids } } });
    if (conciliadas) throw new Error("A correção da Paiva Tech encontrou baixas vinculadas ao extrato.");

    await tx.$executeRaw`
      CREATE TABLE IF NOT EXISTS "ArquivoCorrecaoBaixaPaiva" (
        "pagamentoId" INTEGER PRIMARY KEY,
        "empresaId" INTEGER NOT NULL CHECK ("empresaId" = 3),
        "registroOriginal" JSONB NOT NULL,
        "arquivadoEm" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    const arquivadas = await tx.$executeRaw`
      INSERT INTO "ArquivoCorrecaoBaixaPaiva" ("pagamentoId", "empresaId", "registroOriginal")
      SELECT p."pagamentofinanceiroid", p."empresaId", to_jsonb(p)
      FROM "PagamentoFinanceiro" p
      WHERE p."empresaId" = 3 AND p."pagamentofinanceiroid" = ANY(${ids}::int[])
    `;
    if (arquivadas !== ids.length) throw new Error("As baixas não foram arquivadas integralmente.");
    const removidas = await tx.pagamentoFinanceiro.deleteMany({
      where: { empresaId: 3, pagamentofinanceiroid: { in: ids } },
    });
    if (removidas.count !== arquivadas) throw new Error("A retirada das baixas ficou incompleta.");
    return removidas.count;
  });
}

export async function unificarCadastroRodrigoDigaoPaiva() {
  return prisma.$transaction(async tx => {
    const empresa = await tx.empresa.findFirst({
      where: { empresaid: 3, slug: "ceo" }, select: { empresaid: true },
    });
    if (!empresa) return false;
    const empresaId = empresa.empresaid;
    await tx.$queryRaw`
      SELECT "clienteid" FROM "Cliente" WHERE "empresaId" = ${empresaId}
        AND "clienteid" IN (232, 236) ORDER BY "clienteid" FOR UPDATE
    `;
    const clientes = await tx.cliente.findMany({ where: { empresaId, clienteid: { in: [232, 236] } } });
    const origem = clientes.find(cliente => cliente.clienteid === 232);
    const destino = clientes.find(cliente => cliente.clienteid === 236);
    if (!origem || !destino || origem.statusCliente === "Unificado"
      || (origem.nomeFantasia || origem.razaoSocial) !== "Rodrigo"
      || (destino.nomeFantasia || destino.razaoSocial) !== "Digão") return false;

    await tx.cliente.update({
      where: { clienteid: destino.clienteid },
      data: { nomeFantasia: "Digão", responsavel: destino.responsavel || "Rodrigo" },
    });
    await tx.lancamentoFinanceiro.updateMany({
      where: {
        empresaId,
        OR: [
          { clienteId: origem.clienteid },
          { clienteId: null, lancamentofinanceiroid: 187, descricao: "Marketing da empresa dele - Rodrigo" },
          { clienteId: null, lancamentofinanceiroid: { in: [191, 224, 225, 226, 227, 228, 229, 240, 241] },
            descricao: { startsWith: "Digão — parcela " } },
        ],
      },
      data: { clienteId: destino.clienteid },
    });
    await tx.lancamentoFinanceiro.updateMany({
      where: { empresaId, clienteId: destino.clienteid, favorecido: "Rodrigo" },
      data: { favorecido: "Digão" },
    });
    await tx.proposta.updateMany({
      where: { empresaId, clienteId: origem.clienteid }, data: { clienteId: destino.clienteid },
    });
    await tx.agenda.updateMany({
      where: { empresaId, clienteId: origem.clienteid }, data: { clienteId: destino.clienteid },
    });
    await tx.obra.updateMany({
      where: { empresaId, clienteId: origem.clienteid }, data: { clienteId: destino.clienteid },
    });
    await tx.cliente.update({
      where: { clienteid: origem.clienteid }, data: { statusCliente: "Unificado" },
    });
    return true;
  });
}
