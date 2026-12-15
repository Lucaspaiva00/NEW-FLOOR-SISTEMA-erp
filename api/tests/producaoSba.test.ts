import {montarCancelamentoSba} from '../src/services/cancelamentoSba.service';
import {assinarCancelamentoSba} from '../src/services/xmlAssinaturaDpsSba.service';
import {validarEventoSba} from '../src/services/validacaoEventoSba.service';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createCipheriv,hkdfSync} from 'node:crypto';
import forge from 'node-forge';
import {montarDpsProducaoNewFloor,montarDpsProducaoSba,validarOperacaoProducaoSba} from '../src/services/dpsProducaoSba.service';
import {validarDestinoSba} from '../src/services/sefinTransmissaoSba.service';
import {validarDpsProducaoSba} from '../src/services/validacaoXsdProducaoSba.service';
import {assinarDpsXmlSba} from '../src/services/xmlAssinaturaDpsSba.service';
function certificadoTeste(){
  const keys=forge.pki.rsa.generateKeyPair(1024);
  const cert=forge.pki.createCertificate();
  cert.publicKey=keys.publicKey;cert.serialNumber="12";
  cert.validity.notBefore=new Date(Date.now()-86400000);
  cert.validity.notAfter=new Date(Date.now()+86400000*30);
  cert.setSubject([{name:"commonName",value:"CERTIFICADO SINTETICO SBA"}]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(keys.privateKey,forge.md.sha256.create());
  const senha="senha-de-laboratorio";
  const asn1=forge.pkcs12.toPkcs12Asn1(keys.privateKey,[cert],senha,{algorithm:"3des"});
  return {arquivo:Buffer.from(forge.asn1.toDer(asn1).getBytes(),"binary").toString("base64"),senha};
}
function envelopeTeste(arquivo:string,senha:string,empresaId=2){
  const chave=Buffer.from(hkdfSync("sha256",process.env.CERTIFICADO_ENCRYPTION_KEY!,
    "sba-certificado-a1","fiscal-v1",32));
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",chave,iv);
  cipher.setAAD(Buffer.from(empresaId+":9"));
  const data=Buffer.concat([cipher.update(JSON.stringify({arquivo,senha}),"utf8"),cipher.final()]);
  return JSON.stringify({v:1,iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),data:data.toString("base64")});
}

const nota=()=>({empresaId:2,empresa:{slug:'sba'},empresaFiscalId:9,notafiscalid:8,tipo:'NFSE',status:'RASCUNHO',propostaId:null,
 empresaFiscal:{empresaId:2,ativo:true,cnpj:'08775345000129',razaoSocial:'SBA LABORATORIO',inscricaoMunicipal:'14000008175',codigoMunicipioIbge:'3537107',certificadoCriptografado:'SIM',serieNfse:'42026',provedor:'PORTAL_NACIONAL_DIRETO',padraoNfse:'NACIONAL',ambiente:'PRODUCAO',optanteSimplesNacional:true,regimeApuracaoSimples:1,itemListaServicoPadrao:'14.13'},
 destinatarioNome:'LUCAS PAIVA TECH SOLUTIONS',destinatarioCnpj:'47051253000158',destinatarioCodigoMunicipio:'3537107',destinatarioCep:'13928232',destinatarioEndereco:'Rua Mario Zarpelom',destinatarioNumero:'195',destinatarioComplemento:'Casa',destinatarioBairro:'Jardim Triunfo',
 valorServicos:1,valorTotal:1,itens:[{descricao:'Teste de emissão',quantidade:1,valorUnitario:1}],
 payloadExtra:{sbaTesteProducao:true,cTribNac:'141302',cNBS:'101075000',opSimpNac:'3',regEspTrib:'0',tribISSQN:'1',tpRetISSQN:'1',indTotTrib:'PERCENTUAL',pTotTribFed:'0',pTotTribEst:'0',pTotTribMun:'4.28',cLocPrestacao:'3537107',ibsCbsCst:'000',ibsCbsClassTrib:'000001',ibsCbsIndOp:'050101',ibsCbsIndDest:'0'}});
test('Produção de propostas liberada, preservando isolamento e as regras do teste antigo',()=>{
 const n=nota();assert.throws(()=>validarDestinoSba(n),/somente em homologação/);assert.doesNotThrow(()=>validarDestinoSba(n,true));
 for(const alteracao of [{valorTotal:2},{destinatarioCnpj:'20985558000180'},{empresaId:1},{payloadExtra:{}},{propostaId:137},{itens:[{descricao:'SERVIÇO FICTÍCIO',quantidade:1,valorUnitario:1}]}])assert.throws(()=>validarOperacaoProducaoSba({...n,...alteracao}));
 assert.throws(()=>validarDestinoSba({...n,empresaFiscal:{...n.empresaFiscal,serieNfse:'70000'}},true),/série/);
});
test('DPS de produção é assinada e validada exclusivamente contra o XSD oficial de produção',async()=>{
 const segredo=process.env.CERTIFICADO_ENCRYPTION_KEY;
 try{
 process.env.CERTIFICADO_ENCRYPTION_KEY='laboratorio-producao-sba';
 const previa=montarDpsProducaoSba(nota(),new Date('2026-11-04T23:00:00Z'));
 assert.deepEqual(previa.pendencias,[]);assert.match(previa.xml,/<tpAmb>1<\/tpAmb>/);
 assert.match(previa.xml,/<IBSCBS><finNFSe>0<\/finNFSe>/);
 assert.match(previa.xml,/<xDescServ>Teste de emissão<\/xDescServ><cNBS>101075000<\/cNBS>/);
 const c=certificadoTeste();const assinada=assinarDpsXmlSba(previa.xml,envelopeTeste(c.arquivo,c.senha),2,9);
 const resultado=await validarDpsProducaoSba(assinada.xmlAssinado);
 assert.equal(resultado.valido,true,String(resultado.erro));assert.equal(resultado.versao,'PROD-v1.01-20260209');
 }finally{if(segredo===undefined)delete process.env.CERTIFICADO_ENCRYPTION_KEY;else process.env.CERTIFICADO_ENCRYPTION_KEY=segredo;}
});

function notaNormal(){const n:any=nota();delete n.payloadExtra.sbaTesteProducao;return {...n,clienteId:10,propostaId:137,proposta:{propostaid:137,empresaId:2,clienteId:10,subtotal:4500.50,frete:0,status:'APROVADA'},destinatarioNome:'Cliente de laboratório',destinatarioCnpj:'20985558000180',valorServicos:4500.50,valorTotal:4500.50,itens:[{descricao:'Serviço de serralheria de laboratório',quantidade:2,valorUnitario:2250.25,valorBruto:4500.50,valorDesconto:0}]};}
test('Proposta real aceita outro tomador/valor e gera XML com total exato e município por nota',()=>{
 const n=notaNormal();const d=montarDpsProducaoSba(n);assert.deepEqual(d.pendencias,[]);
 assert.match(d.xml,/<vServ>4500.50<\/vServ>/);assert.match(d.xml,/<CNPJ>20985558000180<\/CNPJ>/);assert.match(d.xml,/<cLocPrestacao>3537107<\/cLocPrestacao>/);
 for(const a of [{valorTotal:1},{propostaId:null},{proposta:{...n.proposta,empresaId:1}},{payloadExtra:{...n.payloadExtra,testeHomologacao:true}},{valorRetencoes:10},{issRetido:true},{itens:[{...n.itens[0],valorBruto:12}]},{valorFrete:20}])assert.throws(()=>validarOperacaoProducaoSba({...n,...a}));
});
test('DPS de proposta com valor real passa assinatura e XSD de produção sem transmissão',async()=>{
 const old=process.env.CERTIFICADO_ENCRYPTION_KEY;process.env.CERTIFICADO_ENCRYPTION_KEY='laboratorio-producao-sba';
 try{const n=notaNormal();const c=certificadoTeste();const d=montarDpsProducaoSba(n);const a=assinarDpsXmlSba(d.xml,envelopeTeste(c.arquivo,c.senha),2,9);const r=await validarDpsProducaoSba(a.xmlAssinado);assert.equal(r.valido,true,String(r.erro));}
 finally{if(old===undefined)delete process.env.CERTIFICADO_ENCRYPTION_KEY;else process.env.CERTIFICADO_ENCRYPTION_KEY=old;}
});

test('cancelamento assinado com A1 sintético passa XSD oficial e não faz requisição fiscal',async()=>{
 const old=process.env.CERTIFICADO_ENCRYPTION_KEY;process.env.CERTIFICADO_ENCRYPTION_KEY='laboratorio-producao-sba';
 try{const n:any=nota();n.status='AUTORIZADA';n.chave='2'.repeat(50);const c=certificadoTeste();const d=montarCancelamentoSba(n,'9','Cancelamento para validação em laboratório.');const a=assinarCancelamentoSba(d.xml,envelopeTeste(c.arquivo,c.senha),2,9);const r=await validarEventoSba(a.xmlAssinado);assert.equal(r.valido,true,String(r.erro));assert.ok(a.signatureVerificada);}
 finally{if(old===undefined)delete process.env.CERTIFICADO_ENCRYPTION_KEY;else process.env.CERTIFICADO_ENCRYPTION_KEY=old;}
});

test('New Floor assina o leiaute de produção sem Focus e preserva o endereço da obra no XML', async () => {
 const oldFlag=process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL;
 const oldKey=process.env.CERTIFICADO_ENCRYPTION_KEY;
 process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL='true';
 process.env.CERTIFICADO_ENCRYPTION_KEY='laboratorio-producao-newfloor';
 try {
  const n=notaNormal();
  n.empresaId=1;
  n.empresa={slug:'new-floor'};
  n.propostaId=null;
  n.proposta=null;
  n.empresaFiscal={...n.empresaFiscal,empresaId:1,cnpj:'46429017000160',provedor:'FOCUS_NFE',codigoMunicipioIbge:'3512803',itemListaServicoPadrao:'070701'};
  n.destinatarioEmail='principal@example.com;financeiro@example.com';
  n.destinatarioTelefone='(19) 99999-0000';
  n.destinatarioIm='123456';
  n.art='123456';
  n.informacoesAdicionais='Serviço conforme contrato';
  n.payloadExtra={
   codigo_municipio_prestacao:'3512803',codigo_nbs:'101075000',inscricao_municipal_prestador:null,
   situacao_tributaria_pis_cofins:'08',percentual_total_tributos_federais:0,
   percentual_total_tributos_estaduais:0,percentual_total_tributos_municipais:4.28,
   cep_obra:'13150000',logradouro_obra:'Rua da Obra',numero_obra:'21',bairro_obra:'Centro',
  };
  const semObra={...n,payloadExtra:{...n.payloadExtra,cep_obra:undefined,logradouro_obra:undefined,numero_obra:undefined,bairro_obra:undefined}};
  assert.match(montarDpsProducaoNewFloor(semObra).pendencias.join(" "),/exige dados da obra/);
  const d=montarDpsProducaoNewFloor(n);
  assert.deepEqual(d.pendencias,[]);
  assert.match(d.xml,/<obra><end><CEP>13150000<\/CEP>/);
  assert.match(d.xml,/<infoCompl><idDocTec>123456<\/idDocTec><xInfComp>Serviço conforme contrato<\/xInfComp>/);
  assert.match(d.xml,/<email>principal@example.com<\/email>/);
  assert.doesNotMatch(d.xml,/<prest><CNPJ>46429017000160<\/CNPJ><IM>/);
  const c=certificadoTeste();
  const a=assinarDpsXmlSba(d.xml,envelopeTeste(c.arquivo,c.senha,1),1,9);
  const r=await validarDpsProducaoSba(a.xmlAssinado);
  assert.equal(r.valido,true,String(r.erro));
  assert.throws(()=>montarDpsProducaoNewFloor({...n,empresaFiscal:{...n.empresaFiscal,cnpj:'11111111000111'}}),/indisponível/);
  assert.throws(()=>montarDpsProducaoNewFloor({...n,payloadEnviado:{cnpj_prestador:n.empresaFiscal.cnpj}}),/indisponível/);
  assert.throws(()=>montarDpsProducaoNewFloor({...n,issRetido:true}),/retenções/);
 } finally {
  if(oldFlag===undefined)delete process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL;else process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL=oldFlag;
  if(oldKey===undefined)delete process.env.CERTIFICADO_ENCRYPTION_KEY;else process.env.CERTIFICADO_ENCRYPTION_KEY=oldKey;
 }
});
