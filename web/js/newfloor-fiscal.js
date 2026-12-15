(() => {
 const user=JSON.parse(localStorage.getItem("usuarioLogado")||"null");
 const tokenNewFloor=user?.token;
 if(!tokenNewFloor || !document.getElementById("formNotaFiscal"))return;
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function organizarNotaEmAbas(){
  const modal=$("modalNotaFiscal");
  const form=$("formNotaFiscal");
  const documento=$("nfTipo").closest(".row");
  const tomador=$("nfDestNome").closest(".row");
  const itens=$("listaItensFiscal");
  const totais=$("nfValorTotal").closest(".row");
  const adicionais=$("nfInformacoesAdicionais");
  const barra=document.createElement("div");
  barra.className="nav nav-pills gap-2 mb-4 flex-wrap";
  barra.setAttribute("role","tablist");
  barra.setAttribute("aria-label","Preenchimento da nota fiscal");
  documento.parentElement.prepend(barra);

  const cliente=$("nfCliente").parentElement;
  const linhaCliente=document.createElement("div");
  linhaCliente.className="row mb-3";
  linhaCliente.append(cliente);
  const cadastro=document.createElement("details");
  cadastro.className="border rounded p-3";
  const resumo=document.createElement("summary");
  resumo.className="fw-semibold mb-2";
  resumo.textContent="Conferir dados do tomador";
  cadastro.append(resumo,tomador);

  const abas=[
   ["documento","Documento",[$("avisoRevisaoFiscal"),documento.parentElement.querySelector(".fiscal-import-box"),documento.previousElementSibling,documento]],
   ["tomador","Tomador",[linhaCliente,cadastro]],
   ["servicos","Serviços e valores",[itens.previousElementSibling,itens,totais.previousElementSibling,totais]],
   ["tributacao","Tributação e classificação",[$("blocoNfse")]],
   ["nfe","Configuração NF-e",[$("blocoNfe")]],
   ["adicionais","Informações adicionais",[...documento.parentElement.children].filter(el=>
    el.classList.contains("fiscal-section-title")&&el.textContent.trim()==="Informações adicionais"
   ).flatMap(el=>{const nodes=[];for(let atual=el;atual;atual=atual.nextElementSibling)nodes.push(atual);return nodes;})],
  ];
  // Resolve os limites das seções antes de mover os elementos do formulário.
  const tituloTomador=[...documento.parentElement.children].find(el=>el.classList.contains("fiscal-section-title")&&el.textContent.trim()==="Destinatário / tomador");
  tituloTomador?.remove();
  const paineis=abas.map(([chave,nome,elementos])=>{
   const botao=document.createElement("button");
   botao.id="nf-aba-"+chave;
   botao.type="button";
   botao.className="nav-link";
   botao.textContent=nome;
   botao.setAttribute("role","tab");
   const painel=document.createElement("section");
   painel.id="nf-painel-"+chave;
   painel.setAttribute("role","tabpanel");
   painel.setAttribute("aria-labelledby",botao.id);
   botao.setAttribute("aria-controls",painel.id);
   painel.append(...elementos.filter(Boolean));
   barra.append(botao);
   barra.parentElement.append(painel);
   return {chave,botao,painel};
  });
  function selecionar(aba,focar=false){
   for(const {botao,painel} of paineis){
    const ativo=botao===aba.botao;
    botao.classList.toggle("active",ativo);
    botao.setAttribute("aria-selected",String(ativo));
    botao.tabIndex=ativo?0:-1;
    painel.hidden=!ativo;
   }
   if(focar)aba.botao.focus();
  }
  function sincronizarTipo(){
   const servico=$("nfTipo").value==="NFSE";
   for(const aba of paineis){
    if(aba.chave==="nfe")aba.botao.hidden=servico;
    if(aba.chave==="tributacao")aba.botao.hidden=!servico;
    if(aba.botao.hidden&&!aba.painel.hidden)selecionar(paineis[0]);
   }
  }
  for(const aba of paineis)aba.botao.addEventListener("click",()=>selecionar(aba));
  barra.addEventListener("keydown",event=>{
   if(!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return;
   const visiveis=paineis.filter(aba=>!aba.botao.hidden);
   const indice=visiveis.findIndex(aba=>aba.botao===event.target);
   if(indice<0)return;
   event.preventDefault();
   const deslocamento=event.key==="ArrowLeft"?-1:1;
   const proximo=event.key==="Home"?0:event.key==="End"?visiveis.length-1:(indice+deslocamento+visiveis.length)%visiveis.length;
   selecionar(visiveis[proximo],true);
  });
  form.addEventListener("invalid",event=>{
   const aba=paineis.find(({painel})=>painel.contains(event.target));
   if(aba&&!aba.botao.hidden&&aba.painel.hidden)selecionar(aba);
   if(cadastro.contains(event.target))cadastro.open=true;
  },true);
  $("nfTipo").addEventListener("change",sincronizarTipo);
  modal.addEventListener("shown.bs.modal",()=>{
   cadastro.open=false;
   selecionar(paineis[0]);
   sincronizarTipo();
  });
  selecionar(paineis[0]);
  sincronizarTipo();

 }
 async function iniciar(){
  const resp=await fetch(API_URL+"/empresas/me",{headers:{Authorization:"Bearer "+tokenNewFloor}});
  if(!resp.ok)return;
  const tenant=await resp.json();
  if(Number(tenant.empresaid)!==1||tenant.slug!=="new-floor")return;
  window.__newFloorFiscal=true;
  window.dispatchEvent(new Event("newfloor-cadastro-certificado"));
  const email=$("nfDestEmail");
  if(email && !$("nfDestEmailAdicional")){
   const div=document.createElement("div");
   div.className="col-md-3";
   div.innerHTML='<label for="nfDestEmailAdicional">E-mail adicional (opcional)</label>'+
    '<input id="nfDestEmailAdicional" type="email" class="form-control" maxlength="254" placeholder="copia@empresa.com.br">'+
    '<div id="nfOpcoesPortalNacional" class="row g-3 mt-1">'+
    '<label class="col-12 col-sm-4">Total aproximado dos tributos<select id="nfModoTotalTributos" class="form-select"><option value="">Percentuais informados acima</option><option value="0">Dispensado de informar</option></select></label>'+
    '<label class="col-12 col-sm-4">Indicador de operação IBS/CBS<input id="nfIbsOperacao" class="form-control" maxlength="6" inputmode="numeric"></label>'+
    '</div>'+
    '<small class="text-muted">Cópia do documento autorizado para outro destinatário.</small>';
   email.closest(".col-md-3")?.after(div);
  }
  const principal=$("nfDestNome");
  if(principal){
   principal.closest("div")?.querySelector("label")?.replaceChildren(document.createTextNode("Razão social do cliente *"));
  }
  const obs=$("nfInformacoesAdicionais");
  if(obs){
   obs.setAttribute("placeholder","Observações da nota fiscal (informações adicionais da operação).");
   const label=document.createElement("label");
   label.htmlFor="nfInformacoesAdicionais";
   label.textContent="Observações da nota fiscal";
   label.className="form-label fw-semibold";
   obs.before(label);
   const note=document.createElement("small");
   note.className="d-block text-muted mt-1";
   note.textContent="A descrição fiscal obrigatória dos itens permanece nos serviços/produtos. Use este campo para observações gerais.";
   obs.after(note);
  }
  // O campo legado de informação por item não deve competir com observações gerais.
  const lista=$("listaItensFiscal");
  const esconderInformacoes=()=>{
   lista?.querySelectorAll('[data-field="informacoesAdicionais"]').forEach(input=>{
    // Não descartar valores legados existentes: preservá-los no item.
    const container=input.closest(".col-12");
    if(container)container.hidden=true;
   });
  };
  const observer=new MutationObserver(esconderInformacoes);
  if(lista){observer.observe(lista,{childList:true,subtree:true});esconderInformacoes();}
  // Campos da NFS-e Nacional exclusivos da New Floor. Preenchidos
  // conscientemente pelo usuário/contabilidade, nunca presumidos.
  const nfseBloco=$("blocoNfse");
  let portalNacional=false;
  document.addEventListener("fiscal-portal-nacional",event=>{portalNacional=event.detail;if($("nfTributosNewFloor"))$("nfTributosNewFloor").open=!portalNacional;});
  if(nfseBloco && !$("nfTributosNewFloor")){
   const painel=document.createElement("details");
   painel.id="nfTributosNewFloor";
   painel.className="border rounded p-3 mt-3";
   painel.innerHTML='<summary class="fw-semibold">Tributação e classificação do serviço</summary>'+
    '<p class="small text-muted">Preencha conforme a orientação contábil. Campos em branco não geram percentuais ou CST fictícios. Os campos aplicáveis são enviados com a nota.</p>'+
    '<div class="row g-3">'+
    '<label class="col-12 col-sm-3">Situação tributária PIS/COFINS<input id="nfTribPis" class="form-control" maxlength="2" placeholder="CST"></label>'+
    '<label class="col-12 col-sm-3">Total tributos federais (%)<input id="nfTribFederal" type="number" min="0" max="100" step="0.01" class="form-control" placeholder="Conforme contabilidade"></label>'+
    '<label class="col-12 col-sm-3">Total tributos estaduais (%)<input id="nfTribEstadual" type="number" min="0" max="100" step="0.01" class="form-control"></label>'+
    '<label class="col-12 col-sm-3">Total tributos municipais (%)<input id="nfTribMunicipal" type="number" min="0" max="100" step="0.01" class="form-control"></label></div>'+
    '<div class="row g-3 mt-1">'+
    '<label class="col-12 col-sm-4">CST IBS/CBS (3 dígitos)<input id="nfIbsCst" class="form-control" maxlength="3" inputmode="numeric" placeholder="Confirmar com contador"></label>'+
    '<label class="col-12 col-sm-4">Classificação IBS/CBS (6 dígitos)<input id="nfIbsClasse" class="form-control" maxlength="6" inputmode="numeric" placeholder="Confirmar com contador"></label>'+
    '<label class="col-12 col-sm-4">Código NBS do serviço<input id="nfCodigoNbs" class="form-control" maxlength="16" placeholder="Conforme classificação"></label>'+
    '</div>'+
    '<small class="text-muted d-block mt-2">Os códigos IBS/CBS não podem ser deduzidos do CNAE. A classificação e apuração do Simples devem ser confirmadas pela contabilidade. Para federais e ISS dentro do Simples, IBS/CBS não são exigidos nas competências de 2026.</small>';
   nfseBloco.append(painel);
  }
  // Dados da obra pertencem à operação, nunca aos padrões da empresa.
  const camposObra=[
   ["nfObraCep","cep_obra","CEP",9],
   ["nfObraRua","logradouro_obra","Rua / avenida",255],
   ["nfObraNumero","numero_obra","Número",60],
   ["nfObraBairro","bairro_obra","Bairro",60],
   ["nfObraComplemento","complemento_obra","Complemento (opcional)",156]
  ];
  if(nfseBloco){
   const painel=document.createElement("section");
   painel.id="nfObraNewFloor";painel.className="border rounded p-3 mt-3";
   painel.innerHTML='<h6>Dados da obra — NFS-e Nacional</h6>'+
    '<p class="small text-muted">Informe o local real da execução do serviço. Para serviços como polimento de pisos, identifique a obra pelo CNO/CEI ou pelo endereço. O endereço do cliente não é copiado automaticamente.</p>'+
    '<div class="row g-3"><label class="col-12 col-sm-6">Identificação da obra<select id="nfObraModo" class="form-select"><option value="">Não informado</option><option value="codigo">CNO / CEI</option><option value="endereco">Endereço da obra</option></select></label>'+
    '<label class="col-12 col-sm-6">Município da prestação (código IBGE)<input id="nfObraMunicipio" class="form-control" inputmode="numeric" maxlength="7" placeholder="7 dígitos do município onde o serviço ocorreu"></label></div>'+
    '<div id="nfObraCodigoGrupo" class="row g-3 mt-1"></div>'+
    '<div id="nfObraEnderecoGrupo" class="row g-3 mt-1">'+camposObra.map(([id,,label,max])=>'<label class="col-12 col-sm-6">'+label+'<input id="'+id+'" class="form-control" maxlength="'+max+'"></label>').join("")+'</div>';
   nfseBloco.append(painel);
   const codigo=$("nfCodigoObra");
   if(codigo){codigo.maxLength=30;codigo.closest("div").querySelector("label").textContent="CNO / CEI da obra";$("nfObraCodigoGrupo").append(codigo.closest("div"));}
   function mostrarObra(){
    $("nfObraCodigoGrupo").hidden=$("nfObraModo").value!=="codigo";
    $("nfObraEnderecoGrupo").hidden=$("nfObraModo").value!=="endereco";
   }
   $("nfObraModo").addEventListener("change",mostrarObra);
   const usarEndereco=document.createElement("button");
   usarEndereco.type="button";
   usarEndereco.className="btn btn-outline-secondary btn-sm mt-3";
   usarEndereco.textContent="Usar endereço do tomador";
   usarEndereco.onclick=()=>{
    $("nfObraModo").value="endereco";
    for(const [obra,destino] of [["Cep","Cep"],["Rua","Endereco"],["Numero","Numero"],["Bairro","Bairro"],["Complemento","Complemento"]]){
     $("nfObra"+obra).value=$("nfDest"+destino).value;
    }
    $("nfObraMunicipio").value=$("nfDestCodigoMunicipio").value;
    mostrarObra();
   };
   painel.append(usarEndereco);
   $("modalNotaFiscal").addEventListener("shown.bs.modal",()=>{
    let extra={};try{extra=JSON.parse($("nfPayloadExtra").value||"{}");}catch(_){return;}
    camposObra.forEach(([id,key])=>$(id).value=extra[key]??"");
    // JSON legado também pode conter o código da obra.
    if(!codigo.value)codigo.value=extra.codigo_obra??"";
    $("nfObraMunicipio").value=extra.codigo_municipio_prestacao??"";
    $("nfObraModo").value=codigo.value?"codigo":camposObra.some(([,key])=>extra[key])?"endereco":"";
    mostrarObra();
   });
   mostrarObra();
  }
  if(nfseBloco){
   const campo=document.createElement("div");campo.className="border rounded p-3 mt-3";
   campo.innerHTML='<label class="d-flex gap-2 align-items-start"><input id="nfOmitirImNacional" type="checkbox" class="form-check-input"><span>Não enviar inscrição municipal do prestador nesta NFS-e Nacional</span></label><small class="text-muted">Padrão nas novas NFS-e nacionais da New Floor emitidas por Cosmópolis. A inscrição municipal permanece no cadastro da empresa e pode ser enviada ao desmarcar a opção nesta nota.</small>';
   nfseBloco.append(campo);
  }
  const emissoraNota=$("nfEmpresa");
  const omitirIm=$("nfOmitirImNacional");
  let emissoraOriginal;
  let omissaoSalva=false;
  function atualizarOmissaoIm(){
   if(!omitirIm)return;
   if($("notaFiscalId").value){
    omitirIm.checked=emissoraNota.value===emissoraOriginal && omissaoSalva;
    return;
   }
   const emissora=emissoraNota.selectedOptions[0]?.dataset;
   omitirIm.checked=emissora?.cnpj==="46429017000160" &&
    emissora.municipio==="3512803" && emissora.padraoNfse==="NACIONAL";
  }
  emissoraNota.addEventListener("change",atualizarOmissaoIm);
  const camposTrib=[
   ["nfTribPis","situacao_tributaria_pis_cofins"],
   ["nfTribFederal","percentual_total_tributos_federais"],
   ["nfTribEstadual","percentual_total_tributos_estaduais"],
   ["nfTribMunicipal","percentual_total_tributos_municipais"],
   ["nfIbsCst","ibs_cbs_situacao_tributaria"],
   ["nfIbsClasse","ibs_cbs_classificacao_tributaria"],
   ["nfCodigoNbs","codigo_nbs"]
  ];
  function carregarTributos(){
   let extra={};
   try{extra=JSON.parse($("nfPayloadExtra")?.value||"{}");}catch(_){return;}
   $("nfOpcoesPortalNacional").hidden=!portalNacional;
   $("nfModoTotalTributos").value=extra.indTotTrib??"";
   $("nfIbsOperacao").value=extra.ibsCbsIndOp??"";
   for(const [id,key]of camposTrib){const input=$(id);if(input)input.value=extra[key]??"";}
   emissoraOriginal=emissoraNota.value;
   omissaoSalva=extra.inscricao_municipal_prestador===null;
   atualizarOmissaoIm();
   const info=$("nfInformacoesAdicionais");
   if(info){
    const plain=String(info.value||"").replace(/<[^>]*>/g,"").trim();
    const counter=$("nfDescricaoNacionalCount");
    if(counter){
     counter.textContent="Observações complementares (sem HTML): "+plain.length+" / 2.000 caracteres";
     counter.classList.toggle("text-danger",plain.length>2000);
    }
   }
  }
  const obsCounter=document.createElement("small");obsCounter.id="nfDescricaoNacionalCount";
  obsCounter.className="d-block text-muted mt-1";
  $("nfInformacoesAdicionais")?.after(obsCounter);
  $("nfInformacoesAdicionais")?.addEventListener("input",()=>{
    const plain=String($("nfInformacoesAdicionais").value||"").replace(/<[^>]*>/g,"").trim();
    const count=$("nfDescricaoNacionalCount");
    if(count){count.textContent="Observações complementares (sem HTML): "+plain.length+" / 2.000 caracteres";count.classList.toggle("text-danger",plain.length>2000);}
  });
  $("modalNotaFiscal")?.addEventListener("shown.bs.modal",carregarTributos);
  $("formNotaFiscal")?.addEventListener("submit",event=>{
   const json=$("nfPayloadExtra");
   if(!json)return;
   let extra={};
   try{extra=JSON.parse(json.value||"{}");}
   catch(_){return;} // validação nativa existente exibirá o erro de JSON
   for(const [id,key]of camposTrib){
    const input=$(id),value=input?.value.trim()||"";
    if(!input)continue;
    if(!value){if(portalNacional)delete extra[key];continue;} // Preserva JSON avançado colado pelo contador mesmo sem preencher o formulário.
    if(key==="situacao_tributaria_pis_cofins"){
      if(!/^\d{2}$/.test(value)){event.preventDefault();event.stopImmediatePropagation();alert("Informe o CST de PIS/COFINS com 2 dígitos, conforme a contabilidade.");return;}
      extra[key]=value;
    }else if(key==="ibs_cbs_situacao_tributaria" || key==="ibs_cbs_classificacao_tributaria"){
      const max=key==="ibs_cbs_situacao_tributaria"?3:6;
      if(!new RegExp("^\\d{"+max+"}$").test(value)){event.preventDefault();event.stopImmediatePropagation();alert("Informe o código IBS/CBS com "+max+" dígitos, conforme a contabilidade.");return;}
      extra[key]=value;
    }else if(key==="codigo_nbs"){
      if(!/^[0-9.]{7,16}$/.test(value)){event.preventDefault();event.stopImmediatePropagation();alert("Informe o NBS válido conforme a classificação contábil.");return;}
      extra[key]=value.replace(/\D/g,"");
    }else{
      const numero=Number(value);
      if(!Number.isFinite(numero)||numero<0||numero>100){event.preventDefault();event.stopImmediatePropagation();alert("Revise os percentuais tributários informados.");return;}
      extra[key]=numero;
    }
   }
   if(portalNacional){
    const indicador=$("nfIbsOperacao").value.trim();
    if(indicador && !/^\d{6}$/.test(indicador)){event.preventDefault();event.stopImmediatePropagation();alert("Informe o indicador de operação IBS/CBS com seis dígitos.");return;}
    if(indicador){extra.ibsCbsIndOp=indicador;extra.ibsCbsIndDest="0";}
    else {delete extra.ibsCbsIndOp;delete extra.ibsCbsIndDest;}
    if($("nfModoTotalTributos").value==="0"){
     extra.indTotTrib="0";
     for(const [,key]of camposTrib)if(key.startsWith("percentual_total_tributos_"))delete extra[key];
    }else delete extra.indTotTrib;
   }
   if($("nfTipo").value==="NFSE" && $("nfObraModo")){
    const modo=$("nfObraModo").value;
    for(const [id,key]of camposObra){
     const value=$(id).value.trim();
     if(modo==="endereco" && value)extra[key]=key==="cep_obra"?value.replace(/\D/g,""):value;
     else delete extra[key];
    }
    delete extra.codigo_obra;
    if(modo!=="codigo")$("nfCodigoObra").value="";
    const municipio=$("nfObraMunicipio").value.trim();
    if(municipio)extra.codigo_municipio_prestacao=municipio;
    else delete extra.codigo_municipio_prestacao;
   }
   if($("nfTipo").value==="NFSE" && $("nfOmitirImNacional")){
    if($("nfOmitirImNacional").checked)extra.inscricao_municipal_prestador=null;
    else if(extra.inscricao_municipal_prestador===null)delete extra.inscricao_municipal_prestador;
   }
   json.value=Object.keys(extra).length?JSON.stringify(extra):"";
  },true);
  const opcoesPortal=$("nfOpcoesPortalNacional");
  if(opcoesPortal)$("nfTributosNewFloor")?.append(opcoesPortal);
  organizarNotaEmAbas();
  const botoes=$("acoesDetalheFiscal");
  const colocarEnvio=()=>{
   const nota=window.__newFloorNotaAtual;
   if(!nota || nota.status!=="AUTORIZADA" || !botoes || botoes.querySelector("[data-envio-email-newfloor]"))return;
   if(!nota.portalNacional && nota.tipo==="NFSE" && (nota.padraoNfseEmissao || nota.empresaFiscal?.padraoNfse)==="NACIONAL")return;
   const botao=document.createElement("button");
   botao.type="button";botao.className="btn btn-outline-primary";
   botao.dataset.envioEmailNewfloor=String(nota.notafiscalid);
   botao.textContent="Enviar nota por e-mail";
   botoes.appendChild(botao);
  };
  if(botoes){
   const monitor=new MutationObserver(colocarEnvio);
   monitor.observe(botoes,{childList:true});
   botoes.addEventListener("click",async e=>{
    const btn=e.target.closest("[data-envio-email-newfloor]");if(!btn)return;
    btn.disabled=true;
    try{
     const id=Number(btn.dataset.envioEmailNewfloor);
     const res=await fetch(API_URL+"/fiscal/notas/"+id+"/enviar-emails",{
      method:"POST",headers:{Authorization:"Bearer "+tokenNewFloor,"Content-Type":"application/json"},body:"{}"
     });
     const d=await res.json().catch(()=>({}));
     if(!res.ok)throw Error(d.error||"Não foi possível enviar.");
     await Swal.fire({icon:"success",title:"Envio solicitado",text:d.message});
    }catch(error){await Swal.fire({icon:"error",title:"Não foi possível enviar",text:error.message});}
    finally{btn.disabled=false;}
   });
  }
  window.addEventListener("newfloor-nota-detalhe", event => {
   const nota = event.detail;
   window.__newFloorNotaAtual = nota;
   colocarEnvio();
   if (!nota.santanderSandbox || !botoes) return;

   let boleto = nota.santanderSandbox.boleto;
   const valor = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(nota.santanderSandbox.valor));
   const botao = document.createElement("button");
   botao.type = "button";
   botao.dataset.acaoBoletoSantander = "";
   botao.className = "btn btn-outline-primary";
   const atualizarBotao = () => {
    botao.textContent = boleto?.linhaDigitavel ? "Ver boleto Santander (sandbox)"
     : boleto ? "Consultar boleto Santander (sandbox)" : "Gerar boleto Santander (sandbox)";
   };
   atualizarBotao();
   const path = API_URL + "/fiscal/notas/" + nota.notafiscalid;
   const headers = { Authorization: "Bearer " + tokenNewFloor, "Content-Type": "application/json" };
   const exibir = () => Swal.fire({ icon: "success", title: "Boleto Santander em sandbox",
    text: valor + " • Vencimento " + boleto.vencimento.split("-").reverse().join("/") + " • Linha digitável " + boleto.linhaDigitavel,
    confirmButtonText: "Baixar boleto PDF", showCancelButton: true, cancelButtonText: "Fechar",
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    preConfirm: async () => {
     try {
      const resposta = await fetch(path + "/boleto-santander/pdf", { headers });
      if (!resposta.ok) {
       const erro = await resposta.json().catch(() => null);
       throw Error(erro?.error || "Não foi possível baixar o PDF.");
      }
      const url = URL.createObjectURL(await resposta.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "boleto-santander-sandbox-" + nota.notafiscalid + ".pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
     } catch (error) {
      Swal.showValidationMessage(error.message);
      return false;
     }
    },
   });
   botao.addEventListener("click", async () => {
    if (boleto?.linhaDigitavel) { await exibir(); return; }
    botao.disabled = true;
    try {
     let dados = { acao: "consultar" };
     if (!boleto) {
      const data = await Swal.fire({ title: "Boleto de teste de " + valor, text: "Escolha o vencimento para esta NFS-e.",
       input: "date", inputValidator: value => !value && "Informe o vencimento.",
       showCancelButton: true, confirmButtonText: "Gerar no sandbox", cancelButtonText: "Voltar",
      });
      if (!data.isConfirmed) return;
      dados = { acao: "registrar", vencimento: data.value };
     }
     const resposta = await fetch(path + "/boleto-santander", { method: "POST", headers, body: JSON.stringify(dados) });
     const retorno = await resposta.json();
     if (!resposta.ok) throw Error(retorno.error || "Não foi possível processar o boleto.");
     boleto = retorno;
     await exibir();
    } catch (error) {
     const detalhe = await fetch(path, { headers }).then(r => r.ok ? r.json() : null).catch(() => null);
     if (detalhe?.santanderSandbox) boleto = detalhe.santanderSandbox.boleto;
     await Swal.fire({ icon: "error", title: "Boleto Santander", text: error.message });
    } finally {
     atualizarBotao();
     botao.disabled = false;
    }
   });
   botoes.appendChild(botao);
  });
 }
 window.newFloorFiscalPronto = iniciar().catch(e=>console.error("Recursos New Floor indisponíveis",e));
})();
