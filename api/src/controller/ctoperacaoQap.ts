import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import { cotacaoEscolhidaQap } from "../services/dadosComerciaisQap.service";

const abertas = ["RASCUNHO", "PENDENTE"] as const;
const statusCompras = ["APROVADA", "EXECUTANDO", "FATURADA", "ENTREGUE"] as const;
const centavos = (valor: number) => new Prisma.Decimal(valor).toDecimalPlaces(2).toNumber();

function dataValida(valor: unknown) {
  if (valor == null || valor === "") return null;
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw Error("Informe uma data válida.");
  const data = new Date(valor);
  if (!Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== valor) throw Error("Informe uma data válida.");
  return valor;
}

export async function listar(req: Request, res: Response) {
  const propostas = await prisma.proposta.findMany({
    where: { empresaId: req.empresaId!, OR: [
      { status: { in: [...abertas] } },
      { status: "APROVADA" },
      { status: { in: [...statusCompras] }, itensConferidosEm: { not: null } },
    ] },
    orderBy: { createdAt: "desc" },
    select: {
      propostaid: true, numero: true, titulo: true, status: true, updatedAt: true,
      subtotal: true, frete: true, intermediacaoMecanico: true, retornoQap: true, custosRealizadosQap: true,
      enviadoEmail: true, enviadoWhatsapp: true,
      itensConferidosEm: true, criadorComercialNome: true, vendedor: { select: { nome: true, empresaId: true } },
      cliente: { select: { nomeFantasia: true, razaoSocial: true, responsavel: true, telefone1: true } },
      itens: { orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }], select: { itempropostaid: true, compradoEmQap: true, descricao: true, codigo: true, quantidade: true, custoComercial: true, cotacoesQap: true,
        servico: { select: { dadosMaterial: true, empresaId: true } } } },
    },
  });
  const fila = [];
  const compras = [];
  for (const p of propostas) {
    const vendedor = (p.vendedor && p.vendedor.empresaId === req.empresaId ? p.vendedor.nome : "") || p.criadorComercialNome;
    const base = {
      id: p.propostaid, numero: p.numero, titulo: p.titulo, status: p.status, vendedor,
      cliente: p.cliente.nomeFantasia || p.cliente.razaoSocial || p.cliente.responsavel,
      versao: p.updatedAt.toISOString(),
    };
    if (!statusCompras.some(status => status === p.status)) {
      fila.push({ ...base, telefone: p.cliente.telefone1, retorno: p.retornoQap, enviado: p.enviadoEmail || p.enviadoWhatsapp });
      continue;
    }
    const grupos = new Map<string, object[]>();
    let custoPrevisto = new Prisma.Decimal(0);
    let completa = p.itens.length > 0;
    for (const [ordem, item] of p.itens.entries()) {
      if (!item.custoComercial) completa = false;
      else custoPrevisto = custoPrevisto.add(item.custoComercial.mul(item.quantidade));
      const cotacao = cotacaoEscolhidaQap(item.cotacoesQap);
      if (!cotacao) { completa = false; continue; }
      const dados = item.servico?.empresaId === req.empresaId
        ? item.servico?.dadosMaterial as { codigoFabricante?: string } | null : null;
      const grupo = grupos.get(cotacao.fornecedor) || [];
      grupo.push({ ordem, id: item.itempropostaid, comprado: !!item.compradoEmQap, descricao: item.descricao, codigo: dados?.codigoFabricante || item.codigo,
        quantidade: Number(item.quantidade), custo: cotacao.valor, prazo: cotacao.prazo, disponibilidade: cotacao.disponibilidade });
      grupos.set(cotacao.fornecedor, grupo);
    }
    const mecanico = p.intermediacaoMecanico as { comissao?: number } | null;
    compras.push({ ...base, completa, grupos: [...grupos].map(([fornecedor, itens]) => ({ fornecedor, itens })),
      receita: Number(p.subtotal) + Number(p.frete || 0),
      custoPrevisto: completa ? custoPrevisto.toDecimalPlaces(2).toNumber() : null,
      comissaoMecanico: p.subtotal.mul(mecanico?.comissao || 0).div(100).toDecimalPlaces(2).toNumber(),
      realizados: p.custosRealizadosQap,
    });
  }
  res.json({ fila, compras });
}

export async function atualizar(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw Error("Proposta inválida.");
    const where = { propostaid: id, empresaId: req.empresaId! };
    const p = await prisma.proposta.findFirst({ where, select: {
      status: true, updatedAt: true, itensConferidosEm: true, subtotal: true, frete: true,
      intermediacaoMecanico: true, custosRealizadosQap: true, itens: { select: { cotacoesQap: true, quantidade: true }, orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }] },
    } });
    if (!p) { res.sendStatus(404); return; }
    if (req.body.versao !== p.updatedAt.toISOString()) {
      res.status(409).json({ error: "A proposta mudou. Atualize a página antes de salvar." }); return;
    }
    let dados: Prisma.PropostaUpdateManyMutationInput;
    if (req.body.tipo === "retorno") {
      if (!abertas.some(status => status === p.status)) throw Error("Esta proposta já saiu da fila comercial.");
      const ultimo = dataValida(req.body.ultimo), proximo = dataValida(req.body.proximo);
      if (ultimo && proximo && proximo < ultimo) throw Error("O próximo retorno deve ser igual ou posterior ao último contato.");
      dados = { retornoQap: { ultimo, proximo } };
    } else if (req.body.tipo === "custos") {
      if (!p.itensConferidosEm || !statusCompras.some(status => status === p.status)
        || !p.itens.length || p.itens.some(item => !cotacaoEscolhidaQap(item.cotacoesQap))) {
        throw Error("Confirme os itens e os fornecedores antes de registrar os custos reais.");
      }
      const valores = ["pecas", "frete", "vendedor", "mecanico"].map(campo => {
        const valor = req.body[campo];
        if ((typeof valor !== "number" && typeof valor !== "string") || String(valor).trim() === "" ||
          !Number.isFinite(Number(valor)) || Number(valor) < 0 || Number(valor) > 99999999.99) {
          throw Error("Informe os custos das peças, do frete e das comissões.");
        }
        return centavos(Number(valor));
      });
      const [pecas, frete, vendedor, mecanico] = valores;
      const custosItens = p.itens.map((_, ordem) => {
        const valor = req.body[`custoItem${ordem}`];
        if (valor == null || valor === "") return null;
        if (typeof valor !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(valor) || Number(valor) > 99999999.99) {
          throw Error("Confira o custo unitário pago de cada peça.");
        }
        return centavos(Number(valor));
      });
      const registrados = custosItens.some(valor => valor !== null);
      const totalItens = custosItens.every(valor => valor !== null)
        ? p.itens.reduce((total, item, ordem) => total.add(new Prisma.Decimal(custosItens[ordem]!).mul(item.quantidade).toDecimalPlaces(2)), new Prisma.Decimal(0)).toNumber()
        : pecas;
      const anterior = p.custosRealizadosQap as { itens?: (number | null)[] } | null;
      dados = { custosRealizadosQap: { pecas: totalItens, frete, vendedor, mecanico,
        itens: registrados ? custosItens : anterior?.itens ?? [] } };
    } else throw Error("Operação inválida.");
    const alterada = await prisma.proposta.updateMany({ where: { ...where, updatedAt: p.updatedAt }, data: dados });
    if (!alterada.count) { res.status(409).json({ error: "A proposta mudou. Atualize a página." }); return; }
    res.sendStatus(204);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
}

export async function ultimaCotacao(req: Request, res: Response) {
  const servicoId = Number(req.params.id);
  if (!Number.isSafeInteger(servicoId) || servicoId <= 0) { res.sendStatus(400); return; }
  const item = await prisma.itemProposta.findFirst({
    where: { servicoId, servico: { empresaId: req.empresaId! }, proposta: { empresaId: req.empresaId! },
      cotacoesQap: { not: Prisma.DbNull }, NOT: { cotacoesQap: { equals: [] } } },
    orderBy: [{ createdAt: "desc" }, { itempropostaid: "desc" }],
    select: { cotacoesQap: true, createdAt: true },
  });
  res.json(item);
}

export async function marcarItemComprado(req: Request, res: Response) {
  if (!["ADMIN", "SUPER_ADMIN", "FINANCEIRO"].includes(req.usuario!.role)) {
    res.sendStatus(403);
    return;
  }
  const itemId = Number(req.params.id);
  if (!Number.isSafeInteger(itemId) || itemId < 1 || typeof req.body.comprado !== "boolean") {
    res.sendStatus(400);
    return;
  }
  try {
    const resultado = await prisma.itemProposta.updateMany({
      where: { itempropostaid: itemId, proposta: { empresaId: req.empresaId!, status: "APROVADA" } },
      data: { compradoEmQap: req.body.comprado ? new Date() : null },
    });
    res.sendStatus(resultado.count ? 204 : 404);
  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
}

export async function atualizarLimiteDesconto(req: Request, res: Response) {
  const limite = req.body.limite;
  if (typeof limite !== "number" || !Number.isFinite(limite) || limite < 0 || limite > 100 ||
    Math.abs(limite * 100 - Math.round(limite * 100)) > 1e-6) {
    res.status(400).json({error: "Informe um limite entre 0% e 100%, com até duas casas decimais."});
    return;
  }
  const atualizadas = await prisma.$executeRaw`
    UPDATE "Empresa"
    SET "configuracaoSistema" = COALESCE("configuracaoSistema", '{}'::jsonb) ||
      jsonb_build_object('qapDescontoPct', ${limite}::numeric)
    WHERE "empresaid" = ${req.empresaId!}
      AND "configuracaoSistema" ->> 'perfil' = 'QAP'
  `;
  res.sendStatus(atualizadas ? 204 : 404);
}
