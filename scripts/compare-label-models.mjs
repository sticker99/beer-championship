// Compares label-reading models on your own bottle photos. Each run spends a
// little AI Gateway credit (one request per photo per model).
//
//   node --env-file=.env.local scripts/compare-label-models.mjs <photo-folder> [model ...]
//
// Photos must be .jpg files. To score the results, add expected.json to the
// folder: { "bottle1.jpg": { "name": "...", "brewery": "...", "type": "..." } }
// A field that isn't printed on the label should be "" there.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { gateway } from 'ai';
import { readLabel } from '../lib/labelReader.ts';

const [folder, ...chosen] = process.argv.slice(2);
if (!folder) {
  console.error('Usage: node --env-file=.env.local scripts/compare-label-models.mjs <photo-folder> [model ...]');
  process.exit(1);
}
const models = chosen.length ? chosen : ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'google/gemini-3.8-flash'];
const FIELDS = ['name', 'brewery', 'type'];

const photos = (await readdir(folder)).filter(file => /\.jpe?g$/i.test(file)).sort();
if (!photos.length) {
  console.error(`No .jpg photos found in ${folder}`);
  process.exit(1);
}
const expected = await readFile(path.join(folder, 'expected.json'), 'utf8').then(JSON.parse, error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});

const normalise = value => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const generations = [];
const totals = Object.fromEntries(models.map(model => [model, { correct: 0, scored: 0, madeUp: 0, failed: 0, ms: 0, ok: 0 }]));

for (const photo of photos) {
  const bytes = new Uint8Array(await readFile(path.join(folder, photo)));
  console.log(`\n${photo} (${Math.round(bytes.length / 1024)} KB)`);
  for (const model of models) {
    const total = totals[model];
    const started = Date.now();
    try {
      const { details, result } = await readLabel(bytes, model);
      total.ms += Date.now() - started;
      total.ok += 1;
      const id = result.providerMetadata?.gateway?.generationId;
      if (id) generations.push({ model, id });
      console.log(`  ${model}: ${JSON.stringify(details)}`);
      for (const field of expected?.[photo] ? FIELDS : []) {
        const want = expected[photo][field] ?? '';
        total.scored += 1;
        if (normalise(details[field]) === normalise(want)) total.correct += 1;
        else if (!want && details[field]) total.madeUp += 1;
      }
    } catch (error) {
      total.failed += 1;
      console.log(`  ${model}: FAILED ${error.message}`);
    }
  }
}

// Cost records can take a few seconds to appear.
await new Promise(resolve => setTimeout(resolve, 5000));
const cost = {};
for (const { model, id } of generations) {
  try {
    const info = await gateway.getGenerationInfo({ id });
    cost[model] ??= { usd: 0, count: 0 };
    cost[model].usd += info.totalCost;
    cost[model].count += 1;
  } catch {
    // reported below as incomplete
  }
}

console.log('\nSummary');
console.table(models.map(model => {
  const t = totals[model];
  const c = cost[model];
  return {
    model,
    'exact fields': t.scored ? `${t.correct}/${t.scored}` : 'no expected.json',
    'filled when blank expected': t.scored ? t.madeUp : '-',
    failed: t.failed,
    'avg seconds': t.ok ? (t.ms / t.ok / 1000).toFixed(1) : '-',
    'cost USD': c ? `${c.usd.toFixed(5)} (${c.count}/${t.ok} priced)` : 'unavailable',
  };
}));
console.log('Exact matching ignores case and punctuation. Read the outputs above for near misses.');
