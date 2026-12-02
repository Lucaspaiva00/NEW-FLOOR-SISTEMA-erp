(() => {
  const $ = id => document.getElementById(id);
  const brl = new Intl.NumberFormat("pt-BR", {style: "currency", currency: "BRL"});
  const decimal = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 2});
  const dia = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"});
  const moeda = v => v == null ? "—" : brl.format(v);
  const markup = (receita, custo) => custo > 0 ? decimal.format(receita / custo) + "×" : "—";
  const simplificar = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const safe = textoSeguro;
  const descricao = html => safe(new DOMParser().parseFromString(html || "", "text/html").body.textContent);

  function tabela(colunas, linhas) {
    return `<table class="table table-sm align-middle"><thead><tr>${colunas.map(c => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${linhas.join("") || `<tr><td colspan="${colunas.length}">Nenhum resultado.</td></tr>`}</tbody></table>`;
  }
  const linha = celulas => `<tr>${celulas.map(c => `<td>${c}</td>`).join("")}</tr>`;

  function montarVendas(vendas) {
    const vendedores = new Map(vendas.map(v => [v.vendedorId, v.vendedor]));
    for (const [id, nome] of [...vendedores].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))) {
      $("vendasVendedor").add(new Option(nome, id));
    }
    function renderizar() {
      const inicio = $("vendasInicio").value;
      const fim = $("vendasFim").value;
      const vendedor = $("vendasVendedor").value;
      const busca = simplificar($("vendasBusca").value);
      const linhas = vendas.filter(v => {
        const data = dia.format(new Date(v.data));
        return (!vendedor || v.vendedorId === vendedor) && (!inicio || data >= inicio) &&
          (!fim || data <= fim) && simplificar([v.numero, v.cliente, v.titulo].join(" ")).includes(busca);
      });
      const ranking = new Map();
      let bruto = 0, liquido = 0, completas = 0;
      for (const v of linhas) {
        bruto += v.bruto;
        const r = ranking.get(v.vendedorId) || {nome:v.vendedor, quantidade:0, bruto:0, produtos:0, custo:0};
        r.quantidade++;
        r.bruto += v.bruto;
        if (v.custo !== null) {
          r.produtos += v.produtos;
          r.custo += v.custo;
          liquido += v.liquido;
          completas++;
        }
        ranking.set(v.vendedorId, r);
      }
      $("totalVendasQap").innerHTML = `<div><span>Vendas</span><strong>${linhas.length}</strong></div>
        <div><span>Venda bruta</span><strong>${moeda(bruto)}</strong></div>
        <div><span>Líquido após materiais · ${completas}/${linhas.length} com custo</span><strong>${moeda(completas ? liquido : null)}</strong></div>`;
      $("rankingQap").innerHTML = tabela(["Vendedor", "Vendas", "Bruto", "Markup"], [...ranking.values()]
        .sort((a, b) => b.bruto - a.bruto || b.quantidade - a.quantidade)
        .map(r => linha([safe(r.nome), r.quantidade, moeda(r.bruto), markup(r.produtos, r.custo)])));
      $("vendasQap").innerHTML = tabela(["Proposta / cliente", "Vendedor", "Venda bruta", "Custo material", "Líquido", "Markup"], linhas.flatMap(v => [
        linha([`<strong>#${safe(v.numero)}</strong> ${safe(v.cliente)}<br><small>${dia.format(new Date(v.data)).split("-").reverse().join("/")}</small>`,
          safe(v.vendedor), moeda(v.bruto), `${moeda(v.custo)}${v.custo == null ? "" : v.realizado ? " · realizado" : " · previsto"}`,
          moeda(v.liquido), markup(v.produtos, v.custo)]),
        `<tr><td colspan="6"><details><summary>Materiais da venda</summary>${tabela(["Peça", "Quantidade", "Fornecedor", "Unitário cotado", "Total cotado", "Unitário pago", "Total pago"],
          v.materiais.map(i => linha([descricao(i.nome), decimal.format(i.quantidade), safe(i.fornecedor || "—"), moeda(i.unitario), moeda(i.custo), moeda(i.pagoUnitario), moeda(i.pagoTotal)])))}</details></td></tr>`,
      ]));
      $("pdfVendasQap").disabled = !linhas.length;
    }
    $("filtrosVendasQap").addEventListener("input", renderizar);
    $("filtrosVendasQap").onsubmit = e => e.preventDefault();
    $("pdfVendasQap").onclick = () => {
      const fechados = Array.from($("vendasQap").querySelectorAll("details:not([open])"));
      window.addEventListener("afterprint", () => fechados.forEach(d => d.open = false), {once:true});
      fechados.forEach(d => d.open = true);
      window.print();
    };
    renderizar();
  }

  function montarCompras({compras}) {
    const fornecedores = new Map();
    for (const proposta of compras.filter(p => p.status === "EXECUTANDO")) {
      for (const grupo of proposta.grupos) {
        const chave = simplificar(grupo.fornecedor);
        const fornecedor = fornecedores.get(chave) || {nome:grupo.fornecedor, itens:[]};
        fornecedor.itens.push(...grupo.itens.map(i => ({...i, proposta})));
        fornecedores.set(chave, fornecedor);
      }
    }
    function renderizar() {
      const busca = simplificar($("buscaFornecedorQap").value);
      $("comprasQap").innerHTML = [...fornecedores.entries()].filter(([k]) => k.includes(busca))
        .sort((a,b) => a[1].nome.localeCompare(b[1].nome, "pt-BR")).map(([,f]) =>
          `<details class="border rounded p-3 mb-3" open><summary><strong>${safe(f.nome)}</strong> ·
          ${moeda(f.itens.reduce((v,i) => v + i.custo * i.quantidade, 0))}</summary>
          ${tabela(["Peça", "Código", "Proposta", "Quantidade", "Custo unitário", "Total"],
            f.itens.map(i => linha([descricao(i.descricao), safe(i.codigo || "—"),
              `<a href="propostas.html?abrirQap=${i.proposta.id}">#${safe(i.proposta.numero)}</a>`,
              decimal.format(i.quantidade), moeda(i.custo), moeda(i.custo * i.quantidade)])))}</details>`).join("")
        || "<p>Nenhuma compra encontrada.</p>";
    }
    $("buscaFornecedorQap").oninput = renderizar;
    renderizar();
  }

  window.addEventListener("configuracao-sistema", async ({detail}) => {
    if (detail.perfil !== "QAP") { location.replace("perfil.html"); return; }
    const vendas = Boolean($("vendasQap"));
    try {
      const sessao = JSON.parse(localStorage.getItem("usuarioLogado") || "{}");
      const res = await fetch(API_URL + (vendas ? "/qap/relatorio-vendas" : "/propostas/qap/operacao"), {
        headers: {Authorization: `Bearer ${sessao.token}`},
      });
      if (!res.ok) throw Error("Não foi possível carregar os dados. Confira seu acesso.");
      const dados = await res.json();
      if (vendas) montarVendas(dados);
      else montarCompras(dados);
      $("statusPainelQap").hidden = true;
    } catch (error) {
      $("statusPainelQap").textContent = error.message;
    }
  });
})();
