// Copied into the paired Free Playwright package by the audit workflow.
import { test, expect } from '@playwright/test';
import { runCLI } from '@wp-playground/cli';
import { signedInAccountStep } from './support/account-state.mjs';

let site;
const password = crypto.randomUUID();
test.use({ reducedMotion: 'reduce' });
test.beforeAll(async () => {
  site = await runCLI({
    command: 'server', port: 0, quiet: true, skipBrowser: true,
    mount: [
      { hostPath: process.env.WPE_FREE_ROOT, vfsPath: '/wordpress/wp-content/plugins/wpessential' },
      { hostPath: process.env.GITHUB_WORKSPACE, vfsPath: '/wordpress/wp-content/plugins/wpessential-pro' },
    ],
    blueprint: {
      preferredVersions: { php: '8.2', wp: '7.1' }, login: false,
      steps: [
        { step: 'defineWpConfigConsts', consts: { WPE_PRO_LOCAL_ENTITLEMENT_STATE: 'trial_active' } },
        { step: 'activatePlugin', pluginPath: '/wordpress/wp-content/plugins/wpessential/wpessential.php' },
        { step: 'activatePlugin', pluginPath: '/wordpress/wp-content/plugins/wpessential-pro/wpessential-pro.php' },
        signedInAccountStep(),
        { step: 'runPHP', code: `<?php require_once '/wordpress/wp-load.php';
          $admin = get_user_by('login', 'admin');
          if (!$admin) { throw new RuntimeException('Playground administrator missing.'); }
          wp_set_password('${password}', $admin->ID);
          delete_transient('wpessential_activation_redirect_' . $admin->ID); ?>` },
      ],
    },
  });
});
test.afterAll(async () => { await site?.server?.close(); });

for (const [module, slug, title] of [
  ['fields', 'wpessential-fields&view=edit', '#wpessential-fields-group-title'],
  ['columns', 'wpessential-admin-columns', '#wpessential-columns-view-name'],
]) {
  test(module + ' shared panels in Playground', async ({page}) => {
    await page.goto(site.serverUrl + '/wp-login.php');
    await page.locator('#user_login').fill('admin');
    await page.locator('#user_pass').fill(password);
    await page.locator('#wp-submit').click();
    await expect(page.locator('#wpadminbar')).toBeAttached();
    const response = await page.goto(site.serverUrl + '/wp-admin/admin.php?page=' + slug);
    expect(response.status()).toBe(200);
    const form = page.locator('form[data-wpe-builder-workspace]');
    await expect(form.locator('.wpe-ui-editor-body')).toBeVisible();
    await expect(form.getByRole('button', {name: /^Cancel/})).toBeVisible();
    await expect(page.locator('#wpbody-content')).not.toContainText('Save, Query execution and source-owner mutation remain intentionally unavailable');
    const editor = form.locator(title);
    await editor.fill('Playground editor');
    if (module === 'fields') {
      await page.locator('#wpessential-fields-add-type').selectOption('text');
      await page.getByRole('button', {name:'Add field', exact:true}).click();
    } else {
      await page.getByRole('button', {name:'Add Column', exact:true}).click();
    }
    for (const [width, colorScheme] of [[1440, 'light'], [390, 'dark']]) {
      await page.emulateMedia({colorScheme});
      await page.setViewportSize({width, height: 900});
      await expect(form.locator('[data-wpe-builder-card="publishing"]')).toBeVisible();
      const workspace = form.locator('.wpe-ui-builder-workspace');
      await expect.poll(() => workspace.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({path: 'test-results/panels/' + module + '-' + colorScheme + '.png', fullPage:true});
      const upload = form.getByRole('button', {name:'Import JSON'});
      await upload.press('Enter');
      const dialog = page.getByRole('dialog');
      await dialog.locator('textarea').fill('{"format":"wrong","version":1,"payload":{}}');
      await dialog.getByRole('button', {name:'Preview import'}).click();
      await expect(dialog).toContainText('Wrong module or unsupported document version.');
      await expect(dialog.getByRole('button', {name:'Create draft'})).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(upload).toBeFocused();
      await expect(editor).toHaveValue('Playground editor');
    }
  });
}
