import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import prisma from "../prisma";
import { conectarSantander, dataBrasilia, dadosBoletoSantander, ErroBoleto, notaElegivelSantander, payloadSantander } from "../services/santanderBoleto.service";

export const resumoBoletoSantander = {
  vencimento: true, valor: true, nossoNumero: true, linhaDigitavel: true, codigoBarras: true,
} as const;

export async function processarBoletoSantander(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (req.empresaId !== 1 || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
      throw new ErroBoleto("NFS-e indisponível para o sandbox Santander.", 404);
    }
    const nota = await prisma.notaFiscal.findFirst({
      where: { notafiscalid: id, empresaId: req.empresaId },
      include: { boletoSantander: true },
    });
    if (!nota || !notaElegivelSantander(nota)) {
      throw new ErroBoleto("NFS-e indisponível para o sandbox Santander.", 404);
    }

    const existente = nota.boletoSantander;
    if (existente?.linhaDigitavel) {
      const { vencimento, valor, nossoNumero, linhaDigitavel, codigoBarras } = existente;
      res.json({ vencimento, valor, nossoNumero, linhaDigitavel, codigoBarras });
      return;
    }

    const consultar = req.body?.acao === "consultar";
    if (consultar !== Boolean(existente)) {
      throw new ErroBoleto(existente ? "Já existe uma solicitação. Reabra a nota para consultar o boleto." : "Ainda não há boleto para consultar.", 409);
    }

    const banco = await conectarSantander();
    let boleto;
    let retorno;
    if (existente) {
      if (existente.workspace !== banco.workspace || existente.convenio !== banco.convenio) {
        throw new ErroBoleto("O workspace e o convênio devem corresponder ao registro original.", 409);
      }
      boleto = existente;
      const chave = ["TST" + boleto.nossoNumero, boleto.emissao, "T", boleto.convenio, boleto.nossoNumero].join(".");
      retorno = await banco.consultar(chave);
    } else {
      const payload = payloadSantander(nota, req.body?.vencimento, dataBrasilia(), banco.convenio, banco.nossoNumero);
      // A reserva única precede o POST. Se a resposta se perder, a próxima ação consulta a mesma referência.
      boleto = await prisma.boletoSantander.create({
        data: { notaId: id, workspace: banco.workspace, convenio: banco.convenio, nossoNumero: banco.nossoNumero,
          emissao: payload.issueDate, vencimento: payload.dueDate, valor: payload.nominalValue },
      });
      retorno = await banco.registrar(payload);
    }
    const dados = dadosBoletoSantander(retorno, { ...boleto, valor: boleto.valor.toFixed(2) });
    res.json(await prisma.boletoSantander.update({ where: { notaId: id }, data: dados, select: resumoBoletoSantander }));
  } catch (error) {
    if (error instanceof ErroBoleto) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      res.status(409).json({ error: "Referência Santander já reservada. Reabra a nota para consultar a solicitação existente." });
      return;
    }
    res.status(500).json({ error: "Falha ao processar o boleto Santander no ERP." });
  }
}
