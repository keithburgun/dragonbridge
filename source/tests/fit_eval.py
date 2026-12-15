#!/usr/bin/env python3
"""Fits the Expert's evaluation:  python3 tests/fit_eval.py train.txt test.txt [C] > weights.json
   (rows from tests/feat_data.js). Prints the fit to stderr; the weights go into ai.js as NETW."""
import sys, json, numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
N = int(sys.argv[4]) if len(sys.argv) > 4 else 244
def load(f):
    y, old, r, c, v = [], [], [], [], []
    for n, l in enumerate(open(f)):
        p = l.split(); y.append(int(p[0])); old.append(float(p[1]))
        for t in p[2:]: i, x = t.split(':'); r.append(n); c.append(int(i)); v.append(float(x))
    return csr_matrix((v, (r, c)), shape=(len(y), N)), np.array(y), np.array(old)
Xa, ya, oa = load(sys.argv[1]); Xb, yb, ob = load(sys.argv[2]); C = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
base = LogisticRegression().fit(oa.reshape(-1, 1), ya)
print('rows %d / %d   mover wins %.3f' % (len(ya), len(yb), ya.mean()), file=sys.stderr)
print('old eval : logloss %.4f  auc %.4f' % (log_loss(yb, base.predict_proba(ob.reshape(-1, 1))[:, 1]), roc_auc_score(yb, ob)), file=sys.stderr)
m = LogisticRegression(C=C, fit_intercept=False, max_iter=3000).fit(Xa, ya); pb = m.predict_proba(Xb)[:, 1]
print('new C=%g: logloss %.4f  auc %.4f   (train %.4f)' % (C, log_loss(yb, pb), roc_auc_score(yb, pb), log_loss(ya, m.predict_proba(Xa)[:, 1])), file=sys.stderr)
if '--all' in sys.argv:
    from scipy.sparse import vstack
    m = LogisticRegression(C=C, fit_intercept=False, max_iter=3000).fit(vstack([Xa, Xb]), np.concatenate([ya, yb]))
print(json.dumps([round(float(w), 4) for w in m.coef_[0]]))
