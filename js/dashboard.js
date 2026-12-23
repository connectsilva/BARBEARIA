// Cálculos do painel. Na Etapa 2, "dados" passará a vir do IndexedDB.
const dadosVazios = () => ({ receitas: [], despesas: [], atendimentos: [], clientes: [], agendamentos: [], produtos: [], servicos: [], recompensas: [], pontos: [], auditoria: [], despesas: [], fiados: [], caixas: [], movimentos: [] });

const diaISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const somar = (lista, de, ate) => lista.filter(x => x.data >= de && x.data <= ate).reduce((t, x) => t + Math.round(x.valor * 100), 0) / 100;
const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const inicioSemana = d => maisDias(d, -((d.getDay() + 6) % 7)); // segunda-feira

function calcularIndicadores(dados, agora = new Date()) {
  const hoje = diaISO(agora);
  const mes = diaISO(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const fatMes = somar(dados.receitas, mes, hoje);
  const despMes = somar(dados.despesas, mes, hoje);
  const feitos = dados.atendimentos.filter(a => a.status === 'concluido');
  const porServico = {};
  feitos.forEach(a => porServico[a.servicoId] = (porServico[a.servicoId] || 0) + 1);
  return {
    dia: somar(dados.receitas, hoje, hoje),
    semana: somar(dados.receitas, diaISO(inicioSemana(agora)), hoje),
    mes: fatMes, despesas: despMes, lucro: (Math.round(fatMes * 100) - Math.round(despMes * 100)) / 100,
    saldo: (Math.round(somar(dados.receitas, '', hoje) * 100) - Math.round(somar(dados.despesas, '', hoje) * 100)) / 100,
    atendimentos: feitos.length,
    clientes: dados.clientes.length,
    agenda: dados.agendamentos.filter(a => a.data === hoje && a.status !== 'cancelado'),
    topServicos: Object.entries(porServico).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, n]) => ({ nome: dados.servicos.find(s => String(s.id) === id)?.nome || 'Serviço removido', n })),
    estoqueBaixo: dados.produtos.filter(p => p.quantidade <= p.estoqueMinimo),
    premios: dados.recompensas.filter(r => r.status === 'disponivel')
  };
}

function serieFaturamento(receitas, periodo, agora = new Date()) {
  const qtd = { diario: 7, semanal: 4, mensal: 6 }[periodo];
  return Array.from({ length: qtd }, (_, i) => {
    const n = qtd - 1 - i;
    let de, ate, rotulo;
    if (periodo === 'diario') { de = ate = maisDias(agora, -n); }
    else if (periodo === 'semanal') { de = maisDias(inicioSemana(agora), -7 * n); ate = maisDias(de, 6); }
    else { de = new Date(agora.getFullYear(), agora.getMonth() - n, 1); ate = new Date(de.getFullYear(), de.getMonth() + 1, 0); }
    rotulo = de.toLocaleDateString('pt-BR', periodo === 'mensal' ? { month: 'short' } : { day: '2-digit', month: '2-digit' });
    return { rotulo, valor: somar(receitas, diaISO(de), diaISO(ate)) };
  });
}
