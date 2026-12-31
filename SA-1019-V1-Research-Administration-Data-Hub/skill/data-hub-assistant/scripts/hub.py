"""Read a Research Administration Data Hub AI copy and work out measures the way the Data Hub does.

The copy has DATA, one table of awards, submissions and expenditures, GUIDE, and a tab for each other part of the Data Hub. GUIDE has
sections that start with a "[section] Name" row. Measures, their filters and the fiscal year come from GUIDE,
so this file holds no institution's rules.

Copyright (c) 2026 Smith-Atlas LLC. MIT License.
"""
import csv
import datetime as dt
import hashlib
import json
import os
import re
import statistics
import tempfile
import unicodedata
import zipfile

NUM = re.compile(r'^-?\d+(\.\d+)?$')


def _cell(v):
    if isinstance(v, dt.datetime):
        return v.date()
    return '' if v is None else v


# -- finding and opening the copy -----------------------------------------------------------------------------
NOT_FOUND = ('No AI copy was found among the files this code can see (listed below). If it is in Knowledge or attached, run this again '
             'with the file handed to the code tool, using the exact name or ID the file listing shows, or give its path after the '
             'script name. Otherwise ask the person to attach the AI copy (.xlsx). Text excerpts are not enough to work out numbers.')
NOT_A_COPY = 'This file has no DATA and GUIDE tabs. Use the AI copy the Data Hub writes each morning.'
# Where AI systems put attachments and Knowledge files. The second list is searched only if the first has no copy.
PLACES = ['.', '/mnt', '/project', '/workspace', '/knowledge', '/data', '/uploads', '/files']
MORE_PLACES = ['~', tempfile.gettempdir(), '/']
SKIP = {'node_modules', '__pycache__', 'site-packages', 'proc', 'sys', 'dev', 'usr', 'lib', 'lib64', 'bin', 'sbin', 'etc', 'boot'}


def _sheet_names(path):
    """Tab names of a workbook, without reading its rows. Empty if it isn't one."""
    try:
        with zipfile.ZipFile(path) as z:
            names = re.findall(r'<(?:\w+:)?sheet\s[^>]*?\bname="([^"]*)"', z.read('xl/workbook.xml').decode('utf-8', 'replace'))
        return {n.upper() for n in names}
    except (OSError, KeyError, zipfile.BadZipFile):
        return set()


def _is_copy(path):
    return {'DATA', 'GUIDE'} <= _sheet_names(path)


def _search(root, depth=5, most=20000):
    """Copies under a folder, known by their tabs: AI systems often rename files, so names aren't relied on."""
    root, seen, found = os.path.abspath(os.path.expanduser(root)), 0, []
    for folder, subs, files in os.walk(root):
        level = os.path.relpath(folder, root).count(os.sep) + (folder != root)
        subs[:] = [] if level >= depth else sorted(d for d in subs if d not in SKIP and not d.startswith('.'))
        if {'DATA.csv', 'GUIDE.csv'} <= set(files):
            found.append(folder)
        for f in files:
            seen += 1
            ext = os.path.splitext(f)[1].lower()
            # Some systems drop the extension or turn "(AI copy)" into something else.
            if not f.startswith(('~$', '.')) and (ext in ('.xlsx', '.xlsm', '') or 'copy' in ext) and _is_copy(os.path.join(folder, f)):
                found.append(os.path.join(folder, f))
        if seen > most:
            break
    return found


def visible(most=25):
    """What this code can see, for the message when no copy is found: the working folder and any data files."""
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    lines, seen = ['Working folder: ' + os.getcwd()], set()
    for place in PLACES + MORE_PLACES:
        root = os.path.abspath(os.path.expanduser(place))
        for n, (folder, subs, files) in enumerate(os.walk(root)):
            level = os.path.relpath(folder, root).count(os.sep) + (folder != root)
            subs[:] = [] if level >= 5 else sorted(d for d in subs if d not in SKIP and d != 'skills' and not d.startswith('.') and os.path.join(folder, d) != here)
            for f in sorted(files):
                p = os.path.join(folder, f)
                if f.lower().endswith(('.xlsx', '.xlsm', '.xls', '.csv', '.parquet', '.json', '.db', '.zip')) and os.path.realpath(p) not in seen and folder != here:
                    seen.add(os.path.realpath(p))
                    if len(seen) <= most:
                        lines.append('  ' + p)
            if n > 5000:
                break
    lines.insert(1, 'Data files seen: %d' % len(seen))
    return '\n'.join(lines)


def _made(path):
    """When a copy was made, from GUIDE › About, to choose the newest of several."""
    try:
        if os.path.isdir(path):
            rows = _csv(os.path.join(path, 'GUIDE.csv'))
        else:
            from openpyxl import load_workbook
            with open(path, 'rb') as f:
                wb = load_workbook(f, read_only=True, data_only=True)
                ws = wb[next(n for n in wb.sheetnames if n.upper() == 'GUIDE')]
                rows = [list(r) for r in ws.iter_rows(max_row=40, max_col=2, values_only=True)]
        for r in rows:
            if len(r) > 1 and text(r[0]) == 'Made':
                return r[1].isoformat(' ')[:16] if isinstance(r[1], dt.datetime) else text(r[1])
    except Exception:  # an unreadable file is never the newest
        pass
    return ''


def find(root=None):
    """Every AI copy here, newest first: in one folder, or in the places AI systems keep files."""
    for places in ([[root]] if root else [PLACES, MORE_PLACES]):
        found = {}
        for place in places:
            for p in _search(place):
                found.setdefault(os.path.realpath(p), p)
        if found:
            found = list(found.values())
            return sorted(found, key=_made, reverse=True) if len(found) > 1 else found
    return []


def load(path=None):
    """Open the copy. With no path, or a folder, the newest copy there is found and used.

    Reads an .xlsx file (whatever its name), a folder with DATA.csv and GUIDE.csv, or DATA.csv beside GUIDE.csv."""
    others = []
    if not path or (os.path.isdir(path) and not os.path.exists(os.path.join(path, 'DATA.csv'))):
        found = find(path)
        if not found:
            raise SystemExit(NOT_FOUND + '\n' + visible())
        path, others = found[0], found[1:]
    if not os.path.exists(path):
        raise SystemExit('There is no file at %s. Leave the path out and the copy is found for you.' % path)
    if os.path.isdir(path):
        copy = Copy(_csv(os.path.join(path, 'DATA.csv')), _csv(os.path.join(path, 'GUIDE.csv')), path)
    elif path.lower().endswith('.csv'):
        guide = os.path.join(os.path.dirname(path), 'GUIDE.csv')
        if not os.path.exists(guide):
            raise SystemExit('GUIDE.csv is not beside this file. Use the .xlsx copy, or attach both tabs.')
        copy = Copy(_csv(path), _csv(guide), path)
    else:
        copy = Copy(*_workbook(path), path)
    copy.others, copy.source = others, path
    return copy


def _workbook(path, wanted=('DATA', 'GUIDE')):
    """The rows of some tabs of a workbook, DATA and GUIDE by default. The first read is kept, so later questions open it in a moment."""
    st = os.stat(path)
    file_key = hashlib.sha256(('%s|%d|%d|2' % (os.path.realpath(path), st.st_size, st.st_mtime_ns)).encode()).hexdigest()[:24]
    key = file_key + '-' + hashlib.sha256('|'.join(wanted).encode()).hexdigest()[:8]
    kept = None
    try:
        folder = os.path.join(tempfile.gettempdir(), 'data-hub-assistant-%d' % (os.getuid() if hasattr(os, 'getuid') else 0))
        os.makedirs(folder, mode=0o700, exist_ok=True)
        if not hasattr(os, 'getuid') or os.stat(folder).st_uid == os.getuid():
            kept = os.path.join(folder, key + '.json')
            with open(kept, encoding='utf-8') as f:
                return [[[dt.date.fromisoformat(v[0]) if type(v) is list else v for v in r] for r in rows] for rows in json.load(f)]
    except (OSError, ValueError):
        pass  # not read before
    if not _is_copy(path):
        raise SystemExit(NOT_A_COPY)
    from openpyxl import load_workbook
    with open(path, 'rb') as f:
        wb = load_workbook(f, read_only=True, data_only=True)
        names = {n.upper(): n for n in wb.sheetnames}
        missing = [t for t in wanted if t.upper() not in names]
        if missing:
            raise SystemExit('This copy has no %s tab.' % missing[0])
        tabs = [[[_cell(v) for v in r] for r in wb[names[t.upper()]].iter_rows(values_only=True)] for t in wanted]
    if kept:
        try:
            fd, part = tempfile.mkstemp(dir=os.path.dirname(kept))
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                json.dump(tabs, f, default=lambda v: [v.isoformat()] if isinstance(v, dt.date) else str(v))
            os.replace(part, kept)
            for old in os.listdir(os.path.dirname(kept)):  # only today's copy is kept
                if not old.startswith(file_key):
                    os.remove(os.path.join(os.path.dirname(kept), old))
        except OSError:
            pass
    return tabs


def _csv(p):
    with open(p, newline='', encoding='utf-8-sig') as f:
        rows = list(csv.reader(f))
    out = []
    for r in rows:
        o = []
        for v in r:
            if NUM.match(v.strip()):
                o.append(float(v) if '.' in v else int(v))
            elif re.match(r'^\d{4}-\d{2}-\d{2}$', v.strip()):
                o.append(dt.date.fromisoformat(v.strip()))
            else:
                o.append(v)
        out.append(o)
    return out


def _tab(copy, name):
    """Rows of one of the copy's other tabs (Award Summary, Projects, Status History and so on), header first."""
    path = copy.source
    if os.path.isdir(path) or path.lower().endswith('.csv'):
        p = os.path.join(path if os.path.isdir(path) else os.path.dirname(path), name + '.csv')
        if not os.path.exists(p):
            raise SystemExit('There is no %s.csv beside DATA.csv. Use the .xlsx copy, which holds every tab.' % name)
        return _csv(p)
    return _workbook(path, (name,))[0]


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    if isinstance(v, (dt.date, dt.datetime)):
        return v.isoformat()[:10]
    return str(v).strip()


def num(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return v
    s = text(v).replace(',', '').replace('$', '')
    return float(s) if NUM.match(s) else None


class Copy:
    def __init__(self, data, guide, path=''):
        while data and not any(x != '' for x in data[-1]):
            data.pop()
        self.path = path
        self.header = [text(h) for h in data[0]]
        self.rows = [r + [''] * (len(self.header) - len(r)) for r in data[1:] if any(x != '' for x in r)]
        self.col = {h: i for i, h in enumerate(self.header)}
        self.guide = read_guide(guide)
        self.about = {text(r[0]): r[1] if len(r) > 1 else '' for r in self.guide.get('About', [])[1:]}
        self.measures = {}
        ms = self.guide.get('Measures', [])
        if ms:
            h = [text(x) for x in ms[0]]
            for r in ms[1:]:
                m = {h[i]: (r[i] if i < len(r) else '') for i in range(len(h))}
                if text(m.get('Measure ID')):
                    self.measures[text(m['Measure ID'])] = m
        self.fy_start = int(re.search(r'month (\d+)', text(self.about.get('Fiscal year', 'month 7'))).group(1))
        self.latest = self._latest()

    # -- basics ---------------------------------------------------------------------------------------------
    def v(self, row, name):
        i = self.col.get(name)
        return '' if i is None else row[i]

    def _latest(self):
        """Latest fiscal year and month with data (what the dashboard calls 'data through')."""
        best = None
        for r in self.rows:
            fy, fm = num(self.v(r, 'Fiscal Year')), num(self.v(r, 'Fiscal Month'))
            if fy is None or fm is None:
                continue
            k = (int(fy), int(fm))
            if best is None or k > best:
                best = k
        return best or (dt.date.today().year, 12)

    def month_name(self, fm):
        m = (self.fy_start - 1 + int(fm) - 1) % 12 + 1
        return dt.date(2000, m, 1).strftime('%b')

    def period(self, name, fy=None):
        """(fiscal year, first month, last month, label) for ytd | full | q1..q4 | latest | m<number>."""
        cur_fy, cur_fm = self.latest
        if as_of(self):
            return cur_fy, 1, 1, 'As of %s, when the copy was made' % text(self.about.get('Made'))[:10]
        fy = int(fy or cur_fy)
        if getattr(self, 'tab', '') and not self.months:
            return fy, 1, 12, 'FY%d (%s)' % (fy, self.year)
        name = (name or 'ytd').lower()
        if name == 'ytd':
            last = cur_fm
            return fy, 1, last, 'FY%d year to date (%s–%s)' % (fy, self.month_name(1), self.month_name(last))
        if name == 'full':
            return fy, 1, 12, 'FY%d full year' % fy + (' (data through %s)' % self.month_name(cur_fm) if fy == cur_fy and cur_fm < 12 else '')
        if re.match(r'^q[1-4]$', name):
            q = int(name[1])
            return fy, 3 * q - 2, 3 * q, 'FY%d Q%d' % (fy, q)
        if name == 'latest':
            return fy, cur_fm, cur_fm, 'FY%d %s' % (fy, self.month_name(cur_fm))
        m = re.match(r'^m(\d{1,2})$', name)
        if m:
            k = int(m.group(1))
            return fy, k, k, 'FY%d %s' % (fy, self.month_name(k))
        raise SystemExit('Unknown period %r. Use ytd, full, q1–q4, latest or m1–m12.' % name)


def read_guide(rows):
    out, cur = {}, None
    for r in rows:
        a = text(r[0]) if r else ''
        if a.startswith('[section] '):
            cur = a[10:]
            out[cur] = []
            continue
        if cur is None or not any(text(x) for x in r):
            continue
        out[cur].append(list(r))
    return out


# -- filters, exactly as SUMIFS reads them -------------------------------------------------------------------
FILTER = re.compile(r'^(.+?)\s*(<>|>=|<=|=|>|<)\s*(.*)$')


def parse_filters(s):
    out = []
    for part in re.split(r'\s*;\s*', text(s)):
        if not part:
            continue
        m = FILTER.match(part)
        if m:
            out.append((m.group(1).strip(), m.group(2), m.group(3).strip()))
    return out


DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def matches(value, op, want):
    """One SUMIFS criterion: text compares without case; numbers compare as numbers; blank is blank."""
    if op in ('=', '<>'):
        a, b = text(value).casefold(), text(want).casefold()
        na, nb = num(value), num(want)
        same = (na == nb) if (na is not None and nb is not None) else (a == b)
        return same if op == '=' else not same
    if DAY.match(text(want)):   # dates compare as days
        a, b = text(value)[:10], text(want)
        if not DAY.match(a):
            return False
    else:
        a, b = num(value), num(want)
    if a is None or b is None:
        return False
    return {'>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b}[op]


def excel_criterion(op, want):
    """The same criterion as SUMIFS text."""
    w = text(want)
    if op == '=' and w == '':
        return '""'
    if op == '<>' and w == '':
        return '"<>"'
    if op == '=' and NUM.match(w):
        return w
    if DAY.match(w):
        return '"%s"&DATE(%d,%d,%d)' % ((op,) + tuple(int(x) for x in w.split('-')))
    return '"' + (op if op != '=' else '') + w.replace('"', '""').replace('~', '~~').replace('*', '~*').replace('?', '~?') + '"'


# -- people -------------------------------------------------------------------------------------------------
PERSON_COLUMN = 'Person role'


def words(name):
    """The words of a name, for matching: no accents, case, punctuation or order ("Lee, Ann M." = "Ann M Lee")."""
    s = unicodedata.normalize('NFKD', text(name))
    s = ''.join(ch for ch in s if not unicodedata.combining(ch)).casefold()
    return tuple(sorted(re.sub(r"[^\w\s]", ' ', s.replace("'", '').replace('\u2019', '')).split()))


def people(cell):
    return [' '.join(x.split()) for x in text(cell).split(';') if x.strip()]


def find_person(copy, asked):
    """
    The spellings in the copy that mean this person. asked: one or more spellings, all for the same person.
    A full match wins. Otherwise a name that holds every word asked for ("Pat Doe" finds "Pat Q Doe") is used, but only
    when there is just one: two people are never mixed. Returns (spellings, other similar names).
    """
    if 'PI' not in copy.col and 'Co-PIs' not in copy.col:
        raise SystemExit('This copy has no PI or Co-PIs column.')
    known = {}
    for r in copy.rows:
        for n in people(copy.v(r, 'PI')) + people(copy.v(r, 'Co-PIs')):
            known.setdefault(words(n), set()).add(n)
    found, similar = set(), set()
    for a in asked:
        w = words(a)
        if not w:
            raise SystemExit('Give a name to look for.')
        near = [k for k in known if k != w and set(w) <= set(k)]
        if w in known:
            found.add(w)
            similar.update(near)
        elif len(near) == 1:
            found.add(near[0])
        elif near:
            raise SystemExit('%r could be more than one person: %s. Ask which one, then use the full name. If they are all the same person, give each spelling.'
                             % (a, ', '.join(sorted(min(known[k]) for k in near))))
        else:
            last = [k for k in known if set(w) & {x for x in k if len(x) > 2}]
            raise SystemExit('No PI or co-PI named %r in this copy.%s' % (a, ' Names with a word in common: ' + ', '.join(sorted(min(known[k]) for k in last)[:12]) + '.' if last else ''))
    similar -= found
    return sorted(n for k in found for n in known[k]), sorted(min(known[k]) for k in similar)


def role_of(copy, row, keys):
    lead = any(words(n) in keys for n in people(copy.v(row, 'PI')))
    co = any(words(n) in keys for n in people(copy.v(row, 'Co-PIs')))
    return 'Lead PI' if lead else 'Co-PI' if co else ''


def add_person(copy, asked):
    """Add a "Person role" column (Lead PI, Co-PI or blank) to every row, so the person can be a filter like any other."""
    names, similar = find_person(copy, asked)
    keys = {words(n) for n in names}
    copy.header.append(PERSON_COLUMN)
    copy.col[PERSON_COLUMN] = len(copy.header) - 1
    for r in copy.rows:
        del r[len(copy.header) - 1:]
        r.append(role_of(copy, r, keys))
    return names, similar


ROLES = {'any': ('<>', ''), 'lead': ('=', 'Lead PI'), 'co': ('=', 'Co-PI')}
WHOLE = "Amounts are the whole project's, not this person's share. Totals for different people overlap, so don't add them together."


def hidden_people(copy):
    """Datasets whose PI or Co-PIs the institution keeps from the assistant."""
    return ['%s: %s' % (text(r[0]), text(r[1])) for r in copy.guide.get('Hidden fields', [])[1:] if len(r) > 1 and text(r[1]) in ('PI', 'Co-PIs')]


# -- the other tabs, and questions with no measure ------------------------------------------------------------
MAIN = ('Awards', 'Submissions', 'Expenditures')
MONEY = re.compile(r'amount|budget|spent|cost', re.I)


def tabs(copy):
    """The copy's other tabs: { name: {'about': ..., 'rows': n, 'columns': [...]} }."""
    return {text(r[0]): {'about': text(r[1]), 'rows': num(r[2]), 'columns': [x for x in text(r[3]).split('; ') if x]}
            for r in copy.guide.get('Tabs', [])[1:] if text(r[0]) != 'DATA' and len(r) > 3}


def prepare(copy, mid):
    """
    The copy to work a measure out on. A measure on DATA uses the copy as it is; any other uses its own tab, with Dataset,
    Fiscal Year and Fiscal Month columns added so that it works the same way.

    mid can also be a question of one's own: count:TAB, or sum|average|median:TAB:COLUMN (TAB may be Awards, Submissions or Expenditures).
    """
    known = tabs(copy)
    if ':' in mid:
        agg, tab, col = (mid.split(':', 2) + ['', ''])[:3]
        agg, tab, col = agg.strip().lower(), tab.strip(), col.strip()
        names = {t.lower(): t for t in list(MAIN) + list(known)}
        if agg not in ('count', 'sum', 'average', 'median') or tab.lower() not in names or (agg != 'count' and not col):
            raise SystemExit('Write it as count:TAB or sum:TAB:COLUMN (also average or median). Tabs: ' + ', '.join(names.values()))
        tab = names[tab.lower()]
        has = copy.header if tab in MAIN else known[tab]['columns']
        if col and col not in has:
            raise SystemExit('%s has no column %r. Columns: %s' % (tab, col, ', '.join(has)))
        copy.measures[mid] = {'Measure ID': mid, 'Name': '%s: %s' % (tab, 'rows' if agg == 'count' else '%s of %s' % (agg, col)), 'Description': 'Worked out for this question; not one of the Data Hub\'s measures.',
                              'Format': 'count' if agg == 'count' else 'money' if MONEY.search(col) and 'pct' not in col.lower() else 'number', 'Dataset': tab, 'Aggregation': agg, 'Value column': col, 'Filters': '',
                              'Second measure': '', 'In this copy': 'Yes', 'How to work it out': '%s on %s' % (agg if agg == 'count' else agg + ' of ' + col, tab), 'Year column': 'Fiscal Year' if 'Fiscal Year' in has else ''}
    if mid not in copy.measures:
        raise SystemExit('No measure %r. Measures in this copy: %s' % (mid, ', '.join(sorted(k for k, m in copy.measures.items() if text(m.get('In this copy')).startswith('Yes')))))
    m = copy.measures[mid]
    ds = text(m.get('Dataset'))
    if ds in MAIN or ds not in known:
        return copy
    return view(copy, ds, text(m.get('Year column')))


def view(copy, tab, year=''):
    v = Copy.__new__(Copy)
    v.__dict__.update(copy.__dict__)
    rows = _tab(copy, tab)
    v.header = [text(h) for h in rows[0]]
    v.rows = [r + [''] * (len(v.header) - len(r)) for r in rows[1:] if any(x != '' for x in r)]
    v.tab, v.year, v.held = tab, year, len(v.rows)
    at = {h: i for i, h in enumerate(v.header)}
    months = year == 'Fiscal Year' and 'Fiscal Month' in at
    for name, get in (('Dataset', lambda r: tab), ('Fiscal Year', lambda r: r[at[year]] if year in at else copy.latest[0]), ('Fiscal Month', lambda r: 1)):
        if name in at and (name == 'Dataset' or (name == 'Fiscal Year' and year == name) or (name == 'Fiscal Month' and months)):
            continue
        if name in at:
            v.rows = [r[:at[name]] + [get(r)] + r[at[name] + 1:] for r in v.rows]
        else:
            v.header.append(name)
            v.rows = [r + [get(r)] for r in v.rows]
    v.col = {h: i for i, h in enumerate(v.header)}
    v.months = months
    return v


def as_of(copy):
    """True for figures with no year: the position when the copy was made."""
    return bool(getattr(copy, 'tab', '')) and not copy.year


# -- measures -----------------------------------------------------------------------------------------------
class Measure:
    def __init__(self, copy, mid):
        if mid not in copy.measures:
            raise SystemExit('No measure %r. Measures in this copy: %s' % (mid, ', '.join(sorted(copy.measures))))
        m = copy.measures[mid]
        self.id, self.copy = mid, copy
        self.name, self.description = text(m.get('Name')), text(m.get('Description'))
        self.dataset, self.agg = text(m.get('Dataset')), text(m.get('Aggregation')).lower() or 'sum'
        self.value = text(m.get('Value column'))
        self.filters = parse_filters(m.get('Filters'))
        self.second = text(m.get('Second measure'))
        self.format = text(m.get('Format')) or 'number'
        self.recipe = text(m.get('How to work it out'))
        if not text(m.get('In this copy')).lower().startswith('yes'):
            raise SystemExit('%s (%s) is worked out from %s, which is not in the AI copy. Point the person to the dashboard.'
                             % (self.name, mid, self.dataset))
        if self.agg == 'ratio':
            num_id = self.value if self.value in copy.measures else None
            if not num_id:
                raise SystemExit('Ratio %s has no numerator measure in its Value column.' % mid)
            self.numerator, self.denominator = Measure(copy, num_id), Measure(copy, self.second)

    def conditions(self):
        """All conditions as (column, op, value), Dataset first."""
        return [('Dataset', '=', self.dataset)] + list(self.filters)

    def rows(self, extra):
        conds = self.conditions() + list(extra)
        return [i for i, r in enumerate(self.copy.rows) if all(matches(self.copy.v(r, c), op, w) for c, op, w in conds)]

    def compute(self, extra):
        """Value for the rows matching the measure's filters and the extra conditions."""
        if self.agg == 'ratio':
            n, d = self.numerator.compute(extra), self.denominator.compute(extra)
            return (n / d) if d else None
        idx = self.rows(extra)
        vals = [num(self.copy.v(self.copy.rows[i], self.value or 'Amount')) for i in idx]
        vals = [x for x in vals if x is not None]
        if self.agg == 'count':
            return len(idx)
        if self.agg == 'sum':
            return round(sum(vals), 2)
        if self.agg == 'average':
            return (sum(vals) / len(vals)) if vals else None
        if self.agg == 'median':
            return statistics.median(vals) if vals else None
        raise SystemExit('Aggregation %r is not supported in the AI copy.' % self.agg)

    def all_rows(self, extra):
        """Row indexes any part of the measure uses (both sides of a ratio)."""
        if self.agg == 'ratio':
            return sorted(set(self.numerator.all_rows(extra)) | set(self.denominator.all_rows(extra)))
        return self.rows(extra)


def fmt(v, kind):
    if v is None:
        return '—'
    if kind == 'money':
        return '${:,.0f}'.format(v)
    if kind == 'percent':
        return '{:.1%}'.format(v)
    if kind == 'days':
        return '{:,.0f} days'.format(v)
    if kind == 'count':
        return '{:,.0f}'.format(v)
    return '{:,.2f}'.format(v)


# The dimensions people ask about, and the DATA column (with its name column) for each.
DIMS = {
    'college': ('College Code', 'College Name'), 'department': ('Department Code', 'Department Name'),
    'sponsor': ('Sponsor', None), 'prime': ('Prime Sponsor', None), 'pi': ('PI', None), 'funding': ('Funding Source', None),
    'research': ('Research Group', None), 'program': ('Program Type', None), 'instrument': ('Instrument Type', None),
    'awardtype': ('Award Type', None), 'submissiontype': ('Submission Type', None), 'category': ('Cost Category', None),
    'costgroup': ('Cost Group', None), 'status': ('Status', None), 'award': ('Proposal Key', 'Title'),
}
