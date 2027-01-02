import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TEMPLATE = (Path(__file__).resolve().parent / 'templates' / 'stage_template.py').read_text(encoding='utf-8')
V4_SCRIPT = (REPO / 'kaggle-math-ocr' / 'train_v4' / 'write2math_texteller_train_v4.py').read_text(encoding='utf-8')
MATCH = re.search(r"labels = json\.loads\(r'''(.*?)'''\)", V4_SCRIPT, re.S)
if not MATCH:
    raise RuntimeError('Could not extract held-out labels from v4 script')
HELDOUT_LABELS = MATCH.group(1).strip()

STAGES = [
    {
        'stage': 1,
        'name': 'baseline',
        'slug_suffix': 'baseline',
        'title': 'Baseline',
        'config': {
            'max_steps': 4500,
            'max_examples': 220000,
            'lr': 5e-6,
            'warmup_ratio': 0.03,
            'weight_decay': 0.01,
            'lr_scheduler_type': 'linear',
            'augment': False,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 2,
        'name': 'architecture_hyperparameter',
        'slug_suffix': 'architecture-and-hyperparameter',
        'title': 'Architecture and Hyperparameter',
        'config': {
            'max_steps': 4500,
            'max_examples': 220000,
            'lr': 4e-6,
            'warmup_ratio': 0.05,
            'weight_decay': 0.02,
            'lr_scheduler_type': 'linear',
            'augment': False,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 3,
        'name': 'augmentation_synthetic',
        'slug_suffix': 'augmentation-and-synthetic-handwriting',
        'title': 'Augmentation and Synthetic Handwriting',
        'config': {
            'max_steps': 4500,
            'max_examples': 220000,
            'lr': 5e-6,
            'warmup_ratio': 0.03,
            'weight_decay': 0.01,
            'lr_scheduler_type': 'linear',
            'augment': True,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 4,
        'name': 'difficult_symbols',
        'slug_suffix': 'difficult-mathematical-symbols',
        'title': 'Difficult Mathematical Symbols',
        'config': {
            'max_steps': 4500,
            'max_examples': 220000,
            'lr': 5e-6,
            'warmup_ratio': 0.03,
            'weight_decay': 0.01,
            'lr_scheduler_type': 'linear',
            'augment': False,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 5,
        'name': 'advanced_finetune',
        'slug_suffix': 'advanced-fine-tuning',
        'title': 'Advanced Fine-Tuning',
        'config': {
            'max_steps': 4500,
            'max_examples': 220000,
            'lr': 2e-6,
            'warmup_ratio': 0.05,
            'weight_decay': 0.02,
            'lr_scheduler_type': 'cosine',
            'augment': False,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 6,
        'name': 'hard_example_mining',
        'slug_suffix': 'hard-example-mining',
        'title': 'Hard Example Mining',
        'config': {
            'max_steps': 4000,
            'max_examples': 220000,
            'mine_examples': 1200,
            'lr': 3e-6,
            'warmup_ratio': 0.03,
            'weight_decay': 0.01,
            'lr_scheduler_type': 'linear',
            'augment': False,
            'include_cursive': True,
            'cursive_dataset': 'DataStudio/OCR_handwritting_HAT2023',
            'cursive_split': 'train',
            'cursive_cap': 50000,
            'cursive_repeats': 1,
        },
        'smoke_config': {'max_steps': 30, 'max_examples': 0, 'lr': 0.01},
    },
    {
        'stage': 7,
        'name': 'final_benchmark_export',
        'slug_suffix': 'final-benchmark-and-export',
        'title': 'Final Benchmark and Export',
        'config': {'max_steps': 0, 'max_examples': 0},
        'smoke_config': {'max_steps': 0, 'max_examples': 0},
    },
]


def render(stage_info, smoke):
    stage = stage_info['stage']
    name = stage_info['name']
    if smoke:
        kernel_slug = f'write2math-smoke-stage-{stage}'
        prev_slug = f'write2math-smoke-stage-{stage - 1}' if stage > 1 else ''
        baseline_slug = ''
        enable_gpu = False
        enable_internet = False
        config = stage_info['smoke_config']
    else:
        kernel_slug = f'write2math-stage-{stage}'
        prev_slug = f'write2math-stage-{stage - 1}' if stage > 1 else ''
        baseline_slug = 'write2math-stage-7' if stage == 1 else ''
        enable_gpu = True
        enable_internet = True
        config = stage_info['config']

    script = TEMPLATE
    script = script.replace('__STAGE__', str(stage))
    script = script.replace('__STAGE_NAME__', name)
    script = script.replace('__KERNEL_SLUG__', kernel_slug)
    script = script.replace('__PREV_KERNEL_SLUG__', prev_slug)
    script = script.replace('__BASELINE_KERNEL_SLUG__', baseline_slug)
    script = script.replace('__STAGE_CONFIG__', repr(config))
    script = script.replace('__SMOKE__', 'True' if smoke else 'False')
    script = script.replace('__HELDOUT_LABELS_JSON__', HELDOUT_LABELS if stage == 7 else '[]')

    mode = 'smoke' if smoke else 'real'
    stage_dir = REPO / 'kaggle-math-ocr' / 'pipeline_stages' / mode / f'stage{stage}'
    stage_dir.mkdir(parents=True, exist_ok=True)
    script_path = stage_dir / f'write2math_stage{stage}.py'
    script_path.write_text(script, encoding='utf-8')

    if smoke:
        kernel_sources = [f'jat24in/{prev_slug}'] if prev_slug else []
    else:
        kernel_sources = [f'jat24in/{baseline_slug}'] if stage == 1 else [f'jat24in/{prev_slug}']

    metadata = {
        'id': f'jat24in/{kernel_slug}',
        'title': f'Write2Math {"Smoke " if smoke else ""}Stage {stage}',
        'code_file': f'write2math_stage{stage}.py',
        'language': 'python',
        'kernel_type': 'script',
        'is_private': True,
        'enable_gpu': enable_gpu,
        'enable_tpu': False,
        'enable_internet': enable_internet,
        'dataset_sources': [],
        'competition_sources': [],
        'kernel_sources': kernel_sources,
        'model_sources': [],
    }
    (stage_dir / 'kernel-metadata.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')
    return script_path


for smoke in (False, True):
    for info in STAGES:
        path = render(info, smoke)
        print(path)
