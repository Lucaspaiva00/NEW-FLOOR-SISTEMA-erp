(() => {
  const blocos = new Map();
  let lista;
  function preparar(id) {
    const bloco = document.getElementById(id);
    bloco.hidden = false;
    bloco.innerHTML = `
      <label class="d-flex gap-2 align-items-center">
        <input type="checkbox"> Mecânico intermediário
      </label>
      <div class="mt-2" hidden>
        <label class="d-block mb-2">Mecânico
          <select class="form-control premium-input-light"><option value="">Selecione um mecânico</option></select>
        </label>
        <label class="d-block">Comissão (%)
          <input class="form-control premium-input-light" type="number" min="0" max="99.99" step=".01">
        </label>
      </div>
      <small role="status"></small>`;
    const flag = bloco.querySelector('[type=checkbox]');
    const campos = bloco.querySelector('div');
    const select = bloco.querySelector('select');
    const comissao = bloco.querySelector('[type=number]');
    const papel = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
    comissao.readOnly = !['ADMIN', 'SUPER_ADMIN'].includes(papel?.usuario?.role || papel?.role);
    const status = bloco.querySelector('[role=status]');
    const estado = { flag, select, comissao, status, sincronizar: () => {
      campos.hidden = !flag.checked;
      select.required = comissao.required = flag.checked;
    }};
    blocos.set(id, estado);
    const recalcular = () => bloco.dispatchEvent(new Event('qap-comissao-alterada', { bubbles: true }));
    comissao.addEventListener('input', recalcular);
    flag.addEventListener('change', () => {
      estado.sincronizar();
      if (flag.checked) carregar(estado);
      recalcular();
    });
    select.addEventListener('change', () => {
      comissao.value = select.selectedOptions[0]?.dataset.comissao ?? '';
      recalcular();
    });
  }

  async function carregar(estado) {
    try {
      if (!lista) {
        const usuario = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
        lista = fetch(`${API_URL}/mecanicos`, {
          headers: { Authorization: `Bearer ${usuario?.token}` },
        }).then(response => {
          if (!response.ok) throw Error('Não foi possível carregar os mecânicos.');
          return response.json();
        }).catch(error => { lista = null; throw error; });
      }
      const mecanicos = await lista;
      const selecionado = estado.select.value;
      for (const mecanico of mecanicos) {
        let option = Array.from(estado.select.options).find(item => item.value === String(mecanico.id));
        if (!option) {
          option = new Option(mecanico.nome, mecanico.id);
          estado.select.add(option);
        }
        option.dataset.comissao = mecanico.comissao;
      }
      estado.select.value = selecionado;
      estado.status.textContent = mecanicos.length ? '' : 'Cadastre um mecânico no menu Mecânicos.';
    } catch (error) {
      estado.status.textContent = error.message;
    }
  }

  window.intermediacaoQap = {
    preencher(id, dados) {
      const estado = blocos.get(id);
      if (!estado) return;
      estado.flag.checked = Boolean(dados);
      if (dados && !Array.from(estado.select.options).some(option => option.value === String(dados.id))) {
        estado.select.add(new Option(dados.nome, dados.id));
      }
      estado.select.value = dados?.id ?? '';
      estado.comissao.value = dados?.comissao ?? '';
      estado.status.textContent = '';
      estado.sincronizar();
      if (dados) carregar(estado);
    },
    body(id) {
      const estado = blocos.get(id);
      if (!estado) return {};
      return { intermediacaoMecanico: estado.flag.checked
        ? { id: Number(estado.select.value), comissao: estado.comissao.valueAsNumber }
        : null };
    },
  };
  window.addEventListener('configuracao-sistema', ({ detail }) => {
    if (detail.perfil !== 'QAP' || blocos.size) return;
    const pendente = document.querySelector('#status option[value="PENDENTE"]');
    if (pendente) pendente.defaultSelected = pendente.selected = true;
    preparar('qapNovaIntermediacao');
    preparar('qapEditarIntermediacao');
  });
})();
