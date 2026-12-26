# Personalised colouring book pipeline (demo)

A demo by a computer science student; not client work. The code was written by Claude Code, an AI coding tool.

Copyright 2026 Muhammad Abdullah, all rights reserved, shown for viewing and evaluation only ([LICENSE](LICENSE)); the
bundled Andika font stays under its own [OFL licence](assets/fonts/OFL.txt).

A shop sells a personalised colouring book. When an order is paid, this program makes a print-ready interior and
cover PDF with the child's avatar, sends them to the Lulu printing service, saves the tracking number and marks
the order as shipped. The printer and the shop are **pretend (mock) versions on your own computer**.

![Covers](docs/contact-covers.png)
![Sample pages](docs/contact-sheet.png)

Sample files: [interior](docs/sample-zoe-interior.pdf), [cover](docs/sample-zoe-cover.pdf),
[second interior](docs/sample-maximiliano-interior.pdf), [second cover](docs/sample-maximiliano-cover.pdf).

## Try it

Needs Node.js 22.18 or newer (built and tested on 24).

```
npm install
npm run demo        # the whole flow, about 5 seconds
npm test            # 47 automated tests, about 1 minute
npm run samples     # remake the sample PDFs and pictures
npm run typecheck
```

## What works

- **Order intake.** Checks Shopify's signature on the raw body (constant-time compare). Reads the line item
  properties `Child name`, `Hair`, `Glasses`, `Outfit`, `Dedication`. Bad input becomes a "rejected" job with a
  plain reason and an alert.
- **One book per order line.** A unique key in the database; repeated, ten-at-once and out-of-order webhooks do
  not make a second book. Before creating a print job it first looks for one with the same reference.
- **Failures.** Retries with growing gaps, a "dead" state after 6 tries, an alert written to a file (nothing is
  sent; if the file cannot be written, the job is logged), and `npm run jobs -- retry <key>`. A retry after a
  refused PDF makes, uploads and checks the files again.
- **The book.** 24 original story pages drawn in code, each followed by a blank back, plus title and dedication
  pages: 52 pages. Ten hair styles, three glasses choices, four outfits.
- **Print sizes.** US Letter 8.5 x 11 in, 0.125 in bleed, 0.5 in safety margin (0.75 in on the bound side),
  cover width from Lulu's spine formula, fonts embedded.
- **Names.** Accented Latin and Cyrillic names print. Arabic, Hebrew, Indic, Chinese, Japanese, Korean, emoji,
  over 20 characters or too wide for the title are refused with the reason.

## What is only mocked or not done

- **Nothing was ever sent to Lulu or Shopify.** No account was created. The request shapes follow their public
  documents, and the mock checks them, but the mock cannot prove that Lulu accepts these files.
- **No printed proof.** Order one copy before selling.
- **The shop page is not built**: the form where a customer picks the avatar (with a preview) still has to be
  added to the Shopify theme.
- Alerts are not emailed. There is no admin screen; a rejected order is corrected by hand.
- **Changes after payment are not applied.** `orders/updated` is ignored with no alert, so an address corrected
  after payment still prints as first ordered. `refunds/create` and `orders/edited` raise an alert but do not
  stop or change the book. A person has to act.
- Each order line is its own print job, so two books in one order ship separately.
- Only one product (US Letter, black and white, paperback). Coil binding, often liked for colouring, is not built.
- Photo-to-line-art is not built: see [docs/photo-option.md](docs/photo-option.md).

## Things to confirm in Lulu's sandbox

| Question | What the code does now |
| --- | --- |
| Is the webhook signature hex or base64? The docs do not say. | Accepts both |
| Which final status does an interior check reach? | Accepts `VALIDATED` or `NORMALIZED` |
| Is there an idempotency key? None was found in the API file. | Searches by `external_id`, waits 2 minutes after an unanswered request. A very late search result could still allow a second job; the 120 minute production delay leaves time to cancel |
| How is a print job paid? Jobs can sit at `UNPAID`. | Writes one alert |
| Does Lulu fetch the PDF again after the 7 day link expires? | Unknown |

## Running it for real (not tried)

Set the variables in [.env.example](.env.example) in your host's settings, then `npm start`. It needs one host
that runs Node with a disk that survives restarts, and a public https address. Which free host fits was not
tested. Cloudflare Workers' free plan is not a fit as written: it allows
[10 ms of CPU per request](https://developers.cloudflare.com/workers/platform/limits/) and making one book takes
about half a second on a laptop. Start against `https://api.sandbox.lulu.com` (the default).

## Monthly and per-book costs (read 2026-12-26, check before relying on them)

| Item | Cost |
| --- | --- |
| Printing one 52 page book | USD 2.16 + 52 x 0.0385 = about 4.16, before shipping and tax ([Lulu spec sheet](https://assets.lulu.com/media/specs/lulu-print-api-spec-sheet.xlsx)) |
| Shipping | Depends on address and speed; not checked ([price calculator](https://developers.lulu.com/price-calculator)) |
| Lulu API monthly fee | None is stated in the [API docs](https://api.lulu.com/docs/); confirm with Lulu |
| Shopify | The plan the shop already has; not checked ([pricing](https://www.shopify.com/pricing)) |
| Hosting | From 0 if a suitable free tier is found. Cloudflare's paid plan is [USD 5 minimum](https://developers.cloudflare.com/workers/platform/pricing/), and the code would need porting |
| PDF storage | A sample book is about 0.15 MB. Cloudflare R2 has a [10 GB free tier](https://developers.cloudflare.com/r2/pricing/) (not wired in) |
| Font | Free: [Andika](assets/fonts/OFL.txt) by SIL, Open Font License 1.1 |

Runtime libraries: `pdf-lib` and `@pdf-lib/fontkit` (both free). The rest is built into Node.

## Documents used (read 2026-12-26)

- [Lulu Print API docs](https://api.lulu.com/docs/) and its
  [OpenAPI file](https://api.lulu.com/api-docs/openapi-specs/openapi_public.yml): token, print jobs, cover
  dimensions, interior and cover validation, webhooks, statuses, sandbox, rate limits. It says `pod_package_id`
  is moving to a dotted form and the old form ends 1 February 2027; this code uses the dotted form.
- [Lulu Book Creation Guide](https://assets.lulu.com/media/guides/en/lulu-book-creation-guide.pdf): bleed,
  safety margin, gutter, spine, embedded fonts, 32 page paperback minimum.
- [Lulu product specification sheet](https://assets.lulu.com/media/specs/lulu-print-api-spec-sheet.xlsx):
  `0850X1100.BW.STD.PB.060UW444.MXX`, 32 to 800 pages.
- Shopify: [verify deliveries](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries) (HMAC, duplicates,
  8 retries over 4 hours, 5 second limit), [headers](https://shopify.dev/docs/apps/build/webhooks/delivery-structure),
  [orders/paid payload](https://shopify.dev/docs/api/webhooks/latest),
  [fulfillmentCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/fulfillmentCreate),
  [compliance webhooks](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance).
  Duplicates are detected with `X-Shopify-Webhook-Id`, which the docs say retries keep
  (`X-Shopify-Event-Id` only links deliveries from the same action).

Data handling: [docs/data.md](docs/data.md).
