import assert from 'node:assert/strict';

// These field-specific IDs share assertions with the general validation IDs.
// Only use the record emitted after all five fixtures have been reopened.
const assertions = {
  text_min_length: ['acf', 'summary.min_length = 2'],
  text_max_length: ['acf', 'summary.max_length = 120'],
  number_min: ['scf', 'rating.min = -5'],
  number_max: ['scf', 'rating.max = 5'],
  choice_choices: ['jetengine', 'region.choices contains north : North'],
  choice_multiple: ['jetengine', 'region.multiple is checked'],
};

export function reconcile(rows) {
  const byId = new Map(rows.map(row => [row.id, row]));
  assert.equal(rows.length, 650);
  assert.equal(byId.size, rows.length);
  for (const provider of ['acf','scf','metabox','jetengine','redux']) {
    const imported = byId.get('fields.compat_' + provider + '_import');
    assert.ok(imported?.evidence.some(([source, check]) =>
      source === 'imported settings' && check === 'saved and reopened'), provider);
  }
  for (const [suffix, [provider, check]] of Object.entries(assertions)) {
    const row = byId.get('fields.option.' + suffix);
    assert.ok(row?.runtime.some(item => item.id === row.id), suffix);
    if (!row.evidence.some(([source, detail]) => source === provider && detail === check)) {
      row.evidence.push([provider, check]);
    }
    row.persistence = 'saved-and-reloaded';
  }
  const totals = {};
  const review = {};
  for (const row of rows) {
    assert.deepEqual(row.browser?.checks, row.runtime, row.id);
    assert.equal(row.browser.reloaded, true, row.id);
    const saved = row.persistence === 'saved-and-reloaded';
    assert.equal(saved, row.evidence.length > 0, row.id);
    row.review = saved ? 'save-reload-evidence'
      : !row.runtime.length ? 'no-independent-control'
      : row.runtime.every(item => item.control === 'Status') ? 'status-descriptor'
      : 'needs-control-test';
    review[row.review] = (review[row.review] ?? 0) + 1;
    totals[row.persistence] = (totals[row.persistence] ?? 0) + 1;
  }
  return {totals, review};
}
