function lerExtratoOfx(conteudo) {
  const campo = (bloco, nome) => new RegExp('<' + nome + '>\\s*([^<\\r\\n]*)', 'i').exec(bloco)?.[1].trim() || '';
  const contas = [...conteudo.matchAll(/<(?:BANK|CC)ACCTFROM>/gi)];
  if (contas.length !== 1 || !/<BANKACCTFROM>/i.test(conteudo)) {
    throw new Error('Escolha um OFX de uma única conta bancária.');
  }
  const moeda = campo(conteudo, 'CURDEF');
  if (moeda && moeda.toUpperCase() !== 'BRL') throw new Error('Escolha um extrato em reais.');
  const blocos = [...conteudo.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)];
  if (!blocos.length || blocos.length > 1000) throw new Error('O extrato deve ter de 1 a 1.000 movimentos.');
  const movimentos = blocos.map(([, bloco]) => {
    const data = campo(bloco, 'DTPOSTED').slice(0, 8);
    const dataIso = data.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    const valor = campo(bloco, 'TRNAMT').replace(',', '.');
    const valorCentavos = Math.round(Number(valor) * 100);
    const fitId = campo(bloco, 'FITID');
    if (!/^\d{8}$/.test(data) || !/^[+-]?\d+(?:\.\d{1,2})?$/.test(valor)
      || !Number.isSafeInteger(valorCentavos) || !valorCentavos || !fitId || fitId.length > 255) {
      throw new Error('O OFX tem movimento com data, valor ou identificador inválido.');
    }
    return {
      data: dataIso, valorCentavos, fitId,
      descricao: (campo(bloco, 'MEMO') || campo(bloco, 'NAME') || 'Movimento bancário').slice(0, 300),
    };
  });
  return { movimentos, conta: campo(conteudo, 'ACCTID') };
}

function iniciarConciliacaoPaiva(painel) {
  const $ = id => painel.querySelector('#' + id);
  const nav = $('paivaFinanceiroNav');
  const conciliacao = $('paivaConciliacao');
  const seletor = $('concConta');
  const mes = $('concMes');
  const mensagem = $('concMensagem');
  const linhas = $('concLinhas');
  const formImportar = $('concImportar');
  const dinheiro = centavos => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const formatarData = data => data.split('-').reverse().join('/');
  const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let contas;
  let carregamento = 0;
  let gravando = false;

  async function api(path, metodo = 'GET', dados) {
    const token = JSON.parse(localStorage.getItem('usuarioLogado') || 'null')?.token;
    const resposta = await fetch(API_URL + '/financeiro/' + path, {
      method: metodo, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(dados ? { body: JSON.stringify(dados) } : {}),
    });
    if (resposta.status === 204) return;
    const corpo = await resposta.json().catch(() => null);
    if (!resposta.ok) throw new Error(corpo?.error || 'Não foi possível acessar a conciliação.');
    return corpo;
  }

  async function carregar() {
    const pedido = ++carregamento;
    mensagem.textContent = 'Carregando conciliação…';
    linhas.replaceChildren();
    $('concResumo').textContent = '';
    $('concErpLista').replaceChildren();
    try {
      if (!contas) {
        contas = (await api('contas')).filter(conta => conta.tipo === 'BANCO');
        if (pedido !== carregamento) return;
        const contaSelecionada = seletor.value;
        seletor.innerHTML = contas.map(conta => `<option value="${Number(conta.contafinanceiraid)}">${escapar(conta.nome)}</option>`).join('');
        if (contas.some(conta => String(conta.contafinanceiraid) === contaSelecionada)) seletor.value = contaSelecionada;
      }
      formImportar.querySelector('button').disabled = !seletor.value;
      if (!seletor.value || !mes.value) {
        mensagem.textContent = seletor.value ? 'Selecione um mês.' : 'Cadastre uma conta do tipo Banco na seção Contas financeiras.';
        return;
      }
      const dados = await api(`conciliacao/${seletor.value}?mes=${encodeURIComponent(mes.value)}`);
      if (pedido !== carregamento) return;
      const pendentes = dados.extrato.filter(linha => !linha.pagamentoId).length;
      $('concResumo').textContent = `${dados.extrato.length - pendentes} conciliados · ${pendentes} pendentes no extrato · ${dados.movimentos.length} sem conciliação no ERP`;
      $('concErpLista').innerHTML = dados.movimentos.length ? dados.movimentos.map(item =>
        `<li>${formatarData(item.data)} · ${escapar(item.descricao)} · ${item.evento === 'ESTORNO' ? 'Estorno · ' : ''}${dinheiro(item.valor)}</li>`).join('')
        : '<li>Nenhum movimento pendente no ERP neste mês.</li>';
      linhas.innerHTML = dados.extrato.length ? dados.extrato.map(linha => {
        const id = Number(linha.movimentosextratoid);
        const candidatos = dados.movimentos.filter(item => item.valor === linha.valorCentavos)
          .sort((a, b) => Number(b.data === linha.data) - Number(a.data === linha.data));
        const opcoes = candidatos.map(item => `<option value="${Number(item.pagamentoId)}:${item.evento}">
          ${formatarData(item.data)} · ${item.evento === 'ESTORNO' ? 'Estorno · ' : ''}${escapar(item.descricao)}</option>`).join('');
        return `<tr><td>${formatarData(linha.data)}</td><td>${escapar(linha.descricao)}</td>
          <td>${dinheiro(linha.valorCentavos)}</td><td>${linha.pagamentoId
            ? `<span class="fin-status pago">Conciliado</span> <span>${escapar(linha.lancamentoConciliado || "")}</span> <button type="button" class="btn btn-light btn-sm" data-desconciliar="${id}">Desfazer</button>`
            : opcoes ? `<form data-conciliar="${id}"><select class="form-select form-select-sm" aria-label="Movimento correspondente" required>
                <option value="">Selecionar movimento</option>${opcoes}</select><button class="btn btn-primary btn-sm">Confirmar</button></form>`
            : 'Sem baixa de mesmo valor neste mês'}</td></tr>`;
      }).join('') : '<tr><td colspan="4">Nenhum extrato importado para este mês.</td></tr>';
      mensagem.textContent = '';
    } catch (erro) {
      if (pedido === carregamento) mensagem.textContent = erro.message;
    }
  }

  async function gravar(acao) {
    if (gravando) return;
    gravando = true;
    seletor.disabled = mes.disabled = true;
    try {
      const retorno = await acao();
      await carregar();
      if (retorno && !mensagem.textContent) mensagem.textContent = retorno;
    } catch (erro) {
      mensagem.textContent = erro.message;
    } finally {
      gravando = false;
      seletor.disabled = mes.disabled = false;
    }
  }

  formImportar.addEventListener('submit', evento => {
    evento.preventDefault();
    const arquivo = $('concArquivo').files[0];
    if (!arquivo || !seletor.value) return;
    gravar(async () => {
      if (arquivo.size > 1500000) throw new Error('Escolha um OFX de até 1,5 MB.');
      const bytes = await arquivo.arrayBuffer();
      let conteudo = new TextDecoder().decode(bytes);
      if (conteudo.includes('\uFFFD')) conteudo = new TextDecoder('windows-1252').decode(bytes);
      const { movimentos, conta } = lerExtratoOfx(conteudo);
      const digitos = texto => String(texto || '').replace(/\D/g, '').replace(/^0+/, '');
      const cadastro = digitos(contas.find(item => String(item.contafinanceiraid) === seletor.value)?.conta);
      if (cadastro && digitos(conta) && cadastro !== digitos(conta)) {
        throw new Error('A conta do OFX não confere com a conta selecionada no ERP.');
      }
      const resultado = await api('conciliacao/' + seletor.value, 'POST', { movimentos });
      mes.value = movimentos.map(movimento => movimento.data).sort().at(-1).slice(0, 7);
      formImportar.reset();
      return `${resultado.importados} importados · ${resultado.repetidos} já constavam no extrato.`;
    });
  });

  linhas.addEventListener('submit', evento => {
    const form = evento.target.closest('[data-conciliar]');
    if (!form) return;
    evento.preventDefault();
    const [pagamentoId, tipo] = form.querySelector('select').value.split(':');
    gravar(() => api(`conciliacao/${seletor.value}/${form.dataset.conciliar}`, 'PATCH',
      { pagamentoId: Number(pagamentoId), evento: tipo }));
  });
  linhas.addEventListener('click', evento => {
    const botao = evento.target.closest('[data-desconciliar]');
    if (botao) gravar(() => api(`conciliacao/${seletor.value}/${botao.dataset.desconciliar}`, 'DELETE'));
  });
  window.addEventListener('qap-financeiro-atualizado', () => {
    contas = undefined;
    if (!conciliacao.hidden && !gravando) carregar();
  });
  seletor.addEventListener('change', carregar);
  mes.addEventListener('change', carregar);
  mes.value = $('dreMes').value;
  nav.hidden = false;
  painel.dataset.areaFin = 'resultado';
  nav.addEventListener('click', evento => {
    const botao = evento.target.closest('[data-area-fin]');
    if (!botao) return;
    const area = botao.dataset.areaFin;
    painel.dataset.areaFin = area;
    $('paivaDre').hidden = area !== 'resultado';
    conciliacao.hidden = area !== 'conciliacao';
    nav.querySelectorAll('button').forEach(item => {
      item.classList.toggle('active', item === botao);
      item.setAttribute('aria-pressed', String(item === botao));
    });
    if (area === 'conciliacao') carregar();
    if (area === 'SAIDA' || area === 'ENTRADA') {
      const titulo = area === 'SAIDA' ? 'Contas a pagar' : 'Contas a receber';
      painel.querySelector('.lancamentos-head h2').textContent = titulo;
      $('filtroStatus').value = area === 'SAIDA' ? '' : 'ABERTO';
      $('filtroVencimento').value = '';
      $('buscaFinanceiro').value = '';
      $('tabsFinanceiro').querySelector(`[data-tipo="${area}"]`).click();
    }
  });
}
