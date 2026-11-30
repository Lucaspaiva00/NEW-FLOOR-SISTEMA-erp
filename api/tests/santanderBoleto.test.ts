import test from "node:test";
import assert from "node:assert/strict";
import { Prisma, type NotaFiscal } from "@prisma/client";
import { dataBrasilia, dadosBoletoSantander, notaElegivelSantander, payloadSantander } from "../src/services/santanderBoleto.service";

const nota = {
  notafiscalid: 501, empresaId: 1, empresaFiscalId: 7, tipo: "NFSE", status: "AUTORIZADA", numero: "782",
  valorTotal: new Prisma.Decimal(1), destinatarioNome: "Pagador de Teste", destinatarioCnpj: "12.345.678/0001-99",
  destinatarioEndereco: "Rua de Teste", destinatarioNumero: "123", destinatarioBairro: "Centro",
  destinatarioCidade: "São Paulo", destinatarioEstado: "SP", destinatarioCep: "01000-000",
} as NotaFiscal;

test("restringe o piloto à NFS-e autorizada, à emissora e ao valor configurados", () => {
  process.env.SANTANDER_SANDBOX_NOTA_ID = "501";
  process.env.SANTANDER_SANDBOX_EMISSORA_ID = "7";
  process.env.SANTANDER_SANDBOX_VALOR = "1.00";
  assert.equal(notaElegivelSantander(nota), true);
  for (const variacao of [
    { empresaId: 2 }, { notafiscalid: 502 }, { empresaFiscalId: 8 },
    { status: "RASCUNHO" }, { tipo: "NFE" }, { valorTotal: new Prisma.Decimal(2) },
  ]) {
    assert.equal(notaElegivelSantander({ ...nota, ...variacao } as NotaFiscal), false);
  }
});

test("monta cobrança de teste com valor da nota, NSU de teste e vencimento explícito", () => {
  assert.equal(dataBrasilia(new Date("2026-12-01T01:30:00Z")), "2026-11-30");
  const dados = payloadSantander(nota, "2026-12-07", "2026-11-30", "456", "123");
  assert.equal(dados.nominalValue, "1.00");
  assert.equal(dados.payer.documentType, "CNPJ");
  assert.equal(dados.payer.zipCode, "01000-000");
  assert.equal(dados.environment, "TESTE");
  assert.equal(dados.nsuCode, "TST123");
  assert.equal(dados.bankNumber, "123");
  assert.equal(dados.dueDate, "2026-12-07");
  assert.throws(() => payloadSantander(nota, "2027-02-30", "2026-11-30", "456", "123"), /vencimento/);
  assert.throws(() => payloadSantander(nota, "2026-11-30", "2026-11-30", "456", "123"), /vencimento/);
  assert.throws(() => payloadSantander({ ...nota, destinatarioCep: null }, "2026-12-07", "2026-11-30", "456", "123"), /CEP/);
});

test("só confirma resposta Santander vinculada à mesma referência, valor e vencimento", () => {
  const esperado = { nossoNumero: "123", valor: "1.00", vencimento: "2026-12-07" };
  const retorno = { bankNumber: "00123", nominalValue: 1, dueDate: esperado.vencimento,
    digitableLine: "033" + "1".repeat(44), barCode: "033" + "2".repeat(41) };
  assert.equal(dadosBoletoSantander(retorno, esperado).linhaDigitavel, retorno.digitableLine);
  assert.equal(dadosBoletoSantander({ ...retorno, barCode: undefined, barcode: retorno.barCode }, esperado).codigoBarras, retorno.barCode);
  assert.throws(() => dadosBoletoSantander({ ...retorno, nominalValue: "1.01" }, esperado), /divergentes/);
  assert.throws(() => dadosBoletoSantander({ ...retorno, bankNumber: "124" }, esperado), /divergentes/);
  assert.throws(() => dadosBoletoSantander({ ...retorno, digitableLine: null }, esperado), /incompletos/);
});
