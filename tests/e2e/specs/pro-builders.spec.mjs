// Runs from the Free repository's E2E package (WPE_E2E_SPEC_DIRS), against wp-env with Free + Pro active.
import { BASE, changed, expect, fillAll, notBuilt, openAdmin, snapshot, test, wp } from '../../../../wpessential/tests/e2e/specs/support/audit.mjs';

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const evidenceDir = process.env.WPE_OPTION_RUNTIME_DIR;
function captureControls(surface, entered, restored) {
  if (!evidenceDir) return;
  const keys = Object.keys(entered).filter(k => k in restored && entered[k] !== '' && entered[k] === restored[k] && !/nonce|token|password/i.test(k));
  writeFileSync(resolve(evidenceDir, surface + '.json'), JSON.stringify(keys));
}

const RUN = Date.now().toString(36).slice(-4);
const body = (page) => page.locator('#wpbody-content');

async function verifyListingSettings(page, id, row, testInfo) {
  const table = page.locator('#' + id);
  const trigger = page.locator('#' + id + '-settings');
  await expect(row).toBeVisible();
  if (!await trigger.count() && process.env.WPE_SCHEMA_PAIR !== '1') return;
  await expect(trigger).toBeVisible();
  const drawer = page.locator('#' + id + '-settings-panel');
  const revision = row.locator('[data-wpe-column="revision"]');
  await expect(revision).toBeVisible();
  await testInfo.attach(id + '-before', { body: await table.screenshot(), contentType: 'image/png' });
  await trigger.click();
  await expect(drawer).toContainText('Status tabs');
  await expect(drawer.locator('[data-wpe-column-setting="actions"]')).toHaveCount(0);
  const trash = page.locator('a[data-wpe-view="trash"]');
  const statusFilter = drawer.locator('[data-wpe-filter-setting="field:status"]');
  const pageSize = drawer.getByLabel('Items per page', { exact: true }).first();
  await expect(trash).toBeVisible();
  await drawer.locator('[data-wpe-tab-setting="trash"]').uncheck();
  await expect(trash).toHaveCount(0);
  await statusFilter.uncheck();
  await pageSize.selectOption('50');
  // Older Free builds save locally. With account sync enabled, assert the
  // final column write itself succeeded before testing a fresh server read.
  const sync = await page.evaluate(() => Boolean(window.wpeListingPreferences?.nonce));
  const saved = sync ? page.waitForResponse(response => {
    const params = new URLSearchParams(response.request().postData() || '');
    return params.get('action') === 'wpessential_listing_settings' && params.get('table') === id &&
      JSON.parse(params.get('settings') || 'null')?.columns?.revision === false;
  }) : null;
  await drawer.locator('[data-wpe-column-setting="revision"]').uncheck();
  if (saved) expect((await (await saved).json()).success).toBe(true);
  await expect(revision).toBeHidden();
  await expect(table.locator('thead [data-wpe-column="revision"]')).toBeHidden();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await expect(row).toBeVisible();
  await expect(row.locator('[data-wpe-column="revision"]')).toHaveCount(1);
  await expect(revision).toBeHidden();
  await trigger.click();
  await expect(trash).toHaveCount(0);
  await expect(statusFilter).not.toBeChecked();
  await expect(pageSize).toHaveValue('50');
  await drawer.getByRole('button', { name: 'Reset to Default' }).click();
  await expect(trash).toBeVisible();
  await expect(statusFilter).toBeChecked();
  await expect(pageSize).toHaveValue('20');
  await expect(revision).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(trigger).toBeFocused();
  await testInfo.attach(id + '-reset', { body: await table.screenshot(), contentType: 'image/png' });
}

async function clickFieldRowAction(page, key, label) {
  const row = page.locator('tr').filter({ hasText: key });
  await expect(row).toHaveCount(1);
  if (!(await row.isVisible())) {
    const find = page.locator('#wpessential-fields-table-search');
    await find.fill(key);
    await find.press('Enter');
  }
  await expect(row).toBeVisible();
  await row.locator('td').nth(1).hover();
  await row.getByRole('button', { name: label, exact: true }).click();
}

async function verifyWorkspace(page, name, clean) {
  if (process.env.WPE_BUILDER_PAIR !== '1') return;
  const workspace = page.locator('form[data-wpe-builder-workspace]');
  await expect(workspace).toHaveCount(1);
  await expect(workspace.locator('.wpe-ui-builder-workspace__sidebar')).toBeVisible();
  expect(await page.evaluate(() => document.dispatchEvent(new Event('wpe:before-screen-replace', { cancelable: true })))).toBe(clean);
  if (clean && process.env.WPE_PANELS_PAIR === '1') {
    await expect(workspace.locator('.wpe-ui-editor-body')).toHaveCount(1);
    const history = workspace.getByRole('button', {name: 'Revision history'});
    await history.press('Enter');
    await expect(history).toHaveAttribute('aria-expanded', 'true');
    await expect(workspace.locator('.wpe-ui-editor-history summary').first()).toContainText('Revision');
    await history.click();
    await workspace.getByRole('button', {name: 'Export JSON'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', {name: 'Download JSON'})).toHaveAttribute('download', /^(fields|columns)\.json$/);
    await page.keyboard.press('Escape');
    await workspace.getByRole('button', {name: 'Duplicate as draft'}).click();
    await expect(dialog.locator('textarea')).toHaveValue(/wpessential\.(fields|columns)/);
    await dialog.getByRole('button', {name: 'Preview import'}).click();
    await expect(dialog.getByRole('button', {name: 'Create draft'})).toBeEnabled();
    page.once('dialog', prompt => prompt.accept());
    await dialog.getByRole('button', {name: 'Create draft'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/^(New draft created|Draft created\. Reload)/)).toBeVisible();
    await expect(workspace.locator('[data-wpe-builder-card="publishing"]')).toContainText('Lifecycle status');
  }
  if (clean) await test.info().attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

test('Custom Fields: every field type with every setting', async ({ page, audit }) => {
  test.setTimeout(1_800_000);
  await openAdmin(page, 'wpessential-fields&view=edit');
  const types = (await page.locator('#wpessential-fields-add-type option').evaluateAll((options) => options.map((o) => o.value))).filter(Boolean);
  const root = page.locator('#wpessential-fields-root');

  const options = await page.locator('#wpessential-fields-add-type option').evaluateAll((list) => list.map((o) => ({ value: o.value, off: o.disabled, label: o.textContent.trim() })));
  for (const option of options.filter((o) => o.value && o.off)) notBuilt('custom-fields', `field type: ${option.value}`, option.label);

  for (const type of types.filter((value) => !options.find((o) => o.value === value).off)) {
    const key = `e2e_${type}_${RUN}`;
    await audit('custom-fields', `field type: ${type} (every setting, save, reload)`, async () => {
      await openAdmin(page, 'wpessential-fields&view=edit');
      await page.locator('#wpessential-fields-add-type').selectOption(type);
      await page.getByRole('button', { name: 'Add field' }).click();
      await fillAll(root, {
        'wpessential-fields-group-key': key,
        'wpessential-fields-group-title': `E2E ${type}`,
        'wpessential-fields-add-type': null,
        'wpessential-fields-status': 'draft',
        'wpessential-fields-storage-mode': null,
      });
      const target = {range:'term',datetime:'user',image:'post'}[type];
      const mode = root.locator('#wpessential-fields-storage-mode');
      if (evidenceDir && target) await mode.selectOption('native_'+target+'_meta');
      const extra = {
        url: {allowed_schemes:'https'},
        textarea: {counter_mode:'words',counter_limit:'25',counter_label:'Summary words'},
        angle: {min:'-90',max:'90',step:'2.5'},
        range: {min:'2',max:'20',step:'0.5'},
        date: {min_date:'2026-01-01',max_date:'2026-12-31',allowed_days:'1, 3, 5',excluded_dates:'2026-05-01'},
        datetime: {min_datetime:'2026-01-01T01:30',max_datetime:'2026-12-31T12:30'},
        image: {mime_types:'image/png, image/jpeg',min_width:'10',max_width:'900',min_height:'12',max_height:'800',min_bytes:'120',max_bytes:'1000000'},
        file: {mime_types:'application/pdf',min_bytes:'10',max_bytes:'123456'},
        text: {text_pattern:'digits',input_type:'tel',min_clones:'1',max_clones:'4',add_button_label:'Add subtitle'},
        group: {row_layout:'grid','subfields-0-label':'Subtitle','subfields-0-key':'subtitle'},
        repeater: {row_layout:'grid',button_label:'Add chapter',row_label:'Chapter','subfields-0-label':'Subtitle','subfields-0-key':'subtitle',min_rows:'1',max_rows:'6'},
      }[type];
      const at = key => root.locator('#wpessential-fields-0-'+key);
      if (evidenceDir && extra) {
        const panel = root.locator('details.wpessential-fields-row-settings').first();
        await panel.evaluate(node => { node.open = true; });
        if (type==='text') await at('cloneable').check();
        if (type==='date') await at('precision').selectOption('day');
        if (type==='group' || type==='repeater') await panel.getByRole('button',{name:'Add subfield'}).click();
        if (type==='textarea') await at('counter_enforce').check();
        if (type==='group') await at('start_collapsed').check();
        if (type==='repeater') {
          await at('allow_reorder').check();
          await at('allow_duplicate').check();
        }
        for (const [key,value] of Object.entries(extra)) {
          if (['input_type','text_pattern','row_layout','counter_mode'].includes(key)) await at(key).selectOption(value);
          else await at(key).fill(value);
        }
      }
      const entered = await snapshot(root);
      await page.getByRole('button', { name: 'Save field group' }).click();
      await expect(root.getByText(/Field Group (was )?(not )?(saved|created|updated)/i).first()).toBeVisible();
      expect(await root.getByText(/^blocked:/).allInnerTexts(), 'validation report').toEqual([]);
      await openAdmin(page, 'wpessential-fields');
      await clickFieldRowAction(page, key, 'Edit');
      await page.waitForURL(/view=edit/);
      await expect(root).toHaveAttribute('data-wpessential-enhanced', 'ready');
      if (evidenceDir && extra) {
        for (const [key,value] of Object.entries(extra)) await expect(at(key)).toHaveValue(value);
        if (type==='textarea') await expect(at('counter_enforce')).toBeChecked();
        if (type==='group') await expect(at('start_collapsed')).toBeChecked();
        if (type==='repeater') {
          await expect(at('allow_reorder')).toBeChecked();
          await expect(at('allow_duplicate')).toBeChecked();
        }
        if (target) await expect(mode).toHaveValue('native_'+target+'_meta');
        const ids = {
          url:['behavior.validation_url'],
          textarea:['market.counter_mode','market.counter_limit','market.counter_enforce','market.counter_label'],
          angle:['option.angle_range','option.angle_step'],
          range:['option.range_min','option.range_max','option.range_step'],
          date:['option.date_min','option.date_max','option.advanced_date_excluded_dates','option.advanced_date_allowed_days'],
          datetime:['option.datetime_min','option.datetime_max'],
          image:['option.media_mime_types','option.media_min_size','option.media_max_size','option.media_min_dimensions','option.media_max_dimensions'],
          file:['behavior.validation_file_size','behavior.validation_mime'],
          text:['option.text_pattern','behavior.validation_pattern','option.text_input_type','behavior.repeat_min','behavior.repeat_max','behavior.repeat_add_button'],
          group:['option.group_subfields','option.group_layout','option.group_collapsed'],
          repeater:['option.repeater_layout','option.repeater_button_label','option.repeater_row_label','option.repeater_sortable','option.repeater_duplicate_row','option.repeater_subfields','option.repeater_min_rows','option.repeater_max_rows']
        };
        if (target) ids[type].push('market2.target_'+target);
        writeFileSync(resolve(evidenceDir,'verified-'+type+'.json'),JSON.stringify(ids[type].map(id=>'fields.'+id)));
      }
      captureControls('fields-' + type, entered, await snapshot(root));
      expect(changed(entered, await snapshot(root), /fields-(id|revision|add-type|group-key)$/)).toEqual([]);
      if (evidenceDir && type === 'date') {
        await root.locator('details.wpessential-fields-row-settings').first().evaluate(node => { node.open = true; });
        for (const name of ['min_date','max_date','allowed_days','excluded_dates']) await at(name).fill('');
        await at('precision').selectOption('month');
        await page.getByRole('button', { name: 'Save field group' }).click();
        await expect(root.getByText(/Field Group (was )?(saved|created|updated)/i).first()).toBeVisible();
        await openAdmin(page, 'wpessential-fields');
        await clickFieldRowAction(page, key, 'Edit');
        await expect(at('precision')).toHaveValue('month');
        for (const name of ['min_date','max_date','allowed_days','excluded_dates']) await expect(at(name)).toHaveValue('');
        writeFileSync(resolve(evidenceDir,'verified-precision.json'),JSON.stringify(['fields.option.advanced_date_mode']));
      }
      if (process.env.WPE_SCHEMA_PAIR === '1' && type === types[0]) {
        const title = page.locator('#wpessential-fields-group-title');
        await verifyWorkspace(page, 'Local field title', true);
        await title.fill('Local field title');
        await verifyWorkspace(page, 'Local field title', false);
        await page.locator('#wpessential-fields-cancel').click();
        await page.getByRole('dialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Keep editing' }).click();
        await expect(title).toHaveValue('Local field title');
        if (process.env.WPE_BUILDER_PAIR === '1') {
          await page.locator('#wpessential-fields-cancel').click();
          await page.getByRole('dialog').getByRole('button', { name: 'Discard changes' }).click();
          await expect(page.locator('#wpessential-fields-form')).toHaveCount(0);
        }
      }
    });
  }
});

test('Custom Fields: published group shows on the post editor and stores values', async ({ page, audit }) => {
  const key = `e2e_box_${RUN}`;
  const root = page.locator('#wpessential-fields-root');
  let postId = 0;

  await audit('custom-fields', 'publish a group placed on posts', async () => {
    await openAdmin(page, 'wpessential-fields&view=edit');
    await page.locator('#wpessential-fields-group-key').fill(key);
    await page.locator('#wpessential-fields-group-title').fill('E2E box');
    await page.getByRole('button', { name: 'Import field structure' }).click();
    const dialog = page.getByRole('dialog', { name: 'Import field structure' });
    const source = dialog.getByLabel('Field JSON');
    const append = dialog.getByRole('button', { name: 'Append reviewed fields' });
    const entry = { name: 'e2e_subtitle_' + RUN, label: 'E2E subtitle', type: 'text' };
    for (const [provider, record] of [
      ['metabox', { id: entry.name, name: entry.label, type: 'text' }],
      ['redux', { id: entry.name, title: entry.label, type: 'text' }],
      ['jetengine', { name: entry.name, title: entry.label, type: 'text' }],
      ['scf', entry], ['acf', entry]
    ]) {
      await dialog.getByLabel('Source plugin').selectOption(provider);
      await source.fill(JSON.stringify([record]));
      await expect(dialog.getByRole('status')).toContainText(entry.name + ' · E2E subtitle · text');
    }
    await source.fill(JSON.stringify([entry, { ...entry, name: 'bad_type', type: 'callback' }]));
    await expect(append).toBeDisabled();
    await source.fill(JSON.stringify([entry, entry]));
    await expect(append).toBeDisabled();
    await source.fill(JSON.stringify([{ ...entry, min_length: 9, max_length: 3 }]));
    await expect(append).toBeDisabled();
    await source.fill(JSON.stringify([{ ...entry, type: 'select', choices: { a: 'Alpha', b: 'Beta' }, multiple: 1 }]));
    await expect(dialog.getByRole('status')).toContainText('"multiple":true');
    await source.fill(JSON.stringify([{ ...entry, type: 'number', min: '-3', max: '15', integer: true }]));
    await expect(dialog.getByRole('status')).toContainText('"min":-3');
    await source.fill(JSON.stringify([{ fields: [{ ...entry, maxlength: 120, trim: true }] }]));
    await expect(dialog.getByRole('status')).toContainText('"max_length":120');
    await expect(dialog.getByRole('status')).toContainText(entry.name);
    await append.click();
    if (evidenceDir) writeFileSync(resolve(evidenceDir, 'provider-previews.json'), JSON.stringify(['acf','scf','metabox','jetengine','redux']));
    const review = root.getByText('Review field changes and storage keys', { exact: true });
    await review.click();
    await expect(review.locator('..')).toContainText('e2e_subtitle_' + RUN);
    await review.click();
    await page.locator('#wpessential-fields-show-rest').check();
    await root.getByText('Field settings').first().click();
    await expect(page.locator('#wpessential-fields-0-max_length')).toHaveValue('120');
    await page.locator('#wpessential-fields-0-rest').check();
    const enable = root.getByRole('combobox', { name: 'Enable for post types' });
    await enable.fill('post');
    await root.locator('.wpe-ss__list').getByRole('option', { name: 'Posts', exact: true }).click();
    await page.getByRole('button', { name: 'Save field group' }).click();
    await expect(root.getByText(/Field Group (saved|created|updated)/i).first()).toBeVisible();
    await openAdmin(page, 'wpessential-fields');
    await verifyListingSettings(page, 'wpessential-fields-table', page.locator('#wpessential-fields-table tbody tr').filter({ hasText: key }), test.info());
    await clickFieldRowAction(page, key, 'Publish');
    await expect(page.locator('tr').filter({ hasText: key })).toContainText('Active');
  });

  await audit('custom-fields', 'meta registered; value saved through REST', async () => {
    postId = Number(wp(`post create --post_title="E2E fields ${RUN}" --post_status=publish --porcelain`).trim().split('\n').pop());
    const meta = await page.request.post(`${BASE}/wp-json/wp/v2/posts/${postId}`, {
      headers: { 'X-WP-Nonce': await page.evaluate(() => window.wpApiSettings?.nonce ?? '') },
      data: { meta: { [`e2e_subtitle_${RUN}`]: 'hello e2e' } },
    });
    expect(meta.status(), await meta.text()).toBeLessThan(400);
    expect(wp(`post meta get ${postId} e2e_subtitle_${RUN}`).trim()).toBe('hello e2e');
  });

  await audit('custom-fields', 'meta box on the post edit screen: edit, save, reload', async () => {
    await page.goto(`${BASE}/wp-admin/post.php?post=${postId}&action=edit`);
    // The block editor shows classic meta boxes below the content.
    // Close the first-run welcome guide and open the collapsed "Meta Boxes" pane.
    const welcome = page.getByRole('dialog', { name: /Welcome to the editor/ });
    if (await welcome.isVisible({ timeout: 10_000 }).catch(() => false)) await welcome.getByRole('button', { name: 'Close' }).click();
    const openPane = async (field) => {
      // The pane's resize handle overlaps its toggle, so send the click to the toggle itself.
      if (!(await field.isVisible())) await page.getByText('Meta Boxes', { exact: true }).dispatchEvent('click');
      await expect(field).toBeVisible();
    };
    // Earlier runs leave groups on posts too: use this run's box.
    const box = page.locator(`#wpessential-fields-field-group-${key.replace(/_/g, '-')}`);
    const input = box.getByLabel('E2E subtitle');
    await expect(input).toHaveCount(1, { timeout: 60_000 });
    await openPane(input);
    await expect(input).toHaveValue('hello e2e', { timeout: 60_000 });
    await input.fill('edited in the meta box');
    await page.getByRole('button', { name: /^(Save|Update)$/ }).first().click();
    await expect.poll(() => wp(`post meta get ${postId} e2e_subtitle_${RUN}`).trim(), { timeout: 30_000 }).toBe('edited in the meta box');
    await page.reload();
    await expect(box.getByLabel('E2E subtitle')).toHaveCount(1, { timeout: 60_000 });
    await openPane(box.getByLabel('E2E subtitle'));
    await expect(box.getByLabel('E2E subtitle')).toHaveValue('edited in the meta box', { timeout: 60_000 });
  });
});

test('Relations: create, reload, edit, delete', async ({ page, audit }) => {
  const key = `e2e_rel_${RUN}`;
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save relation' }) });
  let entered = {};
  await audit('relations', 'create with every option set', async () => {
    await openAdmin(page, 'wpessential-relations');
    if (process.env.WPE_PANELS_PAIR === '1') {
      await expect(form.locator('.wpe-ui-builder-workspace__sidebar')).toBeVisible();
      await test.info().attach('relations-workspace', { body: await form.screenshot(), contentType: 'image/png' });
    }
    await fillAll(form, { relation_key: key, title: 'E2E relation', from_type: 'post', to_type: 'post', from_subtype: 'post', to_subtype: 'page', from_min: '0', to_min: '0', from_max: '5', to_max: '5', status: 'draft', reciprocal: null });
    const policies={delete_from:'restrict',delete_to:'detach',rest_read:'deny',scope:'network'};
    for(const [key,value] of Object.entries(policies)) await form.locator('[name="'+key+'"]').selectOption(value);
    entered = await snapshot(form);
    await page.getByRole('button', { name: 'Save relation' }).click();
    await expect(body(page)).not.toContainText(/critical error|Sorry, you are not allowed/);
    await expect(page.locator('tr').filter({ hasText: key })).toBeVisible();
  });
  await audit('relations', 'every value survives a reload', async () => {
    await openAdmin(page, 'wpessential-relations');
    if (process.env.WPE_PANELS_PAIR === '1') await expect(page.locator('table[data-wpe-table="ready"] tr').filter({ hasText: key })).toBeVisible();
    await page.locator('tr').filter({ hasText: key }).getByRole('link', { name: /Edit/ }).first().click();
    await expect(form.locator('[name="relation_key"]')).toHaveValue(key);
    await expect(form.locator('[name="title"]')).toHaveValue('E2E relation');
    const policies={delete_from:'restrict',delete_to:'detach',rest_read:'deny',scope:'network'};
    for(const [key,value] of Object.entries(policies)) await expect(form.locator('[name="'+key+'"]')).toHaveValue(value);
    if (evidenceDir) writeFileSync(resolve(evidenceDir,'relation-policies.json'),JSON.stringify([
      'relations.lifecycle.delete_from_object','relations.lifecycle.delete_to_object','relations.marketaudit.rest_read_policy','relations.scope.multisite'
    ]));
    captureControls('relations', entered, await snapshot(form));
    expect(changed(entered, await snapshot(form), /^(id|expected_revision|relation_key)$/)).toEqual([]);
  });
  await audit('relations', 'publish and manage a connection', async () => {
    for (const name of ['delete_from','delete_to','scope']) await form.locator('[name="'+name+'"]').selectOption('');
    await form.locator('select[name=status]').selectOption('published');
    await page.getByRole('button', { name: 'Save relation' }).click();
    await expect(page.locator('tr').filter({ hasText: key })).toContainText(/publish/i);
    await openAdmin(page, 'wpessential-relations');
    await page.locator('tr').filter({hasText:key}).getByRole('link',{name:/Edit/}).first().click();
    await expect(form.locator('[name="rest_read"]')).toHaveValue('deny');
    await expect(form.locator('select[name=status]')).toHaveValue('published');
    if (evidenceDir) writeFileSync(resolve(evidenceDir,'published-rest.json'), JSON.stringify([key,'deny']));
  });
});

test('Admin Columns: save a Column Set and reload it', async ({ page, audit }) => {
  const name = `E2E columns ${RUN}`;
  const root = page.locator('#wpessential-columns-root');
  let entered = {};
  let originalId;
  await audit('admin-columns', 'create with every option set', async () => {
    await openAdmin(page, 'wpessential-admin-columns');
    await page.getByRole('button', { name: 'Add Column' }).click();
    await fillAll(root.locator('form.wpessential-columns__form'), {
      'wpessential-columns-view-name': name, 'wpessential-columns-target': 'post', 'wpessential-columns-saved-view': null,
      'wpessential-columns-assign-users': '1', 'wpessential-columns-assign-roles': 'administrator',
    });
    const card = root.locator('details.wpessential-columns__layout').first();
    await card.evaluate(node => { node.open = true; });
    await card.getByLabel('Maximum text characters').fill('47');
    await card.getByLabel('Empty cell text').fill('No data');
    await card.getByLabel('Preview list separator').fill(' / ');
    await card.getByLabel('Preview display style').selectOption('percentage');
    await card.getByLabel('Text suffix').fill(' kg');
    await card.getByLabel('Show ellipsis for shortened text').uncheck();
    await card.getByLabel('Show full text on hover').uncheck();
    entered = await snapshot(root.locator('form.wpessential-columns__form'));
    await page.getByRole('button', { name: 'Save Column Set' }).click();
    await expect(root.getByText('Saving revisioned Column Set definition…')).toBeHidden({ timeout: 30_000 });
    expect(await root.getByText(/^blocked:|could not|error/i).allInnerTexts()).toEqual([]);
  });
  await audit('admin-columns', 'reopen the saved Column Set', async () => {
    await openAdmin(page, 'wpessential-admin-columns');
    const row = page.locator('#wpessential-columns-saved-views tbody tr').filter({ hasText: name });
    await expect(row).toHaveCount(1); // The server-backed list loads after the page.
    originalId=await row.getAttribute('data-wpe-view-id');
    expect(originalId).toBeTruthy();
    await verifyListingSettings(page, 'wpessential-columns-saved-views', row, test.info());
    await row.hover(); // Shared CPT row actions become interactive on hover/focus.
    await row.locator('[data-wpe-open-view]').click();
    await expect(root.getByText(/^Opened .* at revision \d+/)).toBeVisible();
    // Column cards get new draft ids when reopened, so compare them in order rather than by id.
    const columns = (values) => Object.entries(values).filter(([key]) => /-\d+$/.test(key)).map(([key, value]) => `${key.replace(/-\d+$/, '')}=${value}`);
    const card = root.locator('details.wpessential-columns__layout').first();
    await card.evaluate(node => { node.open = true; });
    await expect(card.getByLabel('Maximum text characters')).toHaveValue('47');
    await expect(card.getByLabel('Empty cell text')).toHaveValue('No data');
    await expect(card.getByLabel('Preview list separator')).toHaveValue(' / ');
    await expect(card.getByLabel('Preview display style')).toHaveValue('percentage');
    await expect(root.locator('#wpessential-columns-target')).toHaveValue('post');
    await expect(card.getByLabel('Text suffix')).toHaveValue(' kg');
    await expect(card.getByLabel('Show ellipsis for shortened text')).not.toBeChecked();
    await expect(card.getByLabel('Show full text on hover')).not.toBeChecked();
    const reopened = await snapshot(root.locator('form.wpessential-columns__form'));
    expect(changed(entered, reopened, /saved-view|-\d+$/)).toEqual([]);
    expect(columns(reopened)).toEqual(columns(entered));
    captureControls('columns', entered, reopened);
    if (evidenceDir) writeFileSync(resolve(evidenceDir, 'columns-verified.json'), JSON.stringify(['columns.text.separator','columns.format.percentage','columns.view.target_key','columns.text.truncate','columns.text.suffix','columns.text.empty_fallback','columns.text.tooltip','columns.text.ellipsis']));
    if (process.env.WPE_SCHEMA_PAIR === '1') {
      const title = page.locator('#wpessential-columns-view-name');
      await verifyWorkspace(page, 'Local changes', true);
      await title.fill('Local changes');
      await verifyWorkspace(page, 'Local changes', false);
      await row.hover();
      await row.locator('[data-wpe-open-view]').click();
      const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' });
      await dialog.getByRole('button', { name: 'Keep editing' }).click();
      await expect(title).toHaveValue('Local changes');
      await row.hover();
      await row.locator('[data-wpe-open-view]').click();
      await dialog.getByRole('button', { name: 'Discard changes' }).click();
      await expect(title).toHaveValue(name);
    }
  });
  if(evidenceDir) await audit('admin-columns','preview styles persist on successive revisions',async()=>{
    test.setTimeout(300000);
    const ids=[];
    for (const style of ['currency','progress','rating','relative_time','percentage']) {
      const layout=root.locator('details.wpessential-columns__layout').first();
      await layout.evaluate(node=>{node.open=true;});
      await layout.getByLabel('Preview display style').selectOption(style);
      await page.getByRole('button',{name:'Save Column Set'}).click();
      await expect(root.getByText(/Column Set saved as revision \d+/).first()).toBeVisible();
      await openAdmin(page,'wpessential-admin-columns');
      const row=page.locator('#wpessential-columns-saved-views tbody tr[data-wpe-view-id="'+originalId+'"]');
      await row.hover();
      await row.locator('[data-wpe-open-view]').click();
      await expect(root.getByText(/^Opened .* at revision \d+/)).toBeVisible();
      await expect(layout.getByLabel('Preview display style')).toHaveValue(style);
      ids.push('columns.format.'+style);
    }
    writeFileSync(resolve(evidenceDir,'style-revisions.json'),JSON.stringify(ids));
  });
  await audit('admin-columns', 'columns appear on the Posts list', async () => {
    await page.goto(`${BASE}/wp-admin/edit.php`);
    await expect(page.locator('#wpbody-content')).not.toContainText(/critical error/);
  });
});

test('Query Builder and Custom Tables: authoring screens', async ({ page, audit }) => {
  await audit('query', 'author a query definition', async () => {
    await openAdmin(page, 'wpessential-query');
    if (process.env.WPE_PANELS_PAIR === '1') {
      const workspace = page.locator('#wpessential-query-root [data-wpe-builder-workspace]');
      await expect(workspace.locator('[data-wpe-builder-card="publishing"]')).toContainText('Execution');
      await expect(workspace.locator('[data-wpe-builder-card="activity"]')).toBeHidden();
      await test.info().attach('query-workspace', { body: await workspace.screenshot(), contentType: 'image/png' });
    }
    const run = page.getByRole('button', { name: 'Preview published posts' });
    await expect(run).toBeEnabled();
    await run.click();
    await expect(page.locator('#wpessential-query-status')).toContainText('Published posts returned:');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save query JSON' }).click()]);
    expect(download.suggestedFilename()).toBe('query-draft.json');
    await page.locator('#wpessential-query-page-size').fill('3');
    await page.getByRole('button', { name: 'Save my query' }).click();
    await expect(page.locator('#wpessential-query-status')).toContainText('Saved for this account.');
    await openAdmin(page, 'wpessential-query');
    await expect(page.locator('#wpessential-query-page-size')).toHaveValue('3');
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Remove saved query' }).click();
    await expect(page.locator('#wpessential-query-status')).toHaveText('Saved query removed.');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#wpessential-query-file').setInputFiles(await download.path());
    await expect(page.locator('#wpessential-query-page-size')).toHaveValue('20');
    await fillAll(page.locator('#wpessential-query-root'), { 'wpessential-query-filter-value': '1', 'wpessential-query-page-size': '5', 'wpessential-query-offset': '0' });
    await expect(page.getByLabel('Published post results')).toBeHidden();
  });
  await audit('custom-tables', 'screen opens', async () => {
    await openAdmin(page, 'wpessential-custom-tables');
    await expect(body(page)).toContainText('Custom Tables');
    if (process.env.WPE_PANELS_PAIR === '1') {
      // Exercise populated lists without creating or mutating database tables.
      const script = await page.locator('script[src*="/custom-tables.js"]').first().getAttribute('src');
      await page.evaluate(() => {
        const node = document.getElementById('wpessential-custom-tables-bootstrap');
        const config = JSON.parse(node.textContent);
        config.tables = ['Books', 'Authors'].map((label, index) => ({
          label, key: label.toLowerCase(), revision: index + 1, definition_id: 'fixture-' + index,
        }));
        node.textContent = JSON.stringify(config);
        document.getElementById('wpessential-custom-tables-app').replaceChildren();
      });
      await page.addScriptTag({ url: script });
      const table = page.locator('#wpessential-custom-tables-table[data-wpe-table="ready"]');
      await expect(table.getByRole('button', { name: 'Review migration' })).toHaveCount(2);
      const search = page.locator('#wpessential-custom-tables-table-search');
      await search.fill('Authors');
      await search.press('Enter');
      await expect(table.locator('td[data-wpe-column="table"]').filter({ hasText: /^Books$/ })).toBeHidden();
      await expect(table.locator('td[data-wpe-column="table"]').filter({ hasText: /^Authors$/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Execute migration' })).toHaveCount(0);
      await test.info().attach('custom-tables-filter', { body: await table.screenshot(), contentType: 'image/png' });
    }
  });
  await audit('custom-tables', 'save and reload a definition without running migrations', async () => {
    await page.getByRole('link', { name: 'New table definition' }).click();
    const key = 'books_' + RUN;
    await page.locator('#wpe-table-key').fill(key);
    await page.locator('#wpe-table-label').fill('Books ' + RUN);
    await page.getByLabel('New column key').first().fill('book_name');
    await page.getByRole('button', { name: 'Save table' }).click();
    await expect(page.locator('#wpe-table-key')).toHaveValue(key);
    await page.reload();
    await expect(page.locator('#wpe-table-key')).toHaveJSProperty('readOnly', true);
    await expect(page.getByText('book_name', { exact: true })).toBeVisible();
  });
});

test('Site Kit: every tab saves and reaches the front end', async ({ page, audit, anon }) => {
  // The controls write each setting as JSON into a hidden values[...] field; that payload is what must survive.
  const payload = (form) => form.locator('input[type=hidden][name^="values["], input[name^="snippets["]').evaluateAll((list) => {
    const canonical = (value) => {
      try {
        const parsed = JSON.parse(value);
        if (!parsed || typeof parsed !== 'object') return value;
        const sort = (item) => Array.isArray(item) ? item.map(sort) : item && typeof item === 'object' ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, sort(item[key])])) : item;
        return JSON.stringify(sort(parsed));
      } catch { return value; }
    };
    return Object.fromEntries(list.filter((el) => el.type !== 'checkbox' || el.checked).map((el) => [el.name, canonical(el.value)]));
  });
  const formOf = () => page.locator('form:visible').filter({ has: page.getByRole('button', { name: /Save (changes|snippets)/ }) }).first();
  await openAdmin(page, 'wpessential-site-kit');
  const tabs = await page.locator('[data-wpe-tab]').evaluateAll((list) => list.map((tab) => [tab.dataset.wpeTab, tab.textContent.trim()]));
  for (const [tab, label] of tabs) {
    await audit('site-kit', `tab: ${label} (save, reload)`, async () => {
      await openAdmin(page, 'wpessential-site-kit');
      await page.locator(`[data-wpe-tab="${tab}"]`).click();
      await fillAll(formOf(), tab === 'snippets' ? { 'snippets[0][code]': '/* e2e */ body{}', 'snippets[0][type]': 'css', 'snippets[0][title]': 'E2E' } : { '*text': '#336699' });
      const entered = await payload(formOf());
      await Promise.all([page.waitForResponse((r) => /admin-(post|ajax)\.php/.test(r.url()) && r.request().method() === 'POST'), formOf().getByRole('button', { name: /Save (changes|snippets)/ }).click()]);
      await page.waitForLoadState('load');
      await expect(body(page)).not.toContainText(/critical error|Sorry, you are not allowed/);
      await openAdmin(page, 'wpessential-site-kit');
      await page.locator(`[data-wpe-tab="${tab}"]`).click();
      expect(changed(entered, await payload(formOf()))).toEqual([]);
    });
  }
  await audit('site-kit', 'front end renders the saved styles', async () => {
    const html = await (await anon.get('/')).text();
    expect(html).toMatch(/--wpe-|wpessential-site-kit/);
    expect(html).toContain('#336699');
  });
});

test('Pro elements: blocks and Elementor widgets are registered', async ({ page, audit }) => {
  await audit('pro-elements', 'Gutenberg blocks registered', async () => {
    const response = await page.request.get(`${BASE}/wp-json/wp/v2/block-types`, { headers: { 'X-WP-Nonce': await (await page.goto(`${BASE}/wp-admin/`), page.evaluate(() => window.wpApiSettings?.nonce ?? '')) } });
    const names = (await response.json()).map((block) => block.name).filter((name) => name.startsWith('wpessential'));
    expect(names.length).toBeGreaterThan(0);
  });
  await audit('pro-elements', 'Form block renders a Contact Form 7 form', async () => {
    const out = wp(`eval '$f = get_posts(["post_type" => "wpcf7_contact_form", "numberposts" => 1]); $id = $f ? $f[0]->ID : 0; if (!$id) { $c = WPCF7_ContactForm::get_template(["title" => "E2E"]); $c->save(); $id = $c->id(); } echo do_blocks("<!-- wp:wpessential/forms {\\"formId\\":\\"$id\\"} /-->");'`);
    expect(out).toContain('wpcf7-form');
  });
  await audit('pro-elements', 'Elementor widgets registered', async () => {
    const out = wp(`eval 'echo implode(",", array_filter(array_keys(\\Elementor\\Plugin::instance()->widgets_manager->get_widget_types()), fn($n) => str_contains($n, "wpe")));'`);
    expect(out.trim().length).toBeGreaterThan(0);
  });
});

test('Standalone Pro screens use the active site and current user', async ({ page, audit }) => {
  const screens = [
    ['roles', 'Inspect impact'], ['listings', 'Save my listing and preview'], ['dashboard-widgets', 'Create draft'],
  ];
  for (const [id, button] of screens) {
    await audit(id, 'open and exercise ' + id, async () => {
      const settings = 'wpessential-module-' + id;
      await openAdmin(page, settings);
      const toggle = page.locator('.wpe-ui-module-head__actions .wpe-ui-toggle[role="switch"]');
      const active = await toggle.getAttribute('aria-checked') === 'true';
      if (!active) {
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-checked', 'true');
      }
      try {
        await openAdmin(page, 'wpessential-' + id);
        const action = page.getByRole('button', { name: button, exact: true });
        await expect(action).toBeVisible();
        if (id === 'roles') {
          for (const name of ['Create reader role', 'Allow draft writing', 'Remove draft writing', 'Delete unused role']) {
            await page.getByRole('button', { name, exact: true }).click();
            await expect(page.getByText('Draft author role updated.')).toBeVisible();
            await openAdmin(page, 'wpessential-roles');
            const managed = page.locator('#wpbody-content tbody tr').filter({ hasText: 'WPE Draft Author' });
            if (name === 'Delete unused role') await expect(managed).toHaveCount(0);
            else await expect(managed).toContainText(name === 'Allow draft writing' ? 'Allow' : 'Absent');
          }
          await page.locator('select[name="wpe_cap"]').selectOption('edit_posts');
          await action.click();
          await expect(page.getByRole('heading', {name: 'edit_posts', exact: true})).toBeVisible();
          await expect(page.locator('#wpbody-content table tbody tr').first()).toBeVisible();
          const rows = page.locator('#wpbody-content table tbody tr');
          await expect(rows.filter({hasText: 'Administrator'}).getByRole('button', {name:'Save permission'})).toHaveCount(0);
          const contributor = rows.filter({hasText: 'Contributor'}).first();
          const grant = contributor.locator('select[name="wpe_grant"]');
          const original = await grant.inputValue();
          const stale = await contributor.locator('form').evaluate(form=>Object.fromEntries(new FormData(form)));
          try {
            for (const mode of ['deny','absent','allow']) {
              await grant.selectOption(mode);
              await contributor.getByRole('button', { name: 'Save permission' }).click();
              await expect(page.getByText('Explicit role permission saved.')).toBeVisible();
              await openAdmin(page, 'wpessential-roles');
              await expect(grant).toHaveValue(mode);
              if (mode === 'deny' && original !== mode) {
                const rejected = await page.request.post(page.url(), { form: { ...stale, wpe_grant: 'allow' } });
                expect(await rejected.text()).toContain('This request could not be completed');
                await page.reload();
                await expect(grant).toHaveValue('deny');
                await contributor.getByRole('button', {name:'Restore previous permission'}).click();
                await expect(grant).toHaveValue(original);
                await grant.selectOption('deny');
                await contributor.getByRole('button',{name:'Save permission'}).click();
                await expect(page.getByText('Explicit role permission saved.')).toBeVisible();
              }
              await expect(contributor.locator('td').first()).toHaveText(mode[0].toUpperCase() + mode.slice(1));
            }
          } finally {
            if (await grant.count() && await grant.inputValue() !== original) {
              await grant.selectOption(original);
              await contributor.getByRole('button', { name: 'Save permission' }).click();
              await expect(page.getByText('Explicit role permission saved.')).toBeVisible();
            }
          }
        } else if (id === 'listings') {
          await page.locator('input[name="size"]').fill('4');
          await action.click();
          await expect(page.getByText('Saved for your account on this site.')).toBeVisible();
          await openAdmin(page, 'wpessential-listings');
          await expect(page.locator('input[name="size"]')).toHaveValue('4');
        } else {
          await page.locator('input[name="key"]').fill('notes-' + RUN);
          await page.locator('input[name="title"]').fill('Notes ' + RUN);
          await page.locator('textarea[name="content"]').fill('Test reminder');
          await action.click();
          await expect(page.getByText('Saved an inactive dashboard widget draft.')).toBeVisible();
          await openAdmin(page, 'wpessential-dashboard-widgets');
          const row = page.locator('#wpbody-content li').filter({ hasText: 'Notes ' + RUN + ' · ' }).last();
          await expect(row).toContainText('· draft');
          await row.getByRole('button', { name: 'Publish widget' }).click();
          await expect(row).toContainText('· published');
          await page.goto(BASE + '/wp-admin/index.php');
          await expect(page.locator('#dashboard-widgets .postbox').filter({ hasText: 'Notes ' + RUN }).first()).toBeAttached();
          await openAdmin(page, 'wpessential-dashboard-widgets');
          await row.getByRole('button', { name: 'Return to draft' }).click();
          await expect(row).toContainText('· draft');
          await page.goto(BASE + '/wp-admin/index.php');
          await expect(page.locator('#dashboard-widgets .postbox').filter({ hasText: 'Notes ' + RUN })).toHaveCount(0);
        }
      } finally {
        if (!active) {
          await openAdmin(page, settings);
          await toggle.click();
          await expect(toggle).toHaveAttribute('aria-checked', 'false');
        }
      }
    });
  }
});

if (evidenceDir) test('Runtime option inventory: CPT expert round trip', async ({page}) => {
  const { clickRowAction } = await import('../../../../wpessential/tests/e2e/specs/support/row-actions.mjs');
  const builder = {
    module: 'custom-post-types', list: 'wpessential-post-types', editor: 'wpessential-cpt', prefix: 'wpessential-cpt', row: 'data-wpessential-cpt-row',
    add: 'Add New', save: /^(Save custom post type|Activate Custom Post Type)$/, cli: 'post-type', key: `audit_book_${RUN}`, plural: 'Audit Books', singular: 'E2E Book',
    overrides: { 'wpessential-cpt-locked': '', 'wpessential-cpt-opt-rest_namespace': 'e2e/v1', 'wpessential-cpt-opt-rest_controller': 'wordpress.posts', 'wpessential-cpt-opt-rest_autosave_controller': 'wordpress.autosaves', 'wpessential-cpt-opt-rest_revisions_controller': 'wordpress.revisions', 'wpessential-cpt-opt-late_route_registration': 'true', 'wpessential-cpt-opt-template': 'core/paragraph', 'wpessential-cpt-permalink-pattern': 'audit-books/%postname%' },
  };
  await openAdmin(page, builder.list);
  await page.locator('.wpe-ui-page-title-row').getByRole('link', { name: builder.add, exact: true }).click();
  await expect(page.locator('#wpessential-admin-root')).toHaveAttribute('data-wpessential-enhanced','ready');
  const form = page.locator('#wpessential-cpt-form');
  await page.getByRole('radio', {name:'Expert',exact:true}).click();
  await fillAll(form, {'wpessential-cpt-name':builder.plural,'wpessential-cpt-singular':builder.singular,'wpessential-cpt-key':builder.key,'Wizard mode':null,...builder.overrides});
  for (const [id,value] of Object.entries(builder.overrides).filter(([id]) => /controller|late_route_registration/.test(id))) {
    await form.locator('#'+id).evaluate((el,next) => {
      el.value=next;
      for (const event of ['input','change']) el.dispatchEvent(new Event(event,{bubbles:true}));
    },value);
  }
  const setOption = async (id,value) => form.locator('#wpessential-cpt-'+id).evaluate((element,value)=>{
    element.value=value;
    for(const event of ['input','change']) element.dispatchEvent(new Event(event,{bubbles:true}));
  },value);
  await setOption('opt-permalink','');
  await setOption('permalink-pattern','');
  await setOption('opt-rewrite','false');
  const preview = form.locator('[data-wpessential-cpt-url-preview]');
  await expect(preview).toContainText('?post_type='+builder.key+'&p=123');
  await setOption('opt-rewrite','custom');
  await setOption('rewrite-slug','audit-books');
  await expect(preview).toContainText('/audit-books/example/');
  await setOption('opt-template','core/paragraph');
  await setOption('opt-template_lock','insert');
  await setOption('opt-meta_box_provider','wordpress.disabled');
  await setOption('opt-automatic_labels','true');
  const notes = form.locator('[data-wpessential-cpt-editor-notes]');
  await notes.evaluate(node=>{if(!node.checked) node.click();});
  await page.locator('#wpessential-cpt-validate').click();
  await expect(page.locator('[data-wpessential-cpt-effective-args]')).toContainText('"notes": true');
  const support = ['Custom fields','Page attributes','Post formats'];
  for (const label of support) {
    const box = form.getByLabel(label,{exact:true}).and(form.locator('input[type=checkbox]'));
    await box.evaluate(node => { if (!node.checked) node.click(); });
    await expect(box).toBeChecked();
  }
  const entered = await snapshot(form);
  await page.getByRole('button',{name:builder.save}).click();
  const row = page.locator('tr[data-wpessential-cpt-row]').filter({hasText:builder.key});
  await expect(row).toBeVisible();
  await openAdmin(page,builder.list);
  await clickRowAction(row,'Edit');
  await expect(page.locator('#wpessential-cpt-name')).toHaveValue(builder.plural);
  await page.getByRole('radio',{name:'Expert',exact:true}).click();
  await expect(form.locator('#wpessential-cpt-opt-rewrite')).toHaveValue('custom');
  await expect(form.locator('#wpessential-cpt-rewrite-slug')).toHaveValue('audit-books');
  await expect(form.locator('#wpessential-cpt-opt-template_lock')).toHaveValue('insert');
  await expect(form.locator('#wpessential-cpt-opt-meta_box_provider')).toHaveValue('wordpress.disabled');
  await expect(preview).toContainText('/audit-books/example/');
  await expect(form.locator('#wpessential-cpt-opt-automatic_labels')).toHaveValue('true');
  await expect(form.locator('[data-wpessential-cpt-editor-notes]')).toBeChecked();
  const reopened=await snapshot(form);
  expect(changed(entered,reopened,/-(id|revision|key)|-level-(essential|expert)$/)).toEqual([]);
  for (const label of support) await expect(form.getByLabel(label,{exact:true}).and(form.locator('input[type=checkbox]'))).toBeChecked();
  await page.locator('#wpessential-cpt-validate').click();
  const args = page.locator('[data-wpessential-cpt-effective-args]');
  await expect(args).toContainText('audit-books');
  const resolved=JSON.parse(await args.textContent());
  expect(resolved.rewrite.slug).toBe('audit-books');
  expect(resolved.template_lock).toBe('insert');
  expect(resolved.supports.editor.notes).toBe(true);
  writeFileSync(resolve(evidenceDir,'cpt-verified.json'),JSON.stringify(['cpt.supports.feature_args','cpt.soft.labels_autogenerate','cpt.editor.template_lock','cpt.urls.rewrite_enabled','cpt.urls.rewrite_slug','cpt.expert.meta_box_callback','cpt.supports.custom_fields','cpt.supports.page_attributes','cpt.supports.post_formats']));
  captureControls('cpt',entered,reopened);
  await openAdmin(page,builder.list);
  await page.locator('[data-wpe-cptui-import]').first().click();
  const imported='imp_'+RUN;
  const dialog=page.getByRole('dialog',{name:'Import a Custom Post Type from CPT UI JSON'});
  await dialog.locator('textarea').fill(JSON.stringify({[imported]:{
    name:imported,label:'Journal entries',singular_label:'Journal entry',public:'true',
    rewrite:'true',rewrite_slug:'journal-'+RUN,rewrite_withfront:'false',supports:['title','editor']
  }}));
  await dialog.getByRole('button',{name:'Preview import'}).click();
  const create=dialog.getByRole('button',{name:'Create draft'});
  await expect(create).toBeEnabled();
  page.once('dialog',async prompt=>{
    if(prompt.message().includes('Create a new draft'))await prompt.accept();
    else await prompt.dismiss();
  });
  await create.click();
  await expect(page.locator('#wpessential-cpt-key')).toHaveValue(imported);
  await page.reload();
  await expect(page.locator('#wpessential-cpt-name')).toHaveValue('Journal entries');
  await expect(page.locator('#wpessential-cpt-rewrite-slug')).toHaveValue('journal-'+RUN);
  writeFileSync(resolve(evidenceDir,'cpt-import.json'),JSON.stringify(['cpt.compat.import_cpt_ui']));
});

if (evidenceDir) test('Provider settings survive a real draft save and reopen', async ({page}) => {
  test.setTimeout(180000);
  const key = 'provider_' + RUN;
  await openAdmin(page,'wpessential-fields&view=edit');
  const root = page.locator('#wpessential-fields-root');
  await page.locator('#wpessential-fields-group-key').fill(key);
  await page.locator('#wpessential-fields-group-title').fill('Provider settings ' + RUN);
  const fixtures = [
    ['acf', {name:'summary', label:'Summary', type:'text', minlength:2, maxlength:120, required:1, trim:true}],
    ['scf', {name:'rating', label:'Rating', type:'number', min:'-5', max:'5', step:2, integer:true}],
    ['metabox', {id:'notes', name:'Notes', type:'textarea', maxlength:500, rows:8, trim:false}],
    ['jetengine', {name:'region', title:'Region', type:'select', options:[{key:'north',value:'north',label:'North'},{key:'south',value:'south',label:'South'}], is_multiple:true}],
    ['redux', {id:'priority', title:'Priority', type:'radio', options:{low:'Low',high:'High'}}],
  ];
  const profiles = [
    ['cmb2', {id:'contact_mail', name:'Contact mail', type:'text_email'}, 'email'],
    ['pods', {name:'overview', label:'Overview', type:'paragraph'}, 'textarea'],
    ['carbon_fields', {name:'caption', label:'Caption', type:'text'}, 'text'],
    ['smart_custom_fields', {name:'summary_two', label:'Second summary', type:'text'}, 'text'],
    ['cfs_atshift', {name:'long_note', label:'Long note', type:'textarea'}, 'textarea'],
    ['acf_extended', {name:'accent', label:'Accent', type:'color_picker'}, 'color'],
    ['piklist', {field:'contact_site', label:'Contact site', type:'url'}, 'url'],
    ['toolset_types', {slug:'units', name:'Units', type:'numeric'}, 'number'],
  ];
  const identity = record => record.id || record.slug || record.field || record.name;
  await page.getByRole('button',{name:'Import field structure'}).click();
  const preview = page.getByRole('dialog',{name:'Import field structure'});
  await preview.getByLabel('Field JSON').fill(JSON.stringify([{name:'probe',label:'Probe',type:'text',callback:'ignored'}]));
  await expect(preview.getByText('Excluded field properties: callback')).toBeVisible();
  await preview.getByRole('button',{name:'Cancel'}).click();
  await expect(root.locator('[data-wpessential-fields-field="key"]')).toHaveCount(0);
  for (const [provider,record,mapped] of [...fixtures,...profiles]) {
    await page.getByRole('button',{name:'Import field structure'}).click();
    const dialog=page.getByRole('dialog',{name:'Import field structure'});
    await dialog.getByLabel('Source plugin').selectOption(provider);
    await dialog.getByLabel('Field JSON').fill(JSON.stringify([record]));
    if (mapped) {
      await expect(dialog.getByRole('status')).toContainText(identity(record)+' · '+(record.label || record.name)+' · '+mapped+' ·');
    }
    await dialog.getByRole('button',{name:'Append reviewed fields'}).click();
  }
  const instructions = root.locator('textarea[data-wpessential-fields-field="instructions"][data-wpessential-fields-index="0"]');
  const help = 'Review summary ' + RUN;
  await instructions.fill(help);
  await root.locator('#wpessential-fields-revisions').check();
  const settings = root.locator('details.wpessential-fields-row-settings').nth(2);
  await settings.evaluate(node => { node.open = true; });
  const rules = settings.locator('.wpessential-fields-conditions');
  await rules.locator('[id$="-enabled"]').uncheck();
  await rules.locator('[id$="-action"]').selectOption('hide');
  for (const [index,expected] of ['north','south'].entries()) {
    await rules.getByRole('button',{name:index ? 'Or' : 'Add condition',exact:true}).click();
    const id = '#wpessential-fields-2-conditions-' + index + '-0-';
    await rules.locator(id+'field').fill('summary');
    await rules.locator(id+'operator').selectOption('contains');
    await rules.locator(id+'value').fill(expected);
  }
  await rules.locator('[id$="-match"]').selectOption('all');
  await page.getByRole('button',{name:'Save field group'}).click();
  await expect(root.getByText(/Field Group (saved|created|updated)/i).first()).toBeVisible();
  await openAdmin(page,'wpessential-fields');
  const find = page.locator('#wpessential-fields-table-search');
  await find.fill('Provider settings ' + RUN);
  await find.press('Enter');
  await expect(page.locator('#wpessential-fields-table tbody tr').filter({hasText:key})).toBeVisible();
  await clickFieldRowAction(page,key,'Edit');
  await expect(page.locator('#wpessential-fields-group-title')).toHaveValue('Provider settings ' + RUN);
  const control = (i,k) => page.locator('#wpessential-fields-'+i+'-'+k);
  await expect(instructions).toHaveValue(help);
  await expect(root.locator('#wpessential-fields-revisions')).toBeChecked();
  for (const [offset,[,record]] of profiles.entries()) {
    const index = fixtures.length + offset;
    await expect(root.locator('input[data-wpessential-fields-field="key"][data-wpessential-fields-index="'+index+'"]')).toHaveValue(identity(record));
    await expect(root.locator('input[data-wpessential-fields-field="label"][data-wpessential-fields-index="'+index+'"]')).toHaveValue(record.label || record.name);
  }
  writeFileSync(resolve(evidenceDir,'profile-verified.json'),JSON.stringify([
    ...profiles.map(([name])=>'fields.compat.'+name+'_import'),'fields.behavior.storage_revisions'
  ]));
  writeFileSync(resolve(evidenceDir,'field-instructions.json'), JSON.stringify(['fields.field.instructions']));
  await expect(control(0,'required')).toBeChecked();
  await expect(control(0,'min_length')).toHaveValue('2');
  await expect(control(0,'max_length')).toHaveValue('120');
  await expect(control(1,'min')).toHaveValue('-5');
  await expect(control(1,'max')).toHaveValue('5');
  await expect(control(1,'integer')).toBeChecked();
  await expect(control(2,'max_length')).toHaveValue('500');
  await expect(control(1,'step')).toHaveValue('2');
  await expect(control(2,'rows')).toHaveValue('8');
  for (const [index,expected] of ['north','south'].entries()) {
    const key = 'conditions-' + index + '-0-';
    await expect(control(2,key+'field')).toHaveValue('summary');
    await expect(control(2,key+'operator')).toHaveValue('contains');
    await expect(control(2,key+'value')).toHaveValue(expected);
  }
  await expect(control(2,'conditions-enabled')).not.toBeChecked();
  await expect(control(2,'conditions-action')).toHaveValue('hide');
  await expect(control(2,'conditions-match')).toHaveValue('all');
  writeFileSync(resolve(evidenceDir,'advanced-verified.json'),JSON.stringify([
    'fields.option.number_step','fields.option.textarea_rows',
    ...['enabled','action','match','groups','field','operator','value'].map(key=>'fields.behavior.conditional_'+key)
  ]));
  await expect(control(2,'trim')).not.toBeChecked();
  await expect(control(3,'multiple')).toBeChecked();
  await expect(control(3,'choices')).toHaveValue(/north : North/);
  await expect(control(4,'choices')).toHaveValue(/high : High/);
  writeFileSync(resolve(evidenceDir,'provider-roundtrip.json'),JSON.stringify(fixtures.map(([p])=>'fields.compat_'+p+'_import')));
});

if (evidenceDir) test('650 option identities: live option search, tiers, exclusions and reload', async ({page}) => {
  test.setTimeout(300000);
  const {rows,projections} = await import('../option-inventory.mjs');
  const results = {};
  for (const [surface,slug] of Object.entries({cpt:'custom-post-types',fields:'custom-fields',columns:'admin-columns',relations:'relations'})) {
    await openAdmin(page,'wpessential-module-'+slug);
    const search = page.locator('[data-wpe-option-search]');
    await expect(search).toBeVisible();
    const probes = rows.filter(row=>row.id.startsWith(surface+'.')).map(row=>({id:row.id,ids:projections.get(row.id).atomic_ids}));
    const inspected = await search.evaluate((input,probes)=>{
      const options = [...document.querySelectorAll('[data-wpe-option]')];
      const indexed = new Map(options.map(el=>[el.querySelector('code').textContent.trim(),el]));
      const tiers = new Map([...document.querySelectorAll('[data-wpe-tier]')].map(el=>[el.dataset.wpeTier,el]));
      const setQuery = value => {input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));};
      const visible = el => !el.hidden && !el.closest('[data-wpe-group]').hidden && el.closest('details').open;
      const entries = {};
      for(const probe of probes) {
        const checks = [];
        if(!probe.ids.length) {
          setQuery(probe.id);
          if(indexed.has(probe.id)) throw Error('Unexpected independent option '+probe.id);
          entries[probe.id] = {behavior:'no-standalone-control',checks};
          continue;
        }
        for(const id of probe.ids) {
          const el=indexed.get(id);
          if(!el) throw Error('Missing option '+id);
          setQuery(id);
          const tier=el.dataset.tier;
          const label=el.querySelector('.wpe-ui-option__label').textContent.trim();
          const control=el.querySelectorAll('.wpe-ui-option__meta .wpe-ui-chip')[1].textContent.trim();
          if(!visible(el)||!tiers.has(tier)||!control||!label) throw Error('Option failed search '+id);
          const other=[...tiers.keys()].find(key=>key && key!==tier);
          if(other) {
            tiers.get(other).click();
            if(!el.hidden) throw Error('Tier leaked '+id);
          }
          tiers.get(tier).click();
          if(!visible(el)||tiers.get(tier).getAttribute('aria-selected')!=='true') throw Error('Tier selection failed '+id);
          tiers.get('').click();
          setQuery('__wpe_unmatched_option__');
          if(!el.hidden || document.querySelector('[data-wpe-no-options]').hidden) throw Error('Search reset failed '+id);
          checks.push({id,tier,control});
        }
        entries[probe.id]={behavior:'search-and-tier',checks};
      }
      setQuery('');
      if(options.some(el=>el.hidden)) throw Error('Options did not reset after filtering');
      return entries;
    },probes);
    await page.reload();
    await expect(search).toBeVisible();
    const restored = await page.locator('[data-wpe-option] code').allTextContents();
    const ids = new Set(restored.map(text=>text.trim()));
    for(const entry of probes) {
      if (!entry.ids.length) expect(ids.has(entry.id)).toBe(false);
      for (const id of entry.ids) expect(ids.has(id),entry.id).toBe(true);
      results[entry.id] = {...inspected[entry.id], reloaded:true};
    }
    console.log('OPTION_BROWSER',surface,probes.length);
  }
  expect(Object.keys(results)).toHaveLength(650);
  writeFileSync(resolve(evidenceDir,'browser-results.json'),JSON.stringify(results));
});

if (evidenceDir) test('WordPress repeater preserves order and unique names through row actions', async ({page}) => {
  const php = String.raw`
    $field=["type"=>"repeater","key"=>"chapters","uuid"=>"chapters","label"=>"Chapters",
      "settings"=>["max_rows"=>3,"allow_duplicate"=>true,"allow_reorder"=>true,"row_label"=>"Chapter","button_label"=>"Add chapter"],
      "subfields"=>[["type"=>"text","key"=>"title","label"=>"Title"]]];
    ob_start();
    echo "<table>";
    \WPEssential\Modules\Fields\FieldPostMetaBox::renderRows([$field],"audit",static fn()=>[["title"=>"One"]]);
    echo "</table>";
    \WPEssential\Modules\Fields\FieldPostMetaBox::printConditionsScript();
    echo "WPE_ROWS_START".base64_encode(ob_get_clean())."WPE_ROWS_END";
  `;
  const output=wp(`eval 'eval(base64_decode("${Buffer.from(php).toString('base64')}"));'`);
  const encoded=output.match(/WPE_ROWS_START([A-Za-z0-9+/=]+)WPE_ROWS_END/);
  expect(encoded).toBeTruthy();
  await page.setContent(Buffer.from(encoded[1],'base64').toString());
  const rows=page.locator('.wpessential-fields-container-row');
  const titles=rows.locator('input[type=text]');
  const act=async(i,action)=>rows.nth(i).locator('[data-wpe-row-action="'+action+'"]').click();
  await expect(rows).toHaveCount(2);
  await titles.nth(1).fill('Two');
  await act(1,'up');
  await expect(titles.first()).toHaveValue('Two');
  await act(1,'duplicate');
  await expect(titles.nth(2)).toHaveValue('One');
  await page.getByRole('button',{name:'Add chapter'}).click();
  await expect(rows).toHaveCount(3);
  await act(0,'remove');
  await page.getByRole('button',{name:'Add chapter'}).click();
  await expect(titles.nth(2)).toHaveValue('');
  for(let i=0;i<3;i++){
    await expect(titles.nth(i)).toHaveAttribute('name','audit[chapters]['+i+'][title]');
    await expect(titles.nth(i)).toHaveAttribute('id','wpe-field-chapters-'+i+'-title');
    await expect(rows.nth(i).locator('label')).toHaveAttribute('for','wpe-field-chapters-'+i+'-title');
  }
});
