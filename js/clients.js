const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const digitos = t => String(t).replace(/\D/g, '');
const dataBR = d => d ? d.split('-').reverse().join('/') : '—';
const novoUid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

// Envio de formulário: bloqueia toque duplo e mostra o erro na tela.
function aoEnviar(salvar) {
  const form = $('#tela form');
  form.onsubmit = async e => {
    e.preventDefault();
    const botao = form.querySelector('button'); botao.disabled = true;
    try { await salvar(form.elements); }
    catch (erro) { $('#status').textContent = 'Não foi possível salvar. ' + erro.message; botao.disabled = false; }
  };
}
const campo = (nome, rotulo, valor, extra = '') => `<label>${rotulo}<input name="${nome}" value="${limpar(valor ?? '')}" ${extra}></label>`;

// Totais vêm sempre do histórico, nunca são digitados.
function resumoCliente(id) {
  const h = dados.atendimentos.filter(a => a.clienteId === id && a.status === 'concluido').sort((a, b) => b.data.localeCompare(a.data));
  return { h, visitas: h.length, total: h.reduce((t, a) => t + Math.round(a.valor * 100), 0) / 100, ultima: h[0]?.data, primeira: h.at(-1)?.data };
}

function telaClientes(arg, acao) {
  const c = dados.clientes.find(x => x.id === Number(arg));
  if (arg === 'novo' || (c && acao === 'editar')) return formCliente(c);
  if (c) return fichaCliente(c);
  $('#tela').innerHTML = `<h1>Clientes</h1><a class="botao" href="#clientes/novo">${icone('novo')}Novo cliente</a>
  <label class="busca">Pesquisar<input id="busca" type="search" placeholder="Nome ou telefone"></label>
  <label>Mostrar<select id="filtro"><option value="">Todos</option><option value="niver">Aniversariantes do mês</option><option value="sem">Sem visitas</option></select></label>
  <div id="resultado"></div>`;
  const filtrar = () => {
    const q = semAcento($('#busca').value), n = digitos(q), f = $('#filtro').value, mes = diaISO(new Date()).slice(5, 7);
    const achados = dados.clientes.filter(x => (!q || semAcento(x.nome).includes(q) || (n && digitos(x.telefone).includes(n)))
      && (f !== 'niver' || x.nascimento?.slice(5, 7) === mes) && (f !== 'sem' || !resumoCliente(x.id).visitas))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('#resultado').innerHTML = achados.length
      ? `<div class="lista">${achados.map(x => `<a class="card" href="#clientes/${x.id}"><span>${limpar(x.nome)}</span><span>${limpar(x.telefone)}</span></a>`).join('')}</div>`
      : `<p class="card vazio">${dados.clientes.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda.'}</p>`;
  };
  $('#busca').oninput = $('#filtro').onchange = filtrar;
  filtrar();
}

function fichaCliente(c) {
  const r = resumoCliente(c.id);
  $('#tela').innerHTML = `<h1>${limpar(c.nome)}</h1>
  ${c.foto ? `<img class="foto" src="${limpar(c.foto)}" alt="Foto do cliente">` : ''}
  <div class="grade">${cartao('Telefone', limpar(c.telefone))}${cartao('Nascimento', dataBR(c.nascimento))}${cartao('Primeiro atendimento', dataBR(r.primeira))}${cartao('Última visita', dataBR(r.ultima))}${cartao('Visitas', r.visitas)}${cartao('Total gasto', moeda(r.total))}</div>
  <h2>Observações</h2><p class="card texto">${limpar(c.observacoes || 'Sem observações.')}</p>
  <h2>Histórico de serviços</h2>${lista(r.h.map(a => [`${dataBR(a.data)} ${dados.servicos.find(s => s.id === a.servicoId)?.nome || 'Serviço removido'}`, moeda(a.valor)]), 'O histórico começa com os atendimentos, na Etapa 4.')}
  <p class="vazio">Identificador: ${limpar(c.uid)}</p>
  <div class="atalhos"><a class="botao" href="#fidelidade/${c.id}">Cartão e QR Code</a><a class="botao" href="#clientes/${c.id}/editar">Editar</a><button class="botao" id="excluir">Excluir</button><a class="botao" href="#clientes">Voltar</a></div><p id="status" role="status"></p>`;
  $('#excluir').onclick = async () => {
    if (!confirm(`Excluir ${c.nome}? Não é possível desfazer.`)) return;
    try {
      if (dados.atendimentos.some(a => a.clienteId === c.id) || dados.fiados.some(a => a.clienteId === c.id) || dados.agendamentos.some(a => a.clienteId === c.id)) throw new Error('Este cliente tem histórico ou agendamentos.');
      await BD.excluir('clientes', c.id); location.hash = 'clientes';
    } catch (erro) { $('#status').textContent = 'Não foi possível excluir. ' + erro.message; }
  };
}

function formCliente(c) {
  $('#tela').innerHTML = `<h1>${c ? 'Editar cliente' : 'Novo cliente'}</h1><form class="card">
  ${campo('nome', 'Nome completo', c?.nome, 'required maxlength="80"')}${campo('telefone', 'Telefone com DDD', c?.telefone, 'type="tel" required maxlength="20"')}
  ${campo('nascimento', 'Data de nascimento', c?.nascimento, `type="date" max="${diaISO(new Date())}"`)}
  <label>Foto (opcional)<input type="file" name="foto" accept="image/png,image/jpeg,image/webp"></label>
  ${c?.foto ? '<label class="marcar"><input type="checkbox" name="semFoto">Remover foto atual</label>' : ''}
  <label>Observações<textarea name="observacoes" rows="3" maxlength="500">${limpar(c?.observacoes || '')}</textarea></label>
  <button class="botao">Salvar cliente</button><a class="botao" href="#clientes${c ? '/' + c.id : ''}">Cancelar</a><p id="status" role="status"></p></form>`;
  aoEnviar(async f => {
    const nome = f.nome.value.trim().replace(/\s+/g, ' '), telefone = f.telefone.value.trim(), num = digitos(telefone);
    if (!nome) throw new Error('Informe o nome.');
    if (num.length < 10 || num.length > 13) throw new Error('Informe o telefone com DDD.');
    const mesmoFone = dados.clientes.filter(x => x.id !== c?.id && digitos(x.telefone) === num);
    if (mesmoFone.some(x => semAcento(x.nome) === semAcento(nome))) throw new Error('Este cliente já está cadastrado.');
    if (mesmoFone.length && !confirm(`O telefone já é de ${mesmoFone[0].nome}. Cadastrar mesmo assim?`)) throw new Error('Confira o telefone.');
    const arquivo = f.foto.files[0];
    const item = { nome, telefone, nascimento: f.nascimento.value, observacoes: f.observacoes.value.trim(),
      foto: arquivo ? await prepararLogo(arquivo) : (f.semFoto?.checked ? '' : c?.foto || '') };
    const id = c ? (await BD.editar('clientes', c.id, item), c.id) : await BD.cadastrar('clientes', { ...item, uid: novoUid() });
    location.hash = 'clientes/' + id;
  });
}
