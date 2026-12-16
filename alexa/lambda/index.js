// Alexa-Skill „Familien Einkauf“ → gemeinsame Einkaufsliste (Supabase)
// „Alexa, sag Familien Einkauf, wir brauchen zwei Milch, Brot und Tomaten.“
// „Alexa, frag Familien Einkauf, was auf der Liste steht.“
'use strict';
const Alexa = require('ask-sdk-core');
const https = require('https');

// ======================= EINSTELLUNGEN =======================
// Den Alexa-Schlüssel findest du in der App unter 👨‍👩‍👧 → „Alexa verbinden“.
const VOICE_TOKEN = 'HIER-DEN-ALEXA-SCHLUESSEL-EINFUEGEN';
// Öffentlich gedacht, die Daten schützen die Regeln in Supabase:
const SUPABASE_URL = 'https://wtrruzixukjzpcnsstli.supabase.co';
const SUPABASE_KEY = 'sb_publishable_3BFJqY3eHvEq95QYR3wywA_UQJ_osda';
// =============================================================

// ---------- Sätze in Artikel zerlegen (wie der 🎤-Knopf in der App) ----------
const ZAHLEN = { ein: 1, eins: 1, eine: 1, einen: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7,
  acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwanzig: 20, dreißig: 30, hundert: 100, paar: 2 };
const UNITS = 'x|×|stk\\.?|stück|gramm|kilogramm|kilo|milliliter|g|gr|kg|ml|l|liter|pck\\.?|pack|packung(?:en)?|dosen?|' +
  'fl\\.?|flaschen?|bund|becher|glas|gläser|kisten?|netz|beutel|rollen?|tüten?|scheiben?';
const UNIT_RE = new RegExp('^(' + UNITS + ')$', 'i');
const FRONT = new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*(' + UNITS + ')?\\s+(.+)$', 'i');
const SHORT = { gramm: 'g', kilo: 'kg', kilogramm: 'kg', milliliter: 'ml' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Gesprochener Text kommt ohne Kommas („zwei milch brot und tomaten“) → Wörter zu Artikeln gruppieren.
// Grundregel: jedes Wort ist ein Artikel. Zahlen beginnen einen neuen, Eigenschaftswörter und
// Verbindungswörter hängen sich an („rote paprika“, „kirschen im glas“), „parmesan gehobelt“ bleibt zusammen.
const ADJ_RE = new RegExp('^(rot|gelb|grün|weiß|schwarz|braun|frisch|klein|groß|mini|bio|vegan|vegetarisch|laktosefrei|glutenfrei|' +
  'fettarm|mager|griechisch|italienisch|türkisch|französisch|mild|scharf|süß|sauer|salzig|alt|jung|light|dunkel|hell|voll|halb|ganz|' +
  'gemischt|gemahlen|fein|grob|weich|hart|still|feucht|trocken|tk|tiefgekühlt|geräuchert|gekocht|gehackt|gerieben|geschält|passiert)(e|er|es|en|em)?$');
const POST_RE = /^(ge[a-zäöüß]+t|gerieben|geschnitten|natur)$/;
const CONNECT = new Set(['im', 'in', 'mit', 'ohne', 'vom', 'von', 'aus', 'für', 'zum', 'zur', 'am', 'an', 'à', 'a', 'la', 'al', 'de', 'con', 'di']);
function groupWords(seg, known = []) {
  const words = seg.split(' ').filter(Boolean), out = [];
  let cur = [], need = false;
  const flush = () => { if (cur.length) out.push(cur.join(' ')); cur = []; need = false; };
  const isNum = w => /^\d+(?:[.,]\d+)?$/.test(w) || ZAHLEN[w];
  for (let i = 0; i < words.length; i++) {
    const hit = known.find(k => k.split(' ').every((x, j) => words[i + j] === x));   // bekannte Namen zuerst (längste vorn)
    if (hit) {
      const n = hit.split(' ').length;
      if (need) { cur.push(hit); need = false; } else { flush(); cur = [hit]; }
      i += n - 1; continue;
    }
    const w = words[i];
    if (isNum(w)) {
      if (cur.length === 1 && isNum(cur[0]) && w === 'paar') { cur.push(w); continue; }   // „ein paar …“
      flush(); cur = [w]; need = true; continue;
    }
    if (need && cur.length && UNIT_RE.test(w)) { cur.push(w); continue; }
    if (CONNECT.has(w) && cur.length) { cur.push(w); need = true; continue; }
    if (POST_RE.test(w) && cur.length && !need) { cur.push(w); continue; }
    if (ADJ_RE.test(w)) { if (!need) flush(); cur.push(w); need = true; continue; }
    if (need) { cur.push(w); need = false; } else { flush(); cur = [w]; }
  }
  flush();
  return out;
}
// Großschreibung: „Rote Paprika“, „Kirschen im Glas“, „Parmesan gehobelt“, „2 rote Paprika“
const capWords = s => s.split(" ").map((w, i, a) =>
  (/^\d/.test(w) || (i > 0 && /^\d/.test(a[i - 1]) && UNIT_RE.test(w)) || CONNECT.has(w) || POST_RE.test(w) || (i > 0 && ADJ_RE.test(w))) ? w : cap(w)).join(' ');
// ein paar mehrteilige Namen, die sonst getrennt würden
const KNOWN = ['rote bete', 'creme fraiche', 'crème fraîche', 'chili con carne'];

function splitSpoken(text) {
  let t = ' ' + String(text || '').toLowerCase().replace(/[.!?]/g, ' ') + ' ';
  t = t.replace(/\b(bitte|noch|auch|außerdem|und dann|dann|wir brauchen|ich brauche|brauchen wir|kaufen|setz[e]?|schreib[e]?|füg[e]?|hinzu|drauf|auf die (einkaufs)?liste|zur (einkaufs)?liste)\b/g, ' ');
  return t.split(/,|\bund\b|\bsowie\b|\bplus\b/)
    .map(x => x.trim().replace(/\s+/g, ' '))
    .flatMap(x => groupWords(x, KNOWN))
    .map(x => x.replace(/^ein paar /, '2 ').replace(/^(\S+)\s+(\S+)/, (m, w, next) => {
      const n = ZAHLEN[w];
      if (!n) return m;
      return (n > 1 || UNIT_RE.test(next)) ? n + ' ' + next : next;   // „eine Gurke“ → Gurke, „ein Kilo …“ → 1 kg …
    }))
    .filter(x => x.length > 1)
    .map(x => {
      const m = x.match(FRONT);
      if (!m) return { name: capWords(x), qty: '' };
      const unit = m[2] && !/^(x|×|stk\.?|stück)$/i.test(m[2]) ? (SHORT[m[2].toLowerCase()] || m[2]) : '';
      return { name: capWords(m[3]), qty: unit ? `${m[1]} ${unit}` : `${m[1]}×` };
    });
}

// „A, B und C“
const aufzaehlung = a => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
// „2×“ klingt vorgelesen komisch → „2 Milch“
const sprich = s => String(s).replace(/(\d+)×/g, '$1').replace(/(\d+),(\d+)/g, '$1 Komma $2');

// ---------- Supabase aufrufen ----------
function rpc(fn, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
      timeout: 6000,
    }, res => {
      let out = '';
      res.on('data', c => { out += c; });
      res.on('end', () => {
        let json = null; try { json = JSON.parse(out); } catch (e) {}
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(json);
        else reject(new Error((json && json.message) || `HTTP ${res.statusCode}`));
      });
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
    req.end(data);
  });
}

function fehlerText(e) {
  if (/schlüssel/i.test(e.message)) return 'Der Alexa-Schlüssel stimmt nicht. Bitte trag ihn im Skill neu ein.';
  if (VOICE_TOKEN.startsWith('HIER')) return 'Mir fehlt noch der Alexa-Schlüssel aus der App.';
  return 'Ich komme gerade nicht an die Einkaufsliste. Versuch es bitte gleich noch einmal.';
}

// ---------- Handler ----------
const isIntent = (input, name) =>
  Alexa.getRequestType(input.requestEnvelope) === 'IntentRequest' && Alexa.getIntentName(input.requestEnvelope) === name;

const LaunchHandler = {
  canHandle: input => Alexa.getRequestType(input.requestEnvelope) === 'LaunchRequest',
  handle: input => input.responseBuilder
    .speak('Was soll auf die Liste? Sag zum Beispiel: wir brauchen Milch und Brot.')
    .reprompt('Sag zum Beispiel: wir brauchen Milch und Brot. Oder frag: was steht auf der Liste?')
    .getResponse(),
};

const AddItemsHandler = {
  canHandle: input => isIntent(input, 'AddItemsIntent'),
  async handle(input) {
    const said = Alexa.getSlotValue(input.requestEnvelope, 'items');
    const items = splitSpoken(said);
    if (!items.length) {
      return input.responseBuilder.speak('Das habe ich nicht verstanden. Was soll auf die Liste?')
        .reprompt('Was soll auf die Liste?').getResponse();
    }
    try {
      const r = await rpc('voice_add', { p_token: VOICE_TOKEN, p_items: items });
      const namen = aufzaehlung(r.items.map(sprich));
      let text;
      if (r.added && !r.merged) text = `Okay, ${namen} ${r.items.length === 1 ? 'steht' : 'stehen'} auf der Liste ${r.list}.`;
      else if (!r.added) text = `${namen} ${r.items.length === 1 ? 'stand' : 'standen'} schon auf der Liste.`;
      else text = `Okay, ${namen} sind auf der Liste. Einiges stand schon drauf, das habe ich zusammengefasst.`;
      return input.responseBuilder.speak(text).getResponse();
    } catch (e) {
      console.error('voice_add', e);
      return input.responseBuilder.speak(fehlerText(e)).getResponse();
    }
  },
};

const ReadListHandler = {
  canHandle: input => isIntent(input, 'ReadListIntent'),
  async handle(input) {
    try {
      const r = await rpc('voice_list', { p_token: VOICE_TOKEN });
      const a = r.items || [];
      let text;
      if (!a.length) text = `Die Liste ${r.list || ''} ist leer.`;
      else if (a.length <= 15) text = `Auf der Liste ${r.list} ${a.length === 1 ? 'steht' : 'stehen'} ${aufzaehlung(a.map(sprich))}.`;
      else text = `Auf der Liste ${r.list} stehen ${a.length} Sachen, die ersten fünfzehn sind: ${aufzaehlung(a.slice(0, 15).map(sprich))}.`;
      return input.responseBuilder.speak(text).getResponse();
    } catch (e) {
      console.error('voice_list', e);
      return input.responseBuilder.speak(fehlerText(e)).getResponse();
    }
  },
};

const HelpHandler = {
  canHandle: input => isIntent(input, 'AMAZON.HelpIntent'),
  handle: input => input.responseBuilder
    .speak('Sag zum Beispiel: wir brauchen zwei Milch, Brot und Tomaten. Oder frag: was steht auf der Liste? Was möchtest du?')
    .reprompt('Was soll auf die Liste?').getResponse(),
};

const StopHandler = {
  canHandle: input => ['AMAZON.CancelIntent', 'AMAZON.StopIntent', 'AMAZON.NavigateHomeIntent'].some(n => isIntent(input, n)),
  handle: input => input.responseBuilder.speak('Okay.').getResponse(),
};

const FallbackHandler = {
  canHandle: input => isIntent(input, 'AMAZON.FallbackIntent'),
  handle: input => input.responseBuilder
    .speak('Das habe ich nicht verstanden. Sag zum Beispiel: wir brauchen Milch und Brot.')
    .reprompt('Was soll auf die Liste?').getResponse(),
};

const SessionEndedHandler = {
  canHandle: input => Alexa.getRequestType(input.requestEnvelope) === 'SessionEndedRequest',
  handle: input => input.responseBuilder.getResponse(),
};

const ErrorHandler = {
  canHandle: () => true,
  handle(input, error) {
    console.error('Fehler', error);
    return input.responseBuilder.speak('Da ist etwas schiefgelaufen. Versuch es bitte noch einmal.').getResponse();
  },
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(LaunchHandler, AddItemsHandler, ReadListHandler, HelpHandler, StopHandler, FallbackHandler, SessionEndedHandler)
  .addErrorHandlers(ErrorHandler)
  .lambda();

// für Tests
exports._splitSpoken = splitSpoken;
