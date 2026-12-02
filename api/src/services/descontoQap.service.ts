import { Prisma } from "@prisma/client";
import { ErroPrecoQap } from "./precosQap.service";

export function validarDescontoQap(
  itens: { quantidade: number; valorUnitario: number; desconto?: number }[],
  totalInformado: unknown, justificativaInformada: unknown, administrador: boolean, limitePct = 3,
) {
  const descontoTotalQap = Number(totalInformado ?? 0);
  const justificativaDescontoQap = String(justificativaInformada ?? "").trim().slice(0, 500);
  if (!Number.isFinite(descontoTotalQap) || descontoTotalQap < 0 ||
    Math.abs(descontoTotalQap * 100 - Math.round(descontoTotalQap * 100)) > 1e-6) {
    throw new ErroPrecoQap("Informe um valor de desconto total válido.");
  }
  const bruto = itens.reduce((total, item) => total.add(new Prisma.Decimal(item.valorUnitario).mul(item.quantidade)), new Prisma.Decimal(0));
  const descontos = itens.reduce((total, item) => total.add(item.desconto || 0), new Prisma.Decimal(descontoTotalQap));
  if (descontos.gt(bruto)) throw new ErroPrecoQap("O desconto não pode superar o valor dos produtos.");
  if (!administrador && descontos.gt(bruto.mul(limitePct).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN))) {
    throw new ErroPrecoQap(`O desconto acima de ${limitePct}% precisa ser aplicado por um administrador.`);
  }
  if (descontos.gt(0) && !justificativaDescontoQap) throw new ErroPrecoQap("Informe a justificativa do desconto.");
  return { descontoTotalQap, justificativaDescontoQap: descontos.gt(0) ? justificativaDescontoQap : null };
}

export const LIMITE_VENDEDOR_QAP = 3;

type ItemBaseDesconto = {
  servicoId?: unknown;
  quantidade: unknown;
  valorUnitario: unknown;
  desconto?: unknown;
  acrescimo?: unknown;
};

export function baseAutorizacaoQap(clienteId: number, itens: ItemBaseDesconto[]) {
  return JSON.stringify([clienteId, itens.map(i => [
    Number(i.servicoId ?? 0), Number(i.quantidade), Number(i.valorUnitario),
    Number(i.desconto ?? 0), Number(i.acrescimo ?? 0),
  ].join(":")).sort()]);
}

export type SolicitacaoDescontoQap = {
  status: "PENDENTE" | "APROVADA" | "REJEITADA";
  percentual: number;
  valor: number;
  descontoAcumulado: number;
  justificativa: string;
  base: string;
  solicitanteId: number;
  solicitante: string;
  criadoEm: string;
  decididoPor?: string;
  decididoEm?: string;
};
