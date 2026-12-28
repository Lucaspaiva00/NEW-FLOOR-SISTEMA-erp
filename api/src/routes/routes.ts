import * as descontoQap from "../controller/ctdescontoQap";
import * as relatorioQap from "../controller/ctrelatorioQap";
import * as operacaoQap from "../controller/ctoperacaoQap";
import { atalhoBoletoSantander, baixarBoletoSantander, processarBoletoSantander } from "../controller/ctboletoSantander";
import * as historicoLegadoSba from '../controller/cthistoricoLegadoSba';
import * as nfeExternaSba from "../controller/ctnfeExternaSba";
import * as superadmin from '../controller/ctsuperadmin';
import * as obraPropostaJose from '../controller/ctobraPropostaJose';
import * as propostaPdfJose from "../controller/ctpropostaPdfJose";
import * as cancelamentoSba from '../controller/ctcancelamentoSba';
import * as producaoSba from "../controller/ctproducaoSba";
import * as transmissaoSba from "../controller/cttransmissaoSba";
import * as emailUsuario from "../controller/ctemailUsuario";
import * as padroesNewFloor from "../controller/ctpadroesNewFloor";
import express from "express";
import * as obra from "../controller/ctobra";
import * as obraOperacao from "../controller/ctobraOperacao";
import * as obraImportacao from "../controller/ctobraImportacao";
import * as planilhasJose from "../controller/ctplanilhasMedicaoJose";
import * as agenda from "../controller/agenda.controller";
import * as compra from "../controller/ctcompra";
import { dashboardQap } from "../controller/ctdashboardQap";
import * as mecanico from "../controller/ctmecanico";
import * as fornecedor from "../controller/ctfornecedor";
import * as cliente from "../controller/ctcliente";
import * as cnpj from "../controller/ctcnpj";
import * as proposta from "../controller/ctproposta";
import * as faturamentoExterno from "../controller/ctfaturamentoExterno";
import * as servico from "../controller/ctservico";
import * as template from "../controller/cttemplate";
import * as usuario from "../controller/ctusuario";
import * as vendedor from "../controller/ctvendedor";
import * as fiscal from "../controller/ctfiscal";
import * as integracaoFiscalSba from "../controller/ctintegracaoFiscalSba";
import * as padroesSba from "../controller/ctpadroesFiscaisSba";
import * as nfseNacionalSba from "../controller/ctnfseNacionalSba";
import * as notasRecebidas from "../controller/ctnotasRecebidas";
import * as financeiro from "../controller/ctfinanceiro";
import * as metasPaiva from "../controller/ctmetasPaiva";
import * as conciliacaoPaiva from "../controller/ctconciliacaoPaiva";
import * as empresa from "../controller/ctempresa";
import * as colunaKanban from "../controller/ctcolunakanban";
import * as arquivoFiscal from "../controller/ctarquivoFiscal";
import * as certificado from "../controller/ctcertificado";
import auth from "../middlewares/auth";
import requireRole from "../middlewares/requireRole";

const routes = express.Router();
routes.get('/historico-legado',auth,fornecedor.apenasSba,historicoLegadoSba.listar);
routes.use('/superadmin',auth,superadmin.somenteSuperAdmin);
routes.get('/superadmin/resumo',superadmin.resumo);
routes.get('/superadmin/negocios',superadmin.negocios);
routes.get('/superadmin/negocios/detalhes',superadmin.negociosDetalhes);
routes.get('/superadmin/logs',superadmin.logs);
routes.get('/superadmin/pendencias',superadmin.pendencias);
routes.patch('/superadmin/empresas/:id',superadmin.editar);
routes.patch('/superadmin/perfil',superadmin.meuPerfil);
routes.use('/obras', auth, obra.acesso);
routes.get('/obras', obra.listar);
routes.get('/obras/propostas-disponiveis',planilhasJose.somenteJose,obraPropostaJose.listar);
routes.post('/obras/a-partir-proposta',requireRole(['ADMIN','SUPER_ADMIN']),planilhasJose.somenteJose,obraPropostaJose.criar);
routes.post('/obras', requireRole(['ADMIN','SUPER_ADMIN']), obra.salvar);
routes.get('/obras/colaboradores', obra.colaboradores);
routes.post('/obras/colaboradores', requireRole(['ADMIN','SUPER_ADMIN']), obra.salvarColaborador);
routes.put('/obras/colaboradores/:id', requireRole(['ADMIN','SUPER_ADMIN']), obra.salvarColaborador);
routes.post('/obras/apontamentos', requireRole(['ADMIN','SUPER_ADMIN']), obra.apontar);
routes.get('/obras/fechamentos/previa', requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']), planilhasJose.somenteJose, obraOperacao.previaDiariasJose);
routes.post('/obras/fechamentos', requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']), obra.fechar);
routes.post('/obras/despesas', requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']), obra.despesa);
routes.post('/obras/medicoes', requireRole(['ADMIN','SUPER_ADMIN']), obra.medir);
routes.post('/obras/medicoes/:id/aprovar', requireRole(['ADMIN','SUPER_ADMIN']), obra.aprovar);
routes.get('/obras/medicoes/:id/pdf', obra.pdf);
routes.post('/obras/importacao/previa', requireRole(['ADMIN','SUPER_ADMIN']), obraImportacao.previa);
routes.post('/obras/importacao/confirmar', requireRole(['ADMIN','SUPER_ADMIN']), obraImportacao.confirmar);
routes.post('/obras/planejamento', requireRole(['ADMIN','SUPER_ADMIN']), obraOperacao.planejar);
routes.delete('/obras/planejamento/:id', requireRole(['ADMIN','SUPER_ADMIN']), obraOperacao.removerPlanejamento);
routes.post('/obras/planilhas/previa', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.previa);
routes.post('/obras/planilhas/importar', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.importar);
routes.get('/obras/planilhas', planilhasJose.somenteJose, planilhasJose.listar);
routes.get('/obras/planilhas/modelo', planilhasJose.somenteJose, planilhasJose.modelo);
routes.delete('/obras/:obraId/etapas/:etapaId', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.excluirEtapa);
routes.delete('/obras/:obraId/medicoes-de-teste', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.removerMedicoesDeTeste);
routes.post('/obras/planilhas/etapas', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.importarEtapasModelo);
routes.get('/obras/planilhas/:id', planilhasJose.somenteJose, planilhasJose.detalhe);
routes.post('/obras/planilhas/:id/transferir', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.transferirEscopo);
routes.post('/obras/planilhas/:id/ativar-escopo', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.ativarEscopo);
routes.put('/obras/planilhas/:id/medicao', requireRole(['ADMIN','SUPER_ADMIN']), planilhasJose.somenteJose, planilhasJose.salvarMedicao);
routes.get('/obras/planilhas/:id/excel', planilhasJose.somenteJose, planilhasJose.excel);
routes.get('/obras/medicoes/:id', obraOperacao.medicao);
routes.put('/obras/medicoes/:id', requireRole(['ADMIN','SUPER_ADMIN']), obraOperacao.corrigirMedicao);
routes.post('/obras/medicoes/:id/cancelar', requireRole(['ADMIN','SUPER_ADMIN']), obraOperacao.cancelar);
routes.post('/obras/despesas/:id/cancelar', requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']), obraOperacao.cancelarGasto);
routes.post('/obras/fechamentos/:id/reabrir', requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']), obraOperacao.reabrirFechamento);
routes.get('/obras/:id/consulta', obraOperacao.consulta);
routes.get('/obras/:id/relatorio', obraOperacao.relatorio);
routes.put('/obras/:id', requireRole(['ADMIN','SUPER_ADMIN']), obraOperacao.editar);
routes.get('/obras/:id', obra.detalhe);

routes.get("/", (_req, res) => {
  return res.json({
    status: "API ONLINE",
  });
});

routes.get("/email-envio/me", auth, emailUsuario.status);
// Provisionamento SMTP é responsabilidade da operação, fora da tela do cliente.

// --- Rotas públicas (sem token) ---
routes.post("/usuarios/login", usuario.login);
routes.post("/usuarios/esqueci-senha", usuario.solicitarRecuperacao);
routes.post("/usuarios/redefinir-senha", usuario.redefinirSenha);

// --- Provisionamento de empresas (tenants) — só Paiva Tech (SUPER_ADMIN) ---
routes
  .route("/empresas")
  .get(auth, requireRole(["SUPER_ADMIN"]), superadmin.somenteSuperAdmin, empresa.read)
  .post(auth, requireRole(["SUPER_ADMIN"]), superadmin.somenteSuperAdmin, empresa.create);

// --- Perfil da própria empresa (branding: logo, cores, contato) ---
// Qualquer usuário autenticado pode VER; só ADMIN da empresa pode EDITAR.
// Precisa vir ANTES de "/empresas/:id", senão o Express trata "me" como :id.
routes
  .route("/empresas/me")
  .get(auth, empresa.me)
  .put(auth, requireRole(["ADMIN", "SUPER_ADMIN"]), empresa.updateMe);

routes
  .route("/empresas/:id")
  .put(auth, requireRole(["SUPER_ADMIN"]), superadmin.somenteSuperAdmin, empresa.update);

// --- Usuários da própria empresa — só ADMIN/SUPER_ADMIN da empresa ---
routes
  .route("/usuarios")
  .get(auth, requireRole(["ADMIN", "SUPER_ADMIN"]), usuario.read)
  .post(auth, requireRole(["ADMIN", "SUPER_ADMIN"]), usuario.create);
routes
  .route("/usuarios/:id")
  .put(auth, requireRole(["ADMIN", "SUPER_ADMIN"]), usuario.update)
  .delete(auth, requireRole(["ADMIN", "SUPER_ADMIN"]), usuario.remove);

routes.get("/mecanicos", auth, mecanico.apenasQap, mecanico.listar);
routes.post("/mecanicos", auth, mecanico.apenasQap, requireRole(["ADMIN", "SUPER_ADMIN"]), mecanico.salvar);
routes.put("/mecanicos/:id", auth, mecanico.apenasQap, requireRole(["ADMIN", "SUPER_ADMIN"]), mecanico.salvar);
routes.get("/fornecedores", auth, fornecedor.empresaObrigatoria, fornecedor.listar);
routes.post("/fornecedores", auth, fornecedor.empresaObrigatoria, fornecedor.salvar);
routes.put("/fornecedores/:id", auth, fornecedor.empresaObrigatoria, fornecedor.salvar);

routes.get('/compras',auth,fornecedor.empresaObrigatoria,compra.listar);
routes.post('/compras',auth,fornecedor.empresaObrigatoria,compra.salvar);
routes.get('/compras/:id',auth,fornecedor.empresaObrigatoria,compra.buscar);
routes.put('/compras/:id',auth,fornecedor.empresaObrigatoria,compra.salvar);
routes.post('/compras/:id/confirmar',auth,fornecedor.empresaObrigatoria,compra.confirmar);
routes.post('/compras/:id/cancelar',auth,fornecedor.empresaObrigatoria,compra.cancelar);
// --- Tudo abaixo exige login (auth), escopado por empresaId no controller ---
routes.route("/clientes").get(auth, cliente.read).post(auth, cliente.create);
routes.get("/clientes/consulta-cnpj/:cnpj", auth, cnpj.consultar);
routes.get("/fornecedores/consulta-cnpj/:cnpj", auth, fornecedor.empresaObrigatoria, cnpj.consultar);

routes
  .route("/clientes/:id")
  .get(auth, cliente.readOne)
  .put(auth, cliente.update)
  .delete(auth, cliente.remove);

routes.route("/servicos").get(auth, servico.read).post(auth, servico.create);

routes
  .route("/servicos/:id")
  .get(auth, servico.readOne)
  .put(auth, servico.update)
  .delete(auth, servico.remove);

routes.post('/propostas/jose/pdf/previa',auth,requireRole(['ADMIN','SUPER_ADMIN']),propostaPdfJose.somenteJose,propostaPdfJose.previa);
routes.post('/propostas/jose/pdf/importar',auth,requireRole(['ADMIN','SUPER_ADMIN']),propostaPdfJose.somenteJose,propostaPdfJose.importar);
routes.patch('/propostas/jose/pdf/:id',auth,requireRole(['ADMIN','SUPER_ADMIN']),propostaPdfJose.somenteJose,propostaPdfJose.editar);

routes.get("/propostas/metas-paiva/:mes", auth, requireRole(["ADMIN", "SUPER_ADMIN", "FINANCEIRO"]), metasPaiva.consultar);
routes.put("/propostas/metas-paiva/:mes", auth, requireRole(["ADMIN", "SUPER_ADMIN", "FINANCEIRO"]), metasPaiva.salvar);
routes.route("/propostas/kanban").get(auth, proposta.readKanban);
routes.route("/propostas").get(auth, proposta.read).post(auth, proposta.create);

routes.route("/propostas/dashboard").get(auth, proposta.dashboard);
routes.get("/dashboard/qap", auth, mecanico.apenasQap, dashboardQap);
routes.get("/qap/relatorio-vendas", auth, mecanico.apenasQap, requireRole(["ADMIN", "SUPER_ADMIN", "FINANCEIRO"]), relatorioQap.vendas);
routes.get("/propostas/qap/operacao", auth, mecanico.apenasQap, operacaoQap.listar);
routes.get("/propostas/qap/descontos", auth, mecanico.apenasQap, requireRole(["ADMIN", "SUPER_ADMIN"]), descontoQap.filaDescontosQap);
routes.post("/propostas/qap/descontos/:id", auth, mecanico.apenasQap, requireRole(["VENDEDOR", "ADMIN", "SUPER_ADMIN"]), descontoQap.solicitarDescontoQap);
routes.patch("/propostas/qap/descontos/:id", auth, mecanico.apenasQap, requireRole(["ADMIN", "SUPER_ADMIN"]), descontoQap.decidirDescontoQap);
routes.patch("/propostas/qap/compras/item/:id", auth, mecanico.apenasQap, operacaoQap.marcarItemComprado);
routes.patch("/propostas/qap/operacao/:id", auth, mecanico.apenasQap, operacaoQap.atualizar);
routes.get("/servicos/qap/ultima-cotacao/:id", auth, mecanico.apenasQap, operacaoQap.ultimaCotacao);

routes.route("/colunas-kanban").get(auth, colunaKanban.read).post(auth, colunaKanban.create);
routes
  .route("/colunas-kanban/:id")
  .put(auth, colunaKanban.update)
  .delete(auth, colunaKanban.remove);

routes.get("/observacoes/observacoes-padrao", auth, proposta.observacoesPadrao);

routes.post("/propostas/:id/pdf", auth, proposta.gerarPdf);
routes.post("/propostas/:id/faturamento-externo", auth, faturamentoExterno.registrar);
routes.get("/propostas/:id/download", auth, proposta.downloadPdf);
routes.get("/propostas/:id/visualizar", auth, proposta.visualizarPdf);
routes.post("/propostas/:id/email", auth, proposta.enviarEmail);
routes.get("/propostas/:id/whatsapp", auth, proposta.whatsapp);
routes.post("/propostas/:id/duplicar", auth, proposta.duplicar);

routes
  .route("/propostas/:id")
  .get(auth, proposta.readOne)
  .put(auth, proposta.update)
  .delete(auth, proposta.remove);

routes.route("/agenda").get(auth, agenda.read).post(auth, agenda.create);

routes.route("/agenda/dashboard").get(auth, agenda.dashboard);

routes
  .route("/agenda/:id")
  .get(auth, agenda.readOne)
  .put(auth, agenda.update)
  .delete(auth, agenda.remove);

routes.route("/templates").get(auth, template.read).post(auth, template.create);

routes
  .route("/templates/:id")
  .get(auth, template.readOne)
  .put(auth, template.update)
  .delete(auth, template.remove);

routes.route("/vendedores").get(auth, vendedor.read).post(auth, vendedor.create);

routes
  .route("/vendedores/:id")
  .get(auth, vendedor.readOne)
  .put(auth, vendedor.update)
  .delete(auth, vendedor.remove);

routes.use("/fiscal", (_req,res,next)=>{const json=res.json.bind(res);res.json=((body:any)=>json(JSON.parse(JSON.stringify(body,(key,value)=>["certificadoCriptografado","tokenHomologacao","tokenProducao"].includes(key)?undefined:value)))) as typeof res.json;next();});
routes.post("/fiscal/sba/certificado/validar",auth,requireRole(["ADMIN","SUPER_ADMIN"]),certificado.prevalidarSba);
routes.post("/fiscal/empresas/:id/certificado",auth,requireRole(["ADMIN","SUPER_ADMIN"]),certificado.upload);
routes.get("/fiscal/arquivos",auth,fornecedor.apenasSba,arquivoFiscal.listar);
routes.post("/fiscal/arquivos",auth,fornecedor.apenasSba,arquivoFiscal.criar);
routes.get("/fiscal/arquivos/:id/:tipo",auth,fornecedor.apenasSba,arquivoFiscal.baixar);
routes.post('/fiscal/sba/nfe-externa/previa',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),nfeExternaSba.previa);
routes.post('/fiscal/sba/nfe-externa/importar',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),nfeExternaSba.importar);
routes.get('/fiscal/sba/nfe-externa/:id/:tipo',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),nfeExternaSba.baixar);
// Módulo fiscal
routes.get("/fiscal/dashboard", auth, fiscal.dashboard);
routes.get("/fiscal/sba/integracoes/status", auth, integracaoFiscalSba.diagnosticoFiscalSba);
routes.get("/fiscal/new-floor/nfe/sefaz-sp/status/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),integracaoFiscalSba.conferirSefazSpNewFloor);
routes.get("/fiscal/sba/nfe/sefaz-sp/status/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),integracaoFiscalSba.conferirSefazSpSba);
routes.get("/fiscal/newfloor/padroes/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesNewFloor.ler);
routes.put("/fiscal/newfloor/padroes/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesNewFloor.salvar);
routes.get("/fiscal/sba/padroes",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesSba.listar);
routes.put("/fiscal/sba/padroes/empresa/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesSba.salvarEmpresa);
routes.post("/fiscal/sba/padroes/servico",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesSba.criarServico);
routes.put("/fiscal/sba/padroes/servico/:id",auth,requireRole(["ADMIN","SUPER_ADMIN"]),padroesSba.salvarServico);
routes.post("/fiscal/sba/nfse/certificado/:emissoraId/testar",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.diagnosticarAssinatura);
routes.post("/fiscal/sba/nfse/certificado/:emissoraId/testar-sefin",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.testarTlsSefin);
routes.post("/fiscal/sba/nfse/notas/:id/preparar-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),producaoSba.prepararProducaoSba);
routes.post("/fiscal/sba/nfse/notas/:id/transmitir-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),producaoSba.transmitirProducaoSba);
routes.post("/fiscal/sba/nfse/notas/:id/consultar-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),producaoSba.consultarProducaoSba);
routes.get("/fiscal/sba/nfse/notas/:id/pdf-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),producaoSba.pdfAutorizadoProducaoSba);
routes.get("/fiscal/sba/nfse/notas/:id/xml-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),producaoSba.xmlAutorizadoProducaoSba);
routes.post("/fiscal/sba/nfse/notas/:id/transmitir-homologacao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),transmissaoSba.transmitirHomologacaoSba);
routes.post("/fiscal/sba/nfse/notas/:id/consultar",auth,requireRole(["ADMIN","SUPER_ADMIN"]),transmissaoSba.consultarHomologacaoSba);
routes.get("/fiscal/sba/nfse/notas/:id/xml",auth,requireRole(["ADMIN","SUPER_ADMIN"]),transmissaoSba.xmlAutorizadoSba);
routes.get("/fiscal/sba/nfse/preparacao/:notaId",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.prepararNota);
routes.get("/fiscal/sba/nfse/preparacao/:notaId/xml",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.baixarPreviaDps);
routes.post("/fiscal/sba/nfse/preparacao/:notaId/assinar",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.baixarDpsAssinada);
routes.post("/fiscal/sba/nfse/preparacao/:notaId/validar-xsd",auth,requireRole(["ADMIN","SUPER_ADMIN"]),nfseNacionalSba.validarXsdDps);
routes.get('/fiscal/acervo-nacional/xml',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.xmlAcervo);
routes.get('/fiscal/acervo-nacional',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.acervo);
routes.post('/fiscal/acervo-nacional/sincronizar',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.sincronizar);
routes.post('/fiscal/acervo-nacional/conciliar',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.conciliar);
routes.get('/fiscal/sba/acervo/xml',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.xmlAcervo);
routes.get('/fiscal/sba/acervo',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.acervo);
routes.post('/fiscal/sba/acervo/sincronizar',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.sincronizar);
routes.post('/fiscal/sba/acervo/conciliar',auth,requireRole(['ADMIN','SUPER_ADMIN','FINANCEIRO']),notasRecebidas.conciliar);
routes.get("/fiscal/recebidas",auth,requireRole(["ADMIN","SUPER_ADMIN","FINANCEIRO"]),notasRecebidas.listar);
routes.post("/fiscal/recebidas/importar",auth,requireRole(["ADMIN","SUPER_ADMIN","FINANCEIRO"]),notasRecebidas.importarParaPagar);
routes.route("/fiscal/empresas")
  .get(auth, fiscal.listarEmpresas)
  .post(auth, fiscal.criarEmpresa);
routes.route("/fiscal/empresas/:id")
  .put(auth, fiscal.atualizarEmpresa)
  .delete(auth, fiscal.removerEmpresa);
routes.get("/fiscal/propostas/:id/importar", auth, fiscal.importarProposta);
routes.get("/fiscal/logs", auth, fiscal.listarLogs);
routes.route("/fiscal/notas")
  .get(auth, fiscal.listarNotas)
  .post(auth, fiscal.criarNota);
routes.route("/fiscal/notas/:id")
  .get(auth, fiscal.buscarNota)
  .put(auth, fiscal.atualizarNota)
  .delete(auth, fiscal.removerNota);
routes.get("/fiscal/notas/:id/conferir",auth,fiscal.conferirNota);
routes.post("/fiscal/notas/:id/preparar-nacional",auth,requireRole(["ADMIN","SUPER_ADMIN"]),fiscal.prepararDocumentoNewFloor);
routes.get("/fiscal/notas/:id/documento-nacional/:formato",auth,fiscal.baixarDocumentoNewFloor);
routes.get("/fiscal/notas/:id/payload", auth, fiscal.visualizarPayload);
routes.post("/fiscal/notas/:id/emitir", auth, fiscal.emitirNota);
routes.get("/fiscal/atalho-boleto-santander", auth, requireRole(["ADMIN", "SUPER_ADMIN"]), atalhoBoletoSantander);
routes.get("/fiscal/notas/:id/boleto-santander/pdf", auth, requireRole(["ADMIN", "SUPER_ADMIN"]), baixarBoletoSantander);
routes.post("/fiscal/notas/:id/boleto-santander", auth, requireRole(["ADMIN", "SUPER_ADMIN"]), processarBoletoSantander);
routes.post("/fiscal/notas/:id/enviar-emails", auth, fiscal.enviarEmailsNewFloor);
routes.post("/fiscal/notas/:id/consultar", auth, fiscal.consultarNota);
routes.post("/fiscal/notas/:id/cancelar", auth, fiscal.cancelarNota);
routes.post("/fiscal/notas/:id/carta-correcao", auth, fiscal.cartaCorrecaoNota);

// Módulo financeiro
routes.get("/financeiro/dashboard", auth, financeiro.dashboard);
routes.get("/financeiro/fluxo", auth, financeiro.fluxo);
routes.post("/financeiro/sincronizar-faturadas", auth, financeiro.sincronizarFaturadas);
routes.get("/financeiro/categorias", auth, financeiro.categorias);
routes.post("/financeiro/categorias", auth, financeiro.criarCategoria);
routes.get("/financeiro/contas", auth, financeiro.contas);
routes.post("/financeiro/contas", auth, financeiro.criarConta);
routes.post("/financeiro/propostas/:id/importar", auth, financeiro.importarProposta);
routes.route("/financeiro/lancamentos")
  .get(auth, financeiro.listar)
  .post(auth, financeiro.criar);
routes.route("/financeiro/lancamentos/:id")
  .get(auth, financeiro.buscar)
  .put(auth, financeiro.atualizar)
  .delete(auth, financeiro.excluir);
routes.get("/financeiro/conciliacao/:contaId", auth, conciliacaoPaiva.listar);
routes.post("/financeiro/conciliacao/:contaId", auth, conciliacaoPaiva.importar);
routes.patch("/financeiro/conciliacao/:contaId/:id", auth, conciliacaoPaiva.confirmar);
routes.delete("/financeiro/conciliacao/:contaId/:id", auth, conciliacaoPaiva.desfazer);
routes.get("/financeiro/dre", auth, financeiro.dre);
routes.patch("/financeiro/dre/:id/classificacao", auth, financeiro.classificarDre);
routes.post("/financeiro/lancamentos/:id/baixar", auth, financeiro.baixar);
routes.post("/financeiro/lancamentos/:id/reabrir", auth, financeiro.reabrir);
routes.post("/financeiro/lancamentos/:id/cancelar", auth, financeiro.cancelar);



routes.post("/fiscal/sba/nfse/notas/:id/cancelar-producao",auth,requireRole(["ADMIN","SUPER_ADMIN"]),cancelamentoSba.cancelarProducaoSba);
routes.post("/fiscal/sba/nfse/notas/:id/consultar-cancelamento",auth,requireRole(["ADMIN","SUPER_ADMIN"]),cancelamentoSba.consultarCancelamentoSba);
routes.get("/fiscal/sba/nfse/notas/:id/xml-cancelamento",auth,requireRole(["ADMIN","SUPER_ADMIN"]),cancelamentoSba.xmlCancelamentoSba);

export default routes;
