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

  async function carregar() {
    const mecanicos = await api();
    form.hidden = !admin;
    lista.replaceChildren();
    for (const mecanico of mecanicos) {
      const linha = lista.insertRow();
      for (const valor of [mecanico.nome, mecanico.cnpj, `${Number(mecanico.comissao).toLocaleString('pt-BR')}%`]) {
        linha.insertCell().textContent = valor;
      }
      const acoes = linha.insertCell();
      if (admin) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn btn-outline-secondary btn-sm';
        botao.textContent = 'Editar';
        botao.onclick = () => {
          editando = mecanico.id;
          for (const campo of ['nome', 'cnpj', 'comissao']) form.elements[campo].value = mecanico[campo];
          form.elements.nome.focus();
        };
        acoes.append(botao);
      }
    }
    status.textContent = mecanicos.length ? '' : 'Nenhum mecânico cadastrado.';
  }

  form.onreset = () => { editando = undefined; };
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    try {
      await api(editando ? `/${editando}` : '', {
        method: editando ? 'PUT' : 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      await carregar();
      status.textContent = 'Mecânico salvo.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      if (submit) submit.disabled = false;
    }
  };
  carregar().catch(error => { status.textContent = error.message; });
})();
