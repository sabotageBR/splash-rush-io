// [Flume Frenzy] Motor 3D: WebGLRenderer, cena, camera, duas luzes (hemisferio e sol), nevoa e qualidade
// automatica pelo fps (DPR 2 -> 1,5 -> 1). No retrato o campo de visao vertical abre para caber o tobogan. Com
// ?filme o renderer guarda o quadro (preserveDrawingBuffer) para a gravacao quadro a quadro.
//
// Nivel de efeitos (`efeitos`), junto com a qualidade: 2 = sombra projetada e borda borrada (so computador, no
// primeiro nivel), 1 = o resto (celular, ou computador que ja caiu um nivel), 0 = minimo (ultimo nivel). As duas
// versoes dos shaders (com e sem sombra) sao compiladas ao montar a rodada: cair de nivel nao engasga a corrida.
// No teste local, ?qualidade=0, 1 ou 2 fixa o nivel de efeitos.
import * as THREE from 'three';
import { definirTela, prepararCor } from './cor.js';
import { definirEfeitosAgua } from './agua.js';
import { prepararSol, seguirSol } from './sombras.js';
import { criarBorrao } from './borrao.js';

/** Aparelho de toque (celular e tablet) ou computador modesto: nunca liga a sombra projetada nem o borrao. */
function aparelhoLeve() {
  const n = /** @type {any} */ (navigator);
  const toque = !!window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  return toque || (n.deviceMemory || 8) < 4 || (n.hardwareConcurrency || 8) < 4;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ filme?: boolean, fixa?: boolean, efeitos?: number }} [o] efeitos: nivel fixo (teste local)
 */
export function criarMotor(canvas, o = {}) {
  // celular, tablet e computador modesto ficam com os shaders enxutos (sem vinheta e sem os brilhos finos do sol)
  const teto = aparelhoLeve() ? 1 : 2;
  const leve = (o.efeitos ?? teto) < 2;
  prepararCor(!leve);
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.filme, alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#bfeaf5');
  // a "funcao de tom" e a cor do parque (cor.js)
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2600);
  const hemi = new THREE.HemisphereLight('#e8f8ff', '#5fb8a0', 1.7);
  cena.add(hemi);
  const sol = new THREE.DirectionalLight('#fff6e0', 2.1);
  sol.position.set(-60, 120, 40);
  prepararSol(sol);
  cena.add(sol);
  cena.add(sol.target);
  cena.fog = new THREE.Fog('#bfeaf5', 180, 1100);

  // degraus do cel shading (MeshToonMaterial)
  const degraus = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
  degraus.minFilter = THREE.NearestFilter;
  degraus.magFilter = THREE.NearestFilter;
  degraus.needsUpdate = true;

  const niveis = [Math.min(2, window.devicePixelRatio || 1), Math.min(1.5, window.devicePixelRatio || 1), 1];
  let nivel = 0;
  let efeitos = -1;
  const borrao = criarBorrao(renderer);
  // com o mapa ligado desde o comeco so em quem pode usar: o celular nem compila a versao com sombra
  renderer.shadowMap.enabled = !leve;

  /** Acerta sombra, borrao e agua com o nivel de qualidade. */
  function ajustarEfeitos() {
    const n = o.efeitos ?? Math.min(teto, niveis.length - 1 - nivel);
    if (n === efeitos) return;
    efeitos = n;
    sol.castShadow = n === 2;
    definirEfeitosAgua(n);
    if (n < 2) borrao.soltar();
  }
  let largura = 1;
  let altura = 1;

  function ajustar() {
    largura = Math.max(1, canvas.clientWidth || window.innerWidth);
    altura = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setPixelRatio(niveis[nivel]);
    renderer.setSize(largura, altura, false);
    definirTela(canvas.width, canvas.height);
    ajustarEfeitos();
    camera.aspect = largura / altura;
    // retrato: abre o campo vertical para o tobogan caber de lado a lado
    camera.fov = camera.aspect < 1 ? Math.min(84, 62 / Math.max(0.55, camera.aspect) ** 0.55) : 62;
    camera.updateProjectionMatrix();
  }

  // fps para a qualidade automatica
  let acum = 0;
  let quadros = 0;
  let fps = 60;
  let ruins = 0;
  /** @param {number} dt s reais */
  function medir(dt) {
    acum += dt;
    quadros++;
    if (acum < 1) return;
    fps = quadros / acum;
    acum = 0;
    quadros = 0;
    if (o.fixa) return;
    ruins = fps < 46 ? ruins + 1 : 0;
    if (ruins >= 3 && nivel < niveis.length - 1) {
      nivel++;
      ruins = 0;
      ajustar();
    }
  }

  /** A area da sombra acompanha o jogador. @param {THREE.Vector3} alvo @param {number} hx @param {number} hz rumo */
  function seguirLuz(alvo, hx, hz) {
    if (efeitos === 2) seguirSol(sol, alvo, hx, hz);
  }

  /** Compila de antemao os shaders da cena montada, com e sem sombra (chamar ao montar a rodada, fora da corrida). */
  async function compilar() {
    const pronto = () => Promise.race([renderer.compileAsync(cena, camera), new Promise((ok) => setTimeout(ok, 4000))]);
    const esperas = [];
    if (renderer.shadowMap.enabled) {
      const antes = sol.castShadow;
      for (const s of [!antes, antes]) {
        sol.castShadow = s;
        esperas.push(pronto());
      }
      esperas.push(renderer.compileAsync(borrao.cena, borrao.camera));
    } else esperas.push(pronto());
    await Promise.all(esperas);
  }

  ajustar();
  return {
    /** shaders enxutos (celular, tablet, computador modesto) */
    leve,
    renderer, cena, camera, hemi, sol, degraus, ajustar, medir, seguirLuz, compilar, borrao,
    renderizar() {
      renderer.render(cena, camera);
      if (efeitos === 2) borrao.desenhar();
    },
    /** 2 completo, 1 celular, 0 minimo */
    get efeitos() { return efeitos; },
    get fps() { return fps; },
    get nivel() { return nivel; },
    get largura() { return largura; },
    get altura() { return altura; },
  };
}
/** @typedef {ReturnType<typeof criarMotor>} Motor */
