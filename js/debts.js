const devido = f => (Math.round(f.valor * 100) - Math.round(total(f.pagamentos) * 100)) / 100;

// Pagamento e receita gravados juntos; o saldo é relido dentro da própria transação.
async function pagarFiado(id, valor, forma) {
  const db = await abrirBanco();
  return new Promise((ok, falha) => {
    const tx = db.transaction(['fiados', 'receitas'], 'readwrite'), fiados = tx.objectStore('fiados');
    let motivo;
    fiados.get(id).onsuccess = e => {
      const f = e.target.result;
      if (!f || !(valor > 0) || Math.round(valor * 100) > Math.round(devido(f) * 100)) { motivo = new Error('Valor maior que o saldo ou inválido.'); return tx.abort(); }
      const data = diaISO(new Date());
      f.pagamentos.push({ data, valor, forma });
      fiados.put(f);
      tx.objectStore('receitas').add({ data, valor, forma, categoria: f.atendimentoId ? 'Serviços' : 'Outras receitas', descricao: 'Pagamento de fiado', origem: `fiado:${id}:${f.pagamentos.length}`, criadoEm: new Date().toISOString() });
    };
    tx.oncomplete = () => ok(); tx.onabort = () => falha(motivo || tx.error);
  });
}

function telaFiado(arg) {
  const f = dados.fiados.find(x => x.id === +arg);
  if (arg === 'novo') {
    $('#tela').innerHTML = `<h1>Novo fiado</h1><form class="card"><label>Cliente<select name="clienteId" required>${opcoes(dados.clientes)}</select></label>
    ${campo('valor', 'Valor (R$)', '', VALOR)}${campo('data', 'Data', diaISO(new Date()), 'type="date" required')}${campo('descricao', 'Descrição', '', 'maxlength="80"')}<button class="botao">Salvar</button><p id="status" role="status"></p></form>
    <p class="vazio">Para um serviço, escolha “Fiado” como pagamento no atendimento. Não registre aqui também.</p>`;
    return aoEnviar(async el => {
      const novo = { clienteId: +el.clienteId.value, valor: +el.valor.value, data: el.data.value, descricao: el.descricao.value.trim(), pagamentos: [] };
      if (!novo.clienteId || !(novo.valor > 0)) throw new Error('Informe cliente e valor.');
      await BD.cadastrar('fiados', novo); location.hash = 'fiado';
    });
  }
  if (f) {
    $('#tela').innerHTML = `<h1>${limpar(nomeCliente(f.clienteId))}</h1><div class="grade">${cartao('Valor original', moeda(f.valor))}${cartao('Saldo devedor', moeda(devido(f)))}</div><p>${dataBR(f.data)} ${limpar(f.descricao || '')}</p>
    ${devido(f) > 0 ? `<form class="card">${campo('valor', 'Valor pago (R$)', devido(f), VALOR)}${selecao('forma', 'Forma de pagamento', formasPagas())}<button class="botao">Registrar pagamento</button><p id="status" role="status"></p></form>` : '<p class="card premio">Quitado</p>'}
    <h2>Pagamentos</h2>${lista(f.pagamentos.map(p => [`${dataBR(p.data)} ${p.forma}`, moeda(p.valor)]), 'Nenhum pagamento.')}<p><a class="botao" href="#fiado">Voltar</a></p>`;
    if (devido(f) > 0) aoEnviar(async el => {
      if (!confirm(`Registrar pagamento de ${moeda(+el.valor.value)}?`)) throw new Error('Pagamento não confirmado.');
      await pagarFiado(f.id, +el.valor.value, el.forma.value); await navegar();
    });
    return;
  }
  const abertos = dados.fiados.filter(x => devido(x) > 0);
  const linhas = l => l.map(x => `<a class="card" href="#fiado/${x.id}"><span>${limpar(nomeCliente(x.clienteId))}<small>${dataBR(x.data)}</small></span><strong>${moeda(devido(x))}</strong></a>`).join('') || '<p class="card vazio">Nenhum registro.</p>';
  $('#tela').innerHTML = `<h1>Fiado</h1><div class="saldo"><small>A receber</small><span class="valor">${moeda(total(abertos.map(x => ({ valor: devido(x) }))))}</span></div><p><a class="botao" href="#fiado/novo">Registrar valor pendente</a></p>
  <h2>Pendentes</h2><div class="lista">${linhas(abertos)}</div><h2>Quitados</h2><div class="lista">${linhas(dados.fiados.filter(x => devido(x) <= 0))}</div>`;
}
