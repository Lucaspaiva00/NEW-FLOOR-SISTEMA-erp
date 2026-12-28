import { Request, Response } from "express";
import { StatusProposta } from "@prisma/client";
import prisma from "../prisma";

export const etapasGanhas: StatusProposta[] = ["APROVADA", "APROVADA_FINANCEIRO", "EXECUTANDO", "FATURADA", "ENTREGUE"];
const etapasEnviadas: StatusProposta[] = [...etapasGanhas, "PENDENTE", "ENVIADA_CLIENTE", "RECUSADA"];
const limites = {
  meta: [0, 100000000000],
  saldoInicial: [-100000000000, 100000000000],
  percentualNoMes: [0, 10000],
  custosAdicionais: [0, 100000000000],
  investimento: [0, 100000000000],
  custoPorLead: [0, 100000000000],
  leadsOrganicos: [0, 10000000],
  conversao: [0, 10000],
  ticketPlanejado: [0, 100000000000],
} as const;

async function empresaPaiva(req: Request) {
  if (req.empresaId !== 3) return null;
  return prisma.empresa.findFirst({
    where: { empresaid: req.empresaId, slug: "ceo" },
    select: { empresaid: true, configuracaoSistema: true },
  });
}
const mesValido = (valor: unknown): valor is string =>
  typeof valor === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(valor);

export async function consultar(req: Request, res: Response): Promise<void> {
  try {
    const empresa = await empresaPaiva(req);
    if (!empresa) { res.sendStatus(404); return; }
    const mes = req.params.mes;
    if (!mesValido(mes)) { res.status(400).json({ error: "Selecione um mês válido." }); return; }
    const [ano, numero] = mes.split("-").map(Number);
    const inicio = new Date(Date.UTC(ano, numero - 1, 1));
    const fim = new Date(Date.UTC(ano, numero, 1));
    const janela = { gte: inicio, lt: new Date(fim.getTime() + 3 * 3600000) };
    const mesSaoPaulo = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" });
    // Datas digitadas no formulário chegam à meia-noite UTC. Eventos do ERP têm hora real.
    const noMes = (data: Date | null) => data && (
      data.toISOString().slice(11, 23) === "00:00:00.000" ? data.toISOString().slice(0, 7) : mesSaoPaulo.format(data)
    ) === mes;
    const propostas = await prisma.proposta.findMany({
      where: { empresaId: empresa.empresaid, status: { in: etapasEnviadas }, OR: [
        { createdAt: janela }, { dataAprovacao: janela },
        { dataAprovacao: null, dataFaturamento: janela },
      ] },
      select: { propostaid: true, numero: true, titulo: true, origem: true, status: true, subtotal: true,
        frete: true, createdAt: true, dataAprovacao: true, dataFaturamento: true, clienteId: true },
    });
    const origem = (valor: string | null) => valor?.trim() || "Sem origem";
    const ganhas = propostas.flatMap(p => {
      const data = p.dataAprovacao || p.dataFaturamento;
      if (!data || !etapasGanhas.includes(p.status) || !noMes(data)) return [];
      return [{ id: p.propostaid, numero: p.numero, titulo: p.titulo, clienteId: p.clienteId,
        origem: origem(p.origem), valor: Math.round(Number(p.subtotal) * 100) + Math.round(Number(p.frete || 0) * 100) }];
    });
    const canais = new Map<string, { canal: string; propostas: number; convertidas: number; fechadas: number; vendido: number }>();
    function canal(nome: string) {
      const existente = canais.get(nome);
      if (existente) return existente;
      const novo = { canal: nome, propostas: 0, convertidas: 0, fechadas: 0, vendido: 0 };
      canais.set(nome, novo);
      return novo;
    }
    for (const p of propostas) {
      if (!noMes(p.createdAt)) continue;
      const linha = canal(origem(p.origem));
      linha.propostas++;
      if (etapasGanhas.includes(p.status)) linha.convertidas++;
    }
    for (const p of ganhas) {
      const linha = canal(p.origem);
      linha.fechadas++;
      linha.vendido += p.valor;
    }
    const config = empresa.configuracaoSistema as { metasVendasMensais?: Record<string, unknown> } | null;
    res.json({ configuracao: config?.metasVendasMensais?.[mes] ?? null, ganhas, canais: [...canais.values()] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível carregar a meta de vendas." });
  }
}

export async function salvar(req: Request, res: Response): Promise<void> {
  try {
    const empresa = await empresaPaiva(req);
    if (!empresa) { res.sendStatus(404); return; }
    const mes = req.params.mes;
    if (!mesValido(mes)) { res.status(400).json({ error: "Selecione um mês válido." }); return; }
    const meta = Object.fromEntries(Object.entries(limites).map(([campo, [min, max]]) => {
      const valor = req.body?.[campo];
      if (valor === null && campo === "saldoInicial") return [campo, null];
      if (!Number.isSafeInteger(valor) || valor < min || valor > max) throw new RangeError(campo);
      return [campo, valor];
    }));
    await prisma.$executeRaw`
      UPDATE "Empresa"
        SET "configuracaoSistema" = jsonb_set(
          COALESCE("configuracaoSistema", '{}'::jsonb),
          ARRAY['metasVendasMensais'],
          COALESCE("configuracaoSistema"->'metasVendasMensais', '{}'::jsonb)
            || jsonb_build_object(${mes}::text, ${JSON.stringify(meta)}::jsonb),
          true
        ), "updatedAt" = CURRENT_TIMESTAMP
        WHERE empresaid = ${empresa.empresaid} AND slug = 'ceo'
    `;
    res.json({ configuracao: meta });
  } catch (error) {
    if (error instanceof RangeError) {
      res.status(422).json({ error: "Confira os valores e percentuais da meta." });
      return;
    }
    console.error(error);
    res.status(500).json({ error: "Não foi possível salvar a meta de vendas." });
  }
}
