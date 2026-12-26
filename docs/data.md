# What is stored, where, and for how long

The demo stores **no photos**. All sample children are invented.

| Data | Where | How long |
| --- | --- | --- |
| Child's first name, avatar choices, dedication | `DATA_DIR/jobs.sqlite` | Removed 60 days after the job ends |
| Recipient name, address, phone | `DATA_DIR/jobs.sqlite` | Removed 60 days after the job ends |
| Interior and cover PDF (contain the name and dedication) | `DATA_DIR/files/<keyed hash>/` | Deleted 60 days after the job ends |
| Order and line ids, state, tracking | `DATA_DIR/jobs.sqlite` | Kept, so a late webhook cannot make a second book |
| Alerts (order number and problem; no names or addresses) | `DATA_DIR/outbox/alerts.jsonl` | Until removed by hand |

- "Job ends" means fulfilled, cancelled, rejected or dead. A job that never ends (for example a print job left
  unpaid at Lulu) **keeps its data and PDFs** until a privacy delete arrives.
- Lulu receives the name, address, phone, the two PDFs and the **shop's** email address, not the buyer's.
- PDF links are signed and expire after 7 days.
- `customers/redact` and `shop/redact` remove the data and PDFs at once, also while a book is being made. PDFs
  left by a crash during a delete are removed at the next start or purge.
- Deleted values are overwritten in the database (SQLite `secure_delete`) and the write-ahead log is emptied.
  This does not reach backups, disk snapshots or what the drive itself keeps.
- A dead job whose data was deleted cannot be retried if it still needed that data to make the book.
- The database and files are **not encrypted by this code**. A real shop needs an encrypted disk, restricted
  access and backups.
- Name and address are Shopify "protected customer data"; an app must request access to it:
  <https://shopify.dev/docs/apps/launch/protected-customer-data>
- Lulu keeps its own copies under its own terms; how long is **unknown** to me.
