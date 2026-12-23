// Única camada que conversa com o armazenamento (facilita trocar por servidor no futuro).
const BANCO = 'barber-pro', VERSAO = 1;
// tabela: índices [campo, único]
const TABELAS = {
  clientes: [['uid', true], ['nome'], ['telefone']], servicos: [['nome', true]],
  agendamentos: [['data'], ['clienteId']], atendimentos: [['data'], ['clienteId']],
  pontos: [['atendimentoId', true], ['clienteId']], recompensas: [['clienteId']],
  receitas: [['data'], ['origem', true]], despesas: [['data']], caixas: [['data']],
  produtos: [['nome']], movimentos: [['produtoId']], fiados: [['clienteId']],
  metas: [], auditoria: [['data']], config: []
};
let conexao;

function abrirBanco() {
  return conexao ||= new Promise((ok, falha) => {
    const pedido = indexedDB.open(BANCO, VERSAO);
    // Atualizações só acrescentam o que falta: nada é apagado.
    pedido.onupgradeneeded = () => {
      for (const [nome, indices] of Object.entries(TABELAS)) {
        const t = pedido.result.objectStoreNames.contains(nome)
          ? pedido.transaction.objectStore(nome)
          : pedido.result.createObjectStore(nome, nome === 'config' ? { keyPath: 'chave' } : { keyPath: 'id', autoIncrement: true });
        for (const [campo, unique] of indices)
          if (!t.indexNames.contains(campo)) t.createIndex(campo, campo, { unique: !!unique });
      }
    };
    pedido.onsuccess = () => { pedido.result.onversionchange = () => pedido.result.close(); ok(pedido.result); };
    pedido.onerror = () => falha(pedido.error);
    pedido.onblocked = () => falha(new Error('Feche as outras abas do sistema.'));
  });
}

// Só confirma depois que a transação é realmente gravada.
async function operar(tabela, modo, acao) {
  const db = await abrirBanco();
  return new Promise((ok, falha) => {
    const tx = db.transaction(tabela, modo);
    const pedido = acao(tx.objectStore(tabela));
    tx.oncomplete = () => ok(pedido.result);
    tx.onabort = tx.onerror = () => falha(tx.error || pedido.error);
  });
}

const BD = {
  cadastrar: (t, item) => operar(t, 'readwrite', s => s.add({ ...item, criadoEm: new Date().toISOString() })),
  editar: async (t, id, mudancas) => {
    const atual = await BD.obter(t, id);
    if (!atual) throw new Error('Registro não encontrado.');
    return operar(t, 'readwrite', s => s.put({ ...atual, ...mudancas, id, atualizadoEm: new Date().toISOString() }));
  },
  excluir: (t, id) => operar(t, 'readwrite', s => s.delete(id)),
  obter: (t, id) => operar(t, 'readonly', s => s.get(id)),
  listar: t => operar(t, 'readonly', s => s.getAll()),
  lerConfig: async chave => (await BD.obter('config', chave))?.valor,
  salvarConfig: (chave, valor) => operar('config', 'readwrite', s => s.put({ chave, valor }))
};

async function carregarDados() {
  const dados = dadosVazios();
  await Promise.all(Object.keys(dados).map(async t => dados[t] = await BD.listar(t)));
  return dados;
}
