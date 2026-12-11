import { createHash } from "node:crypto";
import { gerarModeloJose, lerModeloJose, nomeModeloJose } from "../services/modeloMedicaoJose.service";
import { Request, Response, NextFunction } from "express";
import prisma from "../prisma";
import { detectarPlanilha, validarXlsx, aplicarEdicoes, evolucaoAtual, gerarExcel, AbaPlanilha } from "../services/planilhasMedicaoJose.service";

import { ativarEscopoJose, prepararEscopoJose } from "../services/escopoMedicaoJose.service";

import { bloqueio, carregarObra, historico } from "../services/obrasOperacao.service";
import { dinheiro, MARCA_ESCOPO_JOSE } from "../services/obras.service";

const handle = (fn: (req: Request, res: Response) => Promise<void>) =>
  async (req: Request, res: Response) => {
    try { await fn(req, res); } catch (error: any) {
      console.error("Planilhas de medição José:", error?.message || error);
      res.status(error?.code === "P2002" ? 409 : 400).json({ error: error?.message || "Não foi possível processar a planilha." });
    }
  };
export async function somenteJose(req: Request, res: Response, next: NextFunction) {
  if (req.empresaId !== 5 || req.configuracaoSistema?.modulos.obras !== true) {
    res.status(403).json({ error: "Planilhas de medição disponíveis somente para José/Construarty." }); return;
  }
  const empresa = await prisma.empresa.findFirst({ where: { empresaid: 5, slug: "construarty", ativo: true }, select: { empresaid: true } });
  if (!empresa) { res.status(403).json({ error: "Empresa não autorizada." }); return; }
  next();
}
let tabelasProntas: Promise<void> | undefined;
function prepararTabela() {
  if (!tabelasProntas) tabelasProntas = (async () => {
    await prisma.$executeRawUnsafe(
      'CREATE TABLE IF NOT EXISTS "PlanilhaMedicaoJose" (' +
      '"id" SERIAL PRIMARY KEY, "empresaId" INTEGER NOT NULL REFERENCES "Empresa"("empresaid"),' +
      '"obraId" INTEGER NOT NULL REFERENCES "Obra"("id"), "nome" TEXT NOT NULL,' +
      '"arquivoNome" TEXT NOT NULL, "hash" TEXT NOT NULL, "conteudo" BYTEA NOT NULL,' +
      '"abas" JSONB NOT NULL, "edicoes" JSONB NOT NULL DEFAULT \'{}\'::jsonb,' +
      '"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,' +
      '"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)'
    );
    await prisma.$executeRawUnsafe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "PlanilhaMedicaoJose_obra_hash" ON "PlanilhaMedicaoJose"("empresaId", "obraId", "hash")'
    );
  })().catch(error => { tabelasProntas = undefined; throw error; });
  return tabelasProntas;
}
async function obraAutorizada(obraId: number) {
  if (!Number.isSafeInteger(obraId) || obraId < 1 ||
    !await prisma.obra.findFirst({ where: { id: obraId, empresaId: 5 }, select: { id: true } })) {
    throw Error("Selecione uma obra de José/Construarty antes de importar.");
  }
}
function id(v: unknown) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw Error("Identificador inválido.");
  return n;
}
async function obter(identificador: number): Promise<any> {
  await prepararTabela();
  const rows: any[] = await prisma.$queryRawUnsafe(
    'SELECT "id", "empresaId", "obraId", "nome", "arquivoNome", "hash", "conteudo", "abas", "edicoes" ' +
    'FROM "PlanilhaMedicaoJose" WHERE "id" = $1 AND "empresaId" = 5 LIMIT 1', identificador
  );
  if (!rows.length) throw Error("Planilha não encontrada na empresa José.");
  return rows[0];
}
export const modelo = handle(async (req, res) => {
  const obraId = req.query.obraId === undefined ? null : id(req.query.obraId);
  const modelo = await prisma.$transaction(async db => {
    if (!obraId) return { linhas: [], periodos: [] };
    const obra = await carregarObra(db, 5, obraId);
    const [medicoes, registro] = await Promise.all([
      db.medicaoObra.findMany({
        where: { empresaId: 5, obraId, status: "APROVADA" }, orderBy: { fim: "asc" },
        include: { itens: true },
      }),
      db.historicoObra.findFirst({
        where: { empresaId: 5, obraId, acao: "IMPORTAR_ETAPAS_MODELO_EXCEL" }, orderBy: { id: "desc" },
      }),
    ]);
    const metadados = registro?.depois as Record<string, { etapa: string; descricao: string; unidade: string }> | undefined;
    const porcentagens = new Map(medicoes.at(-1)?.itens.map(item => [item.etapaId, Number(item.atual)]));
    const idsCobranca = medicoes.flatMap(medicao => medicao.lancamentoId ? [medicao.lancamentoId] : []);
    const cobrancas = await db.lancamentoFinanceiro.findMany({
      where: { empresaId: 5, lancamentofinanceiroid: { in: idsCobranca }, status: { not: "CANCELADO" } },
    });
    const porId = new Map(cobrancas.map(cobranca => [cobranca.lancamentofinanceiroid, cobranca]));
    const periodos = medicoes.map(medicao => {
      const cobranca = medicao.lancamentoId ? porId.get(medicao.lancamentoId) : undefined;
      const recebido = Number(cobranca?.valorPago ?? 0);
      return {
        inicio: medicao.inicio, fim: medicao.fim, vencimento: medicao.vencimento,
        status: medicao.observacoes?.startsWith(MARCA_ESCOPO_JOSE) ? "Histórico importado" : "Aprovada",
        valor: Number(medicao.valor), recebido, aReceber: dinheiro(Math.max(0, Number(cobranca?.valor ?? 0) - recebido)),
      };
    });
    const linhas = obra.etapas.map((etapa: { id: number; nome: string; valor: unknown }) => {
      const separador = etapa.nome.indexOf(" · ");
      const codigo = separador < 0 ? String(etapa.id) : etapa.nome.slice(0, separador);
      const detalhe = metadados?.[etapa.id];
      return {
        codigo, descricao: separador < 0 ? etapa.nome : etapa.nome.slice(separador + 3), etapa: "",
        ...detalhe, valor: Number(etapa.valor), atual: porcentagens.get(etapa.id) ?? 0,
      };
    });
    return { linhas, periodos };
  }, { isolationLevel: "RepeatableRead" });
  res.attachment("Modelo-Medicao-ConstruArty.xlsx");
  res.setHeader("Cache-Control", "private, no-store");
  res.send(await gerarModeloJose(modelo.linhas, modelo.periodos));
});

export const excluirEtapa = handle(async (req, res) => {
  const obraId = id(req.params.obraId), etapaId = id(req.params.etapaId), empresaId = 5;
  const resultado = await prisma.$transaction(async db => {
    await bloqueio(db, empresaId);
    const obra = await carregarObra(db, empresaId, obraId);
    if (obra.status === "CANCELADA" || obra.status === "CONCLUIDA") throw Error("Selecione uma obra ativa.");
    const etapa = await db.etapaObra.findFirst({ where: { id: etapaId, obraId } });
    if (!etapa) throw Error("Etapa não encontrada nesta obra.");
    if (await db.itemMedicaoObra.count({ where: { etapaId, OR: [
      { anterior: { not: 0 } }, { atual: { not: 0 } }, { valor: { not: 0 } },
    ] } })) throw Error("Esta etapa já tem avanço lançado e integra o histórico de medições.");
    const antes = dinheiro(Number(obra.valorContrato));
    const valorContrato = dinheiro(antes - Number(etapa.valor));
    if (valorContrato <= 0) throw Error("A obra precisa manter um valor contratado positivo.");
    if (Number(req.body?.valorContrato) !== antes) throw Error("O contrato mudou. Confira novamente antes de excluir.");
    await db.itemMedicaoObra.deleteMany({ where: { etapaId, anterior: 0, atual: 0, valor: 0 } });
    await db.etapaObra.delete({ where: { id: etapaId } });
    await db.obra.update({ where: { id: obraId }, data: { valorContrato } });
    await historico(db, empresaId, obraId, req.usuario?.id, "EXCLUIR_ETAPA", { etapa, valorContrato: antes }, { valorContrato });
    return { valorContrato };
  }, { isolationLevel: "Serializable" });
  res.json(resultado);
});

export const removerMedicoesDeTeste = handle(async (req, res) => {
  const obraId = id(req.params.obraId);
  const solicitadas = req.body?.medicaoIds;
  if (!Array.isArray(solicitadas) || !solicitadas.length || solicitadas.length > 20) throw Error("Informe as medições de teste.");
  const ids = [...new Set(solicitadas.map(id))];
  const empresaId = 5;
  const removidas = await prisma.$transaction(async db => {
    await bloqueio(db, empresaId);
    await carregarObra(db, empresaId, obraId);
    const medicoes = await db.medicaoObra.findMany({ where: { empresaId, obraId }, include: { itens: true } });
    const alvo = medicoes.filter(m => ids.includes(m.id));
    if (alvo.length !== ids.length || alvo.length !== medicoes.length ||
        alvo.some(m => !/^teste(?:\s+\d+)?$/i.test(m.observacoes.trim()))) {
      throw Error("A remoção exige que todas as medições desta obra sejam identificadas como teste e estejam selecionadas.");
    }
    for (const m of alvo) {
      if (!m.lancamentoId) continue;
      const lancamentoId = m.lancamentoId;
      await db.$queryRaw`SELECT "lancamentofinanceiroid" FROM "LancamentoFinanceiro" WHERE "lancamentofinanceiroid"=${lancamentoId} AND "empresaId"=${empresaId} FOR UPDATE`;
      const cobranca = await db.lancamentoFinanceiro.findFirst({
        where: { lancamentofinanceiroid: lancamentoId, empresaId, chaveOrigem: `obra-medicao:${empresaId}:${m.id}` },
        include: { _count: { select: { pagamentos: true } } },
      });
      if (!cobranca || Number(cobranca.valorPago) !== 0 || cobranca._count.pagamentos ||
          cobranca.notaFiscalId || cobranca.compraId) throw Error("A cobrança está vinculada a outro registro ou tem histórico financeiro.");
      await db.lancamentoFinanceiro.delete({ where: { lancamentofinanceiroid: lancamentoId } });
    }
    await db.itemMedicaoObra.deleteMany({ where: { medicaoId: { in: ids } } });
    await db.medicaoObra.deleteMany({ where: { empresaId, obraId, id: { in: ids } } });
    await historico(db, empresaId, obraId, req.usuario?.id, "REMOVER_MEDICOES_DE_TESTE", alvo, null);
    return ids;
  }, { isolationLevel: "Serializable" });
  res.json({ removidas });
});

export const importarEtapasModelo = handle(async (req, res) => {
  const obraId = id(req.body?.obraId);
  const detectar = req.body?.detectar === true && req.body?.confirmar !== true;
  const linhas = await lerModeloJose(req.body?.arquivo, !detectar);
  if (!linhas) { res.json({ modelo: false }); return; }
  const total = dinheiro(linhas.reduce((soma, linha) => soma + linha.valor, 0));
  const resultado = await prisma.$transaction(async db => {
    await bloqueio(db, 5);
    const obra = await carregarObra(db, 5, obraId);
    if (obra.status === "CANCELADA" || obra.status === "CONCLUIDA") throw Error("Selecione uma obra ativa.");
    const etapas = linhas.map(linha => ({
      codigo: linha.codigo, etapa: linha.etapa, descricao: linha.descricao, unidade: linha.unidade, valor: linha.valor,
    }));
    const medicoesVinculadas = await db.medicaoObra.count({ where: { empresaId: 5, obraId } });
    if (medicoesVinculadas) {
      if (!detectar) throw Error("As etapas desta obra já estão vinculadas a medições.");
      if (linhas.some(linha => linha.atual !== undefined)) return { modelo: true, proximaMedicao: true };
      return { modelo: true, total, etapas, medicoesVinculadas };
    }
    if (dinheiro(Number(obra.valorContrato)) !== total) {
      const brl = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      throw Error("Total do Excel: " + brl(total) + ". Contrato da obra: " + brl(Number(obra.valorContrato)) + ". Confira os valores das etapas.");
    }
    const revisao = createHash("sha256").update(JSON.stringify({
      obraId, etapas: obra.etapas.map((etapa: { id: number }) => etapa.id).sort((a: number, b: number) => a - b),
      arquivo: req.body.arquivo,
    })).digest("hex");
    const previa = { modelo: true, total, revisao, etapas };
    if (req.body?.confirmar !== true) return previa;
    if (req.body?.revisao !== revisao) throw Error("As etapas ou a planilha mudaram. Confira a prévia novamente.");
    const metadados: Record<number, { etapa: string; descricao: string; unidade?: string }> = {};
    await db.etapaObra.deleteMany({ where: { obraId } });
    for (const linha of linhas) {
      const etapa = await db.etapaObra.create({ data: { obraId, nome: nomeModeloJose(linha), valor: linha.valor } });
      metadados[etapa.id] = { etapa: linha.etapa, descricao: linha.descricao, unidade: linha.unidade };
    }
    await historico(db, 5, obraId, req.usuario?.id, "IMPORTAR_ETAPAS_MODELO_EXCEL", obra.etapas, metadados);
    return previa;
  }, { isolationLevel: "Serializable" });
  res.json(resultado);
});
export const previa = handle(async (req, res) => {
  const bytes = validarXlsx(req.body?.arquivo);
  res.json(await detectarPlanilha(bytes, req.body?.mapeamentos, true));
});
export const importar = handle(async (req, res) => {
  const obraId = id(req.body?.obraId);
  await obraAutorizada(obraId);
  const bytes = validarXlsx(req.body?.arquivo);
  const parsed = await detectarPlanilha(bytes, req.body?.mapeamentos);
  if (req.body?.hash !== parsed.hash) throw Error("Arquivo diferente da prévia. Revise a planilha antes de salvar.");
  const nome = String(req.body?.nome || "").trim().slice(0, 180);
  const arquivoNome = String(req.body?.arquivoNome || "").replace(/[^\p{L}\p{N}._\- ()]/gu, "_").slice(0, 220);
  if (!nome || !arquivoNome.toLowerCase().endsWith(".xlsx")) throw Error("Informe nome e arquivo XLSX.");
  await prepararTabela();
  const registros: any[] = await prisma.$queryRawUnsafe(
    'INSERT INTO "PlanilhaMedicaoJose" ("empresaId", "obraId", "nome", "arquivoNome", "hash", "conteudo", "abas") ' +
    'VALUES (5, $1, $2, $3, $4, $5, $6::jsonb) ' +
    'ON CONFLICT ("empresaId", "obraId", "hash") DO NOTHING RETURNING "id"',
    obraId, nome, arquivoNome, parsed.hash, bytes, JSON.stringify(parsed.abas)
  );
  if (!registros.length) { res.status(409).json({ error: "Esta planilha já foi importada para a obra. Abra o registro existente." }); return; }
  res.status(201).json({ id: registros[0].id, nome, abas: parsed.abas.map(a => ({ nome: a.nome, reconhecida: a.reconhecida, itens: a.itens.length, medicoes: a.medicoes.length })), avisos: parsed.avisos });
});
export const listar = handle(async (req, res) => {
  const obraId = id(req.query.obraId);
  await obraAutorizada(obraId);
  await prepararTabela();
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "obraId", "nome", "arquivoNome", "hash", "createdAt", "updatedAt" ' +
    'FROM "PlanilhaMedicaoJose" WHERE "empresaId" = 5 AND "obraId" = $1 ORDER BY "id" DESC LIMIT 100', obraId
  );
  res.json(rows);
});
export const detalhe = handle(async (req, res) => {
  const row = await obter(id(req.params.id));
  res.json({ id: row.id, obraId: row.obraId, nome: row.nome, arquivoNome: row.arquivoNome, abas: row.abas, edicoes: row.edicoes });
});
export const transferirEscopo = handle(async (req, res) => {
  const planilhaId = id(req.params.id), destinoId = id(req.body?.obraId);
  const indice = Number(req.body?.aba);
  if (!Number.isSafeInteger(indice) || indice < 0) throw Error("Selecione uma aba de medição.");
  await prepararTabela();
  const resultado = await prisma.$transaction(async db => {
    await bloqueio(db, 5);
    const [row] = await db.$queryRaw<Array<{ obraId: number; abas: unknown }>>`
      SELECT "obraId", "abas" FROM "PlanilhaMedicaoJose" WHERE "id" = ${planilhaId} AND "empresaId" = 5 FOR UPDATE`;
    if (!row) throw Error("Planilha não encontrada na ConstruArty.");
    if (row.obraId === destinoId) return { id: planilhaId, obraId: destinoId };
    const destino = await carregarObra(db, 5, destinoId);
    if (destino.status === "CANCELADA" || destino.status === "CONCLUIDA") throw Error("Selecione uma obra ativa.");
    const aba = (row.abas as AbaPlanilha[]).find(a => a.indice === indice && a.reconhecida);
    if (!aba) throw Error("Aba de medição não reconhecida.");
    const contrato = dinheiro(aba.itens.reduce((total, item) => total + dinheiro(item.valor), 0));
    if (dinheiro(Number(destino.valorContrato)) !== contrato) throw Error("O contrato da obra de destino deve corresponder ao total da planilha.");
    if (await db.medicaoObra.count({where:{empresaId:5,obraId:destinoId}})) throw Error("A obra de destino já tem medições.");
    if (await db.medicaoObra.findFirst({where:{empresaId:5,obraId:row.obraId,observacoes:{
      startsWith:MARCA_ESCOPO_JOSE + " · Planilha #" + planilhaId + " · Aba #",
    }}})) throw Error("Esta planilha já integra o histórico de medições da obra de origem.");
    await db.$executeRaw`UPDATE "PlanilhaMedicaoJose" SET "obraId" = ${destinoId}, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ${planilhaId} AND "empresaId" = 5`;
    await historico(db,5,destinoId,req.usuario?.id,"TRANSFERIR_PLANILHA_MEDICAO",{obraId:row.obraId},{obraId:destinoId,planilhaId});
    return {id:planilhaId,obraId:destinoId};
  }, {isolationLevel:"Serializable"});
  res.json(resultado);
});
export const ativarEscopo = handle(async (req, res) => {
  const planilhaId = id(req.params.id), obraId = id(req.body?.obraId);
  const indice = Number(req.body?.aba), numero = Number(req.body?.medicao);
  if (!Number.isSafeInteger(indice) || indice < 0 || !Number.isSafeInteger(numero) || numero < 0) throw Error("Informe a aba e o histórico.");
  await prepararTabela();
  const resultado = await prisma.$transaction(async db => {
    await bloqueio(db, 5);
    const [row] = await db.$queryRaw<Array<{ obraId: number; abas: unknown; edicoes: unknown }>>`
      SELECT "obraId", "abas", "edicoes" FROM "PlanilhaMedicaoJose" WHERE "id" = ${planilhaId} AND "empresaId" = 5 FOR UPDATE`;
    if (!row || obraId !== row.obraId) throw Error("A planilha pertence a outra obra.");
    const aba = (row.abas as AbaPlanilha[]).find(a => a.indice === indice);
    if (!aba) throw Error("Aba de medição não encontrada.");
    const base = prepararEscopoJose(aba, row.edicoes as Record<string, number> || {}, numero, req.body?.dataCorte, req.body?.confirmarExcedente === "on");
    return ativarEscopoJose(db, {id: planilhaId, obraId, aba: indice}, base, req.usuario?.id);
  }, { timeout: 30000, isolationLevel: "Serializable" });
  res.status(201).json(resultado);
});
export const salvarMedicao = handle(async (req, res) => {
  const identificador = id(req.params.id);
  const abaId = Number(req.body?.aba), numeroMedicao = Number(req.body?.numeroMedicao);
  const entradas = req.body?.itens;
  if (!Number.isSafeInteger(abaId) || !Number.isSafeInteger(numeroMedicao) || !Array.isArray(entradas) || entradas.length > 3000) throw Error("Informe aba, medição e linhas válidas.");
  const progresso: Record<string, number> = {};
  for (const r of entradas) {
    const linha = Number(r?.linha), pct = Number(r?.percentual);
    if (!Number.isSafeInteger(linha) || progresso[String(linha)] !== undefined || !Number.isFinite(pct) || pct < 0 || pct > 100) throw Error("Linha ou percentual de medição inválido.");
    progresso[String(linha)] = Math.round(pct * 10000) / 10000;
  }
  await prepararTabela();
  const resultado = await prisma.$transaction(async (db: any) => {
    const rows: any[] = await db.$queryRawUnsafe(
      'SELECT "id", "abas", "edicoes" FROM "PlanilhaMedicaoJose" ' +
      'WHERE "id" = $1 AND "empresaId" = 5 FOR UPDATE', identificador
    );
    if (!rows.length) throw Error("Planilha não encontrada.");
    const abas = rows[0].abas as AbaPlanilha[];
    const aba = abas.find(a => a.indice === abaId);
    if (!aba) throw Error("Aba não reconhecida.");
    aplicarEdicoes(aba, progresso, numeroMedicao);
    const edicoes: Record<string, number> = { ...(rows[0].edicoes || {}) };
    for (const [linha, pct] of Object.entries(progresso)) edicoes[abaId + ":" + linha + ":" + numeroMedicao] = pct;
    for (const item of aba.itens) {
      const soma = aba.medicoes.reduce((sum, m) => sum + evolucaoAtual(item, edicoes, aba, m.numero), 0);
      if (soma > 100.00001) throw Error("O serviço \"" + item.descricao.slice(0, 70) + "\" ultrapassa 100% acumulados.");
    }
    await db.$executeRawUnsafe(
      'UPDATE "PlanilhaMedicaoJose" SET "edicoes" = $1::jsonb, "updatedAt" = CURRENT_TIMESTAMP ' +
      'WHERE "id" = $2 AND "empresaId" = 5', JSON.stringify(edicoes), identificador
    );
    return { atualizado: Object.keys(progresso).length, edicoes };
  }, { timeout: 30000 });
  res.json(resultado);
});
export const excel = handle(async (req, res) => {
  const row = await obter(id(req.params.id));
  const bytes = await gerarExcel(Buffer.from(row.conteudo), row.abas as AbaPlanilha[], row.edicoes as Record<string, number>);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="medicao-engenharia-' + row.id + '.xlsx"');
  res.setHeader("Cache-Control", "private, no-store");
  res.send(bytes);
});
