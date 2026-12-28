import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DOMParser} from '@xmldom/xmldom';
import {montarNfeNewFloor} from '../src/services/nfeNewFloor.service';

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
