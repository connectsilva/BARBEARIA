const PREFIXO = 'BARBERPRO:';
let camera;
function pararCamera() { camera?.getTracks().forEach(t => t.stop()); camera = null; }

const carregarImagem = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

async function desenharCartao(c, f) {
  const tela = $('#cartao'), x = tela.getContext('2d');
  if (!x) return;
  const logo = barbearia.logo && await carregarImagem(barbearia.logo);
  const texto = (t, px, py, tam, cor = '#fff', larg = 560) => { x.fillStyle = cor; x.font = `600 ${tam}px Barlow, sans-serif`; x.fillText(t, px, py, larg); };
  x.fillStyle = '#000'; x.fillRect(0, 0, 1000, 560);
  x.strokeStyle = '#c9a24b'; x.lineWidth = 8; x.strokeRect(16, 16, 968, 528);
  if (logo) { const e = 130 / Math.max(logo.width, logo.height); x.drawImage(logo, 50, 50, logo.width * e, logo.height * e); }
  texto(barbearia.nome || 'Barber Pro', logo ? 200 : 50, 125, 48, '#c9a24b', logo ? 420 : 570);
  texto(c.nome, 50, 260, 46);
  texto(`${f.progresso} de ${regras.meta} cortes`, 50, 330, 34);
  x.fillStyle = '#333'; x.fillRect(50, 355, 540, 26);
  x.fillStyle = '#c9a24b'; x.fillRect(50, 355, 540 * f.progresso / regras.meta, 26);
  texto(f.premios ? `${regras.premio} disponível!` : `Faltam ${f.faltam} para: ${regras.premio}`, 50, 430, 30, '#c9a24b');
  texto('ID ' + c.uid, 50, 505, 20, '#aaa');
  if (!window.qrcode) return texto('QR indisponível', 660, 280, 30, '#fff', 290);
  const q = qrcode(0, 'M'); q.addData(PREFIXO + c.uid); q.make();
  const n = q.getModuleCount(), p = Math.floor(280 / n), ini = 660;
  x.fillStyle = '#fff'; x.fillRect(ini - 24, 116, n * p + 48, n * p + 48);
  x.fillStyle = '#000';
  for (let l = 0; l < n; l++) for (let k = 0; k < n; k++) if (q.isDark(l, k)) x.fillRect(ini + k * p, 140 + l * p, p, p);
}

function telaQR() {
  $('#tela').innerHTML = `<h1>Ler QR Code</h1><button class="botao" id="abrir">${icone('qr')}Abrir câmera</button><video id="video" playsinline muted hidden></video><p id="status" role="status"></p>
  <label class="busca">Ou pesquise o cliente<input type="search" id="busca" placeholder="Nome ou telefone"></label><div id="resultado" class="lista"></div>`;
  buscarClientes(dados.clientes, x => limpar(x.telefone));
  $('#abrir').onclick = async () => {
    const video = $('#video'), avisar = t => $('#status').textContent = t;
    if (!window.jsQR || !navigator.mediaDevices?.getUserMedia) return avisar('Leitor indisponível. Use o endereço HTTPS com internet, ou pesquise abaixo.');
    try {
      pararCamera();
      const fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (!video.isConnected) return fluxo.getTracks().forEach(t => t.stop());
      camera = fluxo; video.srcObject = fluxo; video.hidden = false; await video.play(); avisar('Aponte para o QR Code do cartão.');
      const tela = document.createElement('canvas'), x = tela.getContext('2d', { willReadFrequently: true });
      const ler = () => {
        if (!camera || !video.isConnected) return;
        if (video.videoWidth) {
          tela.width = video.videoWidth; tela.height = video.videoHeight; x.drawImage(video, 0, 0);
          const codigo = jsQR(x.getImageData(0, 0, tela.width, tela.height).data, tela.width, tela.height)?.data;
          if (codigo) {
            const c = dados.clientes.find(c => PREFIXO + c.uid === codigo);
            if (c) { pararCamera(); location.hash = 'fidelidade/' + c.id; return; }
            avisar('Este QR Code não é de um cliente cadastrado.');
          }
        }
        setTimeout(ler, 200);
      };
      ler();
    } catch { pararCamera(); avisar('Não foi possível usar a câmera. Autorize o acesso ou pesquise abaixo.'); }
  };
}
