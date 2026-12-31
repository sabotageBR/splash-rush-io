// [Flume Frenzy] Desenho dos corredores: boia de tras, personagem e boia da frente (a borda de perto
// da boia cobre a cintura do bicho), em billboard esferico com o giro da parede da calha. O angulo do
// sprite (de costas, costas-esquerda, costas-direita) sai do rumo do corredor em relacao a camera.
// Mais a espuma de rastro, a sombra em bolha e as moedas do evento.
//
// 2.0.0 (sem tremor): posicao, rumo e angulo na calha interpolados entre o passo anterior e o atual
// (fracao `alfa` do laco); troca de angulo do sprite com histerese; giro suavizado; quem passa colado na
// camera encolhe e some aos poucos (antes sumia de um quadro para o outro). Nada e alocado por quadro.
//
// 3.1.0 (manobras): no voo final boia e bicho giram juntos em volta do meio do corpo. Com a camera de lado, o
// mortal e um giro na tela; o giro (360) estreita e espelha o sprite e troca para o angulo de lado; o superman
// solta a boia (fica para tras) e deita o bicho com a cabeca para a frente. Na piscina, quem caiu afunda e boia.
//
// 3.1.1: a borda da frente cobre exatamente a parte de baixo da boia de tras (o desloc do billboard.js agora so
// muda a profundidade): uma boia so por corredor, em qualquer distancia da camera. E o pontilhado (esmaecer) so vale
// para quem TAPA o jogador: mais perto da camera que ele e com o sprite por cima do dele na tela. Antes todo rival a
// menos de 7 m da camera esmaecia, e na largada os vizinhos de fileira do jogador (ao lado, sem tapar nada) ficavam
// pontilhados por cima dos outros. Quem esta ao lado fica inteiro e sai da tela pela borda, como objeto de verdade;
// quem esta logo atras do jogador (ate 60% do caminho ate a camera) fica inteiro, desenhado atras dele; so
// esmaece quem tapa mais perto que isso ou ja enche a tela colado na lente. A troca e suave (nada de piscar).
import * as THREE from 'three';
import { DS, RAIO } from '../jogo/constantes.js';
import { MANOBRA } from '../jogo/manobras.js';
import { celulaPers, ICONE } from './arte.js';
import { criarBillboards } from './billboard.js';
import { criarCorpos } from './sombras.js';

const TAM_BOIA = 2.1;
const TAM_PERS = 1.75;
/** altura do corredor desenhado (do pe da boia ao alto do bicho), por peso: o retangulo de quem tapa quem */
const ALT_SPRITE = TAM_BOIA * 0.4 + TAM_PERS;
/** prioridade do jogador na profundidade (fracao da distancia dele a camera): quem esta ate isso mais perto da
 * camera fica atras dele no desenho */
const PRIORIDADE = 0.6;
/** fracao da celula da boia que forma a borda de perto (a parte de baixo da imagem) */
const FRENTE = 0.36;
/** histerese do angulo do sprite: entra de lado acima de ENTRA, volta de costas abaixo de SAI */
const ENTRA = 0.3;
const SAI = 0.16;

function texSombraEspuma() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  // celula 0: espuma (branca, macia, com gotas)
  let gr = g.createRadialGradient(64, 76, 4, 64, 76, 58);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.6, 'rgba(235,252,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(64, 80, 60, 40, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(64 + Math.cos(a) * 52, 70 - Math.sin(a) * 40, 4 + (i % 3) * 2, 0, Math.PI * 2);
    g.fill();
  }
  // celula 1: sombra
  gr = g.createRadialGradient(192, 64, 2, 192, 64, 60);
  gr.addColorStop(0, 'rgba(10,40,60,0.55)');
  gr.addColorStop(1, 'rgba(10,40,60,0)');
  g.fillStyle = gr;
  g.fillRect(128, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param {import('./arte.js').Arte} arte
 * @param {number} max corredores
 */
export function criarDesenhoCorredores(arte, max) {
  const grupo = new THREE.Group();
  const pers = criarBillboards(arte.atlasPers.textura, max, { nevoa: true, corte: 0.45 });
  const boias = criarBillboards(arte.atlasBoias.textura, max * 2, { nevoa: true, corte: 0.45 });
  const texSE = texSombraEspuma();
  const espuma = criarBillboards(texSE, max, { transparente: true, corte: 0.02 });
  const moedas = criarBillboards(arte.atlasIcones.textura, 400, { corte: 0.45 });
  pers.malha.renderOrder = 4;
  boias.malha.renderOrder = 4;
  espuma.malha.renderOrder = 5;
  grupo.add(pers.malha, boias.malha, espuma.malha, moedas.malha);
  const celEspuma = { u0: 0, v0: 0, du: 0.5, dv: 1 };

  // sombras: decalques chatos (InstancedMesh) deitados na superficie
  // curvas como a calha: o x do plano sobe com o quadrado (a escala em y da o raio). Reto, o plano entrava na parede e
  // a mancha aparecia cortada em angulo
  const gSombra = new THREE.PlaneGeometry(1, 1, 6, 1);
  gSombra.rotateX(-Math.PI / 2);
  const posS = gSombra.getAttribute('position');
  for (let i = 0; i < posS.count; i++) posS.setY(i, posS.getX(i) ** 2);
  const uvS = gSombra.getAttribute('uv');
  for (let i = 0; i < uvS.count; i++) uvS.setX(i, 0.5 + uvS.getX(i) * 0.5);
  const mSombra = new THREE.MeshBasicMaterial({ map: texSE, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const sombras = new THREE.InstancedMesh(gSombra, mSombra, max);
  sombras.frustumCulled = false;
  sombras.renderOrder = 3;
  grupo.add(sombras);
  // com a sombra projetada ligada (computador), quem lanca e um corpo simples; a mancha fica fraca, so o contato
  const corpos = criarCorpos(max);
  grupo.add(corpos.malha);
  const rumo = new THREE.Vector3();
  const lateral = new THREE.Vector3();
  /** normal do chao COM o declive da descida (a dos sprites nao tem): sem ele a mancha enterrava na calha */
  const chao = new THREE.Vector3();

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const mc = new THREE.Matrix4();
  const esc = new THREE.Vector3();
  const cimaMundo = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  /** posicoes de desenho (interpoladas), para rotulos e camera, por id */
  const pos = Array.from({ length: max }, () => new THREE.Vector3());
  /** s interpolado por id (camera) */
  const sDesenho = new Float64Array(max);
  const visivel = new Array(max).fill(false);
  /** estado de desenho por corredor: angulo do sprite (histerese) e giro suavizado */
  const angSprite = new Int8Array(max);
  const giroS = new Float64Array(max);
  const giroIni = new Uint8Array(max);
  /** esmaecimento suavizado (1 inteiro, 0 sumido) e se ja comecou */
  const fadeS = new Float64Array(max);
  const fadeIni = new Uint8Array(max);
  /** quantos corredores sairam esmaecidos (pontilhados) no ultimo quadro (prova das midias) */
  let esmaecidos = 0;
  /** ponto na camera: profundidade (m adiante) e posicao na vista */
  const vista = { d: 0, x: 0, y: 0 };
  /** @param {THREE.PerspectiveCamera} camera @param {number} x @param {number} y @param {number} z */
  function naVista(camera, x, y, z) {
    const m = camera.matrixWorldInverse.elements;
    vista.x = m[0] * x + m[4] * y + m[8] * z + m[12];
    vista.y = m[1] * x + m[5] * y + m[9] * z + m[13];
    vista.d = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
    return vista;
  }

  /**
   * Boia e bicho numa manobra do voo final: os dois giram juntos em volta do meio do corpo (no plano da tela).
   * @param {import('../jogo/corrida.js').Corredor} k
   * @param {number} x @param {number} y @param {number} z pe (interpolado)
   * @param {number} hx @param {number} hz rumo
   * @param {number} giro giro base do sprite @param {number} ang angulo do sprite (0 costas, 1, 2 de lado)
   * @param {number} tamB @param {number} tamP @param {number} assento
   * @param {import('./arte.js').Celula} cb celula da boia @param {number} fade
   * @param {THREE.PerspectiveCamera} camera
   * @param {number} ex m a mais para a camera (prioridade do jogador)
   */
  function desenharManobra(k, x, y, z, hx, hz, giro, ang, tamB, tamP, assento, cb, fade, camera, ex) {
    const m = /** @type {import('../jogo/manobras.js').EstadoManobras} */ (k.man);
    // sentido da frente na tela: o mortal (para tras) gira a cabeca para tras
    v1.set(x, y, z).project(camera);
    v2.set(x + hx * 3, y, z + hz * 3).project(camera);
    const fs = v2.x >= v1.x ? 1 : -1;
    const rot = giro + m.m * fs;
    // giro (360): estreita e espelha; de lado troca para o angulo de lado
    const cg = Math.cos(m.g);
    const sg = Math.sin(m.g);
    let angG = ang;
    let larg;
    if (Math.abs(sg) > 0.72) {
      angG = sg > 0 ? 1 : 2;
      larg = 0.78 + 0.22 * Math.abs(sg);
    } else larg = (cg < 0 ? -1 : 1) * (0.35 + 0.65 * Math.abs(cg));
    const pose = m.pose;
    const hc = assento + tamP * 0.42;
    // eixos da camera no mundo (direita e cima da tela)
    const e = camera.matrixWorld.elements;
    const cxw = x + e[4] * hc;
    const cyw = y + e[5] * hc;
    const czw = z + e[6] * hc;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    // deslocamento (na tela, relativo ao meio do corpo) -> ponto do mundo, girado junto com o corpo
    const por = (/** @type {any} */ b, /** @type {number} */ ox, /** @type {number} */ oy, /** @type {number} */ w, /** @type {number} */ h,
      /** @type {any} */ cel, /** @type {number} */ r, /** @type {number} */ desloc, /** @type {number} */ corta) => {
      const rx = ox * cs - oy * sn;
      const ry = ox * sn + oy * cs;
      b.por(cxw + e[0] * rx + e[4] * ry, cyw + e[1] * rx + e[5] * ry, czw + e[2] * rx + e[6] * ry, w, h, cel, r, desloc, corta, fade);
    };
    // superman: a boia fica para tras (e inclina), o bicho vai para a frente e deita com a cabeca adiante
    const rotB = rot + fs * 0.5 * pose;
    por(boias, -fs * 0.6 * pose, -hc + 0.2 * pose, tamB * larg, tamB, cb, rotB, ex - 0.25, 1);
    const cp = arte.atlasPers.celulas[celulaPers(k.personagem, angG)];
    por(pers, fs * 0.8 * pose, assento - hc - 0.1 * pose, tamP * larg * (1 + 0.12 * pose), tamP * (1 + 0.12 * pose), cp, rot - fs * (Math.PI / 2) * pose, ex, 1);
    if (pose < 0.5) por(boias, -fs * 0.6 * pose, -hc + 0.2 * pose, tamB * larg, tamB, cb, rotB, ex + 0.25, FRENTE);
  }

  /**
   * Posicao de desenho de um corredor (interpolada entre o passo anterior e o atual; teletransporte sem interpolar)
   * em pos[id] e sDesenho[id]. Na piscina afunda e boia; na lagoa afunda.
   * @param {import('../jogo/corrida.js').Corredor} k @param {number} a fracao (0..1) @param {number} t tempo (balanco)
   */
  function interpolar(k, a, t) {
    const f = k.salto ? 1 : a;
    let y = k.py + (k.y - k.py) * f;
    if (k.estado === 'chegou') {
      // mergulhou na piscina: afunda um pouco e volta boiando
      const afunda = Math.max(0, 1 - k.tEstado * 1.6);
      y = MANOBRA.agua - 0.3 - 1.1 * afunda * afunda + Math.sin(t * 2 + k.id) * 0.06;
    } else if (k.estado === 'agua') {
      y = -Math.min(1.4, k.tEstado * 1.6);
    }
    sDesenho[k.id] = k.ps + (k.s - k.ps) * f;
    return pos[k.id].set(k.px + (k.x - k.px) * f, y, k.pz + (k.z - k.pz) * f);
  }

  /**
   * Desenha todos (chamar DEPOIS de mover a camera neste quadro: quem esmaece e julgado na tela deste quadro).
   * @param {import('../jogo/corrida.js').Corrida} c
   * @param {THREE.PerspectiveCamera} camera
   * @param {number} t tempo (balanco)
   * @param {import('../jogo/corrida.js').Corredor} jogador
   * @param {number} a fracao de interpolacao (0..1)
   * @param {number} dt s de desenho
   * @param {boolean} projetada a sombra do sol esta ligada
   */
  function atualizar(c, camera, t, jogador, a, dt, projetada) {
    pers.limpar();
    boias.limpar();
    espuma.limpar();
    const p = c.pista;
    const fx = -camera.matrixWorld.elements[8];
    const fz = -camera.matrixWorld.elements[10];
    const fl = Math.hypot(fx, fz) || 1;
    const dirX = -fz / fl;
    const dirZ = fx / fl;
    const kg = Math.min(1, dt * 14);
    const kf = Math.min(1, dt * 8);
    let ns = 0;
    let nc = 0;
    mSombra.opacity = projetada ? 0.5 : 1;
    esmaecidos = 0;
    // o jogador na camera: retangulo do sprite na tela (em x/d, y/d); quem cobre boa parte dele o tapa
    const pj = interpolar(jogador, a, t);
    const vj = naVista(camera, pj.x, pj.y, pj.z);
    const dj = Math.max(0.5, vj.d);
    const jx0 = (vj.x - TAM_BOIA * jogador.peso * 0.5) / dj;
    const jx1 = (vj.x + TAM_BOIA * jogador.peso * 0.5) / dj;
    const jy0 = vj.y / dj;
    const jy1 = (vj.y + ALT_SPRITE * jogador.peso) / dj;
    const areaJ = (jx1 - jx0) * (jy1 - jy0);
    // prioridade do jogador: desenhado mais perto da camera (ao longo do raio, sem mudar nada na tela), por cima de
    // quem esta logo atras dele; menos quando a camera esta muito perto (o plano de corte)
    const prioridade = Math.min(PRIORIDADE * dj, Math.max(0, dj - 1));
    // meia tela em x/d e y/d (o que cai fora disso ja saiu de cena)
    const ty = Math.tan((camera.fov * Math.PI) / 360);
    const tx = ty * camera.aspect;
    for (const k of c.corredores) {
      visivel[k.id] = false;
      if (k.estado === 'fora') continue;
      // interpolacao entre o passo anterior e o atual (teletransporte: sem interpolar)
      const f = k.salto ? 1 : a;
      const P = interpolar(k, a, t);
      const x = P.x;
      const y = P.y;
      const z = P.z;
      const hx = k.phx + (k.hx - k.phx) * f;
      const hz = k.phz + (k.hz - k.phz) * f;
      const alfa = k.palfa + (k.alfa - k.palfa) * f;
      let declive = 0;
      // normal da superficie (o "para cima" do corredor)
      if (k.estado === 'calha' || k.estado === 'pronto') {
        const i = Math.min(p.n - 1, Math.round(sDesenho[k.id] / DS));
        const rx = -p.hz[i];
        const rz = p.hx[i];
        normal.set(-rx * Math.sin(alfa), Math.cos(alfa), -rz * Math.sin(alfa));
        declive = p.inc[i];
      } else normal.copy(cimaMundo);
      // quem TAPA o jogador (mais perto da camera e por cima dele na tela) esmaece aos poucos (nada de sumir de
      // repente); quem esta ao lado fica inteiro; na lente (ou atras dela) nao se desenha
      let escala = 1;
      if (k !== jogador) {
        const vk = naVista(camera, x, y, z);
        if (vk.d <= 0.5) {
          // volta ja no valor certo (no 1o quadro a camera ainda nem foi posta no lugar)
          fadeIni[k.id] = 0;
          continue;
        }
        let alvo = 1;
        if (vk.d < dj - 0.3) {
          const hk = ALT_SPRITE * k.peso;
          const kx0 = (vk.x - TAM_BOIA * k.peso * 0.5) / vk.d;
          const kx1 = (vk.x + TAM_BOIA * k.peso * 0.5) / vk.d;
          const ky0 = vk.y / vk.d;
          const ky1 = (vk.y + hk) / vk.d;
          // fracao do jogador coberta: de 35% a 65% passa a valer a rampa de antes pela distancia (atras do jogador
          // some antes; na frente, so colado na lente)
          const cobre = (Math.max(0, Math.min(kx1, jx1) - Math.max(kx0, jx0)) * Math.max(0, Math.min(ky1, jy1) - Math.max(ky0, jy0))) / areaJ;
          if (cobre > 0.35 && vk.d < dj - prioridade - 0.3) {
            const dc = Math.sqrt((x - camera.position.x) ** 2 + (y - camera.position.y) ** 2 + (z - camera.position.z) ** 2);
            const atras = sDesenho[k.id] < sDesenho[jogador.id] - 0.5;
            const ini = atras ? 4.5 : 3;
            const fim = atras ? 12 : 7;
            const rampa = dc < fim ? Math.max(0, Math.min(1, (dc - ini) / (fim - ini))) : 1;
            alvo = 1 - Math.min(1, (cobre - 0.35) / 0.3) * (1 - rampa);
          }
          // colado na lente (mesmo sem tapar o jogador): ocupando de 22% a 40% da tela, some antes de enche-la. Quem
          // fica para tras na largada passa por baixo da camera (camera.js) e sai pela borda inteiro, sem chegar a isso
          const tela = (Math.max(0, Math.min(kx1, tx) - Math.max(kx0, -tx)) * Math.max(0, Math.min(ky1, ty) - Math.max(ky0, -ty))) / (4 * tx * ty);
          if (tela > 0.22) alvo = Math.min(alvo, Math.max(0, 1 - (tela - 0.22) / 0.18));
        }
        if (!fadeIni[k.id] || k.salto) {
          fadeS[k.id] = alvo;
          fadeIni[k.id] = 1;
        } else fadeS[k.id] += (alvo - fadeS[k.id]) * kf;
        escala = fadeS[k.id] > 0.98 ? 1 : fadeS[k.id];
        if (escala <= 0.02) continue;
        if (escala < 1) esmaecidos++;
      }
      visivel[k.id] = true;
      // giro: a normal projetada na tela, suavizado
      v1.set(x, y, z).project(camera);
      v2.set(x + normal.x * 2, y + normal.y * 2, z + normal.z * 2).project(camera);
      const giroAlvo = v1.z < 1 && v2.z < 1 ? -Math.atan2((v2.x - v1.x) * camera.aspect, v2.y - v1.y) : 0;
      if (!giroIni[k.id] || k.salto) {
        giroS[k.id] = giroAlvo;
        giroIni[k.id] = 1;
      } else giroS[k.id] += (giroAlvo - giroS[k.id]) * kg;
      const giro = giroS[k.id];
      // angulo do sprite pelo rumo em relacao a camera, com histerese
      const lado = hx * dirX + hz * dirZ;
      let ang = angSprite[k.id];
      if (ang === 0) ang = lado > ENTRA ? 1 : lado < -ENTRA ? 2 : 0;
      else if (ang === 1 && lado < SAI) ang = lado < -ENTRA ? 2 : 0;
      else if (ang === 2 && lado > -SAI) ang = lado > ENTRA ? 1 : 0;
      angSprite[k.id] = ang;
      // pe da boia na superficie; o personagem senta no furo
      const cb = arte.atlasBoias.celulas[k.boia];
      // perto da camera: some pontilhado e encolhe so um pouco (nada de boneco minusculo)
      const fade = escala;
      const enc = 0.85 + 0.15 * escala;
      const tamB = TAM_BOIA * k.peso * enc;
      const tamP = TAM_PERS * k.peso * enc;
      const assento = tamB * cb.alt * 0.42;
      const ex = k === jogador ? prioridade : 0;
      if (k.man && k.final && k.estado === 'ar') {
        desenharManobra(k, x, y, z, hx, hz, giro, ang, tamB, tamP, assento, cb, fade, camera, ex);
      } else {
        boias.por(x, y, z, tamB, tamB, cb, giro, ex - 0.25, 1, fade);
        const cp = arte.atlasPers.celulas[celulaPers(k.personagem, ang)];
        pers.por(x + normal.x * assento, y + normal.y * assento, z + normal.z * assento, tamP, tamP, cp, giro, ex, 1, fade);
        boias.por(x, y, z, tamB, tamB, cb, giro, ex + 0.25, FRENTE, fade);
      }
      if ((k.estado === 'calha' && k.v > 6) || k.estado === 'chegou') {
        const e = (k === jogador ? 2.6 : 2) * k.peso * enc * escala * (0.85 + Math.sin(t * 17 + k.id) * 0.08);
        espuma.por(x, y - 0.25, z, e, e * 0.75, celEspuma, giro, -0.6);
      }
      // sombra
      if (k.estado !== 'agua') {
        const ys = k.estado === 'ar' ? (k.final ? MANOBRA.agua + 0.04 : Math.max(0.05, y - 30)) : y + 0.06;
        const sm = (k.estado === 'ar' ? 1.8 : 2) * k.peso * enc * escala;
        // base na superficie: lateral, normal e rumo
        rumo.set(hx, declive, hz).normalize();
        lateral.crossVectors(normal, rumo).normalize();
        chao.crossVectors(rumo, lateral);
        m4.makeBasis(lateral, chao, rumo).setPosition(x, ys, z);
        if (projetada && escala > 0.5) {
          mc.copy(m4).scale(esc.setScalar(k.peso)).setPosition(x, y, z);
          corpos.malha.setMatrixAt(nc++, mc);
        }
        m4.scale(esc.set(sm, k.estado === 'ar' ? 0.001 : (sm * sm) / (2 * RAIO), sm));
        sombras.setMatrixAt(ns++, m4);
      }
    }
    corpos.malha.count = nc;
    if (nc) corpos.malha.instanceMatrix.needsUpdate = true;
    sombras.count = ns;
    sombras.instanceMatrix.needsUpdate = true;
    pers.fechar();
    boias.fechar();
    espuma.fechar();
    // moedas do evento
    moedas.limpar();
    if (c.moedas.length) {
      const cm = arte.atlasIcones.celulas[ICONE.moeda];
      for (let j = 0; j < c.moedas.length; j++) {
        const m = c.moedas[j];
        if (m.pega) continue;
        const i = Math.min(p.n - 1, Math.round(m.s / DS));
        const lat = m.u * p.raio[i] * 0.9;
        const giroM = Math.abs(Math.cos(t * 3 + j * 0.7));
        moedas.por(p.x[i] - p.hz[i] * lat, p.y[i] + 0.9 + Math.sin(t * 3 + j) * 0.1, p.z[i] + p.hx[i] * lat, 1.3 * Math.max(0.15, giroM), 1.3, cm);
      }
    }
    moedas.fechar();
  }

  return {
    grupo,
    atualizar,
    pos,
    sDesenho,
    visivel,
    /** luz do parque nos sprites (por do sol dourado). @param {string} [cor] */
    tingir(cor = '#ffffff') {
      for (const b of [pers, boias]) b.material.uniforms.tinta.value.set(cor);
    },
    /** posicao de desenho do jogador antes de mover a camera (ela segue essa posicao) */
    prever: interpolar,
    /** corredores pontilhados no ultimo quadro (prova das midias: a largada sai limpa) */
    get esmaecidos() { return esmaecidos; },
    /** a rodada nova comeca sem estado de desenho antigo */
    reiniciar() {
      angSprite.fill(0);
      giroIni.fill(0);
      fadeIni.fill(0);
    },
    descartar() {
      pers.descartar();
      boias.descartar();
      espuma.descartar();
      moedas.descartar();
      gSombra.dispose();
      mSombra.dispose();
      corpos.descartar();
      texSE.dispose();
    },
  };
}
