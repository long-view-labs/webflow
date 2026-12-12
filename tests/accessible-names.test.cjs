const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

test("only unnamed insurance links and provider frames receive labels, without navigation changes", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: "block" });
  await page.route("**/*", (route) => route.abort());
  const image = '<img class="logos_image-2" alt="">';
  await page.setContent(`<!doctype html>
    <base href="https://www.nourish.com/">
    <a href="/insurance-dietitians/medicare?insurance=Medicare&utm_medium=fixture">${image}</a>
    <a aria-label="Keep" href="/insurance-dietitians/cigna">${image}</a>
    <a href="/insurance-dietitians/cigna">${image}Existing copy</a>
    <a href="/insurance-dietitians/unknown">${image}</a>
    <a href="#">${image}</a>
    <iframe class="lazyload" data-src="https://signup.nourish.com/providers?utm_source=fixture"></iframe>
    <iframe class="lazyload" data-src="https://signup.usenourish.com/providers/" title="Keep"></iframe>
    <iframe class="lazyload" data-src="https://signup.nourish.com/providers/other"></iframe>`);
  // Give this fixture a normal origin without loading any live resource.
  const html = await page.content();
  await page.route("https://www.nourish.com/fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: html }));
  await page.goto("https://www.nourish.com/fixture");
  const targets = () => page.locator("a, iframe").evaluateAll((els) =>
    els.map((el) => [el.getAttribute("href"), el.dataset.src, el.getAttribute("src")]));
  const before = await targets();
  await page.addScriptTag({ path: path.join(__dirname, "..", "footer.js") });
  assert.deepEqual(await page.locator("a").evaluateAll((els) =>
    els.map((el) => el.getAttribute("aria-label"))), ["Medicare", "Keep", null, null, null]);
  assert.deepEqual(await page.locator("iframe").evaluateAll((els) =>
    els.map((el) => el.getAttribute("title"))), ["Nourish dietitian directory", "Keep", null]);
  assert.deepEqual(await targets(), before);
});
