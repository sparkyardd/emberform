const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildFormPages,
  getNextFormPageIndex,
  sectionHasQuestionsAfter,
} = require('../.test-dist/lib/form/branching.js');
const { sanitizeJumps } = require('../.test-dist/lib/editor/form-data.js');

function makeQuestion(id, type = 'short', options = [], jump) {
  return { id, title: id, type, required: false, options, jump };
}

test('builds pages around sections in the normal mode', () => {
  const questions = [
    makeQuestion('q1'),
    makeQuestion('section-2', 'section'),
    makeQuestion('q2'),
    makeQuestion('q3'),
    makeQuestion('section-3', 'section'),
    makeQuestion('q4'),
  ];
  const pages = buildFormPages(questions, false);
  assert.deepEqual(pages.map((page) => page.id), ['', 'section-2', 'section-3']);
  assert.deepEqual(pages.map((page) => page.questions.map((q) => q.id)), [
    ['q1'], ['q2', 'q3'], ['q4'],
  ]);
});

test('builds one-question pages while preserving the first section id', () => {
  const questions = [
    makeQuestion('q1'),
    makeQuestion('q2'),
    makeQuestion('section-2', 'section'),
    makeQuestion('q3'),
    makeQuestion('q4'),
  ];
  const pages = buildFormPages(questions, true);
  assert.deepEqual(pages.map((page) => page.id), ['', '', 'section-2', '']);
  assert.deepEqual(pages.map((page) => page.questions.map((q) => q.id)), [
    ['q1'], ['q2'], ['q3'], ['q4'],
  ]);
});

test('uses the first selected branch on a page', () => {
  const questions = [
    makeQuestion('q1', 'one', ['A', 'B'], { A: 'section-3' }),
    makeQuestion('q2', 'select', ['A', 'B'], { B: 'section-2' }),
    makeQuestion('section-2', 'section'),
    makeQuestion('q3'),
    makeQuestion('section-3', 'section'),
    makeQuestion('q4'),
  ];
  const pages = buildFormPages(questions, false);
  assert.equal(getNextFormPageIndex(pages, 0, { q1: 'A', q2: 'B' }), 2);
});

test('a branch to end completes the form immediately', () => {
  const questions = [
    makeQuestion('q1', 'one', ['Finish', 'Continue'], { Finish: 'end' }),
    makeQuestion('section-2', 'section'),
    makeQuestion('q2'),
  ];
  const pages = buildFormPages(questions, false);
  assert.equal(getNextFormPageIndex(pages, 0, { q1: 'Finish' }), pages.length);
  assert.equal(getNextFormPageIndex(pages, 0, { q1: 'Continue' }), 1);
});

test('removes jumps to empty sections and keeps only later visible targets', () => {
  const questions = [
    makeQuestion('q1', 'one', ['Empty', 'Valid', 'Finish'], {
      Empty: 'empty-section',
      Valid: 'valid-section',
      Finish: 'end',
      RemovedOption: 'valid-section',
    }),
    makeQuestion('empty-section', 'section'),
    makeQuestion('valid-section', 'section'),
    makeQuestion('q2'),
  ];
  assert.equal(sectionHasQuestionsAfter(questions, 1), false);
  assert.equal(sectionHasQuestionsAfter(questions, 2), true);
  const sanitized = sanitizeJumps(questions);
  assert.deepEqual(sanitized[0].jump, {
    Valid: 'valid-section',
    Finish: 'end',
  });
});

test('ignores a stale or unreachable jump and advances normally', () => {
  const pages = buildFormPages([
    makeQuestion('q1', 'one', ['Go'], { Go: 'not-a-page' }),
    makeQuestion('q2'),
  ], false);
  assert.equal(getNextFormPageIndex(pages, 0, { q1: 'Go' }), 1);
});
