"""RXN Figures: Mona Sans's figures, tabular by default, for the scalper's canvases.

The core's book and tape draw on a canvas, and a canvas has no `font-variant-numeric`: in Mona Sans a «1» is narrower than an
«8», so prices and sizes would not stand in columns. This takes the Mona Sans the site already serves (the fontsource file in
`node_modules`, Latin, the weight axis) and keeps only the figures and the signs between them, each figure mapped straight to
its `tnum` glyph — so a canvas, the ladder's DOM (Mona Sans with `tnum`) and every other figure on the page are one face.
Letters are not in it: they fall to Mona Sans next in the stack (`styles/fonts.ts`).

Mona Sans is under the SIL Open Font License 1.1 with the Reserved Font Name «Mona»: a modified version takes another name,
hence «RXN Figures»; the license goes beside the file (`styles/rxn-figures.OFL.txt`).

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python scripts/figures-font.py        # from apps/rxn; writes styles/rxn-figures.woff2
"""

from fontTools import subset
from fontTools.ttLib import TTFont

SOURCE = "node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wght-normal.woff2"
TARGET = "styles/rxn-figures.woff2"
NAME = "RXN Figures"

# The figures and what stands between them in a price, a size, a time or a percentage, in every language of the site:
# the decimal marks, the group marks (a space, a no-break space, a thin and a narrow one, an apostrophe), signs.
CHARS = "0123456789.,:;%+-−    '’/()"

font = TTFont(SOURCE)
cmap = font.getBestCmap()

# Each figure's tabular glyph, from the `tnum` feature's single substitutions.
tabular = {}
gsub = font["GSUB"].table
for record in gsub.FeatureList.FeatureRecord:
    if record.FeatureTag != "tnum":
        continue
    for index in record.Feature.LookupListIndex:
        for table in gsub.LookupList.Lookup[index].SubTable:
            mapping = getattr(table, "mapping", None) or getattr(getattr(table, "ExtSubTable", None), "mapping", None) or {}
            tabular.update(mapping)

missing = [c for c in "0123456789" if tabular.get(cmap[ord(c)]) is None]
if missing:
    raise SystemExit(f"no tabular glyph for {missing!r} in {SOURCE}")

for table in font["cmap"].tables:
    if not table.isUnicode():
        continue
    for code, glyph in list(table.cmap.items()):
        if glyph in tabular:
            table.cmap[code] = tabular[glyph]

options = subset.Options()
options.layout_features = []  # the figures are tabular already; nothing else to substitute
options.flavor = "woff2"
options.name_IDs = ["*"]
options.notdef_outline = True
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=[ord(c) for c in CHARS if ord(c) in font.getBestCmap()])
subsetter.subset(font)

# The family's own name: the Reserved Font Name stays with the original.
for record in font["name"].names:
    if record.nameID in (1, 16):
        record.string = NAME
    elif record.nameID in (4,):
        record.string = NAME
    elif record.nameID in (6,):
        record.string = NAME.replace(" ", "")
    elif record.nameID in (3,):
        record.string = f"{NAME}; derived from Mona Sans"
    elif record.nameID == 25:
        record.string = NAME.replace(" ", "")

font.flavor = "woff2"
font.save(TARGET)
print(f"{TARGET}: {len(font.getGlyphOrder())} glyphs")
