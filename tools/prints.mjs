// [kit multiportal] Screenshots de gameplay real da build (dist/<alvo>/), por arte/prints.json:
//   [{ "nome": "meio-da-fase", "tamanho": "paisagem" | "retrato", "params": "fase=12&semente=3&auto",
//      "esperar": 2500, "js": "__jogo.algo()" }]
// paisagem = 1280x720@1,5 (1920x1080); retrato = 540x960@2 (1080x1920). Saidas:
//   ../distribuicao/<slug>/californiagames/midias/screenshot-01..NN.png (3 a 10)
//   ../distribuicao/<slug>/poki/screenshot-01..03.png (as 3 primeiras; o formulario da Poki pede 3)
//   ../distribuicao/<slug>/y8/standard-760x570-0N.png e widescreen-1280x720-0N.png (das paisagens, so
//   gameplay: a Standard vira o thumbnail das listas da Y8, com teste A/B)
// Uso: node tools/prints.mjs [--alvo=californiagames]
//
// Flume Frenzy 3.1.1: com --alvo=y8 saem SO as da Y8, da build da Y8 (SDK bloqueado), por arte/prints-y8.json:
//   [{ "nome": "pelotao", "params": "novo&lang=en&semente=3&fase=1&auto", "js": "__jogo.rampa()", "em": 2.5 }]
// COM o HUD (a Y8 devolveu as sem interface: "Do not hide the game UI in the gameplay screenshot"): ?filme&hud,
// "em" segundos de jogo, print da pagina inteira (tools/quadro-pagina.mjs). A Standard sai de uma tela 4:3 de
// verdade (960x720@1,5), nao de um recorte do 16:9, que cortaria o HUD dos cantos. Os outros portais nao mudam.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { abrirChrome, espera } from './cdp.mjs';
import { servirLivre, RAIZ, DISTRIBUICAO } from './servir.mjs';
import { RELOGIO_FILME, argsSemSdk, quadroPagina } from './quadro-pagina.mjs';

const alvo = (process.argv.find((a) => a.startsWith('--alvo=')) || '--alvo=californiagames').slice(7);
const dist = join(RAIZ, 'dist', alvo);
if (!existsSync(join(dist, 'index.html'))) throw new Error(`rode antes: node tools/empacotar.mjs --alvo=${alvo}`);

/** Prints da Y8 com o HUD: widescreen 1280x720 e standard 760x570, 3 de cada. */
async function printsY8() {
  const lista = JSON.parse(readFileSync(join(RAIZ, 'arte/prints-y8.json'), 'utf8'));
  if (lista.length !== 3) throw new Error('arte/prints-y8.json: 3 prints');
  const y8 = join(DISTRIBUICAO, 'y8');
  const tmp = join(RAIZ, '.tmp', 'prints-y8');
  mkdirSync(tmp, { recursive: true });
  const fps = 30;
  const srv = await servirLivre(dist);
  const formatos = [
    { nome: 'widescreen-1280x720', l: 1280, a: 720, vf: 'scale=1280:720:flags=lanczos' },
    { nome: 'standard-760x570', l: 960, a: 720, vf: 'scale=760:570:flags=lanczos' },
  ];
  try {
    for (const f of formatos) {
      for (const [i, p] of lista.entries()) {
        const ch = await abrirChrome({ largura: f.l, altura: f.a, escala: 1.5, antes: RELOGIO_FILME, args: ['--enable-unsafe-swiftshader', '--use-angle=metal', ...argsSemSdk(alvo)] });
        try {
          await ch.ir(`${srv.url}/index.html?filme=${fps}&semanuncio&hud&${p.params || ''}&r=${i}`, 3500);
          if (p.js) await ch.avaliar(p.js);
          await ch.avaliar('window.__relogioFilme.ligar()');
          const n = Math.round(Number(p.em || 2) * fps);
          for (let q = 0; q < n; q++) await quadroPagina(ch, fps, { imagem: false });
          const bruto = join(tmp, `${f.nome}-0${i + 1}-bruto.png`);
          writeFileSync(bruto, /** @type {Buffer} */ (await quadroPagina(ch, fps, { formato: 'png' })));
          const saida = join(y8, `${f.nome}-0${i + 1}.png`);
          execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', bruto, '-vf', f.vf, saida]);
          if (ch.erros.length) process.stdout.write(`erros no console: ${ch.erros.slice(0, 5).join(' | ')}\n`);
          process.stdout.write(`y8/${f.nome}-0${i + 1}.png  ${p.nome || ''}\n`);
        } finally {
          await ch.fechar();
        }
      }
    }
  } finally {
    await srv.fechar();
  }
}
if (alvo === 'y8') {
  await printsY8();
  process.exit(0);
}
const lista = JSON.parse(readFileSync(join(RAIZ, 'arte/prints.json'), 'utf8'));
if (lista.length < 3 || lista.length > 10) throw new Error('arte/prints.json: de 3 a 10 prints');
const DIST = DISTRIBUICAO;
const cg = join(DIST, 'californiagames/midias');
const poki = join(DIST, 'poki');
const y8 = join(DIST, 'y8');
mkdirSync(cg, { recursive: true });
mkdirSync(poki, { recursive: true });
mkdirSync(y8, { recursive: true });
let nY8 = 0;
const srv = await servirLivre(dist);
const ch = await abrirChrome({ largura: 1280, altura: 720, escala: 1.5, args: ['--enable-unsafe-swiftshader', '--use-angle=metal'] });
try {
  for (const [i, p] of lista.entries()) {
    if (p.tamanho === 'retrato') await ch.tamanho(540, 960, 2);
    else await ch.tamanho(1280, 720, 1.5);
    await ch.ir(`${srv.url}/index.html?semanuncio&${p.params || ''}&r=${i}`, 3000);
    if (p.js) await ch.avaliar(p.js);
    await espera(p.esperar || 1500);
    const nome = `screenshot-${String(i + 1).padStart(2, '0')}.png`;
    writeFileSync(join(cg, nome), await ch.print());
    if (i < 3) copyFileSync(join(cg, nome), join(poki, nome));
    if (p.tamanho !== 'retrato' && nY8 < 3) {
      nY8++;
      const ff = (vf, saida) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(cg, nome), '-vf', vf, saida]);
      ff('crop=ih*4/3:ih,scale=760:570:flags=lanczos', join(y8, `standard-760x570-0${nY8}.png`));
      ff('scale=1280:720:flags=lanczos', join(y8, `widescreen-1280x720-0${nY8}.png`));
    }
    process.stdout.write(`${nome}  ${p.nome || ''}\n`);
  }
  if (ch.erros.length) process.stdout.write(`erros no console: ${ch.erros.slice(0, 5).join(' | ')}\n`);
} finally {
  await ch.fechar();
  await srv.fechar();
}
