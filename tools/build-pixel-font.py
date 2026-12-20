"""Build the original 5x7 display font. Requires fontTools."""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from pathlib import Path

# Each digit is a five-bit row, from top to bottom.
patterns = {
'0':'0e 11 13 15 19 11 0e','1':'04 0c 04 04 04 04 0e',
'2':'0e 11 01 02 04 08 1f','3':'1e 01 01 0e 01 01 1e',
'4':'02 06 0a 12 1f 02 02','5':'1f 10 10 1e 01 01 1e',
'6':'0e 10 10 1e 11 11 0e','7':'1f 01 02 04 08 08 08',
'8':'0e 11 11 0e 11 11 0e','9':'0e 11 11 0f 01 01 0e',
'A':'0e 11 11 1f 11 11 11','B':'1e 11 11 1e 11 11 1e',
'C':'0f 10 10 10 10 10 0f','D':'1e 11 11 11 11 11 1e',
'E':'1f 10 10 1e 10 10 1f','F':'1f 10 10 1e 10 10 10',
'G':'0f 10 10 17 11 11 0f','H':'11 11 11 1f 11 11 11',
'I':'0e 04 04 04 04 04 0e','J':'07 02 02 02 12 12 0c',
'K':'11 12 14 18 14 12 11','L':'10 10 10 10 10 10 1f',
'M':'11 1b 15 15 11 11 11','N':'11 19 15 13 11 11 11',
'O':'0e 11 11 11 11 11 0e','P':'1e 11 11 1e 10 10 10',
'Q':'0e 11 11 11 15 12 0d','R':'1e 11 11 1e 14 12 11',
'S':'0f 10 10 0e 01 01 1e','T':'1f 04 04 04 04 04 04',
'U':'11 11 11 11 11 11 0e','V':'11 11 11 11 11 0a 04',
'W':'11 11 11 15 15 1b 11','X':'11 11 0a 04 0a 11 11',
'Y':'11 11 0a 04 04 04 04','Z':'1f 01 02 04 08 10 1f',
'/':'01 01 02 04 08 10 10','-':'00 00 00 1f 00 00 00',
'.':'00 00 00 00 00 0c 0c',':':'00 0c 0c 00 0c 0c 00',
}
def glyph(rows):
    pen=TTGlyphPen(None)
    for row,bits in enumerate(rows):
        bits=int(bits,16)
        for col in range(5):
            if bits & (1 << (4-col)):
                x=col*100+50;y=(6-row)*100
                pen.moveTo((x,y));pen.lineTo((x,y+100))
                pen.lineTo((x+100,y+100));pen.lineTo((x+100,y));pen.closePath()
    return pen.glyph()
order=['.notdef','space']+[f'uni{ord(c):04X}' for c in patterns]
empty=TTGlyphPen(None).glyph()
glyphs={'.notdef':empty,'space':empty}
cmap={32:'space'}
for c,rows in patterns.items():
    name=f'uni{ord(c):04X}';glyphs[name]=glyph(rows.split());cmap[ord(c)]=name
    if 'A'<=c<='Z':cmap[ord(c.lower())]=name
fb=FontBuilder(1000,isTTF=True)
fb.setupGlyphOrder(order);fb.setupCharacterMap(cmap);fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({g:(350 if g=='space' else 600,0) for g in order})
fb.setupHorizontalHeader(ascent=800,descent=-200)
fb.setupNameTable({'familyName':'Depot Pixel','styleName':'Regular','uniqueFontIdentifier':'DepotPixel-1',
                   'fullName':'Depot Pixel','psName':'DepotPixel-Regular','version':'Version 1.0'})
fb.setupOS2(sTypoAscender=800,sTypoDescender=-200,usWinAscent=800,usWinDescent=200)
fb.setupPost();fb.setupMaxp()
fb.save(Path(__file__).resolve().parents[1]/'app/src/main/assets/depot-pixel.ttf')
