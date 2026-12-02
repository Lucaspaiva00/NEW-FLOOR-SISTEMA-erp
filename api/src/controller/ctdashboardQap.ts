import { Request, Response } from "express";
import prisma from "../prisma";
import { resumirVendasQap } from "../services/dashboardQap.service";

const formatoMes = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
});

export async function dashboardQap(req: Request, res: Response) {
  const mes = req.query.mes ?? formatoMes.format(new Date());
  if (typeof mes !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) {
    res.status(400).json({ error: "Informe um mês válido." });
    return;
  }
  const inicio = new Date(`${mes}-01T00:00:00-03:00`);
  const fim = new Date(inicio);
  fim.setUTCMonth(fim.getUTCMonth() + 1);
  const intervalo = { gte: inicio, lt: fim };
  const empresaId = req.empresaId!;
  try {
    const [vendas, recentes, etapas, semDataEntrega] = await Promise.all([
      prisma.proposta.findMany({
        where: { empresaId, status: "ENTREGUE", dataEntregaQap: intervalo },
        select: {
          subtotal: true, frete: true, intermediacaoMecanico: true, criadorComercialNome: true, custosRealizadosQap: true,
          vendedor: { select: { vendedorid: true, nome: true } },
          itens: { select: { quantidade: true, custoComercial: true } },
        },
      }),
      prisma.proposta.findMany({
        where: { empresaId, createdAt: intervalo },
        orderBy: [{ createdAt: "desc" }, { propostaid: "desc" }],
        take: 8,
        select: {
          propostaid: true, numero: true, titulo: true, status: true, subtotal: true, frete: true,
          createdAt: true, criadorComercialNome: true,
          vendedor: { select: { nome: true } },
          cliente: { select: { razaoSocial: true, nomeFantasia: true, responsavel: true } },
        },
      }),
      prisma.proposta.groupBy({ by: ["status"], where: { empresaId, createdAt: intervalo }, _count: { _all: true } }),
      prisma.proposta.count({ where: { empresaId, status: "ENTREGUE", dataEntregaQap: null } }),
    ]);
    res.json({
      mes, ...resumirVendasQap(vendas), recentes, semDataEntrega,
      etapas: etapas.map(({ status, _count }) => ({ status, quantidade: _count._all })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível carregar o painel comercial." });
  }
}
