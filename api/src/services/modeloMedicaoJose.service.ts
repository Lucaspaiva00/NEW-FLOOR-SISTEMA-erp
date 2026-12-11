import ExcelJS from "exceljs";
import { numeroPlanilha, validarXlsx } from "./planilhasMedicaoJose.service";

const abaModelo = "Medição ConstruArty";
const cabecalho = [
  "Item", "Etapa", "Descrição", "Unidade", "Valor contratado",
  "Incidência", "Acumulado anterior", "Porcentagem acumulada",
  "Avanço no período", "Valor no período", "Valor acumulado", "Saldo a medir",
];
const limite = 100;

export type LinhaModeloJose = {
  codigo: string; etapa: string; descricao: string; unidade?: string;
  valor: number; atual?: number;
};

type PeriodoModeloJose = {
  inicio: Date; fim: Date; vencimento: Date; status: string; valor: number;
  recebido: number; aReceber: number;
};

export async function gerarModeloJose(linhas: LinhaModeloJose[] = [], historico: PeriodoModeloJose[] = []) {
  const livro = new ExcelJS.Workbook();
  livro.calcProperties.fullCalcOnLoad = true;
  const aba = livro.addWorksheet(abaModelo, { views: [{ state: "frozen", ySplit: 3, xSplit: 1, showGridLines: false }] });
  aba.columns = [13, 25, 44, 13, 18, 15, 19, 20, 16, 18, 18, 18].map(width => ({ width }));
  aba.mergeCells("A1:H1");
  aba.mergeCells("I1:J1");
  aba.mergeCells("K1:L1");
  aba.getCell("A1").value = "ConstruArty | Escopo e medição de obra";
  aba.mergeCells("A2:L2");
  aba.getCell("A2").value = "Preencha as células azuis. Use o mesmo código em todas as medições. Informe o percentual acumulado (ex.: 25%).";
  aba.getRow(3).values = cabecalho;
  for (const n of [1, 3]) {
    const linha = aba.getRow(n);
    linha.height = n === 1 ? 28 : 32;
    linha.eachCell({ includeEmpty: true }, cell => {
      cell.font = { name: "Calibri", color: { argb: "FFFFFFFF" }, bold: true, size: n === 1 ? 14 : 11 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16324A" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  }
  const total = linhas.reduce((soma, linha) => soma + linha.valor, 0);
  const acumulado = linhas.reduce((soma, linha) => soma + Math.round(linha.valor * (linha.atual ?? 0)) / 100, 0);
  const moeda = '"R$" #,##0.00';
  aba.getCell("I1").value = "Total contratado";
  aba.getCell("K1").value = { formula: "SUM(E4:E103)", result: total };
  aba.getCell("K1").numFmt = moeda;
  for (let n = 4; n < 4 + limite; n++) {
    const linha = linhas[n - 4];
    if (linha) {
      aba.getRow(n).values = [linha.codigo, linha.etapa, linha.descricao, linha.unidade || "", linha.valor];
    }
    const valor = linha?.valor ?? 0;
    const anterior = (linha?.atual ?? 0) / 100;
    if (linha) {
      aba.getCell("G" + n).value = anterior;
      aba.getCell("H" + n).value = anterior;
    }
    const formulas: Record<string, [string, string | number]> = {
      F: [`IF(OR(E${n}="",SUM($E$4:$E$103)=0),"",E${n}/SUM($E$4:$E$103))`, total && linha ? valor / total : ""],
      I: [`IF(OR(E${n}="",H${n}=""),"",H${n}-G${n})`, linha ? 0 : ""],
      J: [`IF(I${n}="","",ROUND(E${n}*I${n},2))`, linha ? 0 : ""],
      K: [`IF(E${n}="","",ROUND(E${n}*IF(H${n}="",G${n},H${n}),2))`, linha ? Math.round(valor * anterior * 100) / 100 : ""],
      L: [`IF(E${n}="","",ROUND(E${n}-K${n},2))`, linha ? Math.round((valor - Math.round(valor * anterior * 100) / 100) * 100) / 100 : ""],
    };
    for (const [coluna, [formula, result]] of Object.entries(formulas)) aba.getCell(coluna + n).value = { formula, result };
    for (const coluna of ["A", "B", "C", "D", "E", "H"]) {
      const celula = aba.getCell(coluna + n);
      celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF3FB" } };
      celula.font = { name: "Calibri", color: { argb: "FF155A92" } };
    }
    aba.getCell("A" + n).numFmt = "@";
    for (const coluna of ["F", "G", "H", "I"]) aba.getCell(coluna + n).numFmt = "0.00%";
    for (const coluna of ["E", "J", "K", "L"]) aba.getCell(coluna + n).numFmt = moeda;
    aba.getCell("H" + n).dataValidation = {
      type: "decimal", operator: "between", allowBlank: true, formulae: [0, 1], showErrorMessage: true,
      errorTitle: "Percentual inválido", error: "Informe um percentual de 0% a 100%.",
    };
  }
  const resumo = aba.getRow(104);
  resumo.getCell("C").value = "TOTAL";
  for (const coluna of ["E", "J", "K", "L"]) {
    const celula = resumo.getCell(coluna);
    const result = { E: total, J: 0, K: acumulado, L: total - acumulado }[coluna];
    celula.value = { formula: `SUM(${coluna}4:${coluna}103)`, result };
    celula.numFmt = moeda;
  }
  resumo.font = { bold: true };
  aba.autoFilter = "A3:L103";
  if (historico.length) {
    const periodos = livro.addWorksheet("Histórico da obra", { views: [{ state: "frozen", ySplit: 1, showGridLines: false }] });
    periodos.columns = [14, 14, 16, 21, 18, 18, 18].map(width => ({ width }));
    periodos.addRow(["Início", "Fim", "Vencimento", "Status", "Valor medido", "Recebido", "A receber"]);
    periodos.getRow(1).font = { color: { argb: "FFFFFFFF" }, bold: true };
    periodos.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16324A" } };
    for (const periodo of historico) {
      periodos.addRow([periodo.inicio, periodo.fim, periodo.vencimento, periodo.status,
        periodo.valor, periodo.recebido, periodo.aReceber]);
    }
    for (const coluna of ["A", "B", "C"]) periodos.getColumn(coluna).numFmt = "dd/mm/yyyy";
    for (const coluna of ["E", "F", "G"]) periodos.getColumn(coluna).numFmt = moeda;
  }
  return Buffer.from(await livro.xlsx.writeBuffer());
}

export async function lerModeloJose(arquivo: unknown, exigirModelo = false) {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(validarXlsx(arquivo) as unknown as ExcelJS.Buffer);
  const aba = livro.getWorksheet(abaModelo);
  if (!aba && !exigirModelo) return null;
  if (!aba || cabecalho.some((nome, i) => aba.getRow(3).getCell(i + 1).text.trim() !== nome)) {
    throw Error("Baixe o Modelo Excel ConstruArty e mantenha os cabeçalhos originais.");
  }
  const linhas: LinhaModeloJose[] = [];
  const codigos = new Set<string>();
  aba.eachRow((linha, n) => {
    if (n < 4 || (n === 104 && linha.getCell("C").value === "TOTAL" &&
        ["A", "B", "D", "H"].every(coluna => !linha.getCell(coluna).text.trim()))) return;
    const [codigo, etapa, descricao, unidade, bruto, percentual] = ["A", "B", "C", "D", "E", "H"].map(c => linha.getCell(c));
    if ([codigo, etapa, descricao, unidade, bruto, percentual].every(c => !c.text.trim() && !c.formula)) return;
    const falha = (mensagem: string) => { throw Error("Linha " + n + ": " + mensagem); };
    const item = codigo.text.trim();
    const detalhe = descricao.text.trim() || etapa.text.trim();
    const chave = item.toLowerCase();
    if (linhas.length === limite) falha("o modelo aceita até 100 etapas.");
    if (!item || item.length > 60 || item.includes("·") || !detalhe) falha("informe um código válido e a descrição ou etapa.");
    if (codigos.has(chave)) falha("código repetido " + item + ".");
    const valor = numeroPlanilha(bruto.result ?? bruto.value);
    if (!Number.isFinite(valor) || Math.round(valor * 100) < 1) falha("informe um valor contratado positivo.");
    const raw = percentual.result ?? percentual.value;
    let atual: number | undefined;
    if ((raw != null && raw !== "") || percentual.formula) {
      const numero = numeroPlanilha(raw);
      atual = Math.round((typeof raw === "number" && percentual.numFmt?.includes("%") ? numero * 100 : numero) * 100) / 100;
      if (!Number.isFinite(atual) || atual < 0 || atual > 100) falha("informe um percentual acumulado de 0% a 100%.");
    }
    const nomeEtapa = etapa.text.trim();
    if (item.length + detalhe.length + nomeEtapa.length + 6 > 300) falha("reduza o texto da etapa ou da descrição.");
    codigos.add(chave);
    linhas.push({ codigo: item, etapa: nomeEtapa, descricao: detalhe, unidade: unidade.text.trim().slice(0, 80), valor: Math.round(valor * 100) / 100, atual });
  });
  if (!linhas.length) throw Error("Preencha pelo menos uma etapa no modelo Excel.");
  return linhas;
}

export function nomeModeloJose(linha: LinhaModeloJose) {
  const detalhe = linha.etapa && linha.etapa !== linha.descricao ? linha.etapa + " · " + linha.descricao : linha.descricao;
  return linha.codigo + " · " + detalhe;
}
