// [Flume Frenzy] Agua e plastico molhado: os shaders da faixa de agua da calha, do brilho molhado da casca, da lagoa,
// da piscina e do raso em volta das ilhas. As cores de cada parque moram em temas.js.
//
// Nivel de efeitos (uEfeitos, do motor.js): 0 = aparelho fraco (so o contorno com a cor do ceu na calha e a agua sem
// torcer), 1 = celular (tudo menos a sombra projetada), 2 = computador (com sombra). Trocar de nivel e so mudar o
// numero: nenhum shader recompila no meio da corrida.
import * as THREE from 'three';
import { criarRng } from '../core/rng.js';
import { ALFA_MAX, RAIO } from '../jogo/constantes.js';
import { SOL } from './sombras.js';

/** meia largura (rad) da malha da agua na calha; a beira e recortada pelo shader e fica, na media, em 0,66 */
export const AGUA_ANG = 0.74;
/** comprimento (m) em que o ruido da calha se repete: o deslocamento da agua volta a zero nele */
export const VOLTA_RUIDO = 54;
/** meia largura (rad) usada pela textura da correnteza (a densidade dos fios de espuma nao muda) */
const TEX_ANG = 0.66;

/** Ruido suave que se repete (vermelho: manchas; verde: mais fino), feito uma vez no carregamento. */
function texRuido() {
  const N = 128;
  const r = criarRng(20261230);
  const camada = (/** @type {number} */ cel) => {
    const g = Float32Array.from({ length: cel * cel }, () => r());
    return (/** @type {number} */ x, /** @type {number} */ y) => {
      const fx = (x / N) * cel;
      const fy = (y / N) * cel;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const s = (/** @type {number} */ t) => t * t * (3 - 2 * t);
      const a = s(fx - ix);
      const b = s(fy - iy);
      const v = (/** @type {number} */ i, /** @type {number} */ j) => g[(j % cel) * cel + (i % cel)];
      return (v(ix, iy) * (1 - a) + v(ix + 1, iy) * a) * (1 - b) + (v(ix, iy + 1) * (1 - a) + v(ix + 1, iy + 1) * a) * b;
    };
  };
  const c = [camada(6), camada(13), camada(14), camada(31)];
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      px[o] = 255 * Math.min(1, Math.max(0, (c[0](x, y) * 0.68 + c[1](x, y) * 0.32 - 0.5) * 1.5 + 0.5));
      px[o + 1] = 255 * Math.min(1, Math.max(0, (c[2](x, y) * 0.62 + c[3](x, y) * 0.38 - 0.5) * 1.5 + 0.5));
      px[o + 2] = 0;
      px[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Uniforms divididos por todos os materiais de agua. */
const U = {
  uEfeitos: { value: 1 },
  uTempo: { value: 0 },
  /** metros que a agua da calha ja correu, dando a volta em VOLTA_RUIDO */
  uFluxo: { value: 0 },
  uRuido: { value: texRuido() },
  uSolDir: { value: SOL.clone().normalize() },
};
/** @param {number} n nivel de efeitos (0, 1 ou 2) */
export const definirEfeitosAgua = (n) => { U.uEfeitos.value = n; };
/** @param {number} dt */
export const passarTempoAgua = (dt) => { U.uTempo.value = (U.uTempo.value + dt) % 3600; };
/** @param {number} m metros */
export const definirFluxo = (m) => { U.uFluxo.value = m; };

const cor = (/** @type {string} */ c) => ({ value: new THREE.Color(c) });

// ---------------------------------------------------------------------- casca molhada
const f1 = (/** @type {number} */ n) => n.toFixed(4);
const CALHA_PARS = /* glsl */ `
uniform sampler2D uRuido;
uniform vec3 uCeuAlto;
uniform vec3 uCeuBaixo;
uniform float uFluxo;
uniform float uEfeitos;
uniform vec3 uMiolo;
varying vec3 vTang;
`;
// no miolo, a faixa de agua (90% opaca) tapa a casca: vista de cima, uma cor lisa basta e poupa o shader inteiro
const CALHA_MIOLO = /* glsl */ `
  if ( gl_FrontFacing && abs( ( vMapUv.x * 16.0 - 2.0 ) / 6.0 - 1.0 ) < ${f1((AGUA_ANG - 0.7 / RAIO) / ALFA_MAX)} ) {
    gl_FragColor = vec4( uMiolo, 1.0 );
    return;
  }
#include <clipping_planes_fragment>`;
const CALHA_MOLHADA = /* glsl */ `
{
  // 0 no fundo da calha, 1 na borda da casca; passa de 1 no labio
  float ang = abs( ( vMapUv.x * 16.0 - 2.0 ) / 6.0 - 1.0 );
  float dentro = 1.0 - smoothstep( 0.97, 1.05, ang );
  float rasante = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
  float contorno = rasante * rasante * rasante;
  // metros acima da beira da agua
  float acima = ang * ${f1(ALFA_MAX * RAIO)} - ${f1(TEX_ANG * RAIO)};
  if ( uEfeitos < 0.5 ) {
    outgoingLight = mix( outgoingLight, uCeuBaixo, contorno * 0.3 * dentro );
  } else {
    vec2 r = texture2D( uRuido, vec2( vMapUv.x * 3.0, ( vMapUv.y * 8.0 - uFluxo ) / ${f1(VOLTA_RUIDO)} ) ).rg;
    // a lingua molhada sobe e desce com o ruido
    float lamina = 1.0 - smoothstep( 0.1, 1.5, acima - ( r.x - 0.45 ) * 2.2 );
    float molhado = mix( 0.34, 1.0, lamina ) * dentro;
    // fios de agua escorrendo (finos na largura, compridos na descida)
    float fio = smoothstep( 0.58, 0.7, r.y ) * molhado;
    vec3 B = cross( geometryNormal, vTang );
    vec3 N = geometryNormal + B * ( r.y - 0.5 ) * 0.5 * molhado;
    // plastico molhado: cor mais funda onde ha agua...
    outgoingLight *= 1.0 - 0.2 * lamina * dentro;
    // ...refletindo o ceu do parque, mais quanto mais rasante o olhar; o fio de agua reflete mais que o filme
    float alto = dot( reflect( - geometryViewDir, N ), viewMatrix[ 1 ].xyz );
    vec3 ceu = mix( uCeuBaixo, uCeuAlto, smoothstep( 0.05, 0.8, alto ) );
    outgoingLight = mix( outgoingLight, ceu, ( 0.02 + 0.2 * contorno ) * molhado );
    outgoingLight += ( ceu * 0.5 + 0.5 ) * fio * ( 0.05 + 0.3 * contorno );
#ifndef LEVE
    // sol esticado no sentido da descida (a cor da luz ja vem com a sombra projetada)
    vec3 H = normalize( directLight.direction + geometryViewDir );
    float th = dot( vTang, H );
    float bh = dot( B, H ) + ( 0.5 - r.y ) * 0.9 * dot( geometryNormal, H );
    float brilho = exp( - 2.2 * th * th - 17.0 * bh * bh );
    outgoingLight += directLight.color * brilho * molhado * ( 0.04 + 0.3 * fio );
#endif
    // risco de brilho do plastico, um por placa de 4 m: preso ao tobogan, passa correndo por quem desce
    float placa = fract( vMapUv.y * 2.0 );
    float risco = ( 1.0 - smoothstep( 0.012, 0.03, abs( ang - 0.83 - 0.02 * placa ) ) ) * smoothstep( 0.06, 0.2, placa ) * ( 1.0 - smoothstep( 0.62, 0.8, placa ) );
    outgoingLight += directLight.color * risco * ( 0.05 + 0.13 * saturate( dot( geometryNormal, directLight.direction ) * 2.0 ) );
  }
}
#include <opaque_fragment>`;

/**
 * Material da casca com o brilho molhado. A geometria precisa do atributo `tang` (sentido da descida).
 * @param {THREE.MeshToonMaterial} mat @param {import('./temas.js').Tema} tema @param {boolean} leve sem o brilho fino do sol
 * @param {(shader: any) => void} extra
 */
export function molharCasca(mat, tema, leve, extra) {
  const u = { uCeuAlto: cor(tema.ceuTopo), uCeuBaixo: cor(tema.ceuHorizonte),
    uMiolo: { value: new THREE.Color(tema.calha).convertLinearToSRGB() } };
  mat.userData.corPropria = true;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, U);
    extra(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tang;\nvarying vec3 vTang;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTang = normalMatrix * tang;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${leve ? '\n#define LEVE' : ''}${CALHA_PARS}`)
      .replace('#include <clipping_planes_fragment>', CALHA_MIOLO)
      .replace('#include <opaque_fragment>', CALHA_MOLHADA);
  };
  mat.customProgramCacheKey = () => (leve ? 'calha-molhada-leve' : 'calha-molhada');
}

// ---------------------------------------------------------------------- faixa de agua da calha
const VERT_FAIXA = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec3 tang;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vT;
varying vec3 vP;
void main() {
  vUv = uv;
  vN = normal;
  vT = tang;
  vP = position;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;
const FRAG_FAIXA = /* glsl */ `
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D mapa;
uniform sampler2D uRuido;
uniform vec3 cor;
uniform vec3 uCeuBaixo;
uniform vec3 uSolCor;
uniform vec3 uSolDir;
uniform vec2 off1;
uniform vec2 off2;
uniform float uFluxo;
uniform float uEfeitos;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vT;
varying vec3 vP;
#include <fog_pars_fragment>
void main() {
  float x = vUv.x * 2.0 - 1.0;
  float metros = vUv.y * 9.0;
  // beira recortada pelo ruido que corre com a agua: nada de linha reta
  vec2 r = texture2D( uRuido, vec2( vUv.x * 0.95, ( metros - uFluxo ) / ${f1(VOLTA_RUIDO / 6)} ) ).rg;
  float dentro = ( 1.0 - abs( x ) ) * ${f1(AGUA_ANG * RAIO)} - 0.52 * r.x - 0.1 * r.y;
  if ( dentro < 0.0 ) discard;
  // a densidade da textura e a de antes, com a malha mais larga
  vec2 uvT = vec2( x * ${f1((AGUA_ANG / TEX_ANG) * 0.5)} + 0.5, vUv.y );
  // segunda camada (a mesma textura esticada, correndo mais): espuma e, no nivel alto, torce a leitura da primeira
  vec3 b = texture2D( mapa, vec2( uvT.x * 0.8 + 0.31, uvT.y * 0.35 ) + off2 ).rgb;
  vec2 torce = uEfeitos > 0.5 ? ( vec2( b.r, r.y ) - 0.4 ) * vec2( 0.07, 0.05 ) : vec2( 0.0 );
  vec3 a = texture2D( mapa, uvT + off1 + torce ).rgb;
  vec3 c = cor * a;
  // fundo mais escuro no meio, claro onde a lamina afina
  c *= mix( 1.16, 0.84, smoothstep( 0.0, 1.9, dentro ) );
  float luz = ( b.r + b.g + b.b ) / 3.0;
  c = mix( c, vec3( 1.0 ), smoothstep( 0.62, 0.9, luz ) * 0.6 );
  float sol = 1.0;
  if ( uEfeitos > 0.5 ) {
#ifndef LEVE
    sol = getShadowMask();
#endif
    vec3 V = normalize( cameraPosition - vP );
#ifdef LEVE
    float rasante = 1.0 - saturate( dot( vN, V ) + ( a.r - 0.25 ) * 0.5 * dot( vT, V ) );
    c = mix( c, uCeuBaixo, 0.42 * rasante * rasante * rasante );
#else
    // a onda inclina a normal: um tanto no sentido da descida, outro de lado (vN, vT e B sao perpendiculares)
    vec3 B = cross( vN, vT );
    float lado = ( r.y - 0.5 ) * 0.5;
    // ceu refletido no rasante e o sol quebrado em cacos na crista das ondas
    float rasante = 1.0 - saturate( dot( vN, V ) + ( a.r - 0.25 ) * 0.5 * dot( vT, V ) + lado * dot( B, V ) );
    c = mix( c, uCeuBaixo, 0.42 * rasante * rasante * rasante );
    vec3 H = normalize( uSolDir + V );
    float th = dot( vT, H );
    float bh = dot( B, H ) - lado * dot( vN, H );
    float brilho = exp( - ( th * th * 1.6 + bh * bh * 14.0 ) );
    c += uSolCor * brilho * brilho * smoothstep( 0.12, 0.6, a.r ) * 0.55 * sol;
    c *= mix( vec3( 0.4, 0.5, 0.76 ), vec3( 1.0 ), sol );
#endif
  }
  // espuma da beira: linha cheia de ~25 cm e renda por dentro dela
  float linha = 1.0 - smoothstep( 0.1, 0.3, dentro + ( r.y - 0.5 ) * 0.16 );
  float renda = ( 1.0 - smoothstep( 0.25, 0.95, dentro ) ) * smoothstep( 0.46, 0.62, r.y + a.r * 0.25 );
  float espuma = max( linha, renda * 0.75 );
  c = mix( c, vec3( 0.97, 1.0, 1.0 ) * mix( 0.72, 1.0, sol ), espuma );
  gl_FragColor = vec4( c, mix( 0.9, 1.0, espuma ) * smoothstep( 0.0, 0.05, dentro ) );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** @param {THREE.Texture} mapa @param {import('./temas.js').Tema} tema @param {boolean} leve sem os cacos de sol nem sombra */
export function materialFaixa(mapa, tema, leve) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
    mapa: { value: null }, cor: cor(tema.correnteza), uCeuBaixo: cor(tema.ceuHorizonte), uSolCor: cor(tema.luz),
    off1: { value: new THREE.Vector2() }, off2: { value: new THREE.Vector2() },
  }]);
  uniforms.mapa.value = mapa;
  Object.assign(uniforms, U);
  return new THREE.ShaderMaterial({
    uniforms, defines: leve ? { LEVE: '' } : {}, vertexShader: VERT_FAIXA, fragmentShader: FRAG_FAIXA, fog: true, lights: true,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

// ---------------------------------------------------------------------- lagoa e piscina
const VERT_LAGOA = /* glsl */ `
varying vec3 vP;
void main() {
  vec4 p = modelMatrix * vec4( position, 1.0 );
  vP = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const FRAG_LAGOA = /* glsl */ `
uniform sampler2D mapa;
uniform vec3 uFundo;
uniform vec3 uClara;
uniform vec3 uLonge;
uniform vec3 uCeuBaixo;
uniform vec3 uSolCor;
uniform vec3 uSolDir;
uniform vec2 uEscala;
uniform float uTempo;
varying vec3 vP;
#ifdef PISCINA
uniform vec4 uForma;  // centro (x, z) e rumo (x, z)
uniform vec2 uMedida; // meio comprimento reto e raio
#endif
void main() {
  vec3 V = cameraPosition - vP;
  float d = length( V );
  V /= d;
  // duas leituras da mesma textura: a onda de perto e, girada, a mancha grande que esconde a repeticao
  float a = dot( texture2D( mapa, vP.xz / uEscala.x + uTempo * vec2( 0.004, 0.006 ) ).rgb, vec3( 0.2, 0.5, 0.3 ) );
  float b = dot( texture2D( mapa, vec2( vP.z, - vP.x ) / uEscala.y - uTempo * vec2( 0.0016, 0.0009 ) ).rgb, vec3( 0.2, 0.5, 0.3 ) );
  float perto = 1.0 - smoothstep( 50.0, 420.0, d );
  float onda = mix( 0.35, smoothstep( 0.38, 0.8, a ), perto );
  float mancha = smoothstep( 0.36, 0.66, b );
  float claro = 0.08 + 0.42 * onda + 0.42 * mancha;
#ifdef PISCINA
  vec2 q = vP.xz - uForma.xy;
  float ao = max( abs( dot( q, uForma.zw ) ) - uMedida.x, 0.0 );
  float lado = dot( q, vec2( - uForma.w, uForma.z ) );
  float beira = uMedida.y - length( vec2( lado, ao ) );
  claro += 0.55 * ( 1.0 - smoothstep( 0.0, 9.0, beira + ( onda - 0.5 ) * 3.0 ) );
#endif
  vec3 c = mix( uFundo, uClara, clamp( claro, 0.0, 1.0 ) );
  // cristas claras e o ceu no rasante
  c += uClara * onda * onda * onda * perto * 0.35;
  float rasante = 1.0 - clamp( V.y, 0.0, 1.0 );
  c = mix( c, uCeuBaixo, 0.35 * rasante * rasante * rasante * rasante );
  // rastro do sol: cacos so nas cristas viradas para ele
  vec3 N = normalize( vec3( ( a - 0.5 ) * 0.55, 1.0, ( b - 0.5 ) * 0.55 ) );
  float cacos = pow( max( dot( N, normalize( uSolDir + V ) ), 0.0 ), 90.0 );
  c += uSolCor * cacos * smoothstep( 0.45, 0.75, a ) * 0.9;
#ifdef PISCINA
  float espuma = 1.0 - smoothstep( 0.15, 0.55, beira + ( a - 0.5 ) * 0.9 );
  c = mix( c, vec3( 1.0 ), espuma * 0.8 );
#endif
  // longe, a agua vira a cor do mar pintado no panorama e clareia ate o horizonte
  c = mix( c, uLonge * ( 0.9 + 0.2 * mancha ), smoothstep( 140.0, 900.0, d ) * 0.92 );
  c = mix( c, uCeuBaixo, 0.22 * smoothstep( 500.0, 2100.0, d ) );
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * @param {THREE.Texture} mapa @param {import('./temas.js').Tema} tema
 * @param {{ x: number, z: number, hx: number, hz: number, reto: number, raio: number }} [piscina] forma da piscina
 */
export function materialLagoa(mapa, tema, piscina) {
  const uniforms = /** @type {Record<string, any>} */ ({
    mapa: { value: mapa },
    uFundo: cor(piscina ? tema.piscina[0] : tema.lagoa[0]), uClara: cor(piscina ? tema.piscina[1] : tema.lagoa[1]),
    uLonge: cor(tema.marLonge), uCeuBaixo: cor(tema.ceuHorizonte), uSolCor: cor(tema.luz),
    uEscala: { value: piscina ? new THREE.Vector2(16, 90) : new THREE.Vector2(33, 210) },
  });
  if (piscina) {
    uniforms.uForma = { value: new THREE.Vector4(piscina.x, piscina.z, piscina.hx, piscina.hz) };
    uniforms.uMedida = { value: new THREE.Vector2(piscina.reto, piscina.raio) };
  }
  Object.assign(uniforms, U);
  // a lagoa vai um pouco para o fundo (e nao o raso para a frente: ao longe ele passaria por cima da areia)
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT_LAGOA, fragmentShader: FRAG_LAGOA, defines: piscina ? { PISCINA: '' } : {},
    polygonOffset: !piscina, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
}

// ---------------------------------------------------------------------- raso em volta das ilhas
const VERT_RASO = /* glsl */ `
attribute vec3 aCentro;  // x, z, raio da linha da agua
attribute vec4 aForma;   // rumo (x, z), meio comprimento reto, largura do raso
varying vec2 vQ;
varying vec3 vP;
varying vec3 vMedida;    // raio, meio comprimento, largura
void main() {
  float w = aCentro.z + aForma.w;
  vQ = position.xy * vec2( w, aForma.z + w );
  vMedida = vec3( aCentro.z, aForma.z, aForma.w );
  vec2 p = aCentro.xy + vec2( - aForma.y, aForma.x ) * vQ.x + aForma.xy * vQ.y;
  vP = vec3( p.x, 0.05, p.y );
  gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 );
}`;
const FRAG_RASO = /* glsl */ `
uniform sampler2D uRuido;
uniform vec3 uRaso;
uniform float uTempo;
varying vec2 vQ;
varying vec3 vP;
varying vec3 vMedida;
void main() {
  float larg = vMedida.z;
  float n = texture2D( uRuido, vP.xz / 34.0 ).r;
  // metros a partir da areia
  float m = length( vec2( vQ.x, max( abs( vQ.y ) - vMedida.y, 0.0 ) ) ) - vMedida.x;
  float raso = 1.0 - smoothstep( 0.0, larg, m + ( n - 0.35 ) * larg * 0.55 );
  float a = raso * ( 0.35 + 0.65 * raso ) * 0.92;
  // espuma na areia, respirando, e uma onda que chega
  float esc = min( 1.0, larg / 7.0 );
  float resp = sin( uTempo * 1.1 + n * 12.0 ) * 0.22;
  float linha = 1.0 - smoothstep( 0.22 * esc, 0.6 * esc, abs( m - ( 0.35 + resp ) * esc ) );
  float fase = fract( uTempo * 0.09 + vMedida.x * 0.37 );
  float onda = ( 1.0 - smoothstep( 0.1 * esc, 0.38 * esc, abs( m - ( 1.0 - fase ) * larg * 0.62 + ( n - 0.5 ) * 1.6 * esc ) ) )
    * smoothstep( 0.34, 0.5, n ) * fase * ( 1.0 - fase ) * 3.0;
  float espuma = clamp( linha + onda, 0.0, 1.0 ) * step( - 1.0, m );
  float d = distance( cameraPosition, vP );
  a = max( a, espuma * 0.9 ) * ( 1.0 - smoothstep( 260.0, 1300.0, d ) );
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( mix( uRaso, vec3( 1.0 ), espuma * 0.9 ), a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Raso claro e espuma em volta de ilhas, da ilha da piscina e do pe dos pilares (um desenho so).
 * @param {{ x: number, z: number, r: number, larg: number, hx?: number, hz?: number, reto?: number }[]} formas
 * @param {import('./temas.js').Tema} tema
 */
export function criarRaso(formas, tema) {
  const base = new THREE.PlaneGeometry(2, 2);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('aCentro', new THREE.InstancedBufferAttribute(Float32Array.from(formas.flatMap((f) => [f.x, f.z, f.r])), 3));
  g.setAttribute('aForma', new THREE.InstancedBufferAttribute(Float32Array.from(formas.flatMap((f) => [f.hx ?? 0, f.hz ?? 1, f.reto ?? 0, f.larg])), 4));
  g.instanceCount = formas.length;
  const uniforms = Object.assign({ uRaso: cor(tema.raso) }, U);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT_RASO, fragmentShader: FRAG_RASO, transparent: true, depthWrite: false,
    side: THREE.DoubleSide });
  const malha = new THREE.Mesh(g, mat);
  malha.frustumCulled = false;
  // primeira das transparentes: a agua da calha, a espuma e as gotas passam por cima
  malha.renderOrder = 0.5;
  return { malha, descartar() { g.dispose(); base.dispose(); mat.dispose(); } };
}
