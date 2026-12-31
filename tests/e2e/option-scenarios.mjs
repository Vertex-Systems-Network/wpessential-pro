import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { rows, projections } from './option-inventory.mjs';

const manifest = JSON.parse(readFileSync(new URL('./option-scenarios.json', import.meta.url), 'utf8'));
const passed = JSON.parse(execFileSync('php', [new URL('./option-scenarios.php', import.meta.url).pathname, process.argv[2]], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
const ids = new Set(rows.map(row => row.id));
for (const id of Object.keys(manifest)) assert.ok(ids.has(id), 'Unknown source ID ' + id);
const result = rows.map(row => {
  const scenarios = (manifest[row.id] || []).map(scenario => {
    const assertions = scenario.tests.map(test => {
      const method = scenario.test_class + '::' + test;
      assert.ok(passed[method] > 0, 'Missing successful assertion evidence: ' + method);
      return { method, assertions: passed[method] };
    });
    return {scope: scenario.scope, detail: scenario.detail, assertions};
  });
  return { id: row.id, category: row.kind, projection: projections.get(row.id) ?? null,
    status: scenarios.length ? 'scenario-evidence' : 'no-unit-scenario-evidence',
    scenarios };
});
assert.equal(result.length, 650);
writeFileSync(process.argv[3], JSON.stringify({ rows: result, unitScenarios: result.filter(row => row.scenarios.length).length }, null, 2));
console.log('OPTION_SCENARIOS', result.filter(row => row.scenarios.length).length, '/', result.length);
