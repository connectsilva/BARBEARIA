let regras = { meta: 10, premio: 'Corte grátis' };
const pontua = s => !!s && (s.pontua ?? /corte|degrad/i.test(s.nome));
const atendimentoDe = id => dados.atendimentos.find(a => a.id === id);
const valeAtendimento = x => atendimentoDe(x.atendimentoId)?.status === 'concluido';

// Saldo é sempre calculado: cancelar um atendimento retira o ponto (ou devolve o prêmio).
function fidelidade(clienteId) {
  const meu = x => atendimentoDe(x.atendimentoId)?.clienteId === clienteId;
  const cortes = dados.pontos.filter(p => p.atendimentoId && valeAtendimento(p) && meu(p));
  const ajustes = dados.pontos.filter(p => p.tipo === 'ajuste' && p.clienteId === clienteId);
  const resgates = dados.recompensas.filter(r => valeAtendimento(r) && meu(r));
  const saldo = cortes.length + ajustes.reduce((t, a) => t + a.quantidade, 0) - resgates.reduce((t, r) => t + r.meta, 0);
  const premios = Math.max(0, Math.floor(saldo / regras.meta));
  const progresso = premios && saldo % regras.meta === 0 ? regras.meta : Math.max(0, saldo % regras.meta);
  return { cortes, ajustes, resgates, saldo, premios, progresso, faltam: regras.meta - progresso };
}
const pendentes = clienteId => dados.atendimentos.filter(a => a.clienteId === clienteId && a.status === 'concluido' && !a.cortesia
  && pontua(dados.servicos.find(s => s.id === a.servicoId)) && !dados.pontos.some(p => p.atendimentoId === a.id));

async function validarPonto(atendimentoId) {
  dados = await carregarDados();
  const a = atendimentoDe(atendimentoId);
  if (!a || !pendentes(a.clienteId).includes(a)) throw new Error('Atendimento inexistente, cancelado, já validado ou que não pontua.');
  await BD.cadastrar('pontos', { atendimentoId, clienteId: a.clienteId, tipo: 'corte', data: a.data, horario: a.horario });
  dados = await carregarDados();
}

async function resgatar(clienteId) {
  dados = await carregarDados();
  if (!fidelidade(clienteId).premios) throw new Error('Não há prêmio disponível.');
  const db = await abrirBanco(), agora = new Date(), data = diaISO(agora), horario = agora.toTimeString().slice(0, 5);
  await new Promise((ok, falha) => {
    const tx = db.transaction(['atendimentos', 'recompensas'], 'readwrite');
    const servico = dados.servicos.find(pontua);
    tx.objectStore('atendimentos').add({ clienteId, servicoId: servico?.id, data, horario, valor: 0, forma: 'Cortesia', cortesia: true, status: 'concluido', observacoes: regras.premio }).onsuccess = e =>
      tx.objectStore('recompensas').add({ clienteId, atendimentoId: e.target.result, data, horario, meta: regras.meta, premio: regras.premio });
    tx.oncomplete = ok; tx.onabort = () => falha(tx.error);
  });
}

const botaoAcao = async (botao, pergunta, acao) => {
  if (!confirm(pergunta)) return;
  botao.disabled = true;
  try { await acao(); await navegar(); }
  catch (e) { $('#status').textContent = e.message; botao.disabled = false; }
};

function telaFidelidade(arg) {
  const c = dados.clientes.find(x => x.id === +arg);
  if (c) return telaCartao(c);
  if (arg === 'regras') return telaRegras();
  if (arg === 'historico') return telaHistorico();
  const todos = dados.clientes.map(x => ({ ...x, f: fidelidade(x.id) }));
  $('#tela').innerHTML = `<h1>Fidelidade</h1>
  <div class="grade">${cartao('Participantes', todos.length)}${cartao('Cortes validados', todos.reduce((t, x) => t + x.f.cortes.length, 0))}${cartao('Prêmios disponíveis', todos.reduce((t, x) => t + x.f.premios, 0))}${cartao('Prêmios resgatados', todos.reduce((t, x) => t + x.f.resgates.length, 0))}</div>
  <div class="atalhos"><a class="botao" href="#qr">Ler QR Code</a><a class="botao" href="#fidelidade/regras">Regras</a><a class="botao" href="#fidelidade/historico">Histórico</a><button class="botao" onclick="print()">Imprimir relatório</button></div>
  <label class="busca">Pesquisar<input type="search" id="busca" placeholder="Nome ou telefone"></label><div id="resultado" class="lista"></div>`;
  buscarClientes(todos, x => `${x.f.progresso}/${regras.meta}${x.f.premios ? `, ${x.f.premios} prêmio(s)` : ''}`);
}
function buscarClientes(lista_, detalhe) {
  const filtrar = () => {
    const q = semAcento($('#busca').value), n = digitos(q);
    $('#resultado').innerHTML = lista_.filter(x => semAcento(x.nome).includes(q) || (n && digitos(x.telefone).includes(n)))
      .map(x => `<a class="card" href="#fidelidade/${x.id}"><span>${limpar(x.nome)}</span><strong>${detalhe(x)}</strong></a>`).join('') || '<p class="card vazio">Nenhum cliente encontrado.</p>';
  };
  $('#busca').oninput = filtrar; filtrar();
}

function telaCartao(c) {
  const f = fidelidade(c.id), p = pendentes(c.id);
  const hist = [...f.cortes.map(x => [x.data, 'Corte validado', '+1']), ...f.ajustes.map(x => [x.data, 'Ajuste: ' + x.justificativa, (x.quantidade > 0 ? '+' : '') + x.quantidade]), ...f.resgates.map(x => [x.data, 'Resgate: ' + x.premio, '-' + x.meta])]
    .sort((a, b) => b[0].localeCompare(a[0])).map(([d, t, n]) => [`${dataBR(d)} ${t}`, n]);
  $('#tela').innerHTML = `<h1>${limpar(c.nome)}</h1>${c.foto ? `<img class="foto" src="${limpar(c.foto)}" alt="Foto do cliente">` : ''}
  <canvas id="cartao" width="1000" height="560" role="img" aria-label="Cartão de fidelidade: ${f.progresso} de ${regras.meta}"></canvas>
  <div class="grade">${cartao('Cortes no ciclo', `${f.progresso}/${regras.meta}`)}${cartao('Restantes', f.faltam)}${cartao('Cortes validados', f.cortes.length)}${cartao('Prêmios disponíveis', f.premios)}</div>
  ${f.premios ? `<p class="card premio">Recompensa liberada: ${limpar(regras.premio)}</p><button class="botao" id="resgatar">Registrar resgate</button>` : ''}
  <h2>Validar atendimento</h2><div class="lista">${p.map(a => `<button class="botao" data-validar="${a.id}">Validar ${dataBR(a.data)} ${a.horario}, ${limpar(nomeServico(a.servicoId))}</button>`).join('') || '<p class="card vazio">Nenhum corte pendente. <a href="#atendimentos/novo"><u>Registrar atendimento</u></a></p>'}</div>
  <div class="atalhos"><button class="botao" id="compartilhar">Compartilhar imagem</button><button class="botao" onclick="print()">Imprimir</button></div>
  <h2>Corrigir pontos</h2><form class="card">${campo('quantidade', 'Pontos (use negativo para retirar)', '', 'type="number" step="1" min="-50" max="50" required')}${campo('justificativa', 'Justificativa', '', 'required minlength="5" maxlength="120"')}<button class="botao">Salvar correção</button></form><p id="status" role="status"></p>
  <h2>Histórico de pontos</h2>${lista(hist, 'Nenhum ponto ainda.')}`;
  desenharCartao(c, f);
  aoEnviar(async el => {
    const quantidade = +el.quantidade.value, justificativa = el.justificativa.value.trim();
    if (!Number.isInteger(quantidade) || !quantidade || justificativa.length < 5) throw new Error('Informe os pontos e a justificativa.');
    if (f.saldo + quantidade < 0) throw new Error('O saldo não pode ficar negativo.');
    if (!confirm('Confirmar a correção?')) throw new Error('Correção não confirmada.');
    await BD.cadastrar('pontos', { clienteId: c.id, tipo: 'ajuste', quantidade, justificativa, data: diaISO(new Date()) });
    await navegar();
  });
  document.querySelectorAll('[data-validar]').forEach(b => b.onclick = () => botaoAcao(b, b.textContent + '?', () => validarPonto(+b.dataset.validar)));
  if (f.premios) $('#resgatar').onclick = e => botaoAcao(e.target, `Registrar o resgate de ${regras.premio}?`, () => resgatar(c.id));
  $('#compartilhar').onclick = () => $('#cartao').toBlob(async blob => {
    const arquivo = new File([blob], 'cartao-fidelidade.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [arquivo] })) return await navigator.share({ files: [arquivo] });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: arquivo.name }); a.click();
    } catch (e) { if (e.name !== 'AbortError') $('#status').textContent = 'Não foi possível compartilhar.'; }
  });
}

function telaRegras() {
  $('#tela').innerHTML = `<h1>Regras</h1><form class="card">${campo('meta', 'Cortes para ganhar o prêmio', regras.meta, 'type="number" min="1" max="50" required')}${campo('premio', 'Recompensa', regras.premio, 'required maxlength="40"')}<button class="botao">Salvar regras</button><p id="status" role="status"></p></form>
  <p class="vazio">Os serviços que pontuam são marcados no cadastro de cada serviço. A nova quantidade vale para o ciclo em andamento.</p>`;
  aoEnviar(async el => {
    const nova = { meta: +el.meta.value, premio: el.premio.value.trim() };
    if (!Number.isInteger(nova.meta) || nova.meta < 1 || !nova.premio) throw new Error('Confira os campos.');
    await BD.salvarConfig('fidelidade', nova);
    await BD.cadastrar('auditoria', { data: diaISO(new Date()), acao: `Regra alterada: ${nova.meta} cortes, ${nova.premio}` });
    regras = nova; location.hash = 'fidelidade';
  });
}
function telaHistorico() {
  const itens = [...dados.pontos.map(p => [p.data, `${nomeCliente(p.clienteId)}: ${p.tipo === 'ajuste' ? `ajuste ${p.quantidade}, ${p.justificativa}` : valeAtendimento(p) ? 'corte validado' : 'ponto anulado'}`]),
    ...dados.recompensas.map(r => [r.data, `${nomeCliente(r.clienteId)}: ${valeAtendimento(r) ? 'resgate' : 'resgate anulado'}, ${r.premio}`]),
    ...dados.auditoria.map(a => [a.data, a.acao])].sort((a, b) => b[0].localeCompare(a[0]));
  $('#tela').innerHTML = `<h1>Histórico</h1>${lista(itens.map(([d, t]) => [t, dataBR(d)]), 'Nenhuma alteração ainda.')}<p><a class="botao" href="#fidelidade">Voltar</a></p>`;
}
