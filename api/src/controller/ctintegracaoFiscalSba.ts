import { Request, Response } from "express";
import prisma from "../prisma";
import {consultarStatusNfeSba, consultarStatusNfeNewFloor} from "../services/statusNfeSba.service";

/**
 * Checagem somente leitura, exclusiva da SBA. Não usa token Focus e não
 * tenta transmitir documentos fiscais. Os indicadores permitem preparar
 * a integração direta à SEFIN Nacional sem interferir em outros tenants.
 */
export const diagnosticoFiscalSba = async (req: Request, res: Response): Promise<void> => {
  if (req.configuracaoSistema?.perfil !== "SBA" || !req.empresaId) {
    res.status(403).json({ error: "Diagnóstico disponível somente para o perfil SBA." });
    return;
  }
  try {
    const empresa = await prisma.empresa.findFirst({
      where: { empresaid: req.empresaId, slug: "sba", ativo: true },
      select: { empresaid: true },
    });
    if (!empresa) {
      res.status(403).json({ error: "Empresa não autorizada." });
      return;
    }
    const emissoras = await prisma.empresaFiscal.findMany({
      where: { empresaId: req.empresaId, ativo: true },
      select: {
        empresafiscalid: true, cnpj: true, razaoSocial: true, inscricaoMunicipal: true,
        codigoMunicipioIbge: true, certificadoCriptografado: true,
        regimeTributario: true, regimeApuracaoSimples: true, padraoNfse: true,
      },
      orderBy: { empresafiscalid: "asc" },
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({
      perfil: "SBA",
      nfsen: { destino: "SEFIN_NACIONAL_DIRETO", operacional: true, homologacaoDisponivel: true, producaoDisponivel: true,
        mensagem: "NFS-e em produção disponível para propostas da SBA após conferência dos dados, assinatura A1, XSD e confirmação explícita. Sem reenvio automático." },
      materiais: { destino: "SIEG_EMISSOR", operacional: false,
        mensagem: "NF-e de materiais: emita na SIEG e importe o XML autorizado no ERP, vinculando à proposta. A SIEG confirmou ausência de API de emissão (MS-00826719)." },
      emissoras: emissoras.map(f => ({
        id: f.empresafiscalid,
        razaoSocial: f.razaoSocial,
        identificacaoCnpj: String(f.cnpj || "").replace(/\D/g, "").slice(-4),
        dados: {
          inscricaoMunicipal: Boolean(f.inscricaoMunicipal),
          codigoMunicipioIbge: /^\d{7}$/.test(String(f.codigoMunicipioIbge || "")),
          certificadoA1: Boolean(f.certificadoCriptografado),
          regimeTributario: Boolean(f.regimeTributario),
          apuracaoSimples: f.regimeApuracaoSimples != null,
          padraoNacional: f.padraoNfse === "NACIONAL",
        },
      })),
    });
  } catch (e) {
    console.error("Diagnóstico SBA:", e);
    res.status(500).json({ error: "Não foi possível verificar os pré-requisitos fiscais da SBA." });
  }
};

export const conferirSefazSpSba = async (req: Request, res: Response): Promise<void> => {
  if (req.empresaId !== 2 || req.configuracaoSistema?.perfil !== 'SBA') {
    res.status(403).json({error: 'Consulta disponível somente na SBA.'});
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({error: 'Emissora inválida.'});
    return;
  }
  try {
    const emissora = await prisma.empresaFiscal.findFirst({
      where: {empresafiscalid: id, empresaId: 2, ativo: true, empresa: {slug: 'sba', ativo: true}},
    });
    if (!emissora) {
      res.status(404).json({error: 'Emissora ativa não encontrada na SBA.'});
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(await consultarStatusNfeSba(emissora));
  } catch (erro: any) {
    const status = [403, 422, 502].includes(erro?.statusCode) ? erro.statusCode : 502;
    res.status(status).json({error: status === 502 && !erro?.statusCode
      ? 'Não foi possível consultar a SEFAZ-SP em homologação.'
      : erro.message});
  }
};

export const conferirSefazSpNewFloor = async (req: Request, res: Response): Promise<void> => {
  if (req.empresaId !== 1) {
    res.status(403).json({ error: 'Consulta disponível somente na New Floor.' });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: 'Selecione uma emissora válida.' });
    return;
  }
  try {
    if (!await prisma.empresa.findFirst({
      where: { empresaid: 1, slug: 'new-floor', ativo: true }, select: { empresaid: true },
    })) {
      res.status(403).json({ error: 'Consulta disponível somente na New Floor.' });
      return;
    }
    const emissora = await prisma.empresaFiscal.findFirst({
      where: { empresafiscalid: id, empresaId: 1, ativo: true },
    });
    if (!emissora) {
      res.status(404).json({ error: 'Emissora ativa não encontrada.' });
      return;
    }
    const resultado = await consultarStatusNfeNewFloor(emissora);
    res.setHeader('Cache-Control', 'no-store');
    res.json(resultado);
  } catch (erro: any) {
    res.status(erro.statusCode || 502).json({ error: erro.message || 'Falha na consulta à SEFAZ-SP.' });
  }
};
