// Start tracking only after prefill has been removed from the URL.
const live = typeof cleanUrl !== "undefined" && location.href === cleanUrl &&
  ["nourish.com", "www.nourish.com"].includes(location.hostname);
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
