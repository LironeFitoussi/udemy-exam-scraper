# Udemy Exam Exporter (Chrome extension)

Saves the questions, answers and explanations of a Udemy practice test as JSON or HTML for offline study. Everything stays in your browser. For personal use: Udemy course content belongs to its authors, so don't redistribute exports.

## Install
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this `extension/` folder.

## Use
1. Open a practice test in a course you are enrolled in.
2. In the **Exam Exporter** box (bottom right) click **Export this test**.
3. Keep the tab open, then click **Download JSON** or **Download HTML**.

**Note:** exporting starts a real attempt in Practice mode and answers at random, so it appears in your Udemy attempt history.

## Tests
`node --test` (run inside `extension/`)
