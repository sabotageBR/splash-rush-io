// [Flume Frenzy] Efeitos de agua: gotas e espuma (particulas em billboard transparente, um draw call),
// anel de onda na lagoa quando alguem cai, brilhos de moeda e de atalho, borrifo lateral da boia do
// jogador em velocidade e a trajetoria de pouso (pontinhos) nos primeiros voos.
//
// 2.0.0: pool fixo em vetores (nenhum objeto criado por quadro).
// A gota deixou de ser uma bola embacada: quatro respingos irregulares de borda nitida e miolo translucido,
// virados e esticados no sentido em que voam, que somem ao chegar perto da parede da calha (antes a parede os cortava
// ao meio).
import * as THREE from 'three';
import { criarRng } from '../core/rng.js';
import { DS } from '../jogo/constantes.js';
import { criarBillboards } from './billboard.js';

/** lado (px) de cada celula da textura das particulas: 4 respingos em cima, brilho e ponto embaixo */
const CEL = 128;

/**
 * Um respingo: uma gota maior e irregular, com a cauda curta e torta, e um punhado de gotas menores em volta, todas
 * voando para cima da celula. Branco de borda nitida, miolo azulado que deixa ver um pouco do que esta atras. Desenhado
 * uma vez no carregamento.
 * @param {CanvasRenderingContext2D} g @param {number} x0 @param {number} q qual dos quatro
 */
function desenharRespingo(g, x0, q) {
  const r = criarRng(1207 + q * 77);
  // x, y da cabeca, raio, comprimento e desvio da cauda (fracoes da celula)
  const gotas = [[0.5 + (r() - 0.5) * 0.1, 0.34, 0.165, 0.4, (r() - 0.5) * 0.16]];
  for (let i = 0; i < 6; i++) {
    const lado = i % 2 ? 1 : -1;
    const w = 0.03 + r() * 0.045;
    gotas.push([0.5 + lado * (0.2 + r() * 0.2), 0.16 + r() * 0.6, w, w * (1.6 + r() * 1.4), lado * r() * 0.03]);
  }
  const lagrimas = (/** @type {number} */ folga) => {
    g.beginPath();
    for (const [fx, fy, fw, fl, fd] of gotas) {
      const w = fw * CEL - folga;
      if (w < 2) continue;
      const x = x0 + fx * CEL;
      const y = fy * CEL;
      const tx = x + fd * CEL;
      const ty = y + fl * CEL - folga * 2.2;
      g.moveTo(tx, ty);
      g.bezierCurveTo(tx - w * 0.3, ty - w * 1.1, x - w * 1.08, y + w * 1.25, x - w, y);
      g.bezierCurveTo(x - w * 0.98, y - w * 1.34, x + w * 0.9, y - w * 1.36, x + w, y);
      g.bezierCurveTo(x + w * 1.08, y + w * 1.25, tx + w * 0.5, ty - w * 1.1, tx, ty);
      g.closePath();
    }
  };
  g.fillStyle = 'rgba(255,255,255,0.97)';
  lagrimas(0);
  g.fill();
  // miolo: um pouco mais transparente e azulado, com a cabeca iluminada
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.22)';
  lagrimas(4.5);
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(140,220,247,0.55)';
  lagrimas(4.5);
  g.fill();
  g.restore();
  const [mx, my, mw] = gotas[0];
  g.fillStyle = 'rgba(255,255,255,0.98)';
  g.beginPath();
  g.ellipse(x0 + (mx - mw * 0.34) * CEL, (my - mw * 0.3) * CEL, mw * CEL * 0.26, mw * CEL * 0.42, 0.5, 0, Math.PI * 2);
  g.fill();
}

function texGota() {
  const cv = document.createElement('canvas');
  cv.width = CEL * 4;
  cv.height = CEL * 2;
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  for (let q = 0; q < 4; q++) desenharRespingo(g, q * CEL, q);
  // brilho (estrela) e ponto da trajetoria
  const cy = CEL * 1.5;
  g.fillStyle = 'rgba(255,240,150,1)';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? CEL * 0.125 : CEL * 0.44;
    const a = (i / 8) * Math.PI * 2;
    g.lineTo(CEL * 0.5 + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.fill();
  g.beginPath();
  g.arc(CEL * 1.5, cy, CEL * 0.28, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fill();
  g.lineWidth = CEL * 0.094;
  g.strokeStyle = 'rgba(18,64,90,0.6)';
  g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const celula = (/** @type {number} */ c, /** @type {number} */ l) => ({ u0: c * 0.25, v0: l ? 0 : 0.5, du: 0.25, dv: 0.5 });
/** 0 a 3: respingos  4: brilho  5: ponto da trajetoria */
const CELS = [celula(0, 0), celula(1, 0), celula(2, 0), celula(3, 0), celula(0, 1), celula(1, 1)];
const BRILHO = 4;
const PONTO = 5;
/** distancia (m) da parede da calha em que a gota comeca a sumir */
const PERTO = 0.4;

/** @param {() => number} rnd sorteio visual (nao afeta a logica) */
export function criarEfeitos(rnd) {
  const MAX = 720;
  const tex = texGota();
  const bb = criarBillboards(tex, MAX, { transparente: true, corte: 0.02, centrado: true });
  bb.malha.renderOrder = 6;
  const brilho = criarBillboards(tex, 120, { transparente: true, corte: 0.02, aditivo: true, centrado: true });
  brilho.malha.renderOrder = 7;
  const trilha = criarBillboards(tex, 64, { transparente: true, corte: 0.02, nevoa: false });
  trilha.malha.renderOrder = 8;
  const grupo = new THREE.Group();
  grupo.add(bb.malha, brilho.malha, trilha.malha);
  // aneis de onda
  const gAnel = new THREE.RingGeometry(0.8, 1, 32);
  gAnel.rotateX(-Math.PI / 2);
  const mAnel = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false });
  const aneis = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(gAnel, mAnel.clone());
    m.visible = false;
    grupo.add(m);
    return { m, vida: 0 };
  });
  // alvo do pouso previsto
  const gAlvo = new THREE.RingGeometry(1.2, 1.7, 32);
  gAlvo.rotateX(-Math.PI / 2);
  const mAlvo = new THREE.MeshBasicMaterial({ color: '#5bff8a', transparent: true, opacity: 0.85, depthWrite: false, depthTest: false });
  const alvo = new THREE.Mesh(gAlvo, mAlvo);
  alvo.visible = false;
  alvo.renderOrder = 9;
  grupo.add(alvo);

  // pool de particulas (estrutura de vetores)
  const px = new Float32Array(MAX);
  const py = new Float32Array(MAX);
  const pz = new Float32Array(MAX);
  const vx = new Float32Array(MAX);
  const vy = new Float32Array(MAX);
  const vz = new Float32Array(MAX);
  const vida = new Float32Array(MAX);
  const maxV = new Float32Array(MAX);
  const tam = new Float32Array(MAX);
  const cel = new Uint8Array(MAX);
  const chao = new Float32Array(MAX);
  let n = 0;

  /** @param {number} x @param {number} y @param {number} z @param {number} ax @param {number} ay @param {number} az @param {number} m @param {number} t @param {number} c @param {number} ch */
  function nova(x, y, z, ax, ay, az, m, t, c, ch) {
    if (n >= MAX) return;
    px[n] = x; py[n] = y; pz[n] = z;
    vx[n] = ax; vy[n] = ay; vz[n] = az;
    vida[n] = 0; maxV[n] = m; tam[n] = t; cel[n] = c; chao[n] = ch;
    n++;
  }

  /**
   * @param {number} x @param {number} y @param {number} z
   * @param {number} qtd @param {number} forca m/s @param {number} [ch] altura onde a gota some
   */
  function respingo(x, y, z, qtd, forca, ch = -1) {
    for (let i = 0; i < qtd; i++) {
      const a = rnd() * Math.PI * 2;
      const h = forca * (0.3 + rnd() * 0.7);
      nova(x, y, z, Math.cos(a) * h * 0.6, forca * (0.6 + rnd() * 0.8), Math.sin(a) * h * 0.6,
        0.7 + rnd() * 0.6, 0.35 + rnd() * 0.6, (rnd() * 4) | 0, ch);
    }
  }
  /**
   * Leque baixo e largo (barrigada): gotas grandes saindo quase na horizontal para todos os lados.
   * @param {number} x @param {number} y @param {number} z @param {number} qtd @param {number} forca m/s
   */
  function leque(x, y, z, qtd, forca) {
    for (let i = 0; i < qtd; i++) {
      const a = (i / qtd) * Math.PI * 2 + rnd() * 0.3;
      const h = forca * (0.6 + rnd() * 0.5);
      nova(x, y + 0.2, z, Math.cos(a) * h, forca * (0.15 + rnd() * 0.25), Math.sin(a) * h, 0.6 + rnd() * 0.4, 0.6 + rnd() * 0.7, (rnd() * 4) | 0, y - 0.5);
    }
  }
  /** @param {number} x @param {number} y @param {number} z @param {number} qtd */
  function brilhos(x, y, z, qtd) {
    for (let i = 0; i < qtd; i++) {
      const a = rnd() * Math.PI * 2;
      nova(x, y, z, Math.cos(a) * 3, 2 + rnd() * 3, Math.sin(a) * 3, 0.5, 0.5, BRILHO, -99);
    }
  }
  /**
   * Borrifo lateral da boia (velocidade): duas gotas jogadas para os lados e para tras.
   * @param {number} x @param {number} y @param {number} z @param {number} hx @param {number} hz rumo
   * @param {number} v velocidade
   */
  function borrifo(x, y, z, hx, hz, v) {
    const rx = -hz;
    const rz = hx;
    for (const lado of [-1, 1]) {
      const l = 3 + rnd() * 3;
      nova(x + rx * lado * 0.9, y + 0.15, z + rz * lado * 0.9,
        rx * lado * l + hx * v * 0.4, 2.5 + rnd() * 2.5, rz * lado * l + hz * v * 0.4, 0.5, 0.3 + rnd() * 0.3, (rnd() * 4) | 0, y - 1);
    }
  }
  /** @param {number} x @param {number} z @param {number} [y] */
  function onda(x, z, y = 0.06) {
    const o = aneis.find((r) => r.vida <= 0) || aneis[0];
    o.vida = 1.2;
    o.m.position.set(x, y, z);
    o.m.visible = true;
  }

  /**
   * Trajetoria prevista do voo (pontinhos) e o alvo do pouso.
   * @param {Float32Array} pts x,y,z de cada ponto @param {number} qtd
   * @param {{ x: number, y: number, z: number } | null} pouso null = cai na agua
   * @param {number} t tempo (pulsar)
   */
  function trajetoria(pts, qtd, pouso, t) {
    trilha.limpar();
    for (let i = 0; i < qtd; i++) {
      const s = 0.42 + 0.08 * Math.sin(t * 8 - i * 0.6);
      trilha.por(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], s, s, CELS[PONTO]);
    }
    trilha.fechar();
    if (pouso) {
      alvo.visible = true;
      alvo.position.set(pouso.x, pouso.y + 0.15, pouso.z);
      mAlvo.color.set(pouso.y > 0.5 ? '#5bff8a' : '#ff6a5a');
      alvo.scale.setScalar(1 + 0.12 * Math.sin(t * 6));
    } else alvo.visible = false;
  }
  function semTrajetoria() {
    trilha.limpar();
    trilha.fechar();
    alvo.visible = false;
  }

  /**
   * Folga (m) ate a parede da calha: positiva dentro do tubo. Longe do trecho do jogador ou fora da calha, sem parede.
   * @param {import('../jogo/pista.js').Pista} p @param {number} i0 amostra do jogador
   * @param {number} x @param {number} y @param {number} z
   */
  function folga(p, i0, x, y, z) {
    let i = i0;
    // dois passos pela reta local bastam no trecho perto do jogador, mesmo em curva
    for (let v = 0; v < 2; v++) {
      const ao = (x - p.x[i]) * p.hx[i] + (z - p.z[i]) * p.hz[i];
      i = Math.max(0, Math.min(p.n - 1, i + Math.max(-12, Math.min(12, Math.round(ao / DS)))));
    }
    const dx = x - p.x[i];
    const dz = z - p.z[i];
    if (Math.abs(dx * p.hx[i] + dz * p.hz[i]) > DS * 1.5) return 9;
    const R = p.raio[i];
    const lat = -dx * p.hz[i] + dz * p.hx[i];
    const alt = y - p.y[i] - R;
    // acima da borda, ou fora da largura da calha, nao ha parede
    if (alt > -R * 0.24 || Math.abs(lat) > R + 0.5 || alt < -R - 2) return 9;
    return R - Math.hypot(lat, alt);
  }

  /**
   * @param {number} dt @param {THREE.PerspectiveCamera} camera ja no lugar deste quadro
   * @param {import('../jogo/pista.js').Pista} pista @param {number} sJog s desenhado do jogador
   */
  function atualizar(dt, camera, pista, sJog) {
    const e = camera.matrixWorld.elements;
    const i0 = Math.max(0, Math.min(pista.n - 1, Math.round(sJog / DS)));
    bb.limpar();
    brilho.limpar();
    let i = 0;
    while (i < n) {
      vida[i] += dt;
      if (vida[i] >= maxV[i] || py[i] < chao[i]) {
        // troca pelo ultimo (sem buraco no pool)
        n--;
        px[i] = px[n]; py[i] = py[n]; pz[i] = pz[n];
        vx[i] = vx[n]; vy[i] = vy[n]; vz[i] = vz[n];
        vida[i] = vida[n]; maxV[i] = maxV[n]; tam[i] = tam[n]; cel[i] = cel[n]; chao[i] = chao[n];
        continue;
      }
      vy[i] -= 16 * dt;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      const k = 1 - vida[i] / maxV[i];
      const s = tam[i] * (0.6 + 0.6 * k);
      if (cel[i] === BRILHO) brilho.por(px[i], py[i], pz[i], s, s, CELS[BRILHO], vida[i] * 6);
      else {
        // vira a ponta da gota para onde ela voa na tela e estica com a velocidade
        const vh = vx[i] * e[0] + vy[i] * e[1] + vz[i] * e[2];
        const vv = vx[i] * e[4] + vy[i] * e[5] + vz[i] * e[6];
        const vt = Math.hypot(vh, vv);
        const est = Math.min(0.9, vt * 0.07);
        // some perto da parede (ou do chao, fora da calha) e no fim da vida
        const f = Math.min(folga(pista, i0, px[i], py[i], pz[i]), py[i] - chao[i]) / PERTO;
        const fade = Math.min(1, f, k * 4);
        if (fade > 0.03) bb.por(px[i], py[i], pz[i], s * (1 - est * 0.25), s * (1 + est), CELS[cel[i]], vt > 0.4 ? Math.atan2(-vh, vv) : 0, 0, 1, fade);
      }
      i++;
    }
    bb.fechar();
    brilho.fechar();
    for (const o of aneis) {
      if (o.vida <= 0) continue;
      o.vida -= dt;
      const k = 1 - o.vida / 1.2;
      o.m.scale.setScalar(1 + k * 7);
      /** @type {THREE.MeshBasicMaterial} */ (o.m.material).opacity = 0.7 * (1 - k);
      if (o.vida <= 0) o.m.visible = false;
    }
  }

  return { grupo, respingo, leque, brilhos, borrifo, onda, trajetoria, semTrajetoria, atualizar, limpar() { n = 0; semTrajetoria(); } };
}
