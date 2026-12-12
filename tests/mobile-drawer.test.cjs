// Exercise the actual footer in a local fixture. The closed drawer is off screen
// by transform, as in Webflow, so visibility checks alone cannot protect focus.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

test("mobile drawer keeps hidden controls out of Tab order and restores focus", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    offline: true,
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  await page.route("**/*", (route) => route.abort());
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const wordmark = '<span class="logo-embed"><svg aria-hidden="true" width="20" height="20"></svg></span>';
  await page.setContent(`<!doctype html>
    <style>
      .nav_mobile-menu { transform: translateX(100%) }
      @media(min-width:1126px) { .toggle-menu-2 { display:none } }
    </style>
    <body style="overflow:auto">
      <div class="nav-2">
        <div class="nav_logo-wrap"><a href="/" class="logo w-nav-brand">${wordmark}</a></div>
        <a id="mobile-nav-getstarted" href="/start">Get started</a>
        <div class="toggle-menu-2">☰</div>
        <nav class="nav_mobile-menu">
          <a id="first" href="/find">Find a dietitian</a>
          <a id="last" href="/login">Login</a>
          <a href="/hidden" hidden>Hidden</a>
        </nav>
      </div>
      <a id="content" href="/blog">Blog</a>
      <div class="nav-2">
        <div class="nav_logo-wrap"><a href="/" class="logo w-nav-brand" aria-label="Existing label">${wordmark}</a></div>
      </div>
      <div class="nav-2" hidden>
        <div class="toggle-menu-2">☰</div>
        <nav class="nav_mobile-menu"><a href="/other">Other</a></nav>
      </div>
    </body>`);
  await page.addScriptTag({ path: path.join(__dirname, "..", "footer.js") });
  const key = (name) => page.keyboard.press(name);
  const focusIs = async (selector) =>
    assert.equal(await page.locator(selector + ":focus").count(), 1, selector);
  const toggle = page.getByRole("button", { name: "Menu" }).first();
  const drawer = page.locator(".nav_mobile-menu").first();
  const cta = page.locator("#mobile-nav-getstarted");
  const check = async (open) => {
    assert.equal(await toggle.getAttribute("aria-expanded"), String(open));
    assert.equal(await drawer.evaluate((el) => el.inert), !open);
    assert.equal(await cta.evaluate((el) => el.inert), open);
    assert.equal(await page.evaluate(() => document.body.style.overflow), open ? "hidden" : "auto");
  };
  await check(false);
  assert.equal(await page.locator(".logo").last().getAttribute("aria-label"), "Existing label");
  assert.ok(await drawer.getAttribute("id"));
  assert.equal(await toggle.getAttribute("aria-controls"), await drawer.getAttribute("id"));
  await key("Tab");
  await focusIs(".logo");
  assert.equal(await page.getByRole("link", { name: "Nourish home" }).count(), 1);
  await key("Tab");
  await focusIs("#mobile-nav-getstarted");
  await key("Tab");
  await focusIs(".toggle-menu-2");
  await key("Tab");
  await focusIs("#content");
  await key("Shift+Tab");
  await key("Enter");
  await check(true);
  await key("Tab");
  await focusIs("#first");
  await key("Shift+Tab");
  await key("Shift+Tab");
  await focusIs("#last");
  await key("Tab");
  await focusIs(".toggle-menu-2");
  await key("Tab");
  await key("Escape");
  await check(false);
  await focusIs(".toggle-menu-2");
  await key("Space");
  await check(true);
  await toggle.click();
  await check(false);

  // A second experiment variant may be revealed after the footer runs.
  await page.locator(".nav-2").last().evaluate((el) => { el.hidden = false; });
  const other = page.locator(".toggle-menu-2[aria-controls]").nth(1);
  await other.waitFor({ timeout: 3000 });
  assert.notEqual(await other.getAttribute("aria-controls"), await drawer.getAttribute("id"));
  await other.click();
  assert.equal(await other.getAttribute("aria-expanded"), "true");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(() => document.body.style.overflow === "auto");
  assert.equal(await other.getAttribute("aria-expanded"), "false");
  assert.deepEqual(errors, []);
});
