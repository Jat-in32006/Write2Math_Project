#!/usr/bin/env python3
import argparse
import json
import re
import shutil
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
PIPELINE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = PIPELINE_DIR / 'config.json'
STATE_PATH = PIPELINE_DIR / 'state' / 'runtime.json'
LOG_DIR = PIPELINE_DIR / 'logs'
REPORT_DIR = PIPELINE_DIR / 'reports'
TMP_DIR = PIPELINE_DIR / 'tmp'


def utcnow():
    return datetime.now(timezone.utc)


def iso_now():
    return utcnow().isoformat()


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def load_config():
    return json.loads(CONFIG_PATH.read_text(encoding='utf-8'))


def load_state():
    if not STATE_PATH.exists():
        return None
    return json.loads(STATE_PATH.read_text(encoding='utf-8'))


def save_state(state):
    state['updated_at'] = iso_now()
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix('.tmp')
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding='utf-8')
    tmp.replace(STATE_PATH)


def log_event(run_id, event, **fields):
    record = {'ts': iso_now(), 'run_id': run_id, 'event': event, **fields}
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    line = json.dumps(record, ensure_ascii=False)
    with (LOG_DIR / 'orchestrator.jsonl').open('a', encoding='utf-8') as handle:
        handle.write(line + '\n')
    if run_id:
        with (LOG_DIR / f'{run_id}.jsonl').open('a', encoding='utf-8') as handle:
            handle.write(line + '\n')
    print(line, flush=True)


def run_cmd(cmd, timeout=180):
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return proc.returncode, proc.stdout or '', proc.stderr or ''
    except subprocess.TimeoutExpired as exc:
        return 124, exc.stdout or '', f'timeout after {timeout}s'


def kernel_status(kernel):
    rc, out, err = run_cmd(['kaggle', 'kernels', 'status', kernel], timeout=90)
    text = f'{out}\n{err}'
    match = re.search(r'KernelWorkerStatus\.([A-Z_]+)', text)
    if match:
        return match.group(1)
    lowered = text.lower()
    if '404' in lowered or 'not found' in lowered:
        return 'MISSING'
    return 'UNKNOWN'


def push_stage(kernel_dir, script_name, run_id, simulate_failure, attempt):
    kernel_dir = Path(kernel_dir)
    metadata = json.loads((kernel_dir / 'kernel-metadata.json').read_text(encoding='utf-8'))
    kernel = metadata['id']
    stage_tmp = TMP_DIR / f'{run_id}-{kernel.replace("/", "-")}-try{attempt}'
    if stage_tmp.exists():
        shutil.rmtree(stage_tmp)
    shutil.copytree(kernel_dir, stage_tmp)
    script_path = stage_tmp / script_name
    script = script_path.read_text(encoding='utf-8')
    script = script.replace('__RUN_ID__', run_id)
    script = script.replace('__SIMULATE_FAILURE__', 'True' if simulate_failure else 'False')
    script_path.write_text(script, encoding='utf-8')

    rc, out, err = run_cmd(['kaggle', 'kernels', 'push', '-p', str(stage_tmp)], timeout=180)
    if rc != 0:
        raise RuntimeError(f'kaggle kernels push failed for {kernel}: {err.strip() or out.strip()}')
    match = re.search(r'Kernel version (\d+) successfully pushed', out + '\n' + err)
    version = match.group(1) if match else f'pushed-{int(time.time())}'
    return kernel, version, out.strip()


def download_result(kernel, stage_number, run_id, attempt):
    dest = REPORT_DIR / run_id / f'stage{stage_number}_try{attempt}'
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True, exist_ok=True)
    rc, out, err = run_cmd([
        'kaggle', 'kernels', 'output', kernel, '-p', str(dest),
        '--file-pattern', r'.*(stage_result|benchmark_report|pipeline_manifest)\.json$',
    ], timeout=180)
    result_path = dest / 'stage_result.json'
    if not result_path.exists():
        return None, f'download failed rc={rc} {err.strip() or out.strip()}'
    try:
        return json.loads(result_path.read_text(encoding='utf-8')), 'ok'
    except Exception as exc:
        return None, f'bad stage_result.json: {exc}'


def validate_result(result, run_id, stage_number):
    if result is None:
        return False, 'no stage_result.json'
    if result.get('status') != 'SUCCEEDED':
        return False, f"status is {result.get('status')}: {result.get('error', '')}"
    if result.get('run_id') != run_id:
        return False, f"run_id mismatch: {result.get('run_id')}"
    if int(result.get('stage', -1)) != int(stage_number):
        return False, f"stage mismatch: {result.get('stage')}"
    if int(result.get('best_model_files', 0)) <= 0 or int(result.get('best_model_bytes', 0)) <= 0:
        return False, 'checkpoint is missing or empty'
    return True, 'ok'


def stage_metrics(result):
    keys = [
        'val_accuracy', 'prev_val_accuracy', 'latest_val_accuracy', 'val_loss', 'prev_val_loss',
        'latest_val_loss', 'improved', 'best_stage', 'validation_history', 'final_benchmark_exact',
        'final_benchmark_total', 'final_benchmark_accuracy', 'best_model_files', 'best_model_bytes',
        'trained_steps', 'train_examples', 'hard_symbol_examples', 'augmentation', 'device',
        'cuda_available', 'gpu_count', 'vram_gb', 'duration_seconds', 'benchmark_report',
        'pipeline_manifest', 'production_export',
    ]
    return {key: result.get(key) for key in keys if key in result}


def new_state(mode, config):
    run_id = utcnow().strftime('%Y%m%dT%H%M%SZ') + '-' + mode + '-' + uuid.uuid4().hex[:6]
    stages = []
    for stage_cfg in config['modes'][mode]['stages']:
        metadata = json.loads((REPO / stage_cfg['dir'] / 'kernel-metadata.json').read_text(encoding='utf-8'))
        stages.append({
            'stage': stage_cfg['stage'],
            'kernel': metadata['id'],
            'status': 'PENDING',
            'version': None,
            'started_at': None,
            'finished_at': None,
            'retries': 0,
            'push_failures': 0,
            'last_error': None,
            'metrics': None,
            'checkpoint': None,
        })
    return {
        'pipeline': 'write2math-kaggle-7stage',
        'mode': mode,
        'run_id': run_id,
        'active': True,
        'status': 'RUNNING',
        'current_stage': 1,
        'created_at': iso_now(),
        'updated_at': iso_now(),
        'stages': stages,
    }


def get_stage_cfg(config, state, stage_number):
    mode_cfg = config['modes'][state['mode']]
    for stage_cfg in mode_cfg['stages']:
        if int(stage_cfg['stage']) == int(stage_number):
            return stage_cfg
    raise KeyError(f'Stage {stage_number} not found in mode {state["mode"]}')


def should_simulate_failure(config, state, stage_number, attempt):
    mode_cfg = config['modes'][state['mode']]
    if mode_cfg.get('fail_stage') == int(stage_number) and int(mode_cfg.get('fail_attempt', -1)) == int(attempt):
        return True
    return False


def push_and_mark(state, config, stage_cfg, run_id):
    stage_number = int(stage_cfg['stage'])
    stage_state = state['stages'][stage_number - 1]
    attempt = int(stage_state.get('retries', 0))
    simulate = should_simulate_failure(config, state, stage_number, attempt)
    kernel_dir = REPO / stage_cfg['dir']
    kernel, version, output = push_stage(kernel_dir, stage_cfg['script'], run_id, simulate, attempt)
    stage_state['kernel'] = kernel
    stage_state['version'] = version
    stage_state['status'] = 'RUNNING'
    stage_state['started_at'] = iso_now()
    stage_state['finished_at'] = None
    stage_state['last_error'] = None
    save_state(state)
    log_event(run_id, 'stage_pushed', stage=stage_number, kernel=kernel, version=version,
              attempt=attempt, simulate_failure=simulate)
    return stage_state


def push_with_retry_guard(state, config, stage_cfg, run_id):
    stage_number = int(stage_cfg['stage'])
    stage_state = state['stages'][stage_number - 1]
    try:
        push_and_mark(state, config, stage_cfg, run_id)
        return 0
    except Exception as exc:
        stage_state['push_failures'] = int(stage_state.get('push_failures', 0)) + 1
        stage_state['last_error'] = f'push error: {exc}'
        save_state(state)
        log_event(run_id, 'push_failed', stage=stage_number, error=str(exc),
                  push_failures=stage_state['push_failures'])
        if stage_state['push_failures'] > int(config.get('max_retries', 1)):
            state['active'] = False
            state['status'] = 'FAILED'
            stage_state['status'] = 'FAILED'
            save_state(state)
            write_failure_report(state, stage_state['last_error'])
            return 1
        return 0


def permanent_failure(state, config, stage_state, reason, run_id):
    stage_state['status'] = 'FAILED'
    stage_state['finished_at'] = iso_now()
    stage_state['last_error'] = reason
    state['active'] = False
    state['status'] = 'FAILED'
    save_state(state)
    log_event(run_id, 'pipeline_failed', stage=stage_state['stage'], error=reason)
    write_failure_report(state, reason)
    return 1


def write_failure_report(state, reason):
    report = {
        'pipeline': state.get('pipeline'),
        'mode': state.get('mode'),
        'run_id': state.get('run_id'),
        'status': 'FAILED',
        'current_stage': state.get('current_stage'),
        'reason': reason,
        'failed_at': iso_now(),
        'stages': state.get('stages'),
    }
    path = REPORT_DIR / str(state.get('run_id')) / 'failure.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


def handle_failure(state, config, stage_cfg, reason, run_id):
    stage_number = int(stage_cfg['stage'])
    stage_state = state['stages'][stage_number - 1]
    stage_state['retries'] = int(stage_state.get('retries', 0)) + 1
    stage_state['last_error'] = reason
    stage_state['version'] = None
    stage_state['status'] = 'PENDING'
    stage_state['started_at'] = None
    stage_state['finished_at'] = iso_now()
    log_event(run_id, 'stage_failed', stage=stage_number, reason=reason,
              retries=stage_state['retries'])
    if stage_state['retries'] <= int(config.get('max_retries', 1)):
        save_state(state)
        log_event(run_id, 'stage_retry_scheduled', stage=stage_number,
                  retry_number=stage_state['retries'])
        return push_with_retry_guard(state, config, stage_cfg, run_id)
    return permanent_failure(state, config, stage_state, reason, run_id)


def finish_stage(state, config, stage_cfg, result, run_id):
    stage_number = int(stage_cfg['stage'])
    stage_state = state['stages'][stage_number - 1]
    stage_state['status'] = 'SUCCEEDED'
    stage_state['finished_at'] = iso_now()
    stage_state['last_error'] = None
    stage_state['metrics'] = stage_metrics(result)
    stage_state['checkpoint'] = result.get('best_model')
    log_event(run_id, 'stage_succeeded', stage=stage_number, metrics=stage_state['metrics'])

    total_stages = len(config['modes'][state['mode']]['stages'])
    if stage_number >= total_stages:
        state['active'] = False
        state['status'] = 'SUCCEEDED'
        save_state(state)
        log_event(run_id, 'pipeline_succeeded', final_stage=stage_number,
                  benchmark_report=result.get('benchmark_report'),
                  production_export=result.get('production_export'))
        return 0

    next_number = stage_number + 1
    next_cfg = get_stage_cfg(config, state, next_number)
    next_state = state['stages'][next_number - 1]
    next_state['status'] = 'PENDING'
    next_state['version'] = None
    next_state['started_at'] = None
    next_state['finished_at'] = None
    state['current_stage'] = next_number
    save_state(state)
    log_event(run_id, 'stage_ready', stage=next_number)
    return push_with_retry_guard(state, config, next_cfg, run_id)


def check_timeout(state, config, stage_state, kaggle_status):
    mode_cfg = config['modes'][state['mode']]
    started_at = parse_time(stage_state.get('started_at'))
    if started_at is None:
        return None
    elapsed = (utcnow() - started_at).total_seconds() / 3600.0
    if kaggle_status == 'QUEUED' and elapsed > float(mode_cfg.get('queue_timeout_hours', 24)):
        return f'queue timeout after {elapsed:.1f} hours'
    if kaggle_status == 'RUNNING' and elapsed > float(mode_cfg.get('runtime_timeout_hours', 15)):
        return f'runtime timeout after {elapsed:.1f} hours'
    return None


def tick():
    config = load_config()
    state = load_state()
    if state is None:
        print('No pipeline state. Run with --action start first.', flush=True)
        return 0
    run_id = state.get('run_id')
    if not state.get('active'):
        print(f'Pipeline is not active. status={state.get("status")}', flush=True)
        return 0

    stage_number = int(state['current_stage'])
    stage_cfg = get_stage_cfg(config, state, stage_number)
    stage_state = state['stages'][stage_number - 1]
    kernel = stage_state['kernel']
    status = kernel_status(kernel)
    log_event(run_id, 'poll', stage=stage_number, kernel=kernel, kaggle_status=status,
              state_status=stage_state['status'])

    if stage_state['status'] == 'PENDING':
        if status in ('QUEUED', 'RUNNING'):
            stage_state['status'] = 'RUNNING'
            stage_state['started_at'] = stage_state.get('started_at') or iso_now()
            stage_state['version'] = stage_state.get('version') or 'recovered'
            save_state(state)
            log_event(run_id, 'stage_recovered_running', stage=stage_number, kaggle_status=status)
            return 0
        if status == 'COMPLETE':
            result, message = download_result(kernel, stage_number, run_id, stage_state.get('retries', 0))
            ok, validation_message = validate_result(result, run_id, stage_number)
            if ok:
                return finish_stage(state, config, stage_cfg, result, run_id)
            log_event(run_id, 'stale_complete_output', stage=stage_number, message=validation_message)
        return push_with_retry_guard(state, config, stage_cfg, run_id)

    if stage_state['status'] == 'RUNNING':
        if status == 'COMPLETE':
            result, message = download_result(kernel, stage_number, run_id, stage_state.get('retries', 0))
            ok, validation_message = validate_result(result, run_id, stage_number)
            if ok:
                return finish_stage(state, config, stage_cfg, result, run_id)
            return handle_failure(state, config, stage_cfg,
                                  f'incomplete or invalid stage output: {validation_message}', run_id)
        if status in ('QUEUED', 'RUNNING'):
            timeout_reason = check_timeout(state, config, stage_state, status)
            if timeout_reason:
                return permanent_failure(state, config, stage_state, timeout_reason, run_id)
            save_state(state)
            return 0
        if status in ('ERROR', 'CANCELED', 'CANCEL_ACKNOWLEDGED'):
            return handle_failure(state, config, stage_cfg, f'Kaggle status {status}', run_id)
        log_event(run_id, 'unknown_kaggle_status', stage=stage_number, kaggle_status=status)
        save_state(state)
        return 0

    log_event(run_id, 'unexpected_state_status', stage=stage_number, state_status=stage_state['status'])
    return 0


def start(mode, config):
    state = load_state()
    if state and state.get('active') and state.get('status') == 'RUNNING':
        log_event(state.get('run_id'), 'start_ignored_already_active', requested_mode=mode)
        return tick()
    if mode not in config['modes']:
        raise ValueError(f'Unknown mode: {mode}')
    state = new_state(mode, config)
    save_state(state)
    log_event(state['run_id'], 'pipeline_started', mode=mode, stages=len(state['stages']))
    first_cfg = get_stage_cfg(config, state, 1)
    return push_with_retry_guard(state, config, first_cfg, state['run_id'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--action', choices=['start', 'tick', 'run', 'reset', 'status'], required=True)
    parser.add_argument('--mode', choices=['full', 'smoke', 'failure_test'], default='full')
    parser.add_argument('--sleep', type=int, default=20)
    args = parser.parse_args()
    config = load_config()

    if args.action == 'start':
        return start(args.mode, config)
    if args.action == 'tick':
        return tick()
    if args.action == 'reset':
        state = load_state()
        if state:
            state['active'] = False
            state['status'] = 'STOPPED'
            save_state(state)
            print('Pipeline state marked STOPPED. Kaggle jobs are not canceled.', flush=True)
        return 0
    if args.action == 'status':
        print(json.dumps(load_state(), indent=2), flush=True)
        return 0
    if args.action == 'run':
        code = start(args.mode, config)
        while code == 0:
            state = load_state()
            if not state or not state.get('active'):
                break
            time.sleep(args.sleep)
            code = tick()
        return code
    return 0


if __name__ == '__main__':
    sys.exit(main())
