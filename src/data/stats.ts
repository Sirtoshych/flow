// Данные для сайта (игроки, соперники, сетка пасов) из result_<команда>.json, который пишет scrape.ts.
// К сайту не обращается, его можно перезапускать сколько угодно, например после правки списков ниже.
//
//   node src/data/stats.ts               Flow (Team=3532)
//   node src/data/stats.ts --team 1234   другая команда
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import type { Edge, Series, SourceData } from '../data.js';
import type { MatchRecord, ResultFile } from './scrape.js';

const HERE = import.meta.dirname;

const SERIES_BY_EVENT: [RegExp, Series][] = [
  [/^Halowe Mistrzostwa Polski/, 'hmp'],
  [/Plażowe Mistrzostwa Polski|Beach Ultimate/, 'beachcup'],
  [/^Mistrzostwa Polski Mixed/, 'mpm'],
  [/^Puchar Polski Mixed/, 'ppm'],
  [/^WLU/, 'wlu'],
  [/^Południowa Liga Ultimate/, 'plu'],
  [/^Poligon/, 'poligon'],
];

// один и тот же игрок, по-разному записанный в протоколах
const PLAYER_ALIASES = new Map([
  ['Sergey Anufriev', 'Sergii Anufriiev'],
  ['Gabiera Pisarczuk', 'Gabriela Pisarczuk'],
]);

// составы и шуточные названия одного клуба
const OPPONENT_ALIASES: [RegExp, string][] = [
  [/Zły|ZŁY|^AKS |^Warsaw (Tems|Emts)$/, 'Warsaw Mets'],
  [/^4hands /, '4hands'],
  [/^RJP /, 'RJP'],
  [/^Sky This /, 'Sky This'],
  [/^Ultimatum /, 'Ultimatum'],
  [/^Frisbnik /, 'Frisbnik'],
  [/^Krysiaki /, 'Krysiaki'],
  [/KrakUF$/, 'KrakUF'],
  [/^Dogoń Pyton$/, 'Pogoń Pyton'],
  [/^Uwaga Albatros$/, 'Albatros'],
  [/^Savage$/, 'Savage Ultimate'],
];

type SourcePlayer = SourceData['players'][number];
type SourceOpponent = SourceData['opponents'][number];

function die(message: string): never {
  console.error(message);
  process.exit(1);
}

function getOrAdd<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  const existing = map.get(key);
  if (existing !== undefined) return existing;
  const value = create();
  map.set(key, value);
  return value;
}

const playerName = (name: string): string => PLAYER_ALIASES.get(name) ?? name;
const opponentName = (name: string): string => OPPONENT_ALIASES.find(([pattern]) => pattern.test(name))?.[1] ?? name;
const seriesOf = (event: string): Series | undefined => SERIES_BY_EVENT.find(([pattern]) => pattern.test(event))?.[1];
// a league season like "WLU* 2017/18" belongs to the year it starts in
const seasonOf = (match: MatchRecord): string | undefined => match.event.match(/\d{4}/)?.[0] ?? match.date?.slice(0, 4);

const { values } = parseArgs({ options: { team: { type: 'string', default: '3532' } } });
if (!/^\d+$/.test(values.team)) die('--team должен быть целым числом');
const input = join(HERE, `result_${values.team}.json`);
const output = join(HERE, `stats_${values.team}.json`);
if (!existsSync(input)) die(`Нет ${input}: сначала скачайте матчи, node src/data/scrape.ts --team ${values.team}`);
const result: ResultFile = JSON.parse(readFileSync(input, 'utf8'));

const players = new Map<string, SourcePlayer>();
const opponents = new Map<string, SourceOpponent>();
const network = new Map<Series, Map<string, Edge>>();
const skipped = new Set<string>();
const newestFirst = result.matches.toSorted((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

for (const match of newestFirst) {
  const series = seriesOf(match.event);
  const season = seasonOf(match);
  if (series === undefined || season === undefined) {
    skipped.add(match.event);
    continue;
  }

  const team = opponentName(match.opponent);
  const opponent = getOrAdd(opponents, team, (): SourceOpponent => ({ name: team, series: {} }));
  const matchup = (opponent.series[series] ??= { games: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 });
  matchup.games++;
  if (match.result === 'win') matchup.wins++;
  if (match.result === 'loss') matchup.losses++;
  matchup.pointsFor += match.score_us;
  matchup.pointsAgainst += match.score_them;

  for (const row of match.players) {
    const name = playerName(row.name);
    const player = getOrAdd(players, name, (): SourcePlayer => ({ name, jersey: null, seasons: {} }));
    player.jersey ??= row.jersey;
    const totals = ((player.seasons[series] ??= {})[season] ??= { games: 0, assists: 0, goals: 0 });
    totals.games++;
    totals.assists += row.assists;
    totals.goals += row.goals;
  }

  const edges = getOrAdd(network, series, () => new Map<string, Edge>());
  for (const goal of match.goals) {
    if (goal.assist === null || goal.scorer === null) continue;
    const from = playerName(goal.assist);
    const to = playerName(goal.scorer);
    getOrAdd(edges, `${from}|${to}`, () => ({ from, to, count: 0 })).count++;
  }
}

const data: SourceData = {
  source: 'scores.frisbee.pl',
  generatedAt: new Date().toISOString().slice(0, 10),
  players: [...players.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl')),
  opponents: [...opponents.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl')),
  network: Object.fromEntries([...network].map(([series, edges]) => [series, [...edges.values()].sort((a, b) => b.count - a.count)])),
};
writeFileSync(output, JSON.stringify(data, null, 2));

console.log(`Матчей: ${result.matches.length}, игроков: ${data.players.length}, соперников: ${data.opponents.length}`);
if (skipped.size > 0) console.log(`Пропущены турниры без серии или года (добавьте в SERIES_BY_EVENT): ${[...skipped].join(', ')}`);
console.log(`Готово: ${output}`);
