import { lerModeloJose, nomeModeloJose } from "./modeloMedicaoJose.service";
import { detectarPlanilha, validarXlsx } from "./planilhasMedicaoJose.service";
import { dinheiro, numero, texto } from "./obras.service";

const modelo = {
  0: { cabecalho: 1, item: "A", etapa: 0, descricao: "B", unidade: 0,
    quantidade: 0, valor: "C", tipoValor: "total", colunasMedicoes: "D", exigirPercentual: true },
};

export async function lerAvancosJose(empresaId: number, arquivo: unknown) {
  if (empresaId !== 5) throw Error("Importação de avanços exclusiva da ConstruArty.");
  const modeloAtual = await lerModeloJose(arquivo);
  if (modeloAtual) {
    if (!modeloAtual.some(item => item.atual !== undefined)) throw Error("Preencha a porcentagem acumulada de pelo menos um item.");
    return modeloAtual.filter(item => item.atual !== undefined).map(item => ({
      codigo: item.codigo, chave: item.codigo.toLowerCase(), nome: nomeModeloJose(item),
      valor: item.valor, atual: item.atual!,
    }));
  }
  const planilha = await detectarPlanilha(validarXlsx(arquivo), modelo);
  const aba = planilha.abas[0];
  if (!planilha.valida || planilha.abas.length !== 1 || !aba?.itens.length) {
    throw Error("Use uma aba com as colunas Item, Descrição, Valor e Porcentagem.");
  }
  const cabecalho = aba.amostra?.find(linha => linha.linha === 1)?.celulas;
  const esperado = ["item", "descricao", "valor", "porcentagem"];
  if (esperado.some((nome, i) => cabecalho?.find(c => c.coluna === "ABCD"[i])?.valor
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() !== nome)) {
    throw Error("O cabeçalho deve ser Item, Descrição, Valor e Porcentagem, nessa ordem.");
  }
  const vistos = new Set<string>();
  return aba.itens.map(item => {
    const codigo = texto(item.item, "código do item", 60);
    if (codigo.includes("·")) throw Error("Código de item inválido.");
    const chave = codigo.toLowerCase();
    if (vistos.has(chave)) throw Error("Item repetido na planilha: " + codigo);
    vistos.add(chave);
    return {
      codigo, chave, nome: codigo + " · " + texto(item.descricao, "descrição", 230),
      valor: dinheiro(numero(item.valor, 0.01)),
      atual: Math.round(numero(item.percentuais["1"], 0, 100) * 100) / 100,
    };
  });
}

export async function aplicarAvancosJose(
  db: any, obra: any, base: Array<{ etapaId: number; atual: number }>, linhas: Awaited<ReturnType<typeof lerAvancosJose>>,
  valorAditivoConfirmado: unknown, usuarioId?: number,
) {
  if (obra.empresaId !== 5 || !await db.empresa.findFirst({ where: { empresaid: 5, slug: "construarty", ativo: true }, select: { empresaid: true } })) {
    throw Error("Obra fora da ConstruArty.");
  }
  const etapas: typeof obra.etapas = [...obra.etapas];
  const porCodigo = new Map<string, typeof etapas>();
  for (const etapa of etapas) {
    const codigo = (etapa.nome.includes(" · ") ? etapa.nome.split(" · ")[0] : String(etapa.id)).trim().toLowerCase();
    porCodigo.set(codigo, [...(porCodigo.get(codigo) ?? []), etapa]);
  }
  const itens = new Map(base.map(i => [i.etapaId, i.atual]));
  const novas = linhas.filter(linha => !porCodigo.has(linha.chave));
  const adicional = dinheiro(novas.reduce((s, l) => s + l.valor, 0));
  if (novas.length && Number(valorAditivoConfirmado) !== adicional) {
    throw Error("Novos itens: " + novas.map(l => l.codigo).join(", ") + ". Adicional ao contrato: R$ " +
      adicional.toFixed(2).replace(".", ",") + ". Confirme o aditivo no formulário.");
  }
  if (etapas.length + novas.length > 100) throw Error("O contrato comporta até 100 etapas.");
  for (const linha of linhas) {
    const candidatas = porCodigo.get(linha.chave) ?? [];
    if (candidatas.length > 1) throw Error("Código ambíguo no contrato: " + linha.codigo);
    let etapa = candidatas[0];
    if (etapa && dinheiro(Number(etapa.valor)) !== linha.valor) {
      throw Error("O valor do item " + linha.codigo + " difere do contrato. Confira o Excel.");
    }
    if (!etapa) {
      etapa = await db.etapaObra.create({ data: { obraId: obra.id, nome: linha.nome, valor: linha.valor } });
      etapas.push(etapa);
    }
    itens.set(etapa.id, linha.atual);
  }
  if (novas.length) {
    const valorContrato = dinheiro(etapas.reduce((s: number, e: any) => s + Number(e.valor), 0));
    await db.obra.update({ where: { id: obra.id }, data: { valorContrato } });
    await db.historicoObra.create({ data: {
      empresaId: obra.empresaId, obraId: obra.id, usuarioId, acao: "ADITIVO_MEDICAO_EXCEL",
      antes: { valorContrato: Number(obra.valorContrato) },
      depois: { valorContrato, itens: novas.map(l => l.codigo) },
    } });
  }
  return { etapas, itens: [...itens].map(([etapaId, atual]) => ({ etapaId, atual })) };
}
