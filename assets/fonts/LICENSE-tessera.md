# assets/fonts — mozaik aracının yazı tipleri

Altısı da **özgür lisanslı**, Google Fonts'tan alındı ve projeden sunuluyor.
Dosyalar `tools/get-tesserafonts.py` ile indirilir; `css/tesserafonts.css` de
o betiğin ürünüdür. Yüzler mozaiğin çıktısını birebir belirliyor, o yüzden
ağırlıklar özgün kaynaktaki `@import` ile aynı tutuldu.

| Yüz | Tasarım | Lisans | Metin |
|---|---|---|---|
| Cinzel | Natanael Gama | SIL OFL 1.1 | `licenses/cinzel-OFL.txt` |
| Montserrat | Julieta Ulanovsky, Sol Matas, Juan Pablo del Peral, Jacques Le Bailly | SIL OFL 1.1 | `licenses/montserrat-OFL.txt` |
| Outfit | Smartsheet, Rodrigo Fuenzalida | SIL OFL 1.1 | `licenses/outfit-OFL.txt` |
| Playfair Display | Claus Eggers Sørensen | SIL OFL 1.1 | `licenses/playfair-display-OFL.txt` |
| Shrikhand | Jyotish Sonowal | SIL OFL 1.1 | `licenses/shrikhand-OFL.txt` |
| Space Mono | Colophon Foundry | SIL OFL 1.1 | `licenses/space-mono-OFL.txt` |

Lisans metinleri olduğu gibi `licenses/` altında duruyor — OFL dağıtırken
metnin birlikte taşınmasını istiyor. Yalnız `latin` ve `latin-ext` alt kümeleri alındı.
