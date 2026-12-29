import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dir = process.argv[2];
import {rows, projections} from './option-inventory.mjs';
// Read the actual Free registry inside the paired WordPress process. The
// source projections live outside the distributable and are read on the host.
const cli = String.raw`
$root = WP_PLUGIN_DIR . "/wpessential";
require_once $root . "/frameworks/Platform/Admin/Core/OptionContractReader.php";
$reader = new \WPEssential\Platform\Admin\Core\OptionContractReader($root);
$index = [];
foreach (["cpt","fields","columns","relations"] as $name) {
    $contract = $reader->read($name);
    if (!$contract || $reader->read($name) !== $contract) throw new RuntimeException("Registry unavailable: ".$name);
    foreach ($contract["groups"] as $group) {
        foreach ($group["options"] as $option) {
            $index[$name][$option["id"]] = [$option["tier"],$option["control"]];
        }
    }
}
echo "WPE_REGISTRY_START".base64_encode(wp_json_encode($index))."WPE_REGISTRY_END";
`;
const response = execFileSync('npx',['--yes','@wordpress/env@12.1.0','run','cli','wp','eval',`eval(base64_decode("${Buffer.from(cli).toString('base64')}"));`],{encoding:'utf8',maxBuffer:4194304});
const capture = response.match(/WPE_REGISTRY_START([A-Za-z0-9+/=]+)WPE_REGISTRY_END/);
assert.ok(capture,'No WordPress option registry response');
const registry = JSON.parse(Buffer.from(capture[1],'base64').toString());
const registryTotals = { registered:0, nonAtomic:0 };
for (const row of rows) {
  const surface = row.id.split('.')[0];
  const item = projections.get(row.id);
  assert.ok(item,'Projection missing: '+row.id);
  row.kind = item.disposition;
  row.runtime = item.atomic_ids.map(id => {
    const descriptor = registry[surface][id];
    assert.ok(descriptor && descriptor[0] && descriptor[1], 'Missing registered control: '+id);
    return {id,tier:descriptor[0],control:descriptor[1]};
  });
  if (!row.runtime.length) {
    assert.ok(!registry[surface][row.id], 'Unexpected direct control: '+row.id);
    registryTotals.nonAtomic++;
  } else registryTotals.registered++;
}
assert.deepEqual(registryTotals,{registered:613,nonAtomic:37});
console.log('WORDPRESS_REGISTRY',JSON.stringify(registryTotals));
const controls = {};
for (const file of readdirSync(dir).filter(name => name.endsWith('.json') && name!=='results.json')) {
  controls[file.slice(0,-5)] = JSON.parse(readFileSync(join(dir,file),'utf8'));
}
const alias = {
  'cpt.rest.controller':'rest_controller', 'cpt.rest.autosave_controller':'rest_autosave_controller',
  'cpt.rest.revisions_controller':'rest_revisions_controller', 'cpt.rest.late_route_registration':'late_route_registration',
  'cpt.editor.template_lock':'template_lock','cpt.urls.rewrite_slug':'rewrite_slug','cpt.urls.rewrite_enabled':'rewrite_enabled',
};
import { reconcile } from './option-review.mjs';
for (const row of rows) {
  const module = row.id.split('.')[0];
  const hint = alias[row.id] ?? (/^[a-z_]+$/.test(row.notes) ? row.notes : null);
  const matches = [];
  for (const [surface,keys] of Object.entries(controls)) {
    if (surface !== module && !(module==='fields' && surface.startsWith('fields-'))) continue;
    for (const key of keys) {
      if (key===row.id || (hint && (key===hint || key==='wpessential-fields-0-'+hint || key==='wpessential-cpt-opt-'+hint))) matches.push([surface,key]);
    }
  }
  if (controls['field-instructions']?.includes(row.id)) matches.push(['fields', 'reopened description']);
  if (controls['columns-verified']?.includes(row.id)) matches.push(['columns',row.id]);
  if (controls['provider-roundtrip']?.includes(row.id)) matches.push(['imported settings','saved and reopened']);
  const preview = controls['provider-previews']?.some(p=>row.id==='fields.compat_'+p+'_import');
  if (controls['provider-roundtrip']?.length===5 && ['validation_min_length','validation_max_length','validation_min','validation_max','choices_static'].includes(row.id.replace('fields.behavior.',''))) matches.push(['imported settings','advanced provider assertions']);
  row.browser = controls['browser-results']?.[row.id];
  if (row.browser) assert.deepEqual(row.browser.checks,row.runtime,'UI and runtime disagree on '+row.id);
  row.evidence = matches;
  row.persistence = matches.length ? 'saved-and-reloaded' : preview ? 'preview-only' : 'unverified';

}
assert.deepEqual(controls['field-instructions'], ['fields.field.instructions']);
assert.ok(controls['columns-verified'].includes('columns.text.truncate'));
const restoredControlKeys = Object.fromEntries(Object.entries(controls).filter(([key]) =>
  ['cpt','columns','relations'].includes(key) || /^fields-/.test(key)));
const {totals, review} = reconcile(rows);
console.log('OPTION_REVIEW',JSON.stringify(review));
writeFileSync(join(dir,'results.json'),JSON.stringify({registryTotals,totals,review,restoredControlKeys,rows},null,2));
assert.equal(Object.keys(controls['browser-results']??{}).length,650);
console.log('OPTION_EVIDENCE',JSON.stringify(totals));
console.log('MATCHED_IDS',rows.filter(x=>x.persistence!=='unverified').map(x=>x.id).join(','));
for (const key of ['relations','columns','columns-verified','cpt','provider-previews','provider-roundtrip','fields-text']) assert.ok(controls[key]?.length, 'Missing runtime capture '+key);
assert.equal(Object.keys(controls).filter(key=>key.startsWith('fields-')).length,18);
