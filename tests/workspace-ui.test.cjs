const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('folders can be deleted without deleting their forms', () => {
  const page = read('app/page.tsx');
  const dashboard = read('lib/dashboard/DashboardScreen.tsx');
  const schema = read('supabase.sql');

  assert.match(page, /from\("form_folders"\)\.delete\(\)\.eq\("id", folder\.id\)/);
  assert.match(page, /workspace: \{ \.\.\.workspace, folder_id: null \}/);
  assert.match(dashboard, /className="folder-remove"/);
  assert.match(dashboard, /Формы останутся и переместятся в «Без папки»/);
  assert.match(schema, /folder_id uuid references public\.form_folders on delete set null/i);
});

test('dashboard cards and form actions share the theme surface colors', () => {
  const styles = read('app/globals.css');

  assert.match(styles, /\.template-tile\{[^}]*background:var\(--bg0\)/);
  assert.match(styles, /\.mini-action\{[^}]*background:var\(--bg0\)/);
  assert.match(styles, /\.workspace-search-row>select\{background-color:var\(--bg1\)\}/);
  assert.match(styles, /\.workspace-search\{[^}]*background:var\(--bg1\)/);
  assert.match(styles, /\.workspace-search-row>\.btn\.sm\{[^}]*background:var\(--bg1\)/);
  assert.match(styles, /html\[data-ui-theme="light"\]\{[^}]*color-scheme:light/s);
  assert.match(styles, /html\[data-ui-theme="dark"\]\{color-scheme:dark\}/);
});
