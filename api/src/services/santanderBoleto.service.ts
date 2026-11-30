import { readFileSync } from "node:fs";
import { Agent, request } from "node:https";
import { createSecureContext } from "node:tls";
import type { NotaFiscal } from "@prisma/client";

const HOST = "trust-sandbox.api.santander.com.br";

export class ErroBoleto extends Error {
  constructor(message: string, readonly status = 422) {
    super(message);
  }
}

export function notaElegivelSantander(nota: NotaFiscal) {
  return nota.empresaId === 1
    && String(nota.notafiscalid) === process.env.SANTANDER_SANDBOX_NOTA_ID
    && String(nota.empresaFiscalId) === process.env.SANTANDER_SANDBOX_EMISSORA_ID
    && nota.tipo === "NFSE" && nota.status === "AUTORIZADA"
    && /^\d+(?:\.\d{2})?$/.test(process.env.SANTANDER_SANDBOX_VALOR ?? "")
    && nota.valorTotal.greaterThan(0) && nota.valorTotal.equals(process.env.SANTANDER_SANDBOX_VALOR!);
}

export function dataBrasilia(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(agora);
  return ["year", "month", "day"].map(tipo => partes.find(p => p.type === tipo)?.value).join("-");
}

export function payloadSantander(nota: NotaFiscal, vencimento: unknown, emissao: string, convenio: string, nossoNumero: string) {
  const data = typeof vencimento === "string" && /^\d{4}-\d{2}-\d{2}$/.test(vencimento)
    ? new Date(vencimento + "T00:00:00Z") : new Date(NaN);
  if (!Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== vencimento || data.toISOString().slice(0, 10) <= emissao) {
    throw new ErroBoleto("Informe uma data de vencimento válida e posterior a hoje.");
  }

  const cnpj = (nota.destinatarioCnpj ?? "").replace(/\D/g, "");
  const cpf = (nota.destinatarioCpf ?? "").replace(/\D/g, "");
  const cep = (nota.destinatarioCep ?? "").replace(/\D/g, "");
  const uf = nota.destinatarioEstado?.trim().toUpperCase();
  const endereco = [nota.destinatarioEndereco?.trim(), nota.destinatarioNumero?.trim()].filter(Boolean).join(", ");
  if (!(cnpj.length === 14 || cpf.length === 11) || cep.length !== 8 || !uf || !/^[A-Z]{2}$/.test(uf)
    || !nota.destinatarioEndereco?.trim() || !nota.destinatarioBairro?.trim() || !nota.destinatarioCidade?.trim()) {
    throw new ErroBoleto("A NFS-e precisa conter documento, endereço, bairro, cidade, UF e CEP do tomador.");
  }

  return {
    nsuCode: "TST" + nossoNumero,
    nsuDate: emissao,
    environment: "TESTE",
    covenantCode: convenio,
    issueDate: emissao,
    dueDate: vencimento as string,
    bankNumber: nossoNumero,
    clientNumber: `NF${nota.notafiscalid}`,
    nominalValue: nota.valorTotal.toFixed(2),
    payer: {
      name: nota.destinatarioNome.trim().slice(0, 50),
      documentType: cnpj.length === 14 ? "CNPJ" : "CPF",
      documentNumber: cnpj.length === 14 ? cnpj : cpf,
      address: endereco.slice(0, 40),
      neighborhood: nota.destinatarioBairro.trim().slice(0, 30),
      city: nota.destinatarioCidade.trim().slice(0, 20),
      state: uf,
      zipCode: cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
    },
    documentKind: "DUPLICATA_SERVICO",
    paymentType: "REGISTRO",
  };
}

export function dadosBoletoSantander(retorno: Record<string, unknown>, esperado: { nossoNumero: string; vencimento: string; valor: string }) {
  const digitos = (valor: unknown) => typeof valor === "string" ? valor.replace(/[ .-]/g, "") : "";
  const linhaDigitavel = digitos(retorno.digitableLine);
  const codigoBarras = digitos(retorno.barCode ?? retorno.barcode);
  if (!/^033\d{44}$/.test(linhaDigitavel) || !/^033\d{41}$/.test(codigoBarras)
    || Number(retorno.bankNumber) !== Number(esperado.nossoNumero)
    || retorno.dueDate !== esperado.vencimento || Number(retorno.nominalValue) !== Number(esperado.valor)) {
    throw new ErroBoleto("O Santander retornou dados divergentes ou incompletos. Consulte o mesmo registro antes de tentar novamente.", 502);
  }
  return { linhaDigitavel, codigoBarras };
}

export async function conectarSantander() {
  const { SANTANDER_CLIENT_ID: clientId, SANTANDER_CLIENT_SECRET: secret,
    SANTANDER_WORKSPACE_ID: workspace, SANTANDER_COVENANT_CODE: convenio,
    SANTANDER_SANDBOX_NOSSO_NUMERO: nossoNumero, SANTANDER_CERT_PATH: certPath,
    SANTANDER_KEY_PATH: keyPath, SANTANDER_KEY_PASSPHRASE: passphrase } = process.env;
  if (!clientId || !secret || !workspace || !convenio || !/^\d{1,9}$/.test(convenio)
    || !nossoNumero || !/^[1-9]\d{0,12}$/.test(nossoNumero) || !certPath || !keyPath) {
    throw new ErroBoleto("Configuração do sandbox Santander incompleta no servidor.", 503);
  }

  let agent: Agent;
  try {
    const tls = { cert: readFileSync(certPath), key: readFileSync(keyPath), passphrase, minVersion: "TLSv1.2" as const };
    createSecureContext(tls);
    agent = new Agent({ ...tls, keepAlive: false });
  } catch {
    throw new ErroBoleto("Certificado ou chave Santander indisponível no servidor.", 503);
  }

  const chamar = (path: string, headers: Record<string, string>, body?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const falha = () => new ErroBoleto("Falha de comunicação com o sandbox Santander. Confira a configuração ou consulte o registro.", 502);
      const req = request({ hostname: HOST, path, method: body ? "POST" : "GET", agent,
        headers: { ...headers, Accept: "application/json", ...(body ? { "Content-Length": String(Buffer.byteLength(body)) } : {}) },
        signal: AbortSignal.timeout(15_000),
      }, res => {
        let resposta = "";
        res.setEncoding("utf8");
        res.on("data", chunk => {
          resposta += chunk;
          if (resposta.length > 64_000) req.destroy();
        });
        res.on("error", () => reject(falha()));
        res.on("end", () => {
          const status = res.statusCode ?? 0;
          if (status < 200 || status >= 300) {
            reject(new ErroBoleto(`O sandbox Santander respondeu HTTP ${status}. Confira a configuração ou consulte o registro.`, 502));
            return;
          }
          try {
            const json = JSON.parse(resposta);
            if (!json || typeof json !== "object" || Array.isArray(json)) throw falha();
            resolve(json);
          } catch {
            reject(falha());
          }
        });
      });
      req.on("error", () => reject(falha()));
      req.end(body);
    });

  const oauth = await chamar("/auth/oauth/v2/token", { "Content-Type": "application/x-www-form-urlencoded" },
    new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: secret }).toString());
  if (typeof oauth.access_token !== "string" || !oauth.access_token) {
    throw new ErroBoleto("O Santander não retornou o token do sandbox.", 502);
  }
  const headers = { Authorization: "Bearer " + oauth.access_token, "X-Application-Key": clientId };
  const base = `/collection_bill_management/v2/workspaces/${encodeURIComponent(workspace)}/bank_slips`;
  return {
    convenio, nossoNumero, workspace,
    registrar: (payload: ReturnType<typeof payloadSantander>) => chamar(base, { ...headers, "Content-Type": "application/json" }, JSON.stringify(payload)),
    consultar: (id: string) => chamar(base + "/" + encodeURIComponent(id), headers),
  };
}
