let barbearia = { nome: '', telefone: '', endereco: '', logo: '' };

function aplicarMarca() {
  $('.marca strong').textContent = barbearia.nome || 'Barber Pro';
  $('.logo').innerHTML = barbearia.logo ? `<img src="${limpar(barbearia.logo)}" alt="Logotipo">` : 'BP';
}

// Reduz a imagem antes de guardar, para não ocupar espaço à toa.
async function prepararLogo(arquivo) {
  if (!/^image\/(png|jpeg|webp)$/.test(arquivo.type)) throw new Error('Use uma imagem PNG, JPG ou WebP.');
  const img = await createImageBitmap(arquivo);
  const escala = Math.min(1, 512 / Math.max(img.width, img.height));
  const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * escala), height: Math.round(img.height * escala) });
  tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/png');
}

function telaAjustes() {
  const campo = (id, rotulo, extra) => `<label>${rotulo}<input name="${id}" value="${limpar(barbearia[id])}" ${extra}></label>`;
  $('#tela').innerHTML = `<h1>Configurações</h1>
  <form id="form-barbearia" class="card">
    ${campo('nome', 'Nome da barbearia', 'required maxlength="40"')}
    ${campo('telefone', 'Telefone', 'type="tel" maxlength="20"')}
    ${campo('endereco', 'Endereço', 'maxlength="120"')}
    <label>Logotipo<input type="file" name="arquivo" accept="image/png,image/jpeg,image/webp"></label>
    <button class="botao">Salvar dados</button>
    ${barbearia.logo ? '<button type="button" class="botao" id="remover-logo">Remover logotipo</button>' : ''}
    <p id="status" role="status"></p>
  </form>
  <h2>Banco de dados</h2>
  <button class="botao" id="testar">Testar banco de dados</button>
  <p id="resultado" class="vazio" role="status"></p>`;

  ajustesAgenda();
  ajustesSeguranca();
  const avisar = t => $('#status').textContent = t;
  const gravar = async (novo, mensagem) => {
    await BD.salvarConfig('barbearia', novo);
    barbearia = novo; aplicarMarca(); telaAjustes(); avisar(mensagem);
  };
  $('#form-barbearia').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    try {
      const nome = f.nome.value.trim(), telefone = f.telefone.value.trim();
      if (!nome) throw new Error('Informe o nome da barbearia.');
      if (telefone && telefone.replace(/\D/g, '').length < 10) throw new Error('Informe o telefone com DDD.');
      const arquivo = f.arquivo.files[0];
      await gravar({ nome, telefone, endereco: f.endereco.value.trim(), logo: arquivo ? await prepararLogo(arquivo) : barbearia.logo }, 'Dados salvos.');
    } catch (erro) { avisar('Não foi possível salvar. ' + erro.message); }
  };
  if (barbearia.logo) $('#remover-logo').onclick = async () => {
    if (!confirm('Remover o logotipo?')) return;
    try { await gravar({ ...barbearia, logo: '' }, 'Logotipo removido.'); } catch (erro) { avisar(erro.message); }
  };
  $('#testar').onclick = async () => {
    let id;
    try {
      id = await BD.cadastrar('auditoria', { data: diaISO(new Date()), acao: 'teste' });
      await BD.editar('auditoria', id, { acao: 'teste editado' });
      if ((await BD.obter('auditoria', id)).acao !== 'teste editado') throw new Error('Edição não gravada.');
      await BD.excluir('auditoria', id);
      if (await BD.obter('auditoria', id)) throw new Error('Exclusão não realizada.');
      $('#resultado').textContent = 'Cadastro, consulta, edição e exclusão funcionaram.';
    } catch (erro) {
      if (id) await BD.excluir('auditoria', id).catch(() => {});
      $('#resultado').textContent = 'Falha no banco: ' + erro.message;
    }
  };
}
