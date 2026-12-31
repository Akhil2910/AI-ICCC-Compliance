#!/bin/sh
# Makes docs/user-guide.pdf from docs/user-guide.md. Needs pandoc and Google Chrome.
cd "$(dirname "$0")/../../docs" || exit 1
pandoc user-guide.md -f gfm -t html5 -s --metadata title="User guide" -c ../tools/guide-pdf/style.css \
  -B ../tools/guide-pdf/top.html -V title= -o user-guide.tmp.html
"${CHROME:-google-chrome}" --headless --no-sandbox --disable-gpu --allow-file-access-from-files \
  --no-pdf-header-footer --print-to-pdf=user-guide.pdf "file://$PWD/user-guide.tmp.html"
rm user-guide.tmp.html
