# Arena result. Solo software that makes money fast at $0

Goal. Find the best software to build solo that makes money as soon as possible, with a $0 budget. Every idea had to pass a $0 check with cited sources before scoring.

## Synthesis note

Base. QuoteChase for trades, candidate 1 idea 1, at /tmp/opencode/arena-money/candidate-1.md.

Cross-judge. One judge read all 8 candidate files and scored the top 12 ideas on five criteria. The judge seat ran on the parent model per arena cross-judge pool inherit-parent in pstack-models.md. The cross-vendor check did not run. The judge agreed with candidate 1's top pick and ranked QuoteChase first at 23 of 25.

Grafts folded into the base.

- From DormantWinBack (candidate 1, idea 4). A flat $49 first chase run on a large stale list, sold before the $29 per month subscription.
- From PoliteChaser (candidate 3, idea 7). A named tone ladder. Friendly at day 2, firm at day 7, final at day 14. Plus one click won or lost so the sequence stops cleanly.
- From CatalogClean (candidate 2, idea 2). Lead the shop visit with the count and dollar value of stale quotes in the owner's own list. The dashboard headline is total dollars at risk, not a feature list.
- From ClaimPacket (candidate 5, idea 2). A flat fee packet for a timed case. An expiring quote or a quote above an owner named dollar threshold gets a flat fee chase packet.
- From CartPulse (candidate 8, idea 1). The stop rule. Any reply, accept, or owner marked won ends every later send at once and emails the owner.

Convergence. Four lenses independently arrived at the timed email chase ladder with a stop on conversion. QuoteChase and DormantWinBack in candidate 1, PoliteChaser in candidate 3, and CartPulse in candidate 8. That is the strongest demand signal in the arena.

Rejected at scale. 71 ideas passed the candidate $0 checks. The judge cut the field to 12. Ideas that need SMS, a paid data API, a custom domain, or an app store fee died in the candidate files before scoring. Fragile $0 claims the judge flagged sit in the candidate files. The main ones are buyer supplied email accounts, shared free pools across customers, and public source that anyone can fork to remove a license check.

Verification. The $0 check on the winner was rerun on 15 Dec 2026 against live pages. Resend Free is $0 per month, 3,000 emails per month, 100 emails per day, 3 domains (https://resend.com/pricing). Cloudflare Workers Free allows 100,000 requests per day and 10 ms CPU per invocation, and D1 Free allows 5 GB storage, 5 million rows read per day, and 100,000 rows written per day (https://www.cloudflare.com/plans/ , https://developers.cloudflare.com/workers/platform/pricing/). Jobber Connect costs $99 per month billed annually and lists automated quote and invoice follow-ups (https://www.getjobber.com/pricing/). $0 means $0 upfront builder cost. Payment processing on revenue is a percentage taken from money earned, not an upfront cost.

## Winner. QuoteChase for trades

Buyer. Solo and small crew trades. HVAC, plumbing, electrical, roofing, landscaping, and remodelers who quote by phone, text, or paper.

Problem. Quotes go cold because nobody follows up on day 2, day 7, and day 14.

MVP, 3 to 4 days. Owner enters customer name, email, job description, and amount, or imports them by CSV. The system sends three emails on days 2, 7, and 14 from the owner's domain, friendly then firm then final. Each email carries an accept link. Any reply, accept, or owner marked won stops the sequence at once and emails the owner. The dashboard lists open quotes sorted by amount, oldest first, with total dollars at risk as the headline number.

$0 stack. GitHub Free for code (https://github.com/pricing). Cloudflare Workers Free, D1 Free, Cron Triggers for the sends, and a free pages.dev domain (https://www.cloudflare.com/plans/ , https://developers.cloudflare.com/workers/configuration/cron-triggers/ , https://developers.cloudflare.com/pages/configuration/custom-domains/). Email runs through the buyer's own Resend Free account on the buyer's domain, $0, 3,000 emails per month, 100 per day (https://resend.com/pricing). No SMS, no calendar login, no payments held by the builder.

Known friction. The buyer creates a Resend account, verifies a domain, and pastes an API key. That setup is the weakest point of the winner. Do it live in the shop during the first visit. Domain verification needs DNS records the owner may not control. A trade with no website domain cannot finish setup. That buyer is out for this product.

First 3 paying users, free. Walk into 15 local trade shops with last month's unsent quote list. Show the total dollars in stale quotes first. Load 10 real stale quotes live and show the follow up schedule. Offer one flat $49 chase run on the stale list, or $20 for the first month paid before leaving.

Price. $29 per month solo, $49 per crew. Jobber Connect costs $99 per month billed annually for automated quote and invoice follow-ups, and Jobber sells a Pipeline add-on at $49 per month to stop leads going cold (https://www.getjobber.com/pricing/). One recovered quote pays for years at $29.

Kill test. Load 30 real stale quotes across 3 trades in week 1. If fewer than 2 quotes get a reply or an accept within 14 days, the email channel fails and the idea is wrong. Stop.

## Ranked shortlist

Scores are the cross-judge's, 1 to 5 per criterion. Criteria in order. Days to first paying user. $0 evidence strength. Buyer already spending on the exact job. Solo build and run burden. Kill test sharpness.

### 1. QuoteChase for trades. 23 of 25. $29 solo, $49 crew, per month

Candidate 1, idea 1. Full evidence at /tmp/opencode/arena-money/candidate-1.md lines 20 to 28. Buyer spend proof is Jobber Connect at $99 per month. Weak spot is buyer Resend setup friction. Detailed above as the winner.

### 2. ReviewQR. 22 of 25. $39 per location, per month

Candidate 1, idea 2. Restaurants, salons, cafes, clinics, and trades print QR cards that ask for a private rating first and always show a Google review button. $0 stack needs no email and no API key. The owner supplies the Google link. Incumbent proof is NiceJob Starter at $95 per month and GatherUp at $99 per month for one location. First users come from walking one commercial street with the owner's review count set against a competitor. Kill test. One busy location for 14 days. Google clicks under 2 per day kills it.

### 3. SEC filing watch. 22 of 25. $19 per month

Candidate 7, idea 3. Watch SEC filings for named companies and alert subscribers the moment a filing lands. The SEC data feed needs no auth and no key, per the candidate file. BamSEC sells watched company alerts at $69 per month. Weak spot is the kill test needs an earnings week with at least one real alert. Full evidence at /tmp/opencode/arena-money/candidate-7.md.

### 4. WhiteBg Batch. 22 of 25. $39 per year

Candidate 2, idea 7. Bulk white background product photos for marketplace sellers, processed in the buyer browser with an Apache-2.0 model. Pixelcut Pro sells the same job at $8 to $10 per month. Weak spot is edge quality on hair and glass, admitted in the file. Full evidence at /tmp/opencode/arena-money/candidate-2.md.

### 5. ReportReady. 21 of 25. $19 to $29 per month

Candidate 3, idea 1. Monthly client reporting for agencies from CSV exports. AgencyAnalytics charges $20 per client per month for the same job. Weak spot is fixed GA4 and ads CSV templates that break when export formats change. Full evidence at /tmp/opencode/arena-money/candidate-3.md.

### 6. ProofPin. 21 of 25. $15 solo, $25 studio, per month

Candidate 3, idea 4. Pinned client feedback on screenshots for agencies and freelancers. BugHerd Standard costs $50 per month for the same job. Weak spot is screenshot storage in one shared 10 GB-month R2 free pool. Full evidence at /tmp/opencode/arena-money/candidate-3.md.

### 7. BaySheet vehicle inspections. 21 of 25. $39 per month

Candidate 4, idea 5. Vehicle inspection sheets for auto repair shops, run on a tablet in the shop. Tekmetric Start costs $179 to $199 per month with inspections included. Weak spot is builder R2 storage for shop photos across all customers. Full evidence at /tmp/opencode/arena-money/candidate-4.md.

### 8. DormantWinBack. 21 of 25. $39 per month, or $49 first campaign

Candidate 1, idea 4. Rebooking emails to clients dormant for 90 and 180 days, segmented from a CSV the owner already has. NiceJob Pro costs $135 per month and includes rebooking reminders by last service date. Weak spot is the buyer Resend daily cap of 100 emails, which stretches a 500 person list over 6 days. Full evidence at /tmp/opencode/arena-money/candidate-1.md lines 50 to 58. The $49 first campaign graft from this idea is in the winner.

### 9. ClaimPacket. 21 of 25. $12 flat per packet

Candidate 5, idea 2. A flight delay compensation claim packet built as a browser form and PDF. AirHelp takes 35 percent of compensation up to $650 for the same job. Weak spot is buyers appear in public only on disruption days. Full evidence at /tmp/opencode/arena-money/candidate-5.md.

### 10. PoliteChaser. 21 of 25. $8 per month

Candidate 3, idea 7. Invoice payment reminders for freelancers with a named tone ladder. Weak spot is the $259 per month incumbent Chaser is enterprise pricing, so solo buyer spend is thinly proven. The tone ladder graft from this idea is in the winner. Full evidence at /tmp/opencode/arena-money/candidate-3.md.

### 11. CertSlip. 21 of 25. $39 per month

Candidate 4, idea 1. Browser only certificate slip generation as a PDF. No storage and no email in the MVP. Weak spot is ProShop custom pricing, so the file gives no public dollar price for buyer spend. Full evidence at /tmp/opencode/arena-money/candidate-4.md.

### 12. SpecBreak. 20 of 25. $19 per repo, per month

Candidate 6, idea 1. An OpenAPI breaking change gate that runs in the customer's GitHub Actions. Bump.sh charges $50 to $120 per month and gates breaking change detection behind paid plans. Weak spot is the public Action source. Anyone can fork it and remove the license check. Full evidence at /tmp/opencode/arena-money/candidate-6.md lines 31 to 53.

## What the $0 check killed

SMS in every form. Per message pricing everywhere, and free tiers that are trial credits. Google Places based review dashboards. The Places API requires billing setup before the first request. Native apps, because Apple charges for a developer account. Lemon Squeezy for first sales. Two candidates found new signups closed and a shutdown date of 31 March 2027 on its pricing page. Stripe and Gumroad take a percentage of revenue and charge $0 upfront, so they pass. Shopify App Store listing at a one-time $19 registration fee and Chrome Web Store publishing at a one-time fee. Both fail strict $0. Paid domains. Every surviving idea uses a free pages.dev or workers.dev subdomain, or the buyer's own domain.

## Run order

Build QuoteChase. Week 1 is 15 shop visits and 30 loaded stale quotes. The 14 day kill test decides. If email replies fail, the fallback with the same chase ladder shape is CartPulse for WooCommerce from candidate 8, which runs on the customer's WordPress host. Sources for every candidate sit in /tmp/opencode/arena-money/candidate-1.md through candidate-8.md.
