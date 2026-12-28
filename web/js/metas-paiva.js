(() => {
  const financeiro = document.querySelector('#paivaDre');
  const kanban = document.querySelector('#kanbanBoard');
  if (!financeiro && !kanban) return;
  const moeda = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
  const dinheiro = valor => moeda.format(valor / 100);
  const numero = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:2});
  const escape = texto => String(texto ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const campos = [
    ['meta', 'Meta de vendas (R$)', 100],
    ['saldoInicial', 'Saldo no início do mês (R$)', 100, 'Sem saldo inicial, mostramos só a variação de caixa.'],
    ['percentualNoMes', 'Recebido no mês sobre as novas vendas (%)', 100],
    ['custosAdicionais', 'Custos adicionais a pagar no mês (R$)', 100, 'Inclua gastos ainda sem lançamento no Financeiro.'],
    ['investimento', 'Investimento planejado em marketing (R$)', 100],
    ['custoPorLead', 'Custo por lead pago (R$)', 100],
    ['leadsOrganicos', 'Leads orgânicos planejados', 1],
    ['conversao', 'Conversão estimada de lead em venda (%)', 100],
    ['ticketPlanejado', 'Ticket médio planejado (R$)', 100],
  ];
  const soma = lista => lista.reduce((total, x) => total + x.valor, 0);
  const hoje = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',
  }).format(new Date());

  async function api(path, options = {}) {
    const sessao = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
    const r = await fetch(API_URL + path, {
      ...options, headers: {Authorization:'Bearer ' + sessao?.token, 'Content-Type':'application/json'},
    });
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(json?.error || 'Não foi possível carregar os dados.');
    return json;
  }
  const card = (label, text, note = '') => `<div class="meta-paiva-card"><span>${label}</span><strong>${text}</strong>${note ? `<small>${note}</small>` : ''}</div>`;

  function iniciar() {
    const empresa = window.__empresaAtual;
    if (Number(empresa?.empresaid) !== 3 || empresa?.slug !== 'ceo' || document.querySelector('#metasVendasPaiva')) return;
    const area = document.createElement('section');
    area.id = 'metasVendasPaiva';
    area.className = 'meta-paiva';
    area.innerHTML = `
      <header><div><h2>${financeiro ? 'Caixa do mês' : 'Metas de vendas'}</h2></div>
        ${financeiro ? '<a class="btn btn-outline-primary btn-sm" data-meta-link>Planejar meta de vendas</a>' :
          '<label>Mês de referência <input name="mes" class="form-control" type="month" min="2000-01" max="2099-12"></label>'}
      </header>
      <p class="meta-paiva-status" role="status"></p>
      <div data-meta-resumo></div>
      ${financeiro ? '' : `
        <details><summary>Configurar meta e simulação</summary>
          <form class="meta-paiva-form">
            ${campos.map(([campo, label, escala, dica]) => `
              <label>${label}<input class="form-control" name="${campo}" type="number"
                step="${escala === 1 ? '1' : '0.01'}" ${campo === 'saldoInicial' ? '' : 'min="0"'}
                ${['percentualNoMes','conversao'].includes(campo) ? 'max="100"' : ''}>
                ${dica ? `<small>${dica}</small>` : ''}</label>`).join('')}
            <div><button class="btn btn-primary btn-sm" type="submit">Salvar meta</button></div>
          </form>
        </details>
        <div data-meta-funil></div>`}
    `;
    let mes;
    let abrirPeloLink = false;
    if (financeiro) {
      financeiro.prepend(area);
      mes = financeiro.querySelector('#dreMes');
    } else {
      area.hidden = true;
      kanban.before(area);
      const abrir = document.createElement('button');
      abrir.type = 'button';
      abrir.className = 'btn btn-outline-primary btn-sm mb-3';
      abrir.textContent = 'Metas de vendas';
      abrir.setAttribute('aria-expanded', 'false');
      abrir.setAttribute('aria-controls', area.id);
      area.before(abrir);
      abrir.addEventListener('click', () => {
        area.hidden = !area.hidden;
        abrir.setAttribute('aria-expanded', String(!area.hidden));
        if (!area.hidden) carregar();
      });
      mes = area.querySelector('[name=mes]');
      const solicitado = new URLSearchParams(location.search).get('metaMes');
      if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(solicitado || '')) {
        mes.value = solicitado;
        area.hidden = false;
        abrir.setAttribute('aria-expanded', 'true');
        abrirPeloLink = true;
      }
    }
    if (!mes.value) mes.value = hoje.slice(0,7);
    const form = area.querySelector('form');
    const status = area.querySelector('[role=status]');
    const resumo = area.querySelector('[data-meta-resumo]');
    let versao = 0;
    let gravando = false;

    function render(comercial, dre, referencia) {
      const config = comercial.configuracao || {};
      const vendas = comercial.ganhas;
      const vendido = soma(vendas);
      const falta = Math.max(0,(config.meta || 0) - vendido);
      const aReceber = dre.pendentesCaixa.filter(x => x.tipo === 'ENTRADA');
      const aPagar = dre.pendentesCaixa.filter(x => x.tipo === 'SAIDA');
      const recebido = dre.caixa.recebido;
      const pago = dre.caixa.pago;
      const variacao = recebido - pago + soma(aReceber) - soma(aPagar);
      const temSaldo = Number.isInteger(config.saldoInicial);
      const base = variacao + (config.saldoInicial ?? 0);
      const adicional = Math.round(falta * (config.percentualNoMes || 0) / 10000);
      const comMeta = base + adicional - (config.custosAdicionais || 0);
      const estado = valor => temSaldo ? (valor < 0 ? 'No vermelho' : valor > 0 ? 'No azul' : 'No zero') : 'Saldo inicial não informado';
      const diferenca = valor => `<em class="${valor < 0 ? 'meta-negativo' : 'meta-positivo'}">${dinheiro(valor)}</em>`;
      const lista = (label, itens) => `<details><summary>${label} · ${itens.length}</summary><ul>${
        itens.map(x => `<li>${escape(x.data.split('-').reverse().join('/'))} · ${escape(x.descricao)} · ${dinheiro(x.valor)}</li>`).join('') || '<li>Sem lançamentos.</li>'
      }</ul></details>`;
      const proximos = [...aReceber,...aPagar].filter(x=>x.data>=hoje).sort((a,b)=>a.data.localeCompare(b.data));
      const atrasados = [...aReceber,...aPagar].filter(x=>x.data<hoje);
      resumo.innerHTML = `
        <div class="meta-paiva-grid">${financeiro ?
          card('Recebido',dinheiro(recebido))+card('Pago',dinheiro(pago))+card('A receber',dinheiro(soma(aReceber)))+card('A pagar',dinheiro(soma(aPagar))) :
          card('Meta',config.meta ? dinheiro(config.meta) : 'A definir')+card('Vendas fechadas',dinheiro(vendido),`${new Set(vendas.map(x=>x.clienteId)).size} clientes`)+
          card('Falta vender',config.meta ? dinheiro(falta) : '—')+card('Ticket médio',vendas.length ? dinheiro(vendido/vendas.length) : '—')}</div>
        ${!financeiro && config.meta ? `<p class="meta-progresso"><progress value="${Math.min(vendido,config.meta)}" max="${config.meta}"></progress><strong>${numero.format(vendido/config.meta*100)}% da meta</strong></p>` : ''}
        <div class="meta-paiva-grid meta-projecoes">
          ${card(temSaldo ? 'Fechamento com o que já está previsto' : 'Variação prevista no mês',diferenca(base),estado(base))}
          ${card(temSaldo ? 'Fechamento se bater a meta' : 'Variação se bater a meta',config.meta ? diferenca(comMeta) : 'Defina uma meta',config.meta ? estado(comMeta) : '')}
        </div>
        ${config.meta ? `<p class="meta-paiva-nota">A simulação adiciona ${dinheiro(adicional)} de recebimentos das vendas que faltam e desconta ${dinheiro(config.custosAdicionais || 0)} em custos adicionais.${temSaldo && comMeta < 0 ? ` Faltam ${dinheiro(-comMeta)} para cobrir o déficit.` : ''}</p>` : ''}
        ${financeiro ? `<div class="meta-paiva-detalhes">${lista('Recebimentos baixados',dre.movimentosCaixa.filter(x=>x.tipo==='ENTRADA'))}
          ${lista('Pagamentos baixados',dre.movimentosCaixa.filter(x=>x.tipo==='SAIDA'))}${lista('A receber no mês',aReceber)}${lista('A pagar no mês',aPagar)}
          ${lista('Próximos vencimentos',proximos)}${lista('Atrasados do mês',atrasados)}</div>` : ''}
      `;
      if (financeiro) {
        area.querySelector('[data-meta-link]').href = 'propostas.html?metaMes=' + referencia;
        return;
      }
      for (const [campo,, escala] of campos) form.elements[campo].value = config[campo] == null ? '' : config[campo]/escala;
      const pagos = config.custoPorLead > 0 ? Math.floor(config.investimento/config.custoPorLead) : 0;
      const leads = pagos + (config.leadsOrganicos || 0);
      const estimados = leads * (config.conversao || 0) / 10000;
      const canal = comercial.canais;
      area.querySelector('[data-meta-funil]').innerHTML = `
        <h3>Conversão por origem</h3>
        <p class="meta-paiva-nota">Conversão das propostas registradas no mês. Fechadas e valor vendido usam o mês do fechamento.</p>
        <div class="table-responsive"><table class="table">
          <thead><tr><th>Origem</th><th>Propostas</th><th>Conversão</th><th>Fechadas no mês</th><th>Vendido</th></tr></thead>
          <tbody>${canal.map(x=>`<tr><th scope="row">${escape(x.canal)}</th><td>${x.propostas}</td><td>${x.propostas ? numero.format(x.convertidas/x.propostas*100)+'%' : '—'}</td><td>${x.fechadas}</td><td>${dinheiro(x.vendido)}</td></tr>`).join('') || '<tr><td colspan="5">Sem propostas no período.</td></tr>'}</tbody>
        </table></div>
        <details><summary>Simulação de leads e vendas</summary>
          <p>${numero.format(pagos)} leads pagos + ${numero.format(config.leadsOrganicos || 0)} orgânicos = ${numero.format(leads)} leads estimados.</p>
          <p>${numero.format(estimados)} vendas estimadas · ${dinheiro(Math.round(estimados*(config.ticketPlanejado || 0)))} em vendas no cenário.</p>
        </details>
        <details><summary>Propostas fechadas · ${vendas.length}</summary><ul>${vendas.map(x=>`<li>#${escape(x.numero)} · ${escape(x.titulo)} · ${dinheiro(x.valor)}</li>`).join('') || '<li>Sem fechamentos.</li>'}</ul></details>`;
    }

    async function carregar() {
      const id = ++versao;
      const referencia = mes.value;
      status.textContent = 'Carregando…';
      resumo.replaceChildren();
      const funil = area.querySelector('[data-meta-funil]');
      if (funil) funil.replaceChildren();
      if (form) for (const el of form.elements) el.disabled = true;
      try {
        const [comercial,dre] = await Promise.all([
          api('/propostas/metas-paiva/' + encodeURIComponent(referencia)),
          api('/financeiro/dre?mes=' + encodeURIComponent(referencia)),
        ]);
        if (id !== versao) return;
        render(comercial,dre,referencia);
        status.textContent = '';
        if (form) for (const el of form.elements) el.disabled = false;
      } catch (erro) {
        if (id === versao) status.textContent = erro.message;
      }
    }
    form?.addEventListener('submit',async event => {
      event.preventDefault();
      if (gravando || !form.reportValidity()) return;
      gravando = true;
      const referencia = mes.value;
      const botao = form.querySelector('button');
      botao.disabled = true;
      const dados = Object.fromEntries(campos.map(([campo,,escala]) => {
        const entrada = form.elements[campo].value;
        return [campo, campo === 'saldoInicial' && !entrada ? null : Math.round(Number(entrada)*escala)];
      }));
      try {
        await api('/propostas/metas-paiva/' + encodeURIComponent(referencia),{method:'PUT',body:JSON.stringify(dados)});
        if (referencia === mes.value) {
          await carregar();
          if (!status.textContent) status.textContent = 'Meta salva.';
        }
      } catch (erro) {
        status.textContent = erro.message;
      } finally {
        gravando = false;
        botao.disabled = false;
      }
    });
    mes.addEventListener('change', carregar);
    if (financeiro) window.addEventListener('qap-financeiro-atualizado', carregar);
    if (financeiro || abrirPeloLink) carregar();
  }
  window.addEventListener('configuracao-sistema', iniciar);
  iniciar();
})();
