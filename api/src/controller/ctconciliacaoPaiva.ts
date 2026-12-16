import { Request, Response } from "express";
import prisma from "../prisma";

const formatoData = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const dia = (data: Date) => data.toISOString().endsWith("T00:00:00.000Z")
  ? data.toISOString().slice(0, 10) : formatoData.format(data);
const dataValida = (data: unknown): data is string => typeof data === "string"
  && /^20\d{2}-\d{2}-\d{2}$/.test(data) && Number.isFinite(Date.parse(data))
  && new Date(data).toISOString().slice(0, 10) === data;
const inteiroPositivo = (valor: unknown) => typeof valor === "number" && Number.isSafeInteger(valor)
  && valor > 0 && valor <= 2147483647;

async function executar(req: Request, res: Response, acao: (empresaId: number, contaId: number) => Promise<void>) {
  try {
    if (req.empresaId !== 3 || !await prisma.empresa.findFirst({
      where: { empresaid: 3, slug: "ceo" }, select: { empresaid: true },
    })) { res.sendStatus(404); return; }
    const contaId = Number(req.params.contaId);
    if (!inteiroPositivo(contaId) || !await prisma.contaFinanceira.findFirst({
      where: { empresaId: 3, contafinanceiraid: contaId, tipo: "BANCO" }, select: { contafinanceiraid: true },
    })) { res.status(404).json({ error: "Conta bancária indisponível." }); return; }
    await acao(3, contaId);
  } catch (erro) {
    if ((erro as { code?: string }).code === "P2002") {
      res.status(409).json({ error: "Esse movimento já está conciliado. Atualize a lista." });
      return;
    }
    console.error(erro);
    res.status(500).json({ error: "Não foi possível concluir a conciliação." });
  }
}

export const importar = (req: Request, res: Response) => executar(req, res, async (empresaId, contaId) => {
  const linhas = req.body?.movimentos;
  if (!Array.isArray(linhas) || !linhas.length || linhas.length > 1000 || linhas.some(linha =>
    !linha || typeof linha.fitId !== "string" || !linha.fitId.trim() || linha.fitId.length > 255
    || !dataValida(linha.data) || !Number.isSafeInteger(linha.valorCentavos) || linha.valorCentavos === 0
    || typeof linha.descricao !== "string" || linha.descricao.length > 300)) {
    res.status(400).json({ error: "Confira o arquivo. São aceitos até 1.000 movimentos válidos por importação." });
    return;
  }
  const importados = await prisma.movimentoExtrato.createMany({
    data: linhas.map(linha => ({
      empresaId, contaId, fitId: linha.fitId.trim(), data: linha.data,
      valorCentavos: BigInt(linha.valorCentavos), descricao: linha.descricao,
    })),
    skipDuplicates: true,
  });
  res.json({ importados: importados.count, repetidos: linhas.length - importados.count });
});

type Pagamento = { pagamentofinanceiroid: number; valor: unknown; dataPagamento: Date;
  estornadoEm: Date | null; lancamento: { descricao: string; tipo: string } };

function movimentosErp(pagamento: Pagamento) {
  const valor = Math.round(Number(pagamento.valor) * 100) * (pagamento.lancamento.tipo === "ENTRADA" ? 1 : -1);
  const base = { pagamentoId: pagamento.pagamentofinanceiroid, descricao: pagamento.lancamento.descricao };
  return [
    { ...base, evento: "BAIXA", data: dia(pagamento.dataPagamento), valor },
    ...(pagamento.estornadoEm ? [
      { ...base, evento: "ESTORNO", data: dia(pagamento.estornadoEm), valor: -valor },
    ] : []),
  ];
}

export const listar = (req: Request, res: Response) => executar(req, res, async (empresaId, contaId) => {
  const mes = req.query.mes;
  if (typeof mes !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) {
    res.status(400).json({ error: "Selecione um mês válido." }); return;
  }
  const [ano, numero] = mes.split("-").map(Number);
  const inicio = new Date(Date.UTC(ano, numero - 1, 1));
  const fim = new Date(Date.UTC(ano, numero, 1, 4));
  const periodo = { gte: inicio, lt: fim };
  const [extrato, pagamentos, conciliados] = await Promise.all([
    prisma.movimentoExtrato.findMany({
      where: { empresaId, contaId, data: { startsWith: mes } },
      orderBy: [{ data: "desc" }, { movimentosextratoid: "desc" }],
      include: { pagamento: { select: { lancamento: { select: { descricao: true } } } } },
    }),
    prisma.pagamentoFinanceiro.findMany({
      where: { empresaId, contaFinanceiraId: contaId, OR: [
        { dataPagamento: periodo }, { estornadoEm: periodo },
      ] },
      include: { lancamento: { select: { descricao: true, tipo: true } } },
    }),
    prisma.movimentoExtrato.findMany({
      where: { empresaId, contaId, pagamentoId: { not: null } },
      select: { pagamentoId: true, evento: true },
    }),
  ]);
  const usados = new Set(conciliados.map(item => item.pagamentoId + ":" + item.evento));
  res.json({
    extrato: extrato.map(({ pagamento, ...item }) => ({
      ...item, valorCentavos: Number(item.valorCentavos), lancamentoConciliado: pagamento?.lancamento.descricao,
    })),
    movimentos: pagamentos.flatMap(movimentosErp).filter(movimento =>
      movimento.data.startsWith(mes) && !usados.has(movimento.pagamentoId + ":" + movimento.evento)),
  });
});

export const confirmar = (req: Request, res: Response) => executar(req, res, async (empresaId, contaId) => {
  const id = Number(req.params.id);
  const { pagamentoId, evento } = req.body || {};
  if (!inteiroPositivo(id) || !inteiroPositivo(pagamentoId) || !["BAIXA", "ESTORNO"].includes(evento)) {
    res.status(400).json({ error: "Escolha um movimento válido." }); return;
  }
  const conciliado = await prisma.$transaction(async tx => {
    const linha = await tx.movimentoExtrato.findFirst({
      where: { movimentosextratoid: id, empresaId, contaId, pagamentoId: null },
    });
    const pagamento = await tx.pagamentoFinanceiro.findFirst({
      where: { pagamentofinanceiroid: pagamentoId, empresaId, contaFinanceiraId: contaId },
      include: { lancamento: { select: { descricao: true, tipo: true } } },
    });
    if (!linha || !pagamento) return false;
    const movimento = movimentosErp(pagamento).find(item => item.evento === evento);
    if (!movimento || movimento.valor !== Number(linha.valorCentavos)) return false;
    const alterado = await tx.movimentoExtrato.updateMany({
      where: { movimentosextratoid: id, empresaId, contaId, pagamentoId: null },
      data: { pagamentoId, evento, conciliadoEm: new Date(), conciliadoPor: req.usuario?.id },
    });
    return alterado.count === 1;
  });
  if (!conciliado) { res.status(409).json({ error: "O movimento está indisponível ou o valor não confere." }); return; }
  res.sendStatus(204);
});

export const desfazer = (req: Request, res: Response) => executar(req, res, async (empresaId, contaId) => {
  const id = Number(req.params.id);
  if (!inteiroPositivo(id)) { res.sendStatus(400); return; }
  await prisma.movimentoExtrato.updateMany({
    where: { movimentosextratoid: id, empresaId, contaId },
    data: { pagamentoId: null, evento: null, conciliadoEm: null, conciliadoPor: null },
  });
  res.sendStatus(204);
});
