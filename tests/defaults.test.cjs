const test = require('node:test');
const assert = require('node:assert/strict');
const { blank, game, THEMES } = require('../.test-dist/lib/form/defaults.js');

test('game template is localized in Russian without changing its structure', () => {
  const form = game();

  assert.equal(form.title, 'Отправить свою игру');
  assert.equal(form.about, '');
  assert.equal(form.thanks, 'Ответ отправлен. Спасибо!');

  assert.deepEqual(
    form.questions.map((question) => question.title),
    [
      'Ваше имя',
      'Электронная почта',
      'Откуда вы?',
      'Название студии',
      'Сколько человек в команде?',
      'Название игры',
      'Описание игры',
      'Платформы',
      'Жанр',
      'Количество игроков',
      'Что вы ищете?',
      'Ссылка на видео игры',
      'Ссылка на сборку игры',
    ],
  );

  assert.deepEqual(
    form.questions[7].options,
    ['ПК', 'Xbox', 'PlayStation', 'Nintendo Switch', 'Кроссплатформенная игра'],
  );
  assert.deepEqual(
    form.questions[9].options,
    ['Одиночная игра', 'Кооператив', 'Мультиплеер'],
  );
  assert.deepEqual(
    form.questions.map((question) => question.required),
    [true, true, false, false, false, true, false, true, false, false, false, false, false],
  );
  assert.equal(form.questions[0].type, 'short');
  assert.equal(form.questions[1].type, 'email');
  assert.equal(form.questions[6].type, 'long');
  assert.equal(form.questions[7].type, 'many');
  assert.equal(form.questions.length, 13);
});


function relativeLuminance(hex) {
  const channels = [1, 3, 5].map(
    (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );

  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(first, second) {
  const values = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a,
  );
  return (values[0] + 0.05) / (values[1] + 0.05);
}


test('new blank forms keep the original dark Sparkyard palette by default', () => {
  const form = blank();
  assert.deepEqual(
    { bg: form.theme.bg, card: form.theme.card, ink: form.theme.ink, accent: form.theme.accent },
    { bg: '#101117', card: '#1c2029', ink: '#f0f0ed', accent: '#e9e4d8' },
  );
});

test('Sparkyard has distinct Black and Light presets with the intended palettes', () => {
  assert.deepEqual(
    Object.keys(THEMES).filter((name) => name.startsWith('Sparkyard ')),
    ['Sparkyard Black', 'Sparkyard Light'],
  );

  assert.deepEqual(
    {
      bg: THEMES['Sparkyard Black'].bg,
      card: THEMES['Sparkyard Black'].card,
      ink: THEMES['Sparkyard Black'].ink,
      accent: THEMES['Sparkyard Black'].accent,
    },
    { bg: '#101117', card: '#1c2029', ink: '#f0f0ed', accent: '#e9e4d8' },
  );

  assert.deepEqual(
    {
      bg: THEMES['Sparkyard Light'].bg,
      card: THEMES['Sparkyard Light'].card,
      ink: THEMES['Sparkyard Light'].ink,
      accent: THEMES['Sparkyard Light'].accent,
    },
    { bg: '#f6f5f1', card: '#ffffff', ink: '#22231f', accent: '#22231f' },
  );
});

test('design presets have readable contrast and clearly separated surfaces', () => {
  assert.ok(
    Object.keys(THEMES).length >= 10,
    'the editor should offer a useful range of presets',
  );

  for (const [name, preset] of Object.entries(THEMES)) {
    for (const key of ['bg', 'card', 'ink', 'accent']) {
      assert.match(
        preset[key],
        /^#[0-9a-f]{6}$/,
        `${name}.${key} must be a six-digit hex color`,
      );
    }

    assert.ok(
      contrastRatio(preset.bg, preset.ink) >= 7,
      `${name}: text must remain highly readable on the page background`,
    );
    assert.ok(
      contrastRatio(preset.card, preset.ink) >= 7,
      `${name}: text must remain highly readable on cards`,
    );
    assert.ok(
      contrastRatio(preset.accent, preset.card) >= 4.5,
      `${name}: accent buttons must contrast with their foreground`,
    );
    assert.ok(
      contrastRatio(preset.accent, preset.bg) >= 4.5,
      `${name}: accent borders and highlights must be visible on the page`,
    );
    assert.ok(
      contrastRatio(preset.bg, preset.card) >= 1.08,
      `${name}: cards must remain visually distinct from the page`,
    );
  }
});

test('game template is fully localized in English with the same required fields and question types', () => {
  const form = game('en');

  assert.equal(form.title, 'Submit your game');
  assert.equal(form.thanks, 'Your submission has been received. Thank you!');
  assert.deepEqual(
    form.questions.map((question) => question.title),
    [
      'Your name',
      'Contact email',
      'Where are you from?',
      'Studio name',
      'How many people are on your team?',
      'Game name',
      'Game description',
      'Platforms',
      'Genre',
      'How many players?',
      'What are you looking for?',
      'Game video link',
      'Game build link',
    ],
  );
  assert.deepEqual(
    form.questions[7].options,
    ['PC', 'Xbox', 'PlayStation', 'Nintendo Switch', 'Cross-platform'],
  );
  assert.deepEqual(
    form.questions[9].options,
    ['Single-player', 'Co-op', 'Multiplayer'],
  );
  assert.deepEqual(
    form.questions.map((question) => question.required),
    [true, true, false, false, false, true, false, true, false, false, false, false, false],
  );
  assert.equal(form.questions.length, 13);
});

test('blank form defaults are localized', () => {
  const ru = require('../.test-dist/lib/form/defaults.js').blank('ru');
  const en = require('../.test-dist/lib/form/defaults.js').blank('en');
  assert.equal(ru.title, 'Новая форма');
  assert.equal(en.title, 'New form');
  assert.equal(en.questions[0].title, 'New question');
});
