import {request} from 'node:https';
import {DOMParser} from '@xmldom/xmldom';
import {comA1ConsultaNacional} from './sefinTransmissaoSba.service';

const NFE = 'http://www.portalfiscal.inf.br/nfe';
const WSDL = NFE + '/wsdl/NFeStatusServico4';
const STATUS_HOMOLOGACAO = 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx';

export async function consultarStatusNfeSba(emissora: any) {
  if (emissora.empresaId !== 2 || emissora.estado?.toUpperCase() !== 'SP') {
    throw Object.assign(new Error('Selecione uma emissora paulista da SBA.'), {statusCode: 422});
  }
  return consultarStatusNfeSp(emissora);
}

export async function consultarStatusNfeNewFloor(emissora: any) {
  const cnpj = String(emissora?.cnpj || '').replace(/\D/g, '');
  if (emissora?.empresaId !== 1 || cnpj !== '46429017000160' || emissora.estado?.toUpperCase() !== 'SP') {
    throw Object.assign(new Error('Selecione a emissora paulista da New Floor.'), {statusCode: 422});
  }
  return consultarStatusNfeSp(emissora);
}

function mensagemConexaoSefaz(codigo: unknown) {
  const seguro = typeof codigo === 'string' && /^[A-Z0-9_]{1,80}$/.test(codigo) ? codigo : 'SEM_CODIGO';
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(seguro)) return 'O servidor não conseguiu resolver o endereço da SEFAZ-SP (' + seguro + ').';
  if (['ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH'].includes(seguro)) {
    return 'A conexão com a SEFAZ-SP falhou (' + seguro + ').';
  }
  if (/SSL|TLS|CERT|SIGNATURE|VERIFY/.test(seguro)) return 'A negociação TLS com a SEFAZ-SP falhou (' + seguro + ').';
  return 'Não foi possível estabelecer a conexão com a SEFAZ-SP em homologação (' + seguro + ').';
}

async function consultarStatusNfeSp(emissora: any) {
  const body = '<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>' +
    `<nfeDadosMsg xmlns="${WSDL}"><consStatServ xmlns="${NFE}" versao="4.00">` +
    '<tpAmb>2</tpAmb><cUF>35</cUF><xServ>STATUS</xServ></consStatServ></nfeDadosMsg></soap:Body></soap:Envelope>';

  return comA1ConsultaNacional(emissora, (pfx, senha) => new Promise((resolve, reject) => {
    const falha = (mensagem: string, code?: string) => Object.assign(new Error(mensagem), {statusCode: 502, code});
    const req = request(STATUS_HOMOLOGACAO, {
      method: 'POST', pfx, passphrase: senha, minVersion: 'TLSv1.2',
      headers: {
        'Content-Type': `application/soap+xml; charset=utf-8; action="${WSDL}/nfeStatusServicoNF"`,
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      const partes: Buffer[] = [];
      let tamanho = 0;
      res.on('data', (parte: Buffer) => {
        tamanho += parte.length;
        if (tamanho > 128 * 1024) req.destroy(falha('Resposta da SEFAZ-SP excedeu o limite esperado.'));
        else partes.push(parte);
      });
      res.on('error', reject);
      res.on('end', () => {
        try {
          if (res.statusCode !== 200) throw falha('A SEFAZ-SP recusou a consulta de status (HTTP ' + res.statusCode + ').');
          const texto = Buffer.concat(partes).toString('utf8');
          if (/<!DOCTYPE/i.test(texto)) throw falha('Resposta da SEFAZ-SP inválida.');
          const xml = new DOMParser().parseFromString(texto, 'application/xml');
          const dados = xml.getElementsByTagNameNS(NFE, 'retConsStatServ')[0];
          const campo = (nome: string) => dados?.getElementsByTagNameNS(NFE, nome)[0]?.textContent?.trim();
          if (campo('tpAmb') !== '2' || campo('cUF') !== '35' || !/^\d{3}$/.test(campo('cStat') || '')) {
            throw falha('A SEFAZ-SP retornou um status de serviço inesperado.');
          }
          resolve({ambiente: 'HOMOLOGACAO', codigo: campo('cStat'), mensagem: campo('xMotivo'), disponivel: campo('cStat') === '107'});
        } catch (erro) {
          reject(erro);
        }
      });
    });
    req.setTimeout(12000, () => req.destroy(falha('A SEFAZ-SP não respondeu no tempo esperado.', 'ETIMEDOUT')));
    req.on('error', (erro: NodeJS.ErrnoException) => reject(falha(mensagemConexaoSefaz(erro.code))));
    req.end(body);
  }));
}
