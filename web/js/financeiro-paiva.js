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
    iniciarDre(painel);
    iniciarConciliacaoPaiva(painel);
  }

  window.addEventListener("configuracao-sistema", aplicarVisualPaiva);
  aplicarVisualPaiva();
})();

function iniciarDre(painel) {
  const $ = id => painel.querySelector('#' + id);
  const painelDre = $('paivaDre');
  const mes = $('dreMes');
  const mensagem = $('dreMensagem');
  const demonstrativo = $('dreDemonstrativo');
  const caixa = $('dreCaixa');
  const resumo = $('dreResumo');
  const detalhe = $('dreDetalhe');
  const pendencias = $('drePendencias');
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const dinheiro = centavos => moeda.format((centavos || 0) / 100);
  const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caractere =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caractere]);
  const grupos = {
    receita: 'Faturamento',
    custos: 'Custos dos projetos',
    despesas: 'Despesas operacionais',
    impostos: 'Impostos e taxas',
    pendente: 'Saídas a classificar',
    pessoal: 'Gastos pessoais e retiradas',
    financeiro: 'Aportes e empréstimos',
    saidaFinanceira: 'Amortizações e transferências',
  };
  const categorias = {
    'Custos dos projetos': 'custos',
    'Materiais': 'custos',
    'Fretes': 'custos',
    'Mão de obra': 'custos',
    'Despesas operacionais': 'despesas',
    'Impostos e taxas': 'impostos',
    'Gastos pessoais e retiradas': 'pessoal',
    'Amortizações e transferências': 'saidaFinanceira',
  };
  let dados;
  let grupoAberto;
  let origemDetalhe;
  let versao = 0;
  let salvando = false;

  function classificar(lancamento) {
    if (lancamento.tipo === 'ENTRADA') {
      return lancamento.categoria === 'Aportes e empréstimos' ? 'financeiro' : 'receita';
    }
    return Object.hasOwn(categorias, lancamento.categoria) ? categorias[lancamento.categoria] : 'pendente';
  }

  function totalizar(lancamentos) {
    const total = Object.fromEntries(Object.keys(grupos).map(grupo => [grupo, 0]));
    for (const lancamento of lancamentos) total[classificar(lancamento)] += lancamento.valor;
    total.resultado = total.receita - total.custos - total.despesas - total.impostos - total.pendente;
    return total;
  }

  async function api(caminho, options = {}) {
    const sessao = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
    const resposta = await fetch(API_URL + '/financeiro/dre' + caminho, {
      ...options,
      headers: { Authorization: 'Bearer ' + sessao?.token, ...options.headers },
    });
    if (resposta.status === 204) return;
    const corpo = await resposta.json().catch(() => null);
    if (!resposta.ok) throw new Error(corpo?.error || 'Não foi possível acessar a DRE. Tente novamente.');
    return corpo;
  }

  function indicador(titulo, total, texto = '', destaque = false) {
    return `<div class="dre-indicador${destaque ? ' dre-resultado' : ''}">
      <span>${titulo}</span><strong>${dinheiro(total)}</strong>${texto ? `<small>${texto}</small>` : ''}
    </div>`;
  }

  function abrirDetalhe(grupo, origem) {
    if (!dados || salvando) return;
    grupoAberto = grupo;
    origemDetalhe = origem;
    if (demonstrativo.hidden) mostrarVisao('dre');
    renderDetalhe();
    $('dreDetalheTitulo').focus();
  }

  function renderDetalhe() {
    detalhe.hidden = !grupoAberto || demonstrativo.hidden;
    if (detalhe.hidden) return;
    $('dreDetalheTitulo').textContent = grupos[grupoAberto];
    const lista = dados.atual.filter(lancamento => classificar(lancamento) === grupoAberto);
    $('dreLista').innerHTML = lista.length ? lista.map(lancamento => {
      const opcoes = lancamento.tipo === 'ENTRADA'
        ? ['receita', 'financeiro'] : ['custos', 'despesas', 'impostos', 'pessoal', 'saidaFinanceira'];
      return `<div class="dre-lancamento">
        <div><strong>${escapar(lancamento.descricao)}</strong>
          <small>${lancamento.data.split('-').reverse().join('/')} · ${escapar(lancamento.categoria || 'Sem categoria')}</small></div>
        <span>${dinheiro(lancamento.valor)}</span>
        ${lancamento.classificavel ? `<select data-dre-id="${Number(lancamento.id)}" class="form-select form-select-sm" aria-label="Classificação de ${escapar(lancamento.descricao)}">
          <option value="">Alterar classificação</option>
          ${opcoes.map(opcao => `<option value="${opcao}">${grupos[opcao]}</option>`).join('')}
        </select>` : ''}</div>`;
    }).join('') : '<p>Nenhum lançamento neste grupo.</p>';
  }

  function render() {
    const atual = totalizar(dados.atual);
    const anterior = totalizar(dados.anterior);
    const quantidade = dados.atual.filter(lancamento => classificar(lancamento) === 'pendente').length;
    const resultado = quantidade ? 'Resultado provisório' : 'Resultado do mês';
    const totalGasto = atual.custos + atual.despesas + atual.impostos + atual.pendente;
    const margem = atual.receita ? new Intl.NumberFormat('pt-BR', {
      style: 'percent', maximumFractionDigits: 1,
    }).format(atual.resultado / atual.receita) + ' de margem' : '';
    resumo.innerHTML = [
      indicador('Faturamento', atual.receita),
      indicador('Gasto total da empresa', totalGasto),
      indicador(resultado, atual.resultado, margem, true),
      indicador(grupos.pessoal, atual.pessoal),
    ].join('');
    $('dreComposicao').innerHTML = ['custos', 'despesas', 'impostos', 'pendente']
      .filter(grupo => grupo !== 'pendente' || atual.pendente)
      .map(grupo => `<button type="button" data-dre-grupo="${grupo}">
        <span>${grupos[grupo]}</span><strong>${dinheiro(atual[grupo])}</strong></button>`).join('');
    $('dreComposicao').hidden = demonstrativo.hidden;

    const colunas = ['receita', 'impostos', 'custos', 'despesas', 'pendente', 'resultado'];
    const linhas = colunas.map(grupo => {
      const sinal = ['receita', 'resultado'].includes(grupo) ? 1 : -1;
      const titulo = grupo === 'resultado' ? resultado :
        `<button type="button" data-dre-grupo="${grupo}">${grupos[grupo]}</button>`;
      return `<tr><th scope="row">${titulo}</th><td>${dinheiro(sinal * atual[grupo])}</td>
        <td>${dinheiro(sinal * anterior[grupo])}</td></tr>`;
    }).join('');
    demonstrativo.innerHTML = `<table class="dre-table">
        <thead><tr><th scope="col">Por competência</th><th scope="col">${mes.value.split('-').reverse().join('/')}</th>
          <th scope="col">${dados.mesAnterior.split('-').reverse().join('/')}</th></tr></thead>
        <tbody>${linhas}</tbody></table>
      <div class="d-flex flex-wrap gap-3 mt-3">
        ${['pessoal', 'financeiro', 'saidaFinanceira'].filter(grupo => atual[grupo]).map(grupo =>
          `<button type="button" class="btn btn-light btn-sm" data-dre-grupo="${grupo}">
            ${grupos[grupo]} · ${dinheiro(atual[grupo])}</button>`).join('')}
      </div>`;
    caixa.innerHTML = `<div class="dre-resumo">
      ${indicador('Recebido no mês', dados.caixa.recebido)}
      ${indicador('Pago no mês', dados.caixa.pago)}
      ${indicador('Pessoal pago no mês', dados.caixa.pessoal)}
      ${indicador('Variação de caixa no mês', dados.caixa.recebido - dados.caixa.pago)}
    </div>`;
    pendencias.textContent = `Classificar pendências (${quantidade})`;
    pendencias.hidden = !quantidade || demonstrativo.hidden;
    mensagem.textContent = quantidade
      ? `${quantidade} ${quantidade === 1 ? 'saída a classificar' : 'saídas a classificar'} · ${dinheiro(atual.pendente)} já descontados do resultado.`
      : '';
    renderDetalhe();
  }

  async function carregar() {
    if (!mes.validity.valid || !mes.value) return;
    const pedido = ++versao;
    mensagem.textContent = 'Carregando resultado do mês…';
    painelDre.setAttribute('aria-busy', 'true');
    try {
      const periodo = mes.value;
      const retorno = await api('?mes=' + encodeURIComponent(periodo));
      if (pedido !== versao) return;
      dados = {
        ...retorno,
        atual: retorno.lancamentos.filter(lancamento => lancamento.data.startsWith(periodo)),
        anterior: retorno.lancamentos.filter(lancamento => lancamento.data.startsWith(retorno.mesAnterior)),
      };
      render();
    } catch (erro) {
      if (pedido !== versao) return;
      mensagem.textContent = erro.message;
      dados = undefined;
      for (const secao of [resumo, demonstrativo, caixa, $('dreComposicao')]) secao.replaceChildren();
      pendencias.hidden = detalhe.hidden = true;
    } finally {
      if (pedido === versao) painelDre.removeAttribute('aria-busy');
    }
  }

  function mostrarVisao(visao) {
    const exibeDre = visao === 'dre';
    painel.classList.toggle('exibe-dre', exibeDre);
    demonstrativo.hidden = !exibeDre;
    caixa.hidden = exibeDre;
    for (const botao of painelDre.querySelectorAll('[data-dre-visao]')) {
      const ativo = botao.dataset.dreVisao === visao;
      botao.classList.toggle('active', ativo);
      botao.setAttribute('aria-pressed', String(ativo));
    }
    $('dreComposicao').hidden = !exibeDre || !dados;
    if (dados) render();
  }

  painelDre.addEventListener('click', evento => {
    const botao = evento.target.closest('button');
    if (!botao) return;
    if (botao.dataset.dreVisao) mostrarVisao(botao.dataset.dreVisao);
    if (botao.dataset.dreGrupo) abrirDetalhe(botao.dataset.dreGrupo, botao);
    if (botao === pendencias) abrirDetalhe('pendente', botao);
    if (botao.id === 'dreFechar') {
      grupoAberto = undefined;
      detalhe.hidden = true;
      if (origemDetalhe?.isConnected && !origemDetalhe.hidden) origemDetalhe.focus();
      else mes.focus();
    }
  });
  $('dreLista').addEventListener('change', async evento => {
    const select = evento.target;
    if (!select.dataset.dreId || !select.value || salvando) return;
    salvando = true;
    mes.disabled = true;
    $('dreLista').querySelectorAll('select').forEach(campo => campo.disabled = true);
    try {
      await api('/' + select.dataset.dreId + '/classificacao', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grupo: select.value }),
      });
      window.dispatchEvent(new Event('paiva-classificacao-atualizada'));
      await carregar();
      $('dreDetalheTitulo').focus();
    } catch (erro) {
      select.value = '';
      mensagem.textContent = erro.message;
    } finally {
      salvando = false;
      mes.disabled = false;
      $('dreLista').querySelectorAll('select').forEach(campo => campo.disabled = false);
    }
  });
  mes.addEventListener('change', () => {
    grupoAberto = undefined;
    detalhe.hidden = true;
    dados = undefined;
    for (const secao of [resumo, demonstrativo, caixa, $('dreComposicao')]) secao.replaceChildren();
    pendencias.hidden = true;
    carregar();
  });
  window.addEventListener('qap-financeiro-atualizado', () => {
    if (!salvando) carregar();
  });
  const hoje = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
  }).format(new Date());
  mes.value = hoje;
  painelDre.hidden = false;
  mostrarVisao('dre');
  carregar();
}
