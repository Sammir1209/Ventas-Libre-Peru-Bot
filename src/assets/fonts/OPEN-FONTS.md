# Open Unicode fallback fonts for the self-profile renderer

No font is downloaded at runtime. New files extend the existing local font
stack; the original Telegram caption remains the authoritative exact name.

- Mathematical styled letters already covered by the existing bundled symbol font keep their exact glyphs; no duplicate math face is added.
- `VLP-Symbols-Extra-Regular.ttf`: renamed subset of Noto Sans Symbols 2, retaining symbols not covered by the existing faces and selected common signs.
- `NotoSansOldItalic-Regular.ttf`: original unmodified Noto open font (SIL OFL 1.1).
- `VLP-Ornament-*-Regular.ttf`: renamed, restricted cmap subsets from Noto
  Sans Javanese, Noto Serif Tibetan, Noto Sans Egyptian Hieroglyphs, Noto Sans
  Yi, Noto Sans Bamum, Noto Sans Cuneiform, Noto Sans CJK JP. These subsets
  include selected ornaments frequently found in display names, not full
  support for each writing system.
- `VLP-Emoji-Extra-Regular.ttf`: renamed Noto Color Emoji subset covering
  newer missing emoji and selected common components, with original color
  bitmap/shape tables. Existing common emoji stay on their original font
  when available.

The installed Debian font packages supplied the upstream fonts. Original
copyright, license records and license URLs remain in the fonts' name
tables. License notices are copied in the adjacent `licenses/` directory.
All modified Noto subsets carry distinct VLP family/PostScript names and
remain under SIL OFL 1.1. Upstream: https://github.com/notofonts ,
https://github.com/googlefonts/noto-emoji .

Coverage ranges in `src/modules/selfProfile/font-coverage.json` come from
the bundled font cmap tables. Unknown grapheme clusters are represented by
one ellipsis when neighboring characters can render; an entirely unsupported
name retains the explicit fallback. No external account lookup or image
fetching is added. The card is still 600 × 580 JPEG, <=120 KiB.
