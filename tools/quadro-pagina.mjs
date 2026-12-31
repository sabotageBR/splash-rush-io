// [Flume Frenzy] Quadros da PAGINA inteira (canvas + HUD em DOM) no ?filme&hud, para as midias da Y8, que reprova
// print e video sem a interface do jogo ("Do not hide the game UI"). O __jogo.quadro() so devolve o canvas; aqui o
// print e do navegador (Page.captureScreenshot), com o HUD por cima.
//
// Relogio de filme: o print de cada quadro leva bem mais que 1/fps, entao o que anda no relogio real sairia
// acelerado no video (os nomes das manobras somem por setTimeout; o pipocar e as transicoes sao animacoes CSS).
// Depois de ligado (`__relogioFilme.ligar()`, ja com o jogo carregado), setTimeout e as animacoes CSS andam 1/fps
// por quadro, junto com o jogo. Antes de ligar, tudo segue no relogio real (carga, SDK, init).
// Uso: abrirChrome({ ..., antes: RELOGIO_FILME, args: argsSemSdk(alvo) }); depois quadroPagina(ch, 30).
import { ALVOS } from './empacotar.mjs';

export const RELOGIO_FILME = `(() => {
  const stReal = window.setTimeout.bind(window);
  const ctReal = window.clearTimeout.bind(window);
  let ligado = false;
  let agora = 0;
  let seq = 0;
  const fila = [];
  const vistas = new WeakSet();
  window.setTimeout = function (fn, ms, ...a) {
    if (!ligado) return stReal(fn, ms, ...a);
    const id = 0x40000000 + (++seq);
    fila.push({ id, t: agora + Math.max(0, Number(ms) || 0), fn, a });
    return id;
  };
  window.clearTimeout = function (id) {
    const i = fila.findIndex((x) => x.id === id);
    if (i >= 0) fila.splice(i, 1);
    else ctReal(id);
  };
  window.__relogioFilme = {
    ligar() {
      ligado = true;
      for (const an of document.getAnimations()) { vistas.add(an); an.pause(); }
    },
    passo(ms) {
      agora += ms;
      for (const an of document.getAnimations()) {
        if (!vistas.has(an)) { vistas.add(an); an.pause(); an.currentTime = 0; }
        else an.currentTime = (Number(an.currentTime) || 0) + ms;
      }
      fila.sort((x, y) => x.t - y.t || x.id - y.id);
      while (fila.length && fila[0].t <= agora) {
        const x = fila.shift();
        if (typeof x.fn === 'function') x.fn(...x.a);
      }
    },
  };
})();`;

/**
 * Bloqueia o SDK externo do alvo (como o tools/verificar-build.mjs): na gravacao nada de pre-roll, login ou
 * anuncio do portal por cima do jogo; o adaptador segue sem o SDK.
 * @param {string} alvo
 */
export function argsSemSdk(alvo) {
  const A = ALVOS[/** @type {keyof typeof ALVOS} */ (alvo)];
  const host = A && A.sdk.startsWith('http') ? new URL(A.sdk).host : '';
  return host ? [`--host-resolver-rules=MAP ${host} 127.0.0.1:9`] : [];
}

/**
 * Avanca um quadro do jogo e do relogio de filme e devolve o print da pagina.
 * @param {{ avaliar: (e: string) => Promise<any>, cmd: (m: string, p?: object) => Promise<any> }} ch
 * @param {number} fps
 * @param {{ formato?: 'jpeg'|'png', qualidade?: number, imagem?: boolean }} [o] imagem = false: so avanca
 */
export async function quadroPagina(ch, fps, { formato = 'jpeg', qualidade = 92, imagem = true } = {}) {
  await ch.avaliar(`(window.__jogo.quadro(${fps}, false), window.__relogioFilme.passo(${1000 / fps}), 0)`);
  if (!imagem) return null;
  const r = await ch.cmd('Page.captureScreenshot', formato === 'png' ? { format: 'png' } : { format: 'jpeg', quality: qualidade });
  return Buffer.from(r.result.data, 'base64');
}
