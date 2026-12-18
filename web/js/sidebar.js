const SIDEBAR_STORAGE_KEY = "sidebarCollapsed";

const MENU_ICONS = {
  dashboard: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  clientes: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  vendedores: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="8" width="20" height="12" rx="2"/></svg>`,
  servicos: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
  orcamentos: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2M8 18h2m4 0h2"/></svg>`,
  materiais: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5v8l-9 5-9-5V8l9-5z"/><path d="m3 8 9 5 9-5M12 13v8M7.5 5.5l9 5"/></svg>`,
  propostas: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  agenda: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  templates: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>`,
  financeiro: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 16 4-5 4 3 4-7"/><circle cx="7" cy="16" r="1"/><circle cx="11" cy="11" r="1"/><circle cx="15" cy="14" r="1"/><circle cx="19" cy="7" r="1"/></svg>`,
  fiscal: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h9l3 3v17H6z"/><path d="M14 2v4h4"/><path d="M9 11h6"/><path d="M9 15h6"/><path d="M9 19h4"/></svg>`,
  usuarios: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  empresas: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1"/><path d="M14 9h1"/><path d="M9 13h1"/><path d="M14 13h1"/><path d="M9 21v-4h6v4"/></svg>`,
  perfil: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></svg>`,
};

function menuKeyFromLink(link) {
  const href = (link.getAttribute("href") || "").toLowerCase();
  if (!href || href === "#" || href.includes("dashboard")) return "dashboard";
  const match = href.match(/([a-z]+)\.html/);
  return match ? match[1] : "dashboard";
}

function garantirLinkFinanceiro() {
  const menu = document.querySelector(".menu");
  if (!menu) return;
  const existente=menu.querySelector('a[href="financeiro.html"]');
  if(existente){existente.textContent="Contas a pagar e receber";return;}

  const link = document.createElement("a");
  link.href = "financeiro.html";
  link.textContent = "Contas a pagar e receber";

  const fiscal = menu.querySelector('a[href="fiscal.html"]');
  const templates = menu.querySelector('a[href="templates.html"]');
  if (fiscal) menu.insertBefore(link, fiscal);
  else if (templates) menu.insertBefore(link, templates);
  else menu.appendChild(link);
}

function garantirLinkFiscal() {
  const menu = document.querySelector(".menu");
  if (!menu || menu.querySelector('a[href="fiscal.html"]')) return;

  const link = document.createElement("a");
  link.href = "fiscal.html";
  link.textContent = "Fiscal";

  const templates = menu.querySelector('a[href="templates.html"]');
  if (templates) menu.insertBefore(link, templates);
  else menu.appendChild(link);
}

function obterUsuarioLogado() {
  try {
    return JSON.parse(localStorage.getItem("usuarioLogado"));
  } catch {
    return null;
  }
}

function papelUsuarioLogado() {
  const sessao = obterUsuarioLogado();
  return sessao?.usuario?.role || sessao?.role || null;
}

function garantirLinkUsuarios() {
  const menu = document.querySelector(".menu");
  if (!menu || menu.querySelector('a[href="usuarios.html"]')) return;

  const role = papelUsuarioLogado();
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") return;

  const link = document.createElement("a");
  link.href = "usuarios.html";
  link.textContent = "Usuários";
  menu.appendChild(link);
}

function garantirLinkEmpresas() {
  const menu = document.querySelector(".menu");
  if (!menu || menu.querySelector('a[href="empresas.html"]')) return;

  const role = papelUsuarioLogado();
  if (role !== "SUPER_ADMIN") return;

  const link = document.createElement("a");
  link.href = "empresas.html";
  link.textContent = "Painel do desenvolvedor";
  menu.appendChild(link);
}

function garantirLinkPerfil() {
  const menu = document.querySelector(".menu");
  if (!menu || menu.querySelector('a[href="perfil.html"]')) return;

  const role = papelUsuarioLogado();
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") return;

  const link = document.createElement("a");
  link.href = "perfil.html";
  link.textContent = "Perfil da empresa";
  menu.appendChild(link);
}

function substituirTextoMarca(nomeEmpresa) {
  if (!nomeEmpresa) return;

  const nomeMaiusculo = nomeEmpresa.toUpperCase();

  // Título da aba do navegador
  document.title = document.title
    .replace(/NEW\s+FLOOR/gi, nomeEmpresa)
    .replace(/ERP Paiva Tech/gi, `${nomeEmpresa} ERP`);

  // Qualquer texto visível na página (h1, p, span etc.) que mencione
  // "New Floor" ou "NEW FLOOR" — troca pelo nome real da empresa logada,
  // pra nenhuma empresa ver o nome de outra dentro do próprio sistema.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nos = [];
  let atual;
  while ((atual = walker.nextNode())) {
    if (/new\s+floor/i.test(atual.nodeValue)) {
      nos.push(atual);
    }
  }

  nos.forEach((no) => {
    no.nodeValue = no.nodeValue
      .replace(/NEW\s+FLOOR/g, nomeMaiusculo)
      .replace(/New\s+Floor/g, nomeEmpresa);
  });
}

function aplicarBrandingNaTela(empresa) {
  if (!empresa) return;

  if (empresa.logo) {
    document.querySelectorAll(".logo-img").forEach((img) => {
      img.src = empresa.logo;
      img.alt = empresa.nome || img.alt;
    });
  }

  substituirTextoMarca(empresa.nome);
}

// Aplica o cache da última empresa carregada IMEDIATAMENTE, sem esperar
// a chamada de rede — evita o "flash" da logo genérica antes da real
// aparecer. Roda assim que o script é lido (o sidebar já existe no DOM
// nesse ponto, já que essa tag <script> vem no fim do body).
// SUPER_ADMIN nunca usa esse cache — ele não pertence a nenhuma empresa,
// e mostrar a marca de uma empresa que ele acessou antes (nesse mesmo
// navegador) seria vazamento visual entre empresas.
(function aplicarBrandingCacheImediato() {
  if (papelUsuarioLogado() === "SUPER_ADMIN") {
    localStorage.removeItem("empresaBranding");
    return;
  }
  try {
    const cache = JSON.parse(localStorage.getItem("empresaBranding") || "null");
    if (cache) aplicarBrandingNaTela(cache);
  } catch {
    // cache inválido, ignora — carregarBrandingEmpresa() resolve depois
  }
})();

function restringirMenuSuperAdmin() {
  if (papelUsuarioLogado() !== "SUPER_ADMIN") return;

  const menu = document.querySelector(".menu");
  if (!menu) return;

  // SUPER_ADMIN só administra empresas — nada de dado operacional
  // (clientes, propostas, financeiro etc.) de nenhuma empresa específica.
  menu.querySelectorAll("a").forEach((link) => {
    const href = (link.getAttribute("href") || "").toLowerCase();
    if (!href.includes("empresas.html")) {
      link.remove();
    }
  });
}

async function carregarBrandingEmpresa() {
  if (papelUsuarioLogado() === "SUPER_ADMIN") return;

  const token = JSON.parse(localStorage.getItem("usuarioLogado") || "null")?.token;
  if (!token || typeof API_URL === "undefined") return;

  try {
    const response = await fetch(`${API_URL}/empresas/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) return;

    const empresa = await response.json();
    window.__empresaAtual = empresa;

    // Atualiza o cache pra próxima navegação já nascer certa.
    localStorage.setItem("empresaBranding", JSON.stringify(empresa));

    aplicarBrandingNaTela(empresa);
    aplicarPerfilEmpresa(empresa.configuracaoSistema);
  } catch (error) {
    console.log("Não foi possível carregar o branding da empresa:", error);
  }
}

function prepararItensMenu() {
  document.querySelectorAll(".menu a").forEach((link) => {
    if (link.querySelector(".menu-icon")) return;

    const label = link.textContent.trim();
    const key = menuKeyFromLink(link);
    const icon = MENU_ICONS[key] || MENU_ICONS.dashboard;

    link.innerHTML = `
      <span class="menu-icon" aria-hidden="true">${icon}</span>
      <span class="menu-label">${label}</span>
    `;
    link.setAttribute("title", label);
  });
}

function inicialDoNome(nome) {
  const partes = (nome || "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  if (partes.length === 1) return partes[0][0].toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function carregarDadosUserBox() {
  const userBox = document.querySelector(".user-box");
  if (!userBox) return;

  const sessao = obterUsuarioLogado();
  const usuario = sessao?.usuario || sessao;
  const nomeCompleto = String(usuario?.nome || "Usuário").trim() || "Usuário";
  const nome = nomeCompleto.includes(" ")
    ? nomeCompleto.split(/\s+/)[0]
    : nomeCompleto;

  const avatar = userBox.querySelector(".avatar");
  if (avatar) {
    avatar.textContent = inicialDoNome(nome);
  }

  let info = userBox.querySelector(".user-info");
  if (!info) {
    info = userBox.querySelector("div:not(.avatar)");
    if (info) info.classList.add("user-info");
  }

  if (!info) return;

  let nomeEl = info.querySelector("strong");

  if (!nomeEl) {
    nomeEl = document.createElement("strong");
    info.appendChild(nomeEl);
  }

  nomeEl.textContent = nome;
}

function prepararUserBox() {
  const userBox = document.querySelector(".user-box");
  if (!userBox) return;

  carregarDadosUserBox();

  if (userBox.querySelector(".user-box-logout")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "user-box-logout";
  btn.setAttribute("aria-label", "Sair");
  btn.setAttribute("title", "Sair");
  btn.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
      <polyline points="16 17 21 12 16 7"/>
      <line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  `;

  btn.addEventListener("click", () => {
    localStorage.removeItem("usuarioLogado");
    localStorage.removeItem("empresaBranding");
    window.location.href = "login.html";
  });

  userBox.appendChild(btn);
}

function criarBotaoToggle(sidebar) {
  if (sidebar.querySelector(".sidebar-toggle")) return;

  const logo = sidebar.querySelector(".logo");
  if (!logo) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sidebar-toggle";
  btn.setAttribute("aria-label", "Recolher menu");
  btn.innerHTML = `
    <svg class="sidebar-toggle-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6"/>
    </svg>
  `;

  logo.appendChild(btn);

  btn.addEventListener("click", () => {
    const collapsed = sidebar.classList.toggle("collapsed");
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "true" : "false");
    btn.setAttribute(
      "aria-label",
      collapsed ? "Expandir menu" : "Recolher menu",
    );
  });
}

function restaurarEstadoSidebar(sidebar) {
  if (window.innerWidth <= 900) return;

  const collapsed = localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  if (!collapsed) return;

  sidebar.classList.add("collapsed");
  const btn = sidebar.querySelector(".sidebar-toggle");
  if (btn) btn.setAttribute("aria-label", "Expandir menu");
}

document.addEventListener("DOMContentLoaded", () => {
  const sidebar = document.querySelector(".sidebar");
  if (!sidebar) return;

  garantirLinkFiscal();
  garantirLinkFinanceiro();
  garantirLinkUsuarios();
  garantirLinkEmpresas();
  garantirLinkPerfil();
  restringirMenuSuperAdmin();
  prepararItensMenu();
  prepararUserBox();
  criarBotaoToggle(sidebar);
  carregarBrandingEmpresa();
  // restaurarEstadoSidebar(sidebar);
});

function aplicarPerfilEmpresa(c) {
 if(!c) return;
 if(c.perfil==='SBA'){
 document.body.classList.add('perfil-sba');
 if(Number(window.__empresaAtual?.empresaid)===2){const nav=document.querySelector('.menu');if(nav&&!nav.querySelector('a[href="historico-legado.html"]')){const a=document.createElement('a');a.href='historico-legado.html';a.textContent='Histórico recuperado';nav.append(a);}}
 if(['/propostas.html','/orcamentos.html'].some(p=>location.pathname.endsWith(p))&&!document.getElementById('sbaMobileStyles')){const css=document.createElement('link');css.id='sbaMobileStyles';css.rel='stylesheet';css.href='css/sba-mobile.css?v=20261012';document.head.append(css);}

 }

 const menu=document.querySelector('.menu');
 if(c.perfil==='QAP' && menu) {
  const propostas = menu.querySelector('a[href="propostas.html"]');
  if (propostas) propostas.textContent = "Orçamentos";
  if (propostas && !menu.querySelector('a[href="relatorio-vendas-qap.html"]') &&
      ['ADMIN', 'SUPER_ADMIN', 'FINANCEIRO'].includes(papelUsuarioLogado())) {
   const link = document.createElement('a');
   link.href = 'relatorio-vendas-qap.html';
   link.textContent = 'Relatório de vendas';
   link.classList.toggle('active', location.pathname.endsWith('/relatorio-vendas-qap.html'));
   propostas.after(link);
  }
  const produtos=menu.querySelector('a[href="servicos.html"],a[href="materiais.html"]');
  if(produtos){produtos.href='materiais.html';produtos.textContent='Produtos';}
  if(!menu.querySelector('a[href="mecanicos.html"]')){
   const link=document.createElement('a');
   link.href='mecanicos.html';
   link.textContent='Mecânicos';
   link.classList.toggle('active',location.pathname.endsWith('/mecanicos.html'));
   MENU_ICONS.mecanicos=MENU_ICONS.usuarios;
   menu.querySelector('a[href="vendedores.html"]')?.after(link);
  }
 }
 const {empresaid,slug}=window.__empresaAtual||{};
 if (Number(empresaid) === 3 && slug === 'ceo') {
  c = { ...c, modulos: { ...c.modulos, fiscal: true }, certificadoA1: true };
  garantirLinkFiscal();
 }
 const somentePropostas=(Number(empresaid)===5&&slug==='construarty')||(Number(empresaid)===3&&slug==='ceo');
 for(const [pagina,nome] of [['fornecedores','Fornecedores'],['compras','Compras']]){
  if(menu&&!menu.querySelector(`a[href="${pagina}.html"]`)){const link=document.createElement('a');link.href=pagina+'.html';link.textContent=nome;menu.querySelector('a[href="clientes.html"]')?.after(link);}
  MENU_ICONS[pagina]=MENU_ICONS.empresas;
 }
 prepararItensMenu();

 if(c.modulos?.obras===true&&menu){
  document.querySelector('.sidebar')?.classList.add('gestao-obras-ativa');
  MENU_ICONS.obras='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V10l7-7 7 7v11M9 21v-7h6v7M3 10h18"/></svg>';
  let link=menu.querySelector('a[href="obras.html"]');
  if(!link){link=document.createElement('a');link.href='obras.html';link.textContent='Gestão de obras';}
  const propostas=menu.querySelector('a[href="propostas.html"]');
  if(propostas)menu.insertBefore(link,propostas);else menu.append(link);
  if(location.pathname.endsWith('/obras.html'))link.classList.add('active');
  prepararItensMenu();
 }
 window.__configuracaoSistema=c;
 for(const [k,v] of Object.entries(c.modulos||{})) if(!v) document.querySelectorAll(`.menu a[href="${k}.html"]`).forEach(el=>el.hidden=true);
 for(const [k,v] of Object.entries(c.camposProposta||{})) if(!v) {
  for(const id of [k,"editar"+k[0].toUpperCase()+k.slice(1)]) {const el=document.getElementById(id); if(el){el.disabled=true;const wrap=el.closest(".form-group")||el.parentElement;wrap.style.setProperty("display","none","important");}}
  document.querySelectorAll(".tag-"+k).forEach(el=>el.hidden=true);
 }
 if(c.composicaoCustos) {
 if(!document.getElementById("subjectTabsScript")) {
 const css=document.createElement("link");css.rel="stylesheet";css.href="css/modal-tabs.css";document.head.append(css);
 const script=document.createElement("script");script.id="subjectTabsScript";script.src="js/modal-tabs.js?v=20261106-servicos";document.body.append(script);
 }
 const link=document.querySelector('.menu a[href="servicos.html"]');
 if(link){const material=document.createElement("a");material.href="materiais.html";material.textContent="Materiais";if(!menu?.querySelector('a[href="materiais.html"]'))link.after(material);if(somentePropostas)link.remove();else{link.href="orcamentos.html";link.textContent="Orçamentos";}}
 prepararItensMenu();
 if(!somentePropostas&&location.pathname.endsWith("/servicos.html")) location.replace("orcamentos.html");
 }
 if(somentePropostas){
  menu?.querySelectorAll('a[href="orcamentos.html"],a[href="servicos.html"]').forEach(link=>link.remove());
  if(['/orcamentos.html','/servicos.html'].some(p=>location.pathname.endsWith(p))){location.replace("propostas.html");return;}
 }
 const pagina=location.pathname.split("/").pop().replace(".html","");
 const modulo=["orcamentos","materiais"].includes(pagina)?"servicos":pagina;

 if(c.modulos?.[modulo]===false) location.replace("perfil.html");
 window.dispatchEvent(new CustomEvent("configuracao-sistema",{detail:c}));
}
