const soma = (l, f) => Math.round(l.reduce((t, x) => t + f(x) * 100, 0)) / 100;
// Cada relatório: [título, colunas, função(período) => linhas, colunas em dinheiro, coluna do gráfico]
const RELATORIOS = {
  faturamento: ['Faturamento', ['Data', 'Categoria', 'Forma', 'Valor'], p => dados.receitas.filter(p).map(x => [x.data, x.categoria, x.forma, x.valor]), [3], 3],
  lucro: ['Lucro estimado', ['Data', 'Receitas', 'Despesas', 'Lucro'], p => [...new Set([...dados.receitas, ...dados.despesas].filter(p).map(x => x.data))].map(d => {
    const r = somar(dados.receitas, d, d), s = somar(dados.despesas, d, d); return [d, r, s, soma([r, -s], v => v)]; }), [1, 2, 3], 3],
  despesas: ['Despesas', ['Data', 'Categoria', 'Forma', 'Valor'], p => dados.despesas.filter(p).map(x => [x.data, x.categoria, x.forma, x.valor]), [3], 3],
  atendimentos: ['Atendimentos', ['Data', 'Cliente', 'Serviço', 'Pagamento', 'Status', 'Valor'], p => dados.atendimentos.filter(p).map(a => [a.data, nomeCliente(a.clienteId), nomeServico(a.servicoId), a.forma, a.status === 'concluido' ? 'Concluído' : 'Cancelado', a.valor]), [5]],
  servicos: ['Serviços', ['Serviço', 'Quantidade', 'Total'], p => dados.servicos.map(s => { const l = dados.atendimentos.filter(a => p(a) && a.status === 'concluido' && a.servicoId === s.id); return [s.nome, l.length, soma(l, a => a.valor)]; }), [2], 1],
  clientes: ['Clientes', ['Cliente', 'Telefone', 'Visitas no período', 'Gasto no período'], p => dados.clientes.map(c => { const l = resumoCliente(c.id).h.filter(p); return [c.nome, c.telefone, l.length, soma(l, a => a.valor)]; }), [3]],
  estoque: ['Estoque', ['Produto', 'Atual', 'Mínimo', 'Entradas', 'Saídas'], p => dados.produtos.map(x => { const m = dados.movimentos.filter(m => p(m) && !m.estornado && m.produtoId === x.id), q = e => m.filter(m => (m.tipo === 'Entrada') === e).reduce((t, m) => t + m.qtd, 0); return [x.nome, x.quantidade, x.estoqueMinimo, q(true), q(false)]; }), []],
  fidelidade: ['Fidelidade', ['Cliente', 'Cortes no período', 'Ciclo atual', 'Prêmios disponíveis'], p => dados.clientes.map(c => { const f = fidelidade(c.id); return [c.nome, f.cortes.filter(p).length, `${f.progresso}/${regras.meta}`, f.premios]; }), []],
  recompensas: ['Recompensas', ['Data', 'Cliente', 'Recompensa'], p => dados.recompensas.filter(r => p(r) && valeAtendimento(r)).map(r => [r.data, nomeCliente(r.clienteId), r.premio]), []],
  fiado: ['Fiado', ['Data', 'Cliente', 'Valor', 'Pago', 'Saldo'], p => dados.fiados.filter(p).map(f => [f.data, nomeCliente(f.clienteId), f.valor, total(f.pagamentos), devido(f)]), [2, 3, 4]],
  caixa: ['Fechamento de caixa', ['Data', 'Forma', 'Esperado', 'Informado', 'Diferença'], p => dados.caixas.filter(c => c.fechadoEm && p(c)).flatMap(c => c.fechamento.map(x => [c.data, x.forma, x.esperado, x.informado ?? '', x.informado == null ? '' : soma([x.informado, -x.esperado], v => v)])), [2, 3, 4]]
};

function montarRelatorio(chave, de, ate) {
  const [titulo, colunas, gerar, dinheiro, grafico_] = RELATORIOS[chave];
  const linhas = gerar(x => x.data >= de && x.data <= ate).sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'pt-BR'));
  const texto = linhas.map(l => l.map((v, i) => dinheiro.includes(i) && v !== '' ? moeda(v) : /^\d{4}-\d\d-\d\d$/.test(v) ? dataBR(v) : String(v ?? '')));
  const totais = dinheiro.map(i => `${colunas[i]}: ${moeda(soma(linhas, l => +l[i] || 0))}`);
  return { titulo, colunas, linhas, texto, totais, grafico_, periodo: `${dataBR(de)} a ${dataBR(ate)}` };
}

function exportarExcel(r) {
  if (!window.XLSX) throw new Error('Exportação indisponível sem internet.');
  const aba = XLSX.utils.aoa_to_sheet([r.colunas, ...r.linhas.map(l => l.map((v, i) => i === 0 && /^\d{4}-/.test(v) ? dataBR(v) : v))]);
  aba['!cols'] = r.colunas.map(() => ({ wch: 20 }));
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, aba, r.titulo.slice(0, 31));
  XLSX.writeFile(livro, r.titulo + '.xlsx');
}

function exportarPDF(r) {
  if (!window.jspdf) throw new Error('Exportação indisponível sem internet.');
  const doc = new jspdf.jsPDF();
  let x = 14;
  if (barbearia.logo) { const p = doc.getImageProperties(barbearia.logo), e = 20 / Math.max(p.width, p.height); doc.addImage(barbearia.logo, 'PNG', x, 10, p.width * e, p.height * e); x = 40; }
  doc.setFontSize(16); doc.text(barbearia.nome || 'Barber Pro', x, 18);
  doc.setFontSize(11); doc.text(`${r.titulo}, ${r.periodo}`, x, 26);
  doc.autoTable({ startY: 36, head: [r.colunas], body: r.texto, headStyles: { fillColor: [28, 28, 32], textColor: [201, 162, 75] } });
  if (r.totais.length) doc.autoTable({ body: r.totais.map(t => [t]), theme: 'plain' });
  doc.save(r.titulo + '.pdf');
}

function telaRelatorios() {
  const hoje = diaISO(new Date());
  $('#tela').innerHTML = `<h1>Relatórios</h1><div class="filtros"><label>Relatório<select id="tipo">${Object.entries(RELATORIOS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
  <label>De<input type="date" id="de" value="${hoje.slice(0, 8)}01"></label><label>Até<input type="date" id="ate" value="${hoje}"></label>
  <div class="atalhos"><button class="botao" id="pdf">Exportar PDF</button><button class="botao" id="excel">Exportar Excel</button><button class="botao" onclick="print()">Imprimir</button></div></div><p id="status" role="status"></p><div id="resultado"></div>`;
  let r;
  const gerar = () => {
    r = montarRelatorio($('#tipo').value, $('#de').value, $('#ate').value || '9999-12-31');
    $('#status').textContent = '';
    $('#resultado').innerHTML = `<h2>${limpar(barbearia.nome || 'Barber Pro')}: ${r.titulo}</h2><p class="vazio">${r.periodo}</p>${r.totais.map(t => `<p><strong>${t}</strong></p>`).join('')}
    <div class="grafico" ${r.grafico_ == null || !r.linhas.length || !window.Chart ? 'hidden' : ''}><canvas id="grafico"></canvas></div>
    <div class="tabela">${r.texto.length ? `<table><tr>${r.colunas.map(c => `<th>${c}</th>`).join('')}</tr>${r.texto.map(l => `<tr>${l.map(v => `<td>${limpar(v)}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="card vazio">Sem dados neste período.</p>'}</div>`;
    grafico?.destroy(); grafico = null;
    if (r.grafico_ == null || !r.linhas.length || !window.Chart) return;
    const grupos = {};
    r.linhas.forEach((l, i) => grupos[r.texto[i][0]] = (grupos[r.texto[i][0]] || 0) + l[r.grafico_]);
    grafico = new Chart($('#grafico'), { type: 'bar', data: { labels: Object.keys(grupos), datasets: [{ label: r.colunas[r.grafico_], data: Object.values(grupos), backgroundColor: '#c9a24b' }] }, options: { maintainAspectRatio: false } });
  };
  ['tipo', 'de', 'ate'].forEach(i => $('#' + i).onchange = gerar);
  const baixar = fn => () => { try { fn(r); } catch (e) { $('#status').textContent = e.message; } };
  $('#pdf').onclick = baixar(exportarPDF); $('#excel').onclick = baixar(exportarExcel);
  gerar();
}
