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
