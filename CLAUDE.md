# Kavra Study

Üniversite öğrencisinin kendi yapay zekâsına MCP sunucusu olarak bağlanan, dersi dönem boyu takip eden bir çalışma hafızası. "Kavra Study" çalışma adı, kesin ad değil.

## Önce oku

- `docs/product.md`: ürünün tek kaynağı. Bir ürün kararı değişirse önce burası güncellenir.
- `docs/tool-contract.md`: modele sunulan araçlar ve her yanıtın yapısı.
- `docs/data-schema.md` ve `schemas/`: Map, Log, Profile ve hesap kuralları.
- `docs/hosting-decision.md`: altyapı önerisi (onaylanana kadar öneri).

Çelişki olursa `docs/product.md` geçerlidir.

## Çalıştırma

- Kurulum: `npm install`
- Şemaları ve örnekleri kontrol: `npm run check:schemas`
- Sunucuyu derle, tip kontrolü yap ve testleri çalıştır: `npm run build`, `npm run typecheck`, `npm test`
- Kod iki pakette: `packages/core` (kurallar ve MCP araçları) ve `packages/local` (yerel kabuk, veriyi dosyalara yazar). Barındırılan kabuk Aşama 4'te `packages/hosted` olarak gelecek.
- Yerel paketin komutları (dışa aktarma, içe aktarma, silme) `packages/local/README.md` içinde.
- Tanıtım sitesi (`site/`): `npm run site:dev` ile derlenir ve http://localhost:8788 adresinde açılır. Ürün adı, adresler ve iletişim e-postası tek yerde: `site/config.json`.

## Kurallar

- main canlı sürümdür. Doğrudan yazılmaz, her değişiklik PR ile girer. Henüz dev dalı yok; test ortamı kurulunca eklenir.
- Repo herkese açık ve açık kaynak (MIT). Repoya gizli bilgi, müşteri verisi ya da iç not koyma.
- `.env` commit'lenmez. Gerekli değişkenler `.env.example` dosyasında olacak.
- Yeni özellikler ayrı bir dalda geliştirilir, testle birlikte PR olarak gelir.
- Öğrencinin malzemesi (kitap, slayt, not, ödev metni) sunucuya gelmez ve hiçbir kayda yazılmaz. Sadece yeri tutulur ("Chapter 5, Exercise 12"). Şemaya yeni bir metin alanı eklerken buna dikkat et.
- Şema değişikliği `schema_version`'ı artırır ve ileri yönlü bir geçiş ister. Değişiklik `schemas/`, `examples/` ve `docs/data-schema.md` dosyalarında birlikte yapılır.
- İlerleme, durum ve zamanlama saklanmaz, her seferinde Log'dan hesaplanır.

## Dil

- Ürünün öğrenciye görünen her metni, komutlar, araç adları, alan adları ve modele giden talimatlar İngilizce ve basit.
- Belgeler Türkçe, konuşur gibi yazılır: her cümle bir meslektaşa sesli söylenebilecek bir cümle olmalı.
- README İngilizce, çünkü açık kaynak olunca dışarıdan okunacak.

## Teknik temel

- TypeScript, resmî MCP TypeScript SDK (v2.5.0), aralıklı tekrar için `ts-fsrs`.
- Tek çekirdek, iki kabuk: barındırılan sunucu veritabanına, yerel paket dosyalara yazar. Çekirdek depolamayı bir arayüz üzerinden kullanır.
- Öncelik sırası: araç sözleşmesi ve şema → prototip ve test düzeneği → çekirdek ve yerel kabuk → giriş ve barındırma → sayfalar ve ölçüm.
