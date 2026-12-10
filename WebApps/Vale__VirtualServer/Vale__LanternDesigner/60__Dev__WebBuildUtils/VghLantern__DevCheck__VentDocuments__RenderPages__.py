# Renders every page of the PDFs VghLantern__DevCheck__VentDocuments__Matrix__.cjs wrote, so
# each table page can be looked at (round 2, MATRIX__FullTest__.md section 2: "every table with
# no text outside or clipped by its cell"). One PNG per page beside its PDF, at --dpi (110).
#
# It also reads the PDF back as the reader sees it (PyMuPDF's own text spans and their boxes)
# and reports any span that runs past the page's printable width, a second opinion on the
# recorder in the .cjs that does not share its arithmetic.
#
# Run: python -I -B 60__Dev__WebBuildUtils/VghLantern__DevCheck__VentDocuments__RenderPages__.py <folder> [--dpi 110] [--margin 12]
import sys
import json
from pathlib import Path

import fitz


def main(argv):
    if len(argv) < 2:
        print('usage: RenderPages.py <folder with the PDFs> [--dpi 110] [--margin 12]')
        return 2
    folder = Path(argv[1])
    dpi = int(argv[argv.index('--dpi') + 1]) if '--dpi' in argv else 110
    margin_mm = float(argv[argv.index('--margin') + 1]) if '--margin' in argv else 12.0
    pt_per_mm = 72 / 25.4
    report = []
    pngs = 0
    for pdf in sorted(folder.glob('*.pdf')):
        doc = fitz.open(pdf)
        for number, page in enumerate(doc, start=1):
            out = pdf.with_name(f'{pdf.stem}p{number:02d}.png')
            page.get_pixmap(dpi=dpi).save(out)
            pngs += 1
            width = page.rect.width
            left, right = margin_mm * pt_per_mm - 1.5, width - margin_mm * pt_per_mm + 1.5
            for block in page.get_text('dict')['blocks']:
                for line in block.get('lines', []):
                    for span in line['spans']:
                        x0, y0, x1, y1 = span['bbox']
                        if span['text'].strip() and (x0 < left or x1 > right):
                            report.append({'Pdf': pdf.name, 'Page': number, 'Text': span['text'],
                                           'FromMm': round(x0 / pt_per_mm, 1), 'ToMm': round(x1 / pt_per_mm, 1),
                                           'PageWidthMm': round(width / pt_per_mm, 1)})
        doc.close()
    (folder / 'RESULTS__RenderPages__.json').write_text(json.dumps({'Pngs': pngs, 'PastTheBody': report}, indent=2), encoding='utf-8')
    for r in report:
        print(f"PAST THE BODY  {r['Pdf']} p{r['Page']}: \"{r['Text']}\" {r['FromMm']} to {r['ToMm']} mm (page {r['PageWidthMm']} mm)")
    print(f'{pngs} page picture(s) written; {len(report)} span(s) past the page body')
    return 1 if report else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
