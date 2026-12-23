const PADRAO = { dias: [1, 2, 3, 4, 5, 6], abre: '09:00', fecha: '19:00', pausaIni: '12:00', pausaFim: '13:00' };
let horarios = PADRAO, horariosSalvos = false, formas = ['Dinheiro', 'PIX', 'Débito', 'Crédito'];
const NOMES_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const STATUS = { agendado: 'Agendado', concluido: 'Concluído', cancelado: 'Cancelado', ausente: 'Ausente' };
const minutos = h => +h.slice(0, 2) * 60 + +h.slice(3);
const hora = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const paraData = iso => new Date(iso + 'T12:00');
const nomeCliente = id => dados.clientes.find(c => c.id === id)?.nome || 'Cliente removido';
const nomeServico = id => dados.servicos.find(s => s.id === id)?.nome || 'Serviço removido';

async function carregarAgendaConfig() {
  horarios = await BD.lerConfig('horarios') || PADRAO;
  horariosSalvos = !!await BD.lerConfig('horarios');
  formas = await BD.lerConfig('formas') || formas;
}

// Motivo pelo qual o horário não serve, ou '' se estiver livre.
function impedimento(data, inicio, duracao, ignorar) {
  const i = minutos(inicio), f = i + duracao;
  if (!horarios.dias.includes(paraData(data).getDay())) return 'A barbearia não atende neste dia.';
  if (i < minutos(horarios.abre) || f > minutos(horarios.fecha)) return 'Fora do horário de funcionamento.';
  if (horarios.pausaIni && i < minutos(horarios.pausaFim) && f > minutos(horarios.pausaIni)) return 'O horário cai no intervalo.';
  const ocupado = dados.agendamentos.some(a => a.id !== ignorar && a.data === data && ['agendado', 'concluido'].includes(a.status)
    && i < minutos(a.horario) + a.duracao && f > minutos(a.horario));
  return ocupado ? 'Horário já ocupado.' : '';
}

const linhaAgenda = a => `<a class="card" href="#agenda/${a.id}"><span>${a.horario} ${limpar(nomeCliente(a.clienteId))}<small>${limpar(nomeServico(a.servicoId))}, ${a.duracao} min</small></span><strong>${STATUS[a.status]}</strong></a>`;
const doDia = d => dados.agendamentos.filter(a => a.data === d).sort((a, b) => a.horario.localeCompare(b.horario));

function telaAgenda(arg, extra) {
  if (arg === 'novo') return formAgenda(null, extra);
  const ag = dados.agendamentos.find(a => a.id === Number(arg));
  if (ag) return formAgenda(ag);
  const visao = ['semana', 'mes'].includes(arg) ? arg : 'dia', data = extra || diaISO(new Date()), d = paraData(data);
  let corpo;
  if (visao === 'dia') {
    const livres = [];
    for (let m = minutos(horarios.abre); m < minutos(horarios.fecha); m += 30) if (!impedimento(data, hora(m), 30) && data >= diaISO(new Date())) livres.push(hora(m));
    corpo = `<div class="lista">${doDia(data).map(linhaAgenda).join('') || '<p class="card vazio">Nenhum agendamento neste dia.</p>'}</div>
    <h2>Horários livres</h2><div class="horas">${livres.map(h => `<a class="botao" href="#agenda/novo/${data}_${h}">${h}</a>`).join('') || '<p class="vazio">Sem horários livres.</p>'}</div>`;
  } else if (visao === 'semana') {
    corpo = Array.from({ length: 7 }, (_, i) => { const x = maisDias(inicioSemana(d), i), iso = diaISO(x);
      return `<h2><a href="#agenda/dia/${iso}">${NOMES_DIAS[x.getDay()]} ${dataBR(iso)}</a></h2><div class="lista">${doDia(iso).map(linhaAgenda).join('') || '<p class="vazio">Sem agendamentos.</p>'}</div>`; }).join('');
  } else {
    const primeiro = new Date(d.getFullYear(), d.getMonth(), 1), total = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    corpo = `<div class="mes">${NOMES_DIAS.map(n => `<small>${n}</small>`).join('')}${'<span></span>'.repeat(primeiro.getDay())}${Array.from({ length: total }, (_, i) => {
      const iso = diaISO(maisDias(primeiro, i)), n = doDia(iso).filter(a => a.status !== 'cancelado').length;
      return `<a href="#agenda/dia/${iso}">${i + 1}<b>${n || ''}</b></a>`; }).join('')}</div>`;
  }
  $('#tela').innerHTML = `<h1>Agenda</h1>${horariosSalvos ? '' : '<p class="card">Os horários são provisórios. <a href="#ajustes"><u>Ajuste em Configurações</u></a>.</p>'}
  <a class="botao" href="#agenda/novo/${data}">${icone('novo')}Novo agendamento</a>
  <div class="abas busca">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([v, n]) => `<button data-visao="${v}" aria-pressed="${v === visao}">${n}</button>`).join('')}</div>
  <label>Data<input type="date" id="data" value="${data}"></label>${corpo}`;
  $('#data').onchange = e => e.target.value && (location.hash = `agenda/${visao}/${e.target.value}`);
  document.querySelectorAll('[data-visao]').forEach(b => b.onclick = () => location.hash = `agenda/${b.dataset.visao}/${data}`);
}

const opcoes = (lista, atual) => `<option value="">Escolha</option>` + lista.map(x => `<option value="${x.id}" ${x.id === atual ? 'selected' : ''}>${limpar(x.nome)}</option>`).join('');
function camposBase(item) {
  return `<label>Cliente<select name="clienteId" required>${opcoes(dados.clientes, item.clienteId)}</select></label>
  <label>Serviço<select name="servicoId" required>${opcoes(dados.servicos, item.servicoId)}</select></label>
  ${campo('data', 'Data', item.data, 'type="date" required')}${campo('horario', 'Horário', item.horario, 'type="time" required')}
  ${campo('valor', 'Valor (R$)', item.valor, 'type="number" inputmode="decimal" min="0" step="0.01" required')}`;
}
const semCadastro = () => !dados.clientes.length || !dados.servicos.length
  ? '<p class="card">Cadastre ao menos um <a href="#clientes/novo"><u>cliente</u></a> e um <a href="#servicos/novo"><u>serviço</u></a>.</p>' : '';

function formAgenda(ag, extra = '') {
  const [data, horario] = extra.split('_');
  const item = ag || { data: data || diaISO(new Date()), horario };
  $('#tela').innerHTML = `<h1>${ag ? 'Agendamento' : 'Novo agendamento'}</h1>${semCadastro()}<form class="card">${camposBase(item)}
  ${campo('duracao', 'Duração (minutos)', item.duracao, 'type="number" min="5" max="600" required')}
  <label>Observações<textarea name="observacoes" maxlength="500">${limpar(item.observacoes || '')}</textarea></label>
  ${ag ? `<p>Status: ${STATUS[ag.status]}</p>` : ''}
  ${!ag || ag.status === 'agendado' ? '<button class="botao">Salvar agendamento</button>' : ''}
  ${ag?.status === 'agendado' ? `<a class="botao" href="#atendimentos/agenda/${ag.id}">Concluir atendimento</a><button type="button" class="botao" data-status="ausente">Marcar ausência</button><button type="button" class="botao" data-status="cancelado">Cancelar agendamento</button>` : ''}
  <a class="botao" href="#agenda/dia/${item.data}">Voltar</a><p id="status" role="status"></p></form>`;
  const f = $('#tela form').elements;
  f.servicoId.onchange = () => { const s = dados.servicos.find(x => x.id === +f.servicoId.value); if (s) { f.valor.value = s.preco; f.duracao.value = s.duracao; } };
  aoEnviar(async () => {
    const novo = { clienteId: +f.clienteId.value, servicoId: +f.servicoId.value, data: f.data.value, horario: f.horario.value, valor: +f.valor.value, duracao: +f.duracao.value, observacoes: f.observacoes.value.trim(), cliente: nomeCliente(+f.clienteId.value), status: 'agendado' };
    if (!ag && novo.data < diaISO(new Date())) throw new Error('A data já passou.');
    const motivo = impedimento(novo.data, novo.horario, novo.duracao, ag?.id);
    if (motivo) throw new Error(motivo);
    ag ? await BD.editar('agendamentos', ag.id, novo) : await BD.cadastrar('agendamentos', novo);
    location.hash = 'agenda/dia/' + novo.data;
  });
  document.querySelectorAll('[data-status]').forEach(b => b.onclick = async () => {
    if (!confirm(b.textContent + '?')) return;
    try { await BD.editar('agendamentos', ag.id, { status: b.dataset.status }); location.hash = 'agenda/dia/' + ag.data; }
    catch (e) { $('#status').textContent = e.message; }
  });
}

function ajustesAgenda() {
  $('#tela').insertAdjacentHTML('beforeend', `<h2>Funcionamento e pagamentos</h2><form id="form-horarios" class="card">
  <div class="dias">${NOMES_DIAS.map((n, i) => `<label class="marcar"><input type="checkbox" name="dia" value="${i}" ${horarios.dias.includes(i) ? 'checked' : ''}>${n}</label>`).join('')}</div>
  ${[['abre', 'Abre'], ['fecha', 'Fecha'], ['pausaIni', 'Início do intervalo'], ['pausaFim', 'Fim do intervalo']].map(([k, n]) => campo(k, n, horarios[k], `type="time" ${k.startsWith('pausa') ? '' : 'required'}`)).join('')}
  ${campo('formas', 'Formas de pagamento (separe por vírgula)', formas.join(', '), 'required')}
  <button class="botao">Salvar funcionamento</button><p id="status2" role="status"></p></form>`);
  $('#form-horarios').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, avisar = t => $('#status2').textContent = t;
    const h = { dias: [...e.target.querySelectorAll('[name=dia]:checked')].map(x => +x.value), abre: f.abre.value, fecha: f.fecha.value, pausaIni: f.pausaIni.value, pausaFim: f.pausaFim.value };
    const lista = [...new Set(f.formas.value.split(',').map(x => x.trim()).filter(Boolean))];
    if (!h.dias.length || !lista.length || h.abre >= h.fecha) return avisar('Confira os dias, horários e formas de pagamento.');
    if (!!h.pausaIni !== !!h.pausaFim || (h.pausaIni && h.pausaIni >= h.pausaFim)) return avisar('Confira o intervalo.');
    try { await BD.salvarConfig('horarios', h); await BD.salvarConfig('formas', lista); await carregarAgendaConfig(); avisar('Funcionamento salvo.'); }
    catch (erro) { avisar(erro.message); }
  };
}
