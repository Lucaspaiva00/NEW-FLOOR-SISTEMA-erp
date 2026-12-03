const token = JSON.parse(localStorage.getItem("usuarioLogado"))?.token;

const usuarioLogado = JSON.parse(localStorage.getItem("usuarioLogado"));

if (!token) {
  window.location.href = "login.html";
}

const colunaPendente = document.getElementById("colunaPendente");
const colunaAprovada = document.getElementById("colunaAprovada");
const colunaExecutando = document.getElementById("colunaExecutando");
const colunaEspeciais = document.getElementById("colunaEspeciais");
const colunaFaturada = document.getElementById("colunaFaturada");
const colunasKanban = [
  colunaPendente,
  colunaAprovada,
  colunaExecutando,
  colunaEspeciais,
  colunaFaturada,
];

const clienteSelect = document.getElementById("clienteId");
const editarClienteSelect = document.getElementById("editarClienteId");
const listaItensProposta = document.getElementById("listaItensProposta");
const valorTotal = document.getElementById("valorTotal");
const pesquisaProposta = document.getElementById("pesquisaProposta");
const formNovaProposta = document.getElementById("formNovaProposta");
const formEditarProposta = document.getElementById("formEditarProposta");
const listaItensEditar = document.getElementById("listaItensEditar");
const btnSalvarNovaProposta = document.getElementById("btnSalvarNovaProposta");
const btnSalvarEditarProposta = document.getElementById(
  "btnSalvarEditarProposta",
);
const btnProximoNovaProposta = document.getElementById(
  "btnStepProximoNovaProposta",
);

let propostas = [];
let propostasCache = [];
let clientes = [];
let colunasPersonalizadas = [];
let servicos = [];
let templateAtivo = null;
const observacoesPadraoCache = {
  SERVICOS: "",
  SISTEMA: "",
};
const OBSERVACOES_PADRAO_STORAGE_KEY = "nf_observacoes_padrao_v3";
const OBSERVACOES_PADRAO_ETAG_KEY = "nf_observacoes_padrao_etag_v3";
let observacoesPadraoCarregado = false;
const observacoesPorTipo = {
  nova: { SERVICOS: null, SISTEMA: null },
  editar: { SERVICOS: null, SISTEMA: null },
};
const tipoPropostaAnterior = {
  nova: "SERVICOS",
  editar: "SERVICOS",
};
let sortableInstances = [];
let estaArrastando = false;
let carregandoModalProposta = false;

function setCardLoading(id, carregando) {
  document
    .querySelectorAll(`.proposal-card[data-id="${id}"]`)
    .forEach((card) => {
      card.classList.toggle("is-loading", carregando);
    });
}

const botoesAcaoEditarProposta = [
  document.getElementById("btnExcluirProposta"),
  document.getElementById("btnAdicionarServicoEditar"),
].filter(Boolean);

function setBotoesModalEditarProposta(carregando) {
  setLoading(btnSalvarEditarProposta, carregando, "Salvar alterações");
  botoesAcaoEditarProposta.forEach((btn) => {
    btn.disabled = carregando;
  });
}

const botoesAcaoNovaProposta = [
  btnProximoNovaProposta,
  document.getElementById("btnMockProposta"),
  document.getElementById("btnAdicionarServico"),
].filter(Boolean);

function setBotoesNovaProposta(carregando) {
  setLoading(btnSalvarNovaProposta, carregando, "Salvar proposta");
  botoesAcaoNovaProposta.forEach((btn) => {
    btn.disabled = carregando;
  });
  document
    .querySelectorAll("#stepsNavNovaProposta .step-pill")
    .forEach((pill) => {
      pill.disabled = carregando;
    });
}

async function carregarClientes() {
  try {
    const response = await fetch(`${API_URL}/clientes`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    clientes = await response.json();
    clientes.sort((a, b) => {
      const nomeA = (a.nomeFantasia || a.razaoSocial || "").toLowerCase();
      const nomeB = (b.nomeFantasia || b.razaoSocial || "").toLowerCase();
      return nomeA.localeCompare(nomeB, "pt-BR");
    });

    clienteSelect.innerHTML = "";
    editarClienteSelect.innerHTML = "";

    clientes.forEach((cliente) => {
      const option = `
                <option value="${cliente.clienteid}">
                    ${textoSeguro(cliente.nomeFantasia || cliente.razaoSocial)}
                </option>
            `;

      clienteSelect.innerHTML += option;
      editarClienteSelect.innerHTML += option;
    });
    if (perfilComercialQap() && document.getElementById("qapCodigo")) preencherCodigoClienteQap(clienteSelect, "");
  } catch (error) {
    console.log(error);
    alert("Erro ao carregar clientes.");
  }
}

async function carregarServicos() {
  try {
    const response = await fetch(`${API_URL}/servicos`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    servicos = await response.json();
  } catch (error) {
    console.log(error);
    alert(perfilComercialQap() ? "Erro ao carregar produtos." : "Erro ao carregar serviços.");
  }
}

async function carregarTemplateAtivo() {
  try {
    const response = await fetch(`${API_URL}/templates`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return;
    }

    const templates = await response.json();
    templateAtivo =
      templates.find((template) => template.ativo) || templates[0] || null;
  } catch (error) {
    console.log(error);
  }
}

function aplicarObservacoesPadraoCache(data) {
  observacoesPadraoCache.SERVICOS =
    data.servicosHtml || formatarTextoObservacoes(data.servicos) || "";
  observacoesPadraoCache.SISTEMA =
    data.sistemaHtml || formatarTextoObservacoes(data.sistema) || "";
  observacoesPadraoCarregado = Boolean(
    observacoesPadraoCache.SERVICOS && observacoesPadraoCache.SISTEMA,
  );
}

function carregarObservacoesPadraoDoStorage() {
  try {
    const cached = localStorage.getItem(OBSERVACOES_PADRAO_STORAGE_KEY);

    if (!cached) {
      return false;
    }

    aplicarObservacoesPadraoCache(JSON.parse(cached));
    return observacoesPadraoCarregado;
  } catch (error) {
    console.log(error);
    return false;
  }
}

async function carregarObservacoesPadrao(force = false) {
  if (!force && observacoesPadraoCarregado) {
    return;
  }

  if (!force && carregarObservacoesPadraoDoStorage()) {
    return;
  }

  try {
    const headers = {
      Authorization: `Bearer ${token}`,
    };
    const etag = localStorage.getItem(OBSERVACOES_PADRAO_ETAG_KEY);

    if (etag) {
      headers["If-None-Match"] = etag;
    }

    const response = await fetch(`${API_URL}/observacoes/observacoes-padrao`, {
      method: "GET",
      headers,
    });

    if (!response.ok && response.status !== 304) {
      return;
    }

    if (response.status === 304) {
      if (!observacoesPadraoCarregado) {
        carregarObservacoesPadraoDoStorage();
      }

      observacoesPadraoCarregado = true;
      return;
    }

    const data = await response.json();
    const responseEtag = response.headers.get("ETag");

    aplicarObservacoesPadraoCache(data);
    localStorage.setItem(
      OBSERVACOES_PADRAO_STORAGE_KEY,
      JSON.stringify(data),
    );

    if (responseEtag) {
      localStorage.setItem(OBSERVACOES_PADRAO_ETAG_KEY, responseEtag);
    }
  } catch (error) {
    console.log(error);
  }
}

function textoObservacaoPorTipo(tipo) {
  const padrao = observacoesPadraoCache[tipo];

  if (padrao) {
    return padrao;
  }

  if (!templateAtivo) {
    return "";
  }

  if (tipo === "SISTEMA") {
    return (
      templateAtivo.textoObservacaoSistema ||
      templateAtivo.textoObservacao ||
      ""
    );
  }

  return (
    templateAtivo.textoObservacaoServicos || templateAtivo.textoObservacao || ""
  );
}

function textoParaHtmlObservacao(texto) {
  if (!texto) {
    return "";
  }

  return formatarTextoObservacoes(texto);
}

function tituloObservacaoPorTipo(tipo) {
  if (perfilComercialQap()) return "Observações da proposta";
  return tipo === "SISTEMA" ? "Observações Sistema" : "Observações Serviços";
}

function atualizarLabelObservacoes(tipo, labelId) {
  const label = document.getElementById(labelId);

  if (label) {
    label.textContent = tituloObservacaoPorTipo(tipo);
  }
}

function contextoObservacoes(campoId) {
  return campoId === "editarObservacoes" ? "editar" : "nova";
}

function selectIdPorContexto(contexto) {
  return contexto === "editar" ? "editarTipoProposta" : "tipoProposta";
}

function campoIdPorContexto(contexto) {
  return contexto === "editar" ? "editarObservacoes" : "observacoes";
}

function resetarObservacoesPorTipo(contexto) {
  observacoesPorTipo[contexto] = {
    SERVICOS: observacoesPadraoCache.SERVICOS || null,
    SISTEMA: observacoesPadraoCache.SISTEMA || null,
  };
  tipoPropostaAnterior[contexto] = "SERVICOS";
}

function carregarObservacoesPorTipoDaProposta(proposta) {
  const legado = proposta.observacoes || null;
  const tipo = proposta.tipoProposta || "SERVICOS";

  return {
    SERVICOS:
      proposta.observacoesServicos ?? (tipo === "SERVICOS" ? legado : null),
    SISTEMA:
      proposta.observacoesSistema ?? (tipo === "SISTEMA" ? legado : null),
  };
}

function salvarObservacaoAtual(contexto, tipo) {
  sincronizarEditoresDescricao();
  observacoesPorTipo[contexto][tipo] = pegarValorHtml(
    campoIdPorContexto(contexto),
  );
}

function resolverObservacaoParaTipo(contexto, tipo) {
  const salva = observacoesPorTipo[contexto][tipo];

  if (salva) {
    return formatarTextoObservacoes(salva);
  }

  if (observacoesPadraoCache[tipo]) {
    return observacoesPadraoCache[tipo];
  }

  return textoParaHtmlObservacao(textoObservacaoPorTipo(tipo));
}

function montarObservacoesBody(contexto) {
  const tipoAtual = pegarValor(selectIdPorContexto(contexto)) || "SERVICOS";

  salvarObservacaoAtual(contexto, tipoAtual);

  const servicos = observacoesPorTipo[contexto].SERVICOS;
  const sistema = observacoesPorTipo[contexto].SISTEMA;

  return {
    observacoesServicos: servicos,
    observacoesSistema: sistema,
    observacoes: tipoAtual === "SISTEMA" ? sistema : servicos,
  };
}

async function trocarObservacaoPorTipo(novoTipo, campoId) {
  const contexto = contextoObservacoes(campoId);
  const tipoAnterior = tipoPropostaAnterior[contexto];

  if (tipoAnterior !== novoTipo) {
    salvarObservacaoAtual(contexto, tipoAnterior);
  }

  tipoPropostaAnterior[contexto] = novoTipo;

  const labelId =
    campoId === "editarObservacoes"
      ? "labelEditarObservacoes"
      : "labelObservacoes";

  atualizarLabelObservacoes(novoTipo, labelId);
  definirDescricaoEditor(
    campoId,
    resolverObservacaoParaTipo(contexto, novoTipo),
  );
}

function montarLoadingColunaKanban() {
  const numeroAleatorioDeCards = Math.floor(Math.random() * 3) + 1;
  let cards = "";
  for (let i = 0; i < numeroAleatorioDeCards; i++) {
    cards += `
            <div class="kanban-skeleton-card"></div>
        `;
  }
  return `
        <div class="kanban-list-loading" aria-live="polite">
            <div class="kanban-list-spinner"></div>
            <span>Carregando...</span>
        </div>
       ${cards}
    `;
}

function mostrarLoadingKanban() {
  colunasKanban.forEach((coluna) => {
    coluna.innerHTML = montarLoadingColunaKanban();
    coluna.classList.add("is-loading");
  });
}

function ocultarLoadingKanban() {
  colunasKanban.forEach((coluna) => {
    coluna.classList.remove("is-loading");
  });
}

async function carregarColunasPersonalizadas() {
  try {
    const response = await fetch(`${API_URL}/colunas-kanban`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) return;

    colunasPersonalizadas = await response.json();
    renderizarColunasPersonalizadas();
  } catch (error) {
    console.log(error);
  }
}

function renderizarColunasPersonalizadas() {
  const container = document.getElementById("colunasPersonalizadasContainer");
  if (!container) return;

  container.innerHTML = colunasPersonalizadas
    .map(
      (coluna) => `
        <div class="kanban-column">
            <div class="kanban-header">
                <h3>${textoSeguro(coluna.nome)}</h3>
                <div class="kanban-count" id="countColuna${coluna.colunakanbanid}">0</div>
                <button type="button" class="fiscal-icon-button" title="Excluir coluna"
                    onclick="excluirColunaPersonalizada(${coluna.colunakanbanid})">×</button>
            </div>
            <div class="kanban-list"
                id="colunaPersonalizada${coluna.colunakanbanid}"
                data-coluna-kanban-id="${coluna.colunakanbanid}"
            ></div>
        </div>
      `,
    )
    .join("");

  const selectEdicao = document.getElementById("editarColunaPersonalizada");
  if (selectEdicao) {
    const atual = selectEdicao.value;
    selectEdicao.innerHTML =
      `<option value="">Usar a do status acima</option>` +
      colunasPersonalizadas
        .map((c) => `<option value="${c.colunakanbanid}">${textoSeguro(c.nome)}</option>`)
        .join("");
    selectEdicao.value = atual;
  }
}

async function excluirColunaPersonalizada(id) {
  if (!confirm("Excluir esta coluna? As propostas nela voltam a aparecer pela coluna do status normal.")) return;

  try {
    const response = await fetch(`${API_URL}/colunas-kanban/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      alert("Erro ao excluir coluna.");
      return;
    }

    await carregarColunasPersonalizadas();
    await carregarPropostas();
  } catch (error) {
    console.log(error);
    alert("Erro de conexão ao excluir coluna.");
  }
}

window.excluirColunaPersonalizada = excluirColunaPersonalizada;

async function carregarPropostas() {
  mostrarLoadingKanban();

  try {
    const response = await fetch(`${API_URL}/propostas/kanban`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    propostas = await response.json();
    propostasCache = propostas;

    renderizarKanban(obterListaFiltrada());
    atualizarKpis(obterListaFiltrada());
  } catch (error) {
    console.log(error);
    alert("Erro ao carregar propostas.");
    renderizarKanban([]);
    atualizarKpis([]);
  } finally {
    ocultarLoadingKanban();
  }
}

let propostaEmConferencia;

function perfilComercialQap() {
  return window.__configuracaoSistema?.perfil === "QAP";
}

function atualizarKpis(lista) {
  const pendentes = lista.filter(
    (p) => p.status === "PENDENTE" || p.status === "RASCUNHO",
  ).length;
  const aprovadas = lista.filter((p) => p.status === "APROVADA").length;
  const executando = lista.filter((p) => p.status === "EXECUTANDO").length;
  const especiais = lista.filter((p) => p.status === "ESPECIAIS").length;
  const faturadas = lista.filter((p) => p.status === (perfilComercialQap() ? "ENTREGUE" : "FATURADA")).length;

  document.getElementById("kpiPendentes").innerText = pendentes;
  document.getElementById("kpiAprovadas").innerText = aprovadas;
  document.getElementById("kpiExecutando").innerText = executando;
  document.getElementById("kpiEspeciais").innerText = especiais;
  document.getElementById("kpiFaturadas").innerText = faturadas;

}


function atualizarResumoColunas(lista) {
  // O valor exibido é o mesmo subtotal mostrado nos cards; soma em centavos
  // para evitar erros de ponto flutuante e respeita a pesquisa em andamento.
  const colunasPorStatus = {
    RASCUNHO: "colunaPendente",
    PENDENTE: "colunaPendente",
    APROVADA: "colunaAprovada",
    EXECUTANDO: "colunaExecutando",
    ESPECIAIS: "colunaEspeciais",
    FATURADA: "colunaFaturada",
    ENTREGUE: "colunaFaturada",
    ...(perfilComercialQap() ? COLUNAS_ORCAMENTO_QAP : {}),
  };
  const ids = [...new Set([
    ...Object.values(colunasPorStatus),
    ...colunasPersonalizadas.map((c) => `colunaPersonalizada${c.colunakanbanid}`),
  ])];
  const resumo = new Map(ids.map((id) => [id, { quantidade: 0, centavos: 0 }]));

  lista.forEach((proposta) => {
    const personalizada = `colunaPersonalizada${proposta.colunaKanbanId}`;
    const id = proposta.colunaKanbanId && resumo.has(personalizada)
      ? personalizada
      : colunasPorStatus[proposta.status];
    if (!resumo.has(id)) return;

    const coluna = resumo.get(id);
    coluna.quantidade += 1;
    const centavos = Math.round(Number(proposta.subtotal) * 100);
    if (Number.isFinite(centavos)) coluna.centavos += centavos;
  });

  resumo.forEach(({ quantidade, centavos }, id) => {
    const header = document.getElementById(id)
      ?.closest(".kanban-column")?.querySelector(".kanban-header");
    if (!header) return;

    const contador = header.querySelector(".kanban-count");
    if (contador) contador.textContent = String(quantidade);

    const titulo = header.querySelector("h3");
    if (!titulo) return;
    let total = titulo.querySelector(".kanban-total");
    if (!total) {
      total = document.createElement("small");
      total.className = "kanban-total";
      // Somente uma segunda linha discreta no título existente, sem alterar layout ou CSS.
      total.style.cssText = "display:block;font-size:11px;line-height:1.2;font-weight:600;letter-spacing:normal;text-transform:none;color:#64748b";
      titulo.appendChild(total);
    }
    total.textContent = `Total: ${moeda(centavos / 100)}`;
  });
}

function classePrioridadeCard(prioridade) {
  const p = (prioridade || "").toLowerCase();
  if (p.includes("alta")) return "proposal-card--priority-alta";
  if (p.includes("média") || p.includes("media"))
    return "proposal-card--priority-media";
  return "";
}

function criarCardProposta(proposta) {
  const cliente =
    proposta.cliente?.nomeFantasia || proposta.cliente?.razaoSocial || "—";
  const criadorComercial = proposta.criadorComercialNome;
  const vendedor = proposta.vendedor?.nome;
  const autor = criadorComercial || vendedor;
  const prioridadeClass = classePrioridadeCard(proposta.prioridade);
  const subtitulo = proposta.subtitulo?.trim();

  return `
        <div
            class="proposal-card ${prioridadeClass}"
            data-id="${proposta.propostaid}"
            data-status="${proposta.status}"
            data-coluna-kanban-id="${proposta.colunaKanbanId || ""}"
        >
            <div class="proposal-card-top">
                <span class="proposal-number">${perfilComercialQap() ? "Orçamento" : "Proposta"} Nº ${textoSeguro(proposta.numero)}</span>
                <div class="dropdown proposal-card-menu">
                    <button
                        type="button"
                        class="proposal-card-menu-btn"
                        data-bs-toggle="dropdown"
                        data-bs-auto-close="true"
                        aria-expanded="false"
                        aria-label="Ações"
                        onclick="event.stopPropagation()"
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <circle cx="12" cy="5" r="1.75"/>
                            <circle cx="12" cy="12" r="1.75"/>
                            <circle cx="12" cy="19" r="1.75"/>
                        </svg>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end proposal-card-dropdown">
                        ${window.__configuracaoSistema?.perfil==='SBA'?`<li><button type="button" class="dropdown-item proposal-card-dropdown-item" data-sba-mover="${proposta.propostaid}">Alterar etapa</button></li>`:''}
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="editar">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M12 20h9"/>
                                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                                    </svg>
                                </span>
                                Editar
                            </button>
                        </li>
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="duplicar">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
                                    </svg>
                                </span>
                                Duplicar
                            </button>
                        </li>
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="visualizar">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                                </span>
                                Visualizar proposta
                            </button>
                        </li>
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="pdf">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                        <polyline points="14 2 14 8 20 8"/>
                                    </svg>
                                </span>
                                PDF
                            </button>
                        </li>
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="whatsapp">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>
                                    </svg>
                                </span>
                                WhatsApp
                            </button>
                        </li>
                        <li>
                            <button type="button" class="dropdown-item proposal-card-dropdown-item" data-proposta-acao="email">
                                <span class="proposal-card-dropdown-icon" aria-hidden="true">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <rect width="20" height="16" x="2" y="4" rx="2"/>
                                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                                    </svg>
                                </span>
                                E-mail
                            </button>
                        </li>
                    </ul>
                </div>
            </div>

            <h5 class="proposal-title">${textoSeguro(proposta.titulo)}</h5>

            ${
              subtitulo
                ? `<p class="proposal-subtitle">${textoSeguro(subtitulo)}</p>`
                : ""
            }

            <div class="proposal-meta">
                <div class="proposal-meta-item" title="Cliente">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 21h18"/>
                        <path d="M9 8h1"/>
                        <path d="M9 12h1"/>
                        <path d="M9 16h1"/>
                        <path d="M14 8h1"/>
                        <path d="M14 12h1"/>
                        <path d="M14 16h1"/>
                        <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/>
                    </svg>
                    <span>${textoSeguro(cliente)}</span>
                </div>
                ${
                  autor
                    ? `
                <div class="proposal-meta-item" title="${criadorComercial ? "Criado por" : "Vendedor"}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
                        <circle cx="12" cy="7" r="4"/>
                    </svg>
                    <span>${criadorComercial ? "Criado por " : ""}${textoSeguro(autor)}</span>
                </div>`
                    : ""
                }
            </div>

            ${
              proposta.prioridade || proposta.origem
                ? `
            <div class="proposal-tags">
                ${
                  proposta.prioridade
                    ? `<span class="proposal-tag tag-prioridade">${textoSeguro(proposta.prioridade)}</span>`
                    : ""
                }
                ${
                  proposta.origem
                    ? `<span class="proposal-tag tag-origem">${textoSeguro(proposta.origem)}</span>`
                    : ""
                }
            </div>`
                : ""
            }

            ${window.__configuracaoSistema?.composicaoCustos && proposta.composicaoCustos ? resumoComposicaoProposta(proposta) : ""}
            ${perfilComercialQap() ? `<span class="proposal-meta-item">${proposta.itensConferidosEm ? "Itens conferidos para compras" : "Itens a conferir"}</span>` : ""}
            ${proposta.status === "FATURADA" && proposta.planoRecebimento?.origemFaturamento === "EXTERNO"
              ? '<div class="proposal-tags"><span class="proposal-tag" title="Nota já emitida fora do ERP; cobrança gerenciada neste sistema">Faturado fora do ERP</span></div>'
              : ""}
            <div class="proposal-card-bottom">
                <span class="proposal-value">${moeda(proposta.subtotal)}</span>
                <time class="proposal-date" datetime="${proposta.createdAt}">
                    ${new Date(proposta.createdAt).toLocaleDateString("pt-BR")}
                </time>
            </div>
        </div>
    `;
}

function renderizarKanban(lista) {
  const htmlPorColuna = {
    pendente: "",
    aprovada: "",
    executando: "",
    especiais: "",
    faturada: "",
  };

  const etapasQap = perfilComercialQap() ? COLUNAS_ORCAMENTO_QAP : {};
  const cardsQap = Object.fromEntries(Object.keys(etapasQap).map(etapa => [etapa, ""]));
  const htmlPorColunaPersonalizada = {};
  colunasPersonalizadas.forEach((c) => {
    htmlPorColunaPersonalizada[c.colunakanbanid] = "";
  });

  const contagemPersonalizada = {};

  lista.forEach((proposta) => {
    const card = criarCardProposta(proposta);

    if (
      proposta.colunaKanbanId &&
      htmlPorColunaPersonalizada[proposta.colunaKanbanId] !== undefined
    ) {
      htmlPorColunaPersonalizada[proposta.colunaKanbanId] += card;
      contagemPersonalizada[proposta.colunaKanbanId] =
        (contagemPersonalizada[proposta.colunaKanbanId] || 0) + 1;
      return;
    }

    if (Object.hasOwn(cardsQap, proposta.status)) { cardsQap[proposta.status] += card; return; }
    if (proposta.status === "PENDENTE" || proposta.status === "RASCUNHO") {
      htmlPorColuna.pendente += card;
      return;
    }

    if (proposta.status === "APROVADA") {
      htmlPorColuna.aprovada += card;
      return;
    }

    if (proposta.status === "EXECUTANDO") {
      htmlPorColuna.executando += card;
      return;
    }

    if (proposta.status === "ESPECIAIS") {
      htmlPorColuna.especiais += card;
      return;
    }

    if (["FATURADA", "ENTREGUE"].includes(proposta.status)) {
      htmlPorColuna.faturada += card;
    }
  });

  for (const [etapa, id] of Object.entries(etapasQap)) { const coluna = document.getElementById(id); if (coluna) coluna.innerHTML = cardsQap[etapa]; }
  colunaPendente.innerHTML = htmlPorColuna.pendente;
  colunaAprovada.innerHTML = htmlPorColuna.aprovada;
  colunaExecutando.innerHTML = htmlPorColuna.executando;
  colunaEspeciais.innerHTML = htmlPorColuna.especiais;
  colunaFaturada.innerHTML = htmlPorColuna.faturada;

  colunasPersonalizadas.forEach((c) => {
    const el = document.getElementById(`colunaPersonalizada${c.colunakanbanid}`);
    if (el) el.innerHTML = htmlPorColunaPersonalizada[c.colunakanbanid] || "";

    const contador = document.getElementById(`countColuna${c.colunakanbanid}`);
    if (contador) contador.innerText = contagemPersonalizada[c.colunakanbanid] || 0;
  });

  atualizarResumoColunas(lista);
  iniciarSortableKanban();
}

function iniciarSortableKanban() {
  sortableInstances.forEach((instance) => instance.destroy());
  sortableInstances = [];

  const listas = document.querySelectorAll(".kanban-list");

  listas.forEach((lista) => {
    const sortable = new Sortable(lista, {
      group: "propostas-kanban",
      disabled: window.__configuracaoSistema?.perfil==='SBA' && window.matchMedia('(max-width: 700px)').matches,
      animation: 150,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
      forceFallback: true,
      fallbackOnBody: true,
      fallbackClass: "kanban-fallback",
      fallbackTolerance: 3,
      scroll: true,
      bubbleScroll: true,
      swapThreshold: 0.65,
      emptyInsertThreshold: 8,
      filter: ".dropdown, .dropdown *",
      preventOnFilter: true,
      ghostClass: "kanban-ghost",
      chosenClass: "kanban-chosen",
      dragClass: "kanban-drag",

      onStart: function (evt) {
        estaArrastando = true;
        document.body.classList.add("kanban-is-dragging");

        const rect = evt.item.getBoundingClientRect();

        requestAnimationFrame(() => {
          const fallback = document.querySelector(".kanban-fallback");
          if (!fallback) return;

          fallback.style.width = `${rect.width}px`;
          fallback.style.boxSizing = "border-box";
        });
      },

      onEnd: async function (evt) {
        document.body.classList.remove("kanban-is-dragging");

        setTimeout(() => {
          estaArrastando = false;
        }, 150);

        if (evt.from === evt.to) return;

        const propostaId = evt.item.dataset.id;
        const statusAnterior = evt.item.dataset.status;
        const colunaAnterior = evt.item.dataset.colunaKanbanId || "";
        const novoStatus = evt.to.dataset.status;
        const novaColunaId = evt.to.dataset.colunaKanbanId;

        if (!propostaId) return;

        if ((novoStatus === "ENTREGUE" || (perfilComercialQap() && ["EXECUTANDO", "RECUSADA", "FATURADA"].includes(novoStatus))) && statusAnterior !== novoStatus) {
          renderizarKanban(obterListaFiltrada());
          await abrirModalProposta(propostaId, false, novoStatus);
          return;
        }

        // A coluna Faturada aceita uma NF emitida fora do ERP.
        // O movimento visual é revertido até confirmar no servidor para
        // evitar card faturado sem conta a receber.
        if (novoStatus === "FATURADA" && statusAnterior !== "FATURADA") {
          renderizarKanban(obterListaFiltrada());
          if (typeof window.solicitarFaturamentoProposta === "function") {
            await window.solicitarFaturamentoProposta(propostaId);
          } else {
            alert("O formulário de faturamento não está disponível. Recarregue a página.");
          }
          return;
        }

        let ok;

        if (novaColunaId) {
          // Foi solta numa coluna personalizada.
          if (colunaAnterior === novaColunaId) return;
          ok = await atualizarColunaPropostaKanban(propostaId, novaColunaId);
        } else if (novoStatus) {
          // Foi solta numa coluna de status normal — limpa qualquer
          // coluna personalizada que estivesse setada antes.
          if (!colunaAnterior && statusAnterior === novoStatus) return;
          ok = await atualizarStatusProposta(propostaId, novoStatus);
        } else {
          return;
        }

        if (!ok) {
          renderizarKanban(obterListaFiltrada());
          if (!perfilComercialQap() || novaColunaId) alert("Erro ao atualizar a proposta.");
          return;
        }

        const proposta = propostasCache.find(
          (p) => Number(p.propostaid) === Number(propostaId),
        );

        if (proposta) {
          if (novaColunaId) {
            proposta.colunaKanbanId = Number(novaColunaId);
          } else {
            proposta.status = novoStatus;
            proposta.colunaKanbanId = null;
          }
        }

        propostas = propostasCache;
        const lista = obterListaFiltrada();
        atualizarResumoColunas(lista);
        atualizarKpis(lista);
      },
    });

    sortableInstances.push(sortable);
  });
}

async function atualizarStatusProposta(id, status) {
  const response = await fetch(`${API_URL}/propostas/${id}`, {
    method: "PUT",

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },

    body: JSON.stringify({
      status,
      colunaKanbanId: null,
    }),
  });

  if (!response.ok && perfilComercialQap()) {
    const erro = await response.json().catch(() => null);
    toastErro(erro?.error || "Não foi possível alterar a etapa.");
  }
  return response.ok;
}

async function atualizarColunaPropostaKanban(id, colunaKanbanId) {
  const response = await fetch(`${API_URL}/propostas/${id}`, {
    method: "PUT",

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },

    body: JSON.stringify({
      colunaKanbanId,
    }),
  });

  return response.ok;
}

function obterListaFiltrada() {
  const termo = pesquisaProposta.value.toLowerCase().trim();

  if (!termo) return propostasCache;

  return propostasCache.filter((proposta) => {
    return (
      proposta.titulo?.toLowerCase().includes(termo) ||
      proposta.numero?.toLowerCase().includes(termo) ||
      (proposta.cliente?.nomeFantasia || proposta.cliente?.razaoSocial || "")
        .toLowerCase()
        .includes(termo) ||
      proposta.descricao?.toLowerCase().includes(termo) ||
      proposta.status?.toLowerCase().includes(termo) ||
      (proposta.vendedor?.nome || "").toLowerCase().includes(termo) ||
      (proposta.criadorComercialNome || "").toLowerCase().includes(termo) ||
      proposta.origem?.toLowerCase().includes(termo)
    );
  });
}

function calcularValorUnitarioServico(servico) {
  const custo = Number(servico?.custo || 0);
  const margem = Number(servico?.margemLucro || 0);

  if (!custo) return 0;

  return Number((custo * (1 + margem / 100)).toFixed(2));
}

function montarOptionsServicos(servicoSelecionado = "") {
  return servicos
    .filter(servico => !perfilComercialQap() || (servico.dadosMaterial && (servico.ativo || Number(servicoSelecionado) === servico.servicoid)))
    .map((servico) => {
      const selected =
        Number(servicoSelecionado) === Number(servico.servicoid)
          ? "selected"
          : "";

      return `
            <option
                value="${servico.servicoid}"
                data-codigo="${textoSeguro(servico.codigo || "")}"
                data-marca="${textoSeguro(servico.dadosMaterial?.fabricante || "")}"
                data-nome="${textoSeguro(servico.nome || "")}"
                data-descricao="${textoSeguro(servico.descricao || servico.nome || "")}"
                data-unidade="${textoSeguro(servico.unidade || "UN")}"
                ${selected}
            >
                ${textoSeguro(servico.nome)}
            </option>
        `;
    })
    .join("");
}

function adicionarItemProposta(item = null) {
  const index = document.querySelectorAll(".item-servico").length + 1;

  const servicoId = item?.servicoId || item?.servico?.servicoid || "";
  const descricao =
    item?.descricao && item.descricao !== "-"
      ? item.descricao
      : item?.servico?.descricao || "";
  const quantidade = item?.quantidade || 1;
  const valorUnitario = Number(item?.valorUnitario) || 0;
  const desconto = Number(item?.desconto) || 0;
  const acrescimo = Number(item?.acrescimo) || 0;
  const subtotal = Number(item?.subtotal) || 0;

  const html = `
        <div class="item-servico">

            <div class="item-title">
                <strong>Item ${index}</strong>

                <button type="button" class="btn-remove-item">
                    X
                </button>
            </div>

            <div class="row">

                <div class="col-md-5 mb-3">
                    <label>${perfilComercialQap() ? "Produto" : "Serviço"}</label>
                    <select class="form-control premium-input-light servico-select">
                        ${montarOptionsServicos(servicoId)}
                    </select>
                </div>

                <div class="col-md-3 mb-3">
                    <label>Código</label>
                    <input type="text" class="form-control premium-input-light item-codigo"
                        value="${textoSeguro(item?.codigo || "")}">
                </div>

                <div class="col-md-2 mb-3">
                    <label>Unidade</label>
                    <input type="text" class="form-control premium-input-light item-unidade"
                        value="${textoSeguro(item?.unidade || "UN")}">
                </div>

                <div class="col-md-2 mb-3">
                    <label>Ordem</label>
                    <input type="number" class="form-control premium-input-light item-ordem"
                        value="${item?.ordem || index}">
                </div>

                <div class="col-md-12 mb-3">
                    <label>Descrição</label>
                    <div class="editor-descricao item-descricao-editor"></div>
                    <textarea class="d-none item-descricao" aria-hidden="true"></textarea>
                </div>

                <div class="col-md-12 mb-3 mt-8">
                    <label>Detalhes</label>
                    <textarea class="form-control premium-input-light textarea-premium item-detalhes">${item?.detalhes || ""}</textarea>
                </div>

                <div class="col-md-2 mb-3">
                    <label>Quantidade</label>
                    <input type="number" step="0.01" min="0" class="form-control premium-input-light item-quantidade"
                        value="${quantidade}">
                </div>

                <div class="col-md-2 mb-3">
                    <label>Valor unitário</label>
                    <input type="number" step="0.01" min="0" class="form-control premium-input-light item-valor"
                        value="${valorUnitario}">
                </div>

                <div class="col-md-2 mb-3">
                    <label>Desconto</label>
                    <input type="number" step="0.01" min="0" class="form-control premium-input-light item-desconto"
                        value="${desconto}">
                </div>

                <div class="col-md-2 mb-3">
                    <label>Acréscimo</label>
                    <input type="number" step="0.01" min="0" class="form-control premium-input-light item-acrescimo"
                        value="${acrescimo}">
                </div>

                <div class="col-md-4 mb-3">
                    <label>Subtotal</label>
                    <input type="number" step="0.01" class="form-control premium-input-light item-subtotal"
                        value="${subtotal}">
                </div>

                <div class="col-md-12 mb-3">
                    <label>Observações do item</label>
                    <textarea class="form-control premium-input-light textarea-premium item-observacoes">${item?.observacoes || ""}</textarea>
                </div>

            </div>

        </div>
    `;

  listaItensProposta.insertAdjacentHTML("beforeend", html);

  const novoItem = listaItensProposta.lastElementChild;
  const select = novoItem.querySelector(".servico-select");

  novoItem.querySelector(".item-descricao").value = descricao;
  inicializarEditorItemDescricao(novoItem);
  prepararPrecoItemQap(novoItem, item);

  if (!item) {
    preencherItemComServico(select);
  }
}

function adicionarItemEditar(item = null) {
  const index = document.querySelectorAll(".item-servico").length + 1;

  const servicoId = item?.servicoId || item?.servico?.servicoid || "";

  const codigo =
    item?.codigo && item.codigo !== "-"
      ? item.codigo
      : item?.servico?.codigo || "";

  const descricao =
    item?.descricao && item.descricao !== "-"
      ? item.descricao
      : item?.servico?.descricao || "";

  const unidade =
    item?.unidade && item.unidade !== "UN"
      ? item.unidade
      : item?.servico?.unidade || "UN";

  const valorUnitario = Number(item?.valorUnitario) || 0;

  const quantidade = Number(item?.quantidade) || 1;
  const desconto = Number(item?.desconto) || 0;
  const acrescimo = Number(item?.acrescimo) || 0;
  const subtotal = Number(item?.subtotal) || 0;

  const html = `
        <div class="item-servico">

            <div class="item-title">
                <strong>Item ${index}</strong>

                <button type="button" class="btn-remove-item">
                    X
                </button>
            </div>

            <div class="row">

                <div class="col-md-5 mb-3">
                    <label>${perfilComercialQap() ? "Produto" : "Serviço"}</label>
                    <select class="form-control premium-input-light servico-select">
                        ${montarOptionsServicos(servicoId)}
                    </select>
                </div>

                <div class="col-md-3 mb-3">
                    <label>Código</label>
                    <input
                        type="text"
                        class="form-control premium-input-light item-codigo"
                        value="${textoSeguro(codigo)}"
                    >
                </div>

                <div class="col-md-2 mb-3">
                    <label>Unidade</label>
                    <input
                        type="text"
                        class="form-control premium-input-light item-unidade"
                        value="${textoSeguro(unidade)}"
                    >
                </div>

                <div class="col-md-2 mb-3">
                    <label>Ordem</label>
                    <input
                        type="number"
                        class="form-control premium-input-light item-ordem"
                        value="${item?.ordem || index}"
                    >
                </div>

                <div class="col-md-12 mb-3">
                    <label>Descrição</label>
                    <div class="editor-descricao item-descricao-editor"></div>
                    <textarea class="d-none item-descricao" aria-hidden="true"></textarea>
                </div>

                <div class="col-md-12 mb-3 mt-8">
                    <label>Detalhes</label>
                    <textarea class="form-control premium-input-light textarea-premium item-detalhes">${item?.detalhes || ""}</textarea>
                </div>

                <div class="col-md-2 mb-3">
                    <label>Quantidade</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        class="form-control premium-input-light item-quantidade"
                        value="${quantidade}"
                    >
                </div>

                <div class="col-md-2 mb-3">
                    <label>Valor unitário</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        class="form-control premium-input-light item-valor"
                        value="${valorUnitario}"
                    >
                </div>

                <div class="col-md-2 mb-3">
                    <label>Desconto</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        class="form-control premium-input-light item-desconto"
                        value="${desconto}"
                    >
                </div>

                <div class="col-md-2 mb-3">
                    <label>Acréscimo</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        class="form-control premium-input-light item-acrescimo"
                        value="${acrescimo}"
                    >
                </div>

                <div class="col-md-4 mb-3">
                    <label>Subtotal</label>
                    <input
                        type="number"
                        step="0.01"
                        class="form-control premium-input-light item-subtotal"
                        value="${subtotal}"
                    >
                </div>

                <div class="col-md-12 mb-3">
                    <label>Observações do item</label>
                    <textarea class="form-control premium-input-light textarea-premium item-observacoes">${item?.observacoes || ""}</textarea>
                </div>

            </div>

        </div>
    `;

  listaItensEditar.insertAdjacentHTML("beforeend", html);

  const novoItem = listaItensEditar.lastElementChild;

  const select = novoItem.querySelector(".servico-select");

  novoItem.querySelector(".item-descricao").value = descricao;
  inicializarEditorItemDescricao(novoItem);
  prepararPrecoItemQap(novoItem, item);

  if (!item) {
    preencherItemComServico(select);
  } else {
    calcularSubtotalItem(novoItem);
  }
}

function preencherItemComServico(select) {
  const item = select.closest(".item-servico");

  const option = select.options[select.selectedIndex];

  if (!option) return;

  item.querySelector(".item-codigo").value = option.dataset.codigo || "";
  const marca = item.querySelector(".qap-marca-item");
  if (marca) marca.value = option.dataset.marca || "";

  const servico = servicos.find(
    (s) => Number(s.servicoid) === Number(select.value),
  );

  definirDescricaoEditorItem(
    item,
    servico?.descricao || option.dataset.nome || "",
  );

  item.querySelector(".item-unidade").value = option.dataset.unidade || "UN";

  item.querySelector(".item-valor").value =
    calcularValorUnitarioServico(servico);

  const campoObservacoes = item.querySelector(".item-observacoes");

  if (campoObservacoes && !campoObservacoes.value.trim() && servico?.observacoes) {
    campoObservacoes.value = conteudoObservacaoEhHtml(servico.observacoes)
      ? textoPlanoDescricao(servico.observacoes)
      : servico.observacoes;
  }

  if (perfilComercialQap()) {
    item.dataset.idItemComercial = "";
    definirBaseItemQap(item, servico);
    window.dadosComerciaisQap?.limparCotacoes(item);
    recalcularPrecoItemQap(item);
  } else calcularSubtotalItem(item);
}

function definirBaseItemQap(item, produto, salvo) {
  const custo = Number((salvo?.cotacoesQap?.some(c => c.selecionada) ? produto?.custo : salvo?.custoComercial) ?? produto?.custo ?? 0);
  const valorSalvo = Number(salvo?.valorUnitario || 0);
  const base = salvo?.precoBaseComercial ?? (valorSalvo > 0 ? valorSalvo / (1 + taxaMecanicoItemQap(item)) : null);
  item.dataset.custoComercial = String(custo);
  item.dataset.precoBaseComercial = base == null ? "" : String(base);
}

function prepararPrecoItemQap(item, salvo) {
  if (!perfilComercialQap()) return;
  const codigo = item.querySelector(".item-codigo");
  const marca = document.createElement("label");
  marca.className = "col-md-3 mb-3";
  marca.innerHTML = '<span>Marca</span><input class="form-control premium-input-light qap-marca-item" readonly>';
  codigo.parentElement.after(marca);
  marca.querySelector("input").value = item.querySelector(".servico-select").selectedOptions[0]?.dataset.marca || "";
  codigo.readOnly = true;
  item.classList.add("qap-item-orcamento");
  const larguras = [
    [".servico-select", 6, 12], [".item-codigo", 3, 6], [".qap-marca-item", 3, 6],
    [".item-unidade", 3, 6], [".item-ordem", 3, 6], [".item-quantidade", 3, 6],
    [".item-valor", 3, 6], [".item-desconto", 4, 6], [".item-acrescimo", 4, 6], [".item-subtotal", 4, 12],
  ];
  for (const [seletor, desktop, mobile] of larguras) {
    const campo = item.querySelector(seletor).parentElement;
    campo.style.setProperty("--largura-item", desktop);
    campo.style.setProperty("--largura-item-mobile", mobile);
  }
  const linha = codigo.closest(".row");
  const descricao = item.querySelector(".item-descricao").parentElement;
  linha.querySelector(".qap-marca-item").parentElement.after(descricao);
  const desconto = item.querySelector(".item-desconto");
  const descontoPct = document.createElement("input");
  descontoPct.type = "number";
  descontoPct.min = "0";
  descontoPct.max = "100";
  descontoPct.step = ".01";
  descontoPct.className = "form-control qap-desconto-item-pct";
  const rotuloPct = document.createElement("label");
  rotuloPct.className = "col-md-4 mb-3";
  rotuloPct.style.setProperty("--largura-item", 4);
  rotuloPct.style.setProperty("--largura-item-mobile", 6);
  rotuloPct.append("Desconto do item (%)", descontoPct);
  desconto.parentElement.after(rotuloPct);
  descontoPct.addEventListener("input", () => {
    const bruto = Number(item.querySelector(".item-quantidade").value) * Number(item.querySelector(".item-valor").value);
    desconto.value = (Math.round(bruto * Number(descontoPct.value || 0)) / 100).toFixed(2);
    calcularSubtotalItem(item);
  });
  item.querySelector(".item-valor").readOnly = true;
  item.querySelector(".item-subtotal").readOnly = true;
  const resumo = document.createElement("p");
  resumo.className = "col-12 mb-2 qap-resumo-item";
  resumo.append(document.createElement("strong"), document.createElement("span"));
  item.querySelector(".item-subtotal").parentElement.after(resumo);
  item.dataset.idItemComercial = salvo?.itempropostaid ?? "";
  const id = Number(item.querySelector(".servico-select").value);
  definirBaseItemQap(item, servicos.find(produto => produto.servicoid === id), salvo);
  window.dadosComerciaisQap?.montarCotacoes(item, salvo?.cotacoesQap);
  if (salvo) recalcularPrecoItemQap(item);
}

function taxaMecanicoItemQap(item) {
  const form = item.closest("form");
  const id = form === formEditarProposta ? "qapEditarIntermediacao" : "qapNovaIntermediacao";
  const taxa = Number(window.intermediacaoQap?.body(id).intermediacaoMecanico?.comissao) / 100;
  return taxa >= 0 && taxa < 1 ? taxa : 0;
}

function recalcularPrecoItemQap(item) {
  const custo = custoUnitarioItemQap(item);
  const referencia = Number(item.dataset.custoComercial) || custo;
  const base = Number(item.dataset.precoBaseComercial || (referencia * markupOrcamentoQap(referencia)).toFixed(2));
  item.querySelector(".item-valor").value = (base * (1 + taxaMecanicoItemQap(item))).toFixed(2);
  calcularSubtotalItem(item);
}

document.addEventListener("qap-cotacao-alterada", event => {
  if (!event.target.dataset.precoBaseComercial && !Number(event.target.dataset.custoComercial)) recalcularPrecoItemQap(event.target);
  else calcularSubtotalItem(event.target);
});

document.addEventListener("qap-comissao-alterada", event => {
  const form = event.target.closest("form");
  form?.querySelectorAll(".item-servico").forEach(recalcularPrecoItemQap);
  atualizarResumoQap(form);
});

document.getElementById("btnAdicionarServico").addEventListener("click", () => {
  if (servicos.length === 0) {
    alert(perfilComercialQap() ? "Cadastre um produto antes de criar um orçamento." : "Cadastre um serviço antes de criar uma proposta.");
    return;
  }

  adicionarItemProposta();
});

document
  .getElementById("btnAdicionarServicoEditar")
  ?.addEventListener("click", () => {
    if (servicos.length === 0) {
      alert("Cadastre um serviço antes de criar uma proposta.");

      return;
    }

    adicionarItemEditar();
  });

document.addEventListener("click", (e) => {
  if (e.target.classList.contains("btn-remove-item")) {
    const item = e.target.closest(".item-servico");
    const form = item.closest("form");
    item.remove();
    if (perfilComercialQap()) atualizarResumoQap(form);

    document.querySelectorAll(".item-servico").forEach((item, index) => {
      const titulo = item.querySelector(".item-title strong");

      if (titulo) {
        titulo.textContent = `Item ${index + 1}`;
      }
    });
  }
});

document.addEventListener("change", (e) => {
  if (e.target.classList.contains("servico-select")) {
    preencherItemComServico(e.target);
  }
});

function calcularSubtotalItem(item) {
  const quantidade = Number(item.querySelector(".item-quantidade")?.value || 0);
  const valorUnitario = Number(item.querySelector(".item-valor")?.value || 0);
  const desconto = Number(item.querySelector(".item-desconto")?.value || 0);
  const acrescimo = Number(item.querySelector(".item-acrescimo")?.value || 0);

  const subtotal = quantidade * valorUnitario - desconto + acrescimo;

  const campoSubtotal = item.querySelector(".item-subtotal");

  if (campoSubtotal) {
    campoSubtotal.value = subtotal.toFixed(2);
  }
  if (perfilComercialQap()) {
    const campo = item.querySelector(".item-desconto");
    const percentualItem = item.querySelector(".qap-desconto-item-pct");
    const brutoItem = quantidade * valorUnitario;
    if (percentualItem && document.activeElement !== percentualItem) {
      percentualItem.value = brutoItem > 0 && desconto > 0 ? (desconto / brutoItem * 100).toFixed(2) : "";
    }
    const taxa = 3;
    const limite = Math.floor(quantidade * valorUnitario * taxa + 1e-8) / 100;
    const admin = ["ADMIN", "SUPER_ADMIN"].includes(usuarioLogado?.usuario?.role || usuarioLogado?.role);
    if (admin) campo.removeAttribute("max");
    else campo.max = limite.toFixed(2);
    campo.setCustomValidity(!admin && desconto > limite ? `Desconto máximo de ${taxa}% do item.` : "");
    let aviso = campo.parentElement.querySelector(".qap-limite-desconto");
    if (!aviso) {
      aviso = document.createElement("small");
      aviso.className = "qap-limite-desconto";
      campo.after(aviso);
    }
    aviso.textContent = admin ? `Limite da equipe: ${taxa}%` : `Máximo ${taxa}% · ${moeda(limite)}`;
    item.querySelector(".item-detalhes")?.parentElement.setAttribute("hidden", "");
  }
  const resumo = item.querySelector(".qap-resumo-item");
  if (resumo) {
    const custo = custoUnitarioItemQap(item);
    const subtotalCentavos = Math.round(Number(campoSubtotal.value) * 100);
    const custoCentavos = Math.round(custo * quantidade * 100);
    const comissao = Math.round(subtotalCentavos * taxaMecanicoItemQap(item));
    const ganho = subtotalCentavos - custoCentavos - comissao;
    const margem = subtotalCentavos > 0 ? (ganho / subtotalCentavos * 100).toFixed(2).replace(".", ",") + "%" : "—";
    resumo.querySelector("strong").textContent = "Markup do item " + formatarMarkupQap(subtotalCentavos, custoCentavos);
    resumo.querySelector("span").textContent = custo > 0
      ? `Custo un. ${moeda(custo)} · Comissão ${moeda(comissao / 100)} · Ganho ${moeda(ganho / 100)} · Margem ${margem}`
      : "Informe o custo do produto no catálogo para calcular a margem.";
    atualizarResumoQap(item.closest("form"));
  }
}

function custoUnitarioItemQap(item) {
  const cotacao = window.dadosComerciaisQap?.lerCotacoes(item).cotacoesQap?.find(c => c.selecionada);
  return cotacao?.valor > 0 ? cotacao.valor : Number(item.dataset.custoComercial || 0);
}

function formatarMarkupQap(venda, custo) {
  return custo > 0 ? (venda / custo).toFixed(2).replace(".", ",") + "×" : "—";
}

function atualizarResumoQap(form) {
  if (!form || !perfilComercialQap()) return;
  const editando = form === formEditarProposta;
  const lista = editando ? listaItensEditar : listaItensProposta;
  const total = editando ? document.getElementById("qapTotalEditar") : valorTotal;
  const markup = document.getElementById(editando ? "qapMarkupEditar" : "qapMarkupNova");
  const frete = Math.round(Number(pegarValor(editando ? "editarFrete" : "frete") || 0) * 100);
  let subtotal = 0, custo = 0, bruto = 0, descontosItens = 0, incompleto = false;
  for (const item of lista.querySelectorAll(".item-servico")) {
    const valor = Math.round(Number(item.querySelector(".item-subtotal")?.value || 0) * 100);
    const quantidade = Number(item.querySelector(".item-quantidade")?.value || 0);
    const custoItem = Math.round(custoUnitarioItemQap(item) * quantidade * 100);
    if (quantidade > 0 && custoItem <= 0) incompleto = true;
    bruto += Math.round(quantidade * Number(item.querySelector(".item-valor").value || 0) * 100);
    descontosItens += Math.round(Number(item.querySelector(".item-desconto").value || 0) * 100);
    subtotal += valor;
    custo += custoItem;
  }
  const prefixo = editando ? "Editar" : "";
  atualizarNegociacaoQap(prefixo, bruto, descontosItens, subtotal, frete);
  const basePagamento = subtotal;
  subtotal -= Math.round(descontoOrcamentoQap(prefixo).descontoTotalQap * 100);
  if (total) total.textContent = moeda((subtotal + frete) / 100);
  const intermediacao = window.intermediacaoQap?.body(editando ? "qapEditarIntermediacao" : "qapNovaIntermediacao");
  atualizarOpcoesOrcamentoQap(editando ? "Editar" : "", subtotal / 100, custo / 100, frete / 100, Number(intermediacao?.intermediacaoMecanico?.comissao || 0), basePagamento / 100, bruto / 100);

  if (markup) markup.textContent = incompleto ? "—" : formatarMarkupQap(subtotal, custo);
}

document.addEventListener("input", (e) => {
  if (perfilComercialQap() && ["frete", "editarFrete"].includes(e.target.id)) {
    atualizarResumoQap(e.target.closest("form"));
  }
  if (
    e.target.classList.contains("item-quantidade") ||
    e.target.classList.contains("item-valor") ||
    e.target.classList.contains("item-desconto") ||
    e.target.classList.contains("item-acrescimo")
  ) {
    const item = e.target.closest(".item-servico");

    if (item) {
      calcularSubtotalItem(item);
    }
  }
});

let vendedoresCache = [];

async function carregarVendedores() {
  try {
    const response = await fetch(`${API_URL}/vendedores`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    vendedoresCache = await response.json();

    preencherSelectVendedores();
  } catch (error) {
    console.log(error);
  }
}

function preencherSelectVendedores() {
  const selectNovo = document.getElementById("vendedor");

  const selectEditar = document.getElementById("editarVendedor");

  if (selectNovo) {
    selectNovo.innerHTML = `
            <option value="">
                Selecione um vendedor
            </option>
        `;

    vendedoresCache.forEach((vendedor) => {
      selectNovo.innerHTML += `
                <option value="${vendedor.vendedorid}">
                    ${vendedor.nome}
                </option>
            `;
    });
  }

  if (selectEditar) {
    selectEditar.innerHTML = `
            <option value="">
                Selecione um vendedor
            </option>
        `;

    vendedoresCache.forEach((vendedor) => {
      selectEditar.innerHTML += `
                <option value="${vendedor.vendedorid}">
                    ${vendedor.nome}
                </option>
            `;
    });
  }
}

function montarItens() {
  sincronizarEditoresItemDescricao(listaItensProposta);
  const itens = [];

  const itensDOM = document.querySelectorAll(
    "#listaItensProposta .item-servico",
  );

  itensDOM.forEach((item, index) => {
    const select = item.querySelector(".servico-select");

    itens.push({
      ...window.dadosComerciaisQap?.lerCotacoes(item),
      codigo: item.querySelector(".item-codigo")?.value || `ITEM-${index + 1}`,

      descricao: item.querySelector(".item-descricao")?.value || "",

      detalhes: item.querySelector(".item-detalhes")?.value || null,

      unidade: item.querySelector(".item-unidade")?.value || "UN",

      quantidade: Number(item.querySelector(".item-quantidade")?.value || 0),

      valorUnitario: Number(item.querySelector(".item-valor")?.value || 0),

      desconto: Number(item.querySelector(".item-desconto")?.value || 0),

      acrescimo: Number(item.querySelector(".item-acrescimo")?.value || 0),

      subtotal: Number(item.querySelector(".item-subtotal")?.value || 0),

      ordem: Number(item.querySelector(".item-ordem")?.value || index + 1),

      observacoes: item.querySelector(".item-observacoes")?.value || null,

      servicoId: select?.value ? Number(select.value) : null,
    });
  });

  return itens;
}

function validarValorItens(itens) {
  const itemInvalido = itens.find(
    (item) => !item.valorUnitario || Number(item.valorUnitario) <= 0,
  );

  if (itemInvalido) {
    toastErro("Informe o valor unitário de todos os itens.");
    return false;
  }

  return true;
}

function montarItensEditar() {
  sincronizarEditoresItemDescricao(listaItensEditar);
  const itens = [];

  const itensDOM = listaItensEditar.querySelectorAll(".item-servico");

  itensDOM.forEach((item, index) => {
    const select = item.querySelector(".servico-select");

    itens.push({
      ...window.dadosComerciaisQap?.lerCotacoes(item),
      ...(perfilComercialQap() && item.dataset.idItemComercial ? { itempropostaid: Number(item.dataset.idItemComercial) } : {}),
      codigo: item.querySelector(".item-codigo")?.value || `ITEM-${index + 1}`,

      descricao: item.querySelector(".item-descricao")?.value || "",

      detalhes: item.querySelector(".item-detalhes")?.value || null,

      unidade: item.querySelector(".item-unidade")?.value || "UN",

      quantidade: Number(item.querySelector(".item-quantidade")?.value || 0),

      valorUnitario: Number(item.querySelector(".item-valor")?.value || 0),

      desconto: Number(item.querySelector(".item-desconto")?.value || 0),

      acrescimo: Number(item.querySelector(".item-acrescimo")?.value || 0),

      subtotal: Number(item.querySelector(".item-subtotal")?.value || 0),

      ordem: Number(item.querySelector(".item-ordem")?.value || index + 1),

      observacoes: item.querySelector(".item-observacoes")?.value || null,

      servicoId: select?.value ? Number(select.value) : null,
    });
  });

  return itens;
}

function atualizarTotalProposta() {
  const frete = Number(pegarValor("frete") || 0);
  let totalItens = 0;

  document
    .querySelectorAll("#listaItensProposta .item-servico")
    .forEach((item) => {
      totalItens += Number(item.querySelector(".item-subtotal")?.value || 0);
    });

  if (valorTotal) {
    valorTotal.innerText = moeda(totalItens + frete);
  }
}

async function preencherPropostaMock() {
  if (perfilComercialQap()) return;
  const sufixo = Date.now().toString().slice(-4);

  preencherCampo("titulo", `Proposta Mock ${sufixo}`);
  preencherCampo("subtitulo", "Serviços de piso industrial");
  preencherCampo("descricao", "Proposta gerada automaticamente para testes.");
  preencherCampo(
    "escopo",
    "Aplicação de revestimento epóxi em área industrial.",
  );
  preencherCampo("status", "PENDENTE");
  preencherCampo("prioridade", "Média");

  if (clienteSelect?.options.length > 0) {
    clienteSelect.selectedIndex = 0;
  }

  const nomeResponsavel =
    usuarioLogado?.usuario?.nome || usuarioLogado?.nome || "Responsável Mock";

  preencherCampo("responsavel", nomeResponsavel);

  const vendedorSelect = document.getElementById("vendedor");

  if (vendedorSelect?.options.length > 1) {
    vendedorSelect.selectedIndex = 1;
  }

  preencherCampo("origem", "Teste interno");
  preencherCampo("etapaAtual", "Orçamento");
  preencherCampo("assinaturaCliente", "");
  preencherCampo("validadeDias", "30");

  const validade = new Date();
  validade.setDate(validade.getDate() + 30);
  preencherCampo("dataValidade", validade.toISOString().split("T")[0]);

  preencherCampo("frete", "150");
  preencherCampo("formaPagamento", "Boleto");
  preencherCampo("condicoesPagamento", "50% entrada + 50% na entrega");

  listaItensProposta.innerHTML = "";

  if (servicos.length > 0) {
    adicionarItemProposta();
  } else {
    alert("Cadastre um serviço para incluir item mock.");
  }

  preencherCampo("observacoesInternas", "Gerada via botão Preencher mock.");
  preencherCampo("tipoProposta", "SERVICOS");
  resetarObservacoesPorTipo("nova");
  await trocarObservacaoPorTipo("SERVICOS", "observacoes");

  preencherCheckbox("aprovadoCliente", false);
  preencherCheckbox("enviadoEmail", false);
  preencherCheckbox("enviadoWhatsapp", false);
  preencherCheckbox("visualizada", false);

  atualizarTotalProposta();
}

function montarBodyNovaProposta() {
  sincronizarEditoresDescricao();
  const itens = montarItens();
  const observacoes = montarObservacoesBody("nova");

  return {
    titulo: perfilComercialQap() ? (clientes.find(c => Number(c.clienteid) === Number(pegarValor("clienteId")))?.nomeFantasia || "Orçamento") : pegarValor("titulo"),
    ...(perfilComercialQap() ? {localEntregaQap: pegarValor("qapEntrega"), ...descontoOrcamentoQap()} : {}),

    subtitulo: pegarValor("subtitulo"),

    tipoProposta: pegarValor("tipoProposta") || "SERVICOS",

    descricao: pegarValor("descricao"),

    contatoDestinatario: pegarValor("contatoDestinatario"),
    emailDestinatario: pegarValor("emailDestinatario"),
    escopo: pegarValor("escopo"),

    ...observacoes,

    observacoesInternas: pegarValor("observacoesInternas"),

    status: pegarValor("status") || "RASCUNHO",

    prioridade: pegarValor("prioridade"),

    frete: pegarNumero("frete"),

    formaPagamento: pegarValor("formaPagamento"),

    condicoesPagamento: pegarValor("condicoesPagamento"),
    planoRecebimento: planoCriacao.ler(),

    validadeDias: pegarInteiro("validadeDias"),

    dataValidade: pegarValor("dataValidade"),

    dataAprovacao: pegarValor("dataAprovacao"),

    dataRecusa: pegarValor("dataRecusa"),

    motivoRecusa: pegarValor("motivoRecusa"),

    responsavel: pegarValor("responsavel"),

    ...(!perfilComercialQap() ? { origem: pegarValor("origem") } : {}),

    ...(!perfilComercialQap() ? { assinaturaCliente: pegarValor("assinaturaCliente") } : {}),

    aprovadoCliente: pegarCheckbox("aprovadoCliente"),

    enviadoEmail: pegarCheckbox("enviadoEmail"),

    enviadoWhatsapp: pegarCheckbox("enviadoWhatsapp"),

    visualizada: pegarCheckbox("visualizada"),

    clienteId: Number(pegarValor("clienteId")),

    vendedorId: pegarValor("vendedor") ? Number(pegarValor("vendedor")) : null,

    ...window.intermediacaoQap?.body("qapNovaIntermediacao"),
    itens,
  };
}

formNovaProposta.addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    const body = montarBodyNovaProposta();

    if (!body.titulo) {
      toastErro("Informe o título da proposta.");
      return;
    }

    if (!body.clienteId) {
      toastErro("Selecione um cliente.");
      return;
    }

    if (!body.itens || body.itens.length === 0) {
      toastErro("Adicione pelo menos um item na proposta.");
      return;
    }

    if (!validarValorItens(body.itens)) {
      return;
    }

    setBotoesNovaProposta(true);

    const response = await fetch(`${API_URL}/propostas`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },

      body: JSON.stringify(body),
    });

    const resposta = await response.json();

    if (!response.ok) {
      console.log(resposta);
      toastErro(resposta.error || "Erro ao criar proposta.");
      return;
    }

    bootstrap.Modal.getInstance(
      document.getElementById("modalNovaProposta"),
    ).hide();

    formNovaProposta.reset();
    const simulacao = document.getElementById("qapSimulacaoDesconto");
    if (simulacao) delete simulacao.dataset.simulando;
    window.intermediacaoQap?.preencher("qapNovaIntermediacao", null);

    limparDescricaoEditor("observacoes");
    resetarObservacoesPorTipo("nova");
    listaItensProposta.innerHTML = "";
    if (perfilComercialQap()) atualizarResumoQap(formNovaProposta);
    else valorTotal.innerText = moeda(0);

    toastSucesso(perfilComercialQap() ? "Orçamento criado com sucesso" : "Proposta criada com sucesso");

    await carregarPropostas();
  } catch (error) {
    console.log(error);
    toastErro("Erro ao criar proposta.");
  } finally {
    setBotoesNovaProposta(false);
  }
});

async function abrirModalProposta(id, gerenciar = false, revisarEntrega = false) {
  if ((!revisarEntrega && estaArrastando) || carregandoModalProposta) return;

  carregandoModalProposta = true;
  setCardLoading(id, true);

  try {
    // O editor completo da SBA carrega seus próprios dados. Não aguardar
    // templates, observações e vendedores do formulário antigo ao editar.
    if (window.__configuracaoSistema?.perfil !== "SBA") await carregarDadosModal();

    const response = await fetch(`${API_URL}/propostas/${id}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      toastErro("Erro ao buscar proposta.");
      return;
    }

    const proposta = await response.json();
    if (window.__configuracaoSistema?.composicaoCustos && proposta.composicaoCustos && !gerenciar) {
      if (typeof window.abrirOrcamentoNaProposta !== "function") throw new Error("Editor de propostas SBA não está disponível.");
      await window.abrirOrcamentoNaProposta(proposta);
      return;
    }
    // Propostas legadas da SBA continuam abrindo no editor tradicional.
    if (window.__configuracaoSistema?.perfil === "SBA") await carregarDadosModal();
    window.__composicaoPropostaEmEdicao = window.__configuracaoSistema?.composicaoCustos ? proposta.composicaoCustos : null;

    preencherCampo("editarId", proposta.propostaid);
    preencherCampo("editarNumero", proposta.numero);
    preencherCampo("editarTitulo", proposta.titulo);
    preencherCampo("editarClienteId", proposta.clienteId);
    preencherCampo("editarVendedor", proposta.vendedorId);
    window.intermediacaoQap?.preencher("qapEditarIntermediacao", proposta.intermediacaoMecanico);
    preencherCampo("editarSubtitulo", proposta.subtitulo);
    preencherCampo("editarTipoProposta", proposta.tipoProposta || "SERVICOS");
    observacoesPorTipo.editar = carregarObservacoesPorTipoDaProposta(proposta);
    const tipoProposta = proposta.tipoProposta || "SERVICOS";
    tipoPropostaAnterior.editar = tipoProposta;
    atualizarLabelObservacoes(tipoProposta, "labelEditarObservacoes");
    definirDescricaoEditor(
      "editarObservacoes",
      resolverObservacaoParaTipo("editar", tipoProposta),
    );
    preencherCampo("editarStatus", revisarEntrega || (perfilComercialQap() && proposta.status === "RASCUNHO" ? "PENDENTE" : proposta.status));
    propostaEmConferencia = proposta;
    if (perfilComercialQap()) preencherDadosOrcamentoQap(proposta);
    const avisoConferencia = document.getElementById("qapAvisoConferencia");
    avisoConferencia.hidden = !perfilComercialQap();
    avisoConferencia.textContent = revisarEntrega === "EXECUTANDO"
      ? "Confira os itens e os fornecedores antes de confirmar a compra."
      : revisarEntrega === "ENTREGUE"
      ? "Confira a lista abaixo antes de salvar a entrega."
      : proposta.itensConferidosEm ? "Itens conferidos para compras." : "Aguardando conferência dos itens para compras.";
    preencherCampo("editarColunaPersonalizada", proposta.colunaKanbanId || "");
    preencherCampo("editarPrioridade", proposta.prioridade);
    preencherCampo("editarDescricao", proposta.descricao);
    await atualizarDestinatarios("editar", proposta.clienteId, proposta);
    preencherCampo("editarEscopo", proposta.escopo);
    preencherCampo("editarResponsavel", proposta.responsavel);
    preencherCampo("editarOrigem", proposta.origem);
    preencherCampo("editarAssinaturaCliente", proposta.assinaturaCliente);

    preencherCampo("editarDataValidade", dataInput(proposta.dataValidade));

    preencherCampo("editarDataAprovacao", dataInput(proposta.dataAprovacao));

    preencherCampo("editarDataRecusa", dataInput(proposta.dataRecusa));

    preencherCampo("editarValidadeDias", proposta.validadeDias);

    preencherCampo("editarFrete", proposta.frete);

    preencherCampo("editarFormaPagamento", proposta.formaPagamento);

    preencherCampo("editarCondicoesPagamento", proposta.condicoesPagamento);
    planoEdicao.preencher(proposta.planoRecebimento);

    preencherCampo("editarObservacoesInternas", proposta.observacoesInternas);

    preencherCampo("editarMotivoRecusa", proposta.motivoRecusa);

    preencherCheckbox("editarAprovadoCliente", proposta.aprovadoCliente);

    preencherCheckbox("editarEnviadoEmail", proposta.enviadoEmail);

    preencherCheckbox("editarEnviadoWhatsapp", proposta.enviadoWhatsapp);

    preencherCheckbox("editarVisualizada", proposta.visualizada);

    /* =====================================
           CARREGA ITENS DA PROPOSTA
        ===================================== */

    listaItensEditar.innerHTML = "";

    if (proposta.itens && proposta.itens.length) {
      proposta.itens.forEach((item) => {
        adicionarItemEditar(item);
      });
    }

    atualizarResumoQap(formEditarProposta);
    const modalElemento = document.getElementById("modalProposta");
    const modal = bootstrap.Modal.getOrCreateInstance(modalElemento);
    if (revisarEntrega) {
      modalElemento.addEventListener("shown.bs.modal", () => {
        avisoConferencia.scrollIntoView({ block: "nearest" });
      }, { once: true });
    }
    modal.show();
  } catch (error) {
    console.log(error);

    toastErro("Erro ao abrir proposta.");
  } finally {
    setCardLoading(id, false);
    carregandoModalProposta = false;
  }
}

function montarBodyEditarProposta() {
  sincronizarEditoresDescricao();
  const observacoes = montarObservacoesBody("editar");

  return {
    numero: pegarValor("editarNumero"),

    titulo: pegarValor("editarTitulo"),

    subtitulo: pegarValor("editarSubtitulo"),

    tipoProposta: pegarValor("editarTipoProposta") || "SERVICOS",

    descricao: pegarValor("editarDescricao"),

    contatoDestinatario: pegarValor("editarContatoDestinatario"),
    emailDestinatario: pegarValor("editarEmailDestinatario"),
    escopo: pegarValor("editarEscopo"),

    ...observacoes,

    observacoesInternas: pegarValor("editarObservacoesInternas"),

    status: pegarValor("editarStatus"),
    ...(perfilComercialQap() ? {localEntregaQap: pegarValor("qapEntregaEditar"), numeroNotaQap: pegarValor("qapNotaEditar"), ...descontoOrcamentoQap("Editar")} : {}),

    colunaKanbanId: pegarValor("editarColunaPersonalizada") || null,

    prioridade: pegarValor("editarPrioridade"),

    subtotal: pegarNumero("editarSubtotal"),

    frete: pegarNumero("editarFrete"),

    formaPagamento: pegarValor("editarFormaPagamento"),

    condicoesPagamento: pegarValor("editarCondicoesPagamento"),
    planoRecebimento: planoEdicao.ler(),

    validadeDias: pegarInteiro("editarValidadeDias"),

    dataValidade: pegarValor("editarDataValidade"),

    dataAprovacao: pegarValor("editarDataAprovacao"),

    dataRecusa: pegarValor("editarDataRecusa"),

    motivoRecusa: pegarValor("editarMotivoRecusa"),

    responsavel: pegarValor("editarResponsavel"),

    ...(!perfilComercialQap() ? { origem: pegarValor("editarOrigem") } : {}),

    ...(!perfilComercialQap() ? { assinaturaCliente: pegarValor("editarAssinaturaCliente") } : {}),

    aprovadoCliente: pegarCheckbox("editarAprovadoCliente"),

    enviadoEmail: pegarCheckbox("editarEnviadoEmail"),

    enviadoWhatsapp: pegarCheckbox("editarEnviadoWhatsapp"),

    visualizada: pegarCheckbox("editarVisualizada"),

    clienteId: Number(pegarValor("editarClienteId")),

    vendedorId: pegarValor("editarVendedor")
      ? Number(pegarValor("editarVendedor"))
      : null,

    ...window.intermediacaoQap?.body("qapEditarIntermediacao"),
    itens: montarItensEditar(),
  };
}

formEditarProposta.addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    const id = pegarValor("editarId");

    if (!id) {
      alert("Proposta inválida.");
      return;
    }

    const body = montarBodyEditarProposta();
    if(window.__composicaoPropostaEmEdicao)body.composicaoCustos=window.__composicaoPropostaEmEdicao;
    if (!body.itens || body.itens.length === 0) {
      alert(perfilComercialQap() ? "Adicione pelo menos um produto ao orçamento." : "Adicione pelo menos um item na proposta antes de salvar.");
      return;
    }

    if (!validarValorItens(body.itens)) {
      return;
    }

    const entregar = perfilComercialQap() && body.status === "ENTREGUE";
    const conferir = entregar || (perfilComercialQap() && (body.status === "EXECUTANDO" || e.submitter?.id === "qapConferirCompras"));
    if (conferir) {
      const resultado = await Swal.fire({
        title: entregar ? "Confirmar itens e entrega?" : "Confirmar itens para compras?",
        text: body.itens.map(item => `${item.quantidade} × ${item.descricao.replace(/<[^>]+>/g, " ").trim()}`).join(" · "),
        showCancelButton: true,
        confirmButtonText: entregar ? "Confirmar entrega" : "Confirmar itens",
        cancelButtonText: "Voltar e editar",
      });
      if (!resultado.isConfirmed) return;
      body.confirmarConferenciaItens = true;
      body.versaoConferencia = propostaEmConferencia?.updatedAt;
      if (!entregar) body.status = "EXECUTANDO";
      body.colunaKanbanId = null;
    }

    // Salva as demais alterações primeiro. Para faturar, o usuário
    // escolhe entre documento externo já emitido e emissão pelo ERP.
    const propostaAtualCache = propostasCache.find(
      (p) => Number(p.propostaid) === Number(id),
    );
    const vaiFaturar =
      !perfilComercialQap() && body.status === "FATURADA" && propostaAtualCache?.status !== "FATURADA";

    if (vaiFaturar) {
      delete body.status;
    }

    setBotoesModalEditarProposta(true);

    const response = await fetch(`${API_URL}/propostas/${id}`, {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },

      body: JSON.stringify(body),
    });

    const resposta = await response.json();

    if (!response.ok) {
      console.log(resposta);
      alert(resposta.error || "Erro ao atualizar proposta.");
      return;
    }

    bootstrap.Modal.getInstance(
      document.getElementById("modalProposta"),
    ).hide();

    if (vaiFaturar) {
      if (typeof window.solicitarFaturamentoProposta === "function") {
        await window.solicitarFaturamentoProposta(id);
      } else {
        toastErro("Recarregue a página para acessar o novo faturamento.");
      }
      return;
    }

    toastSucesso("Proposta atualizada com sucesso");

    await carregarPropostas();
  } catch (error) {
    console.log(error);
    alert("Erro ao atualizar proposta.");
  } finally {
    setBotoesModalEditarProposta(false);
  }
});

document
  .getElementById("btnExcluirProposta")
  .addEventListener("click", async () => {
    try {
      const id = pegarValor("editarId");

      if (!id) {
        alert("Proposta inválida.");
        return;
      }

      const confirmar = confirm("Deseja excluir esta proposta?");

      if (!confirmar) return;

      const response = await fetch(`${API_URL}/propostas/${id}`, {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const resposta = await response.json();

      if (!response.ok) {
        console.log(resposta);
        alert(resposta.error || "Erro ao excluir proposta.");
        return;
      }

      bootstrap.Modal.getInstance(
        document.getElementById("modalProposta"),
      ).hide();

      await carregarPropostas();
    } catch (error) {
      console.log(error);
      alert("Erro ao excluir proposta.");
    }
  });

pesquisaProposta.addEventListener("input", () => {
  const filtradas = obterListaFiltrada();
  renderizarKanban(filtradas);
  atualizarKpis(filtradas);
});

const TOTAL_STEPS_NOVA_PROPOSTA = 4;

function validarStepNovaProposta(step) {
  if (step !== 1) return true;

  if (!perfilComercialQap() && !pegarValor("titulo")) {
    toastErro("Informe o título da proposta.");
    return false;
  }

  if (!pegarValor("clienteId")) {
    toastErro("Selecione um cliente.");
    return false;
  }

  return true;
}

function criarWizardProposta({
  form,
  modal,
  nav,
  btnProximo,
  btnSalvar,
  totalSteps,
  validarStep,
}) {
  let stepAtual = 1;
  const maximo = () => perfilComercialQap() ? 2 : totalSteps;

  function atualizarBotoes() {
    btnProximo?.classList.toggle("d-none", stepAtual === maximo());
    btnSalvar?.classList.toggle("d-none", stepAtual !== maximo());
  }

  function irParaStep(step) {
    stepAtual = Math.max(1, Math.min(maximo(), step));

    form.querySelectorAll(".form-step").forEach((elemento) => {
      elemento.classList.toggle(
        "active",
        Number(elemento.dataset.step) === stepAtual,
      );
    });

    nav?.querySelectorAll(".step-pill").forEach((pill) => {
      const numero = Number(pill.dataset.step);

      pill.classList.toggle("active", numero === stepAtual);
      pill.classList.toggle("done", numero < stepAtual);
    });

    atualizarBotoes();
  }

  btnProximo?.addEventListener("click", () => {
    if (!validarStep(stepAtual)) return;

    irParaStep(stepAtual + 1);
  });

  nav?.querySelectorAll(".step-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const destino = Number(pill.dataset.step);

      if (destino <= stepAtual) {
        irParaStep(destino);
        return;
      }

      if (validarStep(stepAtual)) {
        irParaStep(destino);
      }
    });
  });

  modal?.addEventListener("hidden.bs.modal", () => {
    irParaStep(1);
  });

  irParaStep(1);

  return { irParaStep };
}

document.getElementById("btnMockProposta")?.addEventListener("click", () => {
  preencherPropostaMock();
});

const wizardNovaProposta = criarWizardProposta({
  form: formNovaProposta,
  modal: document.getElementById("modalNovaProposta"),
  nav: document.getElementById("stepsNavNovaProposta"),
  btnProximo: document.getElementById("btnStepProximoNovaProposta"),
  btnSalvar: document.getElementById("btnSalvarNovaProposta"),
  totalSteps: TOTAL_STEPS_NOVA_PROPOSTA,
  validarStep: validarStepNovaProposta,
});

let dadosModalCarregados = false;

async function carregarDadosModal() {
  if (dadosModalCarregados) return;

  await Promise.all([
    carregarClientes(),
    carregarServicos(),
    carregarObservacoesPadrao(),
    carregarTemplateAtivo(),
    carregarVendedores(),
  ]);

  dadosModalCarregados = true;
}

async function iniciarTela() {
  await carregarColunasPersonalizadas();
  await carregarPropostas();

  carregarDadosModal().catch((error) => {
    console.log(error);
  });

  inicializarEditorDescricao(
    "editorObservacoes",
    "observacoes",
    "Observações comerciais da proposta",
  );
  inicializarEditorDescricao(
    "editorEditarObservacoes",
    "editarObservacoes",
    "Observações comerciais da proposta",
  );

  document
    .getElementById("modalNovaProposta")
    ?.addEventListener("shown.bs.modal", async () => {
      await carregarDadosModal();
      if (!observacoesPadraoCarregado) {
        await carregarObservacoesPadrao();
      }
      resetarObservacoesPorTipo("nova");
      preencherCampo("tipoProposta", "SERVICOS");
      await trocarObservacaoPorTipo("SERVICOS", "observacoes");
    });

  document
    .getElementById("tipoProposta")
    ?.addEventListener("change", async (e) => {
      await trocarObservacaoPorTipo(e.target.value, "observacoes");
    });

  document
    .getElementById("editarTipoProposta")
    ?.addEventListener("change", async (e) => {
      await trocarObservacaoPorTipo(e.target.value, "editarObservacoes");
    });

  const nomeResponsavel =
    usuarioLogado?.usuario?.nome || usuarioLogado?.nome || "";

  const responsavel = document.getElementById("responsavel");

  if (responsavel && nomeResponsavel) {
    responsavel.value = nomeResponsavel;
  }

  const modalNovaColunaEl = document.getElementById("modalNovaColuna");
  const modalNovaColuna = modalNovaColunaEl ? new bootstrap.Modal(modalNovaColunaEl) : null;

  document
    .getElementById("btnNovaColunaKanban")
    ?.addEventListener("click", () => {
      document.getElementById("formNovaColunaKanban")?.reset();
      modalNovaColuna?.show();
    });

  document
    .getElementById("formNovaColunaKanban")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();

      const nome = pegarValor("nomeNovaColuna")?.trim();
      if (!nome) return;

      try {
        const response = await fetch(`${API_URL}/colunas-kanban`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ nome }),
        });

        const resposta = await response.json();

        if (!response.ok) {
          alert(resposta.error || "Erro ao criar coluna.");
          return;
        }

        modalNovaColuna?.hide();
        await carregarColunasPersonalizadas();
        renderizarKanban(obterListaFiltrada());
      } catch (error) {
        console.log(error);
        alert("Erro de conexão ao criar coluna.");
      }
    });
}

iniciarTela();

async function atualizarDestinatarios(prefixo,clienteId,proposta={}) {
 const contato=document.getElementById(prefixo?"editarContatoDestinatario":"contatoDestinatario"), email=document.getElementById(prefixo?"editarEmailDestinatario":"emailDestinatario");
 if(!contato||!email)return;
 const response=await fetch(`${API_URL}/clientes/${clienteId}`,{headers:{Authorization:`Bearer ${token}`}});if(!response.ok)return;const c=await response.json();
 for(const [el,values,selected] of [[contato,[c.responsavel,...window.contatosDoCliente(c).flatMap(x=>[x.nomeEmail,x.nomeTelefone])],proposta.contatoDestinatario],[email,window.contatosDoCliente(c).map(x=>x.email),proposta.emailDestinatario]]) {
 el.replaceChildren(new Option("Selecione",""));for(const v of new Set(values.filter(Boolean)))el.add(new Option(v,v));if(selected){if(![...el.options].some(o=>o.value===selected))el.add(new Option(selected,selected));el.value=selected;}
 }
}
window.addEventListener("configuracao-sistema",({detail:c})=>{
 if(c.perfil !== "QAP" && c.textoEscopo){const el=document.getElementById("escopo");if(el&&!el.value)el.value=c.textoEscopo;}
 if(!c.selecionarDestinatario)return;
 for(const prefixo of ["","editar"]) {
 const cliente=document.getElementById(prefixo?"editarClienteId":"clienteId");if(!cliente)continue;
 for(const [suffix,label] of [["ContatoDestinatario","Destinatário do orçamento"],["EmailDestinatario","E-mail do destinatário"]]){const id=prefixo?prefixo+suffix:suffix[0].toLowerCase()+suffix.slice(1);const div=document.createElement("div");div.className="form-group";div.innerHTML=`<label for="${id}">${label}</label><select id="${id}"><option value="">Selecione</option></select>`;(cliente.closest(".form-group, .form-field") || cliente.parentElement).after(div);}
 cliente.addEventListener("change",()=>{if(cliente.value)atualizarDestinatarios(prefixo,cliente.value);});if(cliente.value)atualizarDestinatarios(prefixo,cliente.value);
 }
});

let planoCriacao=window.criarPlanoRecebimento(document.getElementById("condicoesPagamento"));
let planoEdicao=window.criarPlanoRecebimento(document.getElementById("editarCondicoesPagamento"));

document.addEventListener('click',async event=>{
 const btn=event.target.closest('[data-sba-mover]');if(!btn||window.__configuracaoSistema?.perfil!=='SBA')return;event.stopPropagation();
 const id=Number(btn.dataset.sbaMover),p=propostasCache.find(x=>Number(x.propostaid)===id);if(!p)return;
 const result=await Swal.fire({title:'Alterar etapa da proposta',input:'select',inputOptions:{PENDENTE:'Pendente',APROVADA:'Aprovada',EXECUTANDO:'Executando',ESPECIAIS:'Especial',RECUSADA:'Recusada',CANCELADA:'Cancelada',FATURADA:'Faturar proposta (ERP ou externo)'},inputValue:p.status,showCancelButton:true,confirmButtonText:'Continuar',cancelButtonText:'Cancelar'});
 if(!result.isConfirmed)return;
 if(result.value==='FATURADA'){if(typeof window.solicitarFaturamentoProposta==='function')await window.solicitarFaturamentoProposta(id);else toastErro('Recarregue a página para acessar o faturamento.');return;}
 btn.disabled=true;try{if(!await atualizarStatusProposta(id,result.value))throw Error('Não foi possível alterar a etapa. Confira se existem recebimentos vinculados.');await carregarPropostas();}catch(e){toastErro(e.message);}finally{btn.disabled=false;}
});

window.addEventListener('configuracao-sistema',({detail:c})=>{
 if(c.perfil!=='SBA')return;
 planoCriacao.destruir();planoEdicao.destruir();
 planoCriacao=window.criarPlanoRecebimento(document.getElementById('condicoesPagamento'),{sba:true});
 planoEdicao=window.criarPlanoRecebimento(document.getElementById('editarCondicoesPagamento'),{sba:true});
});

window.addEventListener("configuracao-sistema", ({ detail }) => {
  if (detail.perfil !== "QAP" || colunaFaturada.dataset.status === "ENTREGUE") return;
  for (const id of ["tipoProposta", "editarTipoProposta"]) {
    // Mantém o valor legado esperado pela API para propostas com itens de catálogo.
    document.getElementById(id).replaceChildren(new Option("Produtos", "SERVICOS"));
  }
  document.getElementById("btnMockProposta").hidden = true;
  document.getElementById("resumoResponsaveisProposta").textContent = "Responsáveis e datas";
  for (const id of ["subtitulo", "prioridade", "escopo", "editorObservacoes", "observacoesInternas",
    "origem", "etapaAtual", "assinaturaCliente", "editarOrigem", "editarAssinaturaCliente",
    "editarSubtitulo", "editarPrioridade", "editarEscopo", "editorEditarObservacoes", "editarObservacoesInternas"]) {
    const campo = document.getElementById(id);
    const grupo = campo?.closest(".form-field, [class^='col-']");
    if (grupo) grupo.hidden = true;
  }
  document.querySelector("#editarMotivoRecusa")?.closest(".form-section")?.querySelector(".section-title")
    ?.replaceChildren("Motivo da recusa");
  const kpiCompras = document.getElementById("kpiExecutando");
  const rotuloCompras = Array.from(kpiCompras.parentElement.children).find(el => /^executando$/i.test(el.textContent.trim()));
  if (rotuloCompras) rotuloCompras.textContent = "Aprovadas para compra";
  document.querySelector("#colunaExecutando").closest(".kanban-column")?.querySelector("h3")
    ?.replaceChildren("Aprovado para compra");
  for (const opcao of document.querySelectorAll('option[value="EXECUTANDO"]')) {
    opcao.textContent = "Aprovado para compra";
  }
  document.querySelector('#status option[value="EXECUTANDO"]')?.remove();
  const compras = document.createElement("a");
  compras.href = "compras-qap.html";
  compras.className = "btn btn-outline-secondary btn-sm";
  compras.textContent = "Compras por fornecedor";
  const quadro = document.getElementById("kanbanBoard");
  quadro.closest("main").classList.add("qap-orcamentos");
  const barra = document.createElement("div");
  barra.className = "qap-acoes-kanban";
  barra.id = "qapAcoesKanban";
  barra.append(compras);
  quadro.before(barra);

  atualizarLabelObservacoes("SERVICOS", "labelObservacoes");
  atualizarLabelObservacoes("SERVICOS", "labelEditarObservacoes");
  document.querySelectorAll("[data-qap-resumo]").forEach(el => { el.hidden = false; });
  atualizarResumoQap(formNovaProposta);
  colunaFaturada.dataset.status = "ENTREGUE";
  document.querySelector("#kanbanEtapaFinal h3").textContent = "Entregue";
  const kpi = document.getElementById("kpiFaturadas");
  const rotulo = Array.from(kpi.parentElement.children).find(el => /^faturadas$/i.test(el.textContent.trim()));
  if (rotulo) rotulo.textContent = "Entregues";
  document.querySelector('#status option[value="FATURADA"]').remove();
  document.querySelector('#editarStatus option[value="FATURADA"]').replaceWith(new Option("Entregue", "ENTREGUE"));
  document.getElementById("qapConferirCompras").hidden = false;
  montarCamposOrcamentoQap();
  wizardNovaProposta.irParaStep(1);
  renderizarKanban(obterListaFiltrada());
  atualizarKpis(obterListaFiltrada());
  const propostaId = Number(new URLSearchParams(location.search).get("abrirQap"));
  if (Number.isSafeInteger(propostaId) && propostaId > 0) abrirModalProposta(propostaId);
});
