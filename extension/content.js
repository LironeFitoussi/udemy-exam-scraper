/**
 * UDEMY EXAM EXPORTER - Content Script
 * Walks through a Udemy practice test in Practice mode and saves every
 * question with its correct answers and explanation. Nothing leaves the browser.
 */
(() => {
  const core = globalThis.UEECore;

  // Configuration
  const CONFIG = {
    START_BTN_SELECTOR: 'button[data-purpose="start-quiz"]',
    START_BTN_TEXTS: ['Retake test', 'Begin test'],
    MODE_CARD_SELECTOR: '[class*="mode-card--mode-card--"]',
    MODE_TEXT: 'Practice mode',
    QUESTION_SELECTOR: '#question-prompt',
    ANSWER_INPUT_SELECTOR: 'input[name="answer"]',
    SUBMIT_SELECTOR: 'button[data-purpose="submit-answer"], button[data-purpose="check-answer"]',
    RESULT_SELECTOR: '[class*="question-result--question-result"]',
    ANSWER_PANE_SELECTOR: '[data-purpose="answer"]',
    CORRECT_PANE_CLASS: 'answer-result-pane--answer-correct--',
    ANSWER_BODY_SELECTOR: '[class*="answer-body"], [data-purpose*="rich-text-viewer"]',
    EXPLANATION_SELECTOR: '#overall-explanation',
    NEXT_SELECTOR: 'button[data-purpose="go-to-next-question"]',
    NEXT_TEXT: 'Next question',
    COURSE_TITLE_SELECTOR: '[data-purpose="course-header-title"]',
    PANEL_ID: 'udemy-exam-exporter',
    MAX_QUESTIONS: 500,
    TIMEOUT: 20000,
  };

  const state = { running: false, stopRequested: false, results: [] };

  const log = (...args) => console.log('[UEE]', ...args);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const buttonByText = (texts) => $$('button').find((b) => texts.includes(b.innerText?.trim()));
  const richText = (el) => (el ? core.htmlToText(el.innerHTML) : '');
  const questionPrompt = () => $(`${CONFIG.QUESTION_SELECTOR} [data-purpose*="rich-text-viewer"]`) || $(CONFIG.QUESTION_SELECTOR);

  /**
   * Poll until the check returns a truthy value.
   * @returns {Promise<*>} the value, or null on timeout or Stop
   */
  async function waitFor(check, timeout = CONFIG.TIMEOUT) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline && !state.stopRequested) {
      const value = check();
      if (value) return value;
      await sleep(50);
    }
    return null;
  }

  /**
   * Get to the first question. The screens before it (results, mode choice,
   * instructions) differ per test, so click whichever one shows up next.
   */
  async function openFirstQuestion() {
    const clicked = new Set();
    const nextStep = () => {
      if ($(CONFIG.QUESTION_SELECTOR) && $(CONFIG.ANSWER_INPUT_SELECTOR)) return 'question';
      const card = $$(CONFIG.MODE_CARD_SELECTOR).find((el) => el.innerText?.includes(CONFIG.MODE_TEXT));
      const button = card || $(CONFIG.START_BTN_SELECTOR) || buttonByText(CONFIG.START_BTN_TEXTS);
      return button && !clicked.has(button) ? button : null;
    };
    let step = await waitFor(nextStep);
    while (step && step !== 'question') {
      clicked.add(step);
      step.click();
      step = await waitFor(nextStep);
    }
    return step === 'question';
  }

  /** @returns {{index: number, text: string}[]} the answers on screen */
  function readOptions() {
    return $$(CONFIG.ANSWER_INPUT_SELECTOR)
      .map((input) => {
        const body = $(`label[for="${input.id}"]`)?.querySelector(CONFIG.ANSWER_BODY_SELECTOR);
        return { index: Number(input.dataset.index), text: richText(body) };
      })
      .filter((option) => option.text);
  }

  /** Tick random answers and submit, so Udemy reveals the correct ones. */
  async function answerRandomly() {
    const inputs = $$(CONFIG.ANSWER_INPUT_SELECTOR);
    for (const position of core.pickRandom(inputs.length, inputs[0]?.type === 'checkbox')) {
      $(`label[for="${inputs[position].id}"]`)?.click();
      await sleep(80); // let React register each click
    }
    const submit = await waitFor(() => {
      const button = $(CONFIG.SUBMIT_SELECTOR);
      return button && !button.disabled ? button : null;
    }, 2000);
    (submit || $(CONFIG.SUBMIT_SELECTOR))?.click();
  }

  /** Answer the current question and return it with the revealed solution. */
  async function scrapeQuestion() {
    const question = richText(questionPrompt());
    const options = readOptions();
    if (!question || !options.length) return null;
    const isMulti = $(CONFIG.ANSWER_INPUT_SELECTOR).type === 'checkbox';

    if (!$(CONFIG.RESULT_SELECTOR)) await answerRandomly();
    if (!(await waitFor(() => $(CONFIG.RESULT_SELECTOR), 8000))) return null;

    const correctTexts = $$(CONFIG.ANSWER_PANE_SELECTOR)
      .filter((pane) => pane.className.includes(CONFIG.CORRECT_PANE_CLASS))
      .map((pane) => richText(pane.querySelector(CONFIG.ANSWER_BODY_SELECTOR)));

    return {
      question,
      question_type: isMulti ? 'multi_select' : 'single_select',
      options,
      correct_answers: core.matchCorrect(options, correctTexts),
      explanation: richText($(CONFIG.EXPLANATION_SELECTOR)) || null,
    };
  }

  /** Click Next and wait for a different question. @returns {Promise<boolean>} */
  async function goToNextQuestion() {
    const next = $(CONFIG.NEXT_SELECTOR) || buttonByText([CONFIG.NEXT_TEXT]);
    if (!next) return false;
    const before = richText(questionPrompt());
    await waitFor(() => !next.disabled, 3000);
    next.click();
    return Boolean(await waitFor(() => {
      const now = richText(questionPrompt());
      return now && now !== before && $(CONFIG.ANSWER_INPUT_SELECTOR) && !$(CONFIG.RESULT_SELECTOR);
    }, 8000));
  }

  /**
   * Run the whole test.
   * @param {(message: string) => void} report progress callback
   */
  async function scrapeExam(report) {
    state.results = [];
    state.stopRequested = false;
    if (!(await openFirstQuestion())) {
      report('Could not open a question. Open the practice test page and try again.');
      return;
    }
    let reason = 'Done';
    while (state.results.length < CONFIG.MAX_QUESTIONS) {
      const item = await scrapeQuestion();
      if (!item) { reason = 'Stopped: could not read this question'; break; }
      state.results.push(item);
      log(`Q${state.results.length} saved, correct: [${item.correct_answers}]`);
      report(`Saved ${state.results.length} questions...`);
      if (state.stopRequested || !(await goToNextQuestion())) break;
    }
    if (state.stopRequested) reason = 'Stopped';
    const missing = state.results.filter((q) => !q.correct_answers.length).length;
    report(`${reason}. ${state.results.length} questions` + (missing ? `, ${missing} without a detected answer.` : '.'));
  }

  function examTitle() {
    return $(CONFIG.COURSE_TITLE_SELECTOR)?.innerText?.trim() || document.title.replace(/\s*\|\s*Udemy.*$/, '');
  }

  function download(content, type, extension) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    Object.assign(document.createElement('a'), { href: url, download: `${core.fileName(examTitle())}.${extension}` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function createPanel() {
    const panel = document.createElement('div');
    panel.id = CONFIG.PANEL_ID;
    panel.innerHTML = `
      <strong>Exam Exporter</strong>
      <p data-role="status">Starts a new attempt in Practice mode and answers at random.</p>
      <button data-role="start">Export this test</button>
      <button data-role="stop" hidden>Stop</button>
      <button data-role="json" hidden>Download JSON</button>
      <button data-role="html" hidden>Download HTML</button>`;
    const part = (role) => panel.querySelector(`[data-role="${role}"]`);
    const report = (message) => { part('status').textContent = message; log(message); };

    part('start').addEventListener('click', async () => {
      if (state.running) return;
      state.running = true;
      part('start').hidden = part('json').hidden = part('html').hidden = true;
      part('stop').hidden = false;
      report('Working... keep this tab open.');
      try {
        await scrapeExam(report);
      } catch (error) {
        console.error('[UEE]', error);
        report(`Error: ${error.message}`);
      } finally {
        state.running = false;
        part('stop').hidden = true;
        part('start').hidden = false;
        part('json').hidden = part('html').hidden = !state.results.length;
      }
    });
    part('stop').addEventListener('click', () => { state.stopRequested = true; });
    part('json').addEventListener('click', () => download(JSON.stringify(state.results, null, 2), 'application/json', 'json'));
    part('html').addEventListener('click', () => download(core.buildHtml(examTitle(), state.results), 'text/html', 'html'));
    return panel;
  }

  // Udemy is a single-page app: show the panel only while a quiz URL is open
  function syncPanel() {
    const panel = document.getElementById(CONFIG.PANEL_ID);
    const onQuiz = location.pathname.includes('/learn/quiz/');
    if (onQuiz && !panel) document.body.appendChild(createPanel());
    if (!onQuiz && panel && !state.running) panel.remove();
  }

  setInterval(syncPanel, 1000);
  syncPanel();
})();
