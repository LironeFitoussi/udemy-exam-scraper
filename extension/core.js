/**
 * UDEMY EXAM EXPORTER - Pure helpers (no DOM, no chrome APIs)
 * Loaded before content.js; also required by the node tests.
 */
(function (root) {
  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
  const IMAGE_MARKER = /!\[image\]\([^)]+\)/g;

  /**
   * Convert rich-text HTML to plain text, keeping images as ![image](url).
   * @param {string} html
   * @returns {string}
   */
  function htmlToText(html) {
    return String(html || '')
      .replace(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi, '\n![image]($1)\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|h[1-6]|pre)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      // Single pass, so "&amp;lt;" stays the literal text "&lt;"
      .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => ENTITIES[name])
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Map the texts marked correct by Udemy back to option indexes.
   * @param {{index: number, text: string}[]} options
   * @param {string[]} correctTexts
   * @returns {number[]}
   */
  function matchCorrect(options, correctTexts) {
    const plain = (text) => text.replace(IMAGE_MARKER, '').trim();
    return correctTexts
      .map((correct) => {
        const match =
          options.find((o) => o.text === correct) ||
          options.find((o) => plain(o.text).length >= 20 && plain(correct).includes(plain(o.text).slice(0, 30)));
        return match ? match.index : null;
      })
      .filter((index) => index !== null);
  }

  /**
   * Pick which answers to tick: one for single select, at least two for multi.
   * @param {number} count number of answers on screen
   * @param {boolean} isMulti
   * @param {() => number} [random]
   * @returns {number[]} positions in the answer list
   */
  function pickRandom(count, isMulti, random = Math.random) {
    if (!count) return [];
    if (!isMulti) return [Math.floor(random() * count)];
    const size = Math.min(count, Math.max(2, Math.floor(random() * (count - 1)) + 1));
    return [...Array(count).keys()].sort(() => random() - 0.5).slice(0, size);
  }

  /** @param {string} text @returns {string} */
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }

  /** Escape text and turn image markers and links back into elements. */
  function renderText(text) {
    return String(text || '')
      .split(/(!\[image\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s"<>]+)/)
      .map((part, i) => {
        if (i % 2 === 0) return escapeHtml(part).replace(/\n/g, '<br>');
        const image = part.match(/^!\[image\]\((.+)\)$/);
        if (image) return `<img src="${escapeHtml(image[1])}" alt="diagram" loading="lazy">`;
        const url = escapeHtml(part);
        return `<a href="${url}" target="_blank" rel="noopener">${url}</a>`;
      })
      .join('');
  }

  /**
   * Build a self-contained study page. Answers are hidden until opened.
   * @param {string} title
   * @param {object[]} questions
   * @returns {string}
   */
  function buildHtml(title, questions) {
    const cards = questions.map((q, i) => {
      const options = q.options.map((o) =>
        `<li${q.correct_answers.includes(o.index) ? ' class="correct"' : ''}>${renderText(o.text)}</li>`).join('');
      const type = q.question_type === 'multi_select' ? `Select ${q.correct_answers.length}` : 'Single answer';
      return `<section><h2>Q${i + 1} <small>${type}</small></h2><p>${renderText(q.question)}</p>
<ol type="A">${options}</ol>
<details><summary>Show answer</summary><p>${renderText(q.explanation)}</p></details></section>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body { font: 16px/1.6 system-ui, sans-serif; max-width: 860px; margin: 0 auto; padding: 16px; background: #f4f5f7; }
section { background: #fff; border-radius: 10px; padding: 20px; margin-bottom: 16px; }
h2 { font-size: 1.1rem; margin-top: 0; } small { color: #666; font-weight: normal; }
li { padding: 6px; border-radius: 6px; }
section:has(details[open]) li.correct { background: #e3f4e4; outline: 1px solid #4caf50; }
img { max-width: 100%; display: block; } summary { cursor: pointer; color: #5624d0; }
</style></head><body>
<h1>${escapeHtml(title)}</h1><p>${questions.length} questions</p>
${cards}
</body></html>`;
  }

  /** @param {string} title @returns {string} a safe file name without extension */
  function fileName(title) {
    const slug = String(title || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    return slug.slice(0, 100) || 'udemy-exam';
  }

  const core = { htmlToText, matchCorrect, pickRandom, escapeHtml, renderText, buildHtml, fileName };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.UEECore = core;
})(globalThis);
