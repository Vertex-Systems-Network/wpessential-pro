import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const inventory = readFileSync(new URL('../../docs/ADMIN-OPTION-RECHECK.md', import.meta.url),'utf8');
export const rows = inventory.split('\n').filter(line => /^\| (fields|columns|relations)\./.test(line)).map(line => {
  const [,id,kind,canonical,notes] = line.split('|').map(text => text.trim());
  return {id,kind,canonical,notes};
});
for (const id of ["cpt.compat.import_cpt_ui","cpt.editor.template_lock","cpt.expert.meta_box_callback","cpt.rest.controller","cpt.rest.autosave_controller","cpt.rest.revisions_controller","cpt.rest.late_route_registration","cpt.soft.labels_autogenerate","cpt.soft.effective_args_preview","cpt.soft.url_preview","cpt.supports.custom_fields","cpt.supports.page_attributes","cpt.supports.post_formats","cpt.supports.feature_args","cpt.urls.rewrite_enabled","cpt.urls.rewrite_slug"]) rows.push({id,kind:'CPT',canonical:id,notes:'Free expert editor'});
assert.equal(rows.length,650);
assert.equal(new Set(rows.map(row=>row.id)).size,650);

export const projections = new Map();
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
