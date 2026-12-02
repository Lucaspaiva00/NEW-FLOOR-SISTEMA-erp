import { cotacaoEscolhidaQap } from "./dadosComerciaisQap.service";
import { Prisma } from "@prisma/client";

export class ErroPrecoQap extends Error {}

type ItemComercial = {
  itempropostaid?: number;
  servicoId: number;
  quantidade: number;
  cotacoesQap?: Prisma.InputJsonValue;
  desconto?: number;
  acrescimo?: number;
  valorUnitario?: number;
  subtotal?: number;
  custoComercial?: Prisma.Decimal;
  precoBaseComercial?: Prisma.Decimal;
};

export async function precificarItensQap(
  db: Prisma.TransactionClient,
  empresaId: number,
  itens: ItemComercial[],
  intermediacao: unknown,
  propostaId?: number,
) {
  if (!Array.isArray(itens) || !itens.length) throw new ErroPrecoQap("Adicione produtos à proposta.");
  const ids = [...new Set(itens.map(item => Number(item.servicoId)))];
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new ErroPrecoQap("Selecione os produtos do catálogo.");
  const produtos = await db.servico.findMany({
    where: { empresaId, servicoid: { in: ids }, dadosMaterial: { not: Prisma.DbNull } },
  });
  const anteriores = propostaId ? await db.itemProposta.findMany({ where: { propostaId } }) : [];
  const taxa = new Prisma.Decimal(
    intermediacao && typeof intermediacao === "object" && "comissao" in intermediacao
      ? Number(intermediacao.comissao) : 0,
  ).div(100);

  for (const item of itens) {
    const produto = produtos.find(row => row.servicoid === Number(item.servicoId));
    const anterior = anteriores.find(row => row.itempropostaid === Number(item.itempropostaid) && row.servicoId === produto?.servicoid);
    if (!produto || (!produto.ativo && !anterior)) throw new ErroPrecoQap("Selecione um produto ativo do catálogo.");
    if (item.cotacoesQap === undefined && anterior?.cotacoesQap != null) item.cotacoesQap = anterior.cotacoesQap;
    const material = produto.dadosMaterial as { precos?: { padrao?: { valor?: number } } };
    const escolhida = cotacaoEscolhidaQap(item.cotacoesQap);
    const removeuEscolha = cotacaoEscolhidaQap(anterior?.cotacoesQap) && !escolhida;
    const custoCatalogo = (removeuEscolha ? null : anterior?.custoComercial) ?? produto.custo;
    const custo = escolhida ? new Prisma.Decimal(escolhida.valor) : custoCatalogo;
    if (!custo?.isPositive()) throw new ErroPrecoQap(`Informe o custo do produto ${produto.nome} no catálogo.`);
    const precoPadrao = Number(material?.precos?.padrao?.valor || 0);
    const precoBase = (anterior?.precoBaseComercial ?? (precoPadrao > 0
      ? new Prisma.Decimal(precoPadrao)
      : (produto.custo ?? custo).mul(new Prisma.Decimal(1).add(new Prisma.Decimal(produto.margemLucro ?? 0).div(100))))).toDecimalPlaces(2);
    const quantidade = Number(item.quantidade);
    const desconto = Number(item.desconto ?? 0);
    const acrescimo = Number(item.acrescimo ?? 0);
    if (!Number.isFinite(quantidade) || quantidade <= 0 || !Number.isFinite(desconto) || desconto < 0
      || !Number.isFinite(acrescimo) || acrescimo < 0) throw new ErroPrecoQap("Confira as quantidades e os ajustes dos itens.");
    const valor = precoBase.div(new Prisma.Decimal(1).sub(taxa)).toDecimalPlaces(2);
    const limiteDesconto = valor.mul(quantidade).mul(0.03).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
    if (new Prisma.Decimal(desconto).gt(limiteDesconto)) {
      throw new ErroPrecoQap(`O desconto de ${produto.nome} está acima do limite de 3% (${limiteDesconto.toFixed(2)} reais).`);
    }
    const subtotal = valor.mul(quantidade).sub(desconto).add(acrescimo).toDecimalPlaces(2);
    if (subtotal.isNegative()) throw new ErroPrecoQap("O desconto não pode deixar o total do item negativo.");
    item.custoComercial = custo;
    item.precoBaseComercial = precoBase;
    item.valorUnitario = valor.toNumber();
    item.subtotal = subtotal.toNumber();
  }
}
