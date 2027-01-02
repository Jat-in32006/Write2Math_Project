# Write2Math Sequential Kaggle Pipeline

This folder runs seven Kaggle training stages from one trigger. GitHub Actions only runs the state machine. Training runs on Kaggle.

## Files

- `pipeline/orchestrator.py`: state machine. It pushes Kaggle kernels, polls them, checks outputs, retries failures and starts the next stage.
- `pipeline/config.json`: stage paths, retry limit, timeouts and test modes.
- `pipeline/templates/stage_template.py`: shared code for all stage scripts.
- `pipeline/build_stages.py`: builds the real and smoke stage scripts.
- `kaggle-math-ocr/pipeline_stages/real/stage1` ... `stage7`: seven real stage kernels with `enable_gpu: true`.
- `kaggle-math-ocr/pipeline_stages/smoke/stage1` ... `stage7`: seven light test kernels with CPU only.
- `.github/workflows/write2math-pipeline.yml`: one-time manual trigger and 15-minute scheduled ticks.
- `pipeline/state/runtime.json`: current pipeline state.
- `pipeline/reports/<run_id>/`: downloaded stage result files.
- `pipeline/logs/`: orchestrator logs.

## One-time setup

Add two repository secrets in GitHub:

- `KAGGLE_USERNAME`
- `KAGGLE_KEY`

The workflow writes them to a temporary `kaggle.json`. Secrets are not stored in the repository.

## One trigger

Open GitHub Actions, select **Write2Math Kaggle Training Pipeline**, click **Run workflow**, then choose:

- `mode: full`
- `action: start`

This starts Stage 1. The scheduled workflow checks the state every 15 minutes. It starts the next stage only after the current stage finishes with a valid checkpoint and result file.

Do not run `start` again while the pipeline is active. The orchestrator treats a second `start` as an `idempotent` tick and does not launch duplicate training.

## Modes

- `full`: the seven real GPU stages.
- `smoke`: seven fast CPU stages that test the full chain.
- `failure_test`: same as smoke, but Stage 2 fails once on purpose. The orchestrator must not start Stage 3 until the retry succeeds.

A local test can run with:

```bash
python pipeline/orchestrator.py --action run --mode failure_test --sleep 15
```

Stop the local loop with Ctrl+C. This does not cancel Kaggle kernels. To stop the state machine, use `--action reset`.

## Stage chain

1. Baseline: start from the current production export and train on the full training pool (220k examples, 4,500 steps).
2. Architecture and hyperparameters: new learning rate and weight decay.
3. Augmentation and synthetic handwriting: rotation, contrast, stroke thickness and noise.
4. Difficult symbols: balanced mix with D, Q, rho, gamma, overline, sums, integrals, fractions, roots and matrices.
5. Advanced fine-tuning: lower learning rate, cosine schedule.
6. Hard example mining: find wrong training examples with the current model (1,200 mined), then train on them plus random examples.
7. Final benchmark: score on the same 240 held-out images, select the best stage checkpoint and export the production model artifact.

Every training stage evaluates on 400 validation examples from the MathWriting validation split. It passes forward the better of the new model and the previous best. The 240 test images are used only in Stage 7.

## Safety rules

- A stage advances only when Kaggle status is `COMPLETE` and `stage_result.json` has the correct run ID, stage number, status `SUCCEEDED` and a non-empty checkpoint.
- An `ERROR` or `CANCELED` stage is retried once by default. A failed second attempt stops the pipeline.
- A running stage has a timeout. A queued stage has a queue timeout.
- The state file records stage number, kernel, version, status, start and finish times, retry count, checkpoint and metrics.
- The next stage gets the previous checkpoint through `kernel_sources`. No local checkpoint upload is needed.
- Stage 7 writes `benchmark_report.json`, `pipeline_manifest.json` and `production_export/` to its Kaggle output.
- The pipeline does not overwrite the live Write2Math model. Deploy the exported artifact separately.
