(() => {
  const painel = document.getElementById('qapOperacao');
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const el = (tag, texto) => {
    const node = document.createElement(tag);
    if (texto != null) node.textContent = texto;
    return node;
  };
  function campo(form, nome, titulo, tipo, valor) {
    const label = el('label', titulo);
    const input = el('input');
    input.type = tipo;
    input.name = nome;
    input.className = 'form-control';
    input.value = valor ?? '';
    if (tipo === 'number') { input.min = '0'; input.step = '.01'; input.required = true; }
    label.append(input);
    form.append(label);
  }
  function linkProposta(p) {
    const link = el('a', `#${p.numero} · ${p.titulo}`);
    link.href = `propostas.html?abrirQap=${p.id}`;
    return link;
  }
  function montarCompras(dados, salvar) {
    const lista = painel.querySelector('#qapListaCompras');
    lista.replaceChildren();
    for (const p of dados) {
      if (!p.completa) continue;
      const detalhe = el('details');
      const titulo = el('summary');
      titulo.append(linkProposta(p), document.createTextNode(` · ${p.cliente || 'Cliente'}`));
      detalhe.append(titulo);
      for (const grupo of p.grupos) {
        detalhe.append(el('h3', grupo.fornecedor));
        const itens = el('ul');
        for (const item of grupo.itens) {
          const descricao = new DOMParser().parseFromString(item.descricao || '', 'text/html').body.textContent;
          itens.append(el('li', [
            `${item.quantidade} × ${descricao}`, item.codigo && `Cód. ${item.codigo}`,
            `${moeda.format(item.custo)}/un.`, item.prazo != null && `${item.prazo} dia(s)`, item.disponibilidade,
          ].filter(Boolean).join(' · ')));
        }
        detalhe.append(itens);
      }
      const r = p.realizados;
      const previsto = p.receita - p.custoPrevisto - p.comissaoMecanico;
      const realizado = r ? p.receita - r.pecas - r.frete - r.vendedor - (r.mecanico ?? p.comissaoMecanico) : null;
      detalhe.append(el('p', `Resultado previsto: ${moeda.format(previsto)} · Realizado: ${realizado == null ? 'Aguardando custos reais' : moeda.format(realizado)}${realizado == null ? '' : ` · Diferença: ${moeda.format(realizado - previsto)}`}`));
      const form = el('form');
      campo(form, 'pecas', 'Custo total pago pelas peças (quando não discriminado)', 'number', r?.pecas ?? p.custoPrevisto);
      for (const grupo of p.grupos) {
        for (const item of grupo.itens) {
          const nome = new DOMParser().parseFromString(item.descricao || '', 'text/html').body.textContent;
          const id = `custoItem${item.ordem}`;
          campo(form, id, `${nome} · valor pago por unidade`, 'number', r?.itens?.[item.ordem]);
          form.elements.namedItem(id).required = false;
        }
      }
      campo(form, 'frete', 'Frete pago', 'number', r?.frete);
      campo(form, 'vendedor', 'Comissão paga ao vendedor', 'number', r?.vendedor);
      campo(form, 'mecanico', 'Comissão paga ao mecânico', 'number', r?.mecanico ?? p.comissaoMecanico);
      const botao = el('button', 'Salvar custos reais');
      botao.className = 'btn btn-outline-primary';
      form.append(botao);
      form.onsubmit = e => { e.preventDefault(); salvar(p, form, 'custos'); };
      detalhe.append(form);
      lista.append(detalhe);
    }
    if (!lista.childElementCount) lista.append(el('p', 'Nenhuma proposta com itens e fornecedores liberados.'));
  }
  function montarFila(fila, salvar) {
    const filtro = painel.querySelector('#qapFiltroVendedor');
    const atual = filtro.value;
    filtro.replaceChildren(new Option('Todos os vendedores', ''), ...[...new Set(fila.map(p => p.vendedor || 'Sem vendedor'))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR')).map(v => new Option(v, v)));
    if ([...filtro.options].some(option => option.value === atual)) filtro.value = atual;
    function renderizar() {
      const lista = painel.querySelector('#qapListaRetornos');
      lista.replaceChildren();
      for (const p of fila.filter(p => !filtro.value || (p.vendedor || 'Sem vendedor') === filtro.value)
        .sort((a, b) => (a.retorno?.proximo || '9999').localeCompare(b.retorno?.proximo || '9999'))) {
        const detalhe = el('details');
        const titulo = el('summary');
        titulo.append(linkProposta(p), document.createTextNode(` · ${p.cliente || 'Cliente'} · ${p.vendedor || 'Sem vendedor'}`));
        titulo.append(document.createTextNode(p.enviado || p.retorno?.ultimo ? ' · Enviado' : ' · Aguardando envio'));
        if (p.retorno?.proximo) titulo.append(document.createTextNode(` · Retorno ${p.retorno.proximo.split('-').reverse().join('/')}`));
        detalhe.append(titulo);
        const form = el('form');
        campo(form, 'ultimo', 'Último contato', 'date', p.retorno?.ultimo);
        campo(form, 'proximo', 'Próximo retorno', 'date', p.retorno?.proximo);
        const botao = el('button', 'Salvar retorno');
        botao.className = 'btn btn-outline-primary';
        form.append(botao);
        form.onsubmit = e => { e.preventDefault(); salvar(p, form, 'retorno'); };
        detalhe.append(form);
        const telefone = String(p.telefone || '').replace(/\D/g, '');
        if (telefone.length >= 10 && telefone.length <= 15) {
          const link = el('a', 'Abrir mensagem no WhatsApp');
          const numero = telefone.length <= 11 ? `55${telefone}` : telefone;
          const texto = `Olá! Aqui é da QAP Autopeças. Você conseguiu analisar o orçamento #${p.numero}? Posso ajudar com alguma dúvida?`;
          link.href = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          detalhe.append(link);
        }
        lista.append(detalhe);
      }
      if (!lista.childElementCount) lista.append(el('p', 'Nenhum orçamento aguardando retorno.'));
    }
    filtro.onchange = renderizar;
    renderizar();
  }
  window.addEventListener('configuracao-sistema', ({ detail }) => {
    if (detail.perfil !== 'QAP' || !painel || !painel.hidden) return;
    painel.hidden = false;
    painel.innerHTML = `
      <section class="qap-painel"><header><h2>Compras liberadas</h2></header><div id="qapListaCompras"></div></section>
      <section class="qap-painel"><header><h2>Orçamentos aguardando retorno</h2>
        <label>Vendedor <select id="qapFiltroVendedor" class="form-control"></select></label></header><div id="qapListaRetornos"></div></section>
      <p class="qap-estado" role="status"></p>`;
    const status = painel.querySelector('[role=status]');
    const token = JSON.parse(localStorage.getItem('usuarioLogado') || 'null')?.token;
    const url = `${API_URL}/propostas/qap/operacao`;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    async function carregar() {
      const resposta = await fetch(url, { headers });
      if (!resposta.ok) throw Error('Não foi possível carregar Compras e retornos.');
      const dados = await resposta.json();
      montarCompras(dados.compras, salvar);
      montarFila(dados.fila, salvar);
    }
    async function salvar(p, form, tipo) {
      const botao = form.querySelector('button');
      botao.disabled = true;
      try {
        const resposta = await fetch(`${url}/${p.id}`, { method: 'PATCH', headers, body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)), tipo, versao: p.versao,
        }) });
        if (!resposta.ok) throw Error((await resposta.json().catch(() => null))?.error || 'Não foi possível salvar.');
        await carregar();
        status.textContent = tipo === 'custos' ? 'Custos reais salvos.' : 'Retorno salvo.';
        if (tipo === 'custos') window.dispatchEvent(new Event('qap-custos-atualizados'));
      } catch (error) { status.textContent = error.message; }
      finally { botao.disabled = false; }
    }
    carregar().catch(error => { status.textContent = error.message; });
  });
})();
