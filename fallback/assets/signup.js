const form = document.querySelector(".coverage");
const hero = form.querySelector(".action");
const dob = document.querySelector("#dob");
const payer = document.querySelector("#payer");
const search = document.querySelector(".search");
const directoryLink = search?.querySelector("a");
const directoryPayer = document.querySelector("#directory-payer");
const variation = "webflow-fallback";
const campaignParams = typeof attribution === "undefined" ? new URLSearchParams() : attribution;
const carrierHint = typeof incomingCarrier === "undefined" ? null : incomingCarrier;

function track(event, props) {
  try {
    window.rudderanalytics?.track(event, {
      ...Object.fromEntries(campaignParams),
      landingPageVariation: variation,
      ...props
    });
  } catch {
    // An unavailable SDK must never block signup.
  }
}

// Match global.js placements while keeping fallback IDs distinct from Webflow.
const placements = {
  nav: { section: "nav", label: "Nav", element: "nav" },
  directory: { section: "nav", label: "Nav", element: "nav" },
  hero: { section: "hero", label: "Hero insurance search", element: "hero cta" },
  "insurance-logos": { section: "insurance", label: "Insurance logos", element: "footer" },
  guarantee: { section: "guarantee", label: "Nourish Guarantee", element: "footer" },
  faq: { section: "faq", label: "Insurance FAQ", element: "footer" },
  benefits: { section: "benefits", label: "Benefits", element: "footer" },
  "provider-search": { section: "provider_directory", label: "Provider search", element: "hero cta" },
  app: { section: "app", label: "App", element: "footer" },
  "final-cta": { section: "footer", label: "Footer", element: "footer" },
  "directory-footer": { section: "footer", label: "Footer", element: "footer" }
};

function trackClick(link, flags = {}) {
  const url = new URL(link.href);
  const id = link.dataset.cta;
  const directory = url.pathname === "/providers";
  const placement = placements[id];
  const copy = link.textContent.trim();
  track("Get Started Clicked", {
    location: location.pathname,
    element: placement.element,
    "cta copy": copy,
    url: url.href,
    deviceType: /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(navigator.userAgent)
      ? "mobile" : "desktop",
    cta_id: "fallback-" + id,
    cta_name: (directory ? "Find a Dietitian" : "Get Started") + " | Fallback | " + placement.label,
    cta_section: placement.section,
    cta_action: directory ? "provider-directory" : "signup-flow",
    cta_version: "1",
    page_path: location.pathname,
    destination_host: url.hostname,
    destination_path: url.pathname,
    variationName: null,
    ...flags
  });
}

for (const link of document.querySelectorAll("[data-cta]")) {
  const url = new URL(link.href);
  for (const [key, value] of campaignParams) url.searchParams.append(key, value);
  url.searchParams.set("landingPageVariation", variation);
  url.searchParams.set("InsuranceSearchInput", String(link === hero || link === directoryLink));
  if (link === hero) url.searchParams.set("landingPageModuleType", "NameDobForm");
  if (link === directoryLink) url.searchParams.set("landingPageModuleType", "FindADietitian");
  link.href = url.href;
  if (link !== hero && link !== directoryLink) link.addEventListener("click", () => trackClick(link));
}

for (const link of document.querySelectorAll('a[href="/does-my-insurance-cover-nutrition"], a[href="/"], a[href="/find-a-provider"]')) {
  const url = new URL(link.href);
  url.search = campaignParams.toString();
  link.href = url.href;
}

document.querySelector('header details a[href="#coverage"]')?.addEventListener("click", () => {
  document.querySelector("header details").open = false;
});

const carrierInputs = [payer, directoryPayer].filter(Boolean);
const mobilePicker = matchMedia("(max-width: 991px)");
let carriers = new Map([
  ["Blue Cross Blue Shield Companies", 2],
  ["Cigna", 3],
  ["Community Health Network", 334],
  ["Medicare", 6],
  ["United Healthcare", 5]
]);
const special = new Map([
  ["I’m paying for myself", -1],
  ["My insurance is not listed", -3],
  ["Other", -2]
]);

function bindCarrierInput(input) {
  const menu = document.getElementById(input.getAttribute("aria-controls"));
  const list = menu.querySelector(".carrier-options");
  const clear = input.parentElement.querySelector(".clear-choice");
  let prefix = "";
  let lastKey = 0;

  function choose(name) {
    input.value = name;
    clear.hidden = !name;
    if (menu.open) menu.close();
    input.focus({ preventScroll: true });
  }

  function fillList() {
    const previous = list.contains(document.activeElement) ? document.activeElement.textContent : input.value;
    list.replaceChildren();
    function addOption(name) {
      const item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(input.value === name));
      item.textContent = name;
      item.addEventListener("click", () => choose(name));
      list.append(item);
    }
    addOption("I’m paying for myself");
    addOption("My insurance is not listed");
    const divider = document.createElement("hr");
    divider.setAttribute("role", "presentation");
    list.append(divider);
    for (const name of carriers.keys()) addOption(name);
    addOption("Other");
    const selected = [...list.querySelectorAll("button")].find(item => item.textContent === previous);
    if (menu.open) (selected || list.firstElementChild).focus({ preventScroll: true });
    return selected || list.firstElementChild;
  }

  function openMenu() {
    if (menu.open) return;
    const start = fillList();
    input.setAttribute("aria-expanded", "true");
    if (mobilePicker.matches) menu.showModal();
    else menu.show();
    start.focus({ preventScroll: true });
    list.scrollTop = Math.max(0, start.offsetTop - list.clientHeight / 2);
  }

  input.addEventListener("click", () => menu.open ? menu.close() : openMenu());
  clear.addEventListener("click", () => choose(""));
  menu.querySelector(".carrier-heading button").addEventListener("click", () => menu.close());
  menu.addEventListener("close", () => {
    input.setAttribute("aria-expanded", "false");
    prefix = "";
  });
  mobilePicker.addEventListener("change", () => menu.close());
  document.addEventListener("pointerdown", event => {
    if (menu.open && !input.parentElement.contains(event.target)) menu.close();
  });
  document.addEventListener("focusin", event => {
    if (menu.open && !input.parentElement.contains(event.target)) menu.close();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Backspace" || event.key === "Delete") choose("");
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      openMenu();
    }
  });
  input.parentElement.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Escape" && menu.open) {
      event.preventDefault();
      menu.close();
      input.focus({ preventScroll: true });
      return;
    }
    if (event.key.length === 1 && event.key !== " ") {
      event.preventDefault();
      openMenu();
      const now = performance.now();
      prefix = (now - lastKey < 750 ? prefix : "") + event.key.toLowerCase();
      lastKey = now;
      const match = [...list.querySelectorAll("button")].find(item =>
        item.textContent.toLowerCase().startsWith(prefix));
      match?.focus();
      return;
    }
    if (!menu.open || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...list.querySelectorAll("button")];
    const index = items.indexOf(document.activeElement);
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next = (index + delta + items.length) % items.length;
    items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : next].focus();
  });

  return () => { if (menu.open) fillList(); };
}

const refreshLists = carrierInputs.map(bindCarrierInput);

function selectCarrier(name) {
  payer.value = name;
  payer.parentElement.querySelector(".clear-choice").hidden = false;
}

function matchCarrier(value) {
  if (!value) return;
  const normalize = name => name.toLowerCase().replace(/[\s-]/g, "");
  const key = normalize(value);
  if (key === "bluecrossblueshield" || key === "bcbs") return "Blue Cross Blue Shield Companies";
  if (key === "cignanyc") return "Cigna";
  return [...carriers.keys()].find(name => normalize(name) === key);
}

const initialCarrier = matchCarrier(carrierHint);
if (initialCarrier) selectCarrier(initialCarrier);

async function loadCarriers() {
  try {
    const response = await fetch("https://app.nourish.com/api/payers?displayGroups=PRIMARY", {
      credentials: "omit", referrerPolicy: "no-referrer"
    });
    if (!response.ok) return;
    const data = await response.json();
    const options = data.filter(p => p?.payerName && Number(p.id) > 0 &&
      !/aetna|^meritain$/i.test(p.payerName.trim()) &&
      !/^aetna$/i.test(p.groupNameDeprecated?.trim()) && String(p.payerId) !== "1");
    options.sort((a, b) => a.payerName.localeCompare(b.payerName) ||
      (a.signUpFlowSortOrder ?? Infinity) - (b.signUpFlowSortOrder ?? Infinity));
    if (!options.length) return;
    const updated = new Map();
    for (const { payerName, id } of options) {
      if (!updated.has(payerName)) updated.set(payerName, id);
    }
    for (const input of carrierInputs) {
      if (carriers.has(input.value) && !updated.has(input.value)) {
        updated.set(input.value, carriers.get(input.value));
      }
    }
    carriers = updated;
    if (!initialCarrier && !payer.value) {
      const match = matchCarrier(carrierHint);
      if (match) selectCarrier(match);
    }
    refreshLists.forEach(refresh => refresh());
  } catch {
    // Keep the local list available when the payer API is down.
  }
}

// Match the typed date limits in Webflow's formatDOBInput.
function formatBirthday(value) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  const clamp = (part, min, max) => String(Math.max(min, Math.min(max, Number(part)))).padStart(part.length, "0");
  let month = digits.slice(0, 2);
  let day = digits.slice(2, 4);
  let year = digits.slice(4);
  if (month.length === 2) month = clamp(month, 1, 12);
  if (year.length === 4) {
    const currentYear = new Date().getFullYear();
    year = clamp(year, currentYear - 150, currentYear - 1);
  }
  if (day.length === 2) {
    const lastDay = year.length === 4 ? new Date(Number(year), Number(month), 0).getDate() : 31;
    day = clamp(day, 1, lastDay);
  }
  return [month, day, year].filter(Boolean).join("/");
}

dob.addEventListener("focus", () => { dob.placeholder = "MM/DD/YYYY"; });
dob.addEventListener("blur", () => { dob.placeholder = "Date of birth"; });
dob.addEventListener("input", () => {
  dob.setCustomValidity("");
  dob.value = formatBirthday(dob.value);
});

function addCarrierPrefill(destination, input) {
  const id = special.get(input.value) ?? carriers.get(input.value);
  if (id == null) return false;
  destination.searchParams.set("nourishPayerId", id);
  // These carriers bypass the separate plan step in hero-filter-search.js.
  if (["Community Health Network", "Other"].includes(input.value)) {
    destination.searchParams.set("planName", input.value);
  }
  return true;
}

function continueSignup(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    trackClick(hero);
    return;
  }
  event.preventDefault();
  const [month, day, year] = dob.value.split("/");
  const birthday = year + "-" + month + "-" + day;
  if (dob.value && (dob.value.length !== 10 || formatBirthday(dob.value) !== dob.value)) {
    dob.setCustomValidity("Enter a valid date of birth in MM/DD/YYYY format.");
    dob.reportValidity();
    return;
  }
  // Only the final navigation receives prefill. Keep the link and event URL clean.
  const first = document.querySelector("#first-name").value.trim();
  const last = document.querySelector("#last-name").value.trim();
  const destination = new URL(hero.href);
  const hasInsurance = addCarrierPrefill(destination, payer);
  trackClick(hero, {
    has_first_name: Boolean(first), has_last_name: Boolean(last),
    has_birthday: Boolean(dob.value), has_insurance: hasInsurance
  });
  if (first) destination.searchParams.set("firstName", first);
  if (last) destination.searchParams.set("lastName", last);
  if (dob.value) destination.searchParams.set("patientBirthday", birthday);
  location.assign(destination.href);
}

function findDietitians(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    trackClick(directoryLink);
    return;
  }
  event.preventDefault();
  const destination = new URL(directoryLink.href);
  const hasInsurance = addCarrierPrefill(destination, directoryPayer);
  trackClick(directoryLink, { has_insurance: hasInsurance });
  const state = search.elements.state.value;
  if (state) destination.searchParams.set("state", state);
  location.assign(destination.href);
}

search?.addEventListener("submit", findDietitians);
directoryLink?.addEventListener("click", findDietitians);

form.addEventListener("submit", continueSignup);
hero.addEventListener("click", continueSignup);
loadCarriers();
if (window.rudderanalytics) track("Viewed Page", {
  path: location.pathname, search: location.search, title: document.title,
  url: location.href, referrer: withoutPrefill(document.referrer)
});
