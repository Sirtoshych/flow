// Выгрузка карточек матчей команды с scores.frisbee.pl в result_<команда>.json, как они записаны на сайте.
// Данные для сайта из этого файла собирает stats.ts.
//
//   node src/data/scrape.ts --limit 5     проба на 5 последних матчах, ничего не сохраняет
//   node src/data/scrape.ts               все матчи Flow (Team=3532)
//   node src/data/scrape.ts --team 1234   другая команда
//
// Запросы идут строго по одному с паузой. Страницы матчей скачиваются один раз и лежат в pages_<команда>:
// прерванный запуск можно просто повторить, он продолжит с места остановки.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

export interface MatchRecord {
  id: number;
  date: string | null;
  event: string;
  stage: string;
  opponent: string;
  score_us: number;
  score_them: number;
  result: 'win' | 'loss' | 'draw';
  protocol: 'full' | 'partial' | 'none';
  url: string;
  players: { name: string; jersey: string | null; assists: number; goals: number; total: number }[];
  goals: { assist: string | null; scorer: string | null; callahan: boolean; score_us: number; score_them: number; time_sec: number | null }[];
}

export interface ResultFile {
  team: string;
  team_id: number;
  matches: MatchRecord[];
}

const PAUSE_MS = 2000; // меньше не ставьте
const BASE = 'https://scores.frisbee.pl/';
const USER_AGENT = 'one-time-match-history-export/1.0';
const HERE = import.meta.dirname;

type Side = 'home' | 'guest';

interface Cell {
  text: string;
  linkText: string;
  links: string[];
  cls: string[];
}

interface Page {
  h1: string;
  paragraphs: string[];
  rows: Cell[][];
}

interface MatchRef {
  id: number;
  side: Side;
  opponent: string;
  us: number;
  them: number;
  event: string;
  stage: string;
}

interface Player {
  name: string;
  jersey: string | null;
  assists: number;
  goals: number;
}

interface Goal {
  us: number;
  them: number;
  assist: string;
  scorer: string;
  callahan: boolean;
  time: number | null;
}

const TOKEN = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w-]*)([^>]*)>|([^<]+)/gi;
const ATTRIBUTE = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
// HTML4 Latin-1 entities, U+00A0..U+00FF in order: the site escapes ó as &oacute; but leaves ł, ś, ż raw.
const LATIN1 =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest ' +
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
  'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml';
const ENTITIES = new Map<string, string>([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['ndash', '–'],
  ['mdash', '—'],
  ['hellip', '…'],
  ['bdquo', '„'],
  ['rdquo', '”'],
  ...LATIN1.split(' ').map((name, i): [string, string] => [name, String.fromCharCode(0xa0 + i)]),
]);
const SCORE = /^(\d+) - (\d+)$/;

let requests = 0;
let lastRequestAt = -Infinity;

function die(message: string): never {
  console.error(message);
  process.exit(1);
}

function decode(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, code: string) => {
    if (!code.startsWith('#')) return ENTITIES.get(code) ?? entity;
    return String.fromCodePoint(code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
  });
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function attributes(source: string): Map<string, string> {
  return new Map([...source.matchAll(ATTRIBUTE)].map((m): [string, string] => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4] ?? '')]));
}

function parsePage(html: string): Page {
  const page: Page = { h1: '', paragraphs: [], rows: [] };
  let inH1 = false;
  let inP = false;
  let inA = false;
  let row: Cell[] | null = null;
  let cell: Cell | null = null;

  const endCell = (): void => {
    if (cell !== null && row !== null) row.push({ ...cell, text: squash(cell.text), linkText: squash(cell.linkText) });
    cell = null;
  };
  const endRow = (): void => {
    endCell();
    if (row !== null && row.length > 0) page.rows.push(row);
    row = null;
  };

  for (const [, , slash, rawTag, rawAttributes, rawText] of html.matchAll(TOKEN)) {
    if (rawText) {
      const text = decode(rawText);
      if (inH1) page.h1 += text;
      if (inP) page.paragraphs[page.paragraphs.length - 1] += text;
      if (cell !== null) {
        cell.text += text;
        if (inA) cell.linkText += text;
      }
      continue;
    }
    if (!rawTag) continue;
    const tag = rawTag.toLowerCase();
    if (slash) {
      if (tag === 'h1') inH1 = false;
      else if (tag === 'p') inP = false;
      else if (tag === 'a') inA = false;
      else if (tag === 'td' || tag === 'th') endCell();
      else if (tag === 'tr' || tag === 'table') endRow();
      continue;
    }
    if (tag === 'h1') {
      inH1 = true;
    } else if (tag === 'p') {
      inP = true;
      page.paragraphs.push('');
    } else if (tag === 'tr') {
      endRow();
      row = [];
    } else if (tag === 'td' || tag === 'th') {
      endCell();
      cell = { text: '', linkText: '', links: [], cls: attributes(rawAttributes).get('class')?.match(/\S+/g) ?? [] };
    } else if (tag === 'a' && cell !== null) {
      inA = true;
      cell.links.push(attributes(rawAttributes).get('href') ?? '');
    }
  }
  endRow();
  return page;
}

async function getPage(query: string, path: string, fresh = false): Promise<string> {
  if (!fresh && existsSync(path)) return readFileSync(path, 'utf8');
  await sleep(Math.max(0, lastRequestAt + PAUSE_MS - performance.now()));
  let html: string;
  try {
    const response = await fetch(BASE + query, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60_000) });
    if (!response.ok) die(`\nСайт ответил ошибкой ${response.status}, останавливаюсь. Подождите и запустите скрипт снова: скачанное сохранено.`);
    html = await response.text();
  } catch (error) {
    const reason = error instanceof Error ? String(error.cause ?? error.message) : String(error);
    die(`\nНет связи с сайтом (${reason}). Скачанное сохранено, запустите скрипт ещё раз позже.`);
  } finally {
    lastRequestAt = performance.now();
  }
  requests++;
  if (!html.includes('<h1')) die(`\nСтранная страница вместо ${query}, останавливаюсь.`);
  writeFileSync(path, html);
  return html;
}

function parseHistory(html: string): { team: string; matches: MatchRef[] } {
  const page = parsePage(html);
  const team = squash(page.h1).replace(/\s*\([^()]*\)\s*$/, '');
  const matches: MatchRef[] = [];
  for (const row of page.rows) {
    if (row.length !== 3) continue;
    const game = row[1].links.join(' ').match(/view=gameplay&Game=(\d+)/);
    const score = row[1].text.match(SCORE);
    if (!game || !score) continue;
    const names = row[0].text;
    const home = names.startsWith(`${team} - `);
    if (!home && !names.endsWith(` - ${team}`)) {
      console.log('Пропускаю непонятную строку:', names);
      continue;
    }
    const a = Number(score[1]);
    const b = Number(score[2]);
    const [event, ...stage] = row[2].text.split(': ');
    matches.push({
      id: Number(game[1]),
      side: home ? 'home' : 'guest',
      opponent: home ? names.slice(team.length + 3) : names.slice(0, -team.length - 3),
      us: home ? a : b,
      them: home ? b : a,
      event,
      stage: stage.join(': '),
    });
  }
  return { team, matches };
}

function nameOf(text: string): string {
  return text.replace(/^#\S+\s+/, '').trim();
}

function seconds(text: string): number | null {
  const m = text.match(/^(\d+)[.:](\d\d)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function isCount(text: string): boolean {
  return /^\d+$/.test(text);
}

function parseGame(html: string, side: Side): { date: string | null; roster: Player[]; goals: Goal[] } {
  const page = parsePage(html);
  const d = page.paragraphs.join('\n').match(/(\d\d)\.(\d\d)\.(\d{4})/);
  const roster: Player[] = [];
  const goals: Goal[] = [];
  let block: 'roster' | 'goals' | null = null;
  for (const row of page.rows) {
    const first = row[0];
    if (first.text === '#' && row.length === 5) {
      block = first.cls.includes(side) ? 'roster' : null;
      continue;
    }
    if (first.text === 'Wynik' && row.length > 2 && row[1].text === 'Asysta') {
      block = 'goals';
      continue;
    }
    if (block === 'roster' && row.length === 5 && isCount(row[2].text) && isCount(row[3].text)) {
      roster.push({ name: nameOf(row[1].linkText || row[1].text), jersey: row[0].text || null, assists: Number(row[2].text), goals: Number(row[3].text) });
    } else if (block === 'goals' && row.length >= 3 && first.cls.includes(side)) {
      const score = first.text.match(SCORE);
      if (!score) continue;
      const a = Number(score[1]);
      const b = Number(score[2]);
      const callahan = row[1].cls.includes('callahan');
      goals.push({
        us: side === 'home' ? a : b,
        them: side === 'home' ? b : a,
        assist: callahan ? '' : nameOf(row[1].text),
        scorer: nameOf(row[2].text),
        callahan,
        time: row.length > 3 ? seconds(row[3].text) : null,
      });
    }
  }
  return { date: d ? `${d[3]}-${d[2]}-${d[1]}` : null, roster, goals };
}

function tally(names: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) if (name !== '') counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

function fromRoster(roster: Player[], stat: 'assists' | 'goals'): Map<string, number> {
  return new Map(roster.filter(p => p[stat] > 0).map((p): [string, number] => [p.name, p[stat]]));
}

function sameCounts(a: Map<string, number>, b: Map<string, number>): boolean {
  return a.size === b.size && [...a].every(([name, n]) => b.get(name) === n);
}

const { values } = parseArgs({ options: { team: { type: 'string', default: '3532' }, limit: { type: 'string' } } });
if (!isCount(values.team) || (values.limit !== undefined && !isCount(values.limit))) die('--team и --limit должны быть целыми числами');
const teamId = Number(values.team);
const pagesDir = join(HERE, `pages_${teamId}`);
const outFile = join(HERE, `result_${teamId}.json`);
mkdirSync(pagesDir, { recursive: true });

const gameQuery = (id: number): string => `?view=gameplay&Game=${id}`;
const gamePath = (id: number): string => join(pagesDir, `game_${id}.html`);

const history = parseHistory(await getPage(`?view=teamcard&Team=${teamId}`, join(pagesDir, 'team.html'), true));
if (history.matches.length === 0) die('Матчи не найдены: возможно, изменилась разметка страницы.');
const matches = values.limit === undefined ? history.matches : history.matches.slice(0, Number(values.limit));
const todo = matches.filter(m => !existsSync(gamePath(m.id))).length;
console.log(
  todo > 0
    ? `${history.team}: матчей ${matches.length}, скачать осталось ${todo}, это примерно ${Math.max(1, Math.round((todo * (PAUSE_MS + 500)) / 60_000))} мин.`
    : `${history.team}: матчей ${matches.length}, всё уже скачано.`,
);

const records: MatchRecord[] = [];
const problems: string[] = [];
for (const [i, m] of matches.entries()) {
  const html = await getPage(gameQuery(m.id), gamePath(m.id));
  process.stdout.write(`${i + 1}/${matches.length}`);
  const { date, roster, goals } = parseGame(html, m.side);
  const url = BASE + gameQuery(m.id);

  if (goals.length > 0 && roster.length > 0) {
    const assistsMatch = sameCounts(fromRoster(roster, 'assists'), tally(goals.map(g => g.assist)));
    const goalsMatch = sameCounts(fromRoster(roster, 'goals'), tally(goals.map(g => g.scorer)));
    if (!assistsMatch || !goalsMatch) problems.push(url);
  }

  const full = goals.length === m.us && goals.every(g => g.scorer !== '' && (g.assist !== '' || g.callahan));
  records.push({
    id: m.id,
    date,
    event: m.event,
    stage: m.stage,
    opponent: m.opponent,
    score_us: m.us,
    score_them: m.them,
    result: m.us > m.them ? 'win' : m.us < m.them ? 'loss' : 'draw',
    protocol: full && (goals.length > 0 || roster.length > 0) ? 'full' : goals.length > 0 ? 'partial' : 'none',
    url,
    players: roster.map(p => ({ ...p, total: p.assists + p.goals })),
    goals: goals.map(g => ({ assist: g.assist || null, scorer: g.scorer || null, callahan: g.callahan, score_us: g.us, score_them: g.them, time_sec: g.time })),
  });
}
process.stdout.write('\n');

const protocols = tally(records.map(r => r.protocol));
console.log(`Запросов к сайту: ${requests}`);
console.log(`Протоколы: полный: ${protocols.get('full') ?? 0}, неполный: ${protocols.get('partial') ?? 0}, нет: ${protocols.get('none') ?? 0}`);
console.log(`Голов ${records.reduce((sum, r) => sum + r.goals.length, 0)} из ${records.reduce((sum, r) => sum + r.score_us, 0)} по счёту матчей`);
if (problems.length > 0) {
  console.log(`Таблица игроков не сошлась со списком голов в ${problems.length} матчах:`);
  console.log(problems.map(u => `  ${u}`).join('\n'));
}
if (values.limit === undefined) {
  const result: ResultFile = { team: history.team, team_id: teamId, matches: records };
  writeFileSync(outFile, JSON.stringify(result, null, 2));
  console.log(`Готово: ${outFile}. Теперь пересчитайте данные сайта: node src/data/stats.ts`);
}
