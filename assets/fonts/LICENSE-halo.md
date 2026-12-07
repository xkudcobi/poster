# assets/fonts — hale aracının yazı tipleri

Altısı da **özgür lisanslı**, Google Fonts'tan alındı ve projeden sunuluyor.
Dosyalar `tools/get-halofonts.py` ile indirilir; `css/halofonts.css` de
o betiğin ürünüdür. Yüz, yazı maskesini belirliyor; maske de bütün karenin
girdisi olduğu için ağırlıklar özgün kaynaktaki `<link>` ile aynı tutuldu.

Yüzler kendi ad alanında ('… Halo'): POSTER'ın tipografi aracı beşini zaten
kendi adıyla tanıtıyor, aynı ada ileride başka bir ağırlık eklenirse halo'nun
çıktısı sessizce kayardı.

| Yüz | Tasarım | Lisans | Metin |
|---|---|---|---|
| Anton | Vernon Adams | SIL OFL 1.1 | `licenses/anton-OFL.txt` |
| Archivo Black | Omnibus-Type | SIL OFL 1.1 | `licenses/archivo-black-OFL.txt` |
| Bebas Neue | Ryoichi Tsunekawa, Dharma Type | SIL OFL 1.1 | `licenses/bebas-neue-OFL.txt` |
| Inter | Rasmus Andersson | SIL OFL 1.1 | `licenses/inter-OFL.txt` |
| League Spartan | The League of Moveable Type, Micah Rich, Tyler Finck | SIL OFL 1.1 | `licenses/league-spartan-OFL.txt` |
| Space Grotesk | Florian Karsten | SIL OFL 1.1 | `licenses/space-grotesk-OFL.txt` |

Lisans metinleri olduğu gibi `licenses/` altında duruyor — OFL dağıtırken
metnin birlikte taşınmasını istiyor. Yalnız `latin` ve `latin-ext` alt kümeleri alındı.
