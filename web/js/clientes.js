const CLOUDINARY_UPLOAD_URL =
  "https://api.cloudinary.com/v1_1/dfdinbti3/image/upload";

const token = JSON.parse(localStorage.getItem("usuarioLogado"))?.token;

if (!token) {
  window.location.href = "login.html";
}

const listaClientes = document.getElementById("listaClientes");
const formCliente = document.getElementById("formCliente");
const formEditarCliente = document.getElementById("formEditarCliente");
const pesquisaCliente = document.getElementById("pesquisaCliente");

let clientesCache = [];

let MAX_CONTATOS = 4;
let contatosSemLimite = false;

function idCampoContato(tipo, index, prefixo = "") {
  const nome = `${tipo}${index}`;

  if (!prefixo) return nome;

  return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
}

function pegarListaContato(prefixo, tipo) {
  const seletor = `[data-contato-grupo][data-prefix="${prefixo}"] .contato-lista[data-tipo="${tipo}"]`;

  return document.querySelector(seletor);
}

function contatosVisiveis(lista) {
  return [...lista.querySelectorAll(".contato-item")].filter(
    (item) => !item.classList.contains("campo-oculto"),
  );
}

function atualizarBotaoAdicionarContato(grupo, tipo) {
  const lista = grupo.querySelector(`.contato-lista[data-tipo="${tipo}"]`);
  const botao = grupo.querySelector(
    `.btn-contato-adicionar[data-tipo="${tipo}"]`,
  );

  if (!lista || !botao) return;

  const visiveis = contatosVisiveis(lista).length;
  botao.disabled = !contatosSemLimite && visiveis >= MAX_CONTATOS;
}

function revelarProximoContato(prefixo, tipo) {
  const lista = pegarListaContato(prefixo, tipo);

  if (!lista) return;

  if(contatosSemLimite && !lista.querySelector(".contato-extra.campo-oculto"))garantirQuantidadeContatos(MAX_CONTATOS+1);
  const proximo = lista.querySelector(".contato-extra.campo-oculto");

  if (!proximo) return;

  proximo.classList.remove("campo-oculto");
  proximo.querySelector("input")?.focus();

  const grupo = lista.closest("[data-contato-grupo]");
  if (grupo) atualizarBotaoAdicionarContato(grupo, tipo);
}

function removerContato(item, prefixo, tipo) {
  item.querySelectorAll("input").forEach((input) => {
    input.value = "";
  });

  item.classList.add("campo-oculto");

  const grupo = item.closest("[data-contato-grupo]");
  if (grupo) atualizarBotaoAdicionarContato(grupo, tipo);
}

function sincronizarVisibilidadeContatos(prefixo = "") {
  ["telefone", "email"].forEach((tipo) => {
    const lista = pegarListaContato(prefixo, tipo);

    if (!lista) return;

    for (let i = 2; i <= MAX_CONTATOS; i++) {
      const item = lista.querySelector(`[data-index="${i}"]`);
      const valor = pegarValor(idCampoContato(tipo, i, prefixo)) || pegarValor(idCampoContato("nome"+tipo[0].toUpperCase()+tipo.slice(1), i, prefixo));

      if (item) {
        item.classList.toggle("campo-oculto", !valor);
      }
    }

    const grupo = lista.closest("[data-contato-grupo]");
    if (grupo) atualizarBotaoAdicionarContato(grupo, tipo);
  });
}

function resetarContatos(prefixo = "") {
  ["telefone", "email"].forEach((tipo) => {
    const lista = pegarListaContato(prefixo, tipo);

    if (!lista) return;

    lista.querySelectorAll(".contato-extra").forEach((item) => {
      item.classList.add("campo-oculto");
    });

    const grupo = lista.closest("[data-contato-grupo]");
    if (grupo) atualizarBotaoAdicionarContato(grupo, tipo);
  });
}

function configurarContatosDinamicos() {
  document.querySelectorAll("[data-contato-grupo]").forEach((grupo) => {
    const prefixo = grupo.dataset.prefix || "";

    grupo.querySelectorAll(".btn-contato-adicionar").forEach((botao) => {
      botao.addEventListener("click", () => {
        revelarProximoContato(prefixo, botao.dataset.tipo);
      });
    });

    grupo.querySelectorAll(".contato-item.contato-extra").forEach((item) => {
      const lista = item.closest(".contato-lista");
      const tipo = lista?.dataset.tipo;

      item.querySelector(".btn-contato-remover")?.addEventListener("click", () => {
        removerContato(item, prefixo, tipo);
      });
    });

    ["telefone", "email"].forEach((tipo) => {
      atualizarBotaoAdicionarContato(grupo, tipo);
    });
  });
}

function formatarContatosExtras(valores) {
  const preenchidos = valores.filter(Boolean);

  if (!preenchidos.length) return textoSeguro("");

  if (preenchidos.length === 1) {
    return textoSeguro(preenchidos[0]);
  }

  return `${textoSeguro(preenchidos[0])} <span class="contato-mais">+${preenchidos.length - 1}</span>`;
}

function montarBodyCliente(prefixo = "") {
  const campo = (nome) => {
    if (!prefixo) return nome;

    return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  };

  return {
    ...(contatosSemLimite ? {contatosAdicionais:Array.from({length:MAX_CONTATOS-4},(_,i)=>({
      email:pegarValor(campo('email'+(i+5))),nomeEmail:pegarValor(campo('nomeEmail'+(i+5))),
      telefone:pegarValor(campo('telefone'+(i+5))),nomeTelefone:pegarValor(campo('nomeTelefone'+(i+5)))
    })).filter(c=>Object.values(c).some(Boolean))} : {}),
    tipo: pegarValor(campo("tipo")) || "PESSOA_JURIDICA",

    nomeFantasia: pegarValor(campo("nomeFantasia")),
    ...(window.__configuracaoSistema?.perfil === "QAP" ? {codigoBlingQap: pegarValor(campo("codigoBlingQap"))} : {}),

    razaoSocial: pegarValor(campo("razaoSocial")),

    cnpj: pegarValor(campo("cnpj")),

    cpf: pegarValor(campo("cpf")),

    inscricaoEstadual: pegarValor(campo("inscricaoEstadual")),

    responsavel: pegarValor(campo("responsavel")),

    telefone1: pegarValor(campo("telefone1")),

    telefone2: pegarValor(campo("telefone2")),

    telefone3: pegarValor(campo("telefone3")),

    telefone4: pegarValor(campo("telefone4")),

    nomeTelefone1: pegarValor(campo("nomeTelefone1")),

    nomeTelefone2: pegarValor(campo("nomeTelefone2")),

    nomeTelefone3: pegarValor(campo("nomeTelefone3")),

    nomeTelefone4: pegarValor(campo("nomeTelefone4")),

    email1: pegarValor(campo("email1")),

    email2: pegarValor(campo("email2")),

    email3: pegarValor(campo("email3")),

    email4: pegarValor(campo("email4")),

    nomeEmail1: pegarValor(campo("nomeEmail1")),

    nomeEmail2: pegarValor(campo("nomeEmail2")),

    nomeEmail3: pegarValor(campo("nomeEmail3")),

    nomeEmail4: pegarValor(campo("nomeEmail4")),

    site: pegarValor(campo("site")),

    cep: pegarValor(campo("cep")),

    endereco: pegarValor(campo("endereco")),

    numero: pegarValor(campo("numero")),

    complemento: pegarValor(campo("complemento")),

    bairro: pegarValor(campo("bairro")),

    cidade: pegarValor(campo("cidade")),

    estado: pegarValor(campo("estado")),

    pais: pegarValor(campo("pais")) || "Brasil",

    ...(window.__configuracaoSistema?.perfil==='SBA'?{formaPagamento:pegarValor(campo('formaPagamento')),condicoesPagamento:pegarValor(campo('condicoesPagamento')),prazoPagamentoDias:pegarValor(campo('prazoPagamentoDias'))}:{}),
    reformaTributaria: pegarValor(campo("reformaTributaria")),
    observacoes: pegarValor(campo("observacoes")),

    origemLead: pegarValor(campo("origemLead")),

    tags: pegarValor(campo("tags")),

    statusCliente: pegarValor(campo("statusCliente")) || "Novo",

    limiteCredito: pegarNumero(campo("limiteCredito")),

    descontoPadrao: pegarNumero(campo("descontoPadrao")),

    logo: pegarValor(campo("logo")),

    dataNascimento: pegarValor(campo("dataNascimento")),
  };
}

async function uploadLogoCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "newfloor");
  formData.append("folder", "newfloor/clientes");

  const response = await fetch(CLOUDINARY_UPLOAD_URL, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Erro ao enviar logo.");
  }

  return data.secure_url;
}

function atualizarPreviewLogo(previewId, url) {
  const preview = document.getElementById(previewId);

  if (!preview) return;

  if (url) {
    preview.innerHTML = `<img src="${url}" alt="Logo cliente">`;
    return;
  }

  preview.innerHTML = "Nenhuma logo selecionada";
}

function configurarPreviewLogo(fileId, previewId) {
  const fileInput = document.getElementById(fileId);

  if (!fileInput) return;

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = (event) => {
      atualizarPreviewLogo(previewId, event.target?.result);
    };

    reader.readAsDataURL(file);
  });
}

async function resolverLogo(prefixo = "") {
  const campo = (nome) => {
    if (!prefixo) return nome;

    return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  };

  const fileInput = document.getElementById(campo("logoFile"));
  const hiddenInput = document.getElementById(campo("logo"));

  if (fileInput?.files?.[0]) {
    const url = await uploadLogoCloudinary(fileInput.files[0]);

    if (hiddenInput) {
      hiddenInput.value = url;
    }

    return url;
  }

  return pegarValor(campo("logo"));
}

function preencherCampoMascarado(id, valor, mascara) {
  if (!valor) {
    preencherCampo(id, "");
    return;
  }

  preencherCampo(id, formatarComMascara(valor, mascara));
}

const TOTAL_STEPS_CLIENTE = 4;

function validarStepCliente(step, prefixo = "") {
  if (step !== 1) return true;

  const campo = (nome) => {
    if (!prefixo) return nome;

    return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  };

  const razaoSocial = pegarValor(campo("razaoSocial"));
  const nomeFantasia = pegarValor(campo("nomeFantasia"));

  if (!razaoSocial && !nomeFantasia) {
    alert("Informe a razão social ou nome fantasia.");
    return false;
  }

  return true;
}

function criarWizardCliente({
  form,
  modal,
  nav,
  btnProximo,
  btnSalvar,
  prefixo = "",
}) {
  let stepAtual = 1;
  const total = () => window.__configuracaoSistema?.perfil === "QAP" ? 1 : TOTAL_STEPS_CLIENTE;

  function atualizarBotoes() {
    btnProximo?.classList.toggle("d-none", stepAtual === total());
    btnSalvar?.classList.toggle("d-none", stepAtual !== total());
  }

  function irParaStep(step) {
    stepAtual = Math.max(1, Math.min(total(), step));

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
    if (!validarStepCliente(stepAtual, prefixo)) return;

    irParaStep(stepAtual + 1);
  });

  nav?.querySelectorAll(".step-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const destino = Number(pill.dataset.step);

      if (destino <= stepAtual) {
        irParaStep(destino);
        return;
      }

      if (validarStepCliente(stepAtual, prefixo)) {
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

function atualizarCamposPorTipo(prefixo = "") {
  const campo = (nome) => {
    if (!prefixo) return nome;

    return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  };

  const form = prefixo ? formEditarCliente : formCliente;
  const tipo = pegarValor(campo("tipo")) || "PESSOA_JURIDICA";
  const isPj = tipo === "PESSOA_JURIDICA";

  form.querySelectorAll(".campo-pj").forEach((elemento) => {
    elemento.classList.toggle("campo-oculto", !isPj);
  });

  form.querySelectorAll(".campo-pf").forEach((elemento) => {
    elemento.classList.toggle("campo-oculto", isPj);
  });

  const labelRazao = document.getElementById(
    prefixo ? "labelEditarRazaoSocial" : "labelRazaoSocial",
  );

  if (labelRazao) {
    labelRazao.textContent = isPj ? "Razão social" : "Nome completo";
  }
}

async function carregarClientes() {
  try {
    const response = await fetch(`${API_URL}/clientes`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      alert("Erro ao carregar clientes.");
      return;
    }

    const clientes = await response.json();

    clientesCache = Array.isArray(clientes) ? clientes : [];

    atualizarKpis(clientesCache);

    renderizarClientes(clientesCache);
  } catch (error) {
    console.log(error);
    alert("Erro de conexão ao carregar clientes.");
  }
}

function atualizarKpis(clientes) {
  document.getElementById("kpiTotal").innerText = clientes.length;

  document.getElementById("kpiAtivos").innerText = clientes.filter(
    (cliente) => cliente.statusCliente === "Ativo",
  ).length;

  document.getElementById("kpiNegociacao").innerText = clientes.filter(
    (cliente) => cliente.statusCliente === "Negociação",
  ).length;

  document.getElementById("kpiNovos").innerText = clientes.filter(
    (cliente) => cliente.statusCliente === "Novo",
  ).length;
}

function setLoading(botao, carregando, textoPadrao) {
  if (!botao) return;

  botao.disabled = carregando;
  botao.textContent = carregando ? "Salvando..." : textoPadrao;
}

function renderizarAvatarCliente(cliente) {
  const nome = cliente.nomeFantasia || cliente.razaoSocial || "C";
  const inicial = nome.charAt(0).toUpperCase();

  if (cliente.logo) {
    return `
      <div class="cliente-avatar cliente-avatar--logo">
        <img src="${textoSeguro(cliente.logo)}" alt="${textoSeguro(nome)}">
      </div>
    `;
  }

  return `
    <div class="cliente-avatar">
      ${textoSeguro(inicial)}
    </div>
  `;
}

function renderizarStatus(status) {
  if (status === "Ativo") {
    return `
            <span class="status-badge status-ativo">
                Ativo
            </span>
        `;
  }

  if (status === "Negociação") {
    return `
            <span class="status-badge status-negociacao">
                Negociação
            </span>
        `;
  }

  return `
        <span class="status-badge status-novo">
            Novo
        </span>
    `;
}

function renderizarClientes(clientes) {
  listaClientes.innerHTML = "";

  if (!clientes || clientes.length === 0) {
    listaClientes.innerHTML = `
            <div class="empty-state">
                <h3>Nenhum cliente encontrado</h3>
                <p>Cadastre um novo cliente ou tente outra pesquisa.</p>
            </div>
        `;

    return;
  }

  clientes.forEach((cliente) => {
    listaClientes.innerHTML += `
    <div class="cliente-card">

        <div class="cliente-header">

            ${renderizarAvatarCliente(cliente)}

            <div class="cliente-header-info">
                <h3>
                    ${textoSeguro(
                      cliente.nomeFantasia || cliente.razaoSocial || "Sem nome",
                    )}
                </h3>

                <p>
                    ${textoSeguro(cliente.responsavel)}
                </p>
            </div>

            ${renderizarStatus(cliente.statusCliente)}

        </div>

        <div class="cliente-body">

            <div class="cliente-item">
                <span>Responsável</span>
                <strong>${textoSeguro(cliente.responsavel)}</strong>
            </div>

            <div class="cliente-item">
                <span>Telefones</span>
                <strong>${formatarContatosExtras([
                  cliente.telefone1,
                  cliente.telefone2,
                  cliente.telefone3,
                  cliente.telefone4,
                  ...(cliente.contatosAdicionais||[]).map(c=>c.telefone),
                ])}</strong>
            </div>

            <div class="cliente-item">
                <span>E-mails</span>
                <strong>${formatarContatosExtras([
                  cliente.email1,
                  cliente.email2,
                  cliente.email3,
                  cliente.email4,
                  ...(cliente.contatosAdicionais||[]).map(c=>c.email),
                ])}</strong>
            </div>

            <div class="cliente-item">
                <span>Cidade</span>
                <strong>${textoSeguro(cliente.cidade)}</strong>
            </div>

            <div class="cliente-item">
                <span>CNPJ / CPF</span>
                <strong>
                    ${textoSeguro(
                      cliente.cnpj
                        ? formatarComMascara(cliente.cnpj, "cnpj")
                        : formatarComMascara(cliente.cpf, "cpf"),
                    )}
                </strong>
            </div>

        </div>

        <div class="cliente-footer">

            <button
                class="btn-gerenciar"
                onclick="abrirModalCliente(${cliente.clienteid})"
            >
                Gerenciar cliente
            </button>

        </div>

    </div>
`;
  });
}

if (pesquisaCliente) {
  pesquisaCliente.addEventListener("input", () => {
    const termo = pesquisaCliente.value.toLowerCase().trim();

    const filtrados = clientesCache.filter((cliente) => {
      return (
        cliente.nomeFantasia?.toLowerCase().includes(termo) ||
        cliente.nomeFantasia?.toLowerCase().includes(termo) ||
        cliente.razaoSocial?.toLowerCase().includes(termo) ||
        window.contatosDoCliente(cliente).some(c=>Object.values(c).some(v=>String(v||"").toLowerCase().includes(termo))) ||
        cliente.email1?.toLowerCase().includes(termo) ||
        cliente.email2?.toLowerCase().includes(termo) ||
        cliente.email3?.toLowerCase().includes(termo) ||
        cliente.email4?.toLowerCase().includes(termo) ||
        cliente.telefone1?.toLowerCase().includes(termo) ||
        cliente.telefone2?.toLowerCase().includes(termo) ||
        cliente.telefone3?.toLowerCase().includes(termo) ||
        cliente.telefone4?.toLowerCase().includes(termo) ||
        cliente.cnpj?.toLowerCase().includes(termo) ||
        cliente.cpf?.toLowerCase().includes(termo) ||
        cliente.cidade?.toLowerCase().includes(termo)
      );
    });

    renderizarClientes(filtrados);
  });
}

const btnSalvarCliente = document.getElementById("btnSalvarCliente");
const btnSalvarEditar = document.getElementById("btnSalvarEditar");

formCliente.addEventListener("submit", async (e) => {
  e.preventDefault();

  setLoading(btnSalvarCliente, true, "Salvar cliente");

  try {
    const body = montarBodyCliente();

    if (!body.nomeFantasia && !body.razaoSocial) {
      alert("Informe o Nome Fantasia ou Razão Social.");
      return;
    }

    body.logo = await resolverLogo();

    const response = await fetch(`${API_URL}/clientes`, {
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
      alert(resposta.error || "Erro ao cadastrar cliente.");
      return;
    }

    const modal = bootstrap.Modal.getInstance(
      document.getElementById("modalCliente"),
    );

    if (modal) {
      modal.hide();
    }

    formCliente.reset();

    preencherCampo("pais", "Brasil");
    atualizarPreviewLogo("logoPreview", null);
    atualizarCamposPorTipo();
    resetarContatos();
    wizardCliente.irParaStep(1);

    carregarClientes();
  } catch (error) {
    console.log(error);
    alert("Erro de conexão ao cadastrar cliente.");
  } finally {
    setLoading(btnSalvarCliente, false, "Salvar cliente");
  }
});

async function abrirModalCliente(id) {
  try {
    const response = await fetch(`${API_URL}/clientes/${id}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      alert("Erro ao buscar cliente.");
      return;
    }

    const cliente = await response.json();

    preencherCampo("editarId", cliente.clienteid);

    preencherCampo("editarTipo", cliente.tipo || "PESSOA_JURIDICA");

    preencherCampo("editarNomeFantasia", cliente.nomeFantasia || cliente.razaoSocial);
    if (window.__configuracaoSistema?.perfil === "QAP") preencherCampo("editarCodigoBlingQap", cliente.codigoBlingQap);

    preencherCampo("editarRazaoSocial", cliente.razaoSocial);

    preencherCampoMascarado("editarCnpj", cliente.cnpj, "cnpj");
    preencherCampoMascarado("editarCpf", cliente.cpf, "cpf");

    preencherCampo("editarInscricaoEstadual", cliente.inscricaoEstadual);

    preencherCampo("editarResponsavel", cliente.responsavel);

    preencherCampoMascarado("editarTelefone1", cliente.telefone1, "telefone");
    preencherCampoMascarado("editarTelefone2", cliente.telefone2, "telefone");
    preencherCampoMascarado("editarTelefone3", cliente.telefone3, "telefone");
    preencherCampoMascarado("editarTelefone4", cliente.telefone4, "telefone");

    preencherCampo("editarNomeTelefone1", cliente.nomeTelefone1);
    preencherCampo("editarNomeTelefone2", cliente.nomeTelefone2);
    preencherCampo("editarNomeTelefone3", cliente.nomeTelefone3);
    preencherCampo("editarNomeTelefone4", cliente.nomeTelefone4);

    preencherCampo("editarEmail1", cliente.email1);
    preencherCampo("editarEmail2", cliente.email2);
    preencherCampo("editarEmail3", cliente.email3);
    preencherCampo("editarEmail4", cliente.email4);

    preencherCampo("editarNomeEmail1", cliente.nomeEmail1);
    preencherCampo("editarNomeEmail2", cliente.nomeEmail2);
    preencherCampo("editarNomeEmail3", cliente.nomeEmail3);
    preencherCampo("editarNomeEmail4", cliente.nomeEmail4);

    if(contatosSemLimite)garantirQuantidadeContatos(4+(cliente.contatosAdicionais?.length||0));
    for(let i=5;i<=MAX_CONTATOS;i++){
      const c=cliente.contatosAdicionais?.[i-5]||{};
      for(const k of ['email','nomeEmail','telefone','nomeTelefone'])preencherCampo(idCampoContato(k,i,'editar'),c[k]||'');
    }
    preencherCampo("editarSite", cliente.site);

    preencherCampoMascarado("editarCep", cliente.cep, "cep");

    preencherCampo("editarEndereco", cliente.endereco);

    preencherCampo("editarNumero", cliente.numero);

    preencherCampo("editarComplemento", cliente.complemento);

    preencherCampo("editarBairro", cliente.bairro);

    preencherCampo("editarCidade", cliente.cidade);

    preencherCampo("editarEstado", cliente.estado);

    preencherCampo("editarPais", cliente.pais || "Brasil");

    preencherCampo("editarOrigemLead", cliente.origemLead);

    preencherCampo("editarTags", cliente.tags);

    preencherCampo("editarStatusCliente", cliente.statusCliente || "Novo");

    preencherCampo("editarLimiteCredito", cliente.limiteCredito);

    preencherCampo("editarDescontoPadrao", cliente.descontoPadrao);

    preencherCampo(
      "editarDataNascimento",
      formatarDataParaInput(cliente.dataNascimento),
    );

    preencherCampo("editarReformaTributaria", cliente.reformaTributaria);
    if(window.__configuracaoSistema?.perfil==='SBA')for(const k of ['formaPagamento','condicoesPagamento','prazoPagamentoDias'])preencherCampo('editar'+k[0].toUpperCase()+k.slice(1),cliente[k]);
    preencherCampo("editarObservacoes", cliente.observacoes);

    preencherCampo("editarLogo", cliente.logo);
    atualizarPreviewLogo("editarLogoPreview", cliente.logo);

    const fileInputEditar = document.getElementById("editarLogoFile");
    if (fileInputEditar) {
      fileInputEditar.value = "";
    }

    atualizarCamposPorTipo("editar");
    sincronizarVisibilidadeContatos("editar");
    wizardEditarCliente.irParaStep(1);

    const modal = new bootstrap.Modal(
      document.getElementById("modalEditarCliente"),
    );

    modal.show();
  } catch (error) {
    console.log(error);
    alert("Erro de conexão ao abrir cliente.");
  }
}

formEditarCliente.addEventListener("submit", async (e) => {
  e.preventDefault();

  setLoading(btnSalvarEditar, true, "Salvar alterações");

  try {
    const id = pegarValor("editarId");

    if (!id) {
      alert("Cliente inválido.");
      return;
    }

    const body = montarBodyCliente("editar");

    if (!body.nomeFantasia && !body.razaoSocial) {
      alert("Informe o Nome Fantasia ou Razão Social.");
      return;
    }

    body.logo = await resolverLogo("editar");

    const response = await fetch(`${API_URL}/clientes/${id}`, {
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
      alert(resposta.error || "Erro ao atualizar cliente.");
      return;
    }

    const modal = bootstrap.Modal.getInstance(
      document.getElementById("modalEditarCliente"),
    );

    if (modal) {
      modal.hide();
    }

    carregarClientes();
  } catch (error) {
    console.log(error);
    alert("Erro de conexão ao atualizar cliente.");
  } finally {
    setLoading(btnSalvarEditar, false, "Salvar alterações");
  }
});

document
  .getElementById("btnExcluirCliente")
  .addEventListener("click", async () => {
    try {
      const id = pegarValor("editarId");

      if (!id) {
        alert("Cliente inválido.");
        return;
      }

      const confirmar = confirm("Deseja excluir este cliente?");

      if (!confirmar) return;

      const response = await fetch(`${API_URL}/clientes/${id}`, {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const resposta = await response.json();

      if (!response.ok) {
        console.log(resposta);
        alert(resposta.error || "Erro ao excluir cliente.");
        return;
      }

      const modal = bootstrap.Modal.getInstance(
        document.getElementById("modalEditarCliente"),
      );

      if (modal) {
        modal.hide();
      }

      carregarClientes();
    } catch (error) {
      console.log(error);
      alert("Erro de conexão ao excluir cliente.");
    }
  });

/*
|--------------------------------------------------------------------------
| CONSULTA AUTOMÁTICA DE CNPJ
|--------------------------------------------------------------------------
*/

function cnpjValidoNoFormulario(numero) {
  const cnpj = String(numero || "").replace(/\D/g, "");
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digito = base => {
    const pesos = base.length === 12
      ? [5,4,3,2,9,8,7,6,5,4,3,2]
      : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const resto = [...base].reduce((soma, algarismo, i) => soma + Number(algarismo) * pesos[i], 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return Number(cnpj[12]) === digito(cnpj.slice(0, 12)) &&
    Number(cnpj[13]) === digito(cnpj.slice(0, 13));
}

const consultasCnpj = new WeakMap();
function estadoConsultaCnpj(campo) {
  if (!consultasCnpj.has(campo)) consultasCnpj.set(campo, {sequencia:0,ultimo:"",controller:null,pendente:false});
  return consultasCnpj.get(campo);
}
function avisoConsultaCnpj(campo, texto, erro=false) {
  const id=campo.id+"ConsultaStatus";
  let aviso=document.getElementById(id);
  if(!aviso){aviso=document.createElement("small");aviso.id=id;aviso.className="d-block mt-2";aviso.setAttribute("role","status");aviso.setAttribute("aria-live","polite");campo.parentElement.append(aviso);campo.setAttribute("aria-describedby",[campo.getAttribute("aria-describedby"),id].filter(Boolean).join(" "));}
  aviso.textContent=texto;aviso.classList.toggle("text-danger",erro);aviso.classList.toggle("text-muted",!erro);
}
async function consultarCnpj(campoCnpj, prefixo = "", forcar=false) {
  if (!campoCnpj || campoCnpj.disabled) return;
  const cnpj=campoCnpj.value.replace(/\D/g, ""),estado=estadoConsultaCnpj(campoCnpj);
  if(cnpj.length!==14)return;
  if(!cnpjValidoNoFormulario(cnpj)){
    avisoConsultaCnpj(campoCnpj,"CNPJ inválido: confira os dígitos verificadores do número informado.",true);
    return;
  }
  const campo=nome=>prefixo?`${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`:nome;
  if(estado.pendente&&estado.atual===cnpj)return;
  if(!forcar&&estado.ultimo===cnpj&&document.getElementById(campo("razaoSocial"))?.value)return;
  estado.controller?.abort();estado.controller=new AbortController();
  const sequencia=++estado.sequencia;estado.pendente=true;estado.atual=cnpj;
  campoCnpj.setAttribute("aria-busy","true");avisoConsultaCnpj(campoCnpj,"Buscando os dados da empresa…");
  try {
    const response=await fetch(`${API_URL}/clientes/consulta-cnpj/${cnpj}`,{headers:{Authorization:`Bearer ${token}`},signal:estado.controller.signal});
    const empresa=await response.json().catch(()=>null);
    if(sequencia!==estado.sequencia||campoCnpj.value.replace(/\D/g,"")!==cnpj)return;
    if(!response.ok)throw new Error(empresa?.error||"Não foi possível consultar o CNPJ. Tente novamente ou preencha manualmente.");
    if(!empresa?.razao_social)throw new Error("A consulta retornou dados incompletos. Tente novamente.");
    const dados={razaoSocial:empresa.razao_social,nomeFantasia:empresa.nome_fantasia,endereco:empresa.logradouro,numero:empresa.numero,bairro:empresa.bairro,cidade:empresa.municipio,estado:empresa.uf,complemento:empresa.complemento,pais:"Brasil",email1:empresa.email,inscricaoEstadual:empresa.inscricao_estadual};
    for(const [nome,valor] of Object.entries(dados))if(valor!==undefined&&valor!==null&&String(valor).trim())preencherCampo(campo(nome),valor);
    for(const [nome,valor,mascara] of [["cep",empresa.cep,"cep"],["telefone1",empresa.ddd_telefone_1,"telefone"],["telefone2",empresa.ddd_telefone_2,"telefone"]])if(valor)preencherCampoMascarado(campo(nome),valor,mascara);
    sincronizarVisibilidadeContatos(prefixo);
    estado.ultimo=cnpj;avisoConsultaCnpj(campoCnpj,"Dados encontrados e preenchidos. Confira os campos antes de salvar; informações não retornadas podem ser preenchidas manualmente.");
  }catch(error){if(error.name!=="AbortError"&&sequencia===estado.sequencia)avisoConsultaCnpj(campoCnpj,error.message||"Não foi possível consultar o CNPJ. Use Buscar dados para tentar novamente.",true);}
  finally{if(sequencia===estado.sequencia){estado.pendente=false;campoCnpj.removeAttribute("aria-busy");}}
}

function preencherClienteMock() {
  const sufixo = Date.now().toString().slice(-4);

  preencherCampo("tipo", "PESSOA_JURIDICA");
  atualizarCamposPorTipo();

  preencherCampo("razaoSocial", `Empresa Mock Ltda ${sufixo}`);
  preencherCampo("nomeFantasia", `Mock Floor ${sufixo}`);
  preencherCampoMascarado("cnpj", "11444777000161", "cnpj");
  preencherCampo("inscricaoEstadual", "123456789");
  preencherCampo("responsavel", "João Silva");

  preencherCampoMascarado("telefone1", "11987654321", "telefone");
  preencherCampoMascarado("telefone2", "1133334444", "telefone");
  preencherCampoMascarado("telefone3", "11999887766", "telefone");

  preencherCampo("email1", `contato.mock${sufixo}@email.com`);
  preencherCampo("email2", `financeiro.mock${sufixo}@email.com`);

  sincronizarVisibilidadeContatos();
  preencherCampo("site", "https://www.mockfloor.com.br");
  preencherCampo("origemLead", "Teste interno");

  preencherCampoMascarado("cep", "01310100", "cep");
  preencherCampo("endereco", "Av. Paulista");
  preencherCampo("numero", "1000");
  preencherCampo("complemento", "Sala 42");
  preencherCampo("bairro", "Bela Vista");
  preencherCampo("cidade", "São Paulo");
  preencherCampo("estado", "SP");
  preencherCampo("pais", "Brasil");

  preencherCampo("statusCliente", "Novo");
  preencherCampo("limiteCredito", "50000");
  preencherCampo("descontoPadrao", "5");
  preencherCampo("tags", "mock, teste");
  preencherCampo(
    "observacoes",
    "Cliente gerado automaticamente para testes do sistema.",
  );
}

function configurarConsultaCnpj(idCampo, prefixo = "") {
  const campo=document.getElementById(idCampo);if(!campo)return;
  let timer;
  campo.addEventListener("input",()=>{
    clearTimeout(timer);const estado=estadoConsultaCnpj(campo);estado.sequencia++;estado.controller?.abort();estado.pendente=false;campo.removeAttribute("aria-busy");
    if(campo.value.replace(/\D/g,"").length===14)timer=setTimeout(()=>consultarCnpj(campo,prefixo),450);
    else avisoConsultaCnpj(campo,"Informe os 14 dígitos do CNPJ para buscar os dados.");
  });
  campo.addEventListener("blur",()=>{clearTimeout(timer);consultarCnpj(campo,prefixo);});
  const botao=document.createElement("button");botao.type="button";botao.className="btn btn-sm btn-outline-primary mt-2";botao.textContent="Buscar dados";
  botao.addEventListener("click",()=>{clearTimeout(timer);if(campo.value.replace(/\D/g,"").length!==14){avisoConsultaCnpj(campo,"Informe um CNPJ com 14 dígitos.",true);return;}consultarCnpj(campo,prefixo,true);});campo.parentElement.append(botao);
  campo.form?.addEventListener("submit",event=>{if(estadoConsultaCnpj(campo).pendente){event.preventDefault();event.stopImmediatePropagation();avisoConsultaCnpj(campo,"Aguarde a consulta terminar antes de salvar.");}},true);
  campo.closest(".modal")?.addEventListener("hidden.bs.modal",()=>{clearTimeout(timer);const estado=estadoConsultaCnpj(campo);estado.sequencia++;estado.controller?.abort();estado.pendente=false;estado.ultimo="";campo.removeAttribute("aria-busy");avisoConsultaCnpj(campo,"");});
}

async function consultarCep(campoCep, prefixo = "") {
  if (!campoCep) return;

  const cep = campoCep.value.replace(/\D/g, "");

  if (cep.length !== 8) return;

  const campo = (nome) => {
    if (!prefixo) return nome;

    return `${prefixo}${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  };

  try {
    campoCep.disabled = true;

    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);

    if (!response.ok) {
      throw new Error("CEP não encontrado");
    }

    const endereco = await response.json();

    if (endereco.erro) {
      throw new Error("CEP não encontrado");
    }

    preencherCampoMascarado(campo("cep"), endereco.cep, "cep");
    preencherCampo(campo("endereco"), endereco.logradouro);
    preencherCampo(campo("bairro"), endereco.bairro);
    preencherCampo(campo("cidade"), endereco.localidade);
    preencherCampo(campo("estado"), endereco.uf);
    preencherCampo(campo("pais"), "Brasil");

    if (endereco.complemento && !pegarValor(campo("complemento"))) {
      preencherCampo(campo("complemento"), endereco.complemento);
    }
  } catch (error) {
    console.log(error);
    alert("Não foi possível consultar o CEP.");
  } finally {
    campoCep.disabled = false;
  }
}

function configurarConsultaCep(idCampo, prefixo = "") {
  const campo = document.getElementById(idCampo);

  if (!campo) return;

  campo.addEventListener("blur", () => consultarCep(campo, prefixo));
}

document.getElementById("btnMockCliente")?.addEventListener("click", () => {
  preencherClienteMock();
});

document.getElementById("tipo")?.addEventListener("change", () => {
  atualizarCamposPorTipo();
});

document.getElementById("editarTipo")?.addEventListener("change", () => {
  atualizarCamposPorTipo("editar");
});

configurarMascaras(formCliente);
configurarMascaras(formEditarCliente);
configurarConsultaCnpj("cnpj");
configurarConsultaCnpj("editarCnpj", "editar");
configurarConsultaCep("cep");
configurarConsultaCep("editarCep", "editar");
configurarPreviewLogo("logoFile", "logoPreview");
configurarPreviewLogo("editarLogoFile", "editarLogoPreview");
configurarContatosDinamicos();
atualizarCamposPorTipo();
atualizarCamposPorTipo("editar");

document.getElementById("modalCliente")?.addEventListener("hidden.bs.modal", () => {
  resetarContatos();
});

const wizardCliente = criarWizardCliente({
  form: formCliente,
  modal: document.getElementById("modalCliente"),
  nav: document.getElementById("stepsNavCliente"),
  btnProximo: document.getElementById("btnStepProximoCliente"),
  btnSalvar: document.getElementById("btnSalvarCliente"),
});

const wizardEditarCliente = criarWizardCliente({
  form: formEditarCliente,
  modal: document.getElementById("modalEditarCliente"),
  nav: document.getElementById("stepsNavEditarCliente"),
  btnProximo: document.getElementById("btnStepProximoEditar"),
  btnSalvar: document.getElementById("btnSalvarEditar"),
  prefixo: "editar",
});

carregarClientes();

window.addEventListener("configuracao-sistema",({detail:c})=>{
 if(!c.reformaTributaria) return;
 for(const [formId,id] of [["formCliente","reformaTributaria"],["formEditarCliente","editarReformaTributaria"]]) {
 const form=document.getElementById(formId);if(!form||document.getElementById(id))continue;
 const div=document.createElement("div");div.className="form-group";div.innerHTML=`<label for="${id}">Reforma tributária — códigos tributários</label><textarea id="${id}" maxlength="2000" placeholder="Informe os códigos definidos pela contabilidade"></textarea><small>Registro cadastral; não altera o cálculo dos tributos.</small>`;form.prepend(div);
 }
});

window.addEventListener('configuracao-sistema',({detail:c})=>{
 if(c.perfil!=='SBA')return;
 for(const [formId,prefix]of [['formCliente',''],['formEditarCliente','editar']]){
  const form=document.getElementById(formId),step=form.querySelector('.form-step:last-of-type')||form;
  const section=document.createElement('div');section.className='form-section';
  const h=document.createElement('h3');h.textContent='Condições de pagamento';section.append(h);
  for(const [key,label,type]of [['formaPagamento','Forma de pagamento','text'],['condicoesPagamento','Condições comerciais de pagamento','text'],['prazoPagamentoDias','Prazo padrão (dias corridos)','number']]){
   const wrap=document.createElement('div');wrap.className='form-group';const caption=document.createElement('label');caption.textContent=label;const input=document.createElement('input');input.id=prefix?prefix+key[0].toUpperCase()+key.slice(1):key;input.type=type;input.maxLength=2000;if(type==='number'){input.min=0;input.max=3650;input.step=1;}caption.htmlFor=input.id;wrap.append(caption,input);section.append(wrap);
  }step.append(section);
 }
});

function garantirQuantidadeContatos(quantidade) {
 if(!contatosSemLimite||quantidade<=MAX_CONTATOS)return;
 document.querySelectorAll('[data-contato-grupo]').forEach(grupo=>{
  const prefixo=grupo.dataset.prefix||'',lista=grupo.querySelector('.contato-lista'),tipo=lista.dataset.tipo,modelo=lista.querySelector('[data-index="4"]');
  for(let i=MAX_CONTATOS+1;i<=quantidade;i++){
   const item=modelo.cloneNode(true);item.dataset.index=String(i);item.classList.add('campo-oculto');
   item.querySelectorAll('input').forEach(input=>{const nome=input.id.toLowerCase().includes('nome')?'nome'+tipo[0].toUpperCase()+tipo.slice(1):tipo;const antigo=input.id;input.id=idCampoContato(nome,i,prefixo);input.value='';const label=item.querySelector('label[for="'+antigo+'"]');if(label)label.htmlFor=input.id;});
   item.querySelector('.btn-contato-remover').onclick=()=>removerContato(item,prefixo,tipo);lista.append(item);configurarMascaras(item);
  }
 });MAX_CONTATOS=quantidade;
}
function ampliarContatosSba(config) {
 if(config?.perfil!=='SBA'||contatosSemLimite)return;contatosSemLimite=true;
 document.querySelectorAll('[data-contato-grupo]').forEach(grupo=>{
  grupo.querySelector('.contato-grupo-dica').textContent='Adicione os contatos necessários, sem limite fixo de quantidade.';
  atualizarBotaoAdicionarContato(grupo,grupo.querySelector('.contato-lista').dataset.tipo);
 });
}
window.addEventListener('configuracao-sistema',({detail})=>ampliarContatosSba(detail));
if(window.__configuracaoSistema)ampliarContatosSba(window.__configuracaoSistema);

window.addEventListener("configuracao-sistema", ({detail}) => {
  if (detail.perfil !== "QAP" || document.getElementById("codigoBlingQap")) return;
  for (const [form, campo, codigo, nav] of [
    [formCliente, "nomeFantasia", "codigoBlingQap", "stepsNavCliente"],
    [formEditarCliente, "editarNomeFantasia", "editarCodigoBlingQap", "stepsNavEditarCliente"],
  ]) {
    const nome = document.getElementById(campo);
    const grupo = nome.closest(".form-field");
    const bloco = grupo.parentElement;
    for (const vizinho of bloco.children) if (vizinho !== grupo) vizinho.hidden = true;
    grupo.classList.remove("campo-pj", "campo-oculto");
    grupo.querySelector("label").textContent = "Nome do cliente";
    nome.required = true;
    const label = document.createElement("label");
    label.className = "col-md-5 form-field";
    label.innerHTML = `Código no Bling<input id="${codigo}" class="form-control" maxlength="100">`;
    bloco.append(label);
    document.getElementById(nav).hidden = true;
    for (const secao of form.querySelectorAll(".form-step:not([data-step='1'])")) {
      secao.hidden = true;
      secao.querySelectorAll("[required]").forEach(el => { el.required = false; });
    }
    bloco.querySelectorAll("[hidden] [required]").forEach(el => { el.required = false; });
  }
  document.getElementById("btnMockCliente")?.setAttribute("hidden", "");
  wizardCliente.irParaStep(1);
  wizardEditarCliente.irParaStep(1);
});
