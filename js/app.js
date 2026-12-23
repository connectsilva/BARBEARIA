let dados = dadosVazios();
const $ = s => document.querySelector(s);
const moeda = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const limpar = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const ICONES = {
  inicio: 'M3 11l9-8 9 8M5 10v10h14V10', agenda: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  clientes: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0', financeiro: 'M12 3v18M17 6H9a3 3 0 000 6h6a3 3 0 010 6H6',
  atendimentos: 'M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM8 8l12 10M8 16L20 6',
  fidelidade: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2-5.500-3-5.500 3 1-6.2L3 9.700l6.200-.9z',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM20 14v6h-6', mais: 'M4 6h16M4 12h16M4 18h16', novo: 'M12 5v14M5 12h14',
  estoque: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', metas: 'M5 21V4h13l-3 4 3 4H5', relatorios: 'M5 3h14v18H5zM9 16v-4M12 16V8M15 16v-6', ajustes: 'M4 7h16M4 17h16M9 4v6M15 14v6'
};
const icone = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[n] || ICONES.novo}"/></svg>`;

// rota: [título, ícone, etapa em que o módulo será construído]
const ROTAS = {
  inicio: ['Início', 'inicio'], agenda: ['Agenda', 'agenda', 4], clientes: ['Clientes', 'clientes', 3], financeiro: ['Financeiro', 'financeiro', 6],
  atendimentos: ['Atendimentos', 'atendimentos', 4], servicos: ['Serviços', 'atendimentos', 3], fidelidade: ['Fidelidade', 'fidelidade', 5],
  qr: ['Ler QR Code', 'qr', 5], caixa: ['Caixa', 'financeiro', 6], fiado: ['Fiado', 'financeiro', 6], estoque: ['Estoque', 'estoque', 7],
  metas: ['Metas', 'metas', 8], relatorios: ['Relatórios', 'relatorios', 8], ajustes: ['Configurações', 'ajustes']
};
const ATALHOS = [['Novo atendimento', 'atendimentos/novo'], ['Novo cliente', 'clientes/novo'], ['Novo agendamento', 'agenda/novo'], ['Registrar despesa', 'financeiro/despesa/novo'], ['Registrar receita', 'financeiro/receita/novo'], ['Ler QR Code', 'qr'], ['Consultar fidelidade', 'fidelidade']];

let grafico, periodo = 'diario';

function montarMenu() {
  $('#menu').innerHTML = Object.entries(ROTAS).map(([id, [nome, ic]], i) =>
    `<a href="#${id}" data-rota="${id}" class="${i > 3 ? 'extra' : ''}">${icone(ic)}<span>${nome}</span></a>`
  ).join('');
  const mais = document.createElement('button');
  mais.id = 'mais'; mais.innerHTML = `${icone('mais')}<span>Mais</span>`;
  mais.onclick = () => abrirMenu(!$('#menu').classList.contains('aberto'));
  $('#menu').insertBefore(mais, $('#menu').children[4]);
}
function abrirMenu(abrir) {
  $('#menu').classList.toggle('aberto', abrir);
  $('#fundo').hidden = !abrir;
  $('#mais').setAttribute('aria-expanded', abrir);
}

const cartao = (nome, valor) => `<div class="card"><small>${nome}</small><span class="valor">${valor}</span></div>`;
const lista = (itens, vazio) => itens.length
  ? `<div class="lista">${itens.map(([a, b]) => `<div class="card"><span>${limpar(a)}</span><strong>${limpar(b)}</strong></div>`).join('')}</div>`
  : `<p class="card vazio">${vazio}</p>`;

function painel() {
  const i = calcularIndicadores(dados);
  return `<h1>Visão geral</h1>
  <div class="saldo"><small>Saldo atual</small><span class="valor">${moeda(i.saldo)}</span></div>
  <div class="grade">${cartao('Faturamento hoje', moeda(i.dia))}${cartao('Na semana', moeda(i.semana))}${cartao('No mês', moeda(i.mes))}${cartao('Lucro estimado do mês', moeda(i.lucro))}${cartao('Despesas do mês', moeda(i.despesas))}${cartao('Atendimentos', i.atendimentos)}${cartao('Clientes cadastrados', i.clientes)}${cartao('Agendamentos hoje', i.agenda.length)}</div>
  <h2>Atalhos</h2><div class="atalhos">${ATALHOS.map(([n, r]) => `<a class="botao" href="#${r}">${icone(ROTAS[r.split('/')[0]][1])}${n}</a>`).join('')}</div>
  <h2>Faturamento</h2>
  <div class="abas">${[['diario', 'Diário'], ['semanal', 'Semanal'], ['mensal', 'Mensal']].map(([p, n]) => `<button data-periodo="${p}">${n}</button>`).join('')}</div>
  <div class="card"><div class="grafico"><canvas id="grafico" aria-label="Gráfico de faturamento"></canvas></div><p class="vazio" id="aviso"></p></div>
  <h2>Agenda de hoje</h2>${lista(i.agenda.map(a => [a.horario, a.cliente]), 'Nenhum agendamento para hoje.')}
  <h2>Serviços mais realizados</h2>${lista(i.topServicos.map(s => [s.nome, s.n]), 'Aparecem depois dos primeiros atendimentos.')}
  <h2>Estoque baixo</h2>${lista(i.estoqueBaixo.map(p => [p.nome, p.quantidade]), 'Nenhum produto em alerta.')}
  <h2>Recompensas disponíveis</h2>${lista(dados.clientes.filter(c => fidelidade(c.id).premios).map(c => [c.nome, regras.premio]), 'Nenhum cliente com prêmio a resgatar.')}`;
}

function desenharGrafico() {
  document.querySelectorAll('[data-periodo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.periodo === periodo));
  const serie = serieFaturamento(dados.receitas, periodo);
  if (!window.Chart) { $('#aviso').textContent = 'Gráfico indisponível. Conecte-se à internet e recarregue.'; return; }
  $('#aviso').textContent = serie.some(s => s.valor) ? '' : 'Ainda não há receitas neste período.';
  grafico?.destroy();
  grafico = new Chart($('#grafico'), {
    type: 'bar',
    data: { labels: serie.map(s => s.rotulo), datasets: [{ label: 'Faturamento (R$)', data: serie.map(s => s.valor), backgroundColor: '#c9a24b', borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#a9a8a3' } }, y: { beginAtZero: true, suggestedMax: 100, ticks: { color: '#a9a8a3' }, grid: { color: '#303036' } } } }
  });
}

async function navegar() {
  if (bloqueado) return;
  const [rota, arg, acao] = location.hash.slice(1).split('/');
  const id = ROTAS[rota] ? rota : 'inicio';
  const [nome, , etapa] = ROTAS[id];
  try { dados = await carregarDados(); }
  catch (e) { $('#tela').innerHTML = `<p class="card">Não foi possível abrir o banco de dados. Saia do modo anônimo e recarregue. ${limpar(e.message)}</p>`; return; }
  grafico?.destroy(); grafico = null; pararCamera();
  $('#tela').innerHTML = id === 'inicio' ? painel()
    : `<h1>${nome}</h1><p class="card vazio">Este módulo ainda não foi construído. Ele chega na Etapa ${etapa}.</p><p style="margin-top:12px"><a class="botao" href="#inicio">${icone('inicio')}Voltar ao início</a></p>`;
  if (id === 'ajustes') telaAjustes();
  if (id === 'clientes') telaClientes(arg, acao);
  if (id === 'servicos') telaServicos(arg);
  if (id === 'fidelidade') telaFidelidade(arg);
  if (id === 'qr') telaQR();
  if (id === 'financeiro') telaFinanceiro(arg, acao);
  if (id === 'fiado') telaFiado(arg);
  if (id === 'caixa') telaCaixa(arg);
  if (id === 'estoque') telaEstoque(arg, acao);
  if (id === 'metas') await telaMetas();
  if (id === 'relatorios') telaRelatorios();
  if (id === 'agenda') telaAgenda(arg, acao);
  if (id === 'atendimentos') telaAtendimentos(arg, acao);
  document.querySelectorAll('[data-rota]').forEach(a => a.dataset.rota === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  abrirMenu(false);
  window.scrollTo(0, 0);
  if (id === 'inicio') desenharGrafico();
}

montarMenu();
$('#hoje').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
$('#tela').addEventListener('click', e => { const b = e.target.closest('[data-periodo]'); if (b) { periodo = b.dataset.periodo; desenharGrafico(); } });
$('#menu').addEventListener('click', e => { if (e.target.closest('a')) abrirMenu(false); });
$('#fundo').onclick = () => abrirMenu(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') abrirMenu(false); });
window.addEventListener('hashchange', navegar);
(async () => {
  try { barbearia = { ...barbearia, ...await BD.lerConfig('barbearia') }; aplicarMarca(); } catch { /* navegar() mostra o erro */ }
  await carregarAgendaConfig().catch(() => {});
  regras = await BD.lerConfig('fidelidade').catch(() => null) || regras;
  navigator.storage?.persist?.().catch(() => {});
  try { await bloquear(); }
  catch (e) { $('#tela').innerHTML = `<p class="card">Não foi possível abrir o sistema com segurança. Use um navegador atualizado, fora do modo anônimo. ${limpar(e.message)}</p>`; }
})();
