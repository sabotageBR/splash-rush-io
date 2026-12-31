// Quando pedir o intervalo comercial (intersticial) e quando oferecer o video premiado. Pura: quem passa as
// corridas e os segundos de jogo e o main.js.
//
// Portal comum (Poki, CrazyGames, californiagames.io): intervalo so entre corridas, depois de 4 corridas e 4 min
// de jogo; a frequencia e do SDK do portal.
//
// Portal que exige clique (portal.intervaloSoNoClique, a Y8): o intersticial so sai logo depois de um clique no
// botao "Proxima corrida", nunca sozinho, e ja a partir da 1a corrida. Quem limita a frequencia de verdade e o SDK
// do portal (~180 s de relogio; a doc pede para chamar em toda pausa permitida, "you do not need to do the
// counting"). Um break pulado pelo SDK termina no adBreakDone sem beforeAd, nao pausa nada e NAO conta aqui: o
// proximo clique pede de novo. Fica so um piso local, FOLGA_ANUNCIO, desde o ultimo anuncio que APARECEU
// (intersticial ou premiado: o premiado tambem reinicia o intervalo do SDK).
//
// Ate a 3.1.1 a Y8 tinha as mesmas 4 corridas e 4 min do portal comum, mais 180 s de jogo desde o ultimo PEDIDO
// (pulado ou nao) e o cartao seguia sozinho em 4,5 s sem pedir nada: 1.379 plays e 165 impressoes em 15/12/2026.

/** Portal comum: corridas completas antes do primeiro intervalo. */
export const CORRIDAS_ANTES_DO_INTERVALO = 4;
/** Portal comum: s de jogo antes do primeiro intervalo. */
export const SEGUNDOS_ANTES_DO_INTERVALO = 240;
/** Portal que exige clique: corridas completas antes do primeiro intervalo. */
export const CORRIDAS_ANTES_NO_CLIQUE = 1;
/** Portal que exige clique: s de jogo desde o ultimo anuncio que apareceu (so um piso; o SDK limita). */
export const FOLGA_ANUNCIO = 60;
/** Premiado "moedas x2" no cartao: so com pelo menos tantas moedas ganhas. */
export const GANHO_MINIMO_DOBRO = 20;

/**
 * O intervalo pode ser pedido no fim desta corrida?
 * @param {{ soNoClique: boolean, corridas: number, tempoJogo: number, ultimoAnuncio?: number }} o
 *   corridas: completas (vida toda); tempoJogo e ultimoAnuncio em s de jogo (-Infinity = nunca).
 * @returns {boolean}
 */
export function intervaloDevido({ soNoClique, corridas, tempoJogo, ultimoAnuncio = -Infinity }) {
  if (!soNoClique) return corridas >= CORRIDAS_ANTES_DO_INTERVALO && tempoJogo >= SEGUNDOS_ANTES_DO_INTERVALO;
  return corridas >= CORRIDAS_ANTES_NO_CLIQUE && tempoJogo - ultimoAnuncio >= FOLGA_ANUNCIO;
}

/**
 * Oferecer "moedas x2" (premiado) no cartao de chegada desta rodada?
 * Portal comum: a partir da rodada 3, rodada sim, rodada nao. Portal que exige clique: o cartao espera o jogador
 * sempre que ha intervalo a pedir, entao a oferta vai em toda rodada a partir da 2a.
 * @param {{ soNoClique: boolean, rodada: number, ganhos: number }} o
 * @returns {boolean}
 */
export function oferecerDobro({ soNoClique, rodada, ganhos }) {
  if (ganhos < GANHO_MINIMO_DOBRO) return false;
  if (soNoClique) return rodada >= 2;
  return rodada >= 3 && rodada % 2 === 1;
}
