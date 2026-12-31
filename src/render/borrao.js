// [Flume Frenzy] Borda da tela borrada na velocidade (turbo, voo e acima de 85% da maxima), so no nivel de efeitos 2.
// A cena e desenhada na tela como sempre (com o antisserrilhado dela); depois a imagem pronta e copiada para uma
// textura e um anel de tela, com o miolo vazado, repinta so as bordas com 6 leituras na direcao do centro. O meio
// (onde se le a curva, os rivais e as setas) nem passa por aqui.
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vQ;
void main() {
  vQ = position.xy;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTela;
uniform vec2 uCentro;
uniform float uForca;
varying vec2 vQ;
void main() {
  vec2 d = vQ - uCentro;
  float r = length( d * vec2( 0.92, 1.0 ) );
  float k = smoothstep( 0.55, 1.25, r ) * uForca;
  if ( k < 0.004 ) discard;
  vec2 uv = vQ * 0.5 + 0.5;
  vec2 passo = d * 0.5 * k * 0.01;
  // meio passo de desencontro por ponto: 6 leituras parecem o dobro
  float g = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 6; i ++ ) c += texture2D( uTela, uv - passo * ( float( i ) + g ) ).rgb;
  gl_FragColor = vec4( c / 6.0, min( 1.0, k * 6.0 ) );
}`;

/** Retangulo da tela com um buraco no meio (o miolo que nunca borra). */
function moldura() {
  const m = 0.42;
  const g = new THREE.BufferGeometry();
  const v = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-m, -m], [m, -m], [m, m], [-m, m]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(([x, y]) => [x, y, 0]), 3));
  g.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  return g;
}

/** @param {THREE.WebGLRenderer} renderer */
export function criarBorrao(renderer) {
  const u = { uTela: { value: /** @type {THREE.Texture|null} */ (null) }, uCentro: { value: new THREE.Vector2(0, 0.04) }, uForca: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false,
    depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const malha = new THREE.Mesh(moldura(), mat);
  malha.frustumCulled = false;
  const cena = new THREE.Scene();
  cena.add(malha);
  const camera = new THREE.Camera();
  const tam = new THREE.Vector2();
  /** @type {THREE.FramebufferTexture | null} */
  let copia = null;
  let forca = 0;

  return {
    cena,
    camera,
    get forca() { return forca; },
    /** Aproxima a forca do alvo (entra e sai macio). @param {number} dt @param {number} alvo 0..1 */
    seguir(dt, alvo) {
      forca += (alvo - forca) * (1 - Math.exp(-(alvo > forca ? 5 : 3.5) * dt));
      if (forca < 0.01 && alvo === 0) forca = 0;
    },
    /** Depois da cena desenhada na tela. */
    desenhar() {
      if (forca <= 0.02) return;
      renderer.getDrawingBufferSize(tam);
      if (!copia || copia.image.width !== tam.x || copia.image.height !== tam.y) {
        if (copia) copia.dispose();
        copia = new THREE.FramebufferTexture(tam.x, tam.y);
        copia.minFilter = THREE.LinearFilter;
        copia.magFilter = THREE.LinearFilter;
        u.uTela.value = copia;
      }
      renderer.copyFramebufferToTexture(copia);
      u.uForca.value = forca;
      const limpar = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(cena, camera);
      renderer.autoClear = limpar;
    },
    /** Solta a copia da tela (nivel de efeitos mais baixo). */
    soltar() {
      if (copia) copia.dispose();
      copia = null;
      u.uTela.value = null;
      forca = 0;
    },
  };
}
