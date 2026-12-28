import { etapasGanhas } from "./ctmetasPaiva";
import { baseAutorizacaoQap, LIMITE_VENDEDOR_QAP, SolicitacaoDescontoQap, validarDescontoQap } from "../services/descontoQap.service";
import { cotacaoEscolhidaQap, normalizarCotacoesQap, normalizarTransportadorQap } from "../services/dadosComerciaisQap.service";
import {contatosCliente,destinatariosCliente} from "../services/clienteContatos.service";
import {enviarOriginalJose} from "./ctpropostaPdfJose";
import {obterContaEmailUsuario} from "../services/emailUsuario.service";
import { Prisma } from "@prisma/client";
import { validarPlanoRecebimento } from "../services/planoRecebimento.service";
import { metadataFaturamentoExterno } from "../services/faturamentoExterno.service";
import { Request, Response } from "express";
import { resolverConfiguracao, prepararCampos } from "../services/configuracaoSistema.service";
import { calcularComposicao } from "../services/orcamentoSba.service";
import { ErroPrecoQap, precificarItensQap } from "../services/precosQap.service";
import { prepararIntermediacao } from "./ctmecanico";
async function prepararBody(req: Request, res: Response): Promise<any> {
 const config=req.configuracaoSistema || resolverConfiguracao(null);
 const body=prepararCampos(req.body,config);
 if (config.perfil !== "QAP" && ["APROVADA_FINANCEIRO", "ENVIADA_CLIENTE"].includes(body.status)) {
   res.status(400).json({error:"Status indisponível para esta empresa."});
   return null;
 }
 if(config.perfil!=="SBA")delete body.emailsDestinatarios;
 if(!config.selecionarDestinatario) {delete body.contatoDestinatario; if(req.empresaId!==1)delete body.emailDestinatario;}
 if(!config.composicaoCustos) {delete body.composicaoCustos;delete body.prazoEntrega;}
 try {
 if (config.perfil !== "QAP") {
   delete body.intermediacaoMecanico;
   delete body.transportadorQap;
 } else {
   for (const campo of ["subtitulo", "prioridade", "escopo", "observacoes", "observacoesInternas", "observacoesServicos", "observacoesSistema"]) delete body[campo];
   if ("vendedorId" in body && req.usuario?.role === "VENDEDOR" && req.params.id) delete body.vendedorId;
   if (body.vendedorId) {
     const vendedor = await prisma.vendedor.findFirst({
       where: { vendedorid: Number(body.vendedorId), empresaId: req.empresaId! },
       select: { vendedorid: true },
     });
     if (!vendedor) throw Error("Selecione um vendedor cadastrado nesta empresa.");
   }
   if ("intermediacaoMecanico" in body) body.intermediacaoMecanico = await prepararIntermediacao(req.empresaId!, body.intermediacaoMecanico, ["ADMIN", "SUPER_ADMIN"].includes(req.usuario!.role));
   if ("transportadorQap" in body) body.transportadorQap = normalizarTransportadorQap(body.transportadorQap);
   if (Array.isArray(body.itens)) for (const item of body.itens) {
     delete item.detalhes;
     if ("cotacoesQap" in item) item.cotacoesQap = normalizarCotacoesQap(item.cotacoesQap);
   }
 }
 if("planoRecebimento" in body){
  if(config.perfil!=="SBA" && body.planoRecebimento){delete body.planoRecebimento.prazoDias;delete body.planoRecebimento.dataBase;}
  body.planoRecebimento=validarPlanoRecebimento(body.planoRecebimento);
 }
 if(body.composicaoCustos != null) {
   if(config.perfil!=="SBA"&&body.composicaoCustos&&typeof body.composicaoCustos==="object") {delete body.composicaoCustos.servicos;delete body.composicaoCustos.versao;}
   body.composicaoCustos=calcularComposicao(body.composicaoCustos);
   if(config.perfil==='SBA')for(const m of body.composicaoCustos.materiais){if(m.servicoId&&!await prisma.servico.findFirst({where:{servicoid:m.servicoId,empresaId:req.empresaId!},select:{servicoid:true}}))throw Error('Material não encontrado nesta empresa.');}
   else for(const m of body.composicaoCustos.materiais)delete m.servicoId;
   const servicosComerciais=config.perfil==="SBA"?body.composicaoCustos.servicos||[]:[];
   // Cada serviço vira um ItemProposta real, preservado no PDF, na edição
   // e no subtotal usado por faturamento. Outros perfis ficam intocados.
   body.itens=servicosComerciais.length
     ?servicosComerciais.map((s:any,index:number)=>({
       descricao:s.descricao,detalhes:s.detalhes||null,unidade:s.unidade||"UN",
       quantidade:s.quantidade,valorUnitario:s.valorUnitario,subtotal:s.subtotal,
       desconto:0,acrescimo:0,ordem:index+1
     }))
     :[{descricao:body.titulo || "Serviços e materiais",detalhes:body.descricao || "",unidade:"UN",quantidade:1,valorUnitario:body.composicaoCustos.preco,subtotal:body.composicaoCustos.preco,desconto:0,acrescimo:0}];
 }
 if(body.clienteId === undefined && (body.emailDestinatario || body.contatoDestinatario || body.emailsDestinatarios!==undefined) && req.params.id) {
 const existing=await prisma.proposta.findFirst({where:{propostaid:Number(req.params.id),empresaId:req.empresaId as number},select:{clienteId:true}});
 if(!existing)throw new Error("Proposta não encontrada");body.clienteId=existing.clienteId;
 }
 if(body.clienteId !== undefined) {
   const cliente=await prisma.cliente.findFirst({where:{clienteid:Number(body.clienteId),empresaId:req.empresaId as number}});
   if(!cliente) throw new Error("Cliente não pertence à empresa.");
   if(config.perfil==='SBA' && body.emailsDestinatarios!==undefined){
    if(!Array.isArray(body.emailsDestinatarios))throw Error('Informe uma lista de destinatários válida.');
    body.emailsDestinatarios=body.emailsDestinatarios.length?destinatariosCliente(cliente,body.emailsDestinatarios):[];
    body.emailDestinatario=body.emailsDestinatarios[0]||null;
   }
   if(req.empresaId===1 && body.emailDestinatario) {
    body.emailDestinatario=String(body.emailDestinatario).trim();
    if(body.emailDestinatario.length>254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(body.emailDestinatario))throw Error('Informe um e-mail adicional válido para a New Floor.');
   } else if(body.emailDestinatario && !contatosCliente(cliente).some(c=>String(c.email).trim().toLowerCase()===String(body.emailDestinatario).trim().toLowerCase())) throw new Error("Selecione um e-mail cadastrado no cliente.");
   if(body.contatoDestinatario && ![cliente.responsavel,...contatosCliente(cliente).flatMap(c=>[c.nomeEmail,c.nomeTelefone])].includes(body.contatoDestinatario)) throw new Error("Selecione um contato cadastrado no cliente.");
 }
 return body;
 } catch(error) {res.status(400).json({error:(error as Error).message}); return null;}
}

import path from "path";
import fs from "fs";
import prisma from "../prisma";
import { gerarHtmlProposta, usarModeloPdfSba } from "../services/propostaHtml.service";
import {
  gerarPdfProposta,
  nomeDownloadPdfProposta,
  assuntoEmailProposta,
} from "../services/propostaPdf.service";
import { enviarPropostaPorEmail } from "../services/propostaEmail.service";
import { gerarLinkWhatsapp } from "../services/propostaWhatsapp.service";
import {
  resolverObservacoesNaCriacao,
  obterObservacoesPadraoCache,
} from "../constants/observacoesServicosPadrao";
import { cancelarLancamentoPropostaDesfaturada, propostaGeraRecebivel, sincronizarPropostaFaturada } from "../services/financeiro.service";

function paramId(id: string | string[] | number): string {
  if (Array.isArray(id)) {
    return id[0];
  }

  return String(id);
}

async function gerarNumeroAutomaticoProposta(empresaId: number): Promise<string> {
  const [ultimaProposta, propostas] = await Promise.all([
    prisma.proposta.findFirst({
      where: { empresaId },
      orderBy: { propostaid: "desc" },
      select: { propostaid: true },
    }),
    prisma.proposta.findMany({
      where: { empresaId },
      select: { numero: true },
    }),
  ]);

  const sequenciaPorId = (ultimaProposta?.propostaid || 650) + 1;

  let maiorNumeroCadastrado = 650;

  for (const proposta of propostas) {
    const numero = Number(proposta.numero);

    if (!Number.isNaN(numero) && numero > maiorNumeroCadastrado) {
      maiorNumeroCadastrado = numero;
    }
  }

  let proximo = Math.max(sequenciaPorId, maiorNumeroCadastrado + 1);

  while (
    await prisma.proposta.findFirst({
      where: { numero: String(proximo), empresaId },
      select: { propostaid: true },
    })
  ) {
    proximo += 1;
  }

  return String(proximo);
}

async function buscarPropostaCompleta(id: string, empresaId: number) {
  return prisma.proposta.findFirst({
    where: {
      propostaid: Number(id),
      empresaId,
    },
    include: {
      cliente: true,
      vendedor: true,
      templateProposta: true,
      empresa: {
        select: { nome: true, slug: true, logo: true, corPrimaria: true, corSecundaria: true, telefoneContato: true, configuracaoSistema: true },
      },
      itens: {
        include: {
          servico: true,
        },
        orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }],
      },
      agendas: true,
    },
  });
}

async function buscarTemplatePadrao(empresaId: number) {
  const templateAtivo = await prisma.templateProposta.findFirst({
    where: {
      empresaId,
      ativo: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (templateAtivo) {
    return templateAtivo;
  }

  return await prisma.templateProposta.create({
    data: {
      empresaId,
      nome: "Template Padrão",
      ativo: true,
      corPrimaria: "#111827",
      corSecundaria: "#e5e7eb",
      cabecalho: "",
      textoGarantia: "Garantia conforme condições comerciais apresentadas.",
      textoPagamento: "Condições de pagamento conforme negociação.",
      textoObservacao: "Valores sujeitos à aprovação e validade da proposta.",
      rodape: "Documento gerado automaticamente pelo sistema.",
    },
  });
}

async function gerarPdfInterno(id: string | string[] | number, empresaId: number) {
  const proposta = await buscarPropostaCompleta(paramId(id), empresaId);

  if (!proposta) {
    throw new Error("Proposta não encontrada");
  }

  if(empresaId===5&&proposta.origem==="PDF_JOSE")throw Error("Esta proposta usa PDF original. Utilize Visualizar proposta ou Baixar PDF.");

  let template = proposta.templateProposta;

  if (!template) {
    template = await buscarTemplatePadrao(empresaId);
  }

  const html = await gerarHtmlProposta({
    proposta,

    cliente: proposta.cliente,

    itens: proposta.itens,

    template,
  });

  const nomeArquivo = nomeDownloadPdfProposta(
    proposta.numero,
    proposta.cliente?.razaoSocial,
    usarModeloPdfSba(proposta.empresa) ? "SBA" : proposta.empresa?.nome,
    proposta.cliente?.nomeFantasia,
  );

  const pdfUrlAnterior = proposta.pdfUrl;

  const pdf = await gerarPdfProposta(html, nomeArquivo);

  if (pdfUrlAnterior && pdfUrlAnterior !== pdf.url) {
    const caminhoAntigo = path.join(
      process.cwd(),
      "public",
      pdfUrlAnterior.replace(/^\//, ""),
    );

    if (fs.existsSync(caminhoAntigo)) {
      fs.unlinkSync(caminhoAntigo);
    }
  }

  await prisma.proposta.update({
    where: {
      propostaid: proposta.propostaid,
    },

    data: {
      pdfUrl: pdf.url,
    },
  });

  return {
    proposta,

    caminho: pdf.caminho,

    pdfUrl: pdf.url,
  };
}
async function buscarCriadorComercial(req: Request) {
  if (req.configuracaoSistema?.perfil !== "QAP") return undefined;
  const usuario = await prisma.usuario.findFirst({
    where: {
      usuarioid: req.usuario!.id,
      ativo: true,
      ...(req.usuario!.role === "SUPER_ADMIN" ? {} : { empresaId: req.empresaId }),
    },
    select: { nome: true },
  });
  if (!usuario) throw Error("Não foi possível identificar quem criou a proposta.");
  return usuario.nome;
}

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const body = await prepararBody(req, res);
    if (!body) return;
    if (req.configuracaoSistema?.perfil === "QAP" && body.status === "EXECUTANDO") { res.status(409).json({error:"Aprove a proposta antes de liberar a compra."}); return; }
    if (req.configuracaoSistema?.perfil === "QAP") body.status = "PENDENTE";
    if(body.status==="ENTREGUE"){res.status(409).json({error:"Crie a proposta antes de revisar os itens e confirmar a entrega."});return;}
    if(body.status==="FATURADA"){res.status(409).json({error:"Para faturar, selecione emissão pelo ERP ou faturamento externo em uma proposta já cadastrada."});return;}

    const criadorComercialNome = await buscarCriadorComercial(req);
    const qap = req.configuracaoSistema?.perfil === "QAP";
    const adminQap = ["ADMIN", "SUPER_ADMIN"].includes(req.usuario!.role);
    if (qap) {
      if (!body.clienteId) { res.status(400).json({error:"Selecione o cliente."}); return; }
      await precificarItensQap(prisma, req.empresaId!, body.itens, body.intermediacaoMecanico, undefined, adminQap, LIMITE_VENDEDOR_QAP);
    }
    const numeroAutomatico = await gerarNumeroAutomaticoProposta(req.empresaId as number);

    const descontoQap = qap ? validarDescontoQap(body.itens, body.descontoTotalQap, body.justificativaDescontoQap, adminQap, LIMITE_VENDEDOR_QAP) : undefined;
    const subtotal = body.composicaoCustos?.versao===2 ? body.composicaoCustos.preco : (body.itens || []).reduce(
      (total: number, item: any) => total + Number(item.subtotal || 0),
      0,
    );

    const observacoesResolvidas = qap ? { observacoes: null, observacoesServicos: null, observacoesSistema: null } : resolverObservacoesNaCriacao(body);

    const proposta = await prisma.$transaction(async tx=>{
    const criada = await tx.proposta.create({
      data: {
        empresaId: req.empresaId as number,

        numero: numeroAutomatico,
        criadorComercialNome,
        ...descontoQap,
        ...(qap ? { localEntregaQap: String(body.localEntregaQap ?? "").trim().slice(0, 300) || null } : {}),

        contatoDestinatario: body.contatoDestinatario || null,
        emailsDestinatarios: body.emailsDestinatarios,
        emailDestinatario: body.emailDestinatario || null,
        intermediacaoMecanico: body.intermediacaoMecanico,
        transportadorQap: body.transportadorQap,
        composicaoCustos: body.composicaoCustos,
        prazoEntrega: body.prazoEntrega || null,
        titulo: body.titulo,

        subtitulo: body.subtitulo || null,

        tipoProposta: body.tipoProposta || "SERVICOS",

        descricao: body.descricao || null,

        escopo: req.configuracaoSistema?.perfil === "SBA" ? body.escopo === undefined ? req.configuracaoSistema.textoEscopo : body.escopo || "" : body.escopo || null,

        observacoes: observacoesResolvidas.observacoes,

        observacoesServicos: observacoesResolvidas.observacoesServicos,

        observacoesSistema: observacoesResolvidas.observacoesSistema,

        observacoesInternas: body.observacoesInternas || null,

        status: body.status || "RASCUNHO",
        dataFaturamento: body.status === "FATURADA" ? new Date() : null,

        prioridade: body.prioridade || null,

        subtotal: subtotal - (descontoQap?.descontoTotalQap ?? 0),

        frete: body.frete ? Number(body.frete) : null,

        formaPagamento: body.formaPagamento || null,

        condicoesPagamento: body.condicoesPagamento || null,
        planoRecebimento: body.planoRecebimento || Prisma.DbNull,

        validadeDias: qap ? 3 : body.validadeDias ? Number(body.validadeDias) : null,

        dataValidade: qap ? new Date(Date.now() + 3 * 86400000) : body.dataValidade ? new Date(body.dataValidade) : null,

        dataAprovacao: !qap && body.dataAprovacao ? new Date(body.dataAprovacao)
          : (qap && propostaGeraRecebivel(body.status, true)) || (req.empresaId === 3 && etapasGanhas.includes(body.status))
            ? new Date() : null,

        dataRecusa: !qap && body.dataRecusa ? new Date(body.dataRecusa) : null,

        motivoRecusa: body.motivoRecusa || null,

        responsavel: body.responsavel || null,

        vendedorId: body.vendedorId ? Number(body.vendedorId) : null,

        pdfUrl: body.pdfUrl || null,

        origem: body.origem || null,

        assinaturaCliente: body.assinaturaCliente || null,

        aprovadoCliente: body.aprovadoCliente ?? false,

        enviadoEmail: body.enviadoEmail ?? false,

        enviadoWhatsapp: body.enviadoWhatsapp ?? false,

        visualizada: body.visualizada ?? false,

        clienteId: Number(body.clienteId),

        templatePropostaTemplateid: body.templatePropostaTemplateid
          ? Number(body.templatePropostaTemplateid)
          : null,

        itens: {
          create: (body.itens || []).map((item: any) => ({
            codigo: item.codigo || null,

            descricao: item.descricao || "",

            detalhes: item.detalhes || null,

            unidade: item.unidade || null,

            quantidade: Number(item.quantidade || 0),

            valorUnitario: Number(item.valorUnitario || 0),

            desconto: Number(item.desconto || 0),

            acrescimo: Number(item.acrescimo || 0),

            subtotal: Number(item.subtotal || 0),

            ordem: item.ordem ? Number(item.ordem) : null,

            observacoes: item.observacoes || null,

            servicoId: item.servicoId ? Number(item.servicoId) : null,
            custoComercial: req.configuracaoSistema?.perfil === "QAP" ? item.custoComercial : undefined,
            precoBaseComercial: req.configuracaoSistema?.perfil === "QAP" ? item.precoBaseComercial : undefined,
            cotacoesQap: req.configuracaoSistema?.perfil === "QAP" ? item.cotacoesQap : undefined,
          })),
        },
      },

      include: {
        cliente: true,

        vendedor: true,

        templateProposta: true,

        itens: {
          include: {
            servico: true,
          },
        },
      },
    });

    if (propostaGeraRecebivel(criada.status, qap)) {
      await sincronizarPropostaFaturada(criada.propostaid, req.empresaId as number, tx, false, qap);
    }
    return criada;
    });

    res.status(201).json(proposta);
  } catch (error) {
    console.log(error);

    if (error instanceof ErroPrecoQap) { res.status(400).json({ error: error.message }); return; }
    res.status(500).json({
      error: "Erro ao criar proposta",
    });
  }
};

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const body = await prepararBody(req, res);
    if (!body) return;

    const propostaAtual = await prisma.proposta.findFirst({
      where: {
        propostaid: Number(id),
        empresaId: req.empresaId as number,
      },
    });

    if (!propostaAtual) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });

      return;
    }

    if(req.empresaId===5&&propostaAtual.origem==='PDF_JOSE'&&(body.itens!==undefined||body.composicaoCustos!==undefined||body.subtotal!==undefined||body.clienteId!==undefined&&Number(body.clienteId)!==propostaAtual.clienteId)){
      res.status(409).json({error:'O orçamento vem do PDF original. Para outro orçamento, envie uma nova proposta PDF.'});return;
    }

    const proposta = await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "propostaid" FROM "Proposta" WHERE "propostaid"=${Number(id)} AND "empresaId"=${req.empresaId as number} FOR UPDATE`;
      const propostaAtual=await tx.proposta.findFirst({where:{propostaid:Number(id),empresaId:req.empresaId as number}});
      if(!propostaAtual)throw new Error("Proposta não encontrada");
    if (req.configuracaoSistema?.perfil !== "QAP" && body.status === "FATURADA" && propostaAtual.status !== "FATURADA") {
      throw Error("Escolha faturamento externo ou emita a nota pelo módulo Fiscal. A transição direta para Faturada não é permitida.");
    }
    const metaExterno=metadataFaturamentoExterno(propostaAtual.planoRecebimento);
    if(metaExterno && "planoRecebimento" in body) {
      if(!body.planoRecebimento && (body.status ?? propostaAtual.status)==="FATURADA") {
        throw Error("Mantenha as parcelas e o vencimento do faturamento externo enquanto a proposta estiver faturada.");
      }
      if(body.planoRecebimento) {
        // Preserva referência/documento externo nas edições comuns.
        body.planoRecebimento={...body.planoRecebimento,...metaExterno};
      }
    }
    const temItensNoBody = Array.isArray(body.itens);
    const qap = req.configuracaoSistema?.perfil === "QAP";
    const conferirItens = qap && body.confirmarConferenciaItens === true;
    if (qap && body.status === "EXECUTANDO" && propostaAtual.status !== "EXECUTANDO" &&
      (!["APROVADA", "EXECUTANDO"].includes(propostaAtual.status) || !conferirItens)) {
      throw Error("Aprove a proposta e confirme os fornecedores antes de liberar a compra.");
    }
    if (body.status === "ENTREGUE" && !qap) throw Error("Etapa disponível apenas para a QAP.");
    const mudouEtapaQap = qap && body.status && body.status !== propostaAtual.status;
    const numeroNotaQap = String(body.numeroNotaQap ?? propostaAtual.numeroNotaQap ?? "").trim().slice(0, 44);
    if (qap && (body.status ?? propostaAtual.status) === "FATURADA" && !numeroNotaQap) throw Error("Informe o número da nota fiscal.");
    if (mudouEtapaQap && body.status === "RECUSADA" && !String(body.motivoRecusa ?? "").trim()) throw Error("Informe o motivo da reprovação.");
    if (mudouEtapaQap && body.status === "APROVADA_FINANCEIRO" && !["ADMIN", "SUPER_ADMIN", "FINANCEIRO"].includes(req.usuario!.role)) {
      throw Error("A aprovação financeira deve ser registrada pelo financeiro ou pelo administrador.");
    }
    if (mudouEtapaQap && body.status === "ENVIADA_CLIENTE" &&
      /boleto/i.test(body.formaPagamento ?? propostaAtual.formaPagamento ?? "") &&
      propostaAtual.status !== "APROVADA_FINANCEIRO") throw Error("O financeiro precisa liberar a venda no boleto antes do envio.");
    if (mudouEtapaQap && body.status === "FATURADA" && propostaAtual.status !== "EXECUTANDO") {
      throw Error("Confirme a compra dos itens antes de informar a nota fiscal.");
    }
    if (qap && (body.status === "ENTREGUE" && propostaAtual.status !== "ENTREGUE"
      || temItensNoBody && (body.status ?? propostaAtual.status) === "ENTREGUE") && !conferirItens) {
      throw Error("Revise e confirme os itens antes de marcar a proposta como entregue.");
    }
    if (conferirItens) {
      if (!temItensNoBody || !body.itens.length) throw Error("Inclua os itens para confirmar a conferência.");
      if (body.itens.some((item: { quantidade?: unknown; servicoId?: unknown }) =>
        !Number.isFinite(Number(item.quantidade)) || Number(item.quantidade) <= 0 ||
        !Number.isSafeInteger(Number(item.servicoId)) || Number(item.servicoId) <= 0)) {
        throw Error("Selecione um produto e informe uma quantidade válida em cada item.");
      }
      const produtos = [...new Set<number>(body.itens.map((item: { servicoId: number }) => Number(item.servicoId)))];
      const produtosDaEmpresa = await tx.servico.count({
        where: { servicoid: { in: produtos }, empresaId: req.empresaId!, dadosMaterial: { not: Prisma.DbNull } },
      });
      if (produtosDaEmpresa !== produtos.length) throw Error("Confira os produtos do catálogo da QAP.");

      if (body.versaoConferencia !== propostaAtual.updatedAt.toISOString()) {
        throw Error("A proposta foi atualizada. Reabra a proposta e confira a lista mais recente.");
      }
    }


    if (qap && body.intermediacaoMecanico !== undefined && !temItensNoBody) {
      throw Error("Envie os itens ao alterar a comissão do mecânico.");
    }
    const adminQap = ["ADMIN", "SUPER_ADMIN"].includes(req.usuario!.role);
    if (qap && temItensNoBody) {
      await precificarItensQap(tx, req.empresaId!, body.itens,
        body.intermediacaoMecanico === undefined ? propostaAtual.intermediacaoMecanico : body.intermediacaoMecanico,
        propostaAtual.propostaid, adminQap, LIMITE_VENDEDOR_QAP);
    }
    const solicitacao = propostaAtual.solicitacaoDescontoQap as SolicitacaoDescontoQap | null;
    if (qap && solicitacao?.status === "PENDENTE" && body.status &&
      !["PENDENTE", "RASCUNHO", "APROVADA_FINANCEIRO"].includes(body.status)) {
      throw Error("Aguarde a decisão do administrador sobre o desconto antes de avançar o orçamento.");
    }
    const totalDescontoInformado = body.descontoTotalQap ?? propostaAtual.descontoTotalQap;
    const comAutorizacao = qap && temItensNoBody && solicitacao?.status === "APROVADA" &&
      Number(totalDescontoInformado) === solicitacao.valor &&
      solicitacao.base === baseAutorizacaoQap(Number(body.clienteId ?? propostaAtual.clienteId), body.itens);
    const descontoQap = qap && temItensNoBody ? validarDescontoQap(body.itens, totalDescontoInformado,
      body.justificativaDescontoQap ?? propostaAtual.justificativaDescontoQap, adminQap || comAutorizacao, LIMITE_VENDEDOR_QAP) : undefined;
    if (conferirItens && (body.status ?? propostaAtual.status) !== "ENTREGUE") {
      if (!["APROVADA", "EXECUTANDO"].includes(body.status ?? propostaAtual.status)) {
        throw Error("A proposta precisa estar aprovada para liberar os itens para compras.");
      }
      if (body.itens.some((item: { cotacoesQap?: unknown }) => !cotacaoEscolhidaQap(item.cotacoesQap))) {
        throw Error("Escolha um fornecedor em todos os itens antes de liberar para compras.");
      }
    }
    const itensAnteriores = qap && temItensNoBody
      ? await tx.itemProposta.findMany({ where: { propostaId: propostaAtual.propostaid }, orderBy: [{ ordem: "asc" }, { itempropostaid: "asc" }] })
      : [];
    const compararItens = (itens: any[]) => JSON.stringify(itens.map(item => {
      const cotacao = cotacaoEscolhidaQap(item.cotacoesQap);
      return [
        Number(item.servicoId), String(item.codigo || ""), String(item.descricao || ""), Number(item.quantidade),
        Number(item.custoComercial), Number(item.valorUnitario), Number(item.subtotal), Number(item.ordem || 0),
        cotacao?.fornecedor, cotacao?.valor, cotacao?.prazo, cotacao?.disponibilidade,
      ];
    }));
    const mudouCompra = qap && temItensNoBody && compararItens(itensAnteriores) !== compararItens(body.itens);
    if (temItensNoBody) {
      await tx.itemProposta.deleteMany({
        where: {
          propostaId: Number(id),
        },
      });
    }

    const subtotal = temItensNoBody
      ? body.composicaoCustos?.versao===2 ? body.composicaoCustos.preco : body.itens.reduce(
          (total: number, item: any) => total + Number(item.subtotal || 0),
          0,
        )
      : Number(propostaAtual.subtotal || 0);

    const proposta = await tx.proposta.update({
      where: {
        propostaid: Number(id),
      },

      data: {
        numero: body.numero ?? propostaAtual.numero,
        ...descontoQap,
        ...(qap && temItensNoBody ? {
          itensConferidosEm: conferirItens ? new Date() : mudouCompra ? null : propostaAtual.itensConferidosEm,
          custosRealizadosQap: mudouCompra ? Prisma.DbNull : undefined,
        } : {}),

        contatoDestinatario: body.contatoDestinatario !== undefined ? body.contatoDestinatario || null : body.clienteId && Number(body.clienteId) !== propostaAtual.clienteId ? null : propostaAtual.contatoDestinatario,
        emailsDestinatarios: body.emailsDestinatarios !== undefined ? body.emailsDestinatarios : body.clienteId && Number(body.clienteId) !== propostaAtual.clienteId ? [] : undefined,
        emailDestinatario: body.emailDestinatario !== undefined ? body.emailDestinatario || null : body.clienteId && Number(body.clienteId) !== propostaAtual.clienteId ? null : propostaAtual.emailDestinatario,
        intermediacaoMecanico: body.intermediacaoMecanico,
        transportadorQap: body.transportadorQap,
        composicaoCustos: body.composicaoCustos,
        prazoEntrega: body.prazoEntrega,
        titulo: body.titulo ?? propostaAtual.titulo,

        ...(qap ? {
          localEntregaQap: "localEntregaQap" in body ? String(body.localEntregaQap ?? "").trim().slice(0, 300) || null : undefined,
          numeroNotaQap: numeroNotaQap || null,
        } : {}),
        subtitulo: body.subtitulo ?? propostaAtual.subtitulo,

        tipoProposta: body.tipoProposta ?? propostaAtual.tipoProposta,

        descricao: body.descricao ?? propostaAtual.descricao,

        escopo: req.configuracaoSistema?.ocultarEscopoVazio && "escopo" in body ? body.escopo || "" : body.escopo ?? propostaAtual.escopo,

        observacoes:
          "observacoes" in body ? body.observacoes : propostaAtual.observacoes,

        observacoesServicos:
          "observacoesServicos" in body
            ? body.observacoesServicos
            : propostaAtual.observacoesServicos,

        observacoesSistema:
          "observacoesSistema" in body
            ? body.observacoesSistema
            : propostaAtual.observacoesSistema,

        observacoesInternas:
          "observacoesInternas" in body
            ? body.observacoesInternas
            : propostaAtual.observacoesInternas,

        status: body.status ?? propostaAtual.status,
        ...(qap && body.status && body.status !== propostaAtual.status
          ? { dataEntregaQap: body.status === "ENTREGUE" ? new Date() : null }
          : {}),
        dataFaturamento: (body.status ?? propostaAtual.status) === "FATURADA"
          ? (propostaAtual.status === "FATURADA" ? propostaAtual.dataFaturamento : new Date()) : null,

        // "colunaKanbanId" só é atualizado quando vem explicitamente no
        // body (mesmo que null, pra permitir voltar pra uma coluna de
        // status normal) — se a chave não vier, mantém o que já estava.
        colunaKanbanId:
          "colunaKanbanId" in body
            ? body.colunaKanbanId
              ? Number(body.colunaKanbanId)
              : null
            : propostaAtual.colunaKanbanId,

        prioridade: "prioridade" in body ? body.prioridade : propostaAtual.prioridade,

        subtotal: temItensNoBody ? subtotal - (descontoQap?.descontoTotalQap ?? 0) : propostaAtual.subtotal,

        frete:
          body.frete !== undefined ? Number(body.frete) : propostaAtual.frete,

        formaPagamento: body.formaPagamento ?? propostaAtual.formaPagamento,

        condicoesPagamento:
          body.condicoesPagamento ?? propostaAtual.condicoesPagamento,
        ...("planoRecebimento" in body ? {planoRecebimento:body.planoRecebimento || Prisma.DbNull}:{}),

        validadeDias: qap ? 3 :
          body.validadeDias !== undefined
            ? body.validadeDias == null ? null : Number(body.validadeDias)
            : propostaAtual.validadeDias,

        dataValidade: qap ? new Date(propostaAtual.createdAt.getTime() + 3 * 86400000) : "dataValidade" in body ? body.dataValidade ? new Date(body.dataValidade) : null : propostaAtual.dataValidade,

        dataAprovacao: qap ? (mudouEtapaQap && body.status === "APROVADA" ? new Date() : propostaAtual.dataAprovacao) : body.dataAprovacao
          ? new Date(body.dataAprovacao)
          : req.empresaId === 3 && !etapasGanhas.includes(propostaAtual.status) && etapasGanhas.includes(body.status)
            ? new Date()
            : propostaAtual.dataAprovacao,

        dataRecusa: qap ? (mudouEtapaQap && body.status === "RECUSADA" ? new Date() : propostaAtual.dataRecusa) : body.dataRecusa
          ? new Date(body.dataRecusa)
          : propostaAtual.dataRecusa,

        motivoRecusa: body.motivoRecusa ?? propostaAtual.motivoRecusa,

        responsavel: body.responsavel ?? propostaAtual.responsavel,

        vendedorId:
          body.vendedorId !== undefined
            ? body.vendedorId
              ? Number(body.vendedorId)
              : null
            : propostaAtual.vendedorId,

        pdfUrl: temItensNoBody ? null : (body.pdfUrl ?? propostaAtual.pdfUrl),

        origem: "origem" in body ? body.origem : propostaAtual.origem,

        assinaturaCliente:
          body.assinaturaCliente ?? propostaAtual.assinaturaCliente,

        aprovadoCliente: body.aprovadoCliente ?? propostaAtual.aprovadoCliente,

        enviadoEmail: body.enviadoEmail ?? propostaAtual.enviadoEmail,

        enviadoWhatsapp: body.enviadoWhatsapp ?? propostaAtual.enviadoWhatsapp,

        visualizada: body.visualizada ?? propostaAtual.visualizada,

        clienteId:
          body.clienteId !== undefined
            ? Number(body.clienteId)
            : propostaAtual.clienteId,

        templatePropostaTemplateid:
          body.templatePropostaTemplateid !== undefined
            ? body.templatePropostaTemplateid
              ? Number(body.templatePropostaTemplateid)
              : null
            : propostaAtual.templatePropostaTemplateid,

        ...(temItensNoBody
          ? {
              itens: {
                create: body.itens.map((item: any) => ({
                  codigo: item.codigo || null,

                  descricao: item.descricao || "",

                  detalhes: item.detalhes || null,

                  unidade: item.unidade || null,

                  quantidade: Number(item.quantidade || 0),

                  valorUnitario: Number(item.valorUnitario || 0),

                  desconto: Number(item.desconto || 0),

                  acrescimo: Number(item.acrescimo || 0),

                  subtotal: Number(item.subtotal || 0),

                  ordem: item.ordem ? Number(item.ordem) : null,

                  observacoes: item.observacoes || null,

                  servicoId: item.servicoId ? Number(item.servicoId) : null,
                  compradoEmQap: qap && !mudouCompra ? itensAnteriores.find(anterior => anterior.itempropostaid === Number(item.itempropostaid))?.compradoEmQap : undefined,
                  custoComercial: qap ? item.custoComercial : undefined,
                  precoBaseComercial: qap ? item.precoBaseComercial : undefined,
                  cotacoesQap: qap ? item.cotacoesQap : undefined,
                })),
              },
            }
          : {}),
      },

      include: {
        cliente: true,

        vendedor: true,

        templateProposta: true,

        itens: {
          include: {
            servico: true,
          },
        },

        agendas: true,
      },
    });

      const tinhaRecebivel = propostaGeraRecebivel(propostaAtual.status, qap);
      if (propostaGeraRecebivel(proposta.status, qap)) {
        const mudouPlano = "planoRecebimento" in body &&
          JSON.stringify(body.planoRecebimento) !== JSON.stringify(propostaAtual.planoRecebimento);
        await sincronizarPropostaFaturada(proposta.propostaid, req.empresaId as number, tx, !tinhaRecebivel || mudouPlano, qap);
      } else if (tinhaRecebivel) {
        await cancelarLancamentoPropostaDesfaturada(proposta.propostaid, req.empresaId as number, tx);
      }
    return proposta;
    });

    res.status(200).json(proposta);
  } catch (error) {
    console.log(error);

    res.status(400).json({
      error: error instanceof Error ? error.message : "Erro ao atualizar proposta",
    });
  }
};

export const observacoesPadrao = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const dados = obterObservacoesPadraoCache();
  const etag = `"observacoes-padrao-v3"`;

  res.setHeader("Cache-Control", "public, max-age=86400, immutable");
  res.setHeader("ETag", etag);
  res.setHeader("Access-Control-Expose-Headers", "ETag");

  if (req.headers["if-none-match"] === etag) {
    res.status(304).end();
    return;
  }

  res.json(dados);
};

export const readKanban = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const propostas = await prisma.proposta.findMany({
      where: { empresaId: req.empresaId as number },
      select: {
        propostaid: true,
        numero: true,
        titulo: true,
        subtitulo: true,
        descricao: true,
        status: true,
        colunaKanbanId: true,
        ...(req.configuracaoSistema?.perfil === "QAP" ? { criadorComercialNome: true, itensConferidosEm: true } : {}),
        ...(req.configuracaoSistema?.composicaoCustos ? { composicaoCustos: true, contatoDestinatario: true, emailDestinatario: true, emailsDestinatarios: true, prazoEntrega: true } : {}),
        prioridade: true,
        origem: true,
        subtotal: true,
        formaPagamento: true,
        planoRecebimento: true,
        createdAt: true,
        cliente: {
          select: {
            nomeFantasia: true,
            razaoSocial: true,
            email1: true,
            email2: true,
          },
        },
        vendedor: {
          select: {
            nome: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json(propostas);
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro ao buscar propostas",
    });
  }
};

export const read = async (req: Request, res: Response): Promise<void> => {
  try {
    const propostas = await prisma.proposta.findMany({
      where: { empresaId: req.empresaId as number },
      include: {
        cliente: true,
        vendedor: true,
        templateProposta: true,
        itens: {
          include: {
            servico: true,
          },
        },
        agendas: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json(propostas);
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro ao buscar propostas",
    });
  }
};

export const readOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const proposta = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!proposta) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });
      return;
    }

    res.status(200).json(proposta);
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro ao buscar proposta",
    });
  }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const empresaId = req.empresaId as number;

    const resultado = await prisma.proposta.deleteMany({
      where: {
        propostaid: Number(id),
        empresaId,
      },
    });

    if (resultado.count === 0) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });
      return;
    }

    res.status(200).json({
      message: "Proposta removida",
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro ao remover proposta",
    });
  }
};

export const duplicar = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const original = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!original) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });
      return;
    }

    if(req.empresaId===5&&original.origem==="PDF_JOSE"){res.status(409).json({error:"Para outra proposta, envie o PDF correspondente. O arquivo original não será duplicado ou substituído."});return;}
    const criadorComercialNome = await buscarCriadorComercial(req);
    const copia = prepararCampos(original, req.configuracaoSistema || resolverConfiguracao(null));
    const numero = await gerarNumeroAutomaticoProposta(req.empresaId as number);
    const titulo = original.titulo.endsWith(" (cópia)")
      ? original.titulo
      : `${original.titulo} (cópia)`;

    const proposta = await prisma.proposta.create({
      data: {
        empresaId: req.empresaId as number,
        numero,
        criadorComercialNome,
        titulo,
        subtitulo: original.subtitulo,
        tipoProposta: original.tipoProposta,
        descricao: original.descricao,
        contatoDestinatario: original.contatoDestinatario,
        ...(req.configuracaoSistema?.perfil === "SBA" && Array.isArray(original.emailsDestinatarios) ? {emailsDestinatarios:original.emailsDestinatarios} : {}),
        emailDestinatario: original.emailDestinatario,
        intermediacaoMecanico: original.intermediacaoMecanico ?? undefined,
        transportadorQap: original.transportadorQap ?? undefined,
        composicaoCustos: original.composicaoCustos || undefined,
        prazoEntrega: original.prazoEntrega,
        escopo: original.escopo,
        observacoes: original.observacoes,
        observacoesServicos: original.observacoesServicos,
        observacoesSistema: original.observacoesSistema,
        observacoesInternas: original.observacoesInternas,
        status: "RASCUNHO",
        prioridade: copia.prioridade,
        subtotal: original.subtotal,
        frete: copia.frete,
        formaPagamento: original.formaPagamento,
        condicoesPagamento: original.condicoesPagamento,
        planoRecebimento: original.planoRecebimento || Prisma.DbNull,
        validadeDias: copia.validadeDias,
        dataValidade: original.dataValidade,
        responsavel: original.responsavel,
        origem: copia.origem,
        clienteId: original.clienteId,
        vendedorId: original.vendedorId,
        templatePropostaTemplateid: original.templatePropostaTemplateid,
        aprovadoCliente: false,
        enviadoEmail: false,
        enviadoWhatsapp: false,
        visualizada: false,
        itens: {
          create: original.itens.map((item) => ({
            codigo: item.codigo,
            descricao: item.descricao,
            detalhes: item.detalhes,
            unidade: item.unidade,
            quantidade: item.quantidade,
            valorUnitario: item.valorUnitario,
            desconto: item.desconto,
            acrescimo: item.acrescimo,
            subtotal: item.subtotal,
            ordem: item.ordem,
            observacoes: item.observacoes,
            servicoId: item.servicoId,
            custoComercial: item.custoComercial,
            precoBaseComercial: item.precoBaseComercial,
            cotacoesQap: item.cotacoesQap ?? undefined,
          })),
        },
      },
      include: {
        cliente: true,
        vendedor: true,
        templateProposta: true,
        itens: {
          include: {
            servico: true,
          },
        },
      },
    });

    res.status(201).json(proposta);
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro ao duplicar proposta",
    });
  }
};

export const dashboard = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const totalPropostas = await prisma.proposta.count();

    const pendentes = await prisma.proposta.count({
      where: {
        status: "PENDENTE",
      },
    });

    const aprovadas = await prisma.proposta.count({
      where: {
        status: "APROVADA",
      },
    });

    const faturadas = await prisma.proposta.count({
      where: {
        status: "FATURADA",
      },
    });

    res.status(200).json({
      totalPropostas,
      pendentes,
      aprovadas,
      faturadas,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Erro dashboard",
    });
  }
};

export const gerarPdf = async (req: Request, res: Response): Promise<void> => {
  try {
    if(await enviarOriginalJose(req,res,false))return;
    const { id } = req.params;

    const resultado = await gerarPdfInterno(paramId(id), req.empresaId as number);

    const baseUrl =
      process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;

    res.status(200).json({
      success: true,

      pdfUrl: resultado.pdfUrl,

      downloadUrl: `${baseUrl}${resultado.pdfUrl}`,
    });
  } catch (error: any) {
    console.error(error);

    res.status(500).json({
      error: error.message || "Erro ao gerar PDF",
    });
  }
};

export const downloadPdf = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if(await enviarOriginalJose(req,res,false))return;
    const { id } = req.params;

    const proposta = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!proposta) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });

      return;
    }

    await gerarPdfInterno(paramId(id), req.empresaId as number);

    const propostaAtualizada = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!propostaAtualizada?.pdfUrl) {
      res.status(404).json({
        error: "PDF não encontrado",
      });

      return;
    }

    const caminhoArquivo = path.join(
      process.cwd(),
      "public",
      propostaAtualizada.pdfUrl.replace(/^\//, ""),
    );

    if (!fs.existsSync(caminhoArquivo)) {
      res.status(404).json({
        error: "Arquivo inexistente",
      });

      return;
    }

    res.download(caminhoArquivo, path.basename(caminhoArquivo));
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Erro download PDF",
    });
  }
};

// Prévia autenticada de propostas para todas as empresas com módulo Propostas.
// O PDF mantém a escolha de modelo da empresa, incluindo o template SBA.
export const visualizarPdf = async (req: Request, res: Response): Promise<void> => {
 try {
  if(!req.empresaId){res.status(401).json({error:'Autenticação necessária.'});return;}
  if(req.configuracaoSistema?.modulos?.propostas===false){res.status(403).json({error:'Módulo de propostas indisponível para esta empresa.'});return;}
  if(await enviarOriginalJose(req,res,true))return;
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<=0){res.status(400).json({error:'Proposta inválida.'});return;}
  const proposta=await buscarPropostaCompleta(String(id),req.empresaId);
  if(!proposta){res.status(404).json({error:'Proposta não encontrada.'});return;}
  const resultado=await gerarPdfInterno(String(id),req.empresaId);
  if(!resultado?.caminho||!fs.existsSync(resultado.caminho)){res.status(404).json({error:'Prévia indisponível.'});return;}
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition','inline; filename="proposta-'+id+'.pdf"');
  res.setHeader('Cache-Control','private, no-store');
  res.sendFile(path.resolve(resultado.caminho));
 }catch(error:any){console.error('Prévia de proposta New Floor:',error);if(!res.headersSent)res.status(500).json({error:'Não foi possível visualizar a proposta.'});}
};

export const enviarEmail = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;

    const proposta = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!proposta) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });

      return;
    }

    const destinatario =
      req.body?.destinatario ||
      (Array.isArray(proposta.emailsDestinatarios)?String(proposta.emailsDestinatarios[0]||""):"") ||
      proposta.emailDestinatario ||
      proposta.cliente?.email1 ||
      proposta.cliente?.email2;

    if (!destinatario && !(req.configuracaoSistema?.perfil === "SBA" && Array.isArray(req.body?.destinatarios) && req.body.destinatarios.length)) {
      res.status(400).json({
        error: "Cliente sem e-mail",
      });

      return;
    }

    // New Floor: enviar para o endereço principal e opcionalmente para a cópia
    // cadastrada na proposta. O comportamento da SBA permanece inalterado.
    const extraNewFloor = req.empresaId === 1 ? String(proposta.emailDestinatario || "").trim() : "";
    const emailValido = (valor: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(valor);
    if(req.empresaId === 1 && (!emailValido(String(destinatario)) || (extraNewFloor && !emailValido(extraNewFloor)))) {
      res.status(400).json({error:'Informe endereços de e-mail válidos antes de enviar.'});return;
    }
    const listaSba = req.configuracaoSistema?.perfil === "SBA"
      ? destinatariosCliente(proposta.cliente,req.body?.destinatarios ?? (Array.isArray(proposta.emailsDestinatarios)&&proposta.emailsDestinatarios.length?proposta.emailsDestinatarios:[destinatario])) : undefined;
    const destinatarios = listaSba ? listaSba.join(", ") : req.empresaId === 1
      ? [...new Set([String(destinatario).trim(),extraNewFloor].filter(Boolean).map(e=>e.toLowerCase()))].join(", ")
      : destinatario;
    // Remetente autenticado do usuário SBA; nunca cair no SMTP da New Floor.
    const contaUsuario = usarModeloPdfSba(proposta.empresa)
      ? await obterContaEmailUsuario(req.usuario!.id,req.empresaId!) : undefined;

    const resultado = await gerarPdfInterno(paramId(id), req.empresaId as number);

    const baseUrl =
      process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;

    const linkDownload = `${baseUrl}/propostas/${proposta.propostaid}/download`;

    const modoEnvio = await enviarPropostaPorEmail({
      contaUsuario,
      // A empresa vem da proposta consultada com o tenant autenticado.
      identidade: usarModeloPdfSba(proposta.empresa) ? {
        nome: "SBA",
        rodape: proposta.empresa.nome,
        logoUrl: proposta.empresa.logo,
        corPrimaria: proposta.empresa.corPrimaria,
        corSecundaria: proposta.empresa.corSecundaria,
      } : undefined,

      destinatario: destinatarios,

      clienteNome:
        proposta.cliente.nomeFantasia ||
        proposta.cliente.razaoSocial ||
        "Cliente",

      numeroProposta: proposta.numero,

      linkDownload,

      caminhoPdf: resultado.caminho,

      nomeArquivoPdf: path.basename(resultado.caminho),

      assunto: assuntoEmailProposta(
        proposta.numero,
        proposta.cliente?.razaoSocial,
        proposta.empresa?.nome,
        proposta.cliente?.nomeFantasia,
      ),
    });

    await prisma.proposta.update({
      where: {
        propostaid: proposta.propostaid,
      },

      data: {
        enviadoEmail: true,
      },
    });

    res.status(200).json({
      success: true,

      message:
        modoEnvio === "anexo"
          ? "E-mail enviado com PDF em anexo"
          : "E-mail enviado com link para download do PDF",

      destinatario: destinatarios,
      ...(listaSba ? {destinatarios:listaSba} : {}),

      linkDownload,

      modoEnvio,
    });
  } catch (error: any) {
    console.error(error);

    res.status(error.statusCode || 500).json({
      error:
        error instanceof Error
          ? error.message
          : "Erro envio e-mail",
    });
  }
};
export const whatsapp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const proposta = await buscarPropostaCompleta(paramId(id), req.empresaId as number);

    if (!proposta) {
      res.status(404).json({
        error: "Proposta não encontrada",
      });

      return;
    }

    const telefone = proposta.cliente?.telefone1;

    if (!telefone) {
      res.status(400).json({
        error: "Cliente sem telefone",
      });

      return;
    }

    const resultado = await gerarPdfInterno(paramId(id), req.empresaId as number);

    const baseUrl =
      process.env.BASE_URL || "https://new-floor-sistema-erp.onrender.com";

    const linkPdf = `${baseUrl}/propostas/${proposta.propostaid}/download`;

    const whatsappUrl = gerarLinkWhatsapp({
      clienteNome:
        proposta.cliente.nomeFantasia ||
        proposta.cliente.razaoSocial ||
        "Cliente",

      telefone,

      numeroProposta: proposta.numero,

      linkPdf,
    });

    await prisma.proposta.update({
      where: {
        propostaid: proposta.propostaid,
      },

      data: {
        enviadoWhatsapp: true,
      },
    });

    res.status(200).json({
      whatsappUrl,

      pdfUrl: linkPdf,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Erro WhatsApp",
    });
  }
};
