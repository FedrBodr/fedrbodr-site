#!/usr/bin/env python3
"""Выгрузка метрик Тундросёрфа из Яндекс.Метрики в JSON-файлы для дашборда.

Запуск: python3 tools/wintersurf-stats.py <папка> [дней=30]
Токен читает клиент из скилла yandex-metrika (~/.agents/skills/yandex-metrika/scripts/metrika.py);
в аргументы и в файлы он не попадает. Файлы: summary, daily, runs (разрезы забегов), audience (кто заходит) — массивы строк-объектов;
data.json — всё вместе со временем выгрузки, его читает страница /wintersurf/stats/.
"""
import datetime
import json
import os
import subprocess
import sys

CLIENT = os.path.expanduser('~/.agents/skills/yandex-metrika/scripts/metrika.py')
COUNTER = 110561904
GOALS = {'start': 672464320, 'over': 672464321, 'level': 672464322, 'combo': 672464324, 'record': 672464326}
ON_PAGE = "EXISTS(ym:pv:URLPath=='/wintersurf/')"
REASONS = {'crash': 'Врезался в препятствие', 'trick': 'Не докрутил флип', 'perch': 'Застрял на камне'}


def report(days, metrics, dimensions=None, filters=None, sort=None, limit=100):
    params = {'ids': COUNTER, 'date1': f'{days - 1}daysAgo', 'date2': 'today', 'metrics': ','.join(metrics),
              'accuracy': 'full', 'limit': limit}
    if dimensions: params['dimensions'] = ','.join(dimensions)
    if filters: params['filters'] = filters
    if sort: params['sort'] = sort
    args = [sys.executable, CLIENT, 'GET', '/stat/v1/data']
    for k, v in params.items(): args += ['--param', f'{k}={v}']
    out = subprocess.run(args, capture_output=True, text=True, check=True).stdout
    data = json.loads(out)
    if 'data' not in data: raise SystemExit(f'Метрика ответила ошибкой: {data.get("message") or data}')
    if data.get('sampled'): print(f'  внимание: выборка {data.get("sample_share")}', file=sys.stderr)
    return data


def rows(data, names):
    """Строки отчёта: значения измерений по их name, метрики — числами."""
    result = []
    for r in data['data']:
        row = {}
        for name, dim in zip(names, r['dimensions']):
            row[name] = dim.get('name') if dim.get('name') is not None else '—'
        for name, val in zip(names[len(r['dimensions']):], r['metrics']):
            row[name] = round(val, 2)
        result.append(row)
    return result


def params_level3(days, top):
    """Значения вложенного параметра ws_over → <ключ> → значение, по числу забегов."""
    d = report(days, ['ym:s:paramsNumber'], ['ym:s:paramsLevel2', 'ym:s:paramsLevel3'],
               f"ym:s:paramsLevel1=='{top}'", '-ym:s:paramsNumber', 500)
    out = {}
    for r in d['data']:
        key, val = r['dimensions'][0].get('name'), r['dimensions'][1].get('name')
        out.setdefault(key, []).append((val, int(r['metrics'][0])))
    return out


def main():
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    folder, days = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 30
    os.makedirs(folder, exist_ok=True)
    g = GOALS
    files = {}

    files['daily'] = rows(report(days, ['ym:s:users', f'ym:s:goal{g["start"]}users', f'ym:s:goal{g["start"]}reaches',
                                        f'ym:s:goal{g["over"]}reaches'], ['ym:s:date'], ON_PAGE, 'ym:s:date', 400),
                          ['day', 'visitors', 'players', 'runs', 'finished'])
    # Метрика не отдаёт дни без визитов: дописываем их нулями, чтобы ось дат была сплошной
    seen = {r['day'] for r in files['daily']}
    today = datetime.date.today()
    for i in range(days):
        day = (today - datetime.timedelta(days=i)).isoformat()
        if day not in seen: files['daily'].append({'day': day, 'visitors': 0, 'players': 0, 'runs': 0, 'finished': 0})
    files['daily'].sort(key=lambda r: r['day'])

    total = report(days, ['ym:s:users', f'ym:s:goal{g["start"]}users', f'ym:s:goal{g["start"]}reaches',
                          f'ym:s:goal{g["over"]}reaches', f'ym:s:goal{g["record"]}reaches', f'ym:s:goal{g["combo"]}reaches',
                          'ym:s:avgVisitDurationSeconds'], filters=ON_PAGE)['totals']
    sums = {r['dimensions'][0]['name']: r['metrics'] for r in
            report(days, ['ym:s:sumParams', 'ym:s:paramsNumber'], ['ym:s:paramsLevel1'], "ym:s:paramsLevel1=@'ws_'")['data']}
    avg = lambda k: round(sums[k][0] / sums[k][1], 1) if k in sums and sums[k][1] else 0
    best = report(days, ['ym:s:paramsNumber'], ['ym:s:paramsLevel1', 'ym:s:paramsLevel2'],
                  "ym:s:paramsLevel1=='ws_score'", limit=1000)['data']
    scores = [float(r['dimensions'][1]['name']) for r in best if (r['dimensions'][1].get('name') or '').replace('.', '', 1).isdigit()]
    files['summary'] = [{
        'period_days': days, 'visitors': int(total[0]), 'players': int(total[1]), 'runs': int(total[2]),
        'finished': int(total[3]), 'records': int(total[4]), 'combos': int(total[5]),
        'avg_visit_s': round(total[6]), 'avg_score': avg('ws_score'), 'avg_dist_m': avg('ws_dist_m'),
        'avg_run_s': avg('ws_time_s'), 'avg_tricks': avg('ws_tricks'), 'best_score': int(max(scores)) if scores else 0,
    }]

    over = params_level3(days, 'ws_over')
    files['deaths'] = [{'reason': REASONS.get(v, v), 'runs': n} for v, n in over.get('reason', [])]
    files['levels'] = sorted([{'level': v, 'runs': n} for v, n in over.get('level', [])], key=lambda r: r['level'])
    band_lo = lambda s: int(s.split('–')[0]) if s[:1].isdigit() else 0
    files['scores'] = sorted([{'band': v, 'runs': n} for v, n in over.get('score', [])], key=lambda r: band_lo(r['band']))
    files['distance'] = sorted([{'band': v, 'runs': n} for v, n in over.get('dist', [])], key=lambda r: band_lo(r['band']))

    start = params_level3(days, 'ws_start')
    order = lambda s: 99 if s == '6+' else int(s) if s.isdigit() else 98
    files['run_number'] = sorted([{'run': v, 'starts': n} for v, n in start.get('run', [])], key=lambda r: order(r['run']))
    files['input'] = [{'input': v, 'starts': n} for v, n in start.get('input', [])]

    combo = report(days, ['ym:s:paramsNumber'], ['ym:s:paramsLevel1', 'ym:s:paramsLevel2'],
                   "ym:s:paramsLevel1=='ws_combo'", '-ym:s:paramsNumber')
    files['combos'] = [{'combo': r['dimensions'][1]['name'], 'count': int(r['metrics'][0])} for r in combo['data']]

    files['geo'] = rows(report(days, ['ym:s:users'], ['ym:s:regionCountry', 'ym:s:regionCity'], ON_PAGE, '-ym:s:users', 50),
                        ['country', 'city', 'visitors'])
    files['device'] = rows(report(days, ['ym:s:users'], ['ym:s:deviceCategory'], ON_PAGE, '-ym:s:users'), ['device', 'visitors'])
    files['source'] = rows(report(days, ['ym:s:users'], ['ym:s:lastTrafficSource', 'ym:s:lastSourceEngine'], ON_PAGE,
                                  '-ym:s:users', 30), ['source', 'detail', 'visitors'])

    # Разрезы сводим в два длинных файла: kind — какой разрез, ord — порядок строк внутри него
    runs = [('deaths', 'reason', 'runs'), ('levels', 'level', 'runs'), ('scores', 'band', 'runs'), ('distance', 'band', 'runs'),
            ('run_number', 'run', 'starts'), ('input', 'input', 'starts'), ('combos', 'combo', 'count')]
    files['runs'] = [{'kind': k, 'label': r[lab], 'n': r[val], 'ord': i}
                     for k, lab, val in runs for i, r in enumerate(files.pop(k))]
    audience = [('geo', lambda r: f"{r['city']}, {r['country']}" if r['city'] != '—' else r['country']),
                ('device', lambda r: r['device']), ('source', lambda r: r['source'] if r['detail'] in ('—', r['source']) else f"{r['source']}: {r['detail']}")]
    files['audience'] = [{'kind': k, 'label': lab(r), 'visitors': r['visitors'], 'ord': i}
                         for k, lab in audience for i, r in enumerate(files.pop(k))]

    for name, data in files.items():
        with open(os.path.join(folder, f'{name}.json'), 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False)
        print(f'{name}: {len(data)} строк')

    # Всё вместе — для страницы fedrbodr.com/wintersurf/stats/
    combined = {'generated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), **files}
    with open(os.path.join(folder, 'data.json'), 'w', encoding='utf-8') as f:
        json.dump(combined, f, ensure_ascii=False)


if __name__ == '__main__':
    main()
