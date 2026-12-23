// Atendimento, receita e agendamento são gravados juntos: ou tudo, ou nada.
async function gravarAtendimento(item) {
  const db = await abrirBanco();
  return new Promise((ok, falha) => {
    const tx = db.transaction(['atendimentos', 'receitas', 'agendamentos', 'fiados'], 'readwrite');
    let motivo;
    const receitas = tx.objectStore('receitas');
    tx.objectStore('atendimentos').put(item).onsuccess = e => {
      const id = e.target.result, origem = 'atendimento:' + id;
      const fiados = tx.objectStore('fiados');
      fiados.getAll().onsuccess = q => {
        const f = q.target.result.find(x => x.atendimentoId === id);
        const deve = item.status === 'concluido' && item.forma === 'Fiado' && item.valor > 0;
        if (f?.pagamentos.length && (!deve || f.valor !== item.valor || f.clienteId !== item.clienteId)) { motivo = new Error('Este fiado já tem pagamentos. Valor, cliente e forma não podem mudar.'); return tx.abort(); }
        if (deve) fiados.put({ pagamentos: [], ...f, atendimentoId: id, clienteId: item.clienteId, valor: item.valor, data: item.data, descricao: 'Atendimento' });
        else if (f) fiados.delete(f.id);
      };
      receitas.index('origem').get(origem).onsuccess = r => {
        const atual = r.target.result;
        if (item.status === 'concluido' && item.valor > 0 && item.forma !== 'Fiado')
          receitas.put({ ...atual, data: item.data, valor: item.valor, forma: item.forma, categoria: 'Serviços', origem, criadoEm: atual?.criadoEm || new Date().toISOString() });
        else if (atual) receitas.delete(atual.id);
      };
      if (item.agendamentoId && item.status === 'concluido') {
        const agenda = tx.objectStore('agendamentos');
        agenda.get(item.agendamentoId).onsuccess = a => a.target.result && agenda.put({ ...a.target.result, status: 'concluido' });
      }
    };
    tx.oncomplete = () => ok();
    tx.onabort = () => falha(motivo || tx.error);
  });
}

function telaAtendimentos(arg, extra) {
  if (arg === 'novo') return formAtendimento({ data: diaISO(new Date()), horario: new Date().toTimeString().slice(0, 5) });
  if (arg === 'agenda') {
    const a = dados.agendamentos.find(x => x.id === +extra && x.status === 'agendado');
    if (a) return formAtendimento({ clienteId: a.clienteId, servicoId: a.servicoId, data: a.data, horario: a.horario, valor: a.valor, observacoes: a.observacoes, agendamentoId: a.id });
  }
  const at = dados.atendimentos.find(x => x.id === +arg);
  if (at) return formAtendimento(at);
  const hoje = diaISO(new Date());
  $('#tela').innerHTML = `<h1>Atendimentos</h1><a class="botao" href="#atendimentos/novo">${icone('novo')}Novo atendimento</a>
  <label class="busca">De<input type="date" id="de" value="${hoje.slice(0, 8)}01"></label><label>Até<input type="date" id="ate" value="${hoje}"></label>
  <label>Cliente<input type="search" id="busca" placeholder="Nome"></label><div id="resultado" class="lista"></div>`;
  const filtrar = () => {
    const q = semAcento($('#busca').value);
    $('#resultado').innerHTML = dados.atendimentos.filter(a => a.data >= $('#de').value && a.data <= ($('#ate').value || '9999') && semAcento(nomeCliente(a.clienteId)).includes(q))
      .sort((a, b) => (b.data + b.horario).localeCompare(a.data + a.horario))
      .map(a => `<a class="card" href="#atendimentos/${a.id}"><span>${limpar(nomeCliente(a.clienteId))}<small>${dataBR(a.data)} ${a.horario}, ${limpar(nomeServico(a.servicoId))}, ${limpar(a.forma)}</small></span><strong>${a.status === 'cancelado' ? 'Cancelado' : moeda(a.valor)}</strong></a>`).join('')
      || '<p class="card vazio">Nenhum atendimento neste período.</p>';
  };
  $('#de').onchange = $('#ate').onchange = $('#busca').oninput = filtrar;
  filtrar();
}

function formAtendimento(item) {
  const cancelado = item.status === 'cancelado';
  $('#tela').innerHTML = `<h1>${item.id ? 'Atendimento' : 'Novo atendimento'}</h1>${semCadastro()}<form class="card">${camposBase(item)}
  <label>Forma de pagamento<select name="forma" required><option value="">Escolha</option>${[...new Set([...formas, 'Fiado', item.forma].filter(Boolean))].map(x => `<option ${x === item.forma ? 'selected' : ''}>${limpar(x)}</option>`).join('')}</select></label>
  <label>Observações<textarea name="observacoes" maxlength="500">${limpar(item.observacoes || '')}</textarea></label>
  ${cancelado ? '<p>Atendimento cancelado.</p>' : '<button class="botao">Concluir e salvar</button>'}
  ${item.id && !cancelado ? '<button type="button" class="botao" id="cancelar">Cancelar atendimento</button>' : ''}
  <a class="botao" href="#atendimentos">Voltar</a><p id="status" role="status"></p></form>`;
  const f = $('#tela form').elements;
  f.servicoId.onchange = () => { const s = dados.servicos.find(x => x.id === +f.servicoId.value); if (s) f.valor.value = s.preco; };
  aoEnviar(async () => {
    const novo = { ...item, clienteId: +f.clienteId.value, servicoId: +f.servicoId.value, data: f.data.value, horario: f.horario.value, valor: +f.valor.value, forma: f.forma.value, observacoes: f.observacoes.value.trim(), status: 'concluido' };
    if (item.cortesia) novo.valor = 0;
    if (novo.data > diaISO(new Date())) throw new Error('Um atendimento realizado não pode ter data futura.');
    const igual = dados.atendimentos.some(a => a.id !== item.id && a.status === 'concluido' && a.clienteId === novo.clienteId && a.data === novo.data && a.horario === novo.horario);
    if (igual) throw new Error('Este atendimento já foi registrado.');
    await gravarAtendimento(novo);
    dados = await carregarDados();
    const salvo = pendentes(novo.clienteId).find(a => a.data === novo.data && a.horario === novo.horario);
    if (salvo && confirm('Contabilizar 1 ponto de fidelidade?')) await validarPonto(salvo.id).catch(() => alert('Atendimento salvo, mas o ponto não. Valide no cartão do cliente.'));
    location.hash = 'atendimentos';
  });
  if (item.id && !cancelado) $('#cancelar').onclick = async () => {
    if (!confirm('Cancelar o atendimento e retirar o valor do faturamento?')) return;
    try { await gravarAtendimento({ ...item, status: 'cancelado' }); location.hash = 'atendimentos'; }
    catch (e) { $('#status').textContent = e.message; }
  };
}
