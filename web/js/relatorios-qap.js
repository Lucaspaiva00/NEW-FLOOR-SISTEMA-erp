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
      const metric = (nome, valor, detalhe = "", destaque = false) =>
        `<div class="sales-metric${destaque ? " sales-metric--result" : ""}"><span>${nome}</span><strong>${valor}</strong>${detalhe ? `<small>${detalhe}</small>` : ""}</div>`;
      const custo = completas ? [...ranking.values()].reduce((soma, r) => soma + r.custo, 0) : null;
      const cobertura = completas < linhas.length ? `${completas} de ${linhas.length} vendas com custo` : "";
      $("totalVendasQap").innerHTML = [
        metric("Venda bruta", moeda(bruto), "Inclui frete cobrado"),
        metric("Custo dos materiais", moeda(custo), cobertura || "Pago ou previsto"),
        metric("Líquido após materiais", moeda(completas ? liquido : null), cobertura, true),
        metric("Vendas no período", decimal.format(linhas.length)),
      ].join("");
      $("contagemVendasQap").textContent = `${linhas.length} venda${linhas.length === 1 ? "" : "s"}`;
      const classificados = [...ranking.values()].sort((a, b) => b.bruto - a.bruto || b.quantidade - a.quantidade);
      $("rankingQap").innerHTML = classificados.length
        ? `<ol class="sales-positions">${classificados.map((r, i) => `<li><span class="sales-position">${i + 1}</span>
          <div><strong>${safe(r.nome)}</strong><small>${r.quantidade} venda${r.quantidade === 1 ? "" : "s"}</small></div>
          <div class="sales-rank-value"><strong>${moeda(r.bruto)}</strong><small>Markup ${markup(r.produtos, r.custo)}</small></div></li>`).join("")}</ol>`
        : '<p class="sales-empty">Nenhum vendedor no período selecionado.</p>';
      const etapas = {APROVADA: "Aprovada", EXECUTANDO: "Aprovada para compra", ENTREGUE: "Entregue"};
      const valor = (nome, valor, detalhe = "") =>
        `<div><dt>${nome}</dt><dd>${valor}${detalhe ? `<small>${detalhe}</small>` : ""}</dd></div>`;
      $("vendasQap").innerHTML = linhas.map(v => {
        const data = dia.format(new Date(v.data)).split("-").reverse().join("/");
        const materiais = tabela(["Peça", "Qtd.", "Fornecedor", "Unitário cotado", "Total cotado", "Unitário pago", "Total pago"],
          v.materiais.map(i => linha([descricao(i.nome), decimal.format(i.quantidade), safe(i.fornecedor || "—"),
            moeda(i.unitario), moeda(i.custo), moeda(i.pagoUnitario), moeda(i.pagoTotal)])));
        return `<article class="sale-record">
          <header class="sale-heading"><div><h3><span>#${safe(v.numero)}</span> ${safe(v.cliente || v.titulo || "Venda")}</h3>
          <p>${data} · ${safe(v.vendedor)}</p></div>${etapas[v.status] ? `<span class="sale-stage">${etapas[v.status]}</span>` : ""}</header>
          <dl class="sale-stats">${valor("Venda bruta", moeda(v.bruto))}
            ${valor("Custo dos materiais", moeda(v.custo), v.custo == null ? "Sem custo informado" : v.realizado ? "Pago" : "Previsto")}
            ${valor("Líquido após materiais", moeda(v.liquido))}
            ${valor("Markup", markup(v.produtos, v.custo), "Sem frete")}</dl>
          <details class="sale-materials"><summary>Ver materiais (${v.materiais.length})</summary><div class="table-responsive">${materiais}</div></details>
        </article>`;
      }).join("") || '<p class="sales-empty">Nenhuma venda corresponde aos filtros.</p>';
      $("pdfVendasQap").disabled = !linhas.length;
    }
    $("filtrosVendasQap").addEventListener("input", renderizar);
    $("filtrosVendasQap").addEventListener("reset", () => setTimeout(renderizar, 0));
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
    for (const proposta of compras.filter(p => p.status === "APROVADA")) {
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
          ${tabela(["Peça", "Código", "Proposta", "Quantidade", "Custo unitário", "Total", "Comprado"],
            f.itens.map(i => linha([descricao(i.descricao), safe(i.codigo || "—"),
              `<a href="propostas.html?abrirQap=${i.proposta.id}">#${safe(i.proposta.numero)}</a>`,
              decimal.format(i.quantidade), moeda(i.custo), moeda(i.custo * i.quantidade),
              `<input type="checkbox" aria-label="Marcar item como comprado" data-compra-item="${i.id}" ${i.comprado ? "checked" : ""}>`])))}</details>`).join("")
        || "<p>Nenhuma compra encontrada.</p>";
    }
    $("comprasQap").onchange = async ({target}) => {
      if (!target.matches("[data-compra-item]")) return;
      const id = Number(target.dataset.compraItem);
      target.disabled = true;
      try {
        const sessao = JSON.parse(localStorage.getItem("usuarioLogado") || "{}");
        const res = await fetch(`${API_URL}/propostas/qap/compras/item/${id}`, {
          method: "PATCH", headers: {Authorization: `Bearer ${sessao.token}`, "Content-Type": "application/json"},
          body: JSON.stringify({comprado: target.checked}),
        });
        if (!res.ok) throw Error("Não foi possível registrar a compra. Confira o acesso e a etapa do orçamento.");
        for (const fornecedor of fornecedores.values()) {
          const item = fornecedor.itens.find(dados => dados.id === id);
          if (item) item.comprado = target.checked;
        }
        $("statusPainelQap").hidden = true;
      } catch (error) {
        target.checked = !target.checked;
        $("statusPainelQap").hidden = false;
        $("statusPainelQap").textContent = error.message;
      } finally {
        target.disabled = false;
      }
    };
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
