// [Flume Frenzy] Cores de cada parque (bible de arte do docs/GDD.md). As texturas do Grok sao as da
// Ilha Tropical; os outros parques tingem as mesmas texturas e trocam o cenario e o ceu.

/**
 * @typedef {object} Tema
 * @property {string} calha cor da calha
 * @property {string} calha2 segunda cor (listras dos Doces)
 * @property {string} borda borda da calha
 * @property {string} correnteza tinta da agua que corre na calha
 * @property {string[]} lagoa agua da lagoa: [fundo, clara]
 * @property {string} raso agua rasa em volta das ilhas
 * @property {string} marLonge a lagoa la longe (a cor do mar pintado no panorama)
 * @property {string[]} piscina agua da piscina: [funda, rasa]
 * @property {string} areia tinta das ilhas
 * @property {string} pilar
 * @property {string} tunel
 * @property {string} ceuTopo a cor do alto do panorama (a emenda some) e o que a calha molhada reflete de cima
 * @property {string} ceuHorizonte
 * @property {string} nevoa
 * @property {string} luz cor do sol
 * @property {string} chao cor do hemisferio de baixo
 * @property {{ contraste: number, saturacao: number, vinheta: number, sombra: number[], luz: number[] }} cor cor final
 *   (cor.js): sombra e luz multiplicam o vermelho, o verde e o azul dos tons escuros e dos claros
 * @property {string} [bichos] luz que tinge bichos, boias e plantas (sprites, sem luz propria)
 * @property {boolean} [cinza] tinge versoes em cinza da areia (parques que nao sao o tropical)
 * @property {boolean} [cinzaCorrenteza] tambem a agua que corre na calha (Gelo)
 * @property {{ alto: string, meio: string, baixo: string, nuvem: string }} [poente] panorama repintado (por do sol): ceu de
 *   cima, do meio e do horizonte, e a luz que tinge nuvens e ilhas
 */

/** @type {Record<string, Tema>} */
export const TEMAS = {
  tropical: {
    calha: '#ff7a3d', calha2: '#ff7a3d', borda: '#fff4e0', correnteza: '#bff6ff', lagoa: ['#0a8fc6', '#3fdcea'],
    raso: '#a4f7e4', marLonge: '#12b6e4', piscina: ['#18b2e2', '#93f3f6'],
    areia: '#ffffff', pilar: '#f2efe6', tunel: '#ffd23f', ceuTopo: '#0183e7', ceuHorizonte: '#bfeeff', nevoa: '#bfeaf5',
    luz: '#fff6e0', chao: '#5fb8a0',
    cor: { contraste: 1.1, saturacao: 1.08, vinheta: 0.14, sombra: [0.93, 0.97, 1.06], luz: [1.03, 1.0, 0.97] },
  },
  doces: {
    calha: '#ff8fc8', calha2: '#7fe8c8', borda: '#ffffff', correnteza: '#e8fbff', lagoa: ['#dd559f', '#ffa9d6'],
    raso: '#ffe3f0', marLonge: '#fb90c5', piscina: ['#58c8ee', '#d4faff'],
    areia: '#ffe2c4', pilar: '#fff3d6', tunel: '#b98cff', ceuTopo: '#8b7dd9', ceuHorizonte: '#ffe1f3', nevoa: '#f7dcf0',
    luz: '#fff0f6', chao: '#d98cc0', cinza: true,
    cor: { contraste: 1.1, saturacao: 1.08, vinheta: 0.12, sombra: [0.96, 0.92, 1.07], luz: [1.03, 1.0, 0.99] },
  },
  gelo: {
    calha: '#4fb8ff', calha2: '#4fb8ff', borda: '#ffffff', correnteza: '#b6e6ff', lagoa: ['#1c79c6', '#79cdf4'],
    raso: '#d9f6ff', marLonge: '#1fa6ee', piscina: ['#3aa9e6', '#c6f3ff'],
    areia: '#f4fbff', pilar: '#e8f6ff', tunel: '#bdebff', ceuTopo: '#0085f0', ceuHorizonte: '#e8f7ff', nevoa: '#dcf1fb',
    luz: '#f4fbff', chao: '#9fc8e0', cinza: true, cinzaCorrenteza: true,
    cor: { contraste: 1.12, saturacao: 1.05, vinheta: 0.14, sombra: [0.88, 0.95, 1.09], luz: [1.01, 1.01, 1.02] },
  },
};

/** Por do sol (evento): so a luz, o ceu e a agua mudam. */
export const POR_DO_SOL = { ceuTopo: '#5a4bb0', ceuHorizonte: '#ffb36b', nevoa: '#f2b48c', luz: '#ffc48a', chao: '#7a5aa0',
  poente: { alto: '#5a4bb0', meio: '#f07a86', baixo: '#ffc873', nuvem: '#ffd0a4' },
  cinza: true, areia: '#ffd8a0', lagoa: ['#345a9e', '#dd8f9c'], raso: '#ffdca8', marLonge: '#a56f9e',
  piscina: ['#3f93b8', '#ffd2a6'], bichos: '#ffe2c0',
  cor: { contraste: 1.14, saturacao: 1.08, vinheta: 0.2, sombra: [0.88, 0.84, 1.08], luz: [1.1, 0.98, 0.82] } };
