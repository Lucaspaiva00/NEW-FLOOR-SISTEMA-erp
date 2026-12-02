(()=>{
 const $=id=>document.getElementById(id),token=JSON.parse(localStorage.getItem('usuarioLogado')||'null')?.token;
 const modal=new bootstrap.Modal($('modalFornecedor'));let lista=[],pagina=1,sequencia=0,timer;
 const campos=['nome','cnpj','email','telefone','endereco','formaPagamento','condicoesPagamento','prazoPagamentoDias'];
 async function api(path,method='GET',body){const res=await fetch(API_URL+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await res.json();if(!res.ok)throw Error(d.error||'Erro na operação');return d;}
 function elemento(tag, classe, texto) {
   const el = document.createElement(tag);
   el.className = classe;
   if (texto !== undefined) el.textContent = texto;
   return el;
 }

 function cartao(fornecedor) {
   const nome = fornecedor.nome || "Fornecedor";
   const card = elemento("article", "cliente-card");
   const cabecalho = elemento("header", "cliente-header");
   const info = elemento("div", "cliente-header-info");
   info.append(elemento("h3", "", nome));
   cabecalho.append(
     elemento("div", "cliente-avatar", nome.charAt(0).toUpperCase()), info,
     elemento("span", `status-badge status-${fornecedor.ativo ? "ativo" : "inativo"}`, fornecedor.ativo ? "Ativo" : "Inativo"),
   );
   card.append(cabecalho);

   const dados = elemento("div", "cliente-body");
   const documento = $("documentoFornecedorLabel").textContent;
   for (const [rotulo, valor] of [
     [documento, fornecedor.cnpj], ["Telefone", fornecedor.telefone], ["E-mail", fornecedor.email],
     ["Endereço", fornecedor.endereco], ["Forma de pagamento", fornecedor.formaPagamento],
     ["Prazo padrão", fornecedor.prazoPagamentoDias != null ? `${fornecedor.prazoPagamentoDias} dias corridos` : ""],
     ["Condições comerciais", fornecedor.condicoesPagamento],
   ]) {
     if (!valor) continue;
     const campo = elemento("div", "cliente-item");
     campo.append(elemento("span", "", rotulo), elemento("strong", "", valor));
     dados.append(campo);
   }
   if (dados.childElementCount) card.append(dados);

   const rodape = elemento("footer", "cliente-footer");
   const editar = elemento("button", "btn-gerenciar", "Gerenciar fornecedor");
   editar.type = "button";
   editar.onclick = () => abrir(fornecedor);
   rodape.append(editar);
   card.append(rodape);
   return card;
 }

 function render() {
   const termo = $("buscaFornecedor").value.trim().toLocaleLowerCase("pt-BR");
   const filtrada = lista.filter(f => [f.nome, f.cnpj].some(v => String(v || "").toLocaleLowerCase("pt-BR").includes(termo)));
   const total = Math.max(1, Math.ceil(filtrada.length / 10));
   pagina = Math.min(pagina, total);
   const painel = $("listaFornecedores");
   painel.replaceChildren(...filtrada.slice((pagina - 1) * 10, pagina * 10).map(cartao));
   if (!filtrada.length) {
     const vazio = elemento("div", "empty-state");
     vazio.append(elemento("h3", "", termo ? "Nenhum fornecedor encontrado" : "Nenhum fornecedor cadastrado"));
     vazio.append(elemento("p", "", termo ? "Experimente outro nome ou documento." : "Use Novo fornecedor para adicionar o primeiro cadastro."));
     painel.append(vazio);
   }
   $("paginacaoFornecedor").hidden = total === 1;
   $("paginaFornecedor").textContent = `Página ${pagina} de ${total} · ${filtrada.length} fornecedores`;
   $("anteriorFornecedor").disabled = pagina === 1;
   $("proximoFornecedor").disabled = pagina === total;
 }

 async function carregar(){
   lista = await api("/fornecedores");
   const ativos = lista.filter(f => f.ativo).length;
   $("totalFornecedores").textContent = lista.length;
   $("ativosFornecedores").textContent = ativos;
   $("inativosFornecedores").textContent = lista.length - ativos;
   $("erroFornecedor").textContent = "";
   render();
 }
 function abrir(f){sequencia++;clearTimeout(timer);$('formFornecedor').reset();$('fornecedorId').value=f?.fornecedorid||'';$('tituloFornecedor').textContent=f?'Editar fornecedor':'Novo fornecedor';$('mensagem').textContent='';$('cnpjStatus').textContent='';campos.forEach(k=>$(k).value=f?.[k]??'');$('ativo').checked=f?.ativo!==false;modal.show();}
 async function cnpj(){const numero=$('cnpj').value.replace(/\D/g,''),seq=++sequencia;if(numero.length!==14){$('cnpjStatus').textContent='Informe os 14 dígitos do CNPJ.';return;}$('cnpjStatus').textContent='Consultando…';try{const d=await api('/fornecedores/consulta-cnpj/'+numero);if(seq!==sequencia||numero!==$('cnpj').value.replace(/\D/g,''))return;$('nome').value=d.razao_social||d.nome_fantasia||'';$('email').value=d.email||'';$('telefone').value=d.ddd_telefone_1||'';$('endereco').value=[d.logradouro,d.numero,d.complemento,d.bairro,d.municipio,d.uf,d.cep].filter(Boolean).join(', ');$('cnpjStatus').textContent='Dados encontrados. Confira antes de salvar.';}catch(e){if(seq===sequencia)$('cnpjStatus').textContent=e.message;}}
 $('buscarCnpj').onclick=cnpj;$('cnpj').oninput=()=>{sequencia++;clearTimeout(timer);if($('cnpj').value.replace(/\D/g,'').length===14)timer=setTimeout(cnpj,450);};$('modalFornecedor').addEventListener('hidden.bs.modal',()=>{sequencia++;clearTimeout(timer);});
 $('novoFornecedor').onclick=()=>abrir();$('buscaFornecedor').oninput=()=>{pagina=1;render();};$('anteriorFornecedor').onclick=()=>{pagina--;render();};$('proximoFornecedor').onclick=()=>{pagina++;render();};
 $('formFornecedor').onsubmit=async e=>{e.preventDefault();$('salvarFornecedor').disabled=true;try{const body=Object.fromEntries(campos.map(k=>[k,$(k).value]));body.ativo=$('ativo').checked;const id=$('fornecedorId').value;await api('/fornecedores'+(id?'/'+id:''),id?'PUT':'POST',body);await carregar();modal.hide();}catch(e){$('mensagem').textContent=e.message;}finally{$('salvarFornecedor').disabled=false;}};
 window.addEventListener('configuracao-sistema',async({detail:c})=>{if(c.perfil==='SBA' && Number(window.__empresaAtual?.empresaid)===2){$('documentoFornecedorLabel').textContent='CPF ou CNPJ';$('buscaFornecedor').placeholder='Nome, CPF ou CNPJ';}if(c.modulos?.fornecedores===false){location.replace('perfil.html');return;}try{await carregar();}catch(e){$('erroFornecedor').textContent=e.message;}});
})();

window.addEventListener("configuracao-sistema", ({detail}) => {
  if (detail.perfil !== "QAP") return;
  for (const campo of document.querySelectorAll("#formFornecedor label")) {
    campo.hidden = !campo.querySelector("#nome");
  }
  document.querySelector("#formaPagamento").closest("section").hidden = true;
});
