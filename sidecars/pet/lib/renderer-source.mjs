// Concatenates the renderer files into the one script that gets injected into the app.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverCustomOutfits, resolveCustomArtFile } from './outfits.mjs';
import { hagemiPaths } from './paths.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const RENDERER = join(HERE, '..', 'renderer');
export const ART_DIR = join(HERE, '..', 'art');
const FILES = ['util.js', 'styles.js', 'rig.js', 'fx.js', 'behavior.js', 'pet.js'];

export const BINDING = '__hagemiCall';

// embedded: running in the side pane's own page, a frame of the app, rather than over the window.
// desktop: running in the floating desktop window (desktop/main.mjs), over the whole screen.
export function rendererSource({ standalone = false, embedded = false, desktop = false, outfitsDir = hagemiPaths().outfitsDir } = {}) {
  const rigData = readFileSync(join(ART_DIR, 'rig.json'), 'utf8');
  const winterRigData = readFileSync(join(ART_DIR, 'winter', 'rig.json'), 'utf8');
  const customOutfits = discoverCustomOutfits(outfitsDir);
  const outfitsObj = [`winter: ${winterRigData}`, ...customOutfits.map(o => `${JSON.stringify(o.id)}: ${o.rigText}`)].join(', ');
  const customMeta = JSON.stringify(customOutfits.map(({ id, name }) => ({ id, name })));
  const body = FILES.map(file => readFileSync(join(RENDERER, file), 'utf8')).join('\n');
  const version = createHash('sha256').update(body + rigData + winterRigData + customMeta + customOutfits.map(o => o.rigText).join('')).digest('hex').slice(0, 16);
  // Runs in an isolated world, so these names never touch the app's own globals.
  const source = `(async () => {
    'use strict';
    ${embedded ? '' : 'if (window !== window.top) return;'}
    if (window.__hagemiPet) { window.__hagemiPet.dispose(); window.__hagemiPet = null; }
    const HAGEMI = { rigData: ${rigData}, outfits: { ${outfitsObj} }, customOutfits: ${customMeta} };
${body}
    const send = message => { try { window.${BINDING}(JSON.stringify(message)); } catch {} };
    window.__hagemiPet = await HAGEMI.boot(send, { standalone: ${standalone}, embedded: ${embedded}, desktop: ${desktop} });
  })().catch(error => { try { window.${BINDING}(JSON.stringify({ type: 'error', message: String(error && error.stack || error).slice(0, 800) })); } catch {} });`;
  return { source, version };
}

// Art is requested by name from the renderer, so the name is untrusted input.
const ART_NAME = /^(?:winter\/)?(?:(?:blink|tail|under|cut)\/)?[a-z0-9_-]{1,32}$/;
export function readArt(name, { outfitsDir = hagemiPaths().outfitsDir } = {}) {
  if (typeof name !== 'string') return null;
  if (ART_NAME.test(name)) {
    try {
      return readFileSync(normalize(join(ART_DIR, `${name}.webp`))).toString('base64');
    } catch {
      return null;
    }
  }
  const customPath = resolveCustomArtFile(name, outfitsDir);
  if (!customPath) return null;
  try {
    return readFileSync(customPath).toString('base64');
  } catch {
    return null;
  }
}
