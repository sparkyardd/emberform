const test = require('node:test');
const assert = require('node:assert/strict');
const { isInternalNavigationTarget } = require('../.test-dist/lib/ui/navigation.js');

const current = 'https://emberform.app/f/form-123';

test('enables a loading transition for internal route changes', () => {
  assert.equal(isInternalNavigationTarget('https://emberform.app/', current), true);
  assert.equal(isInternalNavigationTarget('/e/form-123', current), true);
  assert.equal(isInternalNavigationTarget('/?view=forms', 'https://emberform.app/'), true);
});

test('does not intercept external destinations', () => {
  assert.equal(isInternalNavigationTarget('https://example.com/', current), false);
  assert.equal(isInternalNavigationTarget('mailto:hello@example.com', current), false);
});

test('does not intercept the current route or hash-only navigation', () => {
  assert.equal(isInternalNavigationTarget(current, current), false);
  assert.equal(
    isInternalNavigationTarget('https://emberform.app/f/form-123#question-2', current),
    false,
  );
});

test('handles relative links and rejects malformed urls safely', () => {
  assert.equal(isInternalNavigationTarget('../', current), true);
  assert.equal(isInternalNavigationTarget('http://[', current), false);
});

test('mounts the shared loader globally and reuses the existing spinner design', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const layout = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
  const component = fs.readFileSync(path.join(root, 'lib/ui/NavigationLoading.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'app/globals.css'), 'utf8');

  assert.match(layout, /<NavigationLoading\s*\/>/);
  assert.match(component, /className="spinner"/);
  assert.match(styles, /\.navigation-loading[\s\S]*?background:var\(--bg0\)/);
});

test('uses the shared transition for form creation and deletion redirects', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const dashboard = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8');
  const editor = fs.readFileSync(path.join(root, 'app/e/[id]/page.tsx'), 'utf8');

  assert.match(dashboard, /navigateWithLoading\("\/e\/" \+ result\.data\.id\)/);
  assert.match(editor, /navigateWithLoading\("\/"\)/);
  assert.doesNotMatch(dashboard, /window\.location\.href\s*=/);
  assert.doesNotMatch(editor, /window\.location\.href\s*=/);
});
