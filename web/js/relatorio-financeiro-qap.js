(() => {
  const centavos = valor => Math.round(Number(valor || 0) * 100);
  function agrupar(lancamentos, inicio, fim) {
    const linhas = new Map();
    const totais = { ENTRADA: 0, SAIDA: 0, recebido: 0, pago: 0 };
    const noPeriodo = data => {
      const dia = String(data || '').slice(0, 10);
      return dia >= inicio && dia <= fim;
    };
    for (const item of lancamentos) {
      if (!['ENTRADA','SAIDA'].includes(item.tipo)) continue;
      if (item.status !== 'CANCELADO' && noPeriodo(item.dataCompetencia)) {
        const categoria = item.categoria?.nome || 'Sem categoria';
        const chave = item.tipo + ':' + categoria;
        const linha = linhas.get(chave) || { tipo: item.tipo, categoria, valor: 0 };
        linha.valor += centavos(item.valor);
        linhas.set(chave, linha);
        totais[item.tipo] += centavos(item.valor);
      }
      for (const baixa of item.pagamentos || []) {
        const campo = item.tipo === 'ENTRADA' ? 'recebido' : 'pago';
        if (noPeriodo(baixa.dataPagamento)) totais[campo] += centavos(baixa.valor);
        if (noPeriodo(baixa.estornadoEm)) totais[campo] -= centavos(baixa.valor);
      }
    }
    return { totais, linhas: [...linhas.values()].sort((a,b) => a.tipo.localeCompare(b.tipo) || a.categoria.localeCompare(b.categoria,'pt-BR')) };
  }
  if (typeof module !== 'undefined') { module.exports = { agrupar }; return; }

  window.addEventListener('configuracao-sistema', ({ detail }) => {
    const painel = document.getElementById('qapRelatorioFinanceiro');
    if (detail.perfil !== 'QAP' || !detail.modulos?.financeiro || !painel?.hidden) return;
    painel.hidden = false;
    painel.innerHTML = `
      <h2 class="h4">Resultado do período</h2>
      <p>Competência usa a data dos lançamentos. Caixa usa recebimentos, pagamentos e estornos do período.</p>
      <form class="d-flex flex-wrap gap-2 align-items-end">
        <label>Período<select name="periodo" class="form-select"><option value="mes">Este mês</option><option value="semana">Esta semana</option><option value="dia">Hoje</option><option value="livre">Personalizado</option></select></label>
        <label>De<input name="inicio" type="date" required class="form-control"></label>
        <label>Até<input name="fim" type="date" required class="form-control"></label>
        <button class="btn btn-primary">Gerar relatório</button>
        <button type="button" class="btn btn-outline-secondary" data-csv disabled>Exportar CSV</button>
      </form>
      <p role="status" class="mt-2"></p><div class="table-responsive" data-resultado></div>`;
    const form = painel.querySelector('form');
    const inicio = form.elements.inicio, fim = form.elements.fim;
    const saida = painel.querySelector('[data-resultado]');
    const mensagem = painel.querySelector('[role=status]');
    const exportar = painel.querySelector('[data-csv]');
    const money = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
    const token = JSON.parse(localStorage.getItem('usuarioLogado') || 'null')?.token;
    const dataIso = d => d.toISOString().slice(0,10);
    const hoje = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

    function preencherDatas() {
      const agora = new Date(hoje() + 'T12:00:00Z');
      const de = new Date(agora);
      if (form.elements.periodo.value === 'semana') de.setUTCDate(de.getUTCDate() - (de.getUTCDay()+6)%7);
      if (form.elements.periodo.value === 'mes') de.setUTCDate(1);
      inicio.value = dataIso(de);
      fim.value = dataIso(agora);
    }
    function montarTabela(linhas) {
      const tabela = document.createElement('table');
      tabela.className = 'table table-sm';
      for (const [i, linha] of linhas.entries()) {
        const tr = tabela.insertRow();
        for (const texto of linha) {
          const el = document.createElement(i === 0 ? 'th' : 'td');
          el.textContent = texto;
          tr.append(el);
        }
      }
      saida.replaceChildren(tabela);
    }
    let requisicao;
    form.onsubmit = async event => {
      event.preventDefault();
      requisicao?.abort();
      const atual = new AbortController();
      requisicao = atual;
      saida.replaceChildren();
      exportar.disabled = true;
      if (inicio.value > fim.value) { mensagem.textContent = 'A data inicial deve ser anterior ou igual à final.'; return; }
      const de = inicio.value, ate = fim.value;
      mensagem.textContent = 'Carregando…';
      try {
        const res = await fetch(`${API_URL}/financeiro/lancamentos`,{headers:{Authorization:`Bearer ${token}`},signal:atual.signal});
        if (!res.ok) throw Error('Não foi possível carregar os lançamentos.');
        const dados = await res.json();
        if (atual.signal.aborted) return;
        const { linhas, totais } = agrupar(dados,de,ate);
        const resumo = [
          ['DRE gerencial por competência','Valor'],
          ['Receitas lançadas',totais.ENTRADA],['Custos e despesas lançados',-totais.SAIDA],
          ['Resultado gerencial',totais.ENTRADA-totais.SAIDA],
          ['Caixa · Recebimentos líquidos',totais.recebido],['Caixa · Pagamentos líquidos',-totais.pago],
          ['Caixa · Saldo do período',totais.recebido-totais.pago],
          ...linhas.map(l=>[`${l.tipo==='ENTRADA'?'Receita':'Custo/despesa'} · ${l.categoria}`,l.tipo==='ENTRADA'?l.valor:-l.valor]),
        ];
        montarTabela(resumo.map(([nome,valor],i)=>[nome,i?money.format(valor/100):valor]));
        exportar.disabled = false;
        exportar.onclick = () => {
          const CSV = s => '"' + String(s).replace(/"/g,'""').replace(/^[=+@-]/,"'$&") + '"';
          const arquivo = new Blob(['\uFEFF'+resumo.map(([nome,valor],i)=>[CSV(nome),i?(valor/100).toFixed(2).replace('.',','):CSV(valor)].join(';')).join('\n')],{type:'text/csv;charset=utf-8;'});
          const url = URL.createObjectURL(arquivo);
          const link = document.createElement('a');
          link.href=url; link.download=`QAP-resultado-${de}-a-${ate}.csv`; link.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        };
        mensagem.textContent = `Período ${de.split('-').reverse().join('/')} a ${ate.split('-').reverse().join('/')}.`;
      } catch (error) { if (!atual.signal.aborted) mensagem.textContent = error.message; }
    };
    form.elements.periodo.onchange = () => {
      if (form.elements.periodo.value !== 'livre') { preencherDatas(); form.requestSubmit(); }
    };
    for (const campo of [inicio,fim]) campo.oninput=()=>{form.elements.periodo.value='livre';};
    preencherDatas();
    form.requestSubmit();
  });
})();
