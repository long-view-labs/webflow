const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const fs = require("node:fs");
const { routes } = require("./vercel.json");

// Simulate the subset of Vercel routes used here. Check the deployed responses separately.
function responseFor(host, pathname) {
  const headers = {};
  for (const rule of routes) {
    const pattern = new RegExp("^" + rule.src);
    if (!pattern.test(pathname)) continue;
    if (rule.has?.some(condition => condition.value.ninc.includes(host))) continue;
    Object.assign(headers, rule.headers);
    if (rule.continue) continue;
    if (!rule.dest) return { status: rule.status, headers };
    const file = pathname.replace(pattern, rule.dest);
    return { status: rule.status ?? 200, headers, path: path.join(__dirname, file) };
  }
  assert.fail("No route for " + pathname);
}

const legalPaths = [
  "/privacy", "/terms", "/nondiscrimination-notice", "/notice-of-privacy-practices",
  "/terms/jan-2022-terms", "/nourish-consent", "/nourish-communication-policy",
  "/provider-referral-terms-and-conditions", "/responsible-disclosure-program",
  "/privacy/july-2025-privacy-policy",
];

test("only the two production hosts omit noindex", () => {
  for (const host of ["nourish.com", "www.nourish.com", "fallback.vercel.app", "staging.nourish.com", "localhost"]) {
    const production = host === "nourish.com" || host === "www.nourish.com";
    for (const url of ["/", "/does-my-insurance-cover-nutrition", ...legalPaths]) {
      const response = responseFor(host, url);
      assert.equal(response.status, 200);
      assert.equal(response.headers["X-Robots-Tag"], production ? undefined : "noindex");
      const html = fs.readFileSync(response.path, "utf8");
      assert.ok(html.includes(`<link rel="canonical" href="https://www.nourish.com${url}">`), url);
    }
  }
  for (const file of fs.readdirSync(__dirname).filter(file => file.endsWith(".html"))) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, file), "utf8"), /noindex/i);
  }
});

test("crawlers and browsers can fetch static files during failover", () => {
  const assets = fs.readdirSync(path.join(__dirname, "assets")).map(file => "/assets/" + file);
  for (const url of ["/robots.txt", "/legal.css", ...assets]) {
    const response = responseFor("www.nourish.com", url);
    assert.equal(response.status, 200);
    assert.equal(response.path, path.join(__dirname, url));
    assert.ok(fs.existsSync(response.path));
  }
});

test("the sitemap returns a temporary error without serving the homepage", () => {
  const response = responseFor("www.nourish.com", "/sitemap.xml");
  assert.equal(response.status, 503);
  assert.equal(response.headers["Retry-After"], "3600");
  assert.equal(response.headers["Cache-Control"], "no-store");
  assert.equal(response.path, undefined);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "robots.txt"), "utf8"), /^Sitemap:/im);
});

test("temporary replacements signal an outage and remain usable", () => {
  for (const url of ["/blog/post", "/conditions/diabetes", "/insurance-dietitians/cigna",
    "/faq/question", "/faq-categories/billing", "/providers/example", "/dietitians/example",
    "/find-a-provider", "/refer", "/faq", "/other/privacy"]) {
    const response = responseFor("www.nourish.com", url);
    assert.equal(response.status, 503, url);
    assert.equal(response.headers["Retry-After"], "3600");
    assert.equal(response.headers["Cache-Control"], "no-store");
    assert.equal(response.headers["X-Robots-Tag"], undefined);
    assert.ok(fs.existsSync(response.path));
  }
});

test("fallback signup and navigation with all requests intercepted", async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());

  async function visit({
    width = 1440, scripts = true, offline = false,
    entry = "/paid?utm_source=test&gclid=abc&utm_extra=a%26b&firstName=OldValue",
    referer, preview = false, blockTracking = false, host = preview ? "localhost" : "www.nourish.com",
  } = {}) {
    const page = await browser.newPage({
      javaScriptEnabled: scripts,
      viewport: { width, height: 850 },
      hasTouch: width < 768,
    });
    page.setDefaultTimeout(5000);
    const unexpected = [];
    page.on("pageerror", error => unexpected.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname === host) {
        if (blockTracking && ["/assets/analytics.js", "/assets/attribution.js"].includes(url.pathname)) {
          return route.abort();
        }
        return route.fulfill(responseFor(host, url.pathname));
      }
      if (url.hostname === "app.nourish.com" && url.pathname === "/api/payers") {
        if (offline) return route.abort();
        return route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: [{ id: 912, payerName: "Sample Health" }, { id: 1, payerName: "Aetna" }],
        });
      }
      if (url.href.startsWith("https://app.nourish.com/classic/patient-referral")) return route.fulfill({ status: 204 });
      if (url.hostname === "widget.trustpilot.com") return route.abort();
      if (url.hostname === "signup.nourish.com") return route.fulfill({ status: 204 });
      if (url.hostname !== "cdn.cookielaw.org" && (preview || url.hostname !== "jssdk-proxy.nourish.com")) {
        unexpected.push(url.href);
      }
      return route.abort();
    });
    t.after(() => assert.deepEqual(unexpected, []));
    await page.goto("https://" + host + entry, { referer });
    return page;
  }

  async function navigate(page, selector) {
    const request = page.waitForRequest("https://signup.nourish.com/**");
    await page.click(selector);
    return new URL((await request).url());
  }

  await t.test("each signup link preserves attribution and queues one correctly labeled click", async () => {
    const keys = [
      "utm_source", "utm_custom", "gclid", "gbraid", "wbraid", "gad_source", "gad_campaignid",
      "fbclid", "msclkid", "ttclid", "oppref", "im_ref", "nsh_cam",
    ];
    const params = new URLSearchParams(keys.map(key => [key, key + " & test"]));
    params.append("utm_custom", "second");
    const page = await visit({
      entry: "/landing-page/test?" + params + "&firstName=Private&lastName=Private&patientBirthday=Private&nourishPayerId=Private&planName=Private",
      referer: "https://www.nourish.com/start?firstName=Private",
    });
    const placements = {
      nav: "nav", directory: "nav", hero: "hero", "insurance-logos": "insurance",
      benefits: "benefits", "provider-search": "provider_directory", app: "app",
      "final-cta": "footer", "directory-footer": "footer",
    };
    assert.equal(await page.locator("[data-cta]:visible").count(), Object.keys(placements).length);
    const events = () => page.evaluate(() => window.rudderanalytics.filter(e => e[0] === "track"));
    const [[, event, viewed]] = await events();
    assert.equal(event, "Viewed Page");
    assert.equal(viewed.path, "/landing-page/test");
    assert.equal(viewed.referrer, "https://www.nourish.com/start");
    assert.equal(viewed.url, page.url());
    assert.equal(viewed.utm_source, "utm_source & test");
    let count = 1;
    for (const [id, section] of Object.entries(placements)) {
      const selector = '[data-cta="' + id + '"]:visible';
      const dest = await navigate(page, selector);
      for (const key of keys) assert.deepEqual(dest.searchParams.getAll(key), params.getAll(key));
      assert.equal(dest.searchParams.get("landingPageVariation"), "webflow-fallback");
      const directory = ["provider-search", "directory", "directory-footer"].includes(id);
      assert.equal(dest.pathname, directory ? "/providers" : "/");
      if (id === "directory-footer") {
        assert.equal(dest.searchParams.get("_stsgnoredir"), "1");
        assert.equal(dest.searchParams.get("_configname"), "provider_directory_100_redirect");
      }
      const queue = await events();
      assert.equal(queue.length, ++count);
      assert.doesNotMatch(JSON.stringify(queue), /Private/);
      const [, name, props] = queue.at(-1);
      assert.equal(name, "Get Started Clicked");
      assert.equal(props.url, dest.href);
      assert.equal(props["cta copy"], await page.textContent(selector));
      assert.equal(props.cta_id, "fallback-" + id);
      assert.equal(props.cta_section, section);
      assert.equal(props.cta_action, directory ? "provider-directory" : "signup-flow");
      assert.equal(props.destination_host, "signup.nourish.com");
      assert.equal(props.destination_path, dest.pathname);
      assert.equal(props.page_path, viewed.path);
    }
  });

  await t.test("mobile footer directs visitors to coverage, app and stores without tracking a signup", async () => {
    const page = await visit({ width: 390, entry: "/blog/deep/link?utm_source=review" });
    const links = await page.locator(".footer-links a").evaluateAll(items => items.map(a => a.href));
    assert(links.includes("https://www.nourish.com/does-my-insurance-cover-nutrition?utm_source=review"));
    assert(links.includes("https://app.nourish.com/"));
    assert(links.includes("https://apps.apple.com/us/app/nourish-eating-well-made-easy/id6448732070"));
    assert(links.includes("https://play.google.com/store/apps/details?id=com.usenourish.app&hl=en_US"));
    assert.equal(await page.evaluate(() => window.rudderanalytics.filter(e => e[0] === "track").length), 1);
    await page.click("header summary");
    const dest = await navigate(page, "header details [data-cta=directory]");
    assert.equal(dest.searchParams.get("utm_source"), "review");
    assert.equal(dest.pathname, "/providers");
  });

  const coveragePath = "/does-my-insurance-cover-nutrition";
  await t.test("both routes use the same OneTrust configuration for their host", async () => {
    const id = "019e6eb7-ce82-700d-ab43-3a3e0ff71ffc";
    for (const host of ["localhost", "127.0.0.1", "nourish.com", "www.nourish.com"]) {
      const preview = host === "localhost" || host === "127.0.0.1";
      const page = await visit({ host, preview, entry: "/" });
      for (const route of ["/", coveragePath]) {
        if (route !== "/") await page.goto("https://" + host + route);
        const stub = page.locator('script[src$="/otSDKStub.js"]');
        assert.equal(await stub.count(), 1);
        assert.equal(await stub.getAttribute("data-domain-script"), preview ? id + "-test" : id);
      }
      await page.close();
    }
  });

  await t.test("coverage FAQs match the desktop columns and mobile expansion", async () => {
    const page = await visit({ entry: coveragePath });
    const columns = page.locator("#faq .faq > div:visible");
    const questions = page.locator("#faq details:visible summary");
    assert.equal(await columns.count(), 2);
    assert.equal(await columns.first().locator("summary").count(), 9);
    assert.equal(await columns.last().locator("summary").count(), 8);
    const desktop = await questions.allTextContents();
    assert.equal(desktop[9], "Can I use my HSA/FSA to pay for services?");
    assert.equal(desktop.at(-1), "What is a deductible?");
    await page.setViewportSize({ width: 390, height: 850 });
    const more = page.getByRole("button", { name: "See more" });
    await more.waitFor();
    assert.deepEqual(await questions.allTextContents(), desktop.slice(0, 7));
    await more.click();
    assert.deepEqual(await questions.allTextContents(), [
      ...desktop,
      "What is an out-of-pocket maximum?",
      "Does Nourish bill out-of-network claims?",
      "What if you do not take my insurance?",
      "What if my insurance is inactive, or I have no insurance?",
    ]);
    await page.getByRole("button", { name: "See less" }).click();
    assert.equal(await questions.count(), 7);
    await page.setViewportSize({ width: 864, height: 850 });
    await more.waitFor({ state: "hidden" });
    assert.deepEqual(await questions.allTextContents(), desktop);
  });

  await t.test("coverage page preserves attribution when the carrier API is offline", async () => {
    const page = await visit({ width: 390, offline: true });
    await page.click("header summary");
    await page.click("header details a[href*='/does-my-insurance-cover-nutrition']");
    assert.equal(page.url(), "https://www.nourish.com/does-my-insurance-cover-nutrition?utm_source=test&gclid=abc&utm_extra=a%26b");
    assert.equal(await page.textContent("h1"), "Does my insurance cover nutrition counseling?");
    assert.equal(await page.locator(".coverage input:enabled").count(), 4);
    assert.equal(await page.locator(".faq details").count(), 21);
    await page.locator(".faq summary").first().click();
    assert.equal(await page.locator(".faq details[open]").count(), 1);
    assert.equal(await page.getAttribute(".guarantee div a", "href"), "/terms");
    await page.tap("#payer");
    await page.getByRole("option", { name: "Medicare" }).tap();
    const dest = await navigate(page, ".action");
    assert.equal(dest.searchParams.get("nourishPayerId"), "6");
    assert.equal(dest.searchParams.get("gclid"), "abc");
    assert.equal(dest.searchParams.get("landingPageModuleType"), "NameDobForm");
    const tracks = await page.evaluate(() => window.rudderanalytics.filter(e => e[0] === "track"));
    assert.equal(tracks.length, 2);
    assert.equal(tracks[0][2].path, coveragePath);
    assert.equal(tracks[1][2].page_path, coveragePath);
  });

  await t.test("coverage signup links retain attribution and track their own placement", async () => {
    const page = await visit({ entry: coveragePath + "?utm_source=coverage&firstName=OldValue" });
    assert.equal(await page.locator('script[src*="otSDKStub.js"]').count(), 1);
    assert.equal(await page.getAttribute("header > a", "href"), "https://www.nourish.com/?utm_source=coverage");
    await page.fill("#first-name", "ExampleOnly");
    await page.locator(".faq details").filter({ has: page.locator('[data-cta="faq"]') }).locator("summary").click();
    const ids = ["nav", "directory", "guarantee", "faq", "final-cta", "directory-footer"];
    for (const id of ids) {
      const dest = await navigate(page, '[data-cta="' + id + '"]:visible');
      assert.equal(dest.pathname, id.startsWith("directory") ? "/providers" : id === "faq" ? "/1" : "/");
      assert.equal(dest.searchParams.get("utm_source"), "coverage");
      assert.equal(dest.searchParams.has("firstName"), false);
    }
    const queue = await page.evaluate(() => Array.from(window.rudderanalytics));
    assert.doesNotMatch(JSON.stringify(queue), /OldValue|ExampleOnly/);
    const clicks = queue.filter(e => e[1] === "Get Started Clicked");
    assert.deepEqual(clicks.map(e => e[2].cta_id), ids.map(id => "fallback-" + id));
    assert(clicks.every(e => e[2].page_path === coveragePath));
  });

  await t.test("typed birthdays use the landing page's local year and calendar limits", async () => {
    const page = await visit({ preview: true });
    await page.clock.setFixedTime(new Date(2026, 5, 15));
    for (const [typed, expected] of [
      ["01012026", "01/01/2025"],
      ["12312027", "12/31/2025"],
      ["01021900", "01/02/1900"],
      ["01011875", "01/01/1876"],
      ["02312000", "02/29/2000"],
      ["00002000", "01/01/2000"],
      ["13322000", "12/31/2000"],
      ["02292028", "02/28/2025"],
    ]) {
      await page.fill("#dob", typed);
      assert.equal(await page.inputValue("#dob"), expected);
    }
    const dest = await navigate(page, ".action");
    assert.equal(dest.searchParams.get("patientBirthday"), "2025-02-28");
  });

  await t.test("coverage preview validates DOB and supports keyboard signup without analytics", async () => {
    const page = await visit({ preview: true, entry: coveragePath });
    assert.equal(await page.evaluate(() => typeof window.rudderanalytics), "undefined");
    await page.fill("#dob", "022920");
    await page.click(".action");
    assert.equal(await page.locator("#dob").evaluate(e => e.validity.valid), false);
    await page.fill("#dob", "01022000");
    await page.press("#payer", "ArrowDown");
    await page.getByRole("option", { name: "Sample Health" }).press("Enter");
    const request = page.waitForRequest("https://signup.nourish.com/**");
    await page.press("#first-name", "Enter");
    const dest = new URL((await request).url());
    assert.equal(dest.searchParams.get("patientBirthday"), "2000-01-02");
    assert.equal(dest.searchParams.get("nourishPayerId"), "912");
  });

  await t.test("local previews skip production analytics and retain direct signup links", async () => {
    const page = await visit({ preview: true, offline: true });
    assert.equal(await page.evaluate(() => typeof window.rudderanalytics), "undefined");
    assert.equal((await navigate(page, ".closing a")).searchParams.get("gclid"), "abc");
  });

  for (const route of ["/", coveragePath]) {
    await t.test("only the signup navigation gets patient details on " + route, async () => {
      const page = await visit({ width: 390, entry: route + "?utm_source=test&gclid=abc&utm_extra=a%26b&firstName=OldValue" });
      await page.fill("#first-name", "ExampleOnly");
      await page.fill("#last-name", "SampleOnly");
      await page.fill("#dob", "02292000");
      await page.tap("#payer");
      await page.getByRole("option", { name: "Sample Health" }).tap();
      const dest = await navigate(page, ".action");
      assert.equal(dest.searchParams.get("patientBirthday"), "2000-02-29");
      assert.equal(dest.searchParams.get("firstName"), "ExampleOnly");
      assert.equal(dest.searchParams.get("lastName"), "SampleOnly");
      assert.equal(dest.searchParams.get("nourishPayerId"), "912");
      assert.equal(dest.searchParams.get("utm_extra"), "a&b");
      const queue = await page.evaluate(() => Array.from(window.rudderanalytics));
      assert.deepEqual(queue[0][3].consentManagement, { enabled: true, provider: "oneTrust" });
      const tracks = queue.filter(([method]) => method === "track");
      assert.deepEqual(tracks.map(entry => entry[1]), ["Viewed Page", "Get Started Clicked"]);
      for (const [, , props] of tracks) {
        assert.equal(props.landingPageVariation, "webflow-fallback");
        assert.equal(props.gclid, "abc");
      }
      const click = tracks[1][2];
      assert.equal(click.cta_id, "fallback-hero");
      assert.equal(click.url, await page.getAttribute(".action", "href"));
      assert.match(click.url, /utm_source=test/);
      assert.doesNotMatch(JSON.stringify(queue), /OldValue|ExampleOnly|SampleOnly|2000-02-29|nourishPayerId|Sample Health/);
    });
  }

  await t.test("local carrier list works if the payer API and tracking fail", async () => {
    const page = await visit({ width: 320, offline: true });
    await page.evaluate(() => { window.rudderanalytics.track = () => { throw Error("Unavailable"); }; });
    await page.fill("#dob", "022920");
    await page.click(".action");
    assert.equal(await page.locator("#dob").evaluate(e => e.validity.valid), false);
    await page.fill("#dob", "");
    await page.press("#payer", "ArrowDown");
    await page.keyboard.type("Cig");
    await page.keyboard.press("Enter");
    const dest = await navigate(page, ".action");
    assert.equal(dest.searchParams.get("nourishPayerId"), "3");
    assert.equal(dest.searchParams.get("gclid"), "abc");
  });

  await t.test("carrier picker matches the homepage order and supports keyboard dismissal", async () => {
    const page = await visit({ offline: true });
    await page.click("#payer");
    const dialog = page.getByRole("dialog", { name: "Insurance" });
    assert.deepEqual(await dialog.getByRole("option").allTextContents(), [
      "I’m paying for myself", "My insurance is not listed", "Blue Cross Blue Shield Companies",
      "Cigna", "Community Health Network", "Medicare", "United Healthcare", "Other",
    ]);
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    assert.equal(await page.inputValue("#payer"), "Other");
    await page.click("#payer");
    await page.keyboard.press("Home");
    await page.keyboard.press("Escape");
    assert.equal(await dialog.count(), 0);
    assert.equal(await page.inputValue("#payer"), "Other");
    const destination = await navigate(page, ".action");
    assert.equal(destination.searchParams.get("nourishPayerId"), "-2");
    assert.equal(destination.searchParams.get("planName"), "Other");
    assert.doesNotMatch(await page.getAttribute(".action", "href"), /planName|nourishPayerId/);
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(window.rudderanalytics)), /planName|nourishPayerId/);
    await page.click(".coverage .clear-choice");
    assert.equal(await page.inputValue("#payer"), "");
  });

  await t.test("mobile picker closes without changing the carrier and sends special payer IDs", async () => {
    const page = await visit({ width: 390 });
    await page.tap("#directory-payer");
    assert.equal(await page.locator("dialog:modal").count(), 1);
    await page.getByRole("button", { name: "Close insurance picker" }).tap();
    assert.equal(await page.inputValue("#directory-payer"), "");
    for (const [name, id] of [["My insurance is not listed", "-3"], ["I’m paying for myself", "-1"]]) {
      await page.tap("#directory-payer");
      await page.getByRole("option", { name }).tap();
      assert.equal(await page.inputValue("#directory-payer"), name);
      const destination = await navigate(page, ".search a");
      assert.equal(destination.searchParams.get("nourishPayerId"), id);
    }
  });

  await t.test("directory filters are independent of the hero and stay out of analytics", async () => {
    const page = await visit({ width: 390 });
    await page.fill("#first-name", "ExampleOnly");
    await page.fill("#dob", "02292000");
    await page.tap("#payer");
    await page.getByRole("option", { name: "I’m paying for myself" }).tap();
    await page.selectOption(".search select", "NY");
    await page.tap("#directory-payer");
    await page.getByRole("option", { name: "Sample Health" }).tap();
    const destination = await navigate(page, ".search a");
    assert.equal(destination.pathname, "/providers");
    assert.equal(destination.searchParams.get("state"), "NY");
    assert.equal(destination.searchParams.get("nourishPayerId"), "912");
    assert.equal(destination.searchParams.get("landingPageModuleType"), "FindADietitian");
    assert.equal(destination.searchParams.get("InsuranceSearchInput"), "true");
    assert.equal(destination.searchParams.get("gclid"), "abc");
    assert.equal(destination.searchParams.get("utm_source"), "test");
    assert.doesNotMatch(destination.href, /firstName|patientBirthday|ExampleOnly|I’m paying for myself/);
    const events = await page.evaluate(() => window.rudderanalytics.filter(e => e[0] === "track"));
    assert.equal(events.length, 2);
    assert.equal(events[1][2].cta_action, "provider-directory");
    assert.equal(events[1][2].cta_id, "fallback-provider-search");
    assert.equal(events[1][2].url, await page.getAttribute(".search a", "href"));
    assert.doesNotMatch(JSON.stringify(events), /Sample Health|nourishPayerId|state=NY|ExampleOnly|I’m paying for myself/);
    await page.selectOption(".search select", "");
    await page.click(".search .clear-choice");
    const cleared = await navigate(page, ".search a");
    assert(!cleared.searchParams.has("state"));
    assert(!cleared.searchParams.has("nourishPayerId"));
  });

  await t.test("profiles wrap and support keyboard navigation without changing the search", async () => {
    const page = await visit({ offline: true });
    await page.selectOption(".search select", "DC");
    await page.click("#directory-payer");
    await page.getByRole("option", { name: "Cigna" }).click();
    const active = page.locator('.profile[aria-current="true"] strong');
    await page.click('[aria-label="Previous dietitian"]');
    assert.equal(await active.textContent(), "Paulina Lee");
    await page.click('[aria-label="Next dietitian"]');
    assert.equal(await active.textContent(), "Taylor Renko");
    await page.press('.profile[aria-current="true"]', "ArrowRight");
    assert.equal(await active.textContent(), "Briana Reamer");
    const dest = await navigate(page, ".search a");
    assert.equal(dest.searchParams.get("state"), "DC");
    assert.equal(dest.searchParams.get("nourishPayerId"), "3");
  });

  await t.test("both footers link the local opt-out icon and text to privacy choices", async () => {
    const page = await visit({ width: 320, scripts: false });
    for (const entry of ["/", coveragePath]) {
      await page.goto("https://www.nourish.com" + entry);
      assert.equal(await page.locator('footer a[href="/contact-us"], footer a[href^="mailto:"]').count(), 0);
      const link = page.getByRole("link", { name: "Your Privacy Choices", exact: true });
      assert.equal(await link.getAttribute("href"), "https://signup.nourish.com/your-privacy-choices");
      const icon = link.locator('img[src="/assets/privacyoptions.svg"]');
      await icon.evaluate(image => image.decode());
      assert.equal(await icon.isVisible(), true);
      assert.equal(await icon.getAttribute("alt"), "");
      assert(await link.evaluate(a => a.getBoundingClientRect().right <= innerWidth));
    }
  });

  await t.test("header links preserve attribution and legal paths serve documents", async () => {
    const page = await visit();
    const directory = await navigate(page, ".primary [data-cta=directory]");
    assert.equal(directory.pathname, "/providers");
    assert.equal(directory.searchParams.get("_configname"), "provider_directory_100_redirect");
    assert.equal(directory.searchParams.get("gclid"), "abc");
    const start = await navigate(page, ".start");
    assert.equal(start.searchParams.get("utm_source"), "test");
    assert.equal(await page.getAttribute(".actions > .login", "href"), "https://app.nourish.com/");
    for (const source of legalPaths) {
      await page.goto("https://www.nourish.com" + source);
      assert.equal(await page.locator("main h1").count(), 1);
      assert.equal(await page.locator(".coverage").count(), 0);
    }
  });

  await t.test("carrier links preselect only the hero and keep insurance out of analytics", async () => {
    const page = await visit({
      entry: "/insurance-dietitians/cigna?insurance=Cigna&insurancePlanName=SampleOnly&insurancePlan=Hidden&matchtype=e&utm-source=review",
      referer: "https://www.nourish.com/insurance-dietitians/cigna?insurance=Cigna",
      offline: true,
    });
    assert.equal(await page.inputValue("#payer"), "Cigna");
    assert.equal(new URL(page.url()).pathname, coveragePath);
    const dest = await navigate(page, ".action");
    assert.equal(dest.searchParams.get("nourishPayerId"), "3");
    assert.equal(dest.searchParams.get("matchtype"), "e");
    assert.equal(dest.searchParams.get("utm_source"), "review");
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([window.rudderanalytics, sessionStorage, location.href])), /cigna|SampleOnly|Hidden/i);
  });

  await t.test("only + more is linked in the insurer logo rows", async () => {
    const page = await visit({ entry: "/" });
    for (const route of ["/", coveragePath]) {
      if (route !== "/") await page.goto("https://www.nourish.com" + route);
      assert.equal(await page.locator(".payers > img").count(), 4);
      assert.deepEqual(await page.locator(".payers a").allTextContents(), ["+ more"]);
      await page.click(".payers a");
      assert.equal(new URL(page.url()).pathname, coveragePath);
      assert.equal(await page.inputValue("#payer"), "");
    }
  });

  await t.test("campaign attribution expires, resets on external entry and never stores prefill", async () => {
    const page = await visit({ entry: "/?UTM-Source=test&firstName=ExampleOnly" });
    await page.goto("https://www.nourish.com" + coveragePath);
    assert.equal((await navigate(page, ".action")).searchParams.get("utm_source"), "test");
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(sessionStorage)), /ExampleOnly/);
    await page.evaluate(() => {
      const key = "nourish.fallback.campaign";
      sessionStorage.setItem(key, JSON.stringify({ search: "utm_source=old", lastTouch: Date.now() - 31 * 60000 }));
    });
    await page.reload();
    assert.equal((await navigate(page, ".action")).searchParams.has("utm_source"), false);
    await page.goto("https://www.nourish.com/?gclid=abc");
    await page.goto("https://www.nourish.com" + coveragePath, { referer: "https://example.org/" });
    assert.equal((await navigate(page, ".action")).searchParams.has("gclid"), false);
  });

  await t.test("directory and referral routes pass only campaign parameters", async () => {
    const page = await visit({ entry: "/" });
    for (const [route, target] of [
      ["/refer", "https://app.nourish.com/classic/patient-referral"],
      ["/find-a-provider", "https://signup.nourish.com/providers"],
      ["/providers/example", "https://signup.nourish.com/providers"],
      ["/dietitians/example", "https://signup.nourish.com/providers"],
    ]) {
      const request = page.waitForRequest(target + "**");
      await page.goto("https://www.nourish.com" + route + "?utm_source=review&firstName=ExampleOnly&insurance=Cigna", { waitUntil: "commit" });
      assert.equal((await request).url(), target + "?utm_source=review");
    }
  });

  await t.test("the retired contact route falls back to the homepage and FAQ links reach the questions", async () => {
    const page = await visit({ entry: coveragePath, width: 390 });
    assert.equal(await page.locator('a[href="/contact-us"]').count(), 0);
    const response = await page.goto("https://www.nourish.com/contact-us");
    assert.equal(response.status(), 503);
    assert.equal(response.headers()["retry-after"], "3600");
    assert.equal((await navigate(page, ".action")).hostname, "signup.nourish.com");
    assert.equal(await page.locator(".hero").count(), 1);
    assert.equal(await page.locator('a[href="/contact-us"]').count(), 0);
    await page.goto("https://www.nourish.com/faq", { waitUntil: "commit" });
    await page.waitForURL("https://www.nourish.com/#faq");
    const questions = page.locator("#faq details:visible summary");
    const initial = [
      "What is Nourish?",
      "What is a registered dietitian? Why should I see a dietitian?",
      "Are dietitians the same thing as nutritionists?",
      "How many appointments will I need?",
    ];
    assert.deepEqual(await questions.allTextContents(), initial);
    await page.getByRole("button", { name: "See more", exact: true }).click();
    assert.deepEqual(await questions.allTextContents(), [
      ...initial,
      "Do providers at Nourish work with children?",
      "Do any of your dietitians speak Spanish?",
      "Which states can you see patients in?",
      "I was referred to Nourish by my doctor, what are the next steps?",
    ]);
    await questions.last().click();
    await page.getByRole("button", { name: "See less", exact: true }).click();
    assert.deepEqual(await questions.allTextContents(), initial);
    assert.equal(await page.locator("#faq details[open]").count(), 0);
    assert.equal(await page.locator('meta[name="robots"]').count(), 0);
  });

  await t.test("carrier links preselect insurance without tracking scripts", async () => {
    for (const [entry, carrier, id] of [
      ["/insurance-dietitians/cigna", "Cigna", "3"],
      ["/?insurance=Sample%20Health", "Sample Health", "912"],
    ]) {
      const page = await visit({ entry, blockTracking: true, offline: id === "3" });
      await page.waitForFunction(name => document.querySelector("#payer").value === name, carrier);
      assert.equal(new URL(page.url()).pathname, entry.startsWith("/insurance-") ? coveragePath : "/");
      assert.equal(new URL(page.url()).search, "");
      assert.equal((await navigate(page, ".action")).searchParams.get("nourishPayerId"), id);
    }
  });

  await t.test("blocked analytics and attribution scripts leave the coverage form usable", async () => {
    const page = await visit({ entry: coveragePath, blockTracking: true, offline: true });
    await page.click("#payer");
    await page.getByRole("option", { name: "Medicare" }).click();
    assert.equal((await navigate(page, ".action")).searchParams.get("nourishPayerId"), "6");
  });

  await t.test("Trustpilot loads only near the outcomes and a blocked widget leaves signup available", async () => {
    const page = await visit({ width: 390, preview: true });
    const frame = page.locator(".reviews iframe");
    assert.equal(await frame.getAttribute("src"), null);
    const request = page.waitForRequest("https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js");
    await page.locator(".outcomes").scrollIntoViewIfNeeded();
    await request;
    assert.equal(await frame.isVisible(), false);
    const dest = await navigate(page, ".action");
    assert.equal(dest.searchParams.get("gclid"), "abc");
  });

  await t.test("without scripts the CTA still opens signup", async () => {
    const page = await visit({ scripts: false });
    const dest = await navigate(page, ".action");
    assert.equal(dest.href, "https://signup.nourish.com/");
    assert.equal(await page.locator("button[disabled]").count(), 0);
    assert.equal((await navigate(page, ".insurance a")).href, dest.href);
    assert.equal((await navigate(page, ".closing a")).href, dest.href);
  });
});
