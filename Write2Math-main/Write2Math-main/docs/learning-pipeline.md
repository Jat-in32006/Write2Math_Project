# Write2Math learning data lifecycle

## Automatic intake

- Recognition uploads are transient and are not retained by the recognition API.
- Corrections are shared only after the user opts in. The private Vercel Blob store receives the image and a separate correction record; neither is public.
- The endpoint checks image signatures and basic LaTeX brace, bracket, and environment balance. It deduplicates image bytes and identical correction records, then automatically adds format-valid examples to the private candidate manifest. No administrator approval is required for intake.
- These checks cannot tell whether the user's LaTeX matches the handwriting. Candidates expire after `LEARNING_PENDING_RETENTION_DAYS` (30 days by default) unless consent is withdrawn sooner. This dataset is not ground truth until independently measured.
- Users can withdraw shared examples from the same browser. The deletion key stays in local storage; clearing browser data loses that key.
- Storage intake pauses at 90% of `LEARNING_STORAGE_BUDGET_BYTES` (500 MiB by default). Daily maintenance runs at 03:00 UTC, removes expired records and orphan images, refreshes the manifest, and overwrites one compact report.
- User confidence is `null`; the recognizer does not provide a calibrated score. Error categories are heuristic edit groupings, not measured symbol error rates.

## Model training status

The dashboard at `/admin/learning` requires the secret in the ignored local `.learning-admin-token` file. It displays actual candidate counts, storage bytes, and heuristic categories. Recognition-request totals and accuracy remain unavailable because those measurements are not collected.

The current 104M Screen2Tex artifact is quantized ONNX inference weights; the corresponding trainable checkpoint and training code are not in this app. Candidates currently do **not** train or update the live recognizer. A real automatic training job still needs a compatible trainable model, a training runner, and a promotion gate that beats the existing fixed benchmark without regressions. Until then, this system automates consented candidate collection, not model learning.

## Hosting limits

The Vercel Blob app budget is separate from account-wide usage. Monitor the dashboard because the free allowance is shared across services. Hobby Blob is free within its included limits; exceeding them can suspend Blob access until usage falls. See [Vercel Blob usage and pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) and [Hobby plan limits](https://vercel.com/docs/plans/hobby).
