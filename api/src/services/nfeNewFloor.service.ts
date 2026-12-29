import {randomInt} from 'node:crypto';
import {request} from 'node:https';
import {DOMParser, XMLSerializer} from '@xmldom/xmldom';
import forge from 'node-forge';
import {SignedXml} from 'xml-crypto';
import {comA1ConsultaNacional} from './sefinTransmissaoSba.service';
import {CA_SEFAZ_SP} from './statusNfeSba.service';

const NS = 'http://www.portalfiscal.inf.br/nfe';
const WSDL = NS + '/wsdl/NFeAutorizacao4';
const URL_HOMOLOGACAO = 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx';
const URL_PRODUCAO = 'https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx';
const NOME_TESTE = 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';
export const nfeNewFloor = (nota: any) => nota?.empresaId === 1 && nota.tipo === 'NFE' &&
  String(nota.empresaFiscal?.cnpj).replace(/\D/g, '') === '46429017000160';

function exigir(ok: unknown, mensagem: string): asserts ok {
  if (!ok) throw Object.assign(new Error(mensagem), {statusCode: 422});
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[c]!));
const tag = (chave: string, valor: unknown) => '<' + chave + '>' + esc(valor) + '</' + chave + '>';
const tags = (valores: Record<string, unknown>) => Object.entries(valores).map(([k,v]) => tag(k,v)).join('');
const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '');
const money = (v: unknown) => Number(v ?? 0).toFixed(2);
const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const pad = (v: unknown, n: number) => String(v).padStart(n, '0');

function ratearDesconto(desconto: number, saldos: number[], total: number) {
  if (!desconto) return saldos.map(() => 0);
  const divisor = BigInt(total);
  const parcelas = saldos.map((saldo, index) => {
    const produto = BigInt(desconto) * BigInt(saldo);
    return {index, valor: Number(produto / divisor), resto: Number(produto % divisor)};
  });
  const rateio = parcelas.map(p => p.valor);
  const centavosRestantes = desconto - rateio.reduce((soma, valor) => soma + valor, 0);
  parcelas.sort((a, b) => b.resto - a.resto || a.index - b.index);
  for (const {index} of parcelas.slice(0, centavosRestantes)) rateio[index]++;
  return rateio;
}

function endereco(d: {logradouro:any,numero:any,complemento?:any,bairro:any,municipio:any,cidade:any,uf:any,cep:any}, campo: string) {
  exigir(d.logradouro && d.numero && d.bairro && d.cidade && d.uf === 'SP' &&
    /^35\d{5}$/.test(digits(d.municipio)) && /^\d{8}$/.test(digits(d.cep)),
    'Complete endereço, CEP e município IBGE paulista do ' + campo + '.');
  return tags({xLgr:d.logradouro,nro:d.numero}) + (d.complemento ? tag('xCpl',d.complemento) : '') +
    tags({xBairro:d.bairro,cMun:digits(d.municipio),
    xMun:d.cidade,UF:d.uf,CEP:digits(d.cep),cPais:1058,xPais:'BRASIL'});
}

type ProducaoNfe = {numero: number; pagamento: '15'};

function contribuicao(tributo: 'PIS' | 'COFINS', cst: string, base: unknown, aliquota: unknown,
    valor: unknown, linha: string) {
  if (/^(07|08|09)$/.test(cst)) {
    exigir([base, aliquota, valor].every(v => Number(v ?? 0) === 0),
      linha + 'os valores de ' + tributo + ' precisam estar zerados para o CST ' + cst + '.');
    return '<' + tributo + '><' + tributo + 'NT>' + tag('CST', cst) + '</' + tributo + 'NT></' + tributo + '>';
  }
  exigir(cst === '49' && [base, aliquota, valor].every(v => v != null && v !== '' && Number(v) === 0),
    linha + 'confirme o CST de ' + tributo + '. Para CST 49, informe base, alíquota e valor zero quando confirmados pela contabilidade.');
  return '<' + tributo + '><' + tributo + 'Outr>' + tags({CST:cst,vBC:'0.00',
    ['p' + tributo]:'0.00',['v' + tributo]:'0.00'}) + '</' + tributo + 'Outr></' + tributo + '>';
}

export function montarNfeNewFloor(n: any, agora = new Date(), codigo = randomInt(10000000, 99999999), producao?: ProducaoNfe) {
  const e = n.empresaFiscal;
  exigir(nfeNewFloor(n) && e.estado === 'SP' && e.ativo, 'Selecione a emissora paulista ativa da New Floor.');
  exigir(!producao || (e.ambiente === 'PRODUCAO' && producao.pagamento === '15'),
    'A emissão em produção requer emissora em Produção e pagamento por boleto bancário.');
  exigir(Number(e.regimeTributario) === 1 && /^\d{12}$/.test(digits(e.inscricaoEstadual)),
    'Confira o CRT do Simples Nacional e a inscrição estadual da New Floor.');
  exigir(n.finalidadeEmissao === 1 && n.consumidorFinal === 1 && n.modalidadeFrete === 9 &&
    [1,9].includes(n.indicadorIeDestinatario) && [1,2,3,4,5,9].includes(n.presencaComprador),
    'Este emissor aceita venda normal a consumidor final, sem frete.');
  exigir(n.naturezaOperacao && String(n.naturezaOperacao).length <= 60, 'Informe a natureza fiscal da operação.');
  exigir([n.valorFrete,n.valorSeguro,n.valorOutrasDespesas,n.valorRetencoes]
    .every(v => cents(v) === 0), 'Este emissor aceita notas sem frete, seguro, outras despesas ou retenções.');
  const serie = String(n.serie || e.serieNfe || '');
  const numero = producao?.numero ?? n.notafiscalid;
  exigir(/^\d{1,3}$/.test(serie) && Number(serie) <= 889, 'Configure a série da NF-e na emissora.');
  exigir(Number.isInteger(numero) && numero > 0 && numero <= 999999999, 'Informe o número fiscal disponível para a série.');
  const emitEnd = endereco({logradouro:e.endereco,numero:e.numero,complemento:e.complemento,bairro:e.bairro,
    municipio:e.codigoMunicipioIbge,cidade:e.cidade,uf:e.estado,cep:e.cep}, 'emitente');
  const destEnd = endereco({logradouro:n.destinatarioEndereco,numero:n.destinatarioNumero,complemento:n.destinatarioComplemento,
    bairro:n.destinatarioBairro,municipio:n.destinatarioCodigoMunicipio,cidade:n.destinatarioCidade,
    uf:n.destinatarioEstado,cep:n.destinatarioCep}, 'destinatário');
  const cnpj = digits(n.destinatarioCnpj);
  const cpf = digits(n.destinatarioCpf);
  exigir(/^\d{14}$/.test(cnpj) || /^\d{11}$/.test(cpf), 'Informe CNPJ ou CPF do destinatário.');
  const ie = digits(n.destinatarioIe);
  exigir(n.indicadorIeDestinatario !== 1 || (cnpj && /^\d{12}$/.test(ie)),
    'Informe a inscrição estadual paulista do destinatário contribuinte.');
  exigir(!producao || n.indicadorIeDestinatario === 1 || !ie,
    'Confirme o indicador de ICMS do destinatário. Há uma inscrição estadual registrada para um não contribuinte.');
  exigir(!producao || String(n.destinatarioNome || '').trim().length >= 2,
    'Informe a razão social ou o nome do destinatário.');
  const data = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo',year:'numeric',
    month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
    .format(agora).replace(' ', 'T') + '-03:00';
  const cnf = pad(codigo, 8);
  const base = '35' + data.slice(2,4) + data.slice(5,7) + digits(e.cnpj) + '55' + pad(serie,3) + pad(numero,9) + '1' + cnf;
  const soma = [...base].reverse().reduce((acc, d, i) => acc + Number(d) * (2 + i % 8), 0);
  const digito = soma % 11 < 2 ? 0 : 11 - soma % 11;
  const chave = base + digito;
  const materiais: unknown = n.itens;
  exigir(Array.isArray(materiais) && materiais.length > 0 && materiais.length <= 990, 'Inclua os itens de material.');
  let totalBruto = 0;
  let totalLiquidoItens = 0;
  const itens = materiais.map((i, index) => {
    const linha = 'Item ' + (index + 1) + ': ';
    const ncm = digits(i.ncm);
    const cfop = digits(i.cfop || e.cfopDentroEstado);
    const csosn = String(i.icmsSituacaoTributaria || e.icmsSituacaoTributariaPadrao || '');
    const pis = String(i.pisSituacaoTributaria || e.pisSituacaoTributariaPadrao || '');
    const cofins = String(i.cofinsSituacaoTributaria || e.cofinsSituacaoTributariaPadrao || '');
    const origem = String(i.icmsOrigem ?? e.icmsOrigemPadrao ?? '');
    exigir(i.codigo && i.descricao && i.unidade && /^\d{8}$/.test(ncm) && /^5\d{3}$/.test(cfop),
      linha + 'confira código, descrição, unidade, NCM e CFOP.');
    exigir(csosn === '102' && /^[0-8]$/.test(origem), linha + 'informe o CSOSN 102 e a origem ICMS separadamente.');
    const quantidade = Number(i.quantidade);
    const unitario = Number(i.valorUnitario);
    const bruto = cents(i.valorBruto);
    const desconto = cents(i.valorDesconto);
    exigir(quantidade > 0 && unitario > 0 && Number.isSafeInteger(bruto) && bruto > 0 &&
      bruto === cents(quantidade * unitario) && [i.icmsValor,i.pisValor,i.cofinsValor].every(v=>cents(v)===0),
      linha + 'confira quantidade, valor unitário, total e tributos.');
    exigir(Number.isSafeInteger(desconto) && desconto >= 0 && desconto <= bruto,
      linha + 'o desconto precisa estar entre zero e o valor bruto do item.');
    totalBruto += bruto;
    totalLiquidoItens += bruto - desconto;
    const descricao = !producao && index === 0 ? 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL' : i.descricao;
    const prod = tags({cProd:i.codigo,cEAN:'SEM GTIN',xProd:descricao,NCM:ncm}) +
      (i.cest ? tag('CEST',digits(i.cest)) : '') +
      tags({CFOP:cfop,uCom:i.unidade,qCom:quantidade.toFixed(4),vUnCom:unitario.toFixed(6),
        vProd:money(i.valorBruto),cEANTrib:'SEM GTIN',uTrib:i.unidade,qTrib:quantidade.toFixed(4),
        vUnTrib:unitario.toFixed(6)});
    const imposto = '<imposto><ICMS><ICMSSN102>' + tags({orig:origem,CSOSN:csosn}) + '</ICMSSN102></ICMS>' +
      contribuicao('PIS',pis,i.pisBaseCalculo,i.pisAliquota,i.pisValor,linha) +
      contribuicao('COFINS',cofins,i.cofinsBaseCalculo,i.cofinsAliquota,i.cofinsValor,linha) + '</imposto>';
    return {bruto, desconto, prod, imposto};
  });
  const descontoGeral = cents(n.valorDesconto);
  exigir(Number.isSafeInteger(totalBruto) && Number.isSafeInteger(descontoGeral) &&
    descontoGeral >= 0 && descontoGeral <= totalLiquidoItens,
    'O desconto geral precisa estar entre zero e a soma dos itens após os descontos individuais.');
  const total = totalLiquidoItens - descontoGeral;
  exigir(total === cents(n.valorTotal) && totalLiquidoItens === cents(n.valorProdutos),
    'O total dos itens e dos descontos diverge do total da nota.');
  const rateio = ratearDesconto(descontoGeral, itens.map(item => item.bruto - item.desconto), totalLiquidoItens);
  const itensXml = itens.map(({prod, imposto, desconto}, index) => {
    const descontoItem = desconto + rateio[index];
    const descontoXml = descontoItem ? tag('vDesc',money(descontoItem/100)) : '';
    return '<det nItem="' + (index+1) + '"><prod>' + prod + descontoXml + tag('indTot',1) +
      '</prod>' + imposto + '</det>';
  }).join('');
  const z = '0.00';
  const xml = '<NFe xmlns="' + NS + '"><infNFe versao="4.00" Id="NFe' + chave + '"><ide>' +
    tags({cUF:35,cNF:cnf,natOp:n.naturezaOperacao,mod:55,serie:Number(serie),nNF:numero,dhEmi:data,
      tpNF:1,idDest:1,cMunFG:digits(e.codigoMunicipioIbge),tpImp:1,tpEmis:1,cDV:digito,tpAmb:producao ? 1 : 2,
      finNFe:1,indFinal:1,indPres:n.presencaComprador,indIntermed:0,procEmi:0,verProc:'PaivaTech ERP'}) +
    '</ide><emit>' + tags({CNPJ:digits(e.cnpj),xNome:e.razaoSocial}) + '<enderEmit>' + emitEnd +
    '</enderEmit>' + tags({IE:digits(e.inscricaoEstadual),CRT:1}) + '</emit><dest>' +
    (cnpj ? tag('CNPJ',cnpj) : tag('CPF',cpf)) + tag('xNome',producao ? n.destinatarioNome : NOME_TESTE) + '<enderDest>' +
    destEnd + '</enderDest>' + tag('indIEDest',n.indicadorIeDestinatario) +
    (n.indicadorIeDestinatario === 1 ? tag('IE',ie) : '') + '</dest>' + itensXml + '<total><ICMSTot>' +
    tags({vBC:z,vICMS:z,vICMSDeson:z,vFCP:z,vBCST:z,vST:z,vFCPST:z,vFCPSTRet:z,vProd:money(totalBruto/100),
      vFrete:z,vSeg:z,vDesc:money((totalBruto-total)/100),vII:z,vIPI:z,vIPIDevol:z,vPIS:z,vCOFINS:z,vOutro:z,vNF:money(total/100)}) +
    '</ICMSTot></total><transp><modFrete>9</modFrete></transp><pag><detPag>' +
    tags({tPag:producao?.pagamento ?? '90',vPag:producao ? money(total/100) : '0.00'}) + '</detPag></pag>' +
    (producao && n.informacoesAdicionais ? '<infAdic>' + tag('infCpl',n.informacoesAdicionais) + '</infAdic>' : '') +
    '</infNFe></NFe>';
  return {xml,chave,numero:String(numero),serie:String(Number(serie))};
}

export async function comNfeNewFloorAssinada<T>(nota:any, dados:ReturnType<typeof montarNfeNewFloor>,
    usar: (xml:string,pfx:Buffer,senha:string)=>Promise<T>) {
  return comA1ConsultaNacional(nota.empresaFiscal, async (pfx,senha) => {
    const pacote = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')), senha);
    const oid = forge.pki.oids;
    const chave = [oid.pkcs8ShroudedKeyBag,oid.keyBag].flatMap(tipo =>
      pacote.getBags({bagType:tipo})[tipo] ?? []).find(b => b.key)?.key;
    const cert = (pacote.getBags({bagType:oid.certBag})[oid.certBag] ?? []).find(b =>
      b.cert && chave && 'n' in chave && 'n' in b.cert.publicKey && chave.n.equals(b.cert.publicKey.n))?.cert;
    exigir(chave && cert, 'O A1 não contém um par de assinatura válido.');
    const c14n = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
    const assinatura = new SignedXml({privateKey:forge.pki.privateKeyToPem(chave),
      publicCert:forge.pki.certificateToPem(cert),getKeyInfoContent:SignedXml.getKeyInfoContent,
      canonicalizationAlgorithm:c14n,signatureAlgorithm:'http://www.w3.org/2000/09/xmldsig#rsa-sha1'});
    const xpath = "/*[local-name()='NFe']/*[local-name()='infNFe']";
    assinatura.addReference({xpath,transforms:['http://www.w3.org/2000/09/xmldsig#enveloped-signature',c14n],
      digestAlgorithm:'http://www.w3.org/2000/09/xmldsig#sha1'});
    assinatura.computeSignature(dados.xml,{location:{reference:xpath,action:'after'}});
    return usar(assinatura.getSignedXml(),pfx,senha);
  });
}

export function interpretarAutorizacaoNfeNewFloor(xmlRetorno: string, xml: string, chave: string, ambiente: '1' | '2') {
  if (/<!DOCTYPE/i.test(xmlRetorno)) throw Error('Resposta XML inválida da SEFAZ.');
  const retorno = new DOMParser().parseFromString(xmlRetorno,'application/xml').getElementsByTagNameNS(NS,'retEnviNFe')[0];
  const ler = (no:typeof retorno | undefined,nome:string) =>
    Array.from(no?.childNodes ?? []).find(n=>(n as typeof retorno).localName===nome)?.textContent?.trim() || '';
  const prot = retorno?.getElementsByTagNameNS(NS,'protNFe')[0];
  const inf = prot?.getElementsByTagNameNS(NS,'infProt')[0];
  const lote = ler(retorno,'cStat');
  const codigo = ler(inf,'cStat') || lote;
  const protocolo = ler(inf,'nProt');
  if (ler(retorno,'tpAmb') !== ambiente || !/^\d{3}$/.test(codigo) ||
      (inf && (ler(inf,'chNFe') !== chave || ler(inf,'tpAmb') !== ambiente)))
    throw Error('Resposta de autorização não confere com o envio.');
  const autorizada = lote === '104' && ['100','150'].includes(codigo) && /^\d{15,17}$/.test(protocolo);
  const rejeitada = /^[2-9]\d{2}$/.test(codigo) && !['204','539'].includes(codigo);
  const xmlProcessado = autorizada && prot ? '<nfeProc xmlns="' + NS + '" versao="4.00">' + xml +
    new XMLSerializer().serializeToString(prot) + '</nfeProc>' : undefined;
  return {codigo,protocolo,autorizada,rejeitada,xmlRetorno,mensagem:ler(inf,'xMotivo') || ler(retorno,'xMotivo'),
    ...(xmlProcessado ? {xmlProcessado} : {})};
}

export function transmitirNfeNewFloor(xml:string, chave:string, pfx:Buffer, senha:string, ambiente: '1' | '2' = '2') {
  const body = '<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>' +
    '<nfeDadosMsg xmlns="' + WSDL + '"><enviNFe xmlns="' + NS + '" versao="4.00">' +
    tag('idLote',chave.slice(-15)) + '<indSinc>1</indSinc>' + xml + '</enviNFe></nfeDadosMsg></soap:Body></soap:Envelope>';
  return new Promise<ReturnType<typeof interpretarAutorizacaoNfeNewFloor>>((resolve,reject)=>{
    const req = request(ambiente === '1' ? URL_PRODUCAO : URL_HOMOLOGACAO,{method:'POST',pfx,passphrase:senha,ca:CA_SEFAZ_SP,
      rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{
        'Content-Type':'application/soap+xml; charset=utf-8; action="' + WSDL + '/nfeAutorizacao"',
        'Content-Length':Buffer.byteLength(body),
      }},res=>{
      let tamanho = 0;
      const partes:Buffer[] = [];
      res.on('data',(parte:Buffer)=>{
        tamanho += parte.length;
        if (tamanho > 1024*1024) req.destroy(new Error('Resposta da SEFAZ excedeu o limite.'));
        else partes.push(parte);
      });
      res.on('error',reject);
      res.on('end',()=>{
        try {
          const xmlRetorno = Buffer.concat(partes).toString('utf8');
          if (res.statusCode !== 200) throw Error(`A SEFAZ respondeu com HTTP ${res.statusCode}.`);
          resolve(interpretarAutorizacaoNfeNewFloor(xmlRetorno,xml,chave,ambiente));
        } catch(error) {reject(error);}
      });
    });
    req.setTimeout(25000,()=>req.destroy(new Error('Tempo limite da SEFAZ.')));
    req.on('error',reject);
    req.end(body);
  });
}
