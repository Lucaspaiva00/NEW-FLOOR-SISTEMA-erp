(() => {
 const $=id=>document.getElementById(id);
 window.organizarNotaEmAbas=function organizarNotaEmAbas({compactarMateriais=false}={}){
  const modal=$("modalNotaFiscal");
  const form=$("formNotaFiscal");
  if(!form||form.querySelector('[role="tablist"]'))return;
  const documento=$("nfTipo").closest(".row");
  const tomador=$("nfDestNome").closest(".row");
  const itens=$("listaItensFiscal");
  const totais=$("nfValorTotal").closest(".row");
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
  function compactarImpostos(){
   if(!compactarMateriais||$("nfTipo").value!=="NFE")return;
   for(const card of itens.querySelectorAll(".fiscal-item-card")){
    if(card.querySelector("details"))continue;
    const campos=[...card.querySelectorAll(".nfe-tax-only")].filter(campo=>!campo.querySelector('[data-field="ncm"], [data-field="cfop"]'));
    if(!campos.length)continue;
    const detalhes=document.createElement("details");
    detalhes.className="col-12";
    const titulo=document.createElement("summary");
    titulo.textContent="Conferir impostos e classificação do item";
    const linha=document.createElement("div");
    linha.className="row g-2 mt-1";
    campos[0].parentElement.append(detalhes);
    linha.append(...campos);
    detalhes.append(titulo,linha);
   }
  }
  function sincronizarTipo(){
   const servico=$("nfTipo").value==="NFSE";
   compactarImpostos();
   for(const aba of paineis){
    if(aba.chave==="servicos")aba.botao.textContent=servico?"Serviços e valores":"Materiais e valores";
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
  $("nfTipo").addEventListener("fiscal-tipo-atualizado",sincronizarTipo);
  $("nfTipo").addEventListener("change",sincronizarTipo);
  itens.addEventListener("fiscal-item-adicionado",compactarImpostos);
  modal.addEventListener("shown.bs.modal",()=>{
   cadastro.open=false;
   selecionar(paineis[0]);
   sincronizarTipo();
  });
  selecionar(paineis[0]);
  sincronizarTipo();

 };
})();
