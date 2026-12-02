import { Prisma } from "@prisma/client";

type Venda = {
  subtotal: Prisma.Decimal;
  frete: Prisma.Decimal | null;
  intermediacaoMecanico: Prisma.JsonValue;
  custosRealizadosQap?: Prisma.JsonValue;
  vendedor: { vendedorid: number; nome: string } | null;
  criadorComercialNome: string | null;
  itens: { quantidade: Prisma.Decimal; custoComercial: Prisma.Decimal | null }[];
};

const centavos = (valor: Prisma.Decimal) => valor.mul(100).toDecimalPlaces(0).toNumber();
const reais = (valor: number) => valor / 100;

export function resumirVendasQap(vendas: Venda[]) {
  let produtos = 0, freteCobrado = 0, receitaComCusto = 0, custo = 0, comissao = 0, semCusto = 0;
  let resultadoRealizado = 0, previstoComparavel = 0, vendasRealizadas = 0;
  const vendedores = new Map<string, { nome: string; vendas: number; total: number }>();
  for (const venda of vendas) {
    const subtotal = centavos(venda.subtotal);
    produtos += subtotal;
    freteCobrado += venda.frete ? centavos(venda.frete) : 0;
    const nome = venda.vendedor?.nome || venda.criadorComercialNome;
    if (nome) {
      const chave = venda.vendedor ? `vendedor:${venda.vendedor.vendedorid}` : `criador:${nome}`;
      const vendedor = vendedores.get(chave) || { nome, vendas: 0, total: 0 };
      vendedor.vendas++;
      vendedor.total += subtotal;
      vendedores.set(chave, vendedor);
    }

    if (!venda.itens.length || venda.itens.some(item => !item.custoComercial?.gt(0))) {
      semCusto++;
      continue;
    }
    const intermediacao = venda.intermediacaoMecanico;
    const taxa = intermediacao && typeof intermediacao === "object" && "comissao" in intermediacao
      ? Number(intermediacao.comissao) : 0;
    const custoVenda = venda.itens.reduce((total, item) =>
      total.add(item.custoComercial!.mul(item.quantidade)), new Prisma.Decimal(0));
    receitaComCusto += subtotal;
    const custoEmCentavos = centavos(custoVenda);
    const comissaoEmCentavos = centavos(venda.subtotal.mul(taxa).div(100));
    custo += custoEmCentavos;
    comissao += comissaoEmCentavos;
    const real = venda.custosRealizadosQap as { pecas: number; frete: number; vendedor: number; mecanico?: number } | null;
    if (real && [real.pecas, real.frete, real.vendedor].every(Number.isFinite)) {
      const receita = subtotal + (venda.frete ? centavos(venda.frete) : 0);
      previstoComparavel += receita - custoEmCentavos - comissaoEmCentavos;
      resultadoRealizado += receita - centavos(new Prisma.Decimal(real.pecas).add(real.frete).add(real.vendedor)) - (real.mecanico == null ? comissaoEmCentavos : centavos(new Prisma.Decimal(real.mecanico)));
      vendasRealizadas++;
    }
  }

  const resultado = receitaComCusto - custo - comissao;
  return {
    produtos: reais(produtos), freteCobrado: reais(freteCobrado), entregues: vendas.length,
    receitaComCusto: reais(receitaComCusto), custo: reais(custo), comissao: reais(comissao),
    resultado: vendas.length > semCusto ? reais(resultado) : null, semCusto,
    vendasRealizadas, resultadoRealizado: vendasRealizadas ? reais(resultadoRealizado) : null,
    previstoComparavel: vendasRealizadas ? reais(previstoComparavel) : null,
    markup: custo ? receitaComCusto / custo : null,
    margem: receitaComCusto ? resultado / receitaComCusto * 100 : null,
    vendedores: [...vendedores.values()]
      .sort((a, b) => b.total - a.total || b.vendas - a.vendas || a.nome.localeCompare(b.nome, "pt-BR"))
      .slice(0, 5).map(v => ({ ...v, total: reais(v.total) })),
  };
}
