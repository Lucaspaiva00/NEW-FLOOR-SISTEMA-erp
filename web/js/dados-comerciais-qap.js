(() => {
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function montarCotacoes(item, cotacoes) {
    const painel = document.createElement('details');
    painel.className = 'col-12 mb-3 qap-cotacoes border rounded p-3 bg-light';
    painel.open = !cotacoes?.some(cotacao => cotacao.selecionada);
    painel.innerHTML = `
      <summary class="fw-semibold">Cotações de fornecedores <small class="qap-fornecedor-escolhido ms-2 fw-normal"></small></summary>
      <div class="qap-linhas-cotacao mt-2"></div>
      <button type="button" class="btn btn-outline-secondary btn-sm qap-adicionar-cotacao">Adicionar cotação</button>
      <small class="qap-menor-cotacao ms-2" aria-live="polite"></small>`;
    const lista = painel.querySelector('.qap-linhas-cotacao');
    const adicionar = painel.querySelector('.qap-adicionar-cotacao');
    const atualizar = () => {
      const custos = Array.from(lista.querySelectorAll('input[type=number]'))
        .map(input => input.valueAsNumber).filter(valor => valor > 0);
      painel.querySelector('.qap-menor-cotacao').textContent = custos.length
        ? `Menor custo cotado ${moeda.format(Math.min(...custos))}` : '';
      const marcada = lista.querySelector('.qap-cotacao-escolhida:checked')?.closest('.qap-linha-cotacao');
      const fornecedor = marcada?.querySelector('input[type=text]').value.trim();
      painel.querySelector('.qap-fornecedor-escolhido').textContent = fornecedor ? `Selecionado · ${fornecedor}` : 'Escolha a cotação para compra';
      for (const linha of lista.children) linha.classList.toggle('border-primary', linha === marcada);
      adicionar.disabled = lista.children.length >= 30;
      item.dispatchEvent(new Event('qap-cotacao-alterada', { bubbles: true }));
    };
    function novaLinha(dados) {
      const linha = document.createElement('div');
      linha.className = 'qap-linha-cotacao d-flex flex-wrap gap-2 align-items-end mb-2 p-2 border rounded bg-white';
      linha.innerHTML = `
        <label>Fornecedor<input type="text" class="form-control" maxlength="200" required></label>
        <label>Custo unitário<input type="number" class="form-control" min=".01" max="99999999.99" step=".01" required></label>
        <label>Prazo em dias<input type="number" class="form-control" min="0" max="3650" step="1"></label>
        <label>Disponibilidade<input type="text" class="form-control" maxlength="120" placeholder="Ex.: pronta entrega"></label>
        <label><input type="checkbox" class="qap-cotacao-escolhida"> Usar cotação</label>
        <button type="button" class="btn btn-outline-secondary btn-sm">Remover cotação</button>`;
      const [fornecedor, custo, prazo, disponibilidade, escolha] = linha.querySelectorAll('input');
      prazo.value = dados?.prazo ?? '';
      disponibilidade.value = dados?.disponibilidade ?? '';
      escolha.checked = Boolean(dados?.selecionada);
      escolha.addEventListener('input', () => {
        if (escolha.checked) for (const outra of lista.querySelectorAll('.qap-cotacao-escolhida')) {
          if (outra !== escolha) outra.checked = false;
        }
      });
      fornecedor.value = dados?.fornecedor ?? '';
      custo.value = dados?.valor ?? '';
      linha.querySelector('button').onclick = () => { linha.remove(); atualizar(); };
      lista.append(linha);
      atualizar();
      return fornecedor;
    }
    adicionar.onclick = () => novaLinha().focus();
    lista.addEventListener('input', atualizar);
    lista.addEventListener('qap-limpar-cotacoes', () => { lista.replaceChildren(); atualizar(); });
    item.querySelector('.qap-resumo-item').after(painel);
    if (Array.isArray(cotacoes)) cotacoes.forEach(novaLinha);
    atualizar();
  }

  function montarTransporte(form) {
    const frete = form.querySelector('#frete, #editarFrete');
    if (!frete) return;
    const bloco = document.createElement('fieldset');
    bloco.className = 'col-12 mt-3 qap-transporte';
    bloco.innerHTML = `<legend class="fs-6">Transportador</legend><div class="row g-2">
      <label class="col-md-5">Nome<input class="form-control" data-transporte="nome" maxlength="200"></label>
      <label class="col-md-4">Frete por conta<select class="form-control" data-transporte="fretePorConta">
        <option value="">Selecione</option><option value="CIF">Remetente (CIF)</option>
        <option value="FOB">Destinatário (FOB)</option><option>Sem frete</option>
      </select></label>
      <label class="col-md-3">Volumes<input class="form-control" type="number" min="0" max="999999" step="1" data-transporte="volumes"></label>
    </div>`;
    frete.closest('.row').append(bloco);
  }

  window.dadosComerciaisQap = {
    montarCotacoes,
    limparCotacoes(item) {
      item.querySelector('.qap-linhas-cotacao')?.dispatchEvent(new Event('qap-limpar-cotacoes'));
    },
    lerCotacoes(item) {
      const painel = item.querySelector('.qap-linhas-cotacao');
      if (!painel) return {};
      return { cotacoesQap: Array.from(painel.children, linha => {
        const [fornecedor, custo, prazo, disponibilidade, escolha] = linha.querySelectorAll('input');
        return { fornecedor: fornecedor.value.trim(), valor: custo.valueAsNumber,
          prazo: prazo.value, disponibilidade: disponibilidade.value.trim(), selecionada: escolha.checked };
      }) };
    },
    lerTransporte(form) {
      const campos = form.querySelectorAll('[data-transporte]');
      return campos.length ? { transportadorQap: Object.fromEntries(
        Array.from(campos, campo => [campo.dataset.transporte, campo.value]),
      ) } : {};
    },
    preencherTransporte(form, dados) {
      for (const campo of form.querySelectorAll('[data-transporte]')) {
        campo.value = dados?.[campo.dataset.transporte] ?? '';
      }
    },
  };
  window.addEventListener('configuracao-sistema', ({ detail }) => {
    if (detail.perfil !== 'QAP' || document.querySelector('.qap-transporte')) return;
    for (const id of ['formNovaProposta', 'formEditarProposta']) {
      const form = document.getElementById(id);
      if (form) montarTransporte(form);
    }
  });
})();
