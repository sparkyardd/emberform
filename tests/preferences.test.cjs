const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '../lib/preferences.tsx'),
  'utf8',
);

function localeKeys(locale) {
  const marker = `  ${locale}: {`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `missing ${locale} dictionary`);
  const end = source.indexOf('\n  },', start);
  return [...source.slice(start, end).matchAll(/^    ([A-Za-z0-9_]+):/gm)]
    .map((match) => match[1])
    .sort();
}

test('Russian and English dictionaries expose the same translation keys', () => {
  assert.deepEqual(localeKeys('ru'), localeKeys('en'));
  assert.ok(localeKeys('ru').length >= 100);
});

test('language and appearance preferences persist and update the document root', () => {
  assert.match(source, /localStorage\.getItem\("emberform-locale"\)/);
  assert.match(source, /localStorage\.setItem\("emberform-locale"/);
  assert.match(source, /localStorage\.getItem\("emberform-ui-theme"\)/);
  assert.match(source, /localStorage\.setItem\("emberform-ui-theme"/);
  assert.match(source, /document\.documentElement\.dataset\.uiTheme\s*=\s*uiTheme/);
  assert.match(source, /document\.documentElement\.lang\s*=\s*locale/);
});

test('application language and theme controls are available on auth, dashboard and editor', () => {
  const controls = fs.readFileSync(path.join(__dirname, '../lib/ui/AppControls.tsx'), 'utf8');
  assert.match(controls, /setLocale\("ru"\)/);
  assert.match(controls, /setLocale\("en"\)/);
  assert.match(controls, /onClick=\{toggleTheme\}/);

  for (const file of [
    '../lib/auth/AuthScreen.tsx',
    '../lib/dashboard/DashboardScreen.tsx',
    '../lib/editor/components/EditorToolbar.tsx',
  ]) {
    assert.match(fs.readFileSync(path.join(__dirname, file), 'utf8'), /<AppControls/);
  }
});

test('light and dark application themes leave public form palettes independent', () => {
  const css = fs.readFileSync(path.join(__dirname, '../app/globals.css'), 'utf8');
  assert.match(css, /html\[data-ui-theme="light"\]\s*\{[^}]*--bg0:/s);
  assert.match(css, /html\[data-ui-theme="dark"\]\s*\{\s*color-scheme:\s*dark/);
  const formView = fs.readFileSync(path.join(__dirname, '../lib/form/FormView.tsx'), 'utf8');
  assert.match(formView, /"--card": theme\.card/);
  assert.match(formView, /"--ink": theme\.ink/);
  assert.match(formView, /"--bg": theme\.bg/);
});


test('theme switch uses vector sun and moon icons instead of text glyphs', () => {
  const controls = fs.readFileSync(path.join(__dirname, '../lib/ui/AppControls.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../app/globals.css'), 'utf8');

  assert.match(controls, /function ThemeIcon/);
  assert.match(controls, /mode=\{uiTheme === "dark" \? "sun" : "moon"\}/);
  assert.match(controls, /className="theme-icon"/);
  assert.doesNotMatch(controls, /[☾☼]/);
  assert.match(css, /\.theme-switch \.theme-icon\{[^}]*stroke-linecap:round/s);
  assert.match(css, /prefers-reduced-motion:reduce/);
});


test('NPS field label is localized and the public 0–10 scale fits without overlapping', () => {
  assert.match(source, /ru:\s*\{[\s\S]*?fieldNps:\s*"Оценка NPS \(0–10\)"/);
  assert.match(source, /en:\s*\{[\s\S]*?fieldNps:\s*"NPS score \(0–10\)"/);

  const css = fs.readFileSync(path.join(__dirname, '../app/globals.css'), 'utf8');
  assert.match(css, /\.stage \.nps-rate\s*\{[^}]*grid-template-columns:\s*repeat\(11,minmax\(0,1fr\)\)/);
  assert.match(css, /\.stage \.nps-rate label\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /\.stage \.nps-rate label\s*\{[^}]*width:\s*100%/);
});


test('selected language is loaded from and saved to the authenticated user profile', () => {
  assert.match(source, /db\.auth\.onAuthStateChange/);
  assert.match(source, /from\("user_preferences"\)[\s\S]*?select\("locale"\)/);
  assert.match(source, /from\("user_preferences"\)\.upsert\([\s\S]*?user_id:[\s\S]*?locale:/);
  assert.match(source, /onConflict:\s*"user_id"/);
  assert.match(source, /localeChangeVersion/);
  assert.match(source, /localePendingSave/);
  assert.match(source, /localStorage\.setItem\("emberform-locale"/);
});
