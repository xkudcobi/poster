# POSTER

Katmanlı, özgür bir yaratıcı görsel editörü — tarayıcıda çalışır, hiçbir şey sunucuya
gitmez. Derleme adımı yok: düz HTML, CSS ve JavaScript.

**Canlı:** https://xkudcobi.github.io/poster/

## Araçlar

Ana sayfada araç seçilir; her araç kendi ekranını açar.

**Belge araçları** — Poster düzeni · Tipografi · Split Type · Mürekkep stüdyosu ·
Görsel (arka plan kaldırma, içeriğe duyarlı ölçekleme, kırpma) · Şekil · Kalem ·
Hareket (kusursuz döngü, WebM) · Şablonlar · Dışa aktar (PNG, JPG, SVG, video,
GIF, ZIP, proje dosyası) · Tuval modu (hepsi tek ekranda)

**Kendi çalışma alanı olan araçlar**

| Araç | Ne yapar | Çıktı |
|---|---|---|
| **Taş işi** | Boncuk ve düğmeyle yazı — gerçek taş fotoğraflarıyla | PNG · katman |
| **Kes çıkar** | Fotoğraf + renkli panel, şekilleri iki taraftan kes | PNG · katman |
| **Çerçeve** | 25 çizgi işi çerçeve, fotoğrafa ya da videoya | PNG · WebM · katman |
| **Mozaik** | Yazıyı ya da logoyu karo karo döşe — 6 karo, 6 bordür, 12 palet | PNG 1×–8× · SVG · katman |
| **Hale** | Yazıyı erit; üstünde gezindiğin yer akar, çevresi ısıl hale | PNG · WebM · GIF · katman |
| **Eriyik** | Kendi sıvı yazı tipini düğüm düğüm yoğur | SVG · PNG · **OTF** · katman |
| **Sıvı poster** | Eriyik harflerle akan, yankılanan başlıklar | PNG · SVG · katman |
| **Kinetik** | Sözcükleri üst üste ger — 12 hareket şablonu, stroboskop, büküm | PNG 1×–3× · SVG · WebM · katman |
| **ASCII stüdyo** | Görseli, GIF'i ya da videoyu karakterlere çevir — 45 biçem, 23 karakter kümesi, 82 hazır görünüm, 19 tarama algoritması, **9 sahnelik canlı katman** | PNG · JPG · GIF · MP4 · WebM · düz metin · katman |
| **Karakter dalgası** | Görseli ya da videoyu hücre hücre ölç; karaktere, noktaya, tuğlaya, izometrik küpe çevir | PNG 1×–3× · düz metin · WebM · katman |

Hepsi tarayıcıda çalışıyor: video paketleyicisi, GIF yazıcısı, OTF yazıcısı ve
ASCII motoru dahil hiçbir şey dış kütüphaneye ya da sunucuya bağlı değil.

## Yerelde çalıştırmak

Dosyaya çift tıklayarak **açılmaz**: `file://` altında tarayıcı yerel görsellerin
pikselini okumayı engelliyor ve piksel okuyan her şey (mürekkep, taş işi, mozaik,
indirme) bozuluyor. Küçük bir sunucu yeter:

```sh
python -m http.server 8080
# sonra http://localhost:8080
```

## Yazı tipleri

`assets/fonts/` içindeki yüzlerin tamamı özgür lisanslı: 33 aile SIL OFL 1.1,
Yellowtail Apache-2.0. Lisanslar dosyalarla birlikte taşınmak zorunda —
metinler `assets/fonts/licenses/`, özetler `assets/fonts/LICENSE.md` ve araç
başına `LICENSE-tessera.md` · `LICENSE-halo.md` · `LICENSE-molten.md` ·
`LICENSE-kinetik.md`.

© Kudret Coşkun
