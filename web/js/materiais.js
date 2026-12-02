(()=>{
const $=id=>document.getElementById(id),token=JSON.parse(localStorage.getItem("usuarioLogado")||"null")?.token;
const keys="codigo nome classificacao tipo codigoBarras codigoFabricante fabricante fornecedor unidade unidadeCompra grupo secao centroCusto ncm cest nbs regraFiscal origem custo estoqueFisico estoqueFiscal preFaturado disponivel especificacao observacoes".split(" ");let fotos=[], catalogo=[],fornecedores=[],sba=false,qap=false;
const modal = new bootstrap.Modal($("modalMaterial"));
$("modalMaterial").addEventListener("shown.bs.modal",()=>$("nome").focus());
async function api(path,method="GET",body){const res=await fetch(API_URL+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});const data=await res.json();if(!res.ok)throw Error(data.error||"Erro ao salvar");return data;}
function preview(){ $("previewFotos").replaceChildren();fotos.forEach((src,index)=>{const tile=document.createElement("div");tile.className="photo-tile";const img=document.createElement("img");img.src=src;img.alt="Foto do material "+(index+1);const btn=document.createElement("button");btn.type="button";btn.textContent="Remover";btn.onclick=()=>{fotos.splice(index,1);preview();};tile.append(img,btn);$("previewFotos").append(tile);});}
const normalizarChassi = valor => valor.toUpperCase().replace(/[\s-]/g, "");
let consultaCotacao = 0;
function novo(){ consultaCotacao++; $("ultimaCotacaoQap").hidden=true; $("formMaterial").reset();$("materialId").value="";$("tituloFormulario").textContent=qap?"Novo produto":"Cadastrar material";$("mensagem").textContent="";if(sba){$("codigoManual").checked=false;$("codigo").disabled=true;$("codigo").placeholder="Gerado ao salvar";}if(sba||qap)$("fornecedorId").value="";fotos=[];preview();tabelas.forEach(k=>modos[k]="margem");atualizarResumos(false);}
function editar(s){novo();$("materialId").value=s.servicoid;$("tituloFormulario").textContent=qap?"Editar produto":"Editar material";const d={...s.dadosMaterial,...s};keys.forEach(k=>$(k).value=d[k]??"");if(qap){$("chassisQap").value=(d.chassis||[]).join("\n");$("alternativasQap").value=(d.alternativasQap||[]).join("\n");carregarUltimaCotacao(s.servicoid);}if(sba){$("codigoManual").checked=true;$("codigo").disabled=false;}if(sba||qap)$("fornecedorId").value=s.dadosMaterial?.fornecedorId||"";$("ativo").checked=s.ativo;for(const k of ["vista","28","35","padrao"]){$("margem"+k).value=s.dadosMaterial.precos?.[k]?.margem??"";$("preco"+k).value=s.dadosMaterial.precos?.[k]?.valor??"";}fotos=[...(s.dadosMaterial.fotos||[])];preview();tabelas.forEach(k=>modos[k]=$("preco"+k).value!==""?"preco":"margem");atualizarResumos(false);modal.show();}
async function carregarUltimaCotacao(id) {
 const consulta = ++consultaCotacao, aviso = $("ultimaCotacaoQap");
 aviso.hidden = false;
 aviso.textContent = "Consultando última cotação…";
 try {
  const resultado = await api(`/servicos/qap/ultima-cotacao/${id}`);
  if(consulta !== consultaCotacao) return;
  const historico = resultado?.cotacoesQap || [];
  const moeda = new Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"});
  aviso.textContent = historico.length
   ? `Última cotação · ${new Date(resultado.createdAt).toLocaleDateString("pt-BR", {timeZone:"America/Sao_Paulo"})}: ${historico.map(c => `${c.fornecedor} ${moeda.format(c.valor)}${c.prazo == null ? "" : ` (${c.prazo} dia(s))`}`).join(" · ")}`
   : "Nenhuma cotação anterior para esta peça.";
 } catch {
  if(consulta === consultaCotacao) aviso.textContent = "Não foi possível carregar a última cotação.";
 }
}
function padronizarProdutosQap() {
 const main = $("novoTopo").closest("main");
 main.classList.remove("material-page");
 main.classList.add("qap-produtos");
 const cabecalho = main.querySelector(".material-header");
 cabecalho.className = "topbar";
 cabecalho.querySelector(".eyebrow").remove();
 cabecalho.querySelector("h1").textContent = "Produtos";
 cabecalho.querySelector("p").textContent = "Cadastro de peças e consulta do catálogo.";
 const acoes = document.createElement("div");
 acoes.className = "top-actions";
 const busca = $("buscaMaterial");
 busca.className = "search";
 busca.setAttribute("aria-label", "Buscar produto");
 const buscaChassi = $("buscaChassiQap");
 buscaChassi.className = "search";
 buscaChassi.setAttribute("aria-label", "Buscar por chassi");
 const grupoBusca = document.createElement("div");
 grupoBusca.className = "search-wrap";
 grupoBusca.append(busca);
 const grupoChassi = document.createElement("div");
 grupoChassi.className = "search-wrap";
 grupoChassi.append(buscaChassi);
 $("novoTopo").className = "btn-new";
 $("novoTopo").textContent = "+ Novo produto";
 acoes.append(grupoBusca, grupoChassi, $("novoTopo"));
 cabecalho.append(acoes);
 main.querySelector(".catalog-heading").remove();
 const resumo = main.querySelector(".material-stats");
 resumo.className = "kpis";
 for (const card of resumo.children) card.className = "kpi-card";
 resumo.querySelector("span").textContent = "Produtos cadastrados";
 $("listaMateriais").className = "clientes-grid";
 $("modalMaterial").classList.add("qap-produto-modal");
 $("salvarMaterial").classList.add("btn-new");
}

function renderizar(){
 const termo = $("buscaMaterial").value.trim().toLocaleLowerCase("pt-BR");
 const chassi = qap ? normalizarChassi($("buscaChassiQap").value) : "";
 const lista = catalogo.filter(s => {
  const campos = [s.nome, s.codigo, s.dadosMaterial.fornecedor];
  if(qap) campos.push(s.dadosMaterial.codigoFabricante, ...(s.dadosMaterial.alternativasQap || []));
  return campos.some(v => String(v || "").toLocaleLowerCase("pt-BR").includes(termo))
   && (!chassi || (s.dadosMaterial.chassis || []).some(cadastrado => cadastrado.includes(chassi)));
 });
 $("listaMateriais").replaceChildren();
 if(!lista.length){const empty=document.createElement("div");empty.className=qap?"empty-state":"catalog-empty";const title=document.createElement("strong");title.textContent=termo||chassi?"Nenhum resultado encontrado":"Seu catálogo começa aqui";empty.append(title,document.createTextNode(chassi?"Confira o chassi ou vincule a peça no cadastro.":termo?"Tente outro nome, código ou fornecedor.":"Cadastre o primeiro material para usá-lo nos orçamentos."));$("listaMateriais").append(empty);return;}
 for(const s of lista){const row=document.createElement("div");row.className="material-list-row";let thumb;if(s.dadosMaterial.fotos?.[0]){thumb=document.createElement("img");thumb.src=s.dadosMaterial.fotos[0];thumb.alt="Foto de "+s.nome;}else{thumb=document.createElement("div");thumb.textContent=String(s.nome).charAt(0).toUpperCase();}thumb.className="material-thumb";const info=document.createElement("div");const name=document.createElement("div");name.className="material-name";name.textContent=s.nome;const meta=document.createElement("div");meta.className="material-meta";meta.textContent=[s.codigo,qap?s.dadosMaterial.codigoFabricante:null,s.dadosMaterial.fornecedor,s.unidade].filter(Boolean).join(" · ")||"Sem código informado";info.append(name,meta);const cost=document.createElement("div");cost.className="material-cost";const label=document.createElement("small");label.textContent="Custo unitário";cost.append(label,document.createTextNode(Number(s.custo||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})));const status=document.createElement("span");status.className="material-status"+(s.ativo?"":" inactive");status.textContent=s.ativo?"Ativo":"Inativo";const btn=document.createElement("button");btn.type="button";btn.className="material-edit";btn.textContent="Editar";btn.setAttribute("aria-label","Editar "+s.nome);btn.onclick=()=>editar(s);if(qap){
   row.className = "cliente-card";
   const header = document.createElement("header");
   header.className = "cliente-header";
   thumb.className = "cliente-avatar";
   info.className = "cliente-header-info";
   name.className = "qap-produto-nome";
   status.className = "status-badge " + (s.ativo ? "status-ativo" : "status-inativo");
   header.append(thumb,info,status);
   const dados = document.createElement("div");
   dados.className = "cliente-body";
   cost.className = "cliente-item";
   dados.append(cost);
   if(s.dadosMaterial.fabricante){
     const marca = document.createElement("div");
     marca.className = "cliente-item";
     const rotulo = document.createElement("span");
     rotulo.textContent = "Marca";
     const texto = document.createElement("strong");
     texto.textContent = s.dadosMaterial.fabricante;
     marca.append(rotulo,texto);
     dados.append(marca);
   }
   btn.className = "btn-gerenciar";
   btn.textContent = "Gerenciar produto";
   row.append(header,dados,btn);
 }else row.append(thumb,info,cost,status,btn);
 $("listaMateriais").append(row);}
}
async function listar(){const data=await api("/servicos");catalogo=data.filter(s=>s.dadosMaterial);$("totalMateriais").textContent=catalogo.length;$("totalAtivos").textContent=catalogo.filter(s=>s.ativo).length;$("totalComCusto").textContent=catalogo.filter(s=>Number(s.custo)>0).length;renderizar();}
$("buscaMaterial").oninput=renderizar;$("novoTopo").onclick=()=>{novo();modal.show();};
const tabelas=["vista","28","35","padrao"];
const modos=Object.fromEntries(tabelas.map(k=>[k,"margem"]));
const moeda=v=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const percentual=v=>Number.isFinite(v)?v.toLocaleString("pt-BR",{maximumFractionDigits:2})+"%":"—";
function prepararAbasQap() {
 const secoes = ["identificacao", "organizacao", "fiscal", "quantidades"].map($);
 const precos = document.querySelector(".price-section");
 const paineis = [...secoes, precos];
 precos.querySelector(".price-grid").style.gridTemplateColumns = "minmax(0, 1fr)";
 const nave = document.createElement("div");
 nave.className = "d-flex flex-wrap gap-2 mb-3";
 nave.setAttribute("aria-label", "Seções do produto");
 const nomes = ["Identificação", "Fornecedores", "Fiscal", "Quantidades", "Custos e preço"];
 const exibir = indice => {
  paineis.forEach((painel, i) => { painel.hidden = i !== indice; });
  document.querySelector(".material-editor").style.display = indice === 4 ? "none" : "";
  document.querySelector(".material-note").hidden = indice !== 3;
  Array.from(nave.children).forEach((btn, i) => {
   btn.classList.toggle("primary", i === indice);
   btn.setAttribute("aria-pressed", String(i === indice));
  });
 };
 nomes.forEach((nome, i) => {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "material-button";
  botao.textContent = nome;
  botao.onclick = () => exibir(i);
  nave.append(botao);
 });
 $("formMaterial").prepend(nave);
 $("formMaterial").addEventListener("invalid", e => {
  const indice = paineis.findIndex(painel => painel.contains(e.target));
  if (indice >= 0) exibir(indice);
 }, true);
 $("modalMaterial").addEventListener("show.bs.modal", () => exibir(0));
 const cards = precos.querySelectorAll(".price-card");
 cards.forEach((card, i) => { card.hidden = i !== 3; });
 cards[3].querySelector(".price-label span").textContent = "Preço de referência";
 cards[3].querySelector('label[for="margempadrao"] span').textContent = "Markup (×)";
 $("margempadrao").removeAttribute("max");
 $("margempadrao").readOnly = true;
 precos.querySelector(".price-heading h3").textContent = "Custo e preço padrão";
 precos.querySelector(".price-heading p").textContent = "O preço sugerido segue as faixas de custo da planilha QAP. Edite o preço para recalcular o markup.";
 precos.querySelector(".price-summary-note").hidden = true;
 exibir(0);
}

function markupSugeridoQap(custo) {
 if (custo >= 1000) return 1.44;
 const faixas = [[800,1.46],[500,1.47],[300,1.48],[200,1.49],[100,1.52],[90,1.54],
  [80,1.58],[70,1.64],[60,1.69],[50,1.74],[40,1.79],[30,1.84],[20,2.2],[10,2.22],[5,2.5],[3,2.7]];
 return faixas.find(([limite]) => custo > limite)?.[1] ?? 3;
}

function atualizarPreco(k,recalcular=true){
 const custoCampo=$("custo"),margemCampo=$("margem"+k),precoCampo=$("preco"+k),resumo=$("resumoPreco"+k);
 const custo=Number(custoCampo.value),margem=Number(margemCampo.value);
 margemCampo.setCustomValidity("");
 const custoValido=custoCampo.value!==""&&Number.isFinite(custo)&&custo>=0;
 if (qap && k === "padrao") {
  if (recalcular && custoValido && modos[k] !== "preco") precoCampo.value = (custo * markupSugeridoQap(custo)).toFixed(2);
  margemCampo.value = custo > 0 && precoCampo.value !== "" ? (Number(precoCampo.value) / custo).toFixed(4) : "";
 } else if(recalcular&&custoValido){
  if(modos[k]==="margem"&&margemCampo.value!==""){
   if(Number.isFinite(margem)&&margem<100){const preco=custo/(1-margem/100);if(Number.isFinite(preco))precoCampo.value=preco.toFixed(2);}
   else margemCampo.setCustomValidity("Para calcular o preço, informe uma margem menor que 100%.");
  }else if(modos[k]==="preco"&&precoCampo.value!==""){
   const preco=Number(precoCampo.value);margemCampo.value=preco>0?((preco-custo)/preco*100).toFixed(2):"";
  }
 }
 resumo.replaceChildren();resumo.classList.remove("loss");
 const preco=Number(precoCampo.value);
 if(!custoValido||precoCampo.value===""||!Number.isFinite(preco)||preco<0||!margemCampo.checkValidity()){
  resumo.textContent="Informe custo e preço ou margem para visualizar o resultado.";return;
 }
 const ganho=Math.round((preco-custo)*100)/100;
 const valores=[["Custo por unidade",moeda(custo)],["Ganho bruto estimado",moeda(ganho)],["Margem sobre a venda",percentual(preco>0?(preco-custo)/preco*100:NaN)],["Acréscimo sobre o custo",percentual(custo>0?(preco-custo)/custo*100:NaN)]];
 for(const [nome,valor] of valores){const linha=document.createElement("div");const label=document.createElement("span");label.textContent=nome;const total=document.createElement("strong");total.textContent=valor;linha.append(label,total);resumo.append(linha);}
 if(ganho<0){resumo.classList.add("loss");const aviso=document.createElement("p");aviso.textContent="Preço abaixo do custo: perda estimada de "+moeda(-ganho)+" por unidade.";resumo.append(aviso);}
}
function atualizarResumos(recalcular=true){tabelas.forEach(k=>atualizarPreco(k,recalcular));}
for(const k of tabelas){$("margem"+k).oninput=()=>{modos[k]="margem";atualizarPreco(k);};$("preco"+k).oninput=()=>{modos[k]="preco";atualizarPreco(k);};}
$("custo").addEventListener("input",()=>atualizarResumos());
atualizarResumos(false);
$("fotos").onchange=async()=>{try{for(const file of $("fotos").files){if(fotos.length>=10)throw Error("Limite de 10 fotos");if(file.size>10*1024*1024)throw Error("Foto maior que 10 MB");const image=await createImageBitmap(file);const factor=Math.min(1,500/Math.max(image.width,image.height));const canvas=document.createElement("canvas");canvas.width=image.width*factor;canvas.height=image.height*factor;canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);fotos.push(canvas.toDataURL("image/jpeg",0.8));image.close();}preview();}catch(e){$("mensagem").textContent=e.message;}};
$("novo").onclick=novo;$("formMaterial").onsubmit=async e=>{e.preventDefault();$("salvarMaterial").disabled=true;$("salvarMaterial").textContent="Salvando…";try{const d=Object.fromEntries(keys.map(k=>[k,$(k).type==="number"?Number($(k).value):$(k).value]));if(qap)d.chassis=[...new Set($("chassisQap").value.split(/[\n;,]+/).map(normalizarChassi).filter(Boolean))];if(qap)d.alternativasQap=[...new Set($("alternativasQap").value.split(/\n+/).map(codigo=>codigo.trim()).filter(Boolean))];d.fotos=fotos;d.precos=Object.fromEntries(["vista","28","35","padrao"].map(k=>[k,{margem:Number($("margem"+k).value),valor:Number($("preco"+k).value)}]));if(qap){const valor=d.precos.padrao.valor;d.precos={padrao:{valor,margem:valor>0?(valor-d.custo)/valor*100:0,markup:d.custo>0?valor/d.custo:null}};}if(sba||qap){d.fornecedorId=Number($("fornecedorId").value)||null;}const body={...(sba?{codigoAutomatico:!$("materialId").value&&!$("codigoManual").checked}:{}),codigo:d.codigo||null,nome:d.nome,unidade:d.unidade,custo:d.custo,descricao:d.especificacao,observacoes:d.observacoes,ativo:$("ativo").checked,dadosMaterial:d};const id=$("materialId").value;const s=await api("/servicos"+(id?"/"+id:""),id?"PUT":"POST",body);$("materialId").value=s.servicoid;$("tituloFormulario").textContent=qap?"Editar produto":"Editar material";$("mensagem").textContent="Material salvo com sucesso.";await listar();modal.hide();}catch(e){$("mensagem").textContent=e.message;}finally{$("salvarMaterial").disabled=false;$("salvarMaterial").textContent=qap?"Salvar produto":"Salvar material";}};
window.addEventListener("configuracao-sistema",async({detail:c})=>{qap=c.perfil==="QAP";
 if(qap){
  const identificacao = $("identificacao");
  for (const campo of identificacao.querySelectorAll(".material-grid > *")) {
    campo.hidden = !campo.querySelector("#codigo, #nome, #fabricante");
  }
  $("fabricante").closest("label").querySelector("span").textContent = "Marca";
  identificacao.querySelector(".material-grid").append($("fabricante").closest("label"));
  $("nome").closest("label").querySelector("span").textContent = "Descrição";
  for (const seletor of ["#organizacao", "#fiscal", "#quantidades", ".material-side", ".price-section", ".material-note"]) {
    document.querySelector(seletor).style.display = "none";
  }
  $("salvarMaterial").textContent = "Salvar produto";
  $("buscaChassiQap").closest("label").hidden=false;
  $("buscaChassiQap").oninput=renderizar;
  if (!document.querySelector(".qap-produtos")) padronizarProdutosQap();


  $("codigoFabricante").closest("label").querySelector("span").textContent="Código da peça no fabricante";
 }
 if(!c.composicaoCustos&&!qap){location.replace("perfil.html");return;}try{
 if(c.perfil==='SBA'){
  sba=true;const codigo=$("codigo");const label=document.createElement('label');label.className='d-flex gap-2 align-items-center';label.innerHTML='<input id="codigoManual" type="checkbox" style="width:auto"> Informar código manualmente';codigo.after(label);$('codigoManual').onchange=()=>{codigo.disabled=!$('codigoManual').checked;codigo.required=$('codigoManual').checked;codigo.placeholder=codigo.disabled?'Gerado ao salvar':'Informe o código';};
 }
 if(sba||qap){
  fornecedores=await api('/fornecedores');const select=document.createElement('select');select.id='fornecedorId';select.add(new Option('Selecione um fornecedor',''));fornecedores.filter(f=>f.ativo).forEach(f=>select.add(new Option(f.nome,f.fornecedorid)));$('fornecedor').before(select);$('fornecedor').readOnly=true;select.onchange=()=>{$('fornecedor').value=fornecedores.find(f=>f.fornecedorid===Number(select.value))?.nome||'';};const link=document.createElement('a');link.href='fornecedores.html';link.textContent='Cadastrar ou editar fornecedores';select.parentElement.append(link);
  novo();
 }
 await listar();}catch(e){$("mensagem").textContent=e.message;}});
})();
