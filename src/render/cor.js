// [Flume Frenzy] Cor final de cada parque (contraste, sombra fria, luz quente e vinheta), aplicada no fim do shader
// de cada material, logo depois da conversao para sRGB. Nao ha passada de tela: custa poucas contas por ponto e vale
// no celular (la sem a vinheta). Os valores moram em temas.js (campo `cor`).
//
// Funciona pela funcao de tom do three.js: com CustomToneMapping ligado, todo material ganha a funcao `corDoParque`, e
// o `<colorspace_fragment>` a chama. Quem cria um ShaderMaterial so precisa do `<tonemapping_fragment>` e do
// `<colorspace_fragment>` no fim. Os uniforms entram sozinhos: o mundo.js passa cada material por `seguirCor` ao
// montar a rodada, antes de compilar.
import * as THREE from 'three';

const FUNCAO = (/** @type {boolean} */ vinheta) => /* glsl */ `
vec3 CustomToneMapping( vec3 color ) { return color; }
uniform mediump vec3 uCorSombra;
uniform mediump vec3 uCorLuz;
uniform mediump vec4 uCorAjuste; // multiplica a cor, multiplica o cinza dela, soma, vinheta
uniform vec2 uCorTela;           // 1 / tamanho da tela em pixels
mediump vec3 corDoParque( mediump vec3 c ) {
  // material sem os uniforms (tudo 0): passa direto
  if ( uCorAjuste.x <= 0.0 ) return c;
  mediump float l = dot( c, vec3( 0.3, 0.55, 0.15 ) );
  mediump vec3 tinta = mix( uCorSombra, uCorLuz, saturate( l * 1.6 - 0.32 ) );
  ${vinheta ? `vec2 q = gl_FragCoord.xy * uCorTela - 0.5;
  tinta *= 1.0 - uCorAjuste.w * saturate( dot( q, q ) * 2.8 - 0.4 );` : ''}
  return ( c * uCorAjuste.x + ( l * uCorAjuste.y + uCorAjuste.z ) ) * tinta;
}`;
const PARS = THREE.ShaderChunk.tonemapping_pars_fragment;
const SRGB = THREE.ShaderChunk.colorspace_fragment;
/** Poe a cor do parque nos shaders do three.js (antes de compilar qualquer um). @param {boolean} vinheta */
export function prepararCor(vinheta) {
  THREE.ShaderChunk.tonemapping_pars_fragment = PARS.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FUNCAO(vinheta));
  THREE.ShaderChunk.colorspace_fragment = `${SRGB}
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = corDoParque( gl_FragColor.rgb );
#endif`;
}

/** Um valor so para todos os materiais: trocar de parque ou de tamanho de tela nao toca material nenhum. */
const U = {
  uCorSombra: { value: new THREE.Vector3(1, 1, 1) },
  uCorLuz: { value: new THREE.Vector3(1, 1, 1) },
  uCorAjuste: { value: new THREE.Vector4(1, 0, 0, 0) },
  uCorTela: { value: new THREE.Vector2(1, 1) },
};

/** Liga os uniforms num shader do three.js (chamar de dentro do onBeforeCompile proprio). @param {any} shader */
export function ligarCor(shader) {
  Object.assign(shader.uniforms, U);
}

/** @type {WeakSet<THREE.Material>} */
const prontos = new WeakSet();
/** Todo material de `raiz` passa a seguir a cor do parque. @param {THREE.Object3D} raiz */
export function seguirCor(raiz) {
  raiz.traverse((o) => {
    const m = /** @type {any} */ (o).material;
    if (!m || prontos.has(m)) return;
    prontos.add(m);
    if (m.isShaderMaterial) Object.assign(m.uniforms, U);
    // quem ja tem onBeforeCompile proprio (a calha) chama ligarCor la dentro
    else if (!m.userData.corPropria) m.onBeforeCompile = ligarCor;
  });
}

/** @param {{ contraste: number, saturacao: number, vinheta: number, sombra: number[], luz: number[] }} c */
export function definirCor(c) {
  U.uCorSombra.value.fromArray(c.sombra);
  U.uCorLuz.value.fromArray(c.luz);
  // contraste em volta de 0,58 e saturacao em volta do cinza, juntos numa conta so
  const k = c.contraste;
  U.uCorAjuste.value.set(k * c.saturacao, k * (1 - c.saturacao), 0.58 * (1 - k), c.vinheta);
}

/** Tamanho do desenho em pixels de verdade (a vinheta). @param {number} w @param {number} h */
export function definirTela(w, h) {
  U.uCorTela.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
}
