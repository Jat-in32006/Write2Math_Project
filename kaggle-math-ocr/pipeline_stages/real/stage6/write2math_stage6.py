import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch

STAGE = 6
STAGE_NAME = "hard_example_mining"
PIPELINE_RUN_ID = "__RUN_ID__"
SIMULATE_FAILURE = "__SIMULATE_FAILURE__" == "True"
SMOKE = False
KAGGLE_OWNER = "jat24in"
KERNEL_SLUG = "write2math-stage-6"
PREV_KERNEL_SLUG = "write2math-stage-5"
BASELINE_KERNEL_SLUG = ""
STAGE_CONFIG = {'max_steps': 4000, 'max_examples': 220000, 'mine_examples': 1200, 'lr': 3e-06, 'warmup_ratio': 0.03, 'weight_decay': 0.01, 'lr_scheduler_type': 'linear', 'augment': False, 'include_cursive': True, 'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023', 'cursive_split': 'train', 'cursive_cap': 50000, 'cursive_repeats': 1}
HELDOUT_LABELS_JSON = r'''[]'''

ROOT = Path('/kaggle/working')
ROOT.mkdir(exist_ok=True)
RESULT_PATH = ROOT / 'stage_result.json'


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def write_json(path, value):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def write_result(status, extra=None):
    payload = {
        'pipeline': 'write2math-kaggle-7stage',
        'run_id': PIPELINE_RUN_ID,
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'status': status,
        'smoke': SMOKE,
        'kernel': f'{KAGGLE_OWNER}/{KERNEL_SLUG}',
        'timestamp': now_iso(),
        'config': STAGE_CONFIG,
    }
    if extra:
        payload.update(extra)
    write_json(RESULT_PATH, payload)
    return payload


def find_kernel_output(slug):
    if not slug:
        return None
    candidates = [
        Path('/kaggle/input/notebooks') / KAGGLE_OWNER / slug,
        Path('/kaggle/input') / slug,
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    base = Path('/kaggle/input')
    if base.exists():
        for candidate in base.rglob(slug):
            if candidate.is_dir():
                return candidate
    return None


def find_model_dir(root):
    if root is None or not Path(root).exists():
        raise FileNotFoundError(f'Model root not found: {root}')
    root = Path(root)
    names = ['best_model', 'texteller-finetuned-v4', 'texteller-finetuned-v5', 'texteller-finetuned-v6']
    for name in names:
        candidate = root / name
        if (candidate / 'model.safetensors').exists() or (candidate / 'config.json').exists():
            return candidate
    for candidate in root.rglob('model.safetensors'):
        return candidate.parent
    for candidate in root.rglob('config.json'):
        if 'tokenizer_config.json' not in candidate.name:
            return candidate.parent
    raise FileNotFoundError(f'No model directory found under {root}')


def count_files_and_bytes(path):
    path = Path(path)
    if not path.exists():
        return 0, 0
    files = [item for item in path.rglob('*') if item.is_file()]
    return len(files), sum(item.stat().st_size for item in files)


def normalize(value):
    return ''.join(str(value).split())


def clean_prediction(prediction):
    cleaned = prediction.strip()
    if cleaned.startswith(r'\[') and cleaned.endswith(r'\]'):
        cleaned = cleaned[2:-2]
    return cleaned


def smoke_main():
    started = time.time()
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    cuda_available = torch.cuda.is_available()
    gpu_count = torch.cuda.device_count()
    vram_gb = []
    if cuda_available:
        for index in range(gpu_count):
            vram_gb.append(round(torch.cuda.get_device_properties(index).total_memory / (1024 ** 3), 2))

    true_w = torch.arange(1, 9, dtype=torch.float32, device=device).reshape(8, 1) / 10.0
    torch.manual_seed(20261226 + STAGE)
    train_x = torch.randn(256, 8, device=device)
    train_y = train_x @ true_w + 0.05 * torch.randn(256, 1, device=device)
    torch.manual_seed(20261226)
    val_x = torch.randn(64, 8, device=device)
    val_y = val_x @ true_w

    if STAGE == 7:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        model = torch.nn.Linear(8, 1).to(device)
        prev_model_path = prev_root / 'best_model' / 'smoke_model.pt'
        if not prev_model_path.exists():
            raise FileNotFoundError(f'Previous smoke checkpoint not found: {prev_model_path}')
        model.load_state_dict(torch.load(prev_model_path, map_location=device, weights_only=True))
        model.eval()
        with torch.no_grad():
            pred = model(val_x)
            mse = float(torch.mean((pred - val_y) ** 2).item())
        score = max(0.0, 1.0 - mse)
        export_dir = ROOT / 'production_export'
        export_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(prev_model_path, export_dir / 'smoke_model.pt')
        report = {
            'model': 'smoke-final',
            'dataset': 'synthetic smoke benchmark',
            'exact': int(round(score * 20)),
            'total': 20,
            'accuracy': score,
            'mean_squared_error': mse,
            'validation_history': prev_result.get('validation_history', []),
            'selected_stage': prev_result.get('best_stage', STAGE - 1),
        }
        write_json(ROOT / 'benchmark_report.json', report)
        write_json(ROOT / 'pipeline_manifest.json', {
            'pipeline': 'write2math-kaggle-7stage',
            'run_id': PIPELINE_RUN_ID,
            'mode': 'smoke',
            'final_stage': STAGE,
            'selected_stage': report['selected_stage'],
            'benchmark_report': 'benchmark_report.json',
            'production_export': 'production_export',
            'finished_at': now_iso(),
        })
        files, size = count_files_and_bytes(export_dir)
        write_result('SUCCEEDED', {
            'best_model': 'production_export',
            'best_model_files': files,
            'best_model_bytes': size,
            'benchmark_report': 'benchmark_report.json',
            'pipeline_manifest': 'pipeline_manifest.json',
            'production_export': 'production_export',
            'final_benchmark_exact': report['exact'],
            'final_benchmark_total': report['total'],
            'final_benchmark_accuracy': report['accuracy'],
            'val_loss': mse,
            'validation_history': report['validation_history'],
            'best_stage': report['selected_stage'],
            'device': str(device),
            'cuda_available': cuda_available,
            'gpu_count': gpu_count,
            'vram_gb': vram_gb,
            'duration_seconds': round(time.time() - started, 3),
        })
        return

    if STAGE == 1:
        model = torch.nn.Linear(8, 1).to(device)
        prev_state = None
        prev_val_loss = None
        validation_history = []
    else:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        prev_model_path = prev_root / 'best_model' / 'smoke_model.pt'
        if not prev_model_path.exists():
            raise FileNotFoundError(f'Previous smoke checkpoint not found: {prev_model_path}')
        prev_state = torch.load(prev_model_path, map_location=device, weights_only=True)
        model = torch.nn.Linear(8, 1).to(device)
        model.load_state_dict(prev_state)
        prev_val_loss = prev_result.get('val_loss')
        validation_history = prev_result.get('validation_history', [])

    optimizer = torch.optim.Adam(model.parameters(), lr=0.01)
    model.train()
    for _ in range(30):
        optimizer.zero_grad()
        loss = torch.mean((model(train_x) - train_y) ** 2)
        loss.backward()
        optimizer.step()

    model.eval()
    with torch.no_grad():
        val_mse = float(torch.mean((model(val_x) - val_y) ** 2).item())

    latest_dir = ROOT / 'latest_model'
    latest_dir.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), latest_dir / 'smoke_model.pt')

    if SIMULATE_FAILURE:
        raise RuntimeError('Simulated failure after saving a partial latest checkpoint')

    improved = prev_val_loss is None or val_mse < float(prev_val_loss)
    best_state = model.state_dict() if improved else prev_state
    best_dir = ROOT / 'best_model'
    best_dir.mkdir(parents=True, exist_ok=True)
    torch.save(best_state, best_dir / 'smoke_model.pt')

    best_val_loss = val_mse if improved else float(prev_val_loss)
    best_stage = STAGE if improved else validation_history[-1]['stage'] if validation_history else STAGE - 1
    validation_history.append({
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'val_loss': best_val_loss,
        'latest_val_loss': val_mse,
        'improved': improved,
        'selected_stage': best_stage,
    })
    files, size = count_files_and_bytes(best_dir)
    write_result('SUCCEEDED', {
        'best_model': 'best_model',
        'best_model_files': files,
        'best_model_bytes': size,
        'latest_model': 'latest_model',
        'val_loss': best_val_loss,
        'prev_val_loss': prev_val_loss,
        'latest_val_loss': val_mse,
        'improved': improved,
        'best_stage': best_stage,
        'validation_history': validation_history,
        'device': str(device),
        'cuda_available': cuda_available,
        'gpu_count': gpu_count,
        'vram_gb': vram_gb,
        'duration_seconds': round(time.time() - started, 3),
    })


def real_main():
    started = time.time()
    subprocess.check_call([
        sys.executable, '-m', 'pip', 'install', '-q', '--upgrade',
        'transformers==4.47.0', 'huggingface_hub==0.36.2',
    ])
    import requests
    import pyarrow.parquet as pq
    from datasets import concatenate_datasets, load_dataset
    from PIL import Image, ImageEnhance, ImageFilter
    from transformers import AutoImageProcessor, AutoTokenizer, Trainer, TrainingArguments, VisionEncoderDecoderModel

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    cuda_available = torch.cuda.is_available()
    gpu_count = torch.cuda.device_count()
    vram_gb = []
    if cuda_available:
        for index in range(gpu_count):
            vram_gb.append(round(torch.cuda.get_device_properties(index).total_memory / (1024 ** 3), 2))
    per_device_batch = 4 if (cuda_available and vram_gb and min(vram_gb) >= 20.0) else 2
    grad_accum = 2 if per_device_batch == 4 else 4

    model_id = 'Ji-Ha/TexTeller3'
    if STAGE == 1:
        baseline_root = find_kernel_output(BASELINE_KERNEL_SLUG)
        if baseline_root is None:
            raise FileNotFoundError(f'Baseline kernel source not mounted: {BASELINE_KERNEL_SLUG}')
        base_model_path = find_model_dir(baseline_root)
        prev_result = {'status': 'BASELINE', 'val_accuracy': None}
        prev_best_model_path = None
        validation_history = []
    else:
        prev_root = find_kernel_output(PREV_KERNEL_SLUG)
        if prev_root is None:
            raise FileNotFoundError(f'Previous stage kernel source not mounted: {PREV_KERNEL_SLUG}')
        prev_result = read_json(prev_root / 'stage_result.json')
        if prev_result.get('status') != 'SUCCEEDED':
            raise RuntimeError('Previous stage result is not successful')
        prev_best_model_path = prev_root / 'best_model'
        if not (prev_best_model_path / 'model.safetensors').exists():
            raise FileNotFoundError(f'Previous best checkpoint not found: {prev_best_model_path}')
        base_model_path = prev_best_model_path
        validation_history = prev_result.get('validation_history', [])

    print('device:', device, 'gpus:', gpu_count, 'vram_gb:', vram_gb, flush=True)
    print('base_model_path:', base_model_path, flush=True)

    processor = AutoImageProcessor.from_pretrained(model_id)
    tokenizer = AutoTokenizer.from_pretrained(str(base_model_path))
    model = VisionEncoderDecoderModel.from_pretrained(str(base_model_path)).to(device).eval()
    model.config.decoder_start_token_id = tokenizer.bos_token_id
    model.config.pad_token_id = tokenizer.pad_token_id
    model.config.eos_token_id = tokenizer.eos_token_id

    def predict_images(image_arrays, batch_size=4):
        predictions = []
        model.eval()
        for offset in range(0, len(image_arrays), batch_size):
            batch = image_arrays[offset:offset + batch_size]
            inputs = processor(images=batch, return_tensors='pt').pixel_values.to(device)
            with torch.inference_mode():
                ids = model.generate(inputs, max_new_tokens=512, num_beams=1)
            predictions.extend(tokenizer.batch_decode(ids, skip_special_tokens=True))
        return predictions

    def evaluate_dataset(dataset):
        arrays = [np.asarray(image.convert('L'))[:, :, None] for image in dataset['image']]
        predictions = predict_images(arrays)
        exact = 0
        details = []
        for row, prediction in zip(dataset, predictions):
            is_exact = normalize(clean_prediction(prediction)) == normalize(row['latex'])
            exact += int(is_exact)
            details.append({'sample_id': row.get('sample_id'), 'reference': row['latex'],
                            'prediction': prediction, 'exact': is_exact})
        return exact, len(details), details

    if STAGE == 7:
        labels = json.loads(HELDOUT_LABELS_JSON)
        data_dir = ROOT / 'heldout'
        data_dir.mkdir(exist_ok=True)
        shard = ROOT / 'mathwriting-test.parquet'
        url = 'https://huggingface.co/datasets/deepcopy/MathWriting-human/resolve/main/data/test-00000-of-00001-694f317d8b634199.parquet'
        if not shard.exists():
            response = requests.get(url, timeout=180)
            response.raise_for_status()
            shard.write_bytes(response.content)
        table = pq.read_table(shard, columns=['image', 'sample_id'])
        image_values = table['image'].combine_chunks()
        sample_ids = table['sample_id'].to_pylist()
        wanted = {row['sample_id'] for row in labels}
        by_id = {str(sample_id): image_values[i].as_py()['bytes'] for i, sample_id in enumerate(sample_ids)
                 if str(sample_id) in wanted}
        for row in labels:
            image_path = data_dir / f"{row['sample_id']}.jpg"
            image_path.write_bytes(by_id[row['sample_id']])
            row['image'] = str(image_path)
        arrays = [np.asarray(Image.open(row['image']).convert('L'))[:, :, None] for row in labels]
        predictions = predict_images(arrays)
        results = []
        for row, prediction in zip(labels, predictions):
            is_exact = normalize(clean_prediction(prediction)) == normalize(row['reference'])
            results.append({'sample_id': row['sample_id'], 'reference': row['reference'],
                            'prediction': prediction, 'exact': is_exact})
        exact = sum(int(item['exact']) for item in results)
        report = {
            'model': f'write2math-stage{STAGE}',
            'dataset': 'MathWriting-human test sample, 240',
            'exact': exact,
            'total': len(results),
            'accuracy': exact / len(results),
            'validation_history': validation_history,
            'selected_stage': prev_result.get('best_stage', STAGE - 1),
            'results': results,
        }
        write_json(ROOT / 'benchmark_report.json', report)
        export_dir = ROOT / 'production_export'
        if export_dir.exists():
            shutil.rmtree(export_dir)
        shutil.copytree(prev_best_model_path, export_dir)
        write_json(ROOT / 'pipeline_manifest.json', {
            'pipeline': 'write2math-kaggle-7stage',
            'run_id': PIPELINE_RUN_ID,
            'mode': 'full',
            'final_stage': STAGE,
            'selected_stage': report['selected_stage'],
            'benchmark_report': 'benchmark_report.json',
            'production_export': 'production_export',
            'exact': exact,
            'total': len(results),
            'accuracy': exact / len(results),
            'finished_at': now_iso(),
        })
        files, size = count_files_and_bytes(export_dir)
        write_result('SUCCEEDED', {
            'best_model': 'production_export',
            'best_model_files': files,
            'best_model_bytes': size,
            'benchmark_report': 'benchmark_report.json',
            'pipeline_manifest': 'pipeline_manifest.json',
            'production_export': 'production_export',
            'final_benchmark_exact': exact,
            'final_benchmark_total': len(results),
            'final_benchmark_accuracy': exact / len(results),
            'val_accuracy': prev_result.get('val_accuracy'),
            'best_stage': report['selected_stage'],
            'validation_history': validation_history,
            'device': str(device),
            'cuda_available': cuda_available,
            'gpu_count': gpu_count,
            'vram_gb': vram_gb,
            'duration_seconds': round(time.time() - started, 3),
        })
        return

    train_full = load_dataset('deepcopy/MathWriting-human', split='train')
    val_full = load_dataset('deepcopy/MathWriting-human', split='val')
    val_ds = val_full.shuffle(seed=20261226).select(range(min(400, len(val_full))))

    # Optional: add cursive handwriting data to improve general handwriting coverage.
    if bool(STAGE_CONFIG.get('include_cursive', False)):
        try:
            cursive_name = STAGE_CONFIG.get('cursive_dataset', 'Teklia/IAM-line')
            cursive_split = STAGE_CONFIG.get('cursive_split', 'train')
            cursive_ds = load_dataset(cursive_name, split=cursive_split)
            # Normalize columns to image + latex.
            columns = list(cursive_ds.column_names)
            image_col = 'image' if 'image' in columns else columns[0]
            text_col = 'text' if 'text' in columns else ('label' if 'label' in columns else ('transcription' if 'transcription' in columns else columns[1]))
            keep = [image_col, text_col]
            cursive_ds = cursive_ds.remove_columns([c for c in columns if c not in keep])
            cursive_ds = cursive_ds.rename_columns({image_col: 'image', text_col: 'latex'})
            # Cap cursive samples so they do not dominate the math data.
            cap = int(STAGE_CONFIG.get('cursive_cap', 20000))
            if len(cursive_ds) > cap:
                cursive_ds = cursive_ds.shuffle(seed=seed).select(range(cap))
            # Repeat cursive data so it has meaningful weight.
            repeats = int(STAGE_CONFIG.get('cursive_repeats', 3))
            if repeats > 1:
                cursive_ds = concatenate_datasets([cursive_ds] * repeats)
            train_full = concatenate_datasets([train_full, cursive_ds])
            print(f'Added {len(cursive_ds)} cursive samples from {cursive_name}')
        except Exception as exc:
            print(f'WARNING: cursive data load failed, continuing with math only: {exc}')
    seed = 20261226 + STAGE
    max_examples = int(STAGE_CONFIG.get('max_examples', 60000))
    training_history = list(validation_history)

    if STAGE == 1:
        prev_val_accuracy = None
    else:
        prev_val_accuracy = prev_result.get('val_accuracy')

    if STAGE == 6:
        mine_ds = train_full.shuffle(seed=seed + 100).select(range(min(int(STAGE_CONFIG.get('mine_examples', 300)), len(train_full))))
        mine_arrays = [np.asarray(image.convert('L'))[:, :, None] for image in mine_ds['image']]
        mine_predictions = predict_images(mine_arrays)
        wrong_indices = []
        for index, (row, prediction) in enumerate(zip(mine_ds, mine_predictions)):
            if normalize(clean_prediction(prediction)) != normalize(row['latex']):
                wrong_indices.append(index)
        hard_ds = mine_ds.select(wrong_indices) if wrong_indices else None
        random_ds = train_full.shuffle(seed=seed).select(range(min(max_examples - (len(hard_ds) * 10 if hard_ds else 0), len(train_full))))
        if hard_ds is not None and len(hard_ds) > 0:
            repeats = max(1, min(10, 5000 // max(1, len(hard_ds))))
            hard_repeated = concatenate_datasets([hard_ds] * repeats)
            train_ds = concatenate_datasets([hard_repeated, random_ds])
        else:
            train_ds = random_ds
        train_ds = train_ds.shuffle(seed=seed + 1)
        hard_count = len(hard_ds) if hard_ds is not None else 0
    elif STAGE == 4:
        latex_list = train_full['latex']
        pattern = re.compile(r'(\\(rho|gamma|overline|sum|int|frac|sqrt|begin\{matrix\})|[DQ])')
        hard_indices = [index for index, latex in enumerate(latex_list) if pattern.search(latex)]
        hard_sample = random.Random(seed).sample(hard_indices, min(max_examples // 2, len(hard_indices)))
        all_sample = random.Random(seed + 1).sample(range(len(train_full)), min(max_examples - len(hard_sample), len(train_full)))
        train_ds = train_full.select(hard_sample + all_sample).shuffle(seed=seed + 2)
        hard_count = len(hard_sample)
    else:
        train_ds = train_full.shuffle(seed=seed).select(range(min(max_examples, len(train_full))))
        hard_count = 0

    augment = bool(STAGE_CONFIG.get('augment', False))

    def augment_image(image):
        if random.random() < 0.5:
            image = image.rotate(random.uniform(-4.0, 4.0), resample=Image.BILINEAR, fillcolor=255)
        if random.random() < 0.3:
            image = ImageEnhance.Contrast(image).enhance(random.uniform(0.85, 1.15))
        if random.random() < 0.2:
            image = image.filter(ImageFilter.MaxFilter(3) if random.random() < 0.5 else ImageFilter.MinFilter(3))
        if random.random() < 0.2:
            array = np.asarray(image).astype(np.int16)
            array = np.clip(array + np.random.normal(0, 6, array.shape), 0, 255).astype(np.uint8)
            image = Image.fromarray(array)
        return image

    def transform_batch(batch):
        pixel_values = []
        label_ids = []
        for image, formula in zip(batch['image'], batch['latex']):
            img = image.convert('L')
            if augment:
                img = augment_image(img)
            array = np.asarray(img)[:, :, None]
            pixel_values.append(processor(images=array, return_tensors='pt').pixel_values[0])
            label_ids.append(tokenizer(formula, truncation=True, max_length=512).input_ids)
        return {'pixel_values': pixel_values, 'labels': label_ids}

    train_ds = train_ds.with_transform(transform_batch)

    def collate(examples):
        return {
            'pixel_values': torch.stack([example['pixel_values'] for example in examples]),
            'labels': torch.nn.utils.rnn.pad_sequence(
                [torch.tensor(example['labels'], dtype=torch.long) for example in examples],
                batch_first=True, padding_value=-100),
        }

    if STAGE == 1:
        model.eval()
        prev_exact, prev_total, _ = evaluate_dataset(val_ds)
        prev_val_accuracy = prev_exact / prev_total

    training_args = TrainingArguments(
        output_dir=str(ROOT / 'trainer_out'),
        max_steps=int(STAGE_CONFIG.get('max_steps', 3500)),
        per_device_train_batch_size=per_device_batch,
        gradient_accumulation_steps=grad_accum,
        learning_rate=float(STAGE_CONFIG.get('lr', 5e-6)),
        warmup_ratio=float(STAGE_CONFIG.get('warmup_ratio', 0.03)),
        weight_decay=float(STAGE_CONFIG.get('weight_decay', 0.01)),
        lr_scheduler_type=STAGE_CONFIG.get('lr_scheduler_type', 'linear'),
        fp16=torch.cuda.is_available(),
        evaluation_strategy='no',
        save_strategy='steps',
        save_steps=1000,
        save_total_limit=1,
        report_to='none',
        remove_unused_columns=False,
        dataloader_num_workers=2,
        logging_steps=100,
    )
    trainer = Trainer(model=model, args=training_args, train_dataset=train_ds, data_collator=collate)
    trainer.train()
    latest_dir = ROOT / 'latest_model'
    if latest_dir.exists():
        shutil.rmtree(latest_dir)
    latest_dir.mkdir(parents=True)
    trainer.save_model(str(latest_dir))
    tokenizer.save_pretrained(latest_dir)
    shutil.rmtree(ROOT / 'trainer_out', ignore_errors=True)

    if SIMULATE_FAILURE:
        raise RuntimeError('Simulated failure after saving latest model')

    model = VisionEncoderDecoderModel.from_pretrained(str(latest_dir)).to(device).eval()
    latest_exact, latest_total, _ = evaluate_dataset(val_ds)
    latest_val_accuracy = latest_exact / latest_total

    if STAGE == 1:
        better = prev_val_accuracy is None or latest_val_accuracy > prev_val_accuracy
    else:
        better = latest_val_accuracy > float(prev_val_accuracy)

    best_dir = ROOT / 'best_model'
    if best_dir.exists():
        shutil.rmtree(best_dir)
    if better:
        shutil.copytree(latest_dir, best_dir)
        best_val_accuracy = latest_val_accuracy
        best_stage = STAGE
    else:
        shutil.copytree(base_model_path, best_dir)
        best_val_accuracy = float(prev_val_accuracy)
        best_stage = prev_result.get('best_stage', STAGE - 1)

    training_history.append({
        'stage': STAGE,
        'stage_name': STAGE_NAME,
        'val_accuracy': best_val_accuracy,
        'latest_val_accuracy': latest_val_accuracy,
        'improved': better,
        'selected_stage': best_stage,
    })
    files, size = count_files_and_bytes(best_dir)
    write_result('SUCCEEDED', {
        'best_model': 'best_model',
        'best_model_files': files,
        'best_model_bytes': size,
        'latest_model': 'latest_model',
        'val_accuracy': best_val_accuracy,
        'prev_val_accuracy': prev_val_accuracy,
        'latest_val_accuracy': latest_val_accuracy,
        'val_exact': int(round(best_val_accuracy * latest_total)),
        'val_total': latest_total,
        'improved': better,
        'best_stage': best_stage,
        'validation_history': training_history,
        'trained_steps': int(STAGE_CONFIG.get('max_steps', 3500)),
        'train_examples': len(train_ds),
        'hard_symbol_examples': hard_count,
        'augmentation': augment,
        'per_device_batch_size': per_device_batch,
        'gradient_accumulation_steps': grad_accum,
        'device': str(device),
        'cuda_available': cuda_available,
        'gpu_count': gpu_count,
        'vram_gb': vram_gb,
        'duration_seconds': round(time.time() - started, 3),
    })


def main():
    try:
        if SMOKE:
            smoke_main()
        else:
            real_main()
    except Exception as exc:
        write_result('FAILED', {'error': str(exc), 'traceback': traceback.format_exc()})
        raise


if __name__ == '__main__':
    main()
