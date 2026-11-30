import { emitirPdf } from "./obrasRelatorio.service";

type BoletoPdf = {
  numeroNota: string;
  beneficiario: string;
  pagador: string;
  valor: number;
  vencimento: string;
  nossoNumero: string;
  linhaDigitavel: string;
  codigoBarras: string;
};

const escape = (valor: string) => valor.replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]!));

function barrasIntercaladas(codigo: string) {
  const padroes = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];
  const larguras = [1, 1, 1, 1];
  for (let i = 0; i < codigo.length; i += 2) {
    const pretas = padroes[Number(codigo[i])];
    const brancas = padroes[Number(codigo[i + 1])];
    for (let j = 0; j < 5; j++) larguras.push(pretas[j] === "1" ? 3 : 1, brancas[j] === "1" ? 3 : 1);
  }
  larguras.push(3, 1, 1);
  let x = 10;
  const barras = larguras.map((largura, i) => {
    const retangulo = i % 2 === 0 ? `<rect x="${x}" width="${largura}" height="56"/>` : "";
    x += largura;
    return retangulo;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} 56" width="460" height="61" aria-label="Código de barras">${barras.join("")}</svg>`;
}

export function htmlBoletoSantander(boleto: BoletoPdf) {
  if (!/^033\d{44}$/.test(boleto.linhaDigitavel) || !/^033\d{41}$/.test(boleto.codigoBarras)) {
    throw new Error("Dados bancários incompletos para o PDF.");
  }
  const valor = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(boleto.valor);
  const vencimento = boleto.vencimento.split("-").reverse().join("/");
  const campo = (rotulo: string, valor: string) => `<div><span>${rotulo}</span><strong>${escape(valor)}</strong></div>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Boleto Santander sandbox</title>
  <style>
    body{font:14px Arial,sans-serif;color:#18181b;margin:0}
    header{border-bottom:3px solid #b91c1c;padding-bottom:14px;margin-bottom:20px}
    h1{font-size:24px;margin:0 0 7px} header p{margin:0;color:#991b1b;font-weight:700}
    section{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:16px;border:1px solid #ddd}
    span,strong{display:block} span{font-size:11px;color:#52525b;margin-bottom:4px}
    .linha{font:700 15px monospace;margin:5px 0 12px;word-break:break-all}
    footer{margin-top:24px}
  </style></head><body>
  <header><h1>Boleto Santander · 033</h1><p>SANDBOX · DOCUMENTO DE TESTE · NÃO PAGAR</p></header>
  <section>
    ${campo("Beneficiário", boleto.beneficiario)}${campo("Pagador", boleto.pagador)}
    ${campo("NFS-e", boleto.numeroNota)}${campo("Nosso número", boleto.nossoNumero)}
    ${campo("Vencimento", vencimento)}${campo("Valor do boleto", valor)}
  </section>
  <footer><span>Linha digitável</span><p class="linha">${boleto.linhaDigitavel}</p>
  ${barrasIntercaladas(boleto.codigoBarras)}</footer></body></html>`;
}

export const gerarBoletoSantanderPdf = (boleto: BoletoPdf) => emitirPdf(htmlBoletoSantander(boleto));
