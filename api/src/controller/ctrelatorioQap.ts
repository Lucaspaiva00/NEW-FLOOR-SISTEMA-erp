import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import { cotacaoEscolhidaQap } from "../services/dadosComerciaisQap.service";

export async function vendas(req: Request, res: Response) {
  try {
    const empresaId = req.empresaId!;
    const propostas = await prisma.proposta.findMany({
      where: { empresaId, status: { in: ["APROVADA", "EXECUTANDO", "FATURADA", "ENTREGUE"] } },
      orderBy: [{ dataAprovacao: "desc" }, { propostaid: "desc" }],
      select: {
        numero: true, titulo: true, dataAprovacao: true, createdAt: true, status: true, subtotal: true, frete: true,
        criadorComercialNome: true, vendedor: { select: { vendedorid: true, nome: true, empresaId: true } },
        cliente: { select: { nomeFantasia: true, razaoSocial: true, responsavel: true } },
        custosRealizadosQap: true,
        itens: { orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }], select: { descricao: true, quantidade: true, custoComercial: true, cotacoesQap: true } },
      },
    });
    res.json(propostas.map(p => {
      const vendedor = p.vendedor?.empresaId === empresaId ? p.vendedor : null;
      const custosRealizados = p.custosRealizadosQap as { pecas?: number; itens?: (number | null)[] } | null;
      const materiais = p.itens.map((item, ordem) => ({
        nome: item.descricao, quantidade: Number(item.quantidade),
        fornecedor: cotacaoEscolhidaQap(item.cotacoesQap)?.fornecedor ?? null,
        unitario: item.custoComercial == null ? null : Number(item.custoComercial),
        pagoUnitario: custosRealizados?.itens?.[ordem] ?? null,
        pagoTotal: custosRealizados?.itens?.[ordem] != null
          ? new Prisma.Decimal(custosRealizados.itens[ordem]!).mul(item.quantidade).toDecimalPlaces(2).toNumber() : null,
        custo: item.custoComercial?.mul(item.quantidade).toDecimalPlaces(2).toNumber() ?? null,
      }));
      const realizado = custosRealizados?.pecas;
      const custo = typeof realizado === "number" ? realizado
        : materiais.length && materiais.every(item => item.custo !== null)
          ? materiais.reduce((total, item) => total.add(item.custo!), new Prisma.Decimal(0)).toNumber()
          : null;
      const bruto = p.subtotal.add(p.frete ?? 0).toDecimalPlaces(2);
      return {
        numero: p.numero, titulo: p.titulo, data: p.dataAprovacao ?? p.createdAt, status: p.status,
        cliente: p.cliente.nomeFantasia || p.cliente.razaoSocial || p.cliente.responsavel,
        vendedor: vendedor?.nome || p.criadorComercialNome || "Sem vendedor",
        vendedorId: vendedor ? `vendedor:${vendedor.vendedorid}` : `criador:${p.criadorComercialNome || ""}`,
        bruto: bruto.toNumber(), produtos: p.subtotal.toNumber(), custo,
        liquido: custo === null ? null : bruto.sub(custo).toNumber(), realizado: typeof realizado === "number", materiais,
      };
    }));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível carregar o relatório de vendas." });
  }
}
