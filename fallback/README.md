# Nourish Webflow fallback

During a Webflow outage, patients can use this site to check coverage, find a dietitian and sign up as long as the signup app is available.

**This is a December 2026 snapshot of nourish.com.** We don’t plan to keep it in sync with day-to-day changes in Webflow. Update it manually when a change affects patient access, consent or the accuracy of legal disclosures. Examples include a new signup URL or revised privacy terms.

## Scope

| Area | Included | Left out |
| --- | --- | --- |
| Patient pages | Homepage and Am I Covered, including patient stories, Trustpilot reviews, the Nourish Guarantee and FAQs | Blog, full Help Center, careers and separate pages for each condition, location or insurer |
| Signup | Name, date of birth and carrier selection, with a backup carrier list if the API is down | Eligibility checks and booking stay in the signup app |
| Finding care | Featured dietitians, ratings, state and insurance filters, and links to the directory and referral app | Full provider profiles, directory results and referral forms |
| Privacy and analytics | Ten legal and policy documents, Your Privacy Choices, OneTrust, RudderStack and campaign attribution | Statsig experiments and automatic policy updates |

## How it works

The pages are written directly in HTML with shared CSS and plain JavaScript. We serve fonts and images locally so the pages can load without Webflow.

- `vercel.json` routes insurance links to Am I Covered and FAQ links to the homepage questions. Unrecognized paths serve the homepage.
- `assets/signup.js` preselects known carriers and adds patient details only to the final navigation to signup. Keep those details out of link attributes and analytics events.
- `assets/attribution.js` stores campaign parameters in the current tab and clears them after 30 minutes of inactivity. Only allowed campaign parameters pass through redirects.

## Deployment and failover

We’ll deploy `fallback/` as the root of a separate Vercel project. Choose the **Other** framework preset and leave the build command blank.

Deploying the project leaves live traffic on Webflow. The [failover plan](https://app.notion.com/p/432cc837c1d0807c9399fdd7f593927d) covers DNS changes and switching back after recovery.

## Search indexing during an outage

`vercel.json` adds `X-Robots-Tag: noindex` on every host except `www.nourish.com` and `nourish.com`. Keep that rule out of the HTML so it doesn’t follow the site onto the production domains during failover.

| Request | Response |
| --- | --- |
| Homepage, Am I Covered and the ten legal documents | `200` with a canonical link to the corresponding URL on `www.nourish.com` |
| Static assets and `robots.txt` | `200` with the requested file |
| `/sitemap.xml` | `503` with `Retry-After: 3600` and `Cache-Control: no-store`. Webflow serves the sitemap again after recovery. |
| Other paths, including insurer, provider, referral and FAQ links | `503` with `Retry-After: 3600` and `Cache-Control: no-store`. Visitors still get the coverage form, a page that redirects them or the homepage. |

[Google recommends limiting 503 responses to short outages](https://developers.google.com/search/docs/crawling-indexing/pause-online-business). Restore Webflow as soon as it recovers.

## Verification

Run `node --test fallback/fallback.test.cjs` from the repository root with Playwright and Chromium installed. The tests simulate Vercel routing and intercept external requests. Use synthetic patient data only.

Before switching DNS, verify the deployed [Vercel routes](https://vercel.com/docs/project-configuration/vercel-json#routes). Check the response headers on the preview hostname and both production hostnames using a DNS override. Confirm that an unsupported URL returns the fallback HTML with a `503` and that signup works from that page. Check that `/robots.txt` and the scripts return `200` and `/sitemap.xml` returns `503`.

On staging, verify deep links, carrier loading, signup, consent and event delivery. Local previews use OneTrust’s test configuration. Other hosts use the published configuration. RudderStack loads only on `nourish.com` and `www.nourish.com` unless you add the staging hostname to `assets/analytics.js`.

The ten legal documents matched production on December 13, 2026. When refreshing them, compare rendered text, links, lists and table cells.
