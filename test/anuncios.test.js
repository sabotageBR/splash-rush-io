// Quando pedir o intersticial e quando oferecer o premiado (src/jogo/anuncios.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  intervaloDevido, oferecerDobro, CORRIDAS_ANTES_DO_INTERVALO, SEGUNDOS_ANTES_DO_INTERVALO, FOLGA_ANUNCIO,
} from '../src/jogo/anuncios.js';

test('portal comum: so depois de 4 corridas E 4 min de jogo; sem piso local (a frequencia e do SDK)', () => {
  const comum = (corridas, tempoJogo, ultimoAnuncio) => intervaloDevido({ soNoClique: false, corridas, tempoJogo, ultimoAnuncio });
  assert.equal(comum(CORRIDAS_ANTES_DO_INTERVALO - 1, 999), false);
  assert.equal(comum(CORRIDAS_ANTES_DO_INTERVALO, SEGUNDOS_ANTES_DO_INTERVALO - 1), false);
  assert.equal(comum(CORRIDAS_ANTES_DO_INTERVALO, SEGUNDOS_ANTES_DO_INTERVALO), true);
  assert.equal(comum(9, 300, 299), true, 'o portal comum nao conta folga');
});

test('portal que exige clique: ja depois da 1a corrida, sem esperar 4 min', () => {
  const y = (corridas, tempoJogo, ultimoAnuncio) => intervaloDevido({ soNoClique: true, corridas, tempoJogo, ultimoAnuncio });
  assert.equal(y(0, 50), false, 'nada antes de terminar a 1a corrida');
  assert.equal(y(1, 45), true, 'fim da 1a corrida (~47 s) ja pede');
});

test('portal que exige clique: piso so desde o ultimo anuncio que APARECEU; pedido pulado nao conta', () => {
  const y = (tempoJogo, ultimoAnuncio) => intervaloDevido({ soNoClique: true, corridas: 5, tempoJogo, ultimoAnuncio });
  assert.equal(y(100, 100 - FOLGA_ANUNCIO + 1), false);
  assert.equal(y(100, 100 - FOLGA_ANUNCIO), true);
  // o SDK pulou os pedidos de 60, 110 e 160 s (limite de ~180 s de relogio): o ultimo que apareceu foi em 0,
  // entao cada clique seguinte pede de novo, ate o SDK exibir
  for (const t of [60, 110, 160, 210]) assert.equal(y(t, 0), true, `pede de novo em ${t} s`);
  assert.equal(y(1000), true, 'nunca apareceu: pede');
});

test('premiado moedas x2: portal comum rodada sim, rodada nao a partir da 3; o que exige clique, toda rodada a partir da 2', () => {
  const comum = (rodada, ganhos = 50) => oferecerDobro({ soNoClique: false, rodada, ganhos });
  const y = (rodada, ganhos = 50) => oferecerDobro({ soNoClique: true, rodada, ganhos });
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((r) => comum(r)), [false, false, true, false, true, false, true]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((r) => y(r)), [false, true, true, true, true, true, true]);
  assert.equal(y(4, 19), false, 'ganho pequeno: dobrar nao vale o video');
  assert.equal(comum(5, 19), false);
});
