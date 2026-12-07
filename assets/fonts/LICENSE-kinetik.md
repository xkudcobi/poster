# assets/fonts — kinetik aracının yazı tipleri

On ikisi de **özgür lisanslı**, Google Fonts'tan alındı ve projeden sunuluyor.
Dosyalar `tools/get-kinetikfonts.py` ile indirilir; `css/kinetikfonts.css` de
o betiğin ürünüdür.

**Yüz neden bu kadar önemli.** Motor her satırın punto'sunu `measureText` ile
ölçüp satırı kutuya yatay ölçekle sığdırıyor; yüz yedeğe düşerse yalnız glif
biçimi değil **bütün yerleşim** kayıyor. O yüzden ağırlıklar özgün `<link>` ile
birebir aynı tutuldu.

Yüzler kendi ad alanında ('… Kinetik'): altısını (Anton, Bebas Neue, Playfair
Display, Archivo Black, Monoton, Rubik Mono One) POSTER zaten kendi adıyla
tanıtıyor ve motor her satırı `900` ağırlıkla istiyor — ad alanı olmasa
çıktı sessizce başka bir ağırlığa kayardı.

13. yüz **Impact** sistem yüzü: indirilmiyor, özgün de indirmiyor.

| Yüz | Tasarım | Lisans | Metin |
|---|---|---|---|
| Anton | Vernon Adams | SIL OFL 1.1 | `licenses/anton-OFL.txt` |
| Archivo Black | Omnibus-Type | SIL OFL 1.1 | `licenses/archivo-black-OFL.txt` |
| Bebas Neue | Ryoichi Tsunekawa, Dharma Type | SIL OFL 1.1 | `licenses/bebas-neue-OFL.txt` |
| Black Ops One | James Grieshaber, Eben Sorkin | SIL OFL 1.1 | `licenses/black-ops-one-OFL.txt` |
| Bungee | David Jonathan Ross | SIL OFL 1.1 | `licenses/bungee-OFL.txt` |
| Monoton | Vernon Adams | SIL OFL 1.1 | `licenses/monoton-OFL.txt` |
| Oswald | Vernon Adams, Kalapi Gajjar, Cyreal | SIL OFL 1.1 | `licenses/oswald-OFL.txt` |
| Playfair Display | Claus Eggers Sørensen | SIL OFL 1.1 | `licenses/playfair-display-OFL.txt` |
| Righteous | Astigmatic | SIL OFL 1.1 | `licenses/righteous-OFL.txt` |
| Rubik Mono One | Hubert and Fischer, Meir Sadan | SIL OFL 1.1 | `licenses/rubik-mono-one-OFL.txt` |
| Russo One | Jovanny Lemonad | SIL OFL 1.1 | `licenses/russo-one-OFL.txt` |
| Ultra | Astigmatic | SIL OFL 1.1 | `licenses/ultra-OFL.txt` |

Lisans metinleri olduğu gibi `licenses/` altında duruyor — OFL dağıtırken
metnin birlikte taşınmasını istiyor. Yalnız `latin` ve `latin-ext` alt kümeleri alındı.
