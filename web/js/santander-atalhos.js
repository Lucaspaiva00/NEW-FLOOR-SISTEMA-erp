(async () => {
  const token = JSON.parse(localStorage.getItem("usuarioLogado") || "null")?.token;
  if (!token) return;
  const resp = await fetch(API_URL + "/fiscal/atalho-boleto-santander", {
    headers: { Authorization: "Bearer " + token },
  }).catch(() => null);
  if (!resp?.ok) return;
  const atalho = await resp.json().catch(() => null);
  if (!Number.isSafeInteger(atalho?.notaId)) return;

  const acao = { confirmado: "Ver boleto", pendente: "Consultar boleto", novo: "Gerar boleto" }[atalho.situacao];
  if (!acao) return;
  const destino = "fiscal.html?nota=" + atalho.notaId + "&boleto=santander";
  function configurar(link) {
    if (link.hasAttribute("data-santander-atalho")) return;
    link.dataset.santanderAtalho = "";
    link.href = destino;
    link.textContent = acao + " Santander (sandbox)";
    link.classList.remove("d-none");
    link.addEventListener("click", event => event.stopPropagation());
  }

  document.querySelectorAll("[data-santander-fiscal]").forEach(configurar);
  const tabelaFiscal = document.getElementById("listaNotasFiscais");
  const lancamentos = document.getElementById("listaLancamentos");
  const propostas = document.getElementById("kanbanBoard");

  function atualizarAtalhos() {
    const linha = tabelaFiscal?.querySelector('tr[data-abrir-nota="' + atalho.notaId + '"]');
    const celula = linha?.lastElementChild;
    if (celula && !celula.querySelector("[data-santander-atalho]")) {
      const link = document.createElement("a");
      link.className = "btn btn-sm btn-outline-primary me-2";
      configurar(link);
      celula.prepend(link);
    }
    lancamentos?.querySelectorAll('[data-santander-nota="' + atalho.notaId + '"]').forEach(configurar);
    if (!Number.isSafeInteger(atalho.propostaId)) return;
    lancamentos?.querySelectorAll('[data-santander-proposta="' + atalho.propostaId + '"]').forEach(configurar);
    const menu = propostas?.querySelector('.proposal-card[data-id="' + atalho.propostaId + '"] .proposal-card-dropdown');
    if (menu && !menu.querySelector("[data-santander-atalho]")) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.className = "dropdown-item proposal-card-dropdown-item";
      configurar(link);
      item.append(link);
      menu.prepend(item);
    }
  }

  const observer = new MutationObserver(atualizarAtalhos);
  for (const area of [tabelaFiscal, lancamentos, propostas]) {
    if (area) observer.observe(area, { childList: true, subtree: true });
  }
  atualizarAtalhos();
})();
