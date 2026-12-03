(() => {
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  let listaFornecedores;
  function carregarFornecedores() {
    if (listaFornecedores) return;
    listaFornecedores = document.createElement("datalist");
    listaFornecedores.id = "qapFornecedoresCotados";
    document.body.append(listaFornecedores);
    fetch(API_URL + "/fornecedores", {headers: {Authorization: `Bearer ${token}`}})
      .then(res => res.ok ? res.json() : [])
      .then(dados => listaFornecedores.replaceChildren(...dados.filter(f => f.ativo).map(f => new Option(f.nome))))
      .catch(() => {});
  }
  function montarCotacoes(item, cotacoes) {
    carregarFornecedores();
    const painel = document.createElement('details');
    painel.className = 'col-12 mb-3 qap-cotacoes border rounded p-3 bg-light';
    painel.open = !cotacoes?.some(cotacao => cotacao.selecionada);
    painel.innerHTML = `
      <summary class="fw-semibold">Cotações de fornecedores <small class="qap-fornecedor-escolhido ms-2 fw-normal"></small></summary>
      <div class="qap-linhas-cotacao mt-2"></div>
      <button type="button" class="btn btn-outline-secondary btn-sm qap-adicionar-cotacao">Adicionar cotação</button>
      <button type="button" class="btn btn-outline-primary btn-sm qap-usar-menor" hidden></button> <a href="fornecedores.html" target="_blank" rel="noopener">Cadastrar fornecedor</a>`;
    const lista = painel.querySelector('.qap-linhas-cotacao');
    const adicionar = painel.querySelector('.qap-adicionar-cotacao');
    const usarMenor = painel.querySelector('.qap-usar-menor');
    const atualizar = () => {
      const menor = Array.from(lista.children).reduce((melhor, linha) => {
        const [nome, custo] = linha.querySelectorAll('input');
        const valor = custo.valueAsNumber;
        return nome.value.trim() && custo.validity.valid && valor > 0 && (!melhor || valor < melhor.valor)
          ? {linha, valor} : melhor;
      }, null);
      usarMenor.hidden = !menor;
      usarMenor.textContent = menor ? `Usar menor cotação · ${moeda.format(menor.valor)}` : '';
      usarMenor.onclick = () => {
        for (const escolha of lista.querySelectorAll('.qap-cotacao-escolhida')) {
          escolha.checked = escolha.closest('.qap-linha-cotacao') === menor.linha;
        }
        atualizar();
      };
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
        <label>Fornecedor<input type="text" class="form-control" list="qapFornecedoresCotados" maxlength="200" required></label>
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
  };
})();
