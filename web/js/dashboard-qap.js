(() => {
  const painel = document.getElementById('dashboardQap');
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const data = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const mesAtual = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' });
  const etapas = { RASCUNHO: 'Rascunho', PENDENTE: 'Pendente', APROVADA: 'Aprovada', EXECUTANDO: 'Em execução', ESPECIAIS: 'Especial', ENTREGUE: 'Entregue', FATURADA: 'Faturada', RECUSADA: 'Recusada', CANCELADA: 'Cancelada' };
  let consultaAtual;
  let iniciado = false;

  function elemento(tag, texto, classe) {
    const el = document.createElement(tag);
    if (texto != null) el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }

  function renderizar(dados) {
    const indicadores = [
      ['Vendas entregues', moeda.format(dados.produtos), `${dados.entregues} entrega(s) · frete cobrado: ${moeda.format(dados.freteCobrado)}`],
      ['Custo dos produtos', moeda.format(dados.custo), 'Custos registrados nas vendas entregues'],
      ['Comissão de mecânicos', moeda.format(dados.comissao), 'Sobre o valor vendido em produtos com custo registrado'],
      ['Resultado previsto', dados.resultado == null ? '—' : moeda.format(dados.resultado), dados.margem == null ? 'Margem indisponível' : `Margem comercial ${decimal.format(dados.margem)}%`],
      ['Resultado realizado', dados.resultadoRealizado == null ? '—' : moeda.format(dados.resultadoRealizado),
        dados.previstoComparavel == null ? 'Aguardando custos reais' : `Previsto nas mesmas entregas: ${moeda.format(dados.previstoComparavel)}`],
      ['Markup realizado', dados.markup == null ? '—' : `${decimal.format(dados.markup)}×`, 'Venda de produtos ÷ custo dos produtos'],
    ];
    painel.querySelector('.qap-indicadores').replaceChildren(...indicadores.map(([titulo, valor, detalhe], i) => {
      const cartao = elemento('article', null, `qap-indicador${i === 3 ? ' qap-resultado' : ''}`);
      cartao.append(elemento('span', titulo), elemento('strong', valor), elemento('small', detalhe));
      return cartao;
    }));
    const status = painel.querySelector('.qap-estado');
    status.textContent = [
      dados.semCusto ? `${dados.semCusto} entrega(s) sem custo completo ficaram fora dos cálculos de resultado e markup.` : '',
      dados.semDataEntrega ? `${dados.semDataEntrega} entrega(s) sem data registrada ficaram fora do filtro mensal.` : '',
    ].filter(Boolean).join(' ');

    const ranking = painel.querySelector('#qapRanking');
    const maiorVenda = Math.max(1, ...dados.vendedores.map(v => v.total));
    ranking.replaceChildren(...dados.vendedores.map(v => {
      const li = elemento('li');
      const linha = elemento('span');
      linha.append(elemento('strong', v.nome), elemento('small', `${moeda.format(v.total)} · ${v.vendas} entrega(s)`));
      const progresso = elemento('progress');
      progresso.max = maiorVenda;
      progresso.value = v.total;
      progresso.setAttribute('aria-label', `Vendas de ${v.nome}`);
      li.append(linha, progresso);
      return li;
    }));
    if (!ranking.children.length) ranking.append(elemento('li', 'Nenhuma entrega atribuída a vendedor no mês.'));

    const fluxo = painel.querySelector('#qapFluxo');
    fluxo.replaceChildren(...Object.entries(etapas).flatMap(([status, label]) => {
      const quantidade = dados.etapas.find(etapa => etapa.status === status)?.quantidade;
      if (!quantidade) return [];
      const li = elemento('li');
      const linha = elemento('span');
      linha.append(elemento('span', label), elemento('strong', quantidade));
      li.append(linha);
      return [li];
    }));
    if (!fluxo.children.length) fluxo.append(elemento('li', 'Nenhum orçamento criado no mês.'));

    const linhas = painel.querySelector('tbody');
    linhas.replaceChildren(...dados.recentes.map(proposta => {
      const tr = elemento('tr');
      const cliente = proposta.cliente || {};
      const link = elemento('a', `#${proposta.numero} · ${proposta.titulo}`);
      link.href = `propostas.html?abrirQap=${encodeURIComponent(proposta.propostaid)}`;
      const primeiro = elemento('td');
      primeiro.append(link);
      tr.append(primeiro);
      for (const texto of [
        cliente.nomeFantasia || cliente.razaoSocial || cliente.responsavel || '—',
        proposta.vendedor?.nome || proposta.criadorComercialNome || '—',
        etapas[proposta.status] || proposta.status, data.format(new Date(proposta.createdAt)),
        moeda.format(Number(proposta.subtotal || 0) + Number(proposta.frete || 0)),
      ]) tr.append(elemento('td', texto));
      return tr;
    }));
    if (!linhas.children.length) {
      const linha = elemento('tr');
      const celula = elemento('td', 'Nenhum orçamento encontrado no mês.');
      celula.colSpan = 6;
      linha.append(celula);
      linhas.append(linha);
    }
  }

  window.addEventListener('configuracao-sistema', ({ detail }) => {
    if (detail.perfil !== 'QAP' || iniciado || !painel) return;
    iniciado = true;
    painel.innerHTML = `
      <header class="qap-cabecalho"><div><h1>Visão comercial</h1><p>QAP Autopeças</p></div>
        <label>Período<input type="month" id="qapMesDashboard" required></label></header>
      <p class="qap-estado" role="status"></p>
      <div id="qapDashboardDados" hidden>
        <div class="qap-indicadores"></div>
        <p class="qap-subtexto qap-estado">O previsto desconta peças e comissão do mecânico. Na comparação das mesmas entregas, o frete cobrado entra na receita e o realizado desconta também frete pago e comissão do vendedor. Impostos e despesas gerais ficam fora.</p>
        <div class="qap-paineis">
          <section class="qap-painel"><header><h2>Melhores vendedores</h2><small>Por valor entregue</small></header><ol class="qap-lista" id="qapRanking"></ol></section>
          <section class="qap-painel"><header><h2>Orçamentos por etapa</h2><small>Criados no mês</small></header><ul class="qap-lista" id="qapFluxo"></ul></section>
        </div>
        <section class="qap-painel"><header><h2>Últimos orçamentos</h2><a href="propostas.html">Abrir Kanban</a></header>
          <div class="qap-tabela"><table><thead><tr><th>Orçamento</th><th>Cliente</th><th>Vendedor</th><th>Etapa</th><th>Data</th><th>Total</th></tr></thead><tbody></tbody></table></div>
        </section>
      </div>`;
    painel.parentElement.querySelector('.dashboard-grid').hidden = true;
    painel.hidden = false;

    const campo = painel.querySelector('#qapMesDashboard');
    const conteudo = painel.querySelector('#qapDashboardDados');
    const status = painel.querySelector('[role=status]');
    const token = JSON.parse(localStorage.getItem('usuarioLogado') || 'null')?.token;
    campo.value = mesAtual.format(new Date());
    async function carregar() {
      consultaAtual?.abort();
      const consulta = new AbortController();
      consultaAtual = consulta;
      status.textContent = 'Carregando indicadores…';
      conteudo.hidden = true;
      try {
        const resposta = await fetch(`${API_URL}/dashboard/qap?mes=${encodeURIComponent(campo.value)}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: consulta.signal,
        });
        if (!resposta.ok) throw Error('Não foi possível carregar o painel.');
        const dados = await resposta.json();
        if (consulta.signal.aborted) return;
        renderizar(dados);
        conteudo.hidden = false;
      } catch (error) {
        if (!consulta.signal.aborted) status.textContent = error.message;
      }
    }
    window.addEventListener('qap-custos-atualizados', carregar);
    campo.addEventListener('change', () => { if (campo.validity.valid) carregar(); });
    carregar();
  });
})();
