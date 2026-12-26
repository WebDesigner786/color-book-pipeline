# Changelog

## 0.1.1 (2026-12-27)

- A privacy delete during a render, or a crash during a delete, leaves no PDF on disk.
- `retry` after a refused PDF makes, uploads and checks the files again.
- Deleted personal data is overwritten in the database; an unwritable alert file no longer fails a webhook.
- Alerts for refunds and order edits after payment.
- Licence: all rights reserved, for viewing and evaluation.
- 47 automated tests.

## 0.1.0 (2026-12-26)

- Shopify `orders/paid` intake with signature check, cancellation and privacy topics.
- Job store with one job per order line, leases, retries, dead-letter state and alert outbox.
- Original 24 page colouring story with a customisable avatar; print-ready interior and cover PDFs.
- Lulu Print API client with a local mock; status notifications and polling; Shopify fulfilment call.
- 39 automated tests.
