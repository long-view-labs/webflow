const attribution = (() => {
  const keys = new Set([
    "gclid", "gbraid", "wbraid", "gad_source", "gad_campaignid", "matchtype",
    "fbclid", "msclkid", "ttclid", "oppref", "im_ref", "nsh_cam"
  ]);
  function campaign(search) {
    const params = new URLSearchParams();
    for (const [key, value] of new URLSearchParams(search)) {
      const normalized = key.toLowerCase().replace(/^utm-/, "utm_");
      if (normalized.startsWith("utm_") || keys.has(normalized)) params.append(normalized, value);
    }
    return params;
  }

  const current = campaign(location.search);
  const storageKey = "nourish.fallback.campaign";
  try {
    const now = Date.now();
    let params = current;
    if (!current.size) {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      const external = document.referrer && new URL(document.referrer).host !== location.host;
      if (!saved || external || now - saved.lastTouch >= 30 * 60 * 1000) {
        sessionStorage.removeItem(storageKey);
        return current;
      }
      params = campaign(saved.search);
    }
    sessionStorage.setItem(storageKey, JSON.stringify({ lastTouch: now, search: params.toString() }));
    return params;
  } catch {
    // Storage can be unavailable in private browsing.
    return current;
  }
})();
