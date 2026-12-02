import { Prisma } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import prisma from "../prisma";

export function apenasQap(req: Request, res: Response, next: NextFunction) {
  if (!req.empresaId || req.configuracaoSistema?.perfil !== "QAP") {
    res.status(403).json({ error: "Recurso disponível apenas para a QAP." });
    return;
  }
  next();
}

function comissaoValida(valor: unknown) {
  if ((typeof valor !== "number" && typeof valor !== "string") || String(valor).trim() === "") {
    throw Error("Informe uma comissão válida.");
  }
  const taxa = Number(valor);
  if (!Number.isFinite(taxa) || taxa < 0 || taxa >= 100 || Math.abs(taxa * 100 - Math.round(taxa * 100)) > 1e-8) {
    throw Error("Informe uma comissão de 0 a 99,99%, com até duas casas decimais.");
  }
  return taxa;
}

export async function prepararIntermediacao(empresaId: number, valor: unknown, podeAjustar = true) {
  if (valor === null) return Prisma.DbNull;
  if (!valor || typeof valor !== "object" || !("id" in valor) || !("comissao" in valor)) {
    throw Error("Selecione o mecânico intermediário.");
  }
  const id = Number(valor.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw Error("Selecione um mecânico válido.");
  const mecanico = await prisma.mecanico.findFirst({ where: { id, empresaId } });
  if (!mecanico) throw Error("Mecânico não encontrado nesta empresa.");
  return { id, nome: mecanico.nome, comissao: podeAjustar ? comissaoValida(valor.comissao) : Number(mecanico.comissao) };
}

export async function listar(req: Request, res: Response) {
  const mecanicos = await prisma.mecanico.findMany({
    where: { empresaId: req.empresaId! },
    orderBy: { nome: "asc" },
  });
  res.json(mecanicos);
}

export async function salvar(req: Request, res: Response) {
  try {
    const empresaId = req.empresaId!;
    const nome = String(req.body.nome ?? "").trim();
    const cnpj = String(req.body.cnpj ?? "").replace(/\D/g, "");
    if (!nome || (cnpj && cnpj.length !== 14)) throw Error("Informe o nome do mecânico.");
    const data = { nome, ...(cnpj ? { cnpj } : {}), comissao: comissaoValida(req.body.comissao) };
    if (req.params.id) {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) throw Error("Mecânico inválido.");
      const result = await prisma.mecanico.updateMany({ where: { id, empresaId }, data });
      if (!result.count) {
        res.status(404).json({ error: "Mecânico não encontrado." });
        return;
      }
      res.sendStatus(204);
      return;
    }
    res.status(201).json(await prisma.mecanico.create({ data: { ...data, empresaId } }));
  } catch (error) {
    const duplicado = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    res.status(duplicado ? 409 : 400).json({
      error: duplicado ? "Este CNPJ já está cadastrado." : (error as Error).message,
    });
  }
}
