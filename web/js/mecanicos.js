(() => {
  const form = document.getElementById('formMecanico');
  const lista = document.getElementById('listaMecanicos');
  const status = document.getElementById('statusMecanicos');
  const usuario = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
  const admin = ['ADMIN', 'SUPER_ADMIN'].includes(usuario?.role ?? usuario?.usuario?.role);
  let editando;

  async function api(path = '', options = {}) {
    const response = await fetch(`${API_URL}/mecanicos${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${usuario?.token}`, 'Content-Type': 'application/json' },
    });
    if (response.status === 204) return;
    const body = await response.json();
    if (!response.ok) throw Error(body.error);
    return body;
  }

  const modal = new bootstrap.Modal(document.getElementById('modalMecanico'));
  const busca = document.getElementById('buscarMecanico');
  let mecanicos = [];

  function abrir(mecanico) {
    form.reset();
    editando = mecanico?.id;
    document.getElementById('erroMecanico').textContent = '';
    document.getElementById('tituloMecanico').textContent = editando ? 'Editar mecânico' : 'Novo mecânico';
    if (mecanico) {
      form.elements.nome.value = mecanico.nome;
      form.elements.comissao.value = mecanico.comissao;
    }
    modal.show();
  }

  function renderizar() {
    const termo = busca.value.trim().toLocaleLowerCase('pt-BR');
    const filtrados = mecanicos.filter(m => m.nome.toLocaleLowerCase('pt-BR').includes(termo));
    lista.replaceChildren();
    for (const mecanico of filtrados) {
      const card = document.createElement('article');
      card.className = 'cliente-card';
      card.innerHTML = '<header class="cliente-header"><div class="cliente-avatar"></div><div class="cliente-header-info"><h3></h3></div></header><div class="cliente-body"><div class="cliente-item"><span>Comissão</span><strong></strong></div></div>';
      card.querySelector('.cliente-avatar').textContent = mecanico.nome.charAt(0).toUpperCase();
      card.querySelector('h3').textContent = mecanico.nome;
      card.querySelector('strong').textContent = `${Number(mecanico.comissao).toLocaleString('pt-BR')}%`;
      if (admin) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn-gerenciar';
        botao.textContent = 'Gerenciar mecânico';
        botao.onclick = () => abrir(mecanico);
        card.append(botao);
      }
      lista.append(card);
    }
    if (!filtrados.length) {
      const vazio = document.createElement('div');
      vazio.className = 'empty-state';
      vazio.textContent = termo ? 'Nenhum mecânico encontrado.' : 'Nenhum mecânico cadastrado.';
      lista.append(vazio);
    }
  }

  async function carregar() {
    mecanicos = await api();
    document.getElementById('totalMecanicos').textContent = mecanicos.length;
    renderizar();
  }

  const novo = document.getElementById('novoMecanico');
  novo.hidden = !admin;
  novo.onclick = () => abrir();
  busca.oninput = renderizar;
  form.onsubmit = async event => {
    event.preventDefault();
    if (!admin) return;
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    try {
      await api(editando ? `/${editando}` : '', {
        method: editando ? 'PUT' : 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      modal.hide();
      await carregar();
      status.textContent = 'Mecânico salvo.';
    } catch (error) {
      document.getElementById('erroMecanico').textContent = error.message;
    } finally {
      if (submit) submit.disabled = false;
    }
  };
  carregar().catch(error => { status.textContent = error.message; });
})();
