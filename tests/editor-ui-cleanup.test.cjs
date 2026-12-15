const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) =>
  fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('404 page reuses the existing Emberform layout without extra copy or decoration', () => {
  const page = read('app/not-found.tsx');

  assert.match(page, /className="center-state"/);
  assert.match(page, /className="auth-title">404<\/h1>/);
  assert.match(page, /className="btn primary" href="\/"/);
  assert.match(page, /На главную/);
  assert.doesNotMatch(page, /not-found-grid|not-found-glow|not-found-description|not-found-foot|Ошибка|потерялась/);
});

test('co-author field and preview heading are absent from the editor UI', () => {
  const questionsEditor = read('lib/editor/components/QuestionsEditor.tsx');
  const editorPage = read('app/e/[id]/page.tsx');
  const styles = read('app/globals.css');

  assert.doesNotMatch(questionsEditor, /Соавторы|Почта — с новой строки|onChangePrivateEditors/);
  assert.doesNotMatch(editorPage, /preview-bar|Предпросмотр|onChangePrivateEditors/);
  assert.doesNotMatch(styles, /\.preview-bar/);
});

test('editor loading state uses the same spinner-only presentation without the Emberform wordmark', () => {
  const editorPage = read('app/e/[id]/page.tsx');
  const loadingBranch = editorPage.match(/if \(!data\) \{([\s\S]*?)\n  \}\n\n  const set/);

  assert.ok(loadingBranch, 'missing editor loading branch');
  assert.match(loadingBranch[1], /className="center-state"/);
  assert.match(loadingBranch[1], /className="spinner"/);
  assert.doesNotMatch(loadingBranch[1], /className="brand"|emberform/);
});


test('editor preview offers only desktop and mobile sizes', () => {
  const editorPage = read('app/e/[id]/page.tsx');
  const styles = read('app/globals.css');
  const readme = read('README.md');

  assert.match(editorPage, /useState<"desktop" \| "mobile">\("desktop"\)/);
  assert.match(editorPage, /setPreviewMode\("desktop"\)/);
  assert.match(editorPage, /setPreviewMode\("mobile"\)/);
  assert.doesNotMatch(editorPage, /tablet|Планшет/i);
  assert.doesNotMatch(styles, /preview-tablet/);
  assert.match(readme, /ПК и телефона/);
});

test('folder creation uses the shared SVG plus icon', () => {
  const dashboard = read('lib/dashboard/DashboardScreen.tsx');

  assert.ok(dashboard.includes('<Icon name="plus" size={16} />'));
  assert.doesNotMatch(dashboard, /\+ Папка|\+ Folder/);
});


test('workspace settings omit the custom-domain control while preserving existing domain data', () => {
  const panel = read('lib/editor/components/SettingsPanel.tsx');
  const saveWorkspace = panel.match(/async function saveWorkspace\(event: FormEvent\) \{([\s\S]*?)\n  \}/);

  assert.ok(saveWorkspace, 'missing workspace save handler');
  assert.doesNotMatch(panel, /Собственный домен|Custom domain|forms\.example\.com|Для собственного домена|Add this hostname/);
  assert.match(panel, /custom_slug/);
  assert.doesNotMatch(saveWorkspace[1], /custom_domain/);
  assert.match(saveWorkspace[1], /public_visible: workspace\.public_visible/);
});

test('member invitation controls have consistent sizing and stack on narrow screens', () => {
  const styles = read('app/globals.css');

  assert.match(styles, /\.member-invite\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(160px,190px\) minmax\(128px,auto\);align-items:stretch;gap:10px;width:100%\}/);
  assert.match(styles, /\.member-invite input\{width:100%;height:42px/);
  assert.match(styles, /\.member-invite select\{height:42px/);
  assert.match(styles, /\.member-invite \.btn\{height:42px;min-height:42px/);
  assert.match(styles, /@media\(max-width:640px\)[\s\S]*?\.member-invite\{grid-template-columns:minmax\(0,1fr\);gap:9px\}/);
});


test('API key creation uses a separate two-column layout from member invitations', () => {
  const panel = read('lib/editor/components/SettingsPanel.tsx');
  const styles = read('app/globals.css');

  assert.match(panel, /className="api-key-create" onSubmit=\{createApiKey\}/);
  assert.match(styles, /\.api-key-create\{display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
  assert.match(styles, /\.api-key-create input\{width:100%;height:42px/);
});
