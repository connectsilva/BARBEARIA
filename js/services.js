const EXEMPLOS = ['Corte tradicional', 'Degradê', 'Corte social', 'Barba', 'Corte + barba', 'Sobrancelha', 'Pigmentação', 'Platinado', 'Hidratação'];
const lucroDe = s => (Math.round(s.preco * 100) - Math.round(s.custo * 100)) / 100;

function telaServicos(arg) {
  const s = dados.servicos.find(x => x.id === Number(arg));
  if (arg === 'novo' || s) return formServico(s);
  $('#tela').innerHTML = `<h1>Serviços</h1><a class="botao" href="#servicos/novo">${icone('novo')}Novo serviço</a>
  <label class="busca">Pesquisar<input id="busca" type="search" placeholder="Nome ou descrição"></label>
  <label>Ordenar por<select id="ordem"><option value="nome">Nome</option><option value="preco">Maior preço</option><option value="lucro">Maior lucro</option></select></label>
  <div id="resultado" class="lista"></div>`;
  const filtrar = () => {
    const q = semAcento($('#busca').value), o = $('#ordem').value;
    const achados = dados.servicos.filter(x => semAcento(x.nome + ' ' + x.descricao).includes(q))
      .sort((a, b) => o === 'preco' ? b.preco - a.preco : o === 'lucro' ? lucroDe(b) - lucroDe(a) : a.nome.localeCompare(b.nome, 'pt-BR'));
    $('#resultado').innerHTML = achados.map(x => `<a class="card" href="#servicos/${x.id}"><span>${limpar(x.nome)}<small>${x.duracao} min, lucro ${moeda(lucroDe(x))}</small></span><strong>${moeda(x.preco)}</strong></a>`).join('')
      || '<p class="card vazio">Nenhum serviço encontrado.</p>';
  };
  $('#busca').oninput = $('#ordem').onchange = filtrar;
  filtrar();
}

function formServico(s) {
  const dinheiro = 'type="number" inputmode="decimal" min="0" max="100000" step="0.01" required';
  $('#tela').innerHTML = `<h1>${s ? 'Editar serviço' : 'Novo serviço'}</h1><form class="card">
  ${campo('nome', 'Nome', s?.nome, 'required maxlength="60" list="exemplos"')}<datalist id="exemplos">${EXEMPLOS.map(n => `<option value="${n}">`).join('')}</datalist>
  <label>Descrição<textarea name="descricao" rows="2" maxlength="300">${limpar(s?.descricao || '')}</textarea></label>
  ${campo('preco', 'Preço (R$)', s?.preco, dinheiro)}${campo('custo', 'Custo estimado (R$)', s?.custo, dinheiro)}
  ${campo('duracao', 'Duração (minutos)', s?.duracao, 'type="number" inputmode="numeric" min="5" max="600" step="1" required')}
  <label class="marcar"><input type="checkbox" name="pontua" ${pontua(s) || !s ? 'checked' : ''}>Conta ponto na fidelidade</label>
  <p class="card">Lucro estimado: <strong id="lucro"></strong></p>
  <button class="botao">Salvar serviço</button>${s ? '<button type="button" class="botao" id="excluir">Excluir serviço</button>' : ''}<a class="botao" href="#servicos">Cancelar</a><p id="status" role="status"></p></form>`;
  const f = $('#tela form').elements;
  const calcular = () => $('#lucro').textContent = moeda(lucroDe({ preco: +f.preco.value, custo: +f.custo.value }));
  $('#tela form').oninput = calcular; calcular();
  aoEnviar(async () => {
    const item = { nome: f.nome.value.trim().replace(/\s+/g, ' '), descricao: f.descricao.value.trim(), preco: +f.preco.value, custo: +f.custo.value, duracao: +f.duracao.value, pontua: f.pontua.checked };
    if (!item.nome) throw new Error('Informe o nome.');
    if (!(item.preco >= 0 && item.custo >= 0 && item.duracao >= 5)) throw new Error('Confira os valores.');
    if (dados.servicos.some(x => x.id !== s?.id && semAcento(x.nome) === semAcento(item.nome))) throw new Error('Já existe um serviço com este nome.');
    s ? await BD.editar('servicos', s.id, item) : await BD.cadastrar('servicos', item);
    location.hash = 'servicos';
  });
  if (s) $('#excluir').onclick = async () => {
    if (!confirm(`Excluir o serviço ${s.nome}?`)) return;
    try {
      if (dados.agendamentos.some(a => a.servicoId === s.id && a.status === 'agendado')) throw new Error('Há agendamentos com este serviço.');
      await BD.excluir('servicos', s.id); location.hash = 'servicos';
    } catch (erro) { $('#status').textContent = 'Não foi possível excluir. ' + erro.message; }
  };
}
