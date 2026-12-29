#!/usr/bin/env python3
"""Write a made-up Receivables.csv into a sample-data folder, matched to its awards (for npm run verify-custom)."""
import csv
import os
import random
import sys

folder = sys.argv[1]
random.seed(3)
rows = list(csv.reader(open(os.path.join(folder, 'InfoEd_Awards.csv'))))
ids = sorted({r[0] for r in rows[1:]})[:120]
out = [['Invoice Number', 'Award Number', 'Invoice Date', 'Amount Due', 'Customer']]
for i, a in enumerate(ids):
    y, m = random.choice([2023, 2024, 2025, 2026]), random.randint(1, 12)
    if y == 2026 and m > 11:
        m = 11
    out.append(['INV%d' % (5000 + i), a + random.choice(['', '-01']), '%d/%d/%d' % (m, random.randint(1, 28), y), '%.2f' % random.uniform(500, 90000), 'Sponsor %d' % (i % 4)])
with open(os.path.join(folder, 'Receivables.csv'), 'w', newline='') as f:
    csv.writer(f).writerows(out)
print('Receivables.csv:', len(out) - 1, 'rows')
