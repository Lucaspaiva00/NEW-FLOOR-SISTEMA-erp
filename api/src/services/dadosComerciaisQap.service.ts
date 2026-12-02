import { Prisma } from "@prisma/client";

export function normalizarCotacoesQap(valor: unknown) {
  if (!Array.isArray(valor) || valor.length > 30) throw Error("Informe até 30 cotações por item.");
  if (valor.filter(cotacao => cotacao?.selecionada === true).length > 1) throw Error("Escolha apenas uma cotação por item.");
  return valor.map(cotacao => {
    const fornecedor = String(cotacao?.fornecedor ?? "").trim().slice(0, 200);
    const valor = Number(cotacao?.valor);
    if (!fornecedor || !Number.isFinite(valor) || valor <= 0 || valor > 99999999.99) {
      throw Error("Cada cotação precisa de um fornecedor e um custo maior que zero.");
    }
    const prazo = cotacao.prazo === "" || cotacao.prazo == null ? null : Number(cotacao.prazo);
    if (prazo !== null && (!Number.isSafeInteger(prazo) || prazo < 0 || prazo > 3650)) throw Error("Informe um prazo de 0 a 3650 dias.");
    const disponibilidade = String(cotacao.disponibilidade ?? "").trim().slice(0, 120);
    return { fornecedor, valor: new Prisma.Decimal(valor).toDecimalPlaces(2).toNumber(),
      prazo, disponibilidade, selecionada: cotacao.selecionada === true };
  });
}

export function normalizarTransportadorQap(valor: any) {
  if (valor == null) return Prisma.DbNull;
  const nome = String(valor.nome ?? "").trim().slice(0, 200);
  const fretePorConta = String(valor.fretePorConta ?? "").trim();
  const volumes = valor.volumes === "" || valor.volumes == null ? null : Number(valor.volumes);
  if (!["", "CIF", "FOB", "Sem frete"].includes(fretePorConta)) throw Error("Confira a modalidade do frete.");
  if (volumes !== null && (!Number.isSafeInteger(volumes) || volumes < 0 || volumes > 999999)) {
    throw Error("Informe uma quantidade de volumes válida.");
  }
  return nome || fretePorConta || volumes !== null ? { nome, fretePorConta, volumes } : Prisma.DbNull;
}

export function cotacaoEscolhidaQap(cotacoes: unknown) {
  if (!Array.isArray(cotacoes)) return undefined;
  return cotacoes.find(cotacao => cotacao?.selecionada === true) as
    { fornecedor: string; valor: number; prazo: number | null; disponibilidade: string } | undefined;
}
