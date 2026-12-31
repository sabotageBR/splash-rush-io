// [Flume Frenzy] Sombra projetada do sol na calha e na agua (so no nivel de efeitos 2: computador). Um mapa de 1024
// que cobre 64 x 64 m a frente do jogador, preso ao texel (a sombra nao treme quando a camera anda). Lancam: porticos,
// postes, aneis de tunel, toldo e portal, mais um corpo simples por corredor (boia + bicho, sem textura). Recebem: a
// calha, a agua e as rampas. A casca da calha NAO lanca: escureceria meia pista.
//
// Os sprites nao lancam sombra propria: o desenho deles gira com a camera e a sombra giraria junto.
import * as THREE from 'three';

/** meia largura da area coberta (m) e quanto o centro fica a frente do jogador (m) */
const MEIA = 32;
const ADIANTE = 22;
const LADO = 1024;
/** direcao do sol (de onde ele vem), a mesma de sempre */
export const SOL = new THREE.Vector3(-60, 120, 40);

// Leitura do mapa: 4 amostras fixas (sem o chuvisco do ruido padrao) e a borda da area some aos poucos, para a sombra
// de um portico distante nao brotar de um quadro para o outro.
{
  const antes = THREE.ShaderChunk.shadowmap_pars_fragment;
  const ini = antes.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;');
  const fim = antes.indexOf(') * 0.2;', ini);
  if (ini > 0 && fim > ini) {
    THREE.ShaderChunk.shadowmap_pars_fragment = `${antes.slice(0, ini)}
        vec2 q = shadowRadius / shadowMapSize;
        shadow = ( texture( shadowMap, vec3( shadowCoord.xy + q * vec2( -0.94, -0.34 ), shadowCoord.z ) )
          + texture( shadowMap, vec3( shadowCoord.xy + q * vec2( 0.34, -0.94 ), shadowCoord.z ) )
          + texture( shadowMap, vec3( shadowCoord.xy + q * vec2( 0.94, 0.34 ), shadowCoord.z ) )
          + texture( shadowMap, vec3( shadowCoord.xy + q * vec2( -0.34, 0.94 ), shadowCoord.z ) ) ) * 0.25;
        vec2 beira = abs( shadowCoord.xy - 0.5 );
        shadow = mix( shadow, 1.0, smoothstep( 0.38, 0.5, max( beira.x, beira.y ) ) );${antes.slice(fim + ') * 0.2;'.length)}`;
  }
}

/** @param {THREE.DirectionalLight} sol */
export function prepararSol(sol) {
  const s = sol.shadow;
  s.mapSize.set(LADO, LADO);
  s.camera.left = -MEIA;
  s.camera.right = MEIA;
  s.camera.top = MEIA;
  s.camera.bottom = -MEIA;
  s.camera.near = 20;
  s.camera.far = 260;
  s.camera.updateProjectionMatrix();
  s.radius = 1.6;
  s.bias = -0.0006;
  s.normalBias = 0.05;
  s.intensity = 0.78;
}

const eixoZ = SOL.clone().normalize();
const eixoX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), eixoZ).normalize();
const eixoY = new THREE.Vector3().crossVectors(eixoZ, eixoX);
const TEXEL = (2 * MEIA) / LADO;
const c = new THREE.Vector3();

/**
 * O sol acompanha o jogador; a area da sombra fica a frente dele, em passos inteiros de texel.
 * @param {THREE.DirectionalLight} sol @param {THREE.Vector3} alvo @param {number} hx @param {number} hz rumo
 */
export function seguirSol(sol, alvo, hx, hz) {
  c.set(alvo.x + hx * ADIANTE, alvo.y, alvo.z + hz * ADIANTE);
  const x = Math.round(c.dot(eixoX) / TEXEL) * TEXEL;
  const y = Math.round(c.dot(eixoY) / TEXEL) * TEXEL;
  const z = c.dot(eixoZ);
  sol.target.position.set(0, 0, 0).addScaledVector(eixoX, x).addScaledVector(eixoY, y).addScaledVector(eixoZ, z);
  sol.position.copy(sol.target.position).add(SOL);
}

/**
 * Corpos que so existem para o mapa de sombra: a boia (rosca achatada) e o bicho (barriga e cabeca), num desenho so.
 * @param {number} max corredores
 */
export function criarCorpos(max) {
  const partes = [
    new THREE.TorusGeometry(0.68, 0.27, 6, 14).rotateX(Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.27, 0),
    new THREE.SphereGeometry(0.5, 9, 7).scale(1, 1.15, 0.9).translate(0, 0.82, 0),
    new THREE.SphereGeometry(0.4, 9, 7).translate(0, 1.55, 0),
  ];
  const pos = [];
  for (const g of partes) {
    const s = g.toNonIndexed();
    pos.push(...s.getAttribute('position').array);
    g.dispose();
    s.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // na tela nao aparece (nem cor nem profundidade): so a passada da sombra usa a forma
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  const malha = new THREE.InstancedMesh(geo, mat, max);
  malha.castShadow = true;
  malha.frustumCulled = false;
  malha.count = 0;
  return { malha, descartar() { geo.dispose(); mat.dispose(); malha.dispose(); } };
}
