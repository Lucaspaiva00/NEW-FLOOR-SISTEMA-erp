(() => {
  window.addEventListener('configuracao-sistema', ({ detail }) => {
    const main = document.querySelector('.financeiro-main');
    if (detail.perfil !== 'QAP' || !detail.modulos?.financeiro || !main || main.classList.contains('qap-financeiro')) return;
    main.classList.add('qap-financeiro');

    const cabecalho = main.querySelector('.financeiro-header');
    cabecalho.querySelector('h1').textContent = 'Financeiro';
    cabecalho.querySelector('.financeiro-eyebrow').textContent = 'QAP AUTOPEÇAS';
    cabecalho.querySelector('p').remove();
    const menuFinanceiro = document.querySelector('.menu a[href="financeiro.html"]');
    if (menuFinanceiro) menuFinanceiro.textContent = 'Financeiro';
    // A QAP trabalha com Entregue. A sincronização antiga só importa Faturadas.
    document.getElementById('btnSincronizarFaturadas').hidden = true;
    const lista = main.querySelector('.lancamentos-card');
    lista.querySelector('h2').textContent = 'Lançamentos';
    lista.querySelector('.lancamentos-head p').remove();

    const tbody = lista.querySelector('#listaLancamentos');
    function agruparAcoes() {
      for (const menu of tbody.querySelectorAll('.action-menu')) {
        if (menu.querySelector('details')) continue;
        const secundarias = [...menu.querySelectorAll('button:not([data-baixar])')];
        if (secundarias.length < 2) continue;
        const detalhes = document.createElement('details');
        const titulo = document.createElement('summary');
        titulo.textContent = 'Mais opções';
        const opcoes = document.createElement('div');
        opcoes.className = 'qap-fin-acoes-secundarias';
        opcoes.append(...secundarias);
        detalhes.append(titulo, opcoes);
        menu.append(detalhes);
      }
    }
    const observador = new MutationObserver(agruparAcoes);
    observador.observe(tbody, { childList: true });
    agruparAcoes();

    const resumo = main.querySelector('.kpi-grid');
    const cards = [...resumo.children];
    resumo.append(cards[1], cards[2], cards[4], cards[0], cards[3]);
    for (const card of cards) card.querySelector('.kpi-top span:last-child')?.remove();
    const graficos = main.querySelector('.financeiro-grid-top');
    const configuracoes = main.querySelector('.financeiro-config-grid');
    const relatorio = document.getElementById('qapRelatorioFinanceiro');

    const nav = document.createElement('div');
    nav.className = 'qap-fin-nav';
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', 'Seções do financeiro');
    const secoes = [
      { id: 'contas', nome: 'Contas', conteudo: [resumo, lista] },
      { id: 'resultado', nome: 'Resultado do período', conteudo: [relatorio, graficos] },
      { id: 'configuracoes', nome: 'Configurações', conteudo: [configuracoes] },
    ];
    cabecalho.after(nav);
    const tabs = [];
    function ativar(indice, focar = false) {
      for (const [i, { botao, secao }] of tabs.entries()) {
        botao.setAttribute('aria-selected', String(i === indice));
        botao.tabIndex = i === indice ? 0 : -1;
        secao.hidden = i !== indice;
      }
      if (focar) tabs[indice].botao.focus();
      if (indice === 1) {
        requestAnimationFrame(() => {
          relatorio.querySelector('form')?.requestSubmit();
          window.Chart?.getChart(document.getElementById('fluxoChart'))?.resize();
        });
      }
    }
    for (const [i, { id, nome, conteudo }] of secoes.entries()) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.id = 'qap-fin-tab-' + id;
      botao.textContent = nome;
      botao.setAttribute('role','tab');
      botao.setAttribute('aria-controls','qap-fin-' + id);
      botao.onclick = () => ativar(i);
      botao.onkeydown = e => {
        const atalhos = { ArrowLeft: (i + 2) % 3, ArrowRight: (i + 1) % 3, Home: 0, End: 2 };
        if (!(e.key in atalhos)) return;
        e.preventDefault();
        ativar(atalhos[e.key],true);
      };
      const secao = document.createElement('section');
      secao.id = 'qap-fin-' + id;
      secao.className = 'qap-fin-panel';
      secao.setAttribute('role','tabpanel');
      secao.setAttribute('aria-labelledby',botao.id);
      secao.append(...conteudo);
      main.append(secao);
      nav.append(botao);
      tabs.push({ botao, secao });
    }

    for (const [id, seletor] of [['btnNovaEntrada','ENTRADA'],['btnNovaSaida','SAIDA']]) {
      document.getElementById(id).addEventListener('click', () => {
        ativar(0);
        lista.querySelector(`[data-tipo="${seletor}"]`).click();
      });
    }
    window.addEventListener('qap-financeiro-atualizado', () => {
      if (!tabs[1].secao.hidden) relatorio.querySelector('form')?.requestSubmit();
    });
    ativar(0);
  });
})();
