import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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
  const preview = controls['provider-previews']?.some(p=>row.id==='fields.compat_'+p+'_import');
  row.evidence = matches;
  row.outcome = matches.length ? 'saved-and-reloaded' : preview ? 'preview-only' : 'unverified';
  totals[row.outcome]=(totals[row.outcome]??0)+1;
}
writeFileSync(join(dir,'results.json'),JSON.stringify({totals,rows},null,2));
console.log('OPTION_EVIDENCE',JSON.stringify(totals));
console.log('MATCHED_IDS',rows.filter(x=>x.outcome!=='unverified').map(x=>x.id).join(','));
for (const key of ['relations','columns','columns-verified','cpt','provider-previews','fields-text']) assert.ok(controls[key]?.length, 'Missing runtime capture '+key);
assert.equal(Object.keys(controls).filter(key=>key.startsWith('fields-')).length,18);
