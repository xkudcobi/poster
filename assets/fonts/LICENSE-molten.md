# assets/fonts — molten poster aracının mono yazı tipleri

Altısı da **özgür lisanslı**, Google Fonts'tan alındı ve projeden sunuluyor.
Dosyalar `tools/get-moltenfonts.py` ile indirilir; `css/moltenfonts.css` de
o betiğin ürünüdür.

**Ağırlıklar rastgele değil.** Space Mono ve Courier Prime yalnız 400/700
taşıyor; Google'dan 600 istemek 404 veriyor ve tarayıcı sessizce başka bir
ağırlık sentezliyor. Her satır o yüzün gerçekten taşıdığı bir ağırlığı
adlandırıyor ve aynı sayı tuval çiziminde, SVG özniteliğinde ve yüz
isteğinde birden kullanılıyor.

Yüzler kendi ad alanında ('… Molten'): POSTER'ın tipografi aracı bu adları
kendi adıyla tanıtabiliyor, aynı ada ileride başka bir ağırlık eklenirse
posterin küçük metni sessizce kayardı.

| Yüz | Tasarım | Lisans | Metin |
|---|---|---|---|
| Courier Prime | Alan Dague-Greene, Quote-Unquote Apps | SIL OFL 1.1 | `licenses/courier-prime-OFL.txt` |
| Fira Code | Nikita Prokopov, Mozilla | SIL OFL 1.1 | `licenses/fira-code-OFL.txt` |
| IBM Plex Mono | Mike Abbink, Bold Monday, IBM | SIL OFL 1.1 | `licenses/ibm-plex-mono-OFL.txt` |
| JetBrains Mono | Philipp Nurullin, Konstantin Bulenkov, JetBrains | SIL OFL 1.1 | `licenses/jetbrains-mono-OFL.txt` |
| Roboto Mono | Christian Robertson | SIL OFL 1.1 | `licenses/roboto-mono-OFL.txt` |
| Space Mono | Colophon Foundry | SIL OFL 1.1 | `licenses/space-mono-OFL.txt` |

Lisans metinleri olduğu gibi `licenses/` altında duruyor — OFL dağıtırken
metnin birlikte taşınmasını istiyor. Yalnız `latin` ve `latin-ext` alt kümeleri alındı.
