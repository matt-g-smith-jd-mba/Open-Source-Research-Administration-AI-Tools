#!/usr/bin/env python3
"""
Write a planned workbook (tools/template_plan.js output) as an .xlsx with the template's styling.
Uploaded to Google Drive, it opens as a Google Sheet with every tab, formula and named range.

Usage: python3 tools/write_xlsx.py <plan.json> <out.xlsx>
"""
import datetime as dt
import json
import re
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.workbook.defined_name import DefinedName

HEADER = PatternFill('solid', fgColor='332288')
WHITE = Font(name='Arial', bold=True, color='FFFFFF')
BASE = Font(name='Arial', size=10)
TAB = {'config': '332288', 'data': '44AA99', 'guide': 'DDCC77', 'derived': '999999'}
WIDTHS = {
    'Settings': [34, 40, 80, 16],
    'Data Dictionary': [16, 24, 40, 10, 10, 50, 60, 9, 10, 18, 12, 20],
    'Measures': [16, 30, 16, 12, 16, 40, 16, 12, 10, 60],
    'Checks': [30, 54, 14, 18, 10, 70],
    'Start Here': [120],
}
NEWER = re.compile(r'(?<![\w.])(MINIFS|MAXIFS)\(')


def main(plan_path, out):
    plan = json.load(open(plan_path))
    wb = Workbook()
    wb.remove(wb.active)
    for s in plan['sheets']:
        ws = wb.create_sheet(s['name'])
        ws.sheet_properties.tabColor = TAB.get(s.get('kind'), '999999')
        text_cols = set(s.get('textCols') or [])
        date_cols = set(s.get('dateCols') or [])
        money_cols = set(s.get('moneyCols') or [])
        pct_cols = set(s.get('pctCols') or [])
        text_all = s.get('textAll')
        for r, row in enumerate(s['rows'], start=1):
            for c, v in enumerate(row, start=1):
                if v is None or v == '':
                    continue
                cell = ws.cell(row=r, column=c)
                if isinstance(v, dict) and 'd' in v:
                    t = v.get('t') or [0, 0, 0]
                    cell.value = dt.datetime.fromisoformat(v['d']) + dt.timedelta(hours=t[0], minutes=t[1], seconds=t[2])
                    cell.number_format = 'yyyy-mm-dd hh:mm' if any(t) else 'yyyy-mm-dd'
                elif isinstance(v, str) and v.startswith('=') and not text_all and c not in text_cols:
                    cell.value = NEWER.sub(r'_xlfn.\1(', v)
                else:
                    cell.value = v
                    if isinstance(v, str) and v.startswith('='):
                        cell.data_type = 's'  # a formula template shown as text
                    if c in text_cols or text_all:
                        cell.number_format = '@'
                if r > 1:
                    if c in date_cols:
                        cell.number_format = 'yyyy-mm-dd'
                    elif c in money_cols:
                        cell.number_format = '#,##0.00'
                    elif c in pct_cols:
                        cell.number_format = '0.0%'
        # Header rows.
        if s.get('guide'):
            styles = s.get('styles') or []
            for r, st in enumerate(styles, start=1):
                cell = ws.cell(row=r, column=1)
                cell.alignment = Alignment(wrap_text=True, vertical='top')
                cell.font = {'title': Font(name='Arial', size=20, bold=True, color='332288'), 'h': Font(name='Arial', size=13, bold=True),
                             'small': Font(name='Arial', size=9, color='5B5870')}.get(st, Font(name='Arial', size=11))
                if st == 'note':
                    cell.fill = PatternFill('solid', fgColor='FBF6DF')
        elif s.get('sectionRows'):
            for r0 in s['sectionRows']:
                ws.cell(row=r0, column=1).font = Font(name='Arial', size=12, bold=True)
                for c in range(1, 13):
                    h = ws.cell(row=r0 + 1, column=c)
                    if h.value not in (None, ''):
                        h.fill, h.font = HEADER, WHITE
        elif s['name'] != 'Data Quality':
            for c in range(1, len(s['rows'][0]) + 1):
                h = ws.cell(row=1, column=c)
                if h.value not in (None, ''):
                    h.fill, h.font = HEADER, WHITE
        else:
            for c in range(1, len(s['rows'][1]) + 1):
                if ws.cell(row=2, column=c).value:
                    ws.cell(row=2, column=c).fill, ws.cell(row=2, column=c).font = HEADER, WHITE
                if ws.cell(row=1, column=c).value:
                    ws.cell(row=1, column=c).font = Font(name='Arial', bold=True)
        if s.get('freeze'):
            ws.freeze_panes = 'A' + str(s['freeze'] + 1)
        for i, w in enumerate(WIDTHS.get(s['name'], []), start=1):
            ws.column_dimensions[get_column_letter(i)].width = w
        if s['name'] not in WIDTHS:
            for i in range(1, min(len(s['rows'][0]), 40) + 1):
                ws.column_dimensions[get_column_letter(i)].width = 16
        if s['name'] in ('Settings', 'Data Dictionary', 'Measures', 'Checks'):
            for row in ws.iter_rows(min_row=2):
                for cell in row:
                    cell.alignment = Alignment(wrap_text=cell.column in (3, 6, 7, 10), vertical='top')
        if s.get('hidden'):
            ws.sheet_state = 'hidden'
    for name, ref in plan['names'].items():
        wb.defined_names[name] = DefinedName(name, attr_text=ref)
    wb.active = 0
    wb.save(out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
