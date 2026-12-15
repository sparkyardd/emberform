const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAnswer } = require('../.test-dist/lib/form/validation.js');

function question(type, options = [], required = false, cols) {
  return { id: 'q', title: 'Question', type, options, required, cols };
}

test('validates required fields and multi-select values', () => {
  const many = question('many', ['A', 'B'], true);
  assert.equal(validateAnswer(many, []), 'many');
  assert.equal(validateAnswer(many, ['A']), null);
  assert.equal(validateAnswer(many, ['A', 'A']), 'invalid');
  assert.equal(validateAnswer(many, ['Unknown']), 'invalid');
});

test('validates choice values against the configured options', () => {
  const one = question('one', ['Yes', 'No'], true);
  assert.equal(validateAnswer(one, 'Yes'), null);
  assert.equal(validateAnswer(one, 'Maybe'), 'invalid');
  assert.equal(validateAnswer(one, ''), 'required');
});

test('validates email, date and time values', () => {
  assert.equal(validateAnswer(question('email'), 'person@example.com'), null);
  assert.equal(validateAnswer(question('email'), 'not-an-email'), 'invalid');
  assert.equal(validateAnswer(question('date'), '2024-02-29'), null);
  assert.equal(validateAnswer(question('date'), '2024-02-31'), 'invalid');
  assert.equal(validateAnswer(question('date'), '0025-04-03'), null);
  assert.equal(validateAnswer(question('date'), '0000-04-03'), 'invalid');
  assert.equal(validateAnswer(question('time'), '23:59'), null);
  assert.equal(validateAnswer(question('time'), '24:00'), 'invalid');
});

test('validates scale and stars ranges', () => {
  assert.equal(validateAnswer(question('scale'), 10), null);
  assert.equal(validateAnswer(question('scale'), 0), 'invalid');
  assert.equal(validateAnswer(question('stars'), 5), null);
  assert.equal(validateAnswer(question('stars'), 6), 'invalid');
});

test('validates required grid rows and allowed columns', () => {
  const grid = question('grid', ['Row 1', 'Row 2'], true, ['A', 'B']);
  assert.equal(validateAnswer(grid, { 'Row 1': 'A' }), 'grid');
  assert.equal(validateAnswer(grid, { 'Row 1': 'A', 'Row 2': 'B' }), null);
  assert.equal(validateAnswer(grid, { 'Row 1': 'C', 'Row 2': 'B' }), 'invalid');

  const gridm = question('gridm', ['Row 1'], true, ['A', 'B']);
  assert.equal(validateAnswer(gridm, { 'Row 1': ['A', 'B'] }), null);
  assert.equal(validateAnswer(gridm, { 'Row 1': ['A', 'A'] }), 'invalid');
  assert.equal(validateAnswer(gridm, { 'Row 1': [] }), 'grid');
  assert.equal(validateAnswer(question('gridm', ['Row 1'], false, ['A']), { 'Row 1': [] }), null);
  assert.equal(validateAnswer(question('grid', ['Row 1'], false, ['A']), { 'Row 1': '' }), null);
});

test('allows blank optional answers but rejects invalid section answers', () => {
  assert.equal(validateAnswer(question('short'), ''), null);
  assert.equal(validateAnswer(question('file', [], true), ''), 'file');
  assert.equal(validateAnswer(question('section'), undefined), 'invalid');
});


test('validates new contact, numeric, NPS, consent and date-range field types', () => {
  assert.equal(validateAnswer(question('phone'), '+1 (415) 555-0123'), null);
  assert.equal(validateAnswer(question('phone'), 'phone!'), 'invalid');
  assert.equal(validateAnswer(question('url'), 'https://example.com/path'), null);
  assert.equal(validateAnswer(question('url'), 'javascript:alert(1)'), 'invalid');
  assert.equal(validateAnswer(question('number'), 42.5), null);
  assert.equal(validateAnswer(question('number'), Infinity), 'invalid');
  assert.equal(validateAnswer(question('nps'), 10), null);
  assert.equal(validateAnswer(question('nps'), 11), 'invalid');
  assert.equal(validateAnswer(question('consent', [], true), true), null);
  assert.equal(validateAnswer(question('consent', [], true), false), 'invalid');
  assert.equal(validateAnswer(question('consent', [], false), false), null);
  assert.equal(validateAnswer(question('daterange'), { start: '2026-03-01', end: '2026-03-05' }), null);
  assert.equal(validateAnswer(question('daterange'), { start: '2026-03-05', end: '2026-03-01' }), 'invalid');
});
