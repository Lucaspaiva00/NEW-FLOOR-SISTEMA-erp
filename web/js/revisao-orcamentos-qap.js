const ETAPAS_ORCAMENTO_QAP = {
  PENDENTE: "Pendente",
  APROVADA_FINANCEIRO: "Aprovado financeiro",
  ENVIADA_CLIENTE: "Enviado cliente",
  APROVADA: "Aprovado",
  EXECUTANDO: "Itens comprados",
  FATURADA: "Faturado",
  ENTREGUE: "Entregue",
  RECUSADA: "Reprovado",
};
const COLUNAS_ORCAMENTO_QAP = {
  APROVADA_FINANCEIRO: "colunaFinanceiroQap",
  ENVIADA_CLIENTE: "colunaEnviadoQap",
  FATURADA: "colunaNotaQap",
  RECUSADA: "colunaRecusadaQap",
};

function textoOrcamentoQap(texto) {
  return texto
    .replace(/\buma nova proposta comercial\b/gi, "um novo orçamento")
    .replace(/\bNova proposta\b/g, "Novo orçamento")
    .replace(/\bnova proposta\b/g, "novo orçamento")
    .replace(/\bFinanceiro e serviços da proposta\b/g, "Preços, frete e condições de pagamento")
    .replace(/\bda proposta\b/gi, "do orçamento")
    .replace(/\bna proposta\b/gi, "no orçamento")
    .replace(/\bpropostas?\b/gi, palavra => {
    const destino = palavra.toLowerCase().endsWith("s") ? "orçamentos" : "orçamento";
    if (palavra === palavra.toUpperCase()) return destino.toUpperCase();
    return palavra[0] === "P" ? destino[0].toUpperCase() + destino.slice(1) : destino;
  });
}

function montarCamposOrcamentoQap() {
  const $ = id => document.getElementById(id);
  const grupo = id => $(id).closest(".form-field, [class^='col-']");
  const editar = $("editarClienteId");
  if (["ADMIN", "SUPER_ADMIN"].includes(usuarioLogado?.usuario?.role || usuarioLogado?.role)) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "btn btn-outline-secondary btn-sm";
    botao.textContent = "Limite de desconto";
    $("qapAcoesKanban").append(botao);
    botao.onclick = async () => {
      const resultado = await Swal.fire({
        title: "Limite de desconto da equipe",
        input: "number", inputValue: window.__configuracaoSistema?.qapDescontoPct ?? 3,
        inputAttributes: {min: "0", max: "100", step: ".01"},
        showCancelButton: true, confirmButtonText: "Salvar", cancelButtonText: "Cancelar",
      });
      if (!resultado.isConfirmed) return;
      try {
        const limite = Number(resultado.value);
        const res = await fetch(API_URL + "/propostas/qap/limite-desconto", {
          method: "PATCH", headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
          body: JSON.stringify({limite}),
        });
        if (!res.ok) throw Error("Não foi possível salvar o limite de desconto.");
        window.__configuracaoSistema.qapDescontoPct = limite;
        toastSucesso("Limite de desconto atualizado.");
      } catch (error) { toastErro(error.message); }
    };
  }
  $("qapConferirCompras").textContent = "Confirmar itens comprados";
  for (const [cliente, vendedor, prefixo] of [[$("clienteId"), $("vendedor"), ""], [editar, $("editarVendedor"), "Editar"]]) {
    const linha = grupo(cliente.id);
    const campos = document.createElement("div");
    campos.className = "col-12 row g-3 my-1";
    campos.innerHTML = `
      <label class="col-md-4">Código do cliente no Bling<input id="qapCodigo${prefixo}" class="form-control" readonly></label>
      <label class="col-md-8">Local de entrega<input id="qapEntrega${prefixo}" class="form-control" maxlength="300"></label>
      ${prefixo ? '<label class="col-md-4" hidden>Número da nota fiscal<input id="qapNotaEditar" class="form-control" maxlength="44"></label>' : ""}
      <small class="col-12"><a href="clientes.html" target="_blank" rel="noopener">Cadastrar cliente no ERP</a></small>
      <small class="col-12" id="qapPrazo${prefixo}">Validade de 3 dias a partir da abertura.</small>`;
    linha.after(campos);
    if (vendedor && !prefixo) campos.before(grupo(vendedor.id));
    cliente.addEventListener("change", () => preencherCodigoClienteQap(cliente, prefixo));
  }
  const formas = document.createElement("datalist");
  formas.id = "qapFormasPagamento";
  formas.append(...["À vista", "Cartão de crédito", "Boleto", "Condição negociada"].map(v => new Option(v)));
  document.body.append(formas);
  for (const id of ["formaPagamento", "editarFormaPagamento"]) $(id)?.setAttribute("list", formas.id);
  for (const id of ["editarValidadeDias", "editarDataValidade", "editarDataAprovacao", "editarDataRecusa"]) {
    if ($(id)) grupo(id).hidden = true;
  }
  for (const [id, ancora, prefixo] of [["formNovaProposta", "valorTotal", ""], ["formEditarProposta", "qapTotalEditar", "Editar"]]) {
    const campos = document.createElement("div");
    campos.className = "row g-3 my-2";
    campos.innerHTML = `<label class="col-md-4">Desconto total (R$)<input id="qapDesconto${prefixo}" class="form-control" type="number" min="0" step=".01"></label>
      <label class="col-md-8">Justificativa do desconto<input id="qapJustificativa${prefixo}" class="form-control" maxlength="500"></label>`;
    $(ancora).closest(".proposal-total").before(campos);
    campos.addEventListener("input", () => atualizarResumoQap($(id)));
  }
  for (const [forma, condicao, prefixo] of [["formaPagamento","condicoesPagamento",""], ["editarFormaPagamento","editarCondicoesPagamento","Editar"]]) {
    const campo = $(forma);
    const bloco = document.createElement("div");
    bloco.className = "col-12 my-2";
    bloco.innerHTML = '<fieldset><legend class="fs-6">Condições sugeridas</legend><div class="d-flex flex-wrap gap-2" data-qap-opcoes></div></fieldset>';
    bloco.id = "qapCondicoes" + prefixo;
    grupo(condicao).after(bloco);
    bloco.addEventListener("click", e => {
      const botao = e.target.closest("[data-qap-forma]");
      if (!botao) return;
      campo.value = botao.dataset.qapForma;
      $(condicao).value = botao.dataset.qapDetalhe;
    });
  }
  const form = $("formNovaProposta");
  const [dados, equipe, produtos, finalizacao] = form.querySelectorAll(".form-step");
  dados.querySelector(".section-title").textContent = "Dados do cliente";
  dados.querySelector(".section-subtitle").textContent = "Identificação, entrega e status";
  produtos.querySelector(".section-title").textContent = "Produtos";
  preencherCodigoClienteQap($("clienteId"), "");
  const nome = $("titulo");
  nome.required = false;
  grupo("titulo").hidden = true;
  grupo("tipoProposta").hidden = true;
  $("status").replaceChildren(new Option("Pendente", "PENDENTE"));
  $("status").disabled = true;
  const mecanico = $("qapNovaIntermediacao");
  produtos.querySelector(".form-step-panel").prepend(mecanico);
  equipe.hidden = true;
  finalizacao.hidden = true;
  finalizacao.querySelectorAll('input[type="checkbox"]').forEach(campo => campo.disabled = true);
  produtos.dataset.step = "2";
  equipe.dataset.step = "3";
  const [primeiro, segundo, terceiro, quarto] = $("stepsNavNovaProposta").querySelectorAll(".step-pill");
  primeiro.textContent = "1. Dados do cliente";
  segundo.textContent = "2. Produtos";
  terceiro.classList.add("d-none");
  quarto.classList.add("d-none");

  const status = $("editarStatus");
  status.replaceChildren(...Object.entries(ETAPAS_ORCAMENTO_QAP).map(([v, rotulo]) => new Option(rotulo, v)));
  status.add(new Option("Especial (legado)", "ESPECIAIS"));
  status.add(new Option("Cancelado (legado)", "CANCELADA"));
  status.addEventListener("change", atualizarExigenciasOrcamentoQap);

  const board = $("kanbanBoard");
  for (const [valor, id] of Object.entries(COLUNAS_ORCAMENTO_QAP)) {
    const coluna = document.createElement("div");
    coluna.className = "kanban-column";
    coluna.innerHTML = `<div class="kanban-header"><h3>${ETAPAS_ORCAMENTO_QAP[valor]}</h3></div>
      <div class="kanban-list" id="${id}" data-status="${valor}"></div>`;
    const antes = ["APROVADA_FINANCEIRO", "ENVIADA_CLIENTE"].includes(valor) ? $("colunaAprovada")
      : valor === "FATURADA" ? $("colunaFaturada") : null;
    if (antes) antes.closest(".kanban-column").before(coluna);
    else board.append(coluna);
  }
  $("colunaExecutando").closest(".kanban-column").querySelector("h3").textContent = "Itens comprados";
  const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) walker.currentNode.nodeValue = textoOrcamentoQap(walker.currentNode.nodeValue);
  for (const id of ["modalNovaProposta", "modalProposta"]) {
    const modalWalker = document.createTreeWalker($(id), NodeFilter.SHOW_TEXT);
    while (modalWalker.nextNode()) modalWalker.currentNode.nodeValue = textoOrcamentoQap(modalWalker.currentNode.nodeValue);
  }
  document.title = textoOrcamentoQap(document.title);
  const busca = $("pesquisaProposta");
  if (busca) busca.placeholder = textoOrcamentoQap(busca.placeholder);
}

function preencherCodigoClienteQap(campo, prefixo) {
  const cliente = clientes.find(registro => String(registro.clienteid) === campo.value);
  document.getElementById("qapCodigo" + prefixo).value = cliente?.codigoBlingQap ?? "";
}

function atualizarExigenciasOrcamentoQap() {
  const status = document.getElementById("editarStatus").value;
  const nota = document.getElementById("qapNotaEditar");
  nota.required = status === "FATURADA";
  nota.closest("label").hidden = !nota.required;
  document.getElementById("editarMotivoRecusa").required = status === "RECUSADA";
}

function preencherDadosOrcamentoQap(proposta) {
  document.getElementById("qapDescontoEditar").value = proposta.descontoTotalQap || "";
  document.getElementById("qapJustificativaEditar").value = proposta.justificativaDescontoQap || "";
  document.getElementById("qapEntregaEditar").value = proposta.localEntregaQap || "";
  document.getElementById("qapNotaEditar").value = proposta.numeroNotaQap || "";
  preencherCodigoClienteQap(document.getElementById("editarClienteId"), "Editar");
  atualizarExigenciasOrcamentoQap();
  const formato = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo"});
  const datas = [["Abertura", proposta.createdAt], ["Aprovação", proposta.dataAprovacao], ["Reprovação", proposta.dataRecusa]];
  document.getElementById("qapPrazoEditar").textContent = "Validade de 3 dias · " + datas
    .map(([nome, data]) => nome + ": " + (data ? formato.format(new Date(data)) : "—")).join(" · ");
  const resposta = [proposta.dataAprovacao, proposta.dataRecusa].filter(Boolean).map(value => new Date(value).getTime()).sort((a,b) => b-a)[0];
  if (resposta && proposta.createdAt) {
    const minutos = Math.max(0, Math.floor((resposta - new Date(proposta.createdAt).getTime()) / 60000));
    document.getElementById("qapPrazoEditar").textContent += ` · SLA: ${Math.floor(minutos / 60)} h ${minutos % 60} min`;
  }
}


function markupOrcamentoQap(custo) {
  if (custo >= 1000) return 1.44;
  const faixas = [[800,1.46],[500,1.47],[300,1.48],[200,1.49],[100,1.52],[90,1.54],
    [80,1.58],[70,1.64],[60,1.69],[50,1.74],[40,1.79],[30,1.84],[20,2.2],[10,2.22],[5,2.5],[3,2.7]];
  return faixas.find(([limite]) => custo > limite)?.[1] ?? 3;
}


function descontoOrcamentoQap(prefixo = "") {
  const desconto = Number(document.getElementById("qapDesconto" + prefixo)?.value || 0);
  return {
    descontoTotalQap: desconto,
    justificativaDescontoQap: document.getElementById("qapJustificativa" + prefixo)?.value.trim() || "",
  };
}


function opcoesPagamentoOrcamentoQap(produtos, custo, frete, mecanico) {
  if (produtos <= 0) return [];
  const markup = custo > 0 ? produtos / custo / (mecanico ? 1.05 : 1) : 0;
  const desconto = markup >= 1.55 ? 5 : 3;
  const cartao = produtos >= 1000 ? 10 : 5;
  const boletos = [[3000, [28,56,84,112]], [1000, [28,56,84]], [800, [28,42,56]], [450, [28,56]],
    [350, [28]], [250, [21]], [100, [14]], [0, [7]]];
  const prazos = boletos.find(([minimo]) => produtos > minimo)[1];
  const totalVista = Math.round((produtos * (100 - desconto))) / 100 + frete;
  return [
    ["À vista", `À vista com ${desconto}% de desconto · ${moeda(totalVista)}`],
    ["Cartão de crédito", `Até ${cartao} vezes no cartão de crédito`],
    ["Boleto", `Boleto em ${prazos.join(" / ")} dias`],
  ];
}

function atualizarOpcoesOrcamentoQap(prefixo, produtos, custo, frete, mecanico) {
  const bloco = document.getElementById("qapCondicoes" + prefixo);
  if (!bloco) return;
  const opcoes = opcoesPagamentoOrcamentoQap(produtos, custo, frete, mecanico);
  bloco.hidden = !opcoes.length;
  bloco.querySelector("[data-qap-opcoes]").replaceChildren(...opcoes.map(([forma, detalhe]) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "btn btn-outline-secondary btn-sm";
    botao.dataset.qapForma = forma;
    botao.dataset.qapDetalhe = detalhe;
    botao.textContent = detalhe;
    return botao;
  }));
}
