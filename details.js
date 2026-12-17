// Reads the facts inside a product name (grade, edition, year, size, colour, brand...) so none is lost when it is renamed.
const COLOURS = { black: 'noir', blue: 'bleu bleue', red: 'rouge', green: 'vert verte', yellow: 'jaune', white: 'blanc blanche', pink: 'rose', grey: 'gray gris', purple: 'violet mauve', brown: 'marron', orange: '', navy: '', gold: 'golden', silver: '', beige: '', turquoise: '', maroon: '', transparent: '' };
const SIZES = { XL: 'xl', XXL: 'xxl', Large: 'large gros grosse grand big', Medium: 'medium moyen', Small: 'small petit petite', Jumbo: 'jumbo', Mini: 'mini' };
const BRANDS = ['Aopo', 'Camel', 'Camlin', 'Casio', 'Chetty', 'Collins', 'Crystal', 'Doms', 'Faber Castell', 'Fevicol', 'Gazelle', 'Helix', 'Hodder', 'Linc', 'Marshall Cavendish', 'Maped', 'Monami', 'Naz', 'Panini', 'Pelikan', 'Pentonic', 'Sheaffer', 'Staedtler', 'Study Bites', 'Sun Eight', 'Swan'];
const WORD = new Map();
for (const [c, w] of Object.entries(COLOURS)) for (const x of [c, ...w.split(' ')]) if (x) WORD.set(x, ['Colour', c[0].toUpperCase() + c.slice(1)]);
for (const [s, w] of Object.entries(SIZES)) for (const x of w.split(' ')) WORD.set(x, ['Size', s]);

export function details(name) {
  const out = new Map(), add = (kind, value) => out.set((kind + ':' + value).toLowerCase(), { kind, value });
  let s = ' ' + String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ') + ' ';
  const take = (re, fn) => { s = s.replace(re, (...m) => { fn(m); return ' '; }); };
  take(/\brs\.? ?\d+(\.\d+)?/g, () => {});                                             // prices never belong in a name
  for (const b of BRANDS) if (new RegExp('\\b' + b.toLowerCase().replace(' ', '[ -]?') + '\\b').test(s)) add('Brand', b);
  take(/\b(\d{1,2}) ?in ?1\b/g, m => add('Number', m[1] + ' in 1'));
  take(/\b(?:grades?|grd|gr|gd|g)\.? ?(\d{1,2})(?:(?: ?(?:[-/&+,]|and|et|to) ?)(\d{1,2})(?!\d|st|nd|rd|th|e))?/g, m => { add('Grade', +m[1]); if (m[2]) add('Grade', +m[2]); });
  take(/\b(\d{1,2}) ?(?:st|nd|rd|th|e|eme)? ?(?:edition|edn?|ed)\b\.?/g, m => add('Edition', +m[1]));
  take(/\b((?:19|20)\d\d) ?[-/] ?((?:19|20)\d\d|\d\d)\b(?! ?mm)/g, m => { add('Year', m[1]); add('Year', m[2].length === 2 ? m[1].slice(0, 2) + m[2] : m[2]); });
  take(/\b((?:19|20)\d\d)\b(?! ?mm)/g, m => add('Year', m[1]));
  take(/\b(\d+(?:\.\d+)?) ?x ?(\d+(?:\.\d+)?)(?: ?(mm|cm|m|in))?\b/g, m => add('Size', m[1] + 'x' + m[2] + (m[3] || '')));
  take(/\b(\d+(?:\.\d+)?) ?(mm|cm|ml|kg|gb|tb|g|l|m)\b/g, m => add('Size', m[1] + m[2]));
  take(/\b(\d+) ?(pages?|pgs?|colou?rs?|shades?|functions?|pcs|pieces|stickers|sheets|quires?|q)\b/g, m => add('Count', m[1] + ' ' + (/^(colo|shade)/.test(m[2]) ? 'colours' : /^p(ag|g)/.test(m[2]) ? 'pages' : /^q/.test(m[2]) ? 'quires' : /^p/.test(m[2]) ? 'pieces' : m[2].replace(/s?$/, 's'))));
  take(/\b(part|book|volume|vol|paper|level|set|pack|no)\.? ?(\d{1,2})\b/g, m => add('Number', (m[1].startsWith('vol') ? 'volume' : m[1]) + ' ' + m[2]));
  take(/\bas ?(?:and|&|\/|-|\+) ?a[ -]?levels?\b/g, () => { add('Level', 'AS'); add('Level', 'A Level'); });
  take(/\bas[ -]levels?\b/g, () => add('Level', 'AS')); take(/\ba[ -]?levels?\b/g, () => add('Level', 'A Level'));
  take(/\bo[ -]?levels?\b/g, () => add('Level', 'O Level')); take(/\b(igcse|psac|nce)\b/g, m => add('Level', m[1].toUpperCase()));
  take(/\(?\b(main|sub)\b\)?/g, m => add('Level', m[1][0].toUpperCase() + m[1].slice(1)));
  take(/\b(a|c)([0-6])\b/g, m => add('Size', m[1].toUpperCase() + m[2]));
  take(/\b(?=[a-z-]*\d)(?=[\d-]*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*\b/g, m => { if (m[0].replace(/\W/g, '').length >= 4 && !/^[ps]\d+$/.test(m[0])) add('Model', m[0].toUpperCase()); });
  take(/\b\d{4}\b/g, m => add('Code', m[0]));
  for (const w of s.split(/[^a-z]+/)) if (WORD.has(w)) add(...WORD.get(w));
  return [...out].map(([key, d]) => ({ key, ...d }));
}
export const missing = (oldName, newName) => { const has = new Set(details(newName).map(d => d.key)); return details(oldName).filter(d => !has.has(d.key)); };
export const label = d => ['Edition', 'Grade'].includes(d.kind) ? (d.kind === 'Grade' ? 'Grade ' + d.value : d.value + ({ 1: 'st', 2: 'nd', 3: 'rd' }[d.value] || 'th') + ' Edition') : d.kind === 'Count' || d.kind === 'Number' ? String(d.value).replace(/\b[a-z](?!n 1)/g, c => c.toUpperCase()) : String(d.value);

// Barcodes the shop printed itself, or that are not real product numbers. Searching the web for these finds the wrong thing.
export function barcodeKind(code) {
  const b = String(code || '').replace(/\s+/g, ''); if (!b) return 'none';
  if (/^97802013[789]|^9780001[3]|^978000200/.test(b) || /^2\d{12}$/.test(b)) return 'inhouse';
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(b)) return 'inhouse';
  const d = [...b].reverse().map(Number), sum = d.slice(1).reduce((t, x, i) => t + x * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === d[0] ? 'real' : 'inhouse';
}
