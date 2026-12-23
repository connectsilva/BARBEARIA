async function gerarBackup() {
  const tabelas = {};
  for (const t of Object.keys(TABELAS)) tabelas[t] = await BD.listar(t);
  tabelas.config = tabelas.config.filter(c => !['senha', 'ultimoBackup'].includes(c.chave));
  return { sistema: BANCO, versao: VERSAO, criadoEm: new Date().toISOString(), tabelas };
}

async function baixarBackup() {
  const dadosBackup = await gerarBackup();
  const url = URL.createObjectURL(new Blob([JSON.stringify(dadosBackup)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `barber-pro-backup-${diaISO(new Date())}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  await BD.salvarConfig('ultimoBackup', new Date().toISOString());
}

function validarBackup(b) {
  if (b?.sistema !== BANCO || b.versao > VERSAO || !b.tabelas) throw new Error('Este arquivo não é um backup válido do Barber Pro.');
  const numeros = ['valor', 'preco', 'custo', 'duracao', 'quantidade', 'qtd', 'estoqueMinimo', 'precoCompra', 'precoVenda', 'valorUnit', 'inicial', 'meta', 'esperado', 'entradas', 'saidas', 'id', 'clienteId', 'atendimentoId', 'produtoId'];
  const conferir = (obj) => Object.entries(obj).forEach(([k, v]) => {
    if (v && typeof v === 'object') return conferir(v);
    const ruim = (numeros.includes(k) && v != null && typeof v !== 'number')
      || (['horario', 'tipo', 'status', 'data'].includes(k) && /[<>"]/.test(v))
      || (['logo', 'foto'].includes(k) && v && !String(v).startsWith('data:image/'));
    if (ruim) throw new Error(`Backup com dado inválido no campo "${k}".`);
  });
  for (const t of Object.keys(TABELAS)) {
    if (!Array.isArray(b.tabelas[t])) throw new Error(`Backup incompleto: falta "${t}".`);
    b.tabelas[t].forEach(item => { if (!item || (t === 'config' ? !item.chave : !Number.isInteger(item.id))) throw new Error(`Registro inválido em "${t}".`); conferir(item); });
  }
}

// Substitui tudo em uma única transação: se qualquer registro falhar, os dados atuais permanecem.
async function restaurarBackup(b) {
  validarBackup(b);
  const senha = await BD.obter('config', 'senha'), db = await abrirBanco(), nomes = Object.keys(TABELAS);
  await new Promise((ok, falha) => {
    const tx = db.transaction(nomes, 'readwrite');
    tx.oncomplete = () => ok(); tx.onabort = () => falha(tx.error || new Error('Restauração cancelada.'));
    try {
      nomes.forEach(t => {
        const s = tx.objectStore(t); s.clear();
        b.tabelas[t].filter(i => i.chave !== 'senha').forEach(i => s.add(i));
      });
      if (senha) tx.objectStore('config').add(senha);
    } catch (e) { tx.abort(); falha(e); }
  });
}

async function ajustesSeguranca() {
  const ultimo = await BD.lerConfig('ultimoBackup');
  if (!$('#form-barbearia')) return;
  const entrada = (n, t) => `<label>${t}<input type="password" name="${n}" required></label>`;
  $('#tela').insertAdjacentHTML('beforeend', `<h2>Backup</h2><div class="card"><p>Último backup: ${ultimo ? new Date(ultimo).toLocaleString('pt-BR') : 'nunca'}</p>
  <p class="vazio">O arquivo contém dados dos clientes e não é criptografado. Guarde-o em local seguro, fora deste celular.</p>
  <button class="botao" id="exportar">Baixar backup</button><label class="busca">Restaurar de um arquivo<input type="file" id="importar" accept=".json,application/json"></label><p id="status3" role="status"></p></div>
  <h2>Segurança</h2><form id="form-senha" class="card">${entrada('atual', 'Senha atual')}${entrada('nova', 'Nova senha')}${entrada('repetir', 'Repita a nova senha')}<button class="botao">Trocar senha</button><p id="status4" role="status"></p></form>
  <p><button class="botao" id="sair">Bloquear agora</button></p>`);
  const avisar = (n, t) => $('#status' + n).textContent = t;
  $('#exportar').onclick = () => baixarBackup().then(() => avisar(3, 'Backup gerado. Confira se o arquivo foi salvo.'), e => avisar(3, e.message));
  $('#importar').onchange = async e => {
    const arquivo = e.target.files[0]; e.target.value = '';
    if (!arquivo) return;
    try {
      const b = JSON.parse(await arquivo.text()); validarBackup(b);
      if (!confirm(`Substituir TODOS os dados pelo backup de ${new Date(b.criadoEm).toLocaleString('pt-BR')}? Antes, uma cópia dos dados atuais será baixada.`)) return;
      await baixarBackup();
      if (!confirm('A cópia dos dados atuais foi salva? Toque em OK para restaurar.')) return;
      await restaurarBackup(b); location.reload();
    } catch (erro) { avisar(3, 'Não foi possível restaurar. ' + erro.message); }
  };
  $('#form-senha').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    try {
      if (!await senhaCorreta(f.atual.value, await BD.lerConfig('senha'))) throw new Error('Senha atual incorreta.');
      await definirSenha(f.nova.value, f.repetir.value); e.target.reset(); avisar(4, 'Senha alterada.');
    } catch (erro) { avisar(4, erro.message); }
  };
  $('#sair').onclick = bloquear;
}
