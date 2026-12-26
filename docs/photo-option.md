# Option B: turning customer photos into line drawings (feasibility only)

No photo code is in this project, and no real person's photo was used. Licence pages read 2026-12-26.

## What could do it

| Way | How it works | Privacy | Cost | Weak points |
| --- | --- | --- | --- | --- |
| Classic edge detection ([OpenCV](https://github.com/opencv/opencv/blob/4.x/LICENSE), Apache 2.0) | Finds brightness edges, then cleans them | Stays on your own server | No licence fee; small server | Messy on hair, patterns and busy rooms; faces often look odd |
| A line-drawing model you host (for example [informative-drawings](https://github.com/carolineec/informative-drawings), code under MIT) | A neural network draws the photo | Stays on your own server | Needs more memory or a GPU | The licence of the downloadable weights and their training data is **unknown** to me and must be checked before selling |
| A paid cloud image service | Photo is sent to an outside company | The photo leaves your system; their terms on children's photos and retention must be read | Per image; price **unknown** (not checked) | Likeness can drift; the service or price can change |

## Where it usually fails

Dark or blurred photos, faces that are small in the frame, several people, strong shadows, glasses glare, and
busy backgrounds. The printed line is permanent, so a bad drawing becomes a refund.

## What it would need before launch

1. A trial on 30 to 50 photos whose owners agreed to it, with the results judged by the shop owner.
2. A preview that the customer approves before paying, or a person who checks every page before printing.
3. Consent from a parent or guardian, a stated deletion date (for example 30 days after shipping), encryption,
   and no use of photos for training.
4. A check of the privacy law where the buyers live (children's data rules differ by country).

My view: start with option A (the avatar). Add photos only after the trial shows the drawings are good enough.
