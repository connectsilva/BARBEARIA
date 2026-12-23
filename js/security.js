// Barreira local contra curiosos. Não equivale à proteção de um servidor: os dados não são criptografados.
let bloqueado = true, ocioso;
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function derivar(senha, sal) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 200000 }, chave, 256));
}
async function definirSenha(senha, repetir) {
  if (senha.length < 6) throw new Error('A senha precisa de pelo menos 6 caracteres.');
  if (senha !== repetir) throw new Error('As senhas não conferem.');
  const sal = novoUid();
  await BD.salvarConfig('senha', { sal, hash: await derivar(senha, sal) });
}
const senhaCorreta = async (senha, s) => await derivar(senha, s.sal) === s.hash;

async function bloquear() {
  bloqueado = true; clearTimeout(ocioso); pararCamera(); grafico?.destroy(); grafico = null;
  $('#tela').innerHTML = '';
  const salva = await BD.lerConfig('senha'), tela = $('#bloqueio');
  const entrada = (n, t) => `<label>${t}<input type="password" name="${n}" required autocomplete="${salva ? 'current' : 'new'}-password"></label>`;
  tela.innerHTML = `<form class="card">${barbearia.logo ? `<img src="${limpar(barbearia.logo)}" alt="Logotipo">` : ''}<h1>${limpar(barbearia.nome || 'Barber Pro')}</h1>
  ${salva ? entrada('senha', 'Senha') : '<p>Primeiro acesso: crie a senha administrativa.</p>' + entrada('senha', 'Nova senha') + entrada('repetir', 'Repita a senha')}
  <button class="botao">${salva ? 'Entrar' : 'Criar senha'}</button><p role="status"></p></form>`;
  tela.hidden = false;
  const form = tela.querySelector('form');
  let erros = 0;
  form.onsubmit = async e => {
    e.preventDefault();
    const botao = form.querySelector('button'), f = form.elements; botao.disabled = true;
    try {
      if (!salva) await definirSenha(f.senha.value, f.repetir.value);
      else if (!await senhaCorreta(f.senha.value, salva)) {
        await new Promise(ok => setTimeout(ok, Math.min(++erros, 10) * 500));
        throw new Error('Senha incorreta.');
      }
      bloqueado = false; tela.hidden = true; tela.innerHTML = ''; ultimoUso = Date.now(); ativo(); navegar();
    } catch (erro) { form.querySelector('[role=status]').textContent = erro.message; botao.disabled = false; }
  };
}
// Bloqueia depois de 10 minutos sem uso, mesmo que o celular suspenda o temporizador.
let ultimoUso = Date.now();
function ativo() {
  if (bloqueado) return;
  if (Date.now() - ultimoUso > 6e5 && ultimoUso) return bloquear();
  ultimoUso = Date.now(); clearTimeout(ocioso); ocioso = setTimeout(bloquear, 6e5);
}
['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, () => ativo()));
document.addEventListener('visibilitychange', () => { if (!document.hidden) ativo(); });
