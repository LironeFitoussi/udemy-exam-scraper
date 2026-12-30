const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');

test('htmlToText keeps paragraphs, images and literal entities', () => {
  assert.equal(
    core.htmlToText('<p>Use &lt;b&gt; &amp;lt;</p><img alt="x" src="https://a/b.png"><p>End<br>here</p>'),
    'Use <b> &lt;\n\n![image](https://a/b.png)\nEnd\nhere'
  );
});

test('matchCorrect maps correct texts to option indexes', () => {
  const options = [{ index: 0, text: 'Use Amazon Athena to query S3 directly' }, { index: 1, text: 'No' }];
  assert.deepEqual(core.matchCorrect(options, ['No']), [1]);
  assert.deepEqual(core.matchCorrect(options, ['Use Amazon Athena to query S3 directly (more)']), [0]);
  assert.deepEqual(core.matchCorrect(options, ['unknown']), []);
});

test('pickRandom picks one for single and at least two for multi', () => {
  assert.equal(core.pickRandom(4, false).length, 1);
  for (const r of [0, 0.5, 0.999]) {
    const picked = core.pickRandom(5, true, () => r);
    assert.ok(picked.length >= 2 && picked.length <= 5);
    assert.equal(new Set(picked).size, picked.length);
  }
  assert.deepEqual(core.pickRandom(0, true), []);
});

test('buildHtml escapes page text and marks correct answers', () => {
  const html = core.buildHtml('A <x>', [{
    question: '<script>alert(1)</script> https://a.com/"onerror=1',
    question_type: 'single_select',
    options: [{ index: 0, text: 'wrong' }, { index: 1, text: 'right' }],
    correct_answers: [1],
    explanation: null,
  }]);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('"onerror'));
  assert.ok(html.includes('<li class="correct">right</li>'));
  assert.ok(html.includes('<li>wrong</li>'));
});

test('fileName removes characters that are illegal on Windows', () => {
  assert.equal(core.fileName('AWS: Exam 1/2?'), 'AWS Exam 1 2');
  assert.equal(core.fileName(''), 'udemy-exam');
});
