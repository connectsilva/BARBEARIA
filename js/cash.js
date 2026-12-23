const FORMAS_CAIXA = ['Dinheiro', 'PIX', 'Débito', 'Crédito'];
function resumoCaixa(c) {
  const fim = c.fechadoEm || '9999';
  const dentro = x => x.criadoEm >= c.abertoEm && x.criadoEm <= fim && x.data >= c.data;
  const r = dados.receitas.filter(dentro), d = dados.despesas.filter(dentro);
  return [...new Set([...FORMAS_CAIXA, ...r.map(x => x.forma), ...d.map(x => x.forma)])].map(forma => {
    const entradas = total(r.filter(x => x.forma === forma)), saidas = total(d.filter(x => x.forma === forma));
    let esperado = Math.round(entradas * 100) - Math.round(saidas * 100);
    if (forma === 'Dinheiro') esperado += Math.round(c.inicial * 100) + c.movimentos.reduce((t, m) => t + Math.round(m.valor * 100) * (m.tipo === 'Retirada' ? -1 : 1), 0);
    return { forma, entradas, saidas, esperado: esperado / 100 };
  });
}

function relatorioCaixa(c) {
  return `<div class="lista">${c.fechamento.map(x => `<div class="card"><span>${limpar(x.forma)}<small>Entradas ${moeda(x.entradas)}, saídas ${moeda(x.saidas)}<br>Esperado ${moeda(x.esperado)}${x.informado == null ? '' : `, informado ${moeda(x.informado)}`}</small></span><strong>${x.informado == null ? '' : 'Dif. ' + moeda(x.informado - x.esperado)}</strong></div>`).join('')}</div>
  <p>Inicial: ${moeda(c.inicial)}. Total registrado: ${moeda(total(c.fechamento.map(x => ({ valor: x.entradas }))))}</p>${c.movimentos.map(m => `<p>${m.tipo}: ${moeda(m.valor)}, ${limpar(m.motivo)}</p>`).join('')}`;
}

function telaCaixa(arg) {
  const aberto = dados.caixas.find(c => !c.fechadoEm), visto = dados.caixas.find(c => c.id === +arg && c.fechadoEm);
  if (visto) { $('#tela').innerHTML = `<h1>Fechamento ${dataBR(visto.data)}</h1>${relatorioCaixa(visto)}<div class="atalhos"><button class="botao" onclick="print()">Imprimir</button><a class="botao" href="#caixa">Voltar</a></div>`; return; }
  const anteriores = dados.caixas.filter(c => c.fechadoEm).reverse().map(c => `<a class="card" href="#caixa/${c.id}">Fechamento de ${dataBR(c.data)}</a>`).join('');
  if (!aberto) {
    $('#tela').innerHTML = `<h1>Caixa</h1><form class="card">${campo('inicial', 'Valor inicial em dinheiro (R$)', '', 'type="number" inputmode="decimal" min="0" step="0.01" required')}<button class="botao">Abrir caixa</button><p id="status" role="status"></p></form><h2>Fechamentos</h2><div class="lista">${anteriores || '<p class="card vazio">Nenhum fechamento.</p>'}</div>`;
    return aoEnviar(async f => {
      if ((await BD.listar('caixas')).some(c => !c.fechadoEm)) throw new Error('Já existe um caixa aberto.');
      await BD.cadastrar('caixas', { data: diaISO(new Date()), abertoEm: new Date().toISOString(), inicial: +f.inicial.value, movimentos: [] });
      await navegar();
    });
  }
  const resumo = resumoCaixa(aberto);
  $('#tela').innerHTML = `<h1>Caixa aberto</h1>${relatorioCaixa({ ...aberto, fechamento: resumo })}
  <div class="atalhos"><a class="botao" href="#financeiro/receita/novo">Registrar entrada</a><a class="botao" href="#financeiro/despesa/novo">Registrar saída</a></div>
  <h2>Retirada ou reforço</h2><form id="mov" class="card">${selecao('tipo', 'Tipo', ['Retirada', 'Reforço'])}${campo('quantia', 'Valor (R$)', '', VALOR)}${campo('motivo', 'Motivo', '', 'required maxlength="60"')}<button class="botao">Registrar</button></form>
  <h2>Fechar caixa</h2><form id="fechar" class="card">${resumo.map((x, i) => campo('v' + i, `${limpar(x.forma)} conferido (R$)`, '', 'type="number" inputmode="decimal" step="0.01" required')).join('')}<button class="botao">Fechar caixa</button></form><p id="status" role="status"></p>`;
  const enviar = (form, acao) => $(form).onsubmit = async e => {
    e.preventDefault();
    const botao = e.target.querySelector('button'); botao.disabled = true;
    try { await acao(e.target.elements); await navegar(); } catch (erro) { $('#status').textContent = erro.message; botao.disabled = false; }
  };
  enviar('#mov', f => BD.editar('caixas', aberto.id, { movimentos: [...aberto.movimentos, { tipo: f.tipo.value, valor: +f.quantia.value, motivo: f.motivo.value.trim() }] }));
  enviar('#fechar', async f => {
    if (!confirm('Fechar o caixa? Depois não será possível alterar.')) throw new Error('Fechamento não confirmado.');
    await BD.editar('caixas', aberto.id, { fechadoEm: new Date().toISOString(), fechamento: resumo.map((x, i) => ({ ...x, informado: +f['v' + i].value })) });
  });
}
