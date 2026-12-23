const CAT_PRODUTOS = ['Pomadas', 'Shampoos', 'Condicionadores', 'Lâminas', 'Navalhas', 'Luvas', 'Pós-barba', 'Gel', 'Máquinas', 'Outros materiais'];
const baixo = p => p.quantidade <= p.estoqueMinimo;

// Estoque, movimento e lançamento financeiro são gravados juntos. estornarId desfaz um movimento.
async function movimentar(mov, estornarId) {
  const db = await abrirBanco();
  return new Promise((ok, falha) => {
    const tx = db.transaction(['produtos', 'movimentos', 'receitas', 'despesas'], 'readwrite');
    const produtos = tx.objectStore('produtos'), movimentos = tx.objectStore('movimentos');
    let motivo;
    const parar = m => { motivo = new Error(m); tx.abort(); };
    const aplicar = (m, sinal, depois) => produtos.get(m.produtoId).onsuccess = e => {
      const p = e.target.result, q = p && p.quantidade + sinal * (m.tipo === 'Entrada' ? m.qtd : -m.qtd);
      if (!p || !Number.isInteger(m.qtd) || m.qtd < 1) return parar('Quantidade inválida.');
      if (q < 0) return parar('Estoque insuficiente.');
      produtos.put({ ...p, quantidade: q, ...(sinal > 0 && m.tipo === 'Entrada' ? { dataEntrada: m.data } : {}) });
      depois();
    };
    if (estornarId) movimentos.get(estornarId).onsuccess = e => {
      const m = e.target.result;
      if (!m || m.estornado) return parar('Movimento já estornado.');
      aplicar(m, -1, () => {
        movimentos.put({ ...m, estornado: true });
        if (m.lancamento) tx.objectStore(m.lancamento.tabela).delete(m.lancamento.id);
      });
    };
    else aplicar(mov, 1, () => movimentos.add({ ...mov }).onsuccess = e => {
      const id = e.target.result, valor = Math.round(mov.valorUnit * mov.qtd * 100) / 100;
      const tabela = mov.tipo === 'Venda' ? 'receitas' : mov.tipo === 'Entrada' && mov.forma ? 'despesas' : null;
      if (!tabela || !(valor > 0)) return;
      tx.objectStore(tabela).add({ data: mov.data, valor, forma: mov.forma, categoria: tabela === 'receitas' ? 'Venda de produtos' : 'Produtos', descricao: `${mov.tipo}: ${mov.qtd}x ${mov.nome}`, origem: 'estoque:' + id, criadoEm: new Date().toISOString() })
        .onsuccess = l => movimentos.put({ ...mov, id, lancamento: { tabela, id: l.target.result } });
    });
    tx.oncomplete = () => ok(); tx.onabort = () => falha(motivo || tx.error);
  });
}

const linhasMov = movs => movs.slice().reverse().map(m => `<div class="card"><span>${m.tipo} de ${m.qtd}: ${limpar(m.nome)}<small>${dataBR(m.data)} ${limpar(m.obs || '')}</small></span>${m.estornado ? '<small>Estornado</small>' : `<button class="estorno" data-estorno="${m.id}">Estornar</button>`}</div>`).join('') || '<p class="card vazio">Nenhuma movimentação.</p>';
const ligarEstornos = () => document.querySelectorAll('[data-estorno]').forEach(b => b.onclick = () => botaoAcao(b, 'Estornar este movimento e o lançamento ligado a ele?', () => movimentar(null, +b.dataset.estorno)));

function telaEstoque(arg, acao) {
  const p = dados.produtos.find(x => x.id === +arg);
  if (arg === 'novo' || (p && acao === 'editar')) return formProduto(p);
  if (p) return fichaProduto(p);
  $('#tela').innerHTML = `<h1>Estoque</h1><a class="botao" href="#estoque/novo">${icone('novo')}Novo produto</a>
  <label class="busca">Pesquisar<input type="search" id="busca" placeholder="Nome, categoria ou fornecedor"></label>
  <label class="marcar"><input type="checkbox" id="so-baixo">Só estoque baixo (${dados.produtos.filter(baixo).length})</label>
  <div id="resultado" class="lista"></div><h2>Movimentações</h2><div class="lista">${linhasMov(dados.movimentos)}</div><p id="status" role="status"></p>`;
  const filtrar = () => {
    const q = semAcento($('#busca').value);
    $('#resultado').innerHTML = dados.produtos.filter(x => semAcento(`${x.nome} ${x.categoria} ${x.fornecedor}`).includes(q) && (!$('#so-baixo').checked || baixo(x)))
      .map(x => `<a class="card ${baixo(x) ? 'alerta' : ''}" href="#estoque/${x.id}"><span>${limpar(x.nome)}<small>${limpar(x.categoria)}${baixo(x) ? ', estoque baixo' : ''}</small></span><strong>${x.quantidade}</strong></a>`).join('') || '<p class="card vazio">Nenhum produto.</p>';
  };
  $('#busca').oninput = $('#so-baixo').onchange = filtrar; filtrar(); ligarEstornos();
}

function fichaProduto(p) {
  const movs = dados.movimentos.filter(m => m.produtoId === p.id);
  $('#tela').innerHTML = `<h1>${limpar(p.nome)}</h1><div class="grade">${cartao('Quantidade', p.quantidade)}${cartao('Mínimo', p.estoqueMinimo)}${cartao('Preço de compra', moeda(p.precoCompra))}${cartao('Preço de venda', moeda(p.precoVenda))}${cartao('Fornecedor', limpar(p.fornecedor || '—'))}${cartao('Última entrada', dataBR(p.dataEntrada))}</div>
  <h2>Movimentar</h2><form class="card">${selecao('tipo', 'Tipo', ['Entrada', 'Venda', 'Uso', 'Perda'])}${campo('qtd', 'Quantidade', '', 'type="number" inputmode="numeric" min="1" step="1" required')}
  ${selecao('forma', 'Pagamento (obrigatório na venda; na entrada, preencha só para lançar a despesa)', formasPagas(), '', 'Sem lançamento')}${campo('data', 'Data', diaISO(new Date()), `type="date" max="${diaISO(new Date())}" required`)}${campo('obs', 'Observação', '', 'maxlength="80"')}<button class="botao">Registrar</button><p id="status" role="status"></p></form>
  <div class="atalhos"><a class="botao" href="#estoque/${p.id}/editar">Editar</a><button class="botao" id="excluir">Excluir</button><a class="botao" href="#estoque">Voltar</a></div>
  <h2>Histórico</h2><div class="lista">${linhasMov(movs)}</div>`;
  aoEnviar(async f => {
    const tipo = f.tipo.value, forma = ['Entrada', 'Venda'].includes(tipo) ? f.forma.value : '';
    if (!tipo) throw new Error('Escolha o tipo.');
    if (tipo === 'Venda' && !forma) throw new Error('Informe a forma de pagamento.');
    await movimentar({ produtoId: p.id, nome: p.nome, tipo, qtd: +f.qtd.value, data: f.data.value, forma, obs: f.obs.value.trim(), valorUnit: tipo === 'Venda' ? p.precoVenda : p.precoCompra });
    await navegar();
  });
  ligarEstornos();
  $('#excluir').onclick = e => botaoAcao(e.target, `Excluir ${p.nome}?`, async () => {
    if (movs.length) throw new Error('Produto com histórico não pode ser excluído.');
    await BD.excluir('produtos', p.id); location.hash = 'estoque';
  });
}

function formProduto(p) {
  const num = 'type="number" inputmode="decimal" min="0" required', preco = num + ' step="0.01"', inteiro = num + ' step="1"';
  $('#tela').innerHTML = `<h1>${p ? 'Editar produto' : 'Novo produto'}</h1><form class="card">${campo('nome', 'Nome', p?.nome, 'required maxlength="60"')}${selecao('categoria', 'Categoria', CAT_PRODUTOS, p?.categoria)}
  ${p ? '' : campo('quantidade', 'Quantidade que já está no estoque', 0, inteiro) + campo('dataEntrada', 'Data de entrada', diaISO(new Date()), 'type="date" required')}
  ${campo('estoqueMinimo', 'Estoque mínimo', p?.estoqueMinimo, inteiro)}${campo('precoCompra', 'Preço de compra (R$)', p?.precoCompra, preco)}${campo('precoVenda', 'Preço de venda (R$)', p?.precoVenda, preco)}${campo('fornecedor', 'Fornecedor', p?.fornecedor, 'maxlength="60"')}
  <button class="botao">Salvar produto</button><a class="botao" href="#estoque${p ? '/' + p.id : ''}">Cancelar</a><p id="status" role="status"></p></form>`;
  aoEnviar(async f => {
    const item = { nome: f.nome.value.trim(), categoria: f.categoria.value, estoqueMinimo: +f.estoqueMinimo.value, precoCompra: +f.precoCompra.value, precoVenda: +f.precoVenda.value, fornecedor: f.fornecedor.value.trim() };
    if (!item.nome || !item.categoria) throw new Error('Informe nome e categoria.');
    if (dados.produtos.some(x => x.id !== p?.id && semAcento(x.nome) === semAcento(item.nome))) throw new Error('Já existe um produto com este nome.');
    const id = p ? (await BD.editar('produtos', p.id, item), p.id) : await BD.cadastrar('produtos', { ...item, quantidade: +f.quantidade.value, dataEntrada: f.dataEntrada.value });
    location.hash = 'estoque/' + id;
  });
}
