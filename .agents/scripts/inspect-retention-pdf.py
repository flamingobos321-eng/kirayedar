"""Render policy headers and the approval page without changing the source PDF."""
import sys
from pathlib import Path
import fitz

source = Path(sys.argv[1])
doc = fitz.open(source)
out = Path("/tmp/my-kiraydar-retention-review")
out.mkdir(exist_ok=True)
print(f"Pages: {len(doc)}")
first = doc[0]
first.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), clip=fitz.Rect(0, 0, first.rect.width, 310)).save(out / "header.png")
doc[-1].get_pixmap(matrix=fitz.Matrix(1.5, 1.5)).save(out / "approval.png")
print(f"Approval page: {out / 'approval.png'}")
print(doc[-1].get_text()[-2700:])
