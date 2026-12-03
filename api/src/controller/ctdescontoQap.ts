import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import { baseAutorizacaoQap, LIMITE_VENDEDOR_QAP, SolicitacaoDescontoQap } from "../services/descontoQap.service";

function etapaPodeSolicitar(status: string) {
  return ["RASCUNHO", "PENDENTE", "APROVADA_FINANCEIRO"].includes(status);
}

export async function filaDescontosQap(req: Request, res: Response) {
  const fila = await prisma.proposta.findMany({
    where: { empresaId: req.empresaId!, solicitacaoDescontoQap: { path: ["status"], equals: "PENDENTE" } },
    orderBy: { updatedAt: "desc" },
    select: { propostaid: true, numero: true, titulo: true, solicitacaoDescontoQap: true },
  });
  res.json(fila);
}

export async function solicitarDescontoQap(req: Request, res: Response) {
  const id = Number(req.params.id);
  const percentualInformado = Number(req.body.percentual);
  const porValor = req.body.descontoAcumulado !== undefined;
  const informado = porValor ? Number(req.body.descontoAcumulado) : percentualInformado;
  const justificativa = String(req.body.justificativa ?? "").trim();
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(informado) || informado <= 0 ||
      (!porValor && (informado <= LIMITE_VENDEDOR_QAP || informado >= 100)) ||
      Math.abs(informado * 100 - Math.round(informado * 100)) > 1e-6 ||
      !justificativa || justificativa.length > 500) {
    res.status(400).json({error: "Informe o desconto acima de 3% e a justificativa (até 500 caracteres)."});
    return;
  }
  try {
    const pedido = await prisma.$transaction(async tx => {
      const empresaId = req.empresaId!;
      await tx.$queryRaw`SELECT "propostaid" FROM "Proposta" WHERE "propostaid"=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
      const p = await tx.proposta.findFirst({ where: { propostaid: id, empresaId }, include: { itens: true } });
      if (!p || !etapaPodeSolicitar(p.status)) throw Error("Abra um orçamento pendente e salvo para solicitar o desconto.");
      const atual = p.solicitacaoDescontoQap as SolicitacaoDescontoQap | null;
      if (atual?.status === "PENDENTE") throw Error("Já existe uma solicitação aguardando análise.");
      const pessoa = await tx.usuario.findUniqueOrThrow({where: {usuarioid: req.usuario!.id}, select: {nome: true}});
      const bruto = p.itens.reduce((s, i) => s.add(new Prisma.Decimal(i.valorUnitario).mul(i.quantidade)), new Prisma.Decimal(0));
      const descontoItens = p.itens.reduce((s, i) => s.add(i.desconto ?? 0), new Prisma.Decimal(0));
      const acumulado = porValor ? new Prisma.Decimal(informado) : bruto.mul(percentualInformado).div(100).toDecimalPlaces(2);
      if (!bruto.isPositive() || acumulado.lte(bruto.mul(LIMITE_VENDEDOR_QAP).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)) || acumulado.gte(bruto)) {
        throw Error("O desconto deve superar o limite do vendedor e deixar um preço positivo.");
      }
      const percentual = acumulado.div(bruto).mul(100).toDecimalPlaces(2).toNumber();
      const valor = acumulado.sub(descontoItens);
      if (valor.lte(0) || valor.gte(p.subtotal.add(p.descontoTotalQap ?? 0))) throw Error("O desconto solicitado precisa deixar um preço positivo.");
      const solicitacao: SolicitacaoDescontoQap = {
        status: "PENDENTE", percentual, valor: valor.toNumber(), descontoAcumulado: acumulado.toNumber(), justificativa,
        base: baseAutorizacaoQap(p.clienteId, p.itens), solicitanteId: req.usuario!.id, solicitante: pessoa.nome,
        criadoEm: new Date().toISOString(),
      };
      await tx.proposta.update({ where: { propostaid: id }, data: { solicitacaoDescontoQap: solicitacao } });
      return solicitacao;
    });
    res.status(201).json(pedido);
  } catch (error) {
    res.status(400).json({error: (error as Error).message});
  }
}

export async function decidirDescontoQap(req: Request, res: Response) {
  const id = Number(req.params.id);
  const aprovar = req.body.aprovar;
  if (!Number.isSafeInteger(id) || id <= 0 || typeof aprovar !== "boolean") { res.sendStatus(400); return; }
  try {
    const pedido = await prisma.$transaction(async tx => {
      const empresaId = req.empresaId!;
      await tx.$queryRaw`SELECT "propostaid" FROM "Proposta" WHERE "propostaid"=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
      const p = await tx.proposta.findFirst({ where: { propostaid: id, empresaId }, include: { itens: true } });
      const atual = p?.solicitacaoDescontoQap as SolicitacaoDescontoQap | null;
      if (!p || atual?.status !== "PENDENTE" || atual.criadoEm !== req.body.criadoEm) throw Error("A solicitação já foi analisada ou mudou.");
      if (aprovar && (!etapaPodeSolicitar(p.status) || atual.base !== baseAutorizacaoQap(p.clienteId, p.itens))) {
        throw Error("O orçamento mudou. Rejeite este pedido e peça uma nova solicitação.");
      }
      const pessoa = await tx.usuario.findUniqueOrThrow({where: {usuarioid: req.usuario!.id}, select: {nome: true}});
      const solicitacao: SolicitacaoDescontoQap = {...atual, status: aprovar ? "APROVADA" : "REJEITADA",
        decididoEm: new Date().toISOString(), decididoPor: pessoa.nome};
      await tx.proposta.update({
        where: { propostaid: id },
        data: { solicitacaoDescontoQap: solicitacao, ...(aprovar ? {
          subtotal: p.subtotal.add(p.descontoTotalQap ?? 0).sub(atual.valor),
          descontoTotalQap: atual.valor, justificativaDescontoQap: atual.justificativa, pdfUrl: null,
        } : {}) },
      });
      return solicitacao;
    });
    res.json(pedido);
  } catch (error) {
    res.status(400).json({error: (error as Error).message});
  }
}
