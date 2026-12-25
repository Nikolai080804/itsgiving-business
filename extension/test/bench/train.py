"""Trains the learned reader on the rows of rows.mjs. Needs numpy and torch, nothing of it is shipped but the weights.

  python test/bench/train.py folds    leaves out one day after the other and says how the day nobody has seen goes
  python test/bench/train.py ship     trains on everything and writes src/core/gestures/learned.json
"""
import base64
import json
import pathlib
import re
import sys

import numpy as np
import torch
from torch import nn

ROOT = pathlib.Path(__file__).resolve().parents[2]
BENCH = ROOT.parent / 'local/bench'
MODEL = BENCH / 'model'
about = json.loads((MODEL / 'about.json').read_text())
CLASSES, GROUPS = about['classes'], about['groups']
X = np.fromfile(MODEL / 'rows.bin', dtype=np.float32).reshape(about['count'], about['width'])
group, variant, label, clip, ts = np.fromfile(MODEL / 'meta.bin', dtype=np.int32).reshape(-1, 5).T
torch.set_num_threads(2)
NAMES = np.array(GROUPS)[group]
DAYS = [g for g in GROUPS if ':' not in g]
# Of s2 there is no film, so only a few moments of it are sure. Enough to learn from, not to judge by.
DAYS_JUDGED = [g for g in DAYS if g != 's2']


def source(talk):
    """Parts of one film stay together, so that nobody is judged by nets that know them."""
    return re.sub(r'-\d$', '', talk) if 'webinar' in talk or 'address' in talk else talk



# Webcam films of people nothing is learned from.
STRANGE = [g for g in GROUPS if g.startswith('strange:')]
TALKS = [g for g in GROUPS if g.startswith('talk:')]
SOURCES = sorted({source(g) for g in TALKS})


def fit(train, seed=0, epochs=16, hidden=(96, 48)):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    mean, std = X[train].mean(0), X[train].std(0) + 0.05
    x = torch.tensor(np.clip((X[train] - mean) / std, -5, 5))
    y = torch.tensor(label[train].astype(np.int64))
    # Every sign counts the same, however long somebody held it, and every day the same too. Speech counts most.
    key = label[train].astype(np.int64) * 1000 + group[train]
    _, inverse, counts = np.unique(key, return_inverse=True, return_counts=True)
    weight = 1 / np.sqrt(counts[inverse])
    per = np.bincount(label[train], weights=weight, minlength=len(CLASSES))
    weight = weight / per[label[train]] * np.where(label[train] == 0, 5.0, 1.0)
    weight = torch.tensor((weight / weight.mean()).astype(np.float32))
    net = nn.Sequential(nn.Dropout(0.1), nn.Linear(x.shape[1], hidden[0]), nn.ReLU(), nn.Dropout(0.3), nn.Linear(hidden[0], hidden[1]), nn.ReLU(), nn.Dropout(0.2), nn.Linear(hidden[1], len(CLASSES)))
    steps = epochs * (len(x) // 256)
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=0.02)
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-3, total_steps=steps + 1)
    loss = nn.CrossEntropyLoss(reduction='none', label_smoothing=0.03)
    net.train()
    for _ in range(steps):
        pick = torch.tensor(rng.integers(0, len(x), 256))
        # Numbers of parts that are not there today: a hand, the arms or the face may be missing in any look.
        cost = (loss(net(x[pick]), y[pick]) * weight[pick]).mean()
        opt.zero_grad()
        cost.backward()
        opt.step()
        plan.step()
    net.eval()
    return net, mean, std


def says(models, rows):
    """The mean of several nets: they agree on what is there and differ in what they imagine."""
    with torch.no_grad():
        return np.mean([torch.softmax(net(torch.tensor(np.clip((rows - mean) / std, -5, 5))), 1).numpy() for net, mean, std in models], 0)


def firings(p, at, line, hold=300, pause=1200):
    """A sign fires when it is the surest one, above the line, for `hold` milliseconds. Like core/arming.ts, only simpler."""
    out, held, last, fired, latched = [], np.zeros(p.shape[1]), at[0], -9e9, 0
    for row, now in zip(p, at):
        step = min(max(now - last, 0), 250)
        last = now
        best = int(row.argmax())
        if row[best] < line:
            best = 0
        for c in range(1, len(row)):
            held[c] = held[c] + step if c == best else max(0, held[c] - 1.5 * step)
        if latched and held[latched] <= 0:
            latched = 0
        if best and best != latched and held[best] >= hold and now - fired >= pause:
            out.append((best, now))
            fired, latched = now, best
    return out


def spans(day):
    """What was shown when, from the labels. The same sign before and after a gap in the report is one showing."""
    out = []
    for c in np.unique(clip[NAMES == day]):
        rows = np.flatnonzero((clip == c) & (variant == 0) & (label >= 0))
        for i in rows:
            if out and out[-1][:2] == [c, label[i]] and before == label[i]:
                out[-1][3] = ts[i]
            elif label[i] > 0:
                out.append([c, label[i], ts[i], ts[i]])
            before = label[i]
    return [one for one in out if one[3] - one[2] >= 600]


def judge(model, day, line):
    """For every sign that was shown: did it fire, what came first, after how long. And what fired while nothing was shown."""
    wanted, result, stray = spans(day), {}, []
    for c in np.unique(clip[NAMES == day]):
        for v in np.unique(variant[clip == c]):
            rows = np.flatnonzero((clip == c) & (variant == v))
            fires = firings(says(model, X[rows]), ts[rows], line)
            for cc, want, a, b in wanted:
                if cc != c:
                    continue
                inside = [(f, t) for f, t in fires if a - 250 <= t <= b + 400]
                first = inside[0][0] if inside else 0
                wait = next((t - a for f, t in inside if f == want), None)
                result.setdefault((about['clips'][c], CLASSES[want], int(a)), []).append((wait is not None, CLASSES[first], wait))
            if v == 0:
                quiet = {int(t) for t, l in zip(ts[rows], label[rows]) if l == 0}
                stray += [(about['clips'][c], CLASSES[f], int(t)) for f, t in fires if int(t) in quiet]
    return result, stray


def report(folds, line):
    """`folds`: what was trained without a day, that day, and the films of talking people it has not seen either."""
    seen, varied, per, alarms, minutes, strays, waits = [], [], {}, [], 0, [], []
    for model, day, talks in folds:
        result, stray = judge(model, day, line)
        strays += stray
        for (name, want, _), tries in result.items():
            seen.append(tries[0][0])
            varied += [t[0] for t in tries[1:]]
            waits += [t[2] for t in tries if t[2] is not None]
            per.setdefault(want, []).append((day, name, tries))
        for talk in talks:
            for c in np.unique(clip[NAMES == talk]):
                rows = np.flatnonzero((clip == c) & (variant == 0))
                minutes += (ts[rows[-1]] - ts[rows[0]]) / 60000
                alarms += [CLASSES[f] for f, _ in firings(says(model, X[rows]), ts[rows], line)]
    print(f'line {line}: unseen day {sum(seen)}/{len(seen)}, varied {100 * np.mean(varied):.1f} % of {len(varied)}, median wait {np.median(waits) / 1000:.1f} s, '
          f'talking {len(alarms) / minutes:.2f}/min of {minutes:.0f} {sorted(alarms)}, stray {strays}')
    return per


def details(per):
    for want, tries in sorted(per.items()):
        print(f'  {want:15}', '  '.join(f"{day}:{'ok' if t[0][0] else 'MISS(' + t[0][1] + ')'} {100 * np.mean([o[0] for o in t[1:]]):.0f}%{'' if t[0][2] is None else f' {t[0][2] / 1000:.1f}s'}" for day, _, t in tries))


HOW = {k: v for k, v in (one.split('=') for one in sys.argv[2:] if '=' in one)}
if 'hidden' in HOW:
    HOW['hidden'] = tuple(int(v) for v in HOW['hidden'].split(','))
if 'epochs' in HOW:
    HOW['epochs'] = int(HOW['epochs'])


def folds(seeds=1, **how):
    out = []
    for k, day in enumerate(DAYS_JUDGED):
        talks = [talk for talk in TALKS if SOURCES.index(source(talk)) % len(DAYS_JUDGED) == k]
        photos = [g for g in GROUPS if g.startswith(f'photo{k}:')]
        train = np.flatnonzero(~np.isin(NAMES, [day, *talks, *photos, *STRANGE]) & (label >= 0))
        out.append(([fit(train, seed, **how) for seed in range(seeds)], day, talks))
    return out


def packed(models):
    """As core/gestures/learned.ts reads it. All nets share one mean and one spread."""
    def text(a, kind):
        return base64.b64encode(np.asarray(a, dtype=kind).tobytes()).decode()
    nets = []
    for net, _, _ in models:
        layers = []
        for one in net:
            if isinstance(one, nn.Linear):
                w = one.weight.detach().numpy()
                scale = float(np.abs(w).max() / 32767)
                layers.append({'rows': w.shape[0], 'cols': w.shape[1], 'scale': scale, 'weight': text(np.round(w / scale), '<i2'), 'bias': text(one.bias.detach().numpy(), '<f4')})
        nets.append(layers)
    return {'classes': CLASSES, 'mean': text(models[0][1], '<f4'), 'std': text(models[0][2], '<f4'), 'nets': nets}


if __name__ == '__main__' and sys.argv[1] == 'folds':
    made = folds(int(sys.argv[2]) if len(sys.argv) > 2 else 1, **HOW)
    for model, day, talks in made:
        (MODEL / f'{day}.json').write_text(json.dumps({'day': day, 'talks': talks, 'photos': f'photo{DAYS_JUDGED.index(day)}:', 'weights': packed(model)}))
    for line in (0.5, 0.7, 0.85):
        per = report(made, line)
        if line == 0.7:
            details(per)

if __name__ == '__main__' and sys.argv[1] == 'ship':
    models = [fit(np.flatnonzero(~np.isin(NAMES, STRANGE) & (label >= 0)), seed, **HOW) for seed in range(int(sys.argv[2]) if len(sys.argv) > 2 else 4)]
    (ROOT / 'src/core/gestures/learned.json').write_text(json.dumps(packed(models)))
