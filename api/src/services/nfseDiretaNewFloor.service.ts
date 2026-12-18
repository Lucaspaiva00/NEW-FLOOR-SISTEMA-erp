import { buildFocusPayload } from "./focusNfe.service";

const CNPJ_NEW_FLOOR = "46429017000160";
export const PROVEDOR_SEFIN = "SEFIN_NACIONAL_DIRETO_PRODUCAO";
const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");

export function emissoraNewFloorNacional(emissora: any) {
  return emissora?.empresaId === 1 && digits(emissora.cnpj) === CNPJ_NEW_FLOOR &&
    emissora.padraoNfse === "NACIONAL" && emissora.provedor === "FOCUS_NFE";
}

export function notaDiretaNewFloor(nota: any, nova = false) {
  if (nota?.empresaId !== 1 || nota.tipo !== "NFSE" || !emissoraNewFloorNacional(nota.empresaFiscal)) return false;
  if (nota.payloadEnviado?.provedor === PROVEDOR_SEFIN) return true;
  return nova && process.env.NFSE_NEW_FLOOR_PORTAL_NACIONAL === "true" && !nota.payloadEnviado;
}

export const CNPJ_PAIVA_TECH = "47051253000158";

export function emissoraPaivaNacional(emissora: any) {
  return emissora?.empresaId === 3 && digits(emissora.cnpj) === CNPJ_PAIVA_TECH &&
    emissora.padraoNfse === "NACIONAL" && emissora.provedor === "PORTAL_NACIONAL_DIRETO";
}

export function notaDiretaNacional(nota: any, nova = false) {
  if (notaDiretaNewFloor(nota, nova)) return true;
  if (nota?.empresaId !== 3 || nota.empresa?.slug !== "ceo" ||
      nota.tipo !== "NFSE" || !emissoraPaivaNacional(nota.empresaFiscal)) return false;
  return nota.payloadEnviado?.provedor === PROVEDOR_SEFIN || (nova && !nota.payloadEnviado);
}

export function dadosDpsNewFloor(nota: any) {
  const antigo = buildFocusPayload(nota);
  const extra = nota.payloadExtra || {};
  const totais = [
    extra.percentual_total_tributos_federais,
    extra.percentual_total_tributos_estaduais,
    extra.percentual_total_tributos_municipais,
  ];
  const cstPis = String(extra.situacao_tributaria_pis_cofins || "");
  if (cstPis && !["00","04","06","07","08","09"].includes(cstPis)) {
    throw Object.assign(Error("A situação de PIS/COFINS informada exige apuração específica antes da emissão direta."), {statusCode:422});
  }
  return {
    ...nota,
    empresaFiscal: {
      ...nota.empresaFiscal,
      inscricaoMunicipal: antigo.inscricao_municipal_prestador || null,
    },
    destinatarioEmail: String(nota.destinatarioEmail || "").split(";")[0],
    payloadExtra: {
      cstPis,
      obra: {
        cep: digits(extra.cep_obra),
        rua: extra.logradouro_obra,
        numero: extra.numero_obra,
        bairro: extra.bairro_obra,
        complemento: extra.complemento_obra,
      },
      cTribNac: digits(antigo.codigo_tributacao_nacional_iss),
      cTribMun: antigo.codigo_tributacao_municipal_iss,
      cNBS: antigo.codigo_nbs,
      cLocPrestacao: extra.codigo_municipio_prestacao,
      opSimpNac: antigo.codigo_opcao_simples_nacional,
      regEspTrib: antigo.regime_especial_tributacao,
      tribISSQN: antigo.tributacao_iss,
      tpRetISSQN: antigo.tipo_retencao_iss,
      indTotTrib: totais.some(v => v != null && v !== "") ? "PERCENTUAL" : extra.indTotTrib,
      pTotTribFed: totais[0],
      pTotTribEst: totais[1],
      pTotTribMun: totais[2],
      ibsCbsCst: extra.ibs_cbs_situacao_tributaria,
      ibsCbsClassTrib: extra.ibs_cbs_classificacao_tributaria,
      ibsCbsIndOp: extra.ibsCbsIndOp,
      ibsCbsIndDest: extra.ibsCbsIndDest,
    },
  };
}
