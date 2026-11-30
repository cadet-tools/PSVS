"""Izveido vendor/templates/vienosanas-jaunietis.docx un vienosanas-parstavis.docx no JAUNAS_VEIDLAPAS_V2 —
oriģinālajām veidlapām “Vienošanās par līguma izbeigšanu” — ieliek {atzīmes} tukšo līniju un lauku vietā.
Teksts un formatējums citur netiek mainīts.
Lietošana: python3 -I src/_buvesana/veidnes_vienosanas.py <jaunietis.docx> <parstavis.docx> <repo>"""
import re, sys, zipfile
from lxml import etree

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


def ptext(p):
    return ''.join(t.text or '' for t in p.iter(W + 't'))


def sub_para(p, pattern, repl):
    """Aizstāj tekstu rindkopā pāri vairākiem w:t; aizvietojums nonāk pirmajā skartajā w:t."""
    ts = list(p.iter(W + 't'))
    full = ''.join(t.text or '' for t in ts)
    m = re.search(pattern, full)
    if not m:
        raise SystemExit(f'nav atrasts: {pattern!r} rindkopā: {full[:120]!r}')
    a, b = m.span()
    new = m.expand(repl)
    pos = 0
    first = True
    for t in ts:
        s = t.text or ''
        lo, hi = pos, pos + len(s)
        pos = hi
        if hi <= a or lo >= b:
            continue
        x0, x1 = max(a, lo) - lo, min(b, hi) - lo
        t.text = s[:x0] + (new if first else '') + s[x1:]
        t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
        first = False


def put(p, tag):
    """Tukšā rindkopā (tabulas šūnā) ieliek atzīmi ar rindkopas noformējumu."""
    if ptext(p).strip():
        raise SystemExit(f'rindkopa nav tukša: {ptext(p)[:60]!r}')
    for r in p.findall(W + 'r'):
        p.remove(r)
    r = etree.SubElement(p, W + 'r')
    ppr = p.find(W + 'pPr')
    rpr = ppr.find(W + 'rPr') if ppr is not None else None
    if rpr is not None:
        r.append(etree.fromstring(etree.tostring(rpr)))
    t = etree.SubElement(r, W + 't'); t.text = tag


def common(P):
    sub_para(P[4], r'Nr\.\s*(LĪGUMA NUMURS)?\s*$', 'Nr. {v_nr}')
    sub_para(P[7], r'_+\.gada _+\._+ līguma Nr\._+ ar _+', '{l_datums_gen} līguma Nr.{l_nr} ar {l_ar}')
    sub_para(P[9], r'Rīga, 20_+\.gada _+\._+', '{vieta}, {v_datums}')
    sub_para(P[11], r'_+\.novada pārvaldes _+\.nodaļas jaunsargu instruktora _+ personā', '{i_parvalde}.novada pārvaldes {i_nodala}.nodaļas jaunsargu instruktora {i_vards_gen} personā')


def pk(P, name_i, first_digit_i, tag_name, pre):
    put(P[name_i], tag_name)
    for k in range(6):
        put(P[first_digit_i + k], '{%s_pk%d}' % (pre, k + 1))
    for k in range(5):
        put(P[first_digit_i + 7 + k], '{%s_pk%d}' % (pre, k + 7))


def jaunietis(P):
    common(P)
    pk(P, 14, 16, '{j_statuss_vards}', 'j')
    sub_para(P[32], r'_+\.gada _+\._+ līguma Nr\._+ par _+', '{l_datums_gen} līguma Nr.{l_nr} par {l_par}')
    for i, tag in [(55, '{j_vards_pk}'), (61, '{j_adrese_dekl}'), (67, '{j_adrese_fakt}'), (71, '{i_amats}'), (77, '{i_vards}')]:
        put(P[i], tag)
    sub_para(P[83], r'_+', '{i_talrunis}'); sub_para(P[85], r'_+', '{j_talrunis}')
    sub_para(P[86], r'_+', '{i_epasts}'); sub_para(P[88], r'_+', '{j_epasts}')
    sub_para(P[95], r'_+\.\s*gada\s*_+\.\s*_+', '{i_paraksta_datums}')


def parstavis(P):
    common(P)
    pk(P, 14, 16, '{j_vards}', 'j')
    pk(P, 33, 35, '{p_statuss_vards}', 'p')
    sub_para(P[51], r'_+\.gada _+\._+ līguma Nr\._+ par _+', '{l_datums_gen} līguma Nr.{l_nr} par {l_par}')
    for i, tag in [(74, '{p_vards_pk}'), (80, '{p_adrese_dekl}'), (86, '{p_adrese_fakt}'), (90, '{i_amats}'), (96, '{i_vards}')]:
        put(P[i], tag)
    sub_para(P[92], r'_+', '{p_talrunis}'); sub_para(P[95], r'_+', '{p_epasts}')
    sub_para(P[102], r'_+', '{i_talrunis}'); sub_para(P[104], r'_+', '{j_talrunis}')
    sub_para(P[105], r'_+', '{i_epasts}'); sub_para(P[107], r'_+', '{j_epasts}')
    sub_para(P[114], r'_+\.\s*gada\s*_+\.\s*_+', '{i_paraksta_datums}')


def make(src, dst, fn):
    zin = zipfile.ZipFile(src)
    x = etree.fromstring(zin.read('word/document.xml'))
    fn(list(x.iter(W + 'p')))
    data = etree.tostring(x, xml_declaration=True, encoding='UTF-8', standalone=True)
    with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zout:
        for it in zin.infolist():
            zout.writestr(it, data if it.filename == 'word/document.xml' else zin.read(it.filename))
    print('izveidots', dst)


if __name__ == '__main__':
    make(sys.argv[1], f'{sys.argv[3]}/vendor/templates/vienosanas-jaunietis.docx', jaunietis)
    make(sys.argv[2], f'{sys.argv[3]}/vendor/templates/vienosanas-parstavis.docx', parstavis)
