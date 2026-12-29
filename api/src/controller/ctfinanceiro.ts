import { Prisma } from "@prisma/client";
import { Request, Response } from "express";
import prisma from "../prisma";
import { centavos, saldoConta, validarVinculos, movimentarConta } from "../services/pagamentos.service";
import {
  garantirCategoriasPadrao,
  propostaGeraRecebivel,
  sincronizarPropostaFaturada,
  sincronizarTodasPropostasFaturadas,
} from "../services/financeiro.service";

function idParam(value: string | string[] | undefined) {
  return Number(Array.isArray(value) ? value[0] : value);
}

function parseDate(value: any): Date | null {
  if (!value) return null;
  const date = new Date(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T12:00:00-03:00" : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function inicioDia(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function inicioMes(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function fimMes(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}

function nomeCliente(cliente: any) {
  return cliente?.nomeFantasia || cliente?.razaoSocial || cliente?.responsavel || null;
}

function dataLocal(date: Date) {
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const v=(key:string)=>p.find(x=>x.type===key)!.value;
 return `${v('year')}-${v('month')}-${v('day')}`;
}
function vencimentoDia(date:Date){return date.toISOString().endsWith("T00:00:00.000Z")?date.toISOString().slice(0,10):dataLocal(date);}
function eventos(pagamentos: any[]) {
 return pagamentos.flatMap(p=>[{tipo:p.lancamento.tipo,valor:Number(p.valor),data:p.dataPagamento},...(p.estornadoEm?[{tipo:p.lancamento.tipo,valor:-Number(p.valor),data:p.estornadoEm}]:[])]);
}
export const dashboard = async (req: Request, res: Response): Promise<void> => {
 try {
  const empresaId=req.empresaId as number, ano=Number(req.query.ano||dataLocal(new Date()).slice(0,4));
  if(!Number.isInteger(ano)||ano<2000||ano>2100){res.status(400).json({error:'Ano inválido'});return;}
  const painelPaiva = req.query.painelPaiva === "1" && await acessoDre(req);
  const primeiroMes = painelPaiva ? Number(req.query.primeiroMes ?? 1) : 1;
  const ultimoMes = painelPaiva ? Number(req.query.ultimoMes ?? 12) : 12;
  if (!Number.isInteger(primeiroMes) || !Number.isInteger(ultimoMes) ||
      primeiroMes < 1 || ultimoMes > 12 || primeiroMes > ultimoMes) {
    res.status(400).json({ error: "Período inválido." }); return;
  }
  const filtroPaiva = painelPaiva || (req.query.competenciaAno !== undefined && await acessoDre(req));
  const competenciaAno = painelPaiva ? ano : filtroPaiva ? Number(req.query.competenciaAno) : null;
  if (competenciaAno !== null && (!Number.isInteger(competenciaAno) || competenciaAno < 2000 || competenciaAno > 2100)) {
    res.status(400).json({ error: "Ano de competência inválido." }); return;
  }
  const [abertos,contas,pagamentos,receitas]=await Promise.all([
   prisma.lancamentoFinanceiro.findMany({where:{empresaId,status:'ABERTO'},include:{cliente:true,categoria:true,conta:true,proposta:true},orderBy:{dataVencimento:'asc'}}),
   prisma.contaFinanceira.findMany({where:{empresaId}}),
   prisma.pagamentoFinanceiro.findMany({where:{empresaId},include:{lancamento:{select:{tipo:true}}}}),
   painelPaiva ? prisma.lancamentoFinanceiro.findMany({
     where: { empresaId, tipo: "ENTRADA", status: { not: "CANCELADO" },
       dataCompetencia: { gte: new Date(Date.UTC(ano, 0, 1)), lt: new Date(Date.UTC(ano + 1, 0, 1, 4)) } },
     select: { dataCompetencia: true, valor: true, categoria: { select: { nome: true } } },
   }) : Promise.resolve([])
  ]);
  const hoje=dataLocal(new Date()),mesAtual=hoje.slice(0,7);
  const anoCompetencia = (data: Date) => Number(vencimentoDia(data).slice(0, 4));
  const pertenceAoPeriodo = (data: string) => {
    const mes = Number(data.slice(5, 7));
    return Number(data.slice(0, 4)) === competenciaAno && mes >= primeiroMes && mes <= ultimoMes;
  };
  const noPeriodo = competenciaAno === null ? abertos : abertos.filter(l => pertenceAoPeriodo(vencimentoDia(l.dataCompetencia)));
  const anosAbertos = filtroPaiva ? [...new Set(abertos.map(l => anoCompetencia(l.dataCompetencia)))] : [];
  const receber=noPeriodo.filter(l=>l.tipo==='ENTRADA').reduce((n,l)=>n+centavos(saldoConta(l.valor,l.valorPago)),0)/100;
  const pagar=noPeriodo.filter(l=>l.tipo==='SAIDA').reduce((n,l)=>n+centavos(saldoConta(l.valor,l.valorPago)),0)/100;
  const vencidos=noPeriodo.filter(l=>l.dataVencimento&&vencimentoDia(l.dataVencimento)<hoje);
  const movimentos=eventos(pagamentos),recebidoPorMes=Array(12).fill(0);
  let recebidoMes=0,pagoMes=0;
  for(const e of movimentos){const data=dataLocal(e.data);if(e.tipo==='ENTRADA'&&Number(data.slice(0,4))===ano)recebidoPorMes[Number(data.slice(5,7))-1]+=e.valor;if(data.slice(0,7)===mesAtual){if(e.tipo==='ENTRADA')recebidoMes+=e.valor;else pagoMes+=e.valor;}}
  const saldoDisponivel=(contas.reduce((n,c)=>n+Math.round(Number(c.saldoInicial)*100),0)+movimentos.reduce((n,e)=>n+Math.round(e.valor*100)*(e.tipo==='ENTRADA'?1:-1),0))/100;
  const painel = painelPaiva ? {
    receitasPorMes: Array<number>(12).fill(0),
    recebimentosPorMes: Array<number>(12).fill(0),
    pagamentosPorMes: Array<number>(12).fill(0),
  } : undefined;
  if (painel) {
    for (const receita of receitas) {
      const data = vencimentoDia(receita.dataCompetencia);
      if (pertenceAoPeriodo(data) && receita.categoria?.nome !== categoriasDre.financeiro.nome) {
        painel.receitasPorMes[Number(data.slice(5, 7)) - 1] += centavos(receita.valor);
      }
    }
    for (const pagamento of pagamentos) {
      const data = dataLocal(pagamento.dataPagamento);
      if (pagamento.estornadoEm || !pertenceAoPeriodo(data)) continue;
      const serie = pagamento.lancamento.tipo === "ENTRADA" ? painel.recebimentosPorMes : painel.pagamentosPorMes;
      serie[Number(data.slice(5, 7)) - 1] += centavos(pagamento.valor);
    }
    for (const serie of Object.values(painel)) {
      serie.forEach((valor, mes) => { serie[mes] = valor / 100; });
    }
  }
  res.json({ano,...(painel ? { painel } : {}),...(filtroPaiva ? { competenciaAno, anosAbertos } : {}),recebidoPorMes:recebidoPorMes.map(v=>Math.round(v*100)/100),saldoDisponivel,contasReceber:receber,contasPagar:pagar,saldoProjetado:saldoDisponivel+receber-pagar,recebidoMes,pagoMes,resultadoMes:recebidoMes-pagoMes,vencidosValor:vencidos.reduce((n,l)=>n+centavos(saldoConta(l.valor,l.valorPago)),0)/100,vencidosQuantidade:vencidos.length,ultimos:abertos.slice(0,8).map(l=>({...l,valorRestante:saldoConta(l.valor,l.valorPago),clienteNome:nomeCliente(l.cliente)}))});
 }catch(error){console.error(error);res.status(500).json({error:'Não foi possível carregar as contas a pagar e receber.'});}
};
export const fluxo = async (req: Request, res: Response): Promise<void> => {
 try {
  const empresaId=req.empresaId as number,meses=Math.min(Math.max(Number(req.query.meses||6),1),12);
  if(!Number.isInteger(meses)){res.status(400).json({error:'Período inválido'});return;}
  const hoje=dataLocal(new Date()),ano=Number(hoje.slice(0,4)),mes=Number(hoje.slice(5,7))-1;
  const [pagamentos,abertos]=await Promise.all([prisma.pagamentoFinanceiro.findMany({where:{empresaId},include:{lancamento:{select:{tipo:true}}}}),prisma.lancamentoFinanceiro.findMany({where:{empresaId,status:'ABERTO',dataVencimento:{not:null}}})]);
  let inicio=new Date(Date.UTC(ano,mes-(meses-1),1)).toISOString().slice(0,10);
  let fim=new Date(Date.UTC(ano,mes+1,0)).toISOString().slice(0,10);
  if(req.query.inicio!==undefined||req.query.fim!==undefined){
    const valido=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(new Date(v).getTime())&&new Date(v).toISOString().slice(0,10)===v;
    if(!valido(req.query.inicio)||!valido(req.query.fim)||req.query.inicio>req.query.fim){res.status(400).json({error:'Informe datas válidas, com início anterior ou igual ao fim.'});return;}
    inicio=req.query.inicio;fim=req.query.fim;
  }
  const primeiro=new Date(inicio+'T12:00:00Z'),ultimo=new Date(fim+'T12:00:00Z');
  const quantidade=(ultimo.getUTCFullYear()-primeiro.getUTCFullYear())*12+ultimo.getUTCMonth()-primeiro.getUTCMonth()+1;
  if(quantidade>120){res.status(400).json({error:'Selecione um período de até 10 anos.'});return;}
  const mapa=new Map<string,any>();
  for(let i=0;i<quantidade;i++){const d=new Date(Date.UTC(primeiro.getUTCFullYear(),primeiro.getUTCMonth()+i,15));const key=d.toISOString().slice(0,7);mapa.set(key,{mes:d.toLocaleDateString('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}),entradas:0,saidas:0,previstoReceber:0,previstoPagar:0});}
  for(const e of eventos(pagamentos)){const dia=dataLocal(e.data);if(dia<inicio||dia>fim)continue;const item=mapa.get(dia.slice(0,7));if(item)item[e.tipo==='ENTRADA'?'entradas':'saidas']+=e.valor;}
  for(const l of abertos){const dia=vencimentoDia(l.dataVencimento!);if(dia<inicio||dia>fim)continue;const item=mapa.get(dia.slice(0,7));if(item)item[l.tipo==='ENTRADA'?'previstoReceber':'previstoPagar']+=saldoConta(l.valor,l.valorPago);}
  if (await acessoDre(req)) {
    for (const item of mapa.values()) {
      Object.assign(item, { recebidoVigente: 0, pagoVigente: 0, estornosReceber: 0, estornosPagar: 0 });
    }
    for (const pagamento of pagamentos) {
      const data = dataLocal(pagamento.estornadoEm || pagamento.dataPagamento);
      if (data < inicio || data > fim) continue;
      const item = mapa.get(data.slice(0, 7));
      if (!item) continue;
      const entrada = pagamento.lancamento.tipo === "ENTRADA";
      const serie = pagamento.estornadoEm
        ? (entrada ? "estornosReceber" : "estornosPagar")
        : (entrada ? "recebidoVigente" : "pagoVigente");
      item[serie] += centavos(pagamento.valor);
    }
    for (const item of mapa.values()) {
      for (const serie of ["recebidoVigente", "pagoVigente", "estornosReceber", "estornosPagar"]) item[serie] /= 100;
    }
  }
  res.json([...mapa.values()]);
 }catch(error){console.error(error);res.status(500).json({error:'Erro ao carregar movimentações e contas pendentes.'});}
};

export const listar = async (req: Request, res: Response): Promise<void> => {
  try {
    const { tipo, status, busca, vencimento } = req.query;
    const hoje = inicioDia();
    const where: any = { empresaId: req.empresaId as number };

    if (tipo === "ENTRADA" || tipo === "SAIDA") where.tipo = tipo;
    if (status === "ABERTO" || status === "PAGO" || status === "CANCELADO") where.status = status;
    if (vencimento === "VENCIDO") where.dataVencimento = { lt: hoje };
    if (vencimento === "HOJE") {
      const amanha = new Date(hoje);
      amanha.setDate(amanha.getDate() + 1);
      where.dataVencimento = { gte: hoje, lt: amanha };
    }
    if (busca) {
      where.OR = [
        { descricao: { contains: String(busca), mode: "insensitive" } },
        { documento: { contains: String(busca), mode: "insensitive" } },
        { favorecido: { contains: String(busca), mode: "insensitive" } },
        { cliente: { nomeFantasia: { contains: String(busca), mode: "insensitive" } } },
        { cliente: { razaoSocial: { contains: String(busca), mode: "insensitive" } } },
      ];
    }

    const dados = await prisma.lancamentoFinanceiro.findMany({
      where,
      include: { cliente: true, categoria: true, conta: true, proposta: true, notaFiscal:true, compra:{include:{fornecedor:true}}, pagamentos: {orderBy:{createdAt:"desc"}} },
      orderBy: [{ status: "asc" }, { dataVencimento: "asc" }, { createdAt: "desc" }],
    });

    res.json(dados.map((item) => ({ ...item, valorRestante: item.status==="CANCELADO"?0:saldoConta(item.valor,item.valorPago), clienteNome: nomeCliente(item.cliente) })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao listar lançamentos financeiros" });
  }
};

export const buscar = async (req: Request, res: Response): Promise<void> => {
  try {
    const dado = await prisma.lancamentoFinanceiro.findFirst({
      where: { lancamentofinanceiroid: idParam(req.params.id), empresaId: req.empresaId as number },
      include: { cliente: true, categoria: true, conta: true, proposta: true, notaFiscal:true, compra:{include:{fornecedor:true}}, pagamentos: {orderBy:{createdAt:"desc"}} },
    });
    if (!dado) {
      res.status(404).json({ error: "Lançamento não encontrado" });
      return;
    }
    res.json(dado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar lançamento" });
  }
};

export const criar = async (req: Request, res: Response): Promise<void> => {
  try {
    const b = req.body;
    const empresaId = req.empresaId as number;
    if(!["ENTRADA","SAIDA"].includes(b.tipo))throw new Error("Escolha conta a receber ou a pagar.");
    const tipo = b.tipo;
    const valor = centavos(b.valor)/100;
    if (!b.descricao?.trim() || valor <= 0) {
      res.status(400).json({ error: "Informe descrição e valor maior que zero." });
      return;
    }

    const totalParcelas = Math.min(Math.max(Number(b.totalParcelas || 1), 1), 120);
    const intervaloDias = Math.max(Number(b.intervaloDias || 30), 1);
    const primeiraData = parseDate(b.dataVencimento);
    const frequencia=b.frequenciaParcelas||"DIAS";
    if(!["MENSAL","DIAS"].includes(frequencia))throw new Error("Escolha parcelamento mensal ou intervalo em dias.");
    if(b.dataVencimento&&!primeiraData)throw new Error("Informe um vencimento válido.");
    if(totalParcelas>1&&!primeiraData)throw new Error("Informe o primeiro vencimento para parcelar.");
    if(!Number.isInteger(totalParcelas)||!Number.isInteger(intervaloDias)||centavos(valor)<totalParcelas)throw new Error('Parcelas e intervalo devem ser inteiros e cada parcela deve ter ao menos um centavo.');
    const criados = await prisma.$transaction(async tx=>{
    await validarVinculos(tx,empresaId,{...b,tipo});
    const criados=[];

    for (let i = 1; i <= totalParcelas; i++) {
      let vencimento = primeiraData ? new Date(primeiraData) : null;
      if(vencimento&&i>1){
        if(frequencia==="MENSAL"){
          const dia=primeiraData!.getUTCDate(),mes=primeiraData!.getUTCMonth()+i-1,ano=primeiraData!.getUTCFullYear();
          const ultimo=new Date(Date.UTC(ano,mes+1,0)).getUTCDate();
          vencimento=new Date(Date.UTC(ano,mes,Math.min(dia,ultimo),15));
        }else vencimento.setUTCDate(vencimento.getUTCDate()+intervaloDias*(i-1));
      }
      const valorParcela = Math.floor(centavos(valor) / totalParcelas) / 100;
      const ajusteUltima = i === totalParcelas ? Math.round((valor - valorParcela * (totalParcelas - 1)) * 100) / 100 : valorParcela;

      criados.push(await tx.lancamentoFinanceiro.create({
        data: {
          empresaId: req.empresaId as number,
          tipo,
          status: "ABERTO",
          origem: "MANUAL",
          descricao: totalParcelas > 1 ? `${b.descricao.trim()} (${i}/${totalParcelas})` : b.descricao.trim(),
          documento: b.documento || null,
          valor: ajusteUltima,
          dataCompetencia: parseDate(b.dataCompetencia) || new Date(),
          dataVencimento: vencimento,
          formaPagamento: b.formaPagamento || null,
          parcelaNumero: i,
          totalParcelas,
          observacoes: b.observacoes || null,
          favorecido: b.favorecido || null,
          clienteId: b.clienteId ? Number(b.clienteId) : null,
          categoriaFinanceiraId: b.categoriaFinanceiraId ? Number(b.categoriaFinanceiraId) : null,
          contaFinanceiraId: b.contaFinanceiraId ? Number(b.contaFinanceiraId) : null,
        },
      }));
    }

    return criados;
    });
    res.status(201).json(criados);
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error instanceof Error ? error.message : "Erro ao cadastrar conta." });
  }
};

export const atualizar = async (req: Request, res: Response): Promise<void> => {
  try {
    const b = req.body;
    const id = idParam(req.params.id);
    const empresaId = req.empresaId as number;
    const dado = await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "lancamentofinanceiroid" FROM "LancamentoFinanceiro" WHERE "lancamentofinanceiroid"=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
    const atual = await tx.lancamentoFinanceiro.findFirst({ where: { lancamentofinanceiroid: id, empresaId } });
    if (!atual) {
      throw new Error("Conta não encontrada.");
    }
    if (atual.status !== "ABERTO") {
      throw new Error("Somente contas em aberto podem ser alteradas.");
    }

    if(b.tipo && !["ENTRADA","SAIDA"].includes(b.tipo))throw new Error("Escolha conta a receber ou a pagar.");
    if(b.descricao!==undefined&&!String(b.descricao).trim())throw new Error("Informe a descrição da conta.");
    await validarVinculos(tx,empresaId,{...b,tipo:b.tipo||atual.tipo});
    if(b.valor!==undefined && centavos(b.valor)<=0)throw new Error('Informe um valor maior que zero.');
    if(atual.origem!=="MANUAL"&&((b.valor!==undefined&&centavos(b.valor)!==centavos(atual.valor))||(b.tipo&&b.tipo!==atual.tipo)||(b.clienteId!==undefined&&Number(b.clienteId||0)!==Number(atual.clienteId||0))))throw new Error("Altere o valor e o cliente no documento de origem para manter os registros consistentes.");
    const historico=await tx.pagamentoFinanceiro.count({where:{lancamentoId:id,empresaId}});
    if(historico && ((b.valor!==undefined&&centavos(b.valor)!==centavos(atual.valor))||(b.tipo&&b.tipo!==atual.tipo)))throw new Error('Uma conta com pagamentos não pode ter seu valor ou tipo alterado.');
    return tx.lancamentoFinanceiro.update({
      where: { lancamentofinanceiroid: id },
      data: {
        tipo: b.tipo === "SAIDA" ? "SAIDA" : b.tipo === "ENTRADA" ? "ENTRADA" : atual.tipo,
        descricao: b.descricao ?? atual.descricao,
        documento: b.documento !== undefined ? b.documento || null : atual.documento,
        valor: b.valor !== undefined ? Number(b.valor) : atual.valor,
        dataCompetencia: b.dataCompetencia !== undefined ? parseDate(b.dataCompetencia) || atual.dataCompetencia : atual.dataCompetencia,
        dataVencimento: b.dataVencimento !== undefined ? parseDate(b.dataVencimento) : atual.dataVencimento,
        formaPagamento: b.formaPagamento !== undefined ? b.formaPagamento || null : atual.formaPagamento,
        favorecido: b.favorecido !== undefined ? b.favorecido || null : atual.favorecido,
        observacoes: b.observacoes !== undefined ? b.observacoes || null : atual.observacoes,
        clienteId: b.clienteId !== undefined ? (b.clienteId ? Number(b.clienteId) : null) : atual.clienteId,
        categoriaFinanceiraId: b.categoriaFinanceiraId !== undefined ? (b.categoriaFinanceiraId ? Number(b.categoriaFinanceiraId) : null) : atual.categoriaFinanceiraId,
        contaFinanceiraId: b.contaFinanceiraId !== undefined ? (b.contaFinanceiraId ? Number(b.contaFinanceiraId) : null) : atual.contaFinanceiraId,
      },
    });
    });
    res.json(dado);
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error instanceof Error ? error.message : "Erro ao atualizar conta." });
  }
};

export const baixar = async(req:Request,res:Response):Promise<void>=>{
 try{res.json(await movimentarConta(idParam(req.params.id),req.empresaId as number,req.body));}
 catch(error:any){res.status(400).json({error:error.message||'Erro ao registrar pagamento.'});}
};
export const reabrir = async(req:Request,res:Response):Promise<void>=>{
 try{res.json(await movimentarConta(idParam(req.params.id),req.empresaId as number,req.body,true));}
 catch(error:any){res.status(400).json({error:error.message||'Erro ao estornar pagamento.'});}
};

export const cancelar = async (req: Request, res: Response): Promise<void> => {
  try {
    const atual=await prisma.lancamentoFinanceiro.findFirst({where:{lancamentofinanceiroid:idParam(req.params.id),empresaId:req.empresaId as number}});
    if(["NOTA_FISCAL","COMPRA","OBRA"].includes(atual?.origem||"")){res.status(400).json({error:"Cancele o documento de origem para cancelar esta conta."});return;}
    if(!atual || Number(atual.valorPago)>0){res.status(400).json({error:'Estorne os pagamentos antes de cancelar a conta.'});return;}
    const resultado = await prisma.lancamentoFinanceiro.updateMany({
      where: { lancamentofinanceiroid: idParam(req.params.id), empresaId: req.empresaId as number, valorPago: 0 },
      data: { status: "CANCELADO" },
    });
    if (resultado.count === 0) {
      res.status(404).json({ error: "Lançamento não encontrado" });
      return;
    }
    const dado = await prisma.lancamentoFinanceiro.findFirst({ where: { lancamentofinanceiroid: idParam(req.params.id), empresaId: req.empresaId as number } });
    res.json(dado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao cancelar lançamento" });
  }
};

export const excluir = async (req: Request, res: Response): Promise<void> => {
  try {
    const atual = await prisma.lancamentoFinanceiro.findFirst({ where: { lancamentofinanceiroid: idParam(req.params.id), empresaId: req.empresaId as number } });
    if (!atual) {
      res.status(404).json({ error: "Lançamento não encontrado" });
      return;
    }
    if (atual.origem !== "MANUAL" || Number(atual.valorPago)>0 || await prisma.pagamentoFinanceiro.count({where:{lancamentoId:atual.lancamentofinanceiroid}})) {
      res.status(400).json({ error: "Lançamentos originados de proposta não são excluídos. Cancele o lançamento se necessário." });
      return;
    }
    await prisma.lancamentoFinanceiro.delete({ where: { lancamentofinanceiroid: atual.lancamentofinanceiroid } });
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao excluir lançamento" });
  }
};

export const categorias = async (req: Request, res: Response): Promise<void> => {
  try {
    const empresaId = req.empresaId as number;
    await garantirCategoriasPadrao(empresaId);
    res.json(await prisma.categoriaFinanceira.findMany({ where: { empresaId }, orderBy: [{ tipo: "asc" }, { nome: "asc" }] }));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao listar categorias" });
  }
};

export const criarCategoria = async (req: Request, res: Response): Promise<void> => {
  try {
    const tipo = req.body.tipo === "SAIDA" ? "SAIDA" : "ENTRADA";
    const nome = String(req.body.nome || "").trim();
    if (!nome) {
      res.status(400).json({ error: "Informe o nome da categoria." });
      return;
    }
    const dado = await prisma.categoriaFinanceira.create({
      data: { empresaId: req.empresaId as number, nome, tipo, descricao: req.body.descricao || null, cor: req.body.cor || null },
    });
    res.status(201).json(dado);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error?.code === "P2002" ? "Esta categoria já existe." : "Erro ao criar categoria" });
  }
};

export const contas = async (req: Request, res: Response): Promise<void> => {
  try {
    const empresaId = req.empresaId as number;
    const dados = await prisma.contaFinanceira.findMany({ where: { empresaId }, orderBy: [{ ativo: "desc" }, { nome: "asc" }] });
    const pagos = await prisma.pagamentoFinanceiro.findMany({where:{empresaId,estornadoEm:null},include:{lancamento:{select:{tipo:true}}}});
    res.json(dados.map((conta) => {
      let saldo = Number(conta.saldoInicial || 0);
      for (const p of pagos) {
        if (p.contaFinanceiraId !== conta.contafinanceiraid) continue;
        saldo += p.lancamento.tipo === "ENTRADA" ? Number(p.valor) : -Number(p.valor);
      }
      return { ...conta, saldoAtual: saldo };
    }));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao listar contas" });
  }
};

export const criarConta = async (req: Request, res: Response): Promise<void> => {
  try {
    const nome = String(req.body.nome || "").trim();
    if (!nome) {
      res.status(400).json({ error: "Informe o nome da conta." });
      return;
    }
    const tipos = ["BANCO", "CAIXA", "CARTEIRA"];
    const tipo = tipos.includes(req.body.tipo) ? req.body.tipo : "BANCO";
    const dado = await prisma.contaFinanceira.create({
      data: {
        empresaId: req.empresaId as number,
        nome,
        tipo,
        banco: req.body.banco || null,
        agencia: req.body.agencia || null,
        conta: req.body.conta || null,
        saldoInicial: Number(req.body.saldoInicial || 0),
      },
    });
    res.status(201).json(dado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar conta financeira" });
  }
};

export const sincronizarFaturadas = async (req: Request, res: Response): Promise<void> => {
  try {
    const quantidade = await sincronizarTodasPropostasFaturadas(req.empresaId as number, req.configuracaoSistema?.perfil === "QAP");
    res.json({ success: true, quantidade });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao sincronizar propostas faturadas" });
  }
};

export const importarProposta = async (req: Request, res: Response): Promise<void> => {
  try {
    const propostaId = idParam(req.params.id);
    const empresaId = req.empresaId as number;
    const proposta = await prisma.proposta.findFirst({
      where: { propostaid: propostaId, empresaId },
      include: { cliente: true },
    });
    if (!proposta) {
      res.status(404).json({ error: "Proposta não encontrada" });
      return;
    }
    const qap = req.configuracaoSistema?.perfil === "QAP";
    if (!propostaGeraRecebivel(proposta.status, qap)) {
      res.status(400).json({ error: qap ? "A entrada financeira é gerada a partir da aprovação da proposta." : "A entrada financeira só é gerada quando a proposta estiver FATURADA." });
      return;
    }
    const lancamento = await sincronizarPropostaFaturada(propostaId, empresaId, undefined, false, qap);
    res.json(lancamento);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao importar proposta para o financeiro" });
  }
};

const categoriasDre = {
  receita: { nome: "Outras receitas", tipo: "ENTRADA" },
  financeiro: { nome: "Aportes e empréstimos", tipo: "ENTRADA" },
  custos: { nome: "Custos dos projetos", tipo: "SAIDA" },
  despesas: { nome: "Despesas operacionais", tipo: "SAIDA" },
  impostos: { nome: "Impostos e taxas", tipo: "SAIDA" },
  pessoal: { nome: "Gastos pessoais e retiradas", tipo: "SAIDA" },
  saidaFinanceira: { nome: "Amortizações e transferências", tipo: "SAIDA" },
} as const;

async function acessoDre(req: Request) {
  return req.empresaId === 3 && Boolean(await prisma.empresa.findFirst({
    where: { empresaid: 3, slug: "ceo" }, select: { empresaid: true },
  }));
}

export const alterarValoresEmLote = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!await acessoDre(req)) { res.sendStatus(404); return; }
    const empresaId = req.empresaId as number;
    const { itens, valorCentavos } = req.body ?? {};
    if (!Number.isSafeInteger(valorCentavos) || valorCentavos <= 0 || valorCentavos > 99999999999999 ||
        !Array.isArray(itens) || !itens.length || itens.length > 120 ||
        itens.some(item => !Number.isSafeInteger(item?.id) || item.id <= 0 ||
          typeof item.versao !== "string" || !Number.isFinite(Date.parse(item.versao))) ||
        new Set(itens.map(item => item.id)).size !== itens.length) {
      res.status(422).json({ error: "Selecione até 120 contas e informe um valor por lançamento maior que zero." });
      return;
    }
    const ids: number[] = itens.map(item => item.id);
    const versoes = new Map<number, number>(itens.map(item => [item.id, Date.parse(item.versao)]));
    const qtd = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "lancamentofinanceiroid" FROM "LancamentoFinanceiro"
        WHERE "empresaId" = ${empresaId} AND "lancamentofinanceiroid" IN (${Prisma.join(ids)})
        ORDER BY "lancamentofinanceiroid" FOR UPDATE`;
      const selecionados = await tx.lancamentoFinanceiro.findMany({
        where: { empresaId, lancamentofinanceiroid: { in: ids }, origem: "MANUAL", status: "ABERTO",
          valorPago: 0, pagamentos: { none: {} } },
        select: { lancamentofinanceiroid: true, updatedAt: true, tipo: true },
      });
      if (selecionados.length !== ids.length || selecionados.some(item =>
          item.updatedAt.getTime() !== versoes.get(item.lancamentofinanceiroid) ||
          item.tipo !== selecionados[0].tipo)) return null;
      const valor = new Prisma.Decimal(valorCentavos).div(100);
      const resultado = await tx.lancamentoFinanceiro.updateMany({
        where: { empresaId, lancamentofinanceiroid: { in: ids }, valor: { not: valor } }, data: { valor },
      });
      return resultado.count;
    });
    if (qtd === null) {
      res.status(409).json({ error: "A seleção mudou ou contém contas incompatíveis. Atualize a lista e selecione contas manuais em aberto, sem baixas, do mesmo tipo." });
      return;
    }
    res.json({ atualizados: qtd });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível salvar a alteração em massa." });
  }
};

export const dre = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!await acessoDre(req)) { res.sendStatus(404); return; }
    const mes = req.query.mes;
    if (typeof mes !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) {
      res.status(400).json({ error: "Selecione um mês válido." });
      return;
    }

    const [ano, numeroMes] = mes.split("-").map(Number);
    const mesAnterior = new Date(Date.UTC(ano, numeroMes - 2, 1)).toISOString().slice(0, 7);
    // A janela cobre datas de competência em UTC e baixas no fuso de São Paulo.
    const inicio = new Date(Date.UTC(ano, numeroMes - 2, 1));
    const fim = new Date(Date.UTC(ano, numeroMes, 1, 4));
    const periodo = { gte: inicio, lt: fim };
    const empresaId = req.empresaId as number;
    const janelaSaidas = { gte: new Date(Date.UTC(ano, numeroMes - 1, 1)), lt: fim };
    const [lancamentos, pagamentos, pendentes, saidas] = await Promise.all([
      prisma.lancamentoFinanceiro.findMany({
        where: { empresaId, status: { not: "CANCELADO" }, dataCompetencia: periodo },
        select: { lancamentofinanceiroid: true, descricao: true, tipo: true, valor: true,
          dataCompetencia: true, origem: true, categoria: { select: { nome: true } } },
        orderBy: [{ dataCompetencia: "desc" }, { lancamentofinanceiroid: "desc" }],
      }),
      prisma.pagamentoFinanceiro.findMany({
        where: { empresaId, OR: [{ dataPagamento: periodo }, { estornadoEm: periodo }] },
        select: { valor: true, dataPagamento: true, estornadoEm: true, motivoEstorno: true,
          pagamentofinanceiroid: true,
          lancamento: { select: { lancamentofinanceiroid: true, descricao: true, tipo: true, categoria: { select: { nome: true } } } } },
      }),
      prisma.lancamentoFinanceiro.findMany({
        where: { empresaId, status: "ABERTO", dataVencimento: periodo },
        select: { lancamentofinanceiroid: true, descricao: true, tipo: true, valor: true, valorPago: true, dataVencimento: true },
      }),
      prisma.lancamentoFinanceiro.findMany({
        where: { empresaId, tipo: "SAIDA", OR: [
          { createdAt: janelaSaidas }, { dataCompetencia: janelaSaidas }, { dataVencimento: janelaSaidas },
        ] },
        select: { lancamentofinanceiroid: true, descricao: true, valor: true, valorPago: true,
          status: true, createdAt: true, dataCompetencia: true, dataVencimento: true },
        orderBy: [{ dataVencimento: "asc" }, { lancamentofinanceiroid: "asc" }],
      }),
    ]);

    const caixa = { recebido: 0, pago: 0, pessoal: 0 };
    const movimentosCaixa = [];
    for (const pagamento of pagamentos) {
      for (const movimento of eventos([pagamento])) {
        if (dataLocal(movimento.data).slice(0, 7) !== mes) continue;
        const valor = Math.sign(movimento.valor) * centavos(Math.abs(movimento.valor));
        movimentosCaixa.push({
          pagamentoId: pagamento.pagamentofinanceiroid,
          lancamentoId: pagamento.lancamento.lancamentofinanceiroid,
          descricao: pagamento.lancamento.descricao,
          tipo: movimento.tipo, valor, data: dataLocal(movimento.data),
          estorno: valor < 0, baixaValida: !pagamento.estornadoEm,
          pessoal: pagamento.lancamento.categoria?.nome === categoriasDre.pessoal.nome,
          dataOriginal: dataLocal(pagamento.dataPagamento),
          motivo: valor < 0 ? pagamento.motivoEstorno : null,
        });
        if (movimento.tipo === "ENTRADA") caixa.recebido += valor;
        else {
          caixa.pago += valor;
          if (pagamento.lancamento.categoria?.nome === categoriasDre.pessoal.nome) caixa.pessoal += valor;
        }
      }
    }

    res.json({
      mesAnterior, caixa, movimentosCaixa,
      saidasMes: saidas.map(saida => ({
        id: saida.lancamentofinanceiroid, descricao: saida.descricao, status: saida.status,
        valor: centavos(saida.valor), pago: centavos(saida.valorPago),
        saldo: saida.status === "ABERTO" ? centavos(saldoConta(saida.valor, saida.valorPago)) : 0,
        cadastro: dataLocal(saida.createdAt), competencia: vencimentoDia(saida.dataCompetencia),
        vencimento: saida.dataVencimento ? vencimentoDia(saida.dataVencimento) : null,
      })).filter(saida => [saida.cadastro, saida.competencia, saida.vencimento].some(data => data?.startsWith(mes))),
      pendentesCaixa: pendentes.flatMap(lancamento => {
        const data = vencimentoDia(lancamento.dataVencimento!);
        const saldo = centavos(saldoConta(lancamento.valor, lancamento.valorPago));
        return data.startsWith(mes) && saldo > 0 ? [{
          lancamentoId: lancamento.lancamentofinanceiroid, descricao: lancamento.descricao,
          tipo: lancamento.tipo, data, valor: saldo,
        }] : [];
      }),
      lancamentos: lancamentos.map(lancamento => ({
        id: lancamento.lancamentofinanceiroid,
        descricao: lancamento.descricao,
        tipo: lancamento.tipo,
        valor: centavos(lancamento.valor),
        data: vencimentoDia(lancamento.dataCompetencia),
        categoria: lancamento.categoria?.nome,
        classificavel: lancamento.tipo === "SAIDA" || lancamento.origem === "MANUAL",
      })).filter(lancamento => [mes, mesAnterior].includes(lancamento.data.slice(0, 7))),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível carregar o resultado do mês." });
  }
};

export const classificarDre = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!await acessoDre(req)) { res.sendStatus(404); return; }
    const id = idParam(req.params.id);
    const grupo = req.body?.grupo;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof grupo !== "string" || !Object.prototype.hasOwnProperty.call(categoriasDre, grupo)) {
      res.status(400).json({ error: "Escolha uma classificação válida." });
      return;
    }
    const empresaId = req.empresaId as number;
    const { nome, tipo } = categoriasDre[grupo as keyof typeof categoriasDre];
    const alterado = await prisma.$transaction(async tx => {
      const where = {
        lancamentofinanceiroid: id, empresaId, tipo, status: { not: "CANCELADO" as const },
        ...(tipo === "ENTRADA" ? { origem: "MANUAL" as const } : {}),
      };
      const lancamento = await tx.lancamentoFinanceiro.findFirst({ where, select: { lancamentofinanceiroid: true } });
      if (!lancamento) return false;
      const categoria = await tx.categoriaFinanceira.upsert({
        where: { empresaId_nome_tipo: { empresaId, nome, tipo } },
        update: { ativo: true },
        create: { empresaId, nome, tipo },
      });
      const resultado = await tx.lancamentoFinanceiro.updateMany({
        where, data: { categoriaFinanceiraId: categoria.categoriafinanceiraid },
      });
      return resultado.count === 1;
    });
    if (!alterado) { res.status(404).json({ error: "Lançamento indisponível para essa classificação." }); return; }
    res.sendStatus(204);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Não foi possível salvar a classificação. Tente novamente." });
  }
};
