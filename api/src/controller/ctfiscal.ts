import {comNfeNewFloorAssinada,montarNfeNewFloor,nfeNewFloor,transmitirNfeNewFloor} from '../services/nfeNewFloor.service';
import {sendEmail} from '../services/email.service';
import {gerarDanfseSba} from '../services/danfseSba.service';
import {lerRetornoSefinSba} from '../services/sefinTransmissaoSba.service';
import {cancelarProducaoNacional,consultarCancelamentoNacional} from './ctcancelamentoSba';
import {notaDiretaNacional,emissoraNewFloorNacional,emissoraPaivaNacional,CNPJ_PAIVA_TECH} from '../services/nfseDiretaNewFloor.service';
import {montarDpsProducaoNewFloor} from '../services/dpsProducaoSba.service';
import {prepararProducaoNacional,transmitirProducaoNacional,consultarProducaoNacional,xmlAutorizadoProducaoNacional,pdfAutorizadoProducaoNacional} from './ctproducaoSba';
import { notaElegivelSantander } from "../services/santanderBoleto.service";
import { resumoBoletoSantander } from "./ctboletoSantander";
import {montarDpsProducaoSba} from '../services/dpsProducaoSba.service';
import {montarDpsPreviaSba} from "../services/dpsXmlSba.service";
import {consultarHomologacaoSba} from "./cttransmissaoSba";
import {notaComPadroesNewFloor} from "../services/newFloorFiscalPadroes.service";
import {valoresNotaFinanceiro,sincronizarFinanceiroNota} from "../services/fiscalFinanceiro.service";
import {validarPlanoRecebimento} from "../services/planoRecebimento.service";
import {Prisma} from "@prisma/client";
import {conferirNotaFiscal} from "../services/fiscalValidacao.service";
import {resolverConfiguracao} from "../services/configuracaoSistema.service";
import {metadataFaturamentoExterno} from "../services/faturamentoExterno.service";
import {notaComMunicipioIBGE} from "../services/ibgeMunicipioFiscal.service";
import {validarParametrosRascunhoSba} from "../services/parametrosDpsSba.service";
import {aplicarPadroesEmNotaSba} from "../services/padroesFiscaisSba.service";

import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { TipoDocumentoFiscal } from "@prisma/client";
import prisma from "../prisma";
import {
  buildFocusPayload,
  cancelarNaFocus,
  consultarNaFocus,
  emitirNaFocus,
  enviarEmailExtraNaFocus,
  emitirCartaCorrecaoNaFocus,
  parseFocusResult,
} from "../services/focusNfe.service";

function numberOr(value: any, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function intOr(value: any, fallback = 0): number {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullable(value: any): any {
  return value === "" || value === undefined ? null : value;
}

function parseJson(value: any): any {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(String(value));
  } catch {
    throw new Error("JSON adicional inválido.");
  }
}

function semTokens(empresa: any) {
  const { tokenHomologacao, tokenProducao, certificadoCriptografado, ...safe } = empresa;
  return {
    ...safe,
    portalNacionalNewFloor: process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL === "true" && emissoraNewFloorNacional(empresa),
    portalNacionalPaiva: emissoraPaivaNacional(empresa),
    temCertificado: Boolean(certificadoCriptografado),
    temTokenHomologacao: Boolean(tokenHomologacao),
    temTokenProducao: Boolean(tokenProducao),
  };
}

/** Exclusivo SBA: Portal Nacional/SIEG, nunca Focus. */
function empresaDataSba(body: any, existente?: any) {
  const dados = empresaData(body, existente);
  return {
    ...dados,
    provedor: "PORTAL_NACIONAL_DIRETO",
    padraoNfse: "NACIONAL" as const,
    tokenHomologacao: null,
    tokenProducao: null,
  };
}

function validarNotaPaiva(req: Request) {
  if (req.empresaId !== 3) return;
  if (req.body.tipo !== "NFSE") {
    throw Object.assign(Error("A Paiva Tech emite somente NFS-e de serviços."), { statusCode: 422 });
  }
}

function empresaDataPaiva(body: any, existente?: any) {
  if (String(body.cnpj || "").replace(/\D/g, "") !== CNPJ_PAIVA_TECH) {
    throw Object.assign(Error("Informe o CNPJ da Paiva Tech para cadastrar a emissora."), { statusCode: 422 });
  }
  return empresaDataSba(body, existente);
}

function empresaData(body: any, existente?: any) {
  const tokenHomologacao = body.tokenHomologacao;
  const tokenProducao = body.tokenProducao;

  return {
    razaoSocial: body.razaoSocial,
    nomeFantasia: nullable(body.nomeFantasia),
    cnpj: String(body.cnpj || "").replace(/\D/g, ""),
    inscricaoEstadual: nullable(body.inscricaoEstadual),
    inscricaoMunicipal: nullable(body.inscricaoMunicipal),
    regimeTributario: intOr(body.regimeTributario, 1),
    ...(body.regimeApuracaoSimples!==undefined?{regimeApuracaoSimples:body.regimeApuracaoSimples===""||body.regimeApuracaoSimples==null?null:intOr(body.regimeApuracaoSimples)}:{}),
    ...(body.cnaesSecundarios !== undefined ? {cnaesSecundarios: String(body.cnaesSecundarios||"").slice(0,10000)} : {}),
    cnae: nullable(body.cnae),
    cep: nullable(body.cep),
    endereco: nullable(body.endereco),
    numero: nullable(body.numero),
    complemento: nullable(body.complemento),
    bairro: nullable(body.bairro),
    cidade: nullable(body.cidade),
    estado: nullable(body.estado)?.toUpperCase(),
    codigoMunicipioIbge: nullable(body.codigoMunicipioIbge),
    telefone: nullable(body.telefone),
    email: nullable(body.email),
    ambiente: body.ambiente || "HOMOLOGACAO",
    provedor: body.provedor || "FOCUS_NFE",
    tokenHomologacao:
      tokenHomologacao === "" || tokenHomologacao === undefined
        ? existente?.tokenHomologacao ?? null
        : tokenHomologacao,
    tokenProducao:
      tokenProducao === "" || tokenProducao === undefined
        ? existente?.tokenProducao ?? null
        : tokenProducao,
    padraoNfse: body.padraoNfse || "MUNICIPAL",
    serieNfe: nullable(body.serieNfe),
    serieNfse: nullable(body.serieNfse),
    naturezaOperacaoNfe: nullable(body.naturezaOperacaoNfe),
    naturezaOperacaoNfse: nullable(body.naturezaOperacaoNfse) || "1",
    regimeEspecialTributacaoNfse: nullable(body.regimeEspecialTributacaoNfse),
    optanteSimplesNacional: body.optanteSimplesNacional !== false,
    incentivadorCultural: Boolean(body.incentivadorCultural),
    itemListaServicoPadrao: nullable(body.itemListaServicoPadrao),
    codigoTributarioMunicipal: nullable(body.codigoTributarioMunicipal),
    aliquotaIssPadrao:
      body.aliquotaIssPadrao === "" || body.aliquotaIssPadrao == null
        ? null
        : numberOr(body.aliquotaIssPadrao),
    cfopDentroEstado: nullable(body.cfopDentroEstado),
    cfopForaEstado: nullable(body.cfopForaEstado),
    ncmPadrao: nullable(body.ncmPadrao),
    unidadePadrao: nullable(body.unidadePadrao) || "UN",
    icmsOrigemPadrao:
      body.icmsOrigemPadrao === "" || body.icmsOrigemPadrao == null
        ? null
        : intOr(body.icmsOrigemPadrao),
    icmsSituacaoTributariaPadrao: nullable(body.icmsSituacaoTributariaPadrao),
    pisSituacaoTributariaPadrao: nullable(body.pisSituacaoTributariaPadrao),
    cofinsSituacaoTributariaPadrao: nullable(body.cofinsSituacaoTributariaPadrao),
    informacoesAdicionaisPadrao: nullable(body.informacoesAdicionaisPadrao),
    ativo: body.ativo !== false,
  };
}

function itemData(item: any) {
  const quantidade = numberOr(item.quantidade, 1);
  const valorUnitario = numberOr(item.valorUnitario, 0);
  const valorBruto =
    item.valorBruto === undefined || item.valorBruto === null || item.valorBruto === ""
      ? quantidade * valorUnitario
      : numberOr(item.valorBruto, 0);

  return {
    codigo: nullable(item.codigo),
    descricao: item.descricao,
    ncm: nullable(item.ncm),
    cest: nullable(item.cest),
    cfop: nullable(item.cfop),
    unidade: item.unidade || "UN",
    quantidade,
    valorUnitario,
    valorBruto,
    valorDesconto: numberOr(item.valorDesconto, 0),
    icmsOrigem:
      item.icmsOrigem === "" || item.icmsOrigem == null
        ? null
        : intOr(item.icmsOrigem),
    icmsSituacaoTributaria: nullable(item.icmsSituacaoTributaria),
    icmsModalidadeBaseCalculo:
      item.icmsModalidadeBaseCalculo === "" || item.icmsModalidadeBaseCalculo == null
        ? null
        : intOr(item.icmsModalidadeBaseCalculo),
    icmsBaseCalculo:
      item.icmsBaseCalculo === "" || item.icmsBaseCalculo == null
        ? null
        : numberOr(item.icmsBaseCalculo),
    icmsAliquota:
      item.icmsAliquota === "" || item.icmsAliquota == null
        ? null
        : numberOr(item.icmsAliquota),
    icmsValor:
      item.icmsValor === "" || item.icmsValor == null
        ? null
        : numberOr(item.icmsValor),
    pisSituacaoTributaria: nullable(item.pisSituacaoTributaria),
    pisBaseCalculo:
      item.pisBaseCalculo === "" || item.pisBaseCalculo == null
        ? null
        : numberOr(item.pisBaseCalculo),
    pisAliquota:
      item.pisAliquota === "" || item.pisAliquota == null
        ? null
        : numberOr(item.pisAliquota),
    pisValor:
      item.pisValor === "" || item.pisValor == null
        ? null
        : numberOr(item.pisValor),
    cofinsSituacaoTributaria: nullable(item.cofinsSituacaoTributaria),
    cofinsBaseCalculo:
      item.cofinsBaseCalculo === "" || item.cofinsBaseCalculo == null
        ? null
        : numberOr(item.cofinsBaseCalculo),
    cofinsAliquota:
      item.cofinsAliquota === "" || item.cofinsAliquota == null
        ? null
        : numberOr(item.cofinsAliquota),
    cofinsValor:
      item.cofinsValor === "" || item.cofinsValor == null
        ? null
        : numberOr(item.cofinsValor),
    informacoesAdicionais: nullable(item.informacoesAdicionais),
    payloadExtra: parseJson(item.payloadExtra),
  };
}

function totalItens(items: any[]) {
  return items.reduce(
    (sum, item) =>
      sum +
      numberOr(item.valorBruto, numberOr(item.quantidade, 1) * numberOr(item.valorUnitario, 0)) -
      numberOr(item.valorDesconto, 0),
    0,
  );
}

export async function validarVinculosNota(body:any,empresaId:number,clienteId:number){
 const empresa=await prisma.empresaFiscal.findFirst({where:{empresafiscalid:intOr(body.empresaFiscalId),empresaId,ativo:true},select:{empresafiscalid:true}});
 if(!empresa)throw Object.assign(Error('Selecione uma empresa emissora ativa desta empresa.'),{statusCode:400});
 if(body.propostaId){const proposta=await prisma.proposta.findFirst({where:{propostaid:intOr(body.propostaId),empresaId,clienteId},select:{propostaid:true}});if(!proposta)throw Object.assign(Error('Proposta não encontrada para este cliente nesta empresa.'),{statusCode:400});}
}

async function obterCliente(body: any, empresaId: number) {
  const clienteId = intOr(body.clienteId);
  if (!clienteId) throw new Error("Selecione o cliente/tomador da nota.");
  const cliente = await prisma.cliente.findFirst({ where: { clienteid: clienteId, empresaId } });
  if (!cliente) throw new Error("Cliente não encontrado.");
  return cliente;
}

export function emailsNotaNewFloor(primario:any, adicional:any) {
 const validar=(email:string)=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email);
 const emails=[String(primario||"").trim(),String(adicional||"").trim()].filter(Boolean);
 if(emails.some(email=>email.length>254||!validar(email)))throw Object.assign(Error("Informe e-mails válidos para a nota fiscal."),{statusCode:400});
 return [...new Set(emails.map(e=>e.toLowerCase()))].join(";") || null;
}
function notaData(body: any, cliente: any, itens: any[], empresaId?: number) {
  const tipo: TipoDocumentoFiscal = body.tipo === "NFSE" ? "NFSE" : "NFE";
  const valorItens = totalItens(itens);
  const valorProdutos =
    tipo === "NFE" ? numberOr(body.valorProdutos, valorItens) : numberOr(body.valorProdutos, 0);
  const valorServicos =
    tipo === "NFSE" ? numberOr(body.valorServicos, valorItens) : numberOr(body.valorServicos, 0);
  const valorFrete = numberOr(body.valorFrete, 0);
  const valorSeguro = numberOr(body.valorSeguro, 0);
  const valorDesconto = numberOr(body.valorDesconto, 0);
  const valorOutrasDespesas = numberOr(body.valorOutrasDespesas, 0);
  const totalBase = tipo === "NFE" ? valorProdutos : valorServicos;
  const valorTotal =
    body.valorTotal === undefined || body.valorTotal === null || body.valorTotal === ""
      ? totalBase + valorFrete + valorSeguro + valorOutrasDespesas - valorDesconto
      : numberOr(body.valorTotal, 0);

  const financeiro=valoresNotaFinanceiro(valorTotal,body.valorRetencoes);
  const plano=validarPlanoRecebimento(body.planoRecebimento);
  return {
    valorRetencoes:financeiro.retencoes,planoRecebimento:plano||Prisma.DbNull,
    tipo,
    empresaFiscalId: intOr(body.empresaFiscalId),
    clienteId: cliente.clienteid,
    propostaId: body.propostaId ? intOr(body.propostaId) : null,
    numero: nullable(body.numero),
    serie: nullable(body.serie),
    dataEmissao: body.dataEmissao ? new Date(body.dataEmissao) : new Date(),
    naturezaOperacao: nullable(body.naturezaOperacao),
    finalidadeEmissao: intOr(body.finalidadeEmissao, 1),
    consumidorFinal: intOr(body.consumidorFinal, 1),
    presencaComprador: intOr(body.presencaComprador, 9),
    modalidadeFrete: intOr(body.modalidadeFrete, 9),
    indicadorIeDestinatario: intOr(body.indicadorIeDestinatario, 9),
    destinatarioNome:
      (empresaId===1 && String(cliente.razaoSocial||"").trim()) ? cliente.razaoSocial :
      (body.destinatarioNome || cliente.razaoSocial || cliente.nomeFantasia || cliente.responsavel || `Cliente ${cliente.clienteid}`),
    destinatarioCnpj: nullable(body.destinatarioCnpj ?? cliente.cnpj),
    destinatarioCpf: nullable(body.destinatarioCpf ?? cliente.cpf),
    destinatarioIe: nullable(body.destinatarioIe ?? cliente.inscricaoEstadual),
    destinatarioIm: nullable(body.destinatarioIm),
    destinatarioEmail: empresaId===1
      ? emailsNotaNewFloor(body.destinatarioEmail ?? cliente.email1, body.destinatarioEmailAdicional)
      : nullable(body.destinatarioEmail ?? cliente.email1),
    destinatarioTelefone: nullable(body.destinatarioTelefone ?? cliente.telefone1),
    destinatarioCep: nullable(body.destinatarioCep ?? cliente.cep),
    destinatarioEndereco: nullable(body.destinatarioEndereco ?? cliente.endereco),
    destinatarioNumero: nullable(body.destinatarioNumero ?? cliente.numero),
    destinatarioComplemento: nullable(body.destinatarioComplemento ?? cliente.complemento),
    destinatarioBairro: nullable(body.destinatarioBairro ?? cliente.bairro),
    destinatarioCidade: nullable(body.destinatarioCidade ?? cliente.cidade),
    destinatarioEstado: nullable(body.destinatarioEstado ?? cliente.estado),
    destinatarioCodigoMunicipio: nullable(body.destinatarioCodigoMunicipio),
    destinatarioPais: nullable(body.destinatarioPais ?? cliente.pais) || "Brasil",
    valorProdutos,
    valorServicos,
    valorFrete,
    valorSeguro,
    valorDesconto,
    valorOutrasDespesas,
    valorTotal,
    itemListaServico: nullable(body.itemListaServico),
    codigoTributarioMunicipal: nullable(body.codigoTributarioMunicipal),
    cnaeServico: nullable(body.cnaeServico),
    aliquotaIss:
      body.aliquotaIss === "" || body.aliquotaIss == null ? null : numberOr(body.aliquotaIss),
    issRetido: Boolean(body.issRetido),
    codigoObra: nullable(body.codigoObra),
    art: nullable(body.art),
    informacoesAdicionais: nullable(body.informacoesAdicionais),
    payloadExtra: empresaId===2 && tipo==="NFSE"
      ? validarParametrosRascunhoSba(parseJson(body.payloadExtra))
      : parseJson(body.payloadExtra),
  };
}

async function notaCompleta(id: number, empresaId: number) {
  const encontrada = await prisma.notaFiscal.findFirst({
    where: { notafiscalid: id, empresaId },
    include: {
      empresaFiscal: true,
      empresa: {select:{slug:true}},
      cliente: true,
      proposta: true,
      itens: { orderBy: { itemnotafiscalid: "asc" } },
      eventos: { orderBy: { createdAt: "desc" } },
    },
  });
  // Só New Floor/NFS-e Nacional: resolve IBGE pelo município+UF
  // sem modificar o cadastro fiscal salvo no banco.
  return encontrada ? await notaComPadroesNewFloor(await notaComMunicipioIBGE(encontrada)) : null;
}

async function registrarEvento(
  notaFiscalId: number,
  tipo: string,
  status: string | undefined,
  descricao: string | undefined,
  retorno?: any,
  protocolo?: string,
) {
  await prisma.eventoNotaFiscal.create({
    data: {
      notaFiscalId,
      tipo,
      status,
      descricao,
      retorno,
      protocolo,
    },
  });
}

export async function aplicarRetorno(notaId: number, baseUrl: string, data: any) {
  const parsed = parseFocusResult(baseUrl, data);
  const now = new Date();

  const nota = await prisma.notaFiscal.update({
    where: { notafiscalid: notaId },
    data: {
      status: parsed.status as any,
      numero: parsed.numero ? String(parsed.numero) : undefined,
      serie: parsed.serie ? String(parsed.serie) : undefined,
      chave: parsed.chave ? String(parsed.chave) : undefined,
      protocolo: parsed.protocolo ? String(parsed.protocolo) : undefined,
      codigoVerificacao: parsed.codigoVerificacao
        ? String(parsed.codigoVerificacao)
        : undefined,
      caminhoXml: parsed.caminhoXml,
      caminhoPdf: parsed.caminhoPdf,
      mensagemRetorno: parsed.mensagem ? String(parsed.mensagem) : undefined,
      retornoProvedor: data,
      dataAutorizacao: parsed.status === "AUTORIZADA" ? now : undefined,
      dataCancelamento: parsed.status === "CANCELADA" ? now : undefined,
    },
    include:{empresaFiscal:{select:{ambiente:true}}},
  });

  if(['AUTORIZADA','CANCELADA'].includes(nota.status)&&(nota.ambienteEmissao||nota.empresaFiscal.ambiente)==='PRODUCAO'){
   const empresa=await prisma.empresa.findUnique({where:{empresaid:nota.empresaId},select:{configuracaoSistema:true}});
   if(nota.status==='CANCELADA'||resolverConfiguracao(empresa?.configuracaoSistema).modulos.financeiro)await prisma.$transaction(tx=>sincronizarFinanceiroNota(nota,tx));
   else if(nota.propostaId&&nota.status==='AUTORIZADA')await prisma.proposta.updateMany({where:{propostaid:nota.propostaId,empresaId:nota.empresaId},data:{status:'FATURADA',dataFaturamento:new Date(),colunaKanbanId:null}});
  }

  return nota;
}

export const dashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const empresaId = req.empresaId as number;
    const [total, rascunhos, processando, autorizadas, rejeitadas, canceladas, soma] =
      await Promise.all([
        prisma.notaFiscal.count({ where: { empresaId } }),
        prisma.notaFiscal.count({ where: { empresaId, status: "RASCUNHO" } }),
        prisma.notaFiscal.count({ where: { empresaId, status: "PROCESSANDO" } }),
        prisma.notaFiscal.count({ where: { empresaId, status: "AUTORIZADA" } }),
        prisma.notaFiscal.count({ where: { empresaId, status: { in: ["REJEITADA", "ERRO"] } } }),
        prisma.notaFiscal.count({ where: { empresaId, status: "CANCELADA" } }),
        prisma.notaFiscal.aggregate({
          where: { empresaId, status: "AUTORIZADA" },
          _sum: { valorTotal: true },
        }),
      ]);

    res.json({
      total,
      rascunhos,
      processando,
      autorizadas,
      rejeitadas,
      canceladas,
      valorAutorizado: Number(soma._sum.valorTotal || 0),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao carregar dashboard fiscal." });
  }
};

export const listarEmpresas = async (req: Request, res: Response): Promise<void> => {
  try {
    const empresas = await prisma.empresaFiscal.findMany({
      where: { empresaId: req.empresaId as number },
      orderBy: [{ ativo: "desc" }, { razaoSocial: "asc" }],
    });
    res.json(empresas.map(semTokens));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar empresas fiscais." });
  }
};

export const criarEmpresa = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.body.razaoSocial || !req.body.cnpj) {
      res.status(400).json({ error: "Razão social e CNPJ são obrigatórios." });
      return;
    }

    const data = req.empresaId === 3 ? empresaDataPaiva(req.body) : req.configuracaoSistema?.perfil === "SBA"
      ? empresaDataSba(req.body) : empresaData(req.body);
    const empresa = await prisma.empresaFiscal.create({ data: { empresaId: req.empresaId as number, ...data } });
    res.status(201).json(semTokens(empresa));
  } catch (error: any) {
    console.error(error);
    res.status(error.statusCode || 500).json({ error: error.message || "Erro ao cadastrar empresa fiscal." });
  }
};

export const atualizarEmpresa = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = intOr(req.params.id);
    const empresaId = req.empresaId as number;
    const existente = await prisma.empresaFiscal.findFirst({
      where: { empresafiscalid: id, empresaId },
    });
    if (!existente) {
      res.status(404).json({ error: "Empresa fiscal não encontrada." });
      return;
    }

    const empresa = await prisma.empresaFiscal.update({
      where: { empresafiscalid: id },
      data: empresaId === 3 ? empresaDataPaiva(req.body, existente) : req.configuracaoSistema?.perfil === "SBA" ? empresaDataSba(req.body, existente) : empresaData(req.body, existente),
    });
    res.json(semTokens(empresa));
  } catch (error: any) {
    console.error(error);
    res.status(error.statusCode || 500).json({ error: error.message || "Erro ao atualizar empresa fiscal." });
  }
};

export const removerEmpresa = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = intOr(req.params.id);
    const empresaId = req.empresaId as number;

    const existente = await prisma.empresaFiscal.findFirst({
      where: { empresafiscalid: id, empresaId },
    });
    if (!existente) {
      res.status(404).json({ error: "Empresa fiscal não encontrada." });
      return;
    }

    const notas = await prisma.notaFiscal.count({ where: { empresaFiscalId: id, empresaId } });
    if (notas > 0) {
      await prisma.empresaFiscal.update({
        where: { empresafiscalid: id },
        data: { ativo: false },
      });
      res.json({ message: "Empresa desativada porque já possui documentos fiscais." });
      return;
    }
    await prisma.empresaFiscal.delete({ where: { empresafiscalid: id } });
    res.json({ message: "Empresa fiscal removida." });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message || "Erro ao remover empresa fiscal." });
  }
};

export const listarNotas = async (req: Request, res: Response): Promise<void> => {
  try {
    const empresaId = req.empresaId as number;
    const status = req.query.status ? String(req.query.status) : undefined;
    const tipo = req.query.tipo ? String(req.query.tipo) : undefined;
    const busca = req.query.busca ? String(req.query.busca) : undefined;

    const notas = await prisma.notaFiscal.findMany({
      where: {
        empresaId,
        ...(status ? { status: status as any } : {}),
        ...(tipo ? { tipo: tipo as any } : {}),
        ...(busca
          ? {
              OR: [
                { referencia: { contains: busca, mode: "insensitive" } },
                { numero: { contains: busca, mode: "insensitive" } },
                { destinatarioNome: { contains: busca, mode: "insensitive" } },
                { chave: { contains: busca, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      ...(empresaId === 2 ? {omit:{payloadExtra:true as const}} : {}),
      include: {
        empresaFiscal: { select: { empresafiscalid: true, razaoSocial: true, nomeFantasia: true, cnpj: true, ambiente: true } },
        cliente: { select: { clienteid: true, razaoSocial: true, nomeFantasia: true } },
        proposta: { select: { propostaid: true, numero: true, titulo: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });

    res.json(notas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar notas fiscais." });
  }
};

export const listarLogs = async (req: Request, res: Response): Promise<void> => {
  try {
    const eventos = await prisma.eventoNotaFiscal.findMany({
      where: { notaFiscal: { empresaId: req.empresaId as number } },
      include: {
        notaFiscal: {
          select: { notafiscalid: true, referencia: true, numero: true, tipo: true, status: true, destinatarioNome: true, valorTotal: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    res.json(eventos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar logs fiscais." });
  }
};

export const buscarNota = async (req: Request, res: Response): Promise<void> => {
  try {
    const nota = await notaCompleta(intOr(req.params.id), req.empresaId as number);
    if (!nota) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    const extra=nota.payloadExtra as any;
    const payloadExtra=extra?.origem==='XML_EXTERNO_SBA'?{origem:extra.origem,hash:extra.hash,temPdf:!!extra.pdfBase64}:nota.payloadExtra;
    const habilitaBoleto = ["ADMIN", "SUPER_ADMIN"].includes(req.usuario?.role ?? "") && notaElegivelSantander(nota);
    const boletoSantander = habilitaBoleto ? await prisma.boletoSantander.findUnique({
      where: { notaId: nota.notafiscalid }, select: resumoBoletoSantander,
    }) : undefined;
    res.json({ ...nota, empresa: undefined, portalNacional: notaDiretaNacional(nota), preparaPortalNacional: notaDiretaNacional(nota,true),
      nfeNewFloorProducao: nfeNewFloorEmProducao(nota), nfeNewFloorXml: !!xmlNfeNewFloor(nota), payloadExtra, empresaFiscal: semTokens(nota.empresaFiscal),
      ...(habilitaBoleto ? { santanderSandbox: { boleto: boletoSantander, valor: nota.valorTotal.toFixed(2) } } : {}),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar nota fiscal." });
  }
};

export const importarProposta = async (req: Request, res: Response): Promise<void> => {
  try {
    const proposta = await prisma.proposta.findFirst({
      where: { propostaid: intOr(req.params.id), empresaId: req.empresaId as number },
      include: {
        cliente: true,
        itens: {
          include: { servico: true },
          orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }],
        },
      },
    });

    if (!proposta) {
      res.status(404).json({ error: "Proposta não encontrada." });
      return;
    }

    const tipoPedido = req.query.tipoNota;
    const tipoNota = req.empresaId === 3 ? "NFSE" : req.empresaId === 1 && tipoPedido === "NFE" ? "NFE" : req.empresaId === 2 && req.configuracaoSistema?.perfil === "SBA"
      && (tipoPedido === "NFE" || tipoPedido === "NFSE") ? tipoPedido : undefined;
    if (tipoNota === "NFE" && (!proposta.itens.length || proposta.itens.some(item => !item.servico?.dadosMaterial))) {
      res.status(422).json({ error: "Para preparar NF-e de materiais, vincule cada item da proposta a um material no catálogo. Propostas com serviços e materiais precisam ter o faturamento fiscal separado." });
      return;
    }
    if (req.empresaId === 3 && proposta.itens.some(item => item.servico?.dadosMaterial)) {
      res.status(422).json({ error: "A Paiva Tech emite somente NFS-e. Importe uma proposta de serviços." });
      return;
    }
    if (tipoNota === "NFSE" && proposta.itens.some(item => item.servico?.dadosMaterial)) {
      res.status(422).json({ error: "A proposta contém materiais. Escolha NF-e de materiais para venda de mercadorias. Se a proposta também contém serviços, separe o faturamento fiscal." });
      return;
    }

    const itens = proposta.itens.map((item) => ({

      codigo: item.codigo || item.servico?.codigo || `PROP${proposta.numero}`,
      descricao: item.descricao,
      unidade: item.unidade || item.servico?.unidade || "UN",
      quantidade: Number(item.quantidade),
      valorUnitario: Number(item.valorUnitario),
      valorBruto: Number(item.quantidade) * Number(item.valorUnitario),
      valorDesconto: Number(item.desconto || 0),
      informacoesAdicionais: item.detalhes || item.observacoes || undefined,
    }));

    res.json({
      propostaId: proposta.propostaid,
      numeroProposta: proposta.numero,
      tipoProposta: proposta.tipoProposta,
      ...(tipoNota ? { tipoNota } : {}),
      cliente: proposta.cliente,
      itens,
      valorItens: totalItens(itens),
      frete: Number(proposta.frete || 0),
      observacoes:
        proposta.observacoes || proposta.descricao || proposta.escopo || undefined,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao importar proposta para o fiscal." });
  }
};

export const criarNota = async (req: Request, res: Response): Promise<void> => {
  try {
    validarNotaPaiva(req);
    const empresaId = req.empresaId as number;
    const cliente = await obterCliente(req.body, empresaId);
    const empresaFiscalId = intOr(req.body.empresaFiscalId);
    if (!empresaFiscalId) {
      res.status(400).json({ error: "Selecione a empresa emitente." });
      return;
    }
    const empresa = await prisma.empresaFiscal.findFirst({
      where: { empresafiscalid: empresaFiscalId, empresaId },
    });
    if (!empresa) {
      res.status(404).json({ error: "Empresa emitente não encontrada." });
      return;
    }

    const itens = Array.isArray(req.body.itens) ? req.body.itens : [];
    if (!itens.length) {
      res.status(400).json({ error: "Adicione pelo menos um item à nota." });
      return;
    }
    if (itens.some((item: any) => !item.descricao)) {
      res.status(400).json({ error: "Todos os itens precisam de descrição." });
      return;
    }

    const referencia = `NF${Date.now()}${randomUUID().replace(/-/g, "").slice(0, 8)}`;
    await validarVinculosNota(req.body,empresaId,cliente.clienteid);
    const corpoNota = req.configuracaoSistema?.perfil==="SBA" ? await aplicarPadroesEmNotaSba(empresaId,req.body) : req.body;
    const data = notaData(corpoNota, cliente, itens, empresaId);

    const nota = await prisma.notaFiscal.create({
      data: {
        empresaId,
        referencia,
        ...data,
        itens: { create: itens.map(itemData) },
        eventos: {
          create: {
            tipo: "CRIACAO",
            status: "RASCUNHO",
            descricao: "Documento fiscal criado como rascunho.",
          },
        },
      },
      include: { itens: true },
    });

    res.status(201).json(nota);
  } catch (error: any) {
    console.error(error);
    res.status(error.statusCode||500).json({ error: error.message || "Erro ao criar nota fiscal." });
  }
};

export const atualizarNota = async (req: Request, res: Response): Promise<void> => {
  try {
    validarNotaPaiva(req);
    const id = intOr(req.params.id);
    const empresaId = req.empresaId as number;
    const atual = await prisma.notaFiscal.findFirst({ where: { notafiscalid: id, empresaId } });
    if (!atual) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    if (!["RASCUNHO", "ERRO", "REJEITADA"].includes(atual.status)) {
      res.status(400).json({ error: "Somente rascunhos ou notas com erro podem ser editados." });
      return;
    }

    const cliente = await obterCliente(req.body, empresaId);
    const itens = Array.isArray(req.body.itens) ? req.body.itens : [];
    if (!itens.length) {
      res.status(400).json({ error: "Adicione pelo menos um item à nota." });
      return;
    }
    await validarVinculosNota(req.body,empresaId,cliente.clienteid);
    const corpoNota = req.configuracaoSistema?.perfil==="SBA" ? await aplicarPadroesEmNotaSba(empresaId,req.body) : req.body;
    const data = notaData(corpoNota, cliente, itens, empresaId);

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT notafiscalid FROM "NotaFiscal" WHERE notafiscalid=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
      const bloqueada=await tx.notaFiscal.findFirst({where:{notafiscalid:id,empresaId}});
      if(!bloqueada||!['RASCUNHO','ERRO','REJEITADA'].includes(bloqueada.status))throw Object.assign(Error('A nota já está sendo enviada e não pode ser editada.'),{statusCode:409});
      await tx.itemNotaFiscal.deleteMany({ where: { notaFiscalId: id } });
      await tx.notaFiscal.update({
        where: { notafiscalid: id },
        data: {
          ...data,
          status: "RASCUNHO",
          mensagemRetorno: null,
          itens: { create: itens.map(itemData) },
        },
      });
      await tx.eventoNotaFiscal.create({
        data: {
          notaFiscalId: id,
          tipo: "EDICAO",
          status: "RASCUNHO",
          descricao: "Rascunho fiscal atualizado.",
        },
      });
    });

    res.json(await notaCompleta(id, req.empresaId as number));
  } catch (error: any) {
    console.error(error);
    res.status(error.statusCode||500).json({ error: error.message || "Erro ao atualizar nota fiscal." });
  }
};

export const removerNota = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = intOr(req.params.id);
    const atual = await prisma.notaFiscal.findFirst({ where: { notafiscalid: id, empresaId: req.empresaId as number } });
    if (!atual) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    if (!["RASCUNHO", "ERRO", "REJEITADA"].includes(atual.status)) {
      res.status(400).json({ error: "Este documento não pode ser excluído após o envio ao fisco." });
      return;
    }
    await prisma.notaFiscal.delete({ where: { notafiscalid: id } });
    res.json({ message: "Documento fiscal removido." });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message || "Erro ao excluir nota fiscal." });
  }
};

export const visualizarPayload = async (req: Request, res: Response): Promise<void> => {
  try {
    const nota = await notaCompleta(intOr(req.params.id), req.empresaId as number);
    if (!nota) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    res.json(buildFocusPayload(nota));
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message || "Erro ao montar payload fiscal." });
  }
};


const PERFIL_ENVIO_NFE_NEW_FLOOR = "SEFAZ_SP_NFE_HOMOLOGACAO";
const PERFIL_NFE_NEW_FLOOR_PRODUCAO = "SEFAZ_SP_NFE_PRODUCAO";
const operadorNfeNewFloor = (req: Request) => ["ADMIN","SUPER_ADMIN","FINANCEIRO"].includes(req.usuario?.role || "");
const nfeNewFloorEmProducao = (nota: any) => nfeNewFloor(nota) &&
  (nota.ambienteEmissao || nota.empresaFiscal.ambiente) === "PRODUCAO";

function xmlNfeNewFloor(nota: any): string | undefined {
  if (!nota || !nfeNewFloorEmProducao(nota) || nota.status !== "AUTORIZADA" || !nota.protocolo ||
      nota.payloadEnviado?.provedor !== PERFIL_NFE_NEW_FLOOR_PRODUCAO) return;
  const xml = nota.retornoProvedor?.xmlProcessado;
  return typeof xml === "string" ? xml : undefined;
}

async function transmitirNotaNewFloor(req: Request, res: Response, nota: NonNullable<Awaited<ReturnType<typeof notaCompleta>>>) {
  const id = nota.notafiscalid;
  const empresaId = nota.empresaId;
  const producao = nfeNewFloorEmProducao(nota);
  const ambiente = producao ? "PRODUCAO" : "HOMOLOGACAO";
  const provedor = producao ? PERFIL_NFE_NEW_FLOOR_PRODUCAO : PERFIL_ENVIO_NFE_NEW_FLOOR;
  if (!operadorNfeNewFloor(req)) {
    res.status(403).json({error:"A transmissão exige acesso administrativo ou financeiro."});
    return;
  }
  if (req.body?.confirmacao !== (producao ? "EMITIR_NFE_MATERIAIS_PRODUCAO" : "EMITIR_NFE_HOMOLOGACAO") ||
      req.body?.versaoConfirmada !== nota.updatedAt.toISOString()) {
    res.status(409).json({error:`Atualize a nota e confirme a transmissão em ${producao ? "produção" : "homologação"}.`});
    return;
  }
  if (nota.protocolo || (producao && nota.status !== "RASCUNHO" &&
      (nota.status !== "REJEITADA" || (nota.payloadEnviado as any)?.provedor !== provedor))) {
    res.status(409).json({error:"Consulte o histórico fiscal antes de reenviar a nota."});
    return;
  }
  const numero = String(req.body?.numeroFiscal ?? "");
  if (producao && (!/^[1-9]\d{0,8}$/.test(numero) || req.body?.pagamento !== "15" ||
      Number(req.body?.valorConfirmado) !== Number(nota.valorTotal) || Number(nota.valorTotal) <= 0 ||
      (nota.numero && Number(nota.numero) !== Number(numero)))) {
    res.status(422).json({error:"Confirme a numeração fiscal da série, o boleto bancário e o valor total da nota."});
    return;
  }
  const agora = new Date();
  const dados = montarNfeNewFloor(nota,agora,undefined,producao ? {numero:Number(numero),pagamento:"15"} : undefined);
  let envioIniciado = false;
  try {
    const retorno = await comNfeNewFloorAssinada(nota,dados,async (xml,pfx,senha)=>{
      const claim = await prisma.$transaction(async tx => {
        if (producao) {
          await tx.$queryRaw`SELECT empresafiscalid FROM "EmpresaFiscal" WHERE empresafiscalid = ${nota.empresaFiscalId} FOR UPDATE`;
          const outras = await tx.notaFiscal.findMany({where:{empresaId,tipo:"NFE",empresaFiscalId:nota.empresaFiscalId,
            notafiscalid:{not:id},numero:{not:null},OR:[{ambienteEmissao:"PRODUCAO"},{ambienteEmissao:null}],
            status:{in:["AUTORIZADA","PROCESSANDO","CANCELADA"]}},select:{numero:true,serie:true,propostaId:true}});
          if (outras.some(outra => (Number(outra.numero) === Number(dados.numero) &&
              Number(outra.serie ?? nota.empresaFiscal.serieNfe) === Number(dados.serie)) ||
              (nota.propostaId && outra.propostaId === nota.propostaId))) {
            throw Object.assign(new Error("A numeração ou proposta já está vinculada a outra NF-e em produção."),{statusCode:409});
          }
        }
        return tx.notaFiscal.updateMany({
          where:{notafiscalid:id,empresaId,updatedAt:nota.updatedAt,status:{in:["RASCUNHO","ERRO","REJEITADA"]}},
          data:{ambienteEmissao:ambiente,status:"PROCESSANDO",chave:dados.chave,numero:dados.numero,serie:dados.serie,
            ...(producao ? {dataEmissao:agora} : {}),payloadEnviado:{provedor,xml},
            mensagemRetorno:`Transmissão iniciada em ${producao ? "produção" : "homologação"}.`},
        });
      });
      if (!claim.count) throw Object.assign(new Error("A nota foi atualizada. Reabra o documento."),{statusCode:409});
      envioIniciado = true;
      return transmitirNfeNewFloor(xml,dados.chave,pfx,senha,producao ? "1" : "2");
    });
    const status = retorno.autorizada ? "AUTORIZADA" : retorno.rejeitada ? "REJEITADA" : "PROCESSANDO";
    const mensagem = retorno.codigo + " · " + retorno.mensagem;
    await prisma.$transaction([
      prisma.notaFiscal.updateMany({where:{notafiscalid:id,empresaId,status:"PROCESSANDO",chave:dados.chave},
        data:{status,protocolo:retorno.autorizada ? retorno.protocolo : null,
          dataAutorizacao:retorno.autorizada ? new Date() : null, mensagemRetorno:mensagem,retornoProvedor:retorno}}),
      prisma.eventoNotaFiscal.create({data:{notaFiscalId:id,tipo:provedor,status,
        descricao:mensagem,protocolo:retorno.autorizada ? retorno.protocolo : undefined}}),
    ]);
    await buscarNota(req,res);
  } catch (error:any) {
    if (!envioIniciado) throw error;
    await prisma.notaFiscal.updateMany({where:{notafiscalid:id,empresaId,status:"PROCESSANDO",chave:dados.chave},
      data:{mensagemRetorno:"Envio sem confirmação. Consulte a chave na SEFAZ antes de reenviar."}}).catch(()=>undefined);
    res.status(502).json({error:"Envio sem confirmação. Consulte a chave na SEFAZ antes de reenviar."});
  }
}

function nfeNewFloorEnviada(nota:any) {
  return nfeNewFloor(nota) && [PERFIL_ENVIO_NFE_NEW_FLOOR,PERFIL_NFE_NEW_FLOOR_PRODUCAO].includes(nota.payloadEnviado?.provedor);
}

export const conferirNota = async(req:Request,res:Response)=>{
 if (req.configuracaoSistema?.perfil === "SBA") {
   try{
    const nota=await notaCompleta(intOr(req.params.id),req.empresaId!);
    if(!nota){res.status(404).json({error:"Nota não encontrada na SBA."});return;}
    if(nota.tipo!=="NFSE"){res.json({podeEmitir:false,erros:["NF-e de materiais via SIEG ainda não habilitada."],avisos:[]});return;}
    const atualizada=await aplicarPadroesEmNotaSba(req.empresaId!,{...nota});
    const producao=(nota.ambienteEmissao||nota.empresaFiscal.ambiente)==='PRODUCAO';
    const dps=producao?montarDpsProducaoSba({empresa:{slug:'sba'},...nota,...atualizada}):montarDpsPreviaSba({...nota,...atualizada});
    const erros=[...dps.pendencias];
    res.json({podeEmitir:erros.length===0,erros,avisos:["Use o botão de transmissão do ambiente selecionado. Assinatura, XSD e confirmação serão verificados antes do envio."]});
   }catch(e:any){res.status(422).json({error:e.message||"Não foi possível conferir a DPS SBA."});}
   return;
 }
 try{const nota=await notaCompleta(intOr(req.params.id),req.empresaId!);if(!nota){res.status(404).json({error:'Nota fiscal não encontrada.'});return;}if(nfeNewFloor(nota)){
    const producao = nfeNewFloorEmProducao(nota);
    try {
      if(!operadorNfeNewFloor(req)) throw new Error('A transmissão exige acesso administrativo ou financeiro.');
      montarNfeNewFloor(nota,undefined,undefined,producao ? {numero:nota.notafiscalid,pagamento:'15'} : undefined);
      res.json({podeEmitir:true,erros:[],avisos:[producao ? 'Confirme a numeração fiscal e o boleto bancário antes da transmissão.' :
        'NF-e de teste. Sem valor fiscal.'],nfeHomologacao:!producao,nfeNewFloorProducao:producao});
    } catch(error:any) {
      res.json({podeEmitir:false,erros:[error.message],avisos:[],nfeHomologacao:!producao,nfeNewFloorProducao:producao});
    }
    return;
  }
  if(notaDiretaNacional(nota,true)){
   try{
    const dps=montarDpsProducaoNewFloor(nota);
    res.json({podeEmitir:!dps.pendencias.length,erros:dps.pendencias,avisos:[],portalNacional:true});
   }catch(error:any){res.json({podeEmitir:false,erros:[error.message],avisos:[],portalNacional:true});}
   return;
  }
  res.json(conferirNotaFiscal(nota));}catch(e:any){res.status(400).json({error:e.message||'Não foi possível conferir os dados.'});}
};
export const emitirNota = async (req: Request, res: Response): Promise<void> => {
 // Guarda do servidor: jamais encaminhar documento SBA à Focus por engano.
 if (req.configuracaoSistema?.perfil === "SBA") {
   res.status(422).json({error:"Para NFS-e SBA use Emitir NFS-e em produção ou Transmitir em homologação. NF-e via SIEG ainda em preparação. Nenhum documento foi transmitido à Focus."});
   return;
 }
 if (req.empresaId === 3 && !["ADMIN", "SUPER_ADMIN", "FINANCEIRO"].includes(req.usuario?.role || "")) {
   res.status(403).json({error:"A emissão de NFS-e exige acesso administrativo ou financeiro."}); return;
 }
 const id=intOr(req.params.id),empresaId=req.empresaId!;let envioIniciado=false;
 try{
  const nota=await notaCompleta(id,empresaId);
  if(!nota){res.status(404).json({error:'Nota fiscal não encontrada.'});return;}
  if(!['RASCUNHO','ERRO','REJEITADA'].includes(nota.status)){res.status(409).json({error:'Documento já enviado. Consulte o status antes de tentar novamente.'});return;}
  // Não emitir segunda nota de PRODUÇÃO no ERP para venda já declarada
  // como faturada fora dele. Homologação permanece possível para testes.
  if(nota.proposta && nota.proposta.status==='FATURADA' &&
     metadataFaturamentoExterno(nota.proposta.planoRecebimento) &&
     nota.empresaFiscal.ambiente==='PRODUCAO'){
    res.status(409).json({error:'A proposta já está registrada como faturada fora do ERP. Revise o faturamento externo antes de emitir outra nota em produção.'});return;
  }
  if(nfeNewFloor(nota))return await transmitirNotaNewFloor(req,res,nota);
  if(notaDiretaNacional(nota,true))return transmitirProducaoNacional(req,res,nota);
  if(empresaId === 3) {
    res.status(422).json({error:"Configure a emissora da Paiva Tech para NFS-e pelo Portal Nacional."});return;
  }
  const conferencia=conferirNotaFiscal(nota);
  if(!conferencia.podeEmitir){res.status(422).json({error:'Corrija os dados antes de emitir.',detalhes:conferencia});return;}
  const reservar=async(tx:Prisma.TransactionClient)=>{
   if(nota.propostaId){
    await tx.$queryRaw`SELECT propostaid FROM "Proposta" WHERE propostaid=${nota.propostaId} AND "empresaId"=${empresaId} FOR UPDATE`;
    const outra=await tx.notaFiscal.findFirst({where:{empresaId,propostaId:nota.propostaId,notafiscalid:{not:id},status:{in:['AUTORIZADA','PROCESSANDO']},OR:[{ambienteEmissao:nota.empresaFiscal.ambiente},{ambienteEmissao:null,empresaFiscal:{ambiente:nota.empresaFiscal.ambiente}}]},select:{notafiscalid:true}});
    if(outra)throw Object.assign(Error('Esta proposta já possui uma nota autorizada ou em processamento. Consulte ou cancele a nota existente antes de faturar novamente.'),{statusCode:409});
   }
   return tx.notaFiscal.updateMany({where:{notafiscalid:id,empresaId,status:{in:['RASCUNHO','ERRO','REJEITADA']},updatedAt:nota.updatedAt},data:{padraoNfseEmissao:nota.empresaFiscal.padraoNfse,ambienteEmissao:nota.empresaFiscal.ambiente,status:'PROCESSANDO',payloadEnviado:buildFocusPayload(nota),mensagemRetorno:'Envio iniciado. Consulte o provedor para confirmar o resultado.'}});
  };
  const claim=nota.propostaId?await prisma.$transaction(reservar):await reservar(prisma);

  if(!claim.count){res.status(409).json({error:'Outro envio foi iniciado. Consulte o status da nota.'});return;}
  envioIniciado=true;
  const result=await emitirNaFocus({...nota,padraoNfseEmissao:nota.empresaFiscal.padraoNfse,ambienteEmissao:nota.empresaFiscal.ambiente});
  await prisma.notaFiscal.updateMany({where:{notafiscalid:id,empresaId},data:{retornoProvedor:result.data}});
  const atualizada=await aplicarRetorno(id,result.baseUrl,result.data);
  await registrarEvento(id,'EMISSAO',atualizada.status,atualizada.mensagemRetorno||'Documento enviado ao provedor fiscal.',result.data,atualizada.protocolo||undefined);
  res.json(await notaCompleta(id,empresaId));
 }catch(error:any){
  console.error(error);
  const rejeicaoConfirmada=error.statusCode>=400&&error.statusCode<500&&![408,409,429].includes(error.statusCode);
  if(envioIniciado){
   await prisma.notaFiscal.updateMany({where:{notafiscalid:id,empresaId,status:'PROCESSANDO'},data:{status:rejeicaoConfirmada?'ERRO':'PROCESSANDO',mensagemRetorno:rejeicaoConfirmada?error.message:'Não foi possível confirmar o resultado do envio. Consulte a nota antes de reenviar.',...(error.responseData?{retornoProvedor:error.responseData}:{})}}).catch(()=>undefined);
   await registrarEvento(id,'FALHA_ENVIO',undefined,error.message,error.responseData).catch(()=>undefined);
  }
  res.status(error.statusCode||502).json({error:envioIniciado&&!rejeicaoConfirmada?'Não foi possível concluir a operação. Consulte o status da nota; ela pode ter sido recebida pelo provedor.':error.message||'Erro ao emitir documento fiscal.',detalhes:error.responseData});
 }
};

// Acionamento manual após autorização; não altera outros tenants e não emite nova nota.
export const enviarEmailsNewFloor = async (req: Request, res: Response): Promise<void> => {
 try {
  const empresaId=req.empresaId;
  if(empresaId!==1){res.status(403).json({error:'Função exclusiva da New Floor.'});return;}
  const nota=await notaCompleta(intOr(req.params.id),empresaId);
  if(!nota){res.status(404).json({error:'Nota não encontrada.'});return;}
    if(nfeNewFloorEnviada(nota)){res.status(422).json({error:"O envio por e-mail desta NF-e direta está indisponível."});return;}

  if(nota.status!=='AUTORIZADA'){res.status(400).json({error:'A nota precisa estar autorizada para enviar cópias.'});return;}
  const emails=String(nota.destinatarioEmail||'').split(';').map(e=>e.trim()).filter(Boolean);
  if(!emails.length){res.status(400).json({error:'Cadastre ao menos um e-mail na nota.'});return;}
  if(notaDiretaNacional(nota)){
   const doc=lerRetornoSefinSba({httpStatus:200,data:nota.retornoProvedor},(nota.payloadEnviado as any).idDps,"PRODUCAO");
   if(!doc.xml||doc.chave!==nota.chave){res.status(422).json({error:'Consulte a nota para recuperar o XML autorizado.'});return;}
   const pdf=await gerarDanfseSba(doc.xml,doc.chave,false);
   await sendEmail({
    to:emails.join(','),subject:`NFS-e n.º ${doc.numero} — New Floor`,
    text:`Segue em anexo a NFS-e n.º ${doc.numero}, referente aos serviços prestados pela New Floor.`,
    attachments:[{filename:`nfse-${doc.numero}.xml`,content:doc.xml},{filename:`nfse-${doc.numero}.pdf`,content:pdf}],
   });
   await registrarEvento(nota.notafiscalid,'ENVIO_EMAIL','AUTORIZADA','Cópias da NFS-e Nacional enviadas pelo ERP.',{emails});
   res.json({message:'PDF e XML enviados pelo ERP.',emails});return;
  }
  const enviados=await enviarEmailExtraNaFocus(nota,emails);
  await registrarEvento(nota.notafiscalid,'ENVIO_EMAIL','AUTORIZADA','Solicitação de envio de cópia por e-mail à Focus NFe.',{emails,retorno:enviados.data});
  res.json({message:'Solicitação de envio encaminhada à Focus NFe.',emails});
 }catch(error:any){
  res.status(error.statusCode||502).json({error:error.message||'Falha ao solicitar cópia fiscal.'});
 }
};

export const consultarNota = async (req: Request, res: Response): Promise<void> => {
  if(req.configuracaoSistema?.perfil==="SBA")return consultarHomologacaoSba(req,res);
  const id = intOr(req.params.id);
  let notaConsultada:any;
  try {
    const nota = await notaCompleta(id, req.empresaId as number);
    if (!nota) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    if(nfeNewFloorEnviada(nota)){await buscarNota(req,res);return;}

    if(notaDiretaNacional(nota)){
      if(nota.eventos.some((e:{tipo:string,status:string})=>e.tipo==='SBA_CANCELAMENTO'&&e.status==='PENDENTE'))return consultarCancelamentoNacional(req,res,nota);
      return consultarProducaoNacional(req,res,nota);
    }
    notaConsultada=nota;
    if (nota.status === "RASCUNHO") {
      res.status(400).json({ error: "O rascunho ainda não foi enviado ao provedor fiscal." });
      return;
    }

    const result = await consultarNaFocus(nota);
    const atualizada = await aplicarRetorno(id, result.baseUrl, result.data);
    await registrarEvento(
      id,
      "CONSULTA",
      atualizada.status,
      atualizada.mensagemRetorno || "Status consultado no provedor fiscal.",
      result.data,
      atualizada.protocolo || undefined,
    );

    res.json(await notaCompleta(id, req.empresaId as number));
  } catch (error: any) {
    console.error(error);
    if(error.statusCode===404&&notaConsultada?.status==='PROCESSANDO'){
      await prisma.notaFiscal.updateMany({where:{notafiscalid:id,empresaId:req.empresaId!,status:'PROCESSANDO'},data:{status:'ERRO',mensagemRetorno:'O provedor não encontrou esta referência. Confira os dados e tente enviar novamente com a mesma referência.'}});
    }
    res.status(error.statusCode || 500).json({
      error: error.message || "Erro ao consultar documento fiscal.",
      detalhes: error.responseData,
    });
  }
};

export const cancelarNota = async (req: Request, res: Response): Promise<void> => {
  if(req.configuracaoSistema?.perfil==="SBA"){res.status(422).json({error:"Cancelamento direto SBA ainda não habilitado. Nenhuma chamada enviada à Focus."});return;}
  const id = intOr(req.params.id);
  try {
    const justificativa = String(req.body.justificativa || "").trim();
    if (justificativa.length < 15 || justificativa.length > 255) {
      res.status(400).json({ error: "A justificativa deve ter entre 15 e 255 caracteres." });
      return;
    }

    const nota = await notaCompleta(id, req.empresaId as number);
    if (!nota) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    if(nfeNewFloorEnviada(nota)){res.status(422).json({error:"O cancelamento direto desta NF-e ainda está indisponível."});return;}

    if(notaDiretaNacional(nota))return cancelarProducaoNacional(req,res,nota);
    if (nota.status !== "AUTORIZADA") {
      res.status(400).json({ error: "Somente documento autorizado pode ser cancelado." });
      return;
    }

    const result = await cancelarNaFocus(nota, justificativa);
    const statusProvedor = String(result.data?.status || result.data?.situacao || "").toLowerCase();
    let atualizada;

    // Erro de cancelamento não transforma uma nota autorizada em rejeitada.
    // Ela continua autorizada até que o provedor confirme o cancelamento.
    if (statusProvedor.includes("erro") && statusProvedor.includes("cancel")) {
      const parsed = parseFocusResult(result.baseUrl, result.data);
      atualizada = await prisma.notaFiscal.update({
        where: { notafiscalid: id },
        data: {
          status: "AUTORIZADA",
          retornoProvedor: result.data,
          mensagemRetorno: parsed.mensagem || "O cancelamento não foi autorizado pelo provedor fiscal.",
        },
      });
    } else {
      atualizada = await aplicarRetorno(id, result.baseUrl, result.data);
    }

    await registrarEvento(
      id,
      atualizada.status === "CANCELADA" ? "CANCELAMENTO" : "ERRO_CANCELAMENTO",
      atualizada.status,
      atualizada.status === "CANCELADA" ? justificativa : (atualizada.mensagemRetorno || justificativa),
      result.data,
      atualizada.protocolo || undefined,
    );

    res.json(await notaCompleta(id, req.empresaId as number));
  } catch (error: any) {
    console.error(error);
    res.status(error.statusCode || 500).json({
      error: error.message || "Erro ao cancelar documento fiscal.",
      detalhes: error.responseData,
    });
  }
};

export const cartaCorrecaoNota = async (req: Request, res: Response): Promise<void> => {
  if(req.configuracaoSistema?.perfil==='SBA'){res.status(422).json({error:'Para NF-e externa, faça a carta de correção no emissor de origem.'});return;}

  const id = intOr(req.params.id);
  try {
    const correcao = String(req.body.correcao || "").trim();
    if (correcao.length < 15 || correcao.length > 1000) {
      res.status(400).json({ error: "A carta de correção deve ter entre 15 e 1000 caracteres." });
      return;
    }

    const nota = await notaCompleta(id, req.empresaId as number);
    if (!nota) {
      res.status(404).json({ error: "Nota fiscal não encontrada." });
      return;
    }
    if(nfeNewFloorEnviada(nota)){res.status(422).json({error:"A carta de correção desta NF-e direta está indisponível."});return;}

    if (nota.tipo !== "NFE") {
      res.status(400).json({ error: "Carta de correção está disponível somente para NF-e." });
      return;
    }
    if (nota.status !== "AUTORIZADA") {
      res.status(400).json({ error: "Somente NF-e autorizada pode receber carta de correção." });
      return;
    }

    const result = await emitirCartaCorrecaoNaFocus(nota, correcao);
    await registrarEvento(
      id,
      "CARTA_CORRECAO",
      nota.status,
      correcao,
      result.data,
      result.data?.protocolo || result.data?.protocolo_evento,
    );

    res.json(await notaCompleta(id, req.empresaId as number));
  } catch (error: any) {
    console.error(error);
    if (id) {
      await registrarEvento(
        id,
        "ERRO_CARTA_CORRECAO",
        "ERRO",
        error.message,
        error.responseData,
      ).catch(() => undefined);
    }
    res.status(error.statusCode || 500).json({
      error: error.message || "Erro ao emitir carta de correção.",
      detalhes: error.responseData,
    });
  }
};

export const baixarDocumentoNewFloor = async(req:Request,res:Response):Promise<void>=>{
 const nota=await notaCompleta(intOr(req.params.id),req.empresaId!);
 const xml = xmlNfeNewFloor(nota);
 if(xml && req.params.formato==='xml'){
   res.type('application/xml').attachment(`nfe-${nota!.chave}.xml`).send(xml);
   return;
 }
 if(!notaDiretaNacional(nota)){res.status(404).json({error:'Documento nacional não encontrado.'});return;}
 if(!['pdf','xml'].includes(String(req.params.formato))){res.sendStatus(404);return;}
 const gerar=req.params.formato==='pdf'?pdfAutorizadoProducaoNacional:xmlAutorizadoProducaoNacional;
 await gerar(req,res,nota);
};

export const prepararDocumentoNewFloor = async(req:Request,res:Response):Promise<void>=>{
 const nota=await notaCompleta(intOr(req.params.id),req.empresaId!);
 if(!notaDiretaNacional(nota,true)){res.status(404).json({error:'Rascunho nacional não encontrado.'});return;}
 await prepararProducaoNacional(req,res,nota);
};
