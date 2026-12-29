import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dir = process.argv[2];
const inventory = readFileSync(new URL('../../docs/ADMIN-OPTION-RECHECK.md', import.meta.url),'utf8');
const rows = inventory.split('\n').filter(line => /^\| (fields|columns|relations)\./.test(line)).map(line => {
  const [,id,kind,canonical,notes] = line.split('|').map(text => text.trim());
  return {id,kind,canonical,notes};
});
for (const id of ["cpt.compat.import_cpt_ui","cpt.editor.template_lock","cpt.expert.meta_box_callback","cpt.rest.controller","cpt.rest.autosave_controller","cpt.rest.revisions_controller","cpt.rest.late_route_registration","cpt.soft.labels_autogenerate","cpt.soft.effective_args_preview","cpt.soft.url_preview","cpt.supports.custom_fields","cpt.supports.page_attributes","cpt.supports.post_formats","cpt.supports.feature_args","cpt.urls.rewrite_enabled","cpt.urls.rewrite_slug"]) rows.push({id,kind:'CPT',canonical:id,notes:'Free expert editor'});
assert.equal(rows.length,650);
assert.equal(new Set(rows.map(row=>row.id)).size,650);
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
const projections = new Map();
const read = file => JSON.parse(readFileSync(join(process.env.WPE_FREE_ROOT,file),'utf8'));
for (const name of ['cpt','fields','columns','relations']) {
  const projection = read('config/product/option-contracts/'+name+'.json').source_projection;
  const entries = projection.entries ?? projection.entry_files.flatMap(file => {
    assert.match(file,/^config\/product\/option-contract-projections\/[a-z-]+\/[a-z0-9-]+\.json$/);
    const part = read(file);
    return Array.isArray(part) ? part : part.entries;
  });
  for (const item of entries) projections.set(item.source_id,item);
}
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
const totals = {};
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
  if (controls['columns-verified']?.includes(row.id)) matches.push(['columns',row.id]);
  if (controls['provider-roundtrip']?.includes(row.id)) matches.push(['imported settings','saved and reopened']);
  const preview = controls['provider-previews']?.some(p=>row.id==='fields.compat_'+p+'_import');
  row.evidence = matches;
  row.outcome = matches.length ? 'saved-and-reloaded' : preview ? 'preview-only' : 'unverified';
  totals[row.outcome]=(totals[row.outcome]??0)+1;
}
writeFileSync(join(dir,'results.json'),JSON.stringify({registryTotals,totals,rows},null,2));
console.log('OPTION_EVIDENCE',JSON.stringify(totals));
console.log('MATCHED_IDS',rows.filter(x=>x.outcome!=='unverified').map(x=>x.id).join(','));
for (const key of ['relations','columns','columns-verified','cpt','provider-previews','provider-roundtrip','fields-text']) assert.ok(controls[key]?.length, 'Missing runtime capture '+key);
assert.equal(Object.keys(controls).filter(key=>key.startsWith('fields-')).length,18);
