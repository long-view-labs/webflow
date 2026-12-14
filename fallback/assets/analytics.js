// Keep the carrier in memory only. Clean the URL before either SDK starts.
const incomingCarrier = new URLSearchParams(location.search).get("insurance") ||
  location.pathname.match(/^\/insurance-dietitians\/([^/]+)/i)?.[1];

// Old signup links can contain prefill. Remove it before the SDK reads the page URL.
function withoutPrefill(href) {
  if (!href) return "";
  const page = new URL(href);
  if (/^\/insurance-dietitians\//i.test(page.pathname)) {
    page.pathname = "/does-my-insurance-cover-nutrition";
  }
  for (const key of [...page.searchParams.keys()]) {
    if (/^(firstName|lastName|patientBirthday|nourishPayerId|planName|insurance|insurancePlan|insurancePlanName|insuranceCarrier|payerId|dob)$/i.test(key)) {
      page.searchParams.delete(key);
    }
  }
  return page.href;
}
const cleanUrl = withoutPrefill(location.href);
if (cleanUrl !== location.href) history.replaceState(null, "", cleanUrl);
// Keep local and preview visits out of production analytics.
const live = ["nourish.com", "www.nourish.com"].includes(location.hostname);
if (live) window.__nourish_apex = "nourish.com";

if (live) !(function () {
  var e = (window.rudderanalytics = window.rudderanalytics || []);
  e.methods = [
    "load",
    "page",
    "track",
    "identify",
    "alias",
    "group",
    "ready",
    "reset",
    "getAnonymousId",
    "setAnonymousId",
    "getUserId",
    "getUserTraits",
    "getGroupId",
    "getGroupTraits",
    "startSession",
    "endSession",
    "getSessionId",
  ];
  e.factory = function (t) {
    return function () {
      e.push([t].concat(Array.prototype.slice.call(arguments)));
    };
  };
  for (var t = 0; t < e.methods.length; t++) {
    var r = e.methods[t];
    e[r] = e.factory(r);
  }
  e.loadJS = function () {
    var t = document.createElement("script");
    ((t.type = "text/javascript"),
      (t.async = !0),
      (t.src =
        "https://jssdk-proxy." +
        (window.__nourish_apex || "usenourish.com") +
        "/v3/modern/rsa.min.js"));
    var r = document.getElementsByTagName("script")[0];
    r.parentNode.insertBefore(t, r);
  };
  // Load eagerly so we count visitors who leave before interacting with the page.
  (e.loadJS(),
    e.load(
      "2aOoUzHccHpDljomHWiSCOqQAv5",
      "https://dataplane-proxy." +
        (window.__nourish_apex || "usenourish.com"),
      {
        consentManagement: {
          enabled: true,
          provider: "oneTrust",
        },
      },
    ),
    e.page());
})();
