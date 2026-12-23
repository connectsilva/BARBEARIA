const PERIODOS = [['diaria', 'Diária'], ['semanal', 'Semanal'], ['mensal', 'Mensal'], ['anual', 'Anual']];
function alcancado(periodo, agora = new Date()) {
  const inicio = { diaria: agora, semanal: inicioSemana(agora), mensal: new Date(agora.getFullYear(), agora.getMonth(), 1), anual: new Date(agora.getFullYear(), 0, 1) }[periodo];
  return somar(dados.receitas, diaISO(inicio), diaISO(agora));
}

async function telaMetas() {
  const metas = await BD.lerConfig('metas') || {};
  $('#tela').innerHTML = `<h1>Metas</h1>${PERIODOS.map(([k, n]) => {
    const meta = metas[k], feito = alcancado(k), pct = meta ? feito / meta * 100 : 0;
    return `<div class="card meta"><small>Meta ${n.toLowerCase()}</small>${meta ? `<span class="valor">${moeda(feito)} de ${moeda(meta)}</span><progress max="100" value="${Math.min(100, pct)}">${pct}%</progress><p>${Math.floor(pct)}% atingido. ${feito >= meta ? 'Meta alcançada!' : 'Faltam ' + moeda(meta - feito)}</p>` : '<p class="vazio">Sem meta definida.</p>'}</div>`;
  }).join('')}
  <h2>Definir metas</h2><form class="card">${PERIODOS.map(([k, n]) => campo(k, `${n} (R$)`, metas[k] || '', 'type="number" inputmode="decimal" min="0" step="0.01"')).join('')}<button class="botao">Salvar metas</button><p id="status" role="status"></p></form>`;
  aoEnviar(async f => { await BD.salvarConfig('metas', Object.fromEntries(PERIODOS.map(([k]) => [k, +f[k].value || 0]))); await navegar(); });
}
