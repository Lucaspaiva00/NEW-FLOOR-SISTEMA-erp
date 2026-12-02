import { parcelasRecebimento } from "./planoRecebimento.service";

const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
);
const numero = (value: unknown, casas = 2) => Number(value ?? 0).toLocaleString("pt-BR", {
  minimumFractionDigits: casas, maximumFractionDigits: casas,
});
const data = (value: string | Date | null) => value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—";

export function gerarHtmlQap(proposta: any, cliente: any, itens: any[], logo?: string | null): string {
  const subtotal = Number(proposta.subtotal ?? 0);
  const frete = Number(proposta.frete ?? 0);
  const total = subtotal + frete;
  const qtd = itens.reduce((soma, item) => soma + Number(item.quantidade || 0), 0);
  const empresa = proposta.empresa;
  const destinatario = cliente.razaoSocial || cliente.nomeFantasia || cliente.responsavel;
  const endereco = [cliente.endereco, cliente.numero, cliente.complemento, cliente.bairro].filter(Boolean).join(", ");
  const local = [cliente.cep, [cliente.cidade, cliente.estado].filter(Boolean).join(", ")].filter(Boolean).join(" - ");
  const contato = [cliente.telefone1, cliente.telefone2, proposta.emailDestinatario || cliente.email1].filter(Boolean).join(" · ");
  const vendedor = proposta.vendedor?.nome || proposta.criadorComercialNome || proposta.responsavel;
  const parcelas = proposta.planoRecebimento && total > 0
    ? parcelasRecebimento(total, proposta.planoRecebimento) : [];
  const linhas = itens.map(item => `<tr>
    <td>${escape(item.descricao).replace(/&lt;\/?(?:p|div|br|strong|em|b|i|u|ul|ol|li)(?:\s[^&]*?)?\s*\/?&gt;/gi, " ")}</td>
    <td>${escape(item.unidade || "UN")}</td><td>${numero(item.quantidade)}</td>
    <td>${numero(item.valorUnitario, 4)}</td><td>${numero(item.subtotal)}</td>
  </tr>`).join("");
  const dias = (vencimento: Date | null) => vencimento
    ? Math.max(0, Math.round((vencimento.getTime() - new Date(proposta.createdAt).getTime()) / 86400000)) : "—";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Proposta QAP</title>
<style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#111;font:9px Arial,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;min-height:103px;text-align:right;line-height:1.15}
header img{height:94px;width:94px;object-fit:contain}h1{text-align:center;font-size:14px;margin:18px 0 12px}
h2{font-size:9px;margin:11px 0 3px}.destino{display:grid;grid-template-columns:2.25fr 1fr;gap:24px;align-items:stretch}
.dados{border:1px solid #111;padding:7px 9px;min-height:74px;line-height:1.2}
table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}
td,th{border:1px solid #111;padding:3px 4px;text-align:left;overflow-wrap:anywhere}
th{font-weight:bold}.destino th{width:64%}.itens th:first-child{width:52%}
.itens thead th,.total thead th,.parcelas thead th{padding-block:8px 5px}
.itens :is(th,td):nth-child(n+2),.total :is(th,td),.parcelas :is(th,td):nth-child(2),.parcelas :is(th,td):nth-child(3){text-align:right}
tr{break-inside:avoid}.total{margin-top:16px}.parcelas{width:70%}
.transporte td,.transporte th{padding-block:5px}
footer{margin:13px 0 0;line-height:1.5}.condicoes{white-space:pre-wrap}
</style></head><body>
<header><div>${logo ? `<img src="${escape(logo)}" alt="">` : ""}</div><div>
<strong>${escape(empresa.nome)}</strong><br>Rua Armando Fão, Nº 8<br>13920-216 - Pedreira, SP<br>
Telefone: ${escape(empresa.telefoneContato || "(19) 3852-4339")}<br>CNPJ: 46.934.031/0001-10
</div></header>
<h1>Proposta Nº ${escape(proposta.numero)}</h1>
<div>Para</div><div class="destino"><div class="dados"><strong>${escape(destinatario)}</strong>
${cliente.cnpj || cliente.cpf ? `<br>${cliente.cnpj ? "CNPJ" : "CPF"}: ${escape(cliente.cnpj || cliente.cpf)}` : ""}
${endereco ? `<br>${escape(endereco)}` : ""}${local ? `<br>${escape(local)}` : ""}${contato ? `<br>${escape(contato)}` : ""}
</div><table><tbody><tr><th>Número da proposta</th><td>${escape(proposta.numero)}</td></tr>
<tr><th>Data</th><td>${data(proposta.createdAt)}</td></tr></tbody></table></div>
${vendedor ? `<p>Vendedor(a): <strong>${escape(vendedor)}</strong></p>` : ""}
<h2>Itens da proposta comercial</h2>
<table class="itens"><thead><tr><th>Descrição do produto/serviço</th><th>Un</th><th>Qtd.</th><th>Preço un.</th><th>Preço total</th></tr></thead><tbody>${linhas}</tbody></table>
<table class="total"><thead><tr><th>Nº de itens</th><th>Soma das Qtdes</th><th>Total outros itens</th><th>Total dos itens</th><th>Frete</th><th>Total da proposta</th></tr></thead>
<tbody><tr><td>${itens.length}</td><td>${numero(qtd)}</td><td>${numero(0)}</td><td>${numero(subtotal)}</td><td>${numero(frete)}</td><td>${numero(total)}</td></tr></tbody></table>
<h2>Condições comerciais</h2>
${parcelas.length ? `<table class="parcelas"><thead><tr><th>Dias</th><th>Data</th><th>Valor</th><th>Obs.</th></tr></thead><tbody>
${parcelas.map(p => `<tr><td>${dias(p.vencimento)}</td><td>${data(p.vencimento)}</td><td>${numero(p.valor)}</td><td></td></tr>`).join("")}</tbody></table>` : ""}
<div class="condicoes">${escape([proposta.formaPagamento, proposta.condicoesPagamento].filter(Boolean).join("\n") || (parcelas.length ? "" : "A combinar"))}</div>
${proposta.transportadorQap ? `<h2>Transportador</h2><table class="transporte"><tbody>
<tr><th>Nome</th><td>${escape(proposta.transportadorQap.nome)}</td></tr>
<tr><th>Frete por conta</th><td>${escape(({ CIF: "Contratação do Frete por conta do Remetente (CIF)", FOB: "Contratação do Frete por conta do Destinatário (FOB)" } as Record<string, string>)[proposta.transportadorQap.fretePorConta] || proposta.transportadorQap.fretePorConta)}</td></tr>
<tr><th>Qtd. volumes</th><td>${escape(proposta.transportadorQap.volumes)}</td></tr></tbody></table>` : ""}
<footer>Atenciosamente,<br>Departamento de vendas</footer></body></html>`;
}
