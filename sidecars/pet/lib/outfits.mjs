// External custom outfits stored under <dataDir>/outfits/<id>/.
// Each outfit folder contains rig.json, optional outfit.json, pose .webp files, and optional blink/tail/under/cut subfolders.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import { hagemiPaths } from './paths.mjs';

export const OUTFIT_ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;
export const RESERVED_OUTFITS = new Set(['auto', 'random', 'default', 'winter']);

const CUSTOM_ART = /^custom\/([a-z0-9][a-z0-9_-]{0,31})\/(?:(?:blink|tail|under|cut)\/)?[a-z0-9_-]{1,32}$/;
const TRIGGER_KEY = /^[a-z0-9_]{1,40}$/;

function normalizeName(raw, fallback) {
  if (typeof raw === 'string' && raw.trim()) {
    const label = raw.trim().slice(0, 40);
    return { en: label, zhs: label };
  }
  if (raw && typeof raw === 'object') {
    const en = typeof raw.en === 'string' && raw.en.trim() ? raw.en.trim().slice(0, 40) : '';
    const zhs = typeof raw.zhs === 'string' && raw.zhs.trim() ? raw.zhs.trim().slice(0, 40) : '';
    if (en || zhs) return { en: en || zhs, zhs: zhs || en };
  }
  return { en: fallback, zhs: fallback };
}

function normalizePersona(raw) {
  if (typeof raw === 'string' && raw.trim()) {
    const text = raw.trim().slice(0, 240);
    return { en: text, zhs: text };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const en = typeof raw.en === 'string' ? raw.en.trim().slice(0, 240) : '';
    const zhs = typeof raw.zhs === 'string' ? raw.zhs.trim().slice(0, 240) : '';
    return { en, zhs };
  }
  return { en: '', zhs: '' };
}

function normalizeLangLines(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [trigger, list] of Object.entries(raw)) {
    if (!TRIGGER_KEY.test(trigger) || !Array.isArray(list)) continue;
    const cleaned = list
      .filter(item => typeof item === 'string')
      .map(item => item.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 30);
    if (cleaned.length) out[trigger] = cleaned;
  }
  return out;
}

function normalizeVoice(meta) {
  const rawLines = meta?.lines && typeof meta.lines === 'object' ? meta.lines : {};
  return {
    persona: normalizePersona(meta?.persona),
    lines: {
      en: normalizeLangLines(rawLines.en),
      zhs: normalizeLangLines(rawLines.zhs),
    },
  };
}

export const BUILTIN_OUTFIT_VOICES = Object.freeze({
  winter: normalizeVoice({
    persona: {
      en: 'Currently wearing her festive winter outfit (red scarf, warm coat, gold bells, New Year vibes). Occasionally mentions keeping warm, hot cocoa, snow, bells, or lucky New Year blessings.',
      zhs: '当前穿着贺岁冬装（红围巾、毛绒冬装、金色铃铛、喜庆新春感）。回复或吐槽时偶尔会自然带到保暖、热可可、下雪、铃铛或新春好彩头。',
    },
    lines: {
      en: {
        poke: ['Hey, my bells jingled because of you!', 'Hands cold? Don\'t warm them on my cheek!', 'Careful, you\'ll loosen my lucky knot.'],
        pet: ['Mmm, warm hand on a chilly day... keep going.', 'Purr~ feels cozier than a heated blanket.', 'My winter coat is extra fluffy today, right?'],
        annoyed: ['Brr—stop poking, you\'re letting cold air in!', 'My scarf is slipping, hands off!'],
        puffed: ['Hmph! No lucky red envelope for poky fingers!', 'Tug my scarf one more time and I\'m hiding in the snow!'],
        redhot: ['Too hot! Even the winter frost is melting off me!', 'I\'m steaming under this coat—quit it!'],
        sulk: ['Tucking my nose into my scarf. Don\'t talk to me.', 'Hmph... going into hibernation mode.'],
        coax: ['Okay, okay, hot cocoa truce accepted.', 'Fine, my scarf smells warm again... forgiven.'],
        grab: ['Whoa—don\'t lift me by the scarf!', 'Hey, my winter cape is flapping everywhere!'],
        shaken: ['My bells are ringing like crazy, stop shaking!', 'Dizzy... looks like a snowglobe in here!'],
        greet_morning: ['Morning! Bundle up, I\'ve got my winter coat ready.', 'Good morning~ fresh frost outside, fresh luck inside!'],
        greet_afternoon: ['Afternoon! Perfect weather for tea and shipping code.', 'Warm scarf on, afternoon focus engaged!'],
        greet_evening: ['Evening~ chilly out, stay cozy while we wrap up.', 'Lanterns are up! Ready for an evening sprint?'],
        greet_night: ['Late night in winter... don\'t let your hands freeze.', 'Still up? Tuck under a blanket soon, okay?'],
        turn_done: ['Done! Ring the lucky bell~', 'Wrapped up as neat as a New Year gift!'],
        turn_done_big: ['Huge win! That calls for hot cocoa and fireworks!', 'All cleared! Best lucky streak of the season~'],
        idle_ponder: ['Wondering if it\'ll snow while we wait...', 'Adjusting my red scarf... still looking sharp.'],
        talk_offline: ['No AI wind blowing right now, just me and my warm scarf.', 'Offline mode—keeping your desk cozy the old-fashioned way.'],
      },
      zhs: {
        poke: ['喂，别戳啦，铃铛都被你戳响了！', '手这么凉还往我脸上贴，冻死猫啦。', '小心点，中国结都被你戳歪了。'],
        pet: ['唔……大冷天被暖手摸头好舒服，继续。', '呼噜呼噜，比暖手宝还管用。', '今天的冬装毛领是不是特别好rua？'],
        annoyed: ['别戳了，冷风都要灌进围巾里啦。', '再捣乱就把你手指包进雪球里。'],
        puffed: ['哼！老戳猫猫的话今年可没有好运红包哦！', '围巾都歪了，气鼓鼓！'],
        redhot: ['穿着冬装都要被你气冒烟了！', '热到快把雪都融化了，停手啊！'],
        sulk: ['把脸埋进红围巾里，不理你了。', '哼……本猫进入冬眠模式。'],
        coax: ['看在热可可和顺毛的份上，原谅你啦。', '好吧好吧，围巾重新系好就不生气了。'],
        grab: ['哇——别拎着我的红围巾提起来呀！', '披风都在乱飘了，快放我下来！'],
        shaken: ['铃铛叮当响个不停，快晃晕了！', '停停停，脑子里都在下暴风雪了！'],
        greet_morning: ['早安！围巾系好了，今天也沾沾好彩头。', '早上好呀，天冷记得保暖，干活也顺顺利利。'],
        greet_afternoon: ['下午好！这种天气最适合喝口热茶慢慢写。', '红彤彤的贺岁装给你加点下午的干劲！'],
        greet_evening: ['晚上好呀，外头凉，窝在桌角陪你收尾。', '华灯初上，今晚也稳稳推进吧。'],
        greet_night: ['深夜最容易着凉了，敲完这段早点歇着。', '都这么晚啦，手凉就揣兜里歇一会儿。'],
        turn_done: ['搞定啦，敲一声新春小铃铛！', '收工，像包新年礼物一样利落。'],
        turn_done_big: ['漂亮！这波大捷值得配一杯热可可！', '全线通关，今天的好运值直接拉满！'],
        idle_ponder: ['裹着毛领发会儿呆，不知道外面会不会下雪。', '悄悄理理红围巾，一会还要继续加油。'],
        talk_offline: ['AI 没连上，不过穿着冬装照样暖暖地陪着你。', '离线中，本猫先靠铃铛声给你提提神。'],
      },
    },
  }),
});

export function buildOutfitVoiceMap(customOutfits = []) {
  const map = { ...BUILTIN_OUTFIT_VOICES };
  for (const outfit of customOutfits) {
    if (outfit?.id && outfit.voice) map[outfit.id] = outfit.voice;
  }
  return map;
}

export function discoverCustomOutfits(outfitsDir = hagemiPaths().outfitsDir) {
  if (!outfitsDir || !existsSync(outfitsDir)) return [];
  let entries;
  try { entries = readdirSync(outfitsDir, { withFileTypes: true }); } catch { return []; }
  const found = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const id = entry.name;
    if (!OUTFIT_ID.test(id) || RESERVED_OUTFITS.has(id)) continue;
    const dir = join(outfitsDir, id);
    const rigFile = join(dir, 'rig.json');
    if (!existsSync(rigFile)) continue;
    let rigText, rig;
    try {
      rigText = readFileSync(rigFile, 'utf8').replace(/^\uFEFF/, '');
      rig = JSON.parse(rigText);
    } catch { continue; }
    if (!rig || typeof rig !== 'object' || Array.isArray(rig)) continue;
    let meta = {};
    try {
      const metaFile = join(dir, 'outfit.json');
      if (existsSync(metaFile)) meta = JSON.parse(readFileSync(metaFile, 'utf8').replace(/^\uFEFF/, ''));
    } catch { /* Optional metadata; fall back to folder name. */ }
    const order = Number.isFinite(Number(meta?.order)) ? Number(meta.order) : 100;
    const name = normalizeName(meta?.name, id);
    const voice = normalizeVoice(meta);
    found.push({ id, dir, name, order, voice, rigText: JSON.stringify(rig), rig });
  }
  found.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return found;
}

export function resolveCustomArtFile(name, outfitsDir = hagemiPaths().outfitsDir) {
  if (typeof name !== 'string' || !outfitsDir) return null;
  const match = CUSTOM_ART.exec(name);
  if (!match) return null;
  const id = match[1];
  if (RESERVED_OUTFITS.has(id)) return null;
  const rel = name.slice(`custom/${id}/`.length);
  const baseDir = resolve(outfitsDir, id);
  const fullPath = resolve(baseDir, normalize(`${rel}.webp`));
  if (fullPath !== baseDir && !fullPath.startsWith(baseDir + sep)) return null;
  return fullPath;
}
