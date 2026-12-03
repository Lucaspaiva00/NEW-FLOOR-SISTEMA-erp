async function apiAutorizacaoDescontoQap(id = "", metodo = "GET", dados) {
  const res = await fetch(`${API_URL}/propostas/qap/descontos${id ? "/" + id : ""}`, {
    method: metodo,
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
    body: dados ? JSON.stringify(dados) : undefined,
  });
  const resposta = await res.json().catch(() => null);
  if (!res.ok) throw Error(resposta?.error || "Não foi possível concluir a autorização.");
  return resposta;
}

function prepararSolicitacaoDescontoQap(proposta) {
  const pedido = proposta.solicitacaoDescontoQap;
  const status = document.getElementById("qapStatusDesconto");
  const pedir = document.getElementById("qapPedirDesconto");
  const etapaAberta = ["PENDENTE", "RASCUNHO", "APROVADA_FINANCEIRO"].includes(proposta.status);
  const papel = usuarioLogado?.usuario?.role || usuarioLogado?.role;
  status.textContent = pedido
    ? `Desconto de ${pedido.percentual}% · ${{PENDENTE: "aguardando análise", APROVADA: "autorizado", REJEITADA: "recusado"}[pedido.status] || ""}${pedido.decididoPor ? " por " + pedido.decididoPor : ""}`
    : "Limite do vendedor: 3% sobre os produtos.";
  pedir.hidden = !etapaAberta || pedido?.status === "PENDENTE" || !["VENDEDOR", "ADMIN", "SUPER_ADMIN"].includes(papel);
  pedir.onclick = async () => {
    const form = document.createElement("div");
    form.className = "text-start";
    form.innerHTML = `<p class="small">O percentual solicitado considera os produtos do orçamento salvo, sem o frete e incluindo descontos nos itens.</p>
      <label class="d-block mb-2">Desconto desejado (%)<input type="number" min="3.01" max="99.99" step=".01" value="4" class="form-control"></label>
      <label class="d-block">Justificativa<textarea class="form-control" maxlength="500" rows="3"></textarea></label>`;
    const percentual = form.querySelector("input");
    const valorSimulado = Number(document.getElementById("qapSimulacaoDescontoEditar")?.dataset.valorPedido || 0);
    if (valorSimulado > 0) {
      percentual.parentElement.firstChild.textContent = "Desconto combinado desejado (R$)";
      percentual.min = ".01";
      percentual.removeAttribute("max");
      percentual.value = valorSimulado.toFixed(2);
    }
    const justificativa = form.querySelector("textarea");
    justificativa.value = document.getElementById("qapJustificativaEditar")?.value || "";
    const resultado = await Swal.fire({
      title: "Pedir autorização de desconto", html: form, showCancelButton: true,
      confirmButtonText: "Enviar para administradores", cancelButtonText: "Cancelar", showLoaderOnConfirm: true,
      preConfirm: async () => {
        if (!percentual.checkValidity() || !percentual.value || !justificativa.value.trim()) {
          Swal.showValidationMessage("Preencha o percentual acima de 3% e a justificativa.");
          return false;
        }
        try {
          return await apiAutorizacaoDescontoQap(proposta.propostaid, "POST", {
            ...(valorSimulado > 0 ? { descontoAcumulado: percentual.valueAsNumber } : { percentual: percentual.valueAsNumber }),
            justificativa: justificativa.value.trim(),
          });
        } catch (erro) { Swal.showValidationMessage(erro.message); return false; }
      },
    });
    if (!resultado.isConfirmed) return;
    proposta.solicitacaoDescontoQap = resultado.value;
    prepararSolicitacaoDescontoQap(proposta);
    toastSucesso("Pedido enviado para os administradores da QAP.");
    await carregarPropostas();
    document.dispatchEvent(new Event("qap-fila-descontos"));
  };
}

function montarFilaDescontosQap(barra) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "btn btn-outline-secondary btn-sm";
  botao.id = "qapFilaDescontos";
  async function atualizar() {
    try {
      const fila = await apiAutorizacaoDescontoQap();
      botao.textContent = fila.length ? `Autorizações de desconto (${fila.length})` : "Autorizações de desconto";
      return fila;
    } catch (erro) {
      botao.textContent = "Autorizações de desconto";
      throw erro;
    }
  }
  atualizar().catch(() => {});
  document.addEventListener("qap-fila-descontos", () => atualizar().catch(() => {}));
  window.addEventListener("focus", () => atualizar().catch(() => {}));
  botao.onclick = async () => {
    try {
      const fila = await atualizar();
      const lista = document.createElement("div");
      lista.className = "text-start d-grid gap-2";
      if (!fila.length) lista.textContent = "Nenhum pedido aguardando análise.";
      for (const orcamento of fila) {
        const pedido = orcamento.solicitacaoDescontoQap;
        const card = document.createElement("section");
        card.className = "border rounded p-3";
        card.innerHTML = '<strong></strong><p class="small mb-1"></p><p class="mb-2"></p><div class="d-flex gap-2"></div>';
        card.querySelector("strong").textContent = `Orçamento #${orcamento.numero} · ${orcamento.titulo}`;
        card.querySelector("p").textContent = `${pedido.solicitante} solicitou ${pedido.percentual}% (${moeda(pedido.descontoAcumulado)})`;
        card.querySelectorAll("p")[1].textContent = pedido.justificativa;
        for (const [aprovar, texto, classe] of [[true, "Autorizar", "btn-primary"], [false, "Recusar", "btn-outline-secondary"]]) {
          const acao = document.createElement("button");
          acao.type = "button";
          acao.className = `btn ${classe} btn-sm`;
          acao.textContent = texto;
          acao.onclick = async () => {
            card.querySelectorAll("button").forEach(b => { b.disabled = true; });
            try {
              await apiAutorizacaoDescontoQap(orcamento.propostaid, "PATCH", {aprovar, criadoEm: pedido.criadoEm});
              card.replaceChildren(document.createTextNode(aprovar ? "Autorizado e aplicado ao orçamento." : "Pedido recusado."));
              document.dispatchEvent(new Event("qap-fila-descontos"));
              await carregarPropostas();
            } catch (erro) {
              card.querySelectorAll("button").forEach(b => { b.disabled = false; });
              const aviso = card.querySelector("[role=status]") || document.createElement("p");
              aviso.setAttribute("role", "status");
              aviso.textContent = erro.message;
              card.append(aviso);
            }
          };
          card.querySelector("div").append(acao);
        }
        lista.append(card);
      }
      await Swal.fire({title: "Autorizações de desconto", html: lista, confirmButtonText: "Fechar", width: 680});
    } catch (erro) { toastErro(erro.message); }
  };
  barra.append(botao);
}
