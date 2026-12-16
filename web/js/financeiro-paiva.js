(() => {
  function aplicarVisualPaiva() {
    const empresa = window.__empresaAtual;
    if (Number(empresa?.empresaid) !== 3 || empresa?.slug !== "ceo") return;
    const painel = document.querySelector(".financeiro-main");
    if (!painel || painel.classList.contains("financeiro-paiva")) return;
    painel.classList.add("financeiro-paiva");
    painel.querySelector(".financeiro-header p").textContent = "Acompanhe o saldo, as contas em aberto e os próximos vencimentos.";
    painel.querySelector(".lancamentos-head h2").textContent = "Lançamentos";
    painel.querySelector(".lancamentos-head p").remove();
    painel.querySelector(".financeiro-table th:nth-child(5)").textContent = "Saldo em aberto";
  }

  window.addEventListener("configuracao-sistema", aplicarVisualPaiva);
  aplicarVisualPaiva();
})();
