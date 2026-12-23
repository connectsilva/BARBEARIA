const CATEGORIAS = {
  receita: ['Outras receitas', 'Venda de produtos', 'Serviços'],
  despesa: ['Aluguel', 'Água', 'Energia', 'Internet', 'Produtos', 'Materiais', 'Manutenção', 'Impostos', 'Outras despesas']
};
const total = l => l.reduce((t, x) => t + Math.round(x.valor * 100), 0) / 100;
const formasPagas = () => formas.filter(x => x !== 'Fiado');
const selecao = (nome, rotulo, itens, atual, vazio = 'Escolha') => `<label>${rotulo}<select name="${nome}" id="${nome}" ${vazio === 'Escolha' ? 'required' : ''}><option value="">${vazio}</option>${[...new Set([...itens, atual].filter(Boolean))].map(x => `<option ${x === atual ? 'selected' : ''}>${limpar(x)}</option>`).join('')}</select></label>`;
const VALOR = 'type="number" inputmode="decimal" min="0.01" step="0.01" required';

function telaFinanceiro(tipo, id) {
  if (CATEGORIAS[tipo]) return formLancamento(tipo, dados[tipo + 's'].find(x => x.id === +id));
  const hoje = diaISO(new Date());
  const geral = total(dados.receitas.filter(x => x.data <= hoje)) - total(dados.despesas.filter(x => x.data <= hoje));
  $('#tela').innerHTML = `<h1>Financeiro</h1><div class="saldo"><small>Saldo atual</small><span class="valor">${moeda(geral)}</span></div>
  <div class="atalhos"><a class="botao" href="#financeiro/receita/novo">Registrar receita</a><a class="botao" href="#financeiro/despesa/novo">Registrar despesa</a></div>
  <label class="busca">De<input type="date" id="de" value="${hoje.slice(0, 8)}01"></label><label>Até<input type="date" id="ate" value="${hoje}"></label>
  ${selecao('cat', 'Categoria', [...CATEGORIAS.receita, ...CATEGORIAS.despesa], '', 'Todas')}${selecao('fp', 'Forma de pagamento', formasPagas(), '', 'Todas')}<div id="resultado"></div>`;
  const filtrar = () => {
    const ok = x => x.data >= $('#de').value && x.data <= ($('#ate').value || '9999') && (!$('#cat').value || x.categoria === $('#cat').value) && (!$('#fp').value || x.forma === $('#fp').value);
    const r = dados.receitas.filter(ok), d = dados.despesas.filter(ok), todos = [...r.map(x => ({ ...x, tipo: 'receita' })), ...d.map(x => ({ ...x, tipo: 'despesa' }))].sort((a, b) => b.data.localeCompare(a.data));
    const dias = [...new Set(todos.map(x => x.data))].map(dia => [dataBR(dia), `+${moeda(total(r.filter(x => x.data === dia)))} / -${moeda(total(d.filter(x => x.data === dia)))}`]);
    const porForma = [...new Set(todos.map(x => x.forma))].map(f => [f || 'Sem forma', `+${moeda(total(r.filter(x => x.forma === f)))} / -${moeda(total(d.filter(x => x.forma === f)))}`]);
    $('#resultado').innerHTML = `<div class="grade">${cartao('Faturamento', moeda(total(r)))}${cartao('Despesas', moeda(total(d)))}${cartao('Lucro estimado', moeda(total(r) - total(d)))}</div>
    <h2>Por forma de pagamento</h2>${lista(porForma, 'Sem movimentações.')}<h2>Fluxo de caixa</h2>${lista(dias, 'Sem movimentações.')}
    <h2>Lançamentos</h2><div class="lista">${todos.map(x => { const corpo = `<span>${limpar(x.descricao || x.categoria)}<small>${dataBR(x.data)}, ${limpar(x.categoria)}${x.origem ? ', automático' : ''}</small></span><strong>${x.tipo === 'receita' ? '+' : '-'}${moeda(x.valor)}</strong>`;
      return x.origem ? `<div class="card">${corpo}</div>` : `<a class="card" href="#financeiro/${x.tipo}/${x.id}">${corpo}</a>`; }).join('') || '<p class="card vazio">Nada no período.</p>'}</div>`;
  };
  ['de', 'ate', 'cat', 'fp'].forEach(i => $('#' + i).onchange = filtrar);
  filtrar();
}

function formLancamento(tipo, item) {
  const tabela = tipo + 's';
  if (item?.origem) return location.replace('#financeiro');
  $('#tela').innerHTML = `<h1>${item ? 'Editar' : 'Registrar'} ${tipo}</h1><form class="card">
  ${campo('valor', 'Valor (R$)', item?.valor, VALOR)}${campo('data', 'Data', item?.data || diaISO(new Date()), `type="date" max="${diaISO(new Date())}" required`)}
  ${selecao('categoria', 'Categoria', CATEGORIAS[tipo].filter(c => c !== 'Serviços'), item?.categoria)}${selecao('forma', 'Forma de pagamento', formasPagas(), item?.forma)}
  ${campo('descricao', 'Descrição', item?.descricao, 'maxlength="80"')}<button class="botao">Salvar</button>${item ? '<button type="button" class="botao" id="excluir">Excluir</button>' : ''}<a class="botao" href="#financeiro">Voltar</a><p id="status" role="status"></p></form>`;
  aoEnviar(async f => {
    const novo = { valor: +f.valor.value, data: f.data.value, categoria: f.categoria.value, forma: f.forma.value, descricao: f.descricao.value.trim() };
    if (!(novo.valor > 0) || !novo.data || !novo.categoria || !novo.forma) throw new Error('Preencha valor, data, categoria e forma.');
    const igual = !item && dados[tabela].some(x => !x.origem && ['valor', 'data', 'categoria', 'forma', 'descricao'].every(k => x[k] === novo[k]));
    if (igual && !confirm('Já existe um lançamento idêntico. Registrar outro?')) throw new Error('Lançamento não repetido.');
    item ? await BD.editar(tabela, item.id, novo) : await BD.cadastrar(tabela, novo);
    location.hash = 'financeiro';
  });
  if (item) $('#excluir').onclick = e => botaoAcao(e.target, 'Excluir este lançamento?', async () => { await BD.excluir(tabela, item.id); location.hash = 'financeiro'; });
}
