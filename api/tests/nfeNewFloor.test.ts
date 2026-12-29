import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DOMParser} from '@xmldom/xmldom';
import {interpretarAutorizacaoNfeNewFloor, montarNfeNewFloor} from '../src/services/nfeNewFloor.service';

function rascunho(valores: number[], descontoGeral: number, descontos = valores.map(() => 0)) {
  const valorProdutos = valores.reduce((total, valor, i) => total + valor - descontos[i], 0);
  return {
    empresaId: 1, notafiscalid: 22, tipo: 'NFE', serie: '1', finalidadeEmissao: 1,
    consumidorFinal: 1, modalidadeFrete: 9, indicadorIeDestinatario: 9, presencaComprador: 9,
    naturezaOperacao: 'Venda de mercadorias', valorProdutos, valorDesconto: descontoGeral,
    valorTotal: valorProdutos - descontoGeral,
    empresaFiscal: {
      cnpj: '46429017000160', ativo: true, regimeTributario: 1, inscricaoEstadual: '123456789012',
      razaoSocial: 'Emitente de teste', endereco: 'Rua de teste', numero: '1', bairro: 'Centro',
      estado: 'SP', cep: '01001000', cidade: 'São Paulo', codigoMunicipioIbge: '3550308',
      cfopDentroEstado: '5102', icmsSituacaoTributariaPadrao: '102', icmsOrigemPadrao: 0,
      pisSituacaoTributariaPadrao: '07', cofinsSituacaoTributariaPadrao: '07',
    },
    destinatarioCpf: '12345678900', destinatarioEndereco: 'Rua de teste', destinatarioNumero: '2',
    destinatarioBairro: 'Centro', destinatarioCodigoMunicipio: '3550308', destinatarioCidade: 'São Paulo',
    destinatarioEstado: 'SP', destinatarioCep: '01001000',
    itens: valores.map((valor, i) => ({codigo: `M${i}`, descricao: 'Material de teste', unidade: 'UN',
      quantidade: 1, valorUnitario: valor, valorBruto: valor, valorDesconto: descontos[i], ncm: '39181000'})),
  };
}

function valoresXml(nota: ReturnType<typeof rascunho>) {
  const {xml} = montarNfeNewFloor(nota);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const total = doc.getElementsByTagName('ICMSTot')[0];
  const ler = (nome: string) => total.getElementsByTagName(nome)[0].textContent;
  return {
    descontos: Array.from(doc.getElementsByTagName('prod'), prod => prod.getElementsByTagName('vDesc')[0]?.textContent),
    bruto: ler('vProd'), desconto: ler('vDesc'), liquido: ler('vNF'),
    ambiente: doc.getElementsByTagName('tpAmb')[0].textContent,
  };
}

test('rateia R$ 100 nos cinco itens e preserva o total de R$ 15.000', () => {
  assert.deepEqual(valoresXml(rascunho([4440, 5160, 1950, 2750, 800], 100)), {
    descontos: ['29.41', '34.17', '12.91', '18.21', '5.30'],
    bruto: '15100.00', desconto: '100.00', liquido: '15000.00', ambiente: '2',
  });
});

test('preserva descontos individuais e distribui o desconto geral com ajuste de centavos', () => {
  assert.deepEqual(valoresXml(rascunho([10, 10, 10], 0.02, [10, 0, 0])), {
    descontos: ['10.00', '0.01', '0.01'],
    bruto: '30.00', desconto: '10.02', liquido: '19.98', ambiente: '2',
  });
});

test('preserva NF-e de homologação sem desconto', () => {
  assert.deepEqual(valoresXml(rascunho([1], 0)), {
    descontos: [undefined], bruto: '1.00', desconto: '0.00', liquido: '1.00', ambiente: '2',
  });
});

test('rejeita descontos inválidos e totais que não conciliam', () => {
  assert.throws(() => valoresXml(rascunho([10], 11)), /desconto geral/i);
  assert.throws(() => valoresXml(rascunho([10], 0, [11])), /desconto precisa estar/i);
  assert.throws(() => valoresXml({...rascunho([10], 1), valorTotal: 10}), /diverge/i);
});

function rascunhoProducao() {
  const nota = rascunho([4440, 5160, 1950, 2750, 800], 100);
  return {...nota, destinatarioNome: 'Destinatário de teste', empresaFiscal: {...nota.empresaFiscal, ambiente: 'PRODUCAO'},
    itens: nota.itens.map(item => ({...item, pisSituacaoTributaria: '49', cofinsSituacaoTributaria: '49',
      pisBaseCalculo: 0, pisAliquota: 0, pisValor: 0, cofinsBaseCalculo: 0, cofinsAliquota: 0, cofinsValor: 0}))};
}

test('monta XML de produção com série, número confirmado, boleto, CST 49 e total líquido', () => {
  const {xml, numero} = montarNfeNewFloor(rascunhoProducao(), undefined, 12345678, {numero: 9, pagamento: '15'});
  assert.equal(numero, '9');
  assert.match(xml, /<serie>1<\/serie><nNF>9<\/nNF>/);
  assert.match(xml, /<tpAmb>1<\/tpAmb>/);
  assert.match(xml, /<xNome>Destinatário de teste<\/xNome>/);
  assert.match(xml, /<PISOutr><CST>49<\/CST><vBC>0.00<\/vBC><pPIS>0.00<\/pPIS><vPIS>0.00<\/vPIS><\/PISOutr>/);
  assert.match(xml, /<COFINSOutr><CST>49<\/CST><vBC>0.00<\/vBC><pCOFINS>0.00<\/pCOFINS><vCOFINS>0.00<\/vCOFINS><\/COFINSOutr>/);
  assert.match(xml, /<vNF>15000.00<\/vNF>/);
  assert.match(xml, /<tPag>15<\/tPag><vPag>15000.00<\/vPag>/);
  assert.doesNotMatch(xml, /SEM VALOR FISCAL/);
});

test('exige zeros explícitos no CST 49 e monta o XML com o indicador de IE informado', () => {
  const nota = rascunhoProducao();
  const montar = (n: typeof nota) => montarNfeNewFloor(n, undefined, 12345678, {numero: 9, pagamento: '15'});
  const naoContribuinte = {...nota, destinatarioIe: '123456789012'};
  assert.match(montar(naoContribuinte).xml, /<indIEDest>9<\/indIEDest><IE>123456789012<\/IE><\/dest>/);
  assert.match(montar(nota).xml, /<indIEDest>9<\/indIEDest><\/dest>/);
  assert.throws(() => montar({...nota, indicadorIeDestinatario: 1}), /inscrição estadual/);
  const semBase = {...nota, itens: nota.itens.map(item => ({...item, pisBaseCalculo: null}))};
  assert.throws(() => montarNfeNewFloor(semBase, undefined, 12345678, {numero: 9, pagamento: '15'}), /base, alíquota e valor/);
});

test('distingue autorização da SEFAZ de recibo e duplicidade', () => {
  const {xml, chave} = montarNfeNewFloor(rascunhoProducao(), undefined, 12345678, {numero: 9, pagamento: '15'});
  const base = (lote: string, detalhe = '') => '<retEnviNFe xmlns="http://www.portalfiscal.inf.br/nfe">' +
    `<tpAmb>1</tpAmb><cStat>${lote}</cStat>${detalhe}</retEnviNFe>`;
  const protocolo = (codigo: string, chaveRetorno = chave) => '<protNFe versao="4.00"><infProt><tpAmb>1</tpAmb>' +
    `<chNFe>${chaveRetorno}</chNFe><nProt>135260000000026</nProt><cStat>${codigo}</cStat></infProt></protNFe>`;
  const retorno = interpretarAutorizacaoNfeNewFloor(base('104', protocolo('100')), xml, chave, '1');
  assert.equal(retorno.autorizada, true);
  assert.match(retorno.xmlProcessado || '', /<nfeProc.*<protNFe/);
  assert.equal(interpretarAutorizacaoNfeNewFloor(base('103'), xml, chave, '1').autorizada, false);
  assert.equal(interpretarAutorizacaoNfeNewFloor(base('104', protocolo('204')), xml, chave, '1').rejeitada, false);
  assert.throws(() => interpretarAutorizacaoNfeNewFloor(base('104', protocolo('100', '1')), xml, chave, '1'), /não confere/);
  assert.throws(() => interpretarAutorizacaoNfeNewFloor(base('104', protocolo('100')), xml, chave, '2'), /não confere/);
});
