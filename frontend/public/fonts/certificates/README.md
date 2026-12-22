# Certificate fonts

Noto Sans Regular and Noto Sans Devanagari Regular, distributed under the bundled SIL Open Font License. Downloaded from the official notofonts/noto-fonts repository, hinted/ttf directories. These local fonts cover Latin, Greek, Cyrillic and Devanagari certificate text; unsupported scripts produce an explicit error instead of a damaged document. No external font requests are made during download.

Source: https://github.com/notofonts/noto-fonts
PDF API: https://pdf-lib.js.org/docs/api/classes/pdfdocument

Devanagari is shaped with Fontkit and drawn as positioned vector glyph outlines to preserve conjunct/vowel positioning. It is printable but not selectable text. Latin text remains native PDF text. No network font dependency is used.
