# Nourish outage fallback

This static site keeps signup available during a Webflow outage. The [failover plan](https://app.notion.com/p/432cc837c1d0807c9399fdd7f593927d) covers hosting, DNS and recovery. Use this directory as the project root. No build step is needed.

## Routing and attribution

The routes in `vercel.json` take precedence over the homepage catch-all. Carrier links open the coverage page. Known carriers prefill the form in memory. Unrecognized carriers leave the field blank. The referral and directory pages forward visitors to the app and signup site. FAQ links open the homepage questions. Every fallback page includes `noindex`. Keep that directive out of the primary site.

Both landing pages use `assets/signup.js` for signup and carrier selection. Only campaign parameters from `assets/attribution.js` pass through redirects. Session storage retains them for 30 minutes of inactivity in the same tab. A new campaign replaces them. An external visit without campaign parameters clears them.

## Local checks

With the repository's Playwright dependency and Chromium installed, run `node --test fallback/fallback.test.cjs` from the repository root. The tests intercept browser requests, including signup and analytics. They simulate the routing rules. Use synthetic inputs only.

Loopback previews use the OneTrust test configuration so the banner can remember a dismissal across pages. Other hosts use the published configuration. The site requests the carrier list from the app. RudderStack loads eagerly on `nourish.com` and `www.nourish.com` only. Before testing delivery on a staging subdomain, add the agreed hostname to the allowlist in `assets/analytics.js` and confirm its OneTrust configuration. Verify consent, event delivery, carrier API access and deep links on the deployed test host.

## Maintenance

The ten legal and policy documents were checked against production on December 13, 2026. Refresh them when the published documents change. Compare rendered text, links, lists and table cells, including the privacy policy table. The guarantee and FAQs are snapshots from December 13, 2026.

The featured dietitian ratings are a snapshot of the Nourish homepage from December 12, 2026. Check each rating against the published profile when refreshing the fallback.

Keep consent and tracking in sync with `global-head.html`, the published site's RudderStack snippet and the event properties in `global.js`. Compare payer IDs, exclusions and signup parameters with `hero-filter-search.js`. Only the final signup navigation receives the entered patient details. Keep them out of link attributes and event payloads.
