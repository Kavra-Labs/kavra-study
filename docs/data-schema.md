# Veri şeması

Bu belge sunucunun tuttuğu kayıtları ve ilerlemenin bu kayıtlardan nasıl hesaplandığını anlatır. Kesin tanımlar `schemas/` klasöründeki JSON Schema dosyalarında, örnekler `examples/` klasöründe. Şemalar ile örneklerin uyumu `npm run check:schemas` ile kontrol edilir.

Yerel paket ve barındırılan sunucu aynı şemayı kullanır.

## Kayıtlar

| Kayıt | Dosya | Ne tutar |
| --- | --- | --- |
| Map | `map.schema.json` | Dersler, haftalar, konular ve kaynaktaki yerleri |
| Log | `log-entry.schema.json` | Her soru, ödev ve konu sayfası için bir satır |
| Profile | `profile.schema.json` | Anlatım tercihleri, dil ve saat dilimi |

Bunların dışında iki yardımcı kayıt var. İkisi de öğrencinin çalışma verisi sayılmaz:

| Kayıt | Dosya | Ne tutar |
| --- | --- | --- |
| Event | `event.schema.json` | Geri dönme oranını ölçmek için olay kaydı. İçerik yok. |
| Session | Şeması yok, sadece sunucunun içinde | Açık oturumun planı ve açık adım. 24 saat sonra silinir. |

Dışa aktarma için `export.schema.json` var. Map, Profile ve bütün Log tek bir dosyada durur. Öğrenci bu dosyayla verisini barındırılan sürümden yerel pakete ya da tersine taşıyabilir.

## Sürüm

Her kayıtta `schema_version` alanı var. Şu an değeri 1.

- Okuyan taraf bilmediği bir sürümü görürse okumayı reddeder, tahmin yürütmez.
- Şema değiştiğinde sürüm bir artar ve eski kayıtları yeni sürüme çeviren bir geçiş yazılır. Geçiş sadece ileri doğrudur.
- Log satırları tek tek sürüm taşır. Böylece eski ve yeni satırlar aynı dosyada bir arada durabilir.
- Geçişler `packages/core/src/data.ts` içindeki tek bir listede durur: her adım bir sürümü bir sonrakine çevirir. Okuyan taraf kaydı okurken adımları sırayla uygular. Daha yeni bir sürümle yazılmış kaydı görürse "Kavra Study'yi güncelle" diye reddeder.
- Dışa aktarma dosyası (`export.schema.json`) aynı kurala uyar. İçe aktarma sadece boş bir veri klasörüne yapılır, var olan veriyle karıştırılmaz.
- Öğrenci saat dilimini söyleyene kadar yerel paket bilgisayarın saat dilimini kullanır. Barındırılan sürümde varsayılan UTC'dir.

## Map

Öğrencinin dersleri. Bir ders şunlardan oluşur:

- **sources:** Öğrencinin yapay zekâ projesindeki dosyalar (syllabus, kitap, slaytlar, notlar, ödevler). Sadece adları ve türleri tutulur. Kitabın cevap anahtarı olup olmadığı da (`has_answer_key`) burada.
- **assessments:** Syllabus'taki sınavlar ve ödevler, hangi haftaları kapsadıkları ve tarihleri. `challenge` modunda kapsam önerirken kullanılır.
- **weeks:** Haftalar ve her haftanın konuları.

Bir konu şunları taşır:

- **locations:** Konunun anlatıldığı yerler ("Chapter 5.1, pages 112–118", "Week 4 slides, 8–14").
- **exercises:** Kitabın bu konudaki kendi soruları, yeriyle ve cevap anahtarının yeriyle. Sorunun metni yok.
- **emphasis:** Hocanın vurgusu: `normal`, `mentioned` ya da `stressed`. İsteğe bağlı kısa not.
- **archived:** Öğrenci konuyu haritadan çıkardı, ama Log'da bu konuya ait satırlar olduğu için konu silinmedi.

**Konu kimlikleri kalıcıdır.** Harita güncellendiğinde aynı konu aynı `id`'yi korur. Log satırları konuya `id` ile bağlı olduğu için, kimlik değişirse öğrencinin geçmişi kaybolur.

## Log

Her satır bir şeyin olduğunu kaydeder. Satırlar sadece eklenir, değiştirilmez.

Üç tür satır var (`kind`):

- **question:** Bir soru soruldu.
- **solve:** Bir ödev sorusu üzerinde çalışıldı.
- **page:** Bir konu sayfası gösterildi.

Her satırda şunlar bulunur: ne zaman (`at`), öğrencinin saat dilimine göre hangi gün (`local_day`), hangi ders, konu, oturum ve mod.

`question` satırında ayrıca:

| Alan | Anlamı |
| --- | --- |
| `question.origin` | `book` (kitabın kendi sorusu) ya da `generated` (modelin yazdığı) |
| `question.ref` | Kitap sorusunun yeri |
| `question.summary` | Sadece üretilen sorularda, en fazla 160 karakterlik kısa tarif. Aynı soru tekrar sorulmasın diye. |
| `question.difficulty` | 1–3 |
| `question.pretest` | `learn` modunun ön testi mi |
| `result` | `correct`, `partly`, `wrong`, `skipped`, `expired` |
| `hints_used` | Kaç ipucu verildi |
| `answer_shown` | Cevap öğrenciye gösterildi mi |
| `confidence` | `sure`, `not_sure`, `no_idea`. Sorulmadıysa alan yok. |
| `why_wrong` | Yanlışsa öğrencinin hatası, en fazla 200 karakter |

`solve` satırında sorunun yeri (`problem_ref`), seçilen yol (`answer` ya da `guide`) ve sonuç (`explained`, `solved_alone`, `solved_with_hints`, `asked_show_me`, `stopped`) bulunur. Ödev sorusunun metni hiçbir zaman kaydedilmez.

**`local_day` neden ayrı tutuluyor:** "Üç ayrı günde doğru" kuralı öğrencinin kendi gününe göre işler. Gece 23:30'da çözülen soru ile 00:30'da çözülen soru farklı günlerdir. Bunu her seferinde saat diliminden yeniden hesaplamak yerine kayıt anında yazarız. Öğrenci sonradan saat dilimini değiştirse de eski satırlar değişmez.

## Profile

| Alan | Değerler | Varsayılan |
| --- | --- | --- |
| `style` | `formulas`, `plain_words`, `examples`, `visuals` | `examples` |
| `length` | `short`, `normal`, `detailed` | `normal` |
| `push` | `gentle`, `normal`, `hard` | `normal` |
| `language` | BCP 47 dil kodu (`en`, `tr`) | Öğrencinin yazdığı dil |
| `timezone` | IANA saat dilimi (`Europe/Istanbul`) | İstemcinin bildirdiği, yoksa UTC |

Profile sadece anlatımı değiştirir. Puan, konu durumu ve Solid ölçütü Profile'dan etkilenmez. `push` başlangıç zorluğunu ve oturumun uzunluğunu değiştirir, puanlamayı değiştirmez.

## Event

Geri dönme oranını ölçmek için. Kim (`user_ref`, e-posta değil, takma kimlik), ne zaman, ne oldu (`type`), hangi modda ve hangi istemciden. Soru, cevap, ders ya da konu adı yazılmaz.

Yerel paket varsayılan olarak hiçbir olay göndermez.

## Hesaplanan değerler

İlerleme, konu durumu ve zamanlama saklanmaz. Her istendiğinde Log'dan hesaplanır. Hesap kuralları burada; kod bu kuralları uygular.

### 1. Hangi satırlar sayılır

- `skipped` ve `expired` satırlar hiçbir hesaba girmez.
- `pretest: true` satırlar konuyu New'den Learning'e taşır, başka hesaba girmez. Ön testte yanlış yapmak beklenen bir şey.
- `page` satırları sadece "konu anlatıldı" bilgisi verir, puan hesabına girmez.
- `solve` satırları: `solved_alone` doğru, `solved_with_hints` kısmen doğru sayılır. `explained` ve `asked_show_me` ilerlemeyi artırmaz ama konuyu yakında yeniden sorulacaklar arasına alır.

### 2. Her satırın notu

Her sayılan satır FSRS'in dört notundan birine çevrilir:

| Satır | FSRS notu |
| --- | --- |
| `correct`, ipucusuz, `challenge` modunda | Easy |
| `correct`, ipucusuz | Good |
| `correct` ama ipucuyla, ya da `partly` | Hard |
| `wrong` | Again |
| Cevap gösterildi (`answer_shown`, `explained`, `asked_show_me`) | Again |

`challenge` doğrularının Easy sayılması, bu moddaki cevapların ilerlemeye "yüksek ağırlıkla" girmesi demek: konu bir sonraki tekrara daha uzun aralıkla gider.

### 3. Konu düzeyinde aralıklı tekrar

Her konunun bir FSRS kartı var. Kart, konunun Log satırları sırayla `ts-fsrs` üzerinden geçirilerek hesaplanır.

Aynı konu aynı gün birkaç kez sorulabilir. FSRS'e o günün sadece ilk sayılan satırı girer. Diğerleri durumu (aşağıda) etkiler ama tekrar aralığını uzatmaz. Neden: aynı gün arka arkaya doğru yapmak kalıcı öğrenmeyi göstermez.

Karttan iki değer çıkar:

- **due:** Konunun bir sonraki tekrar günü.
- **retrievability:** Konunun bugün hatırlanma ihtimali (0–1).

Bir de **sınav günü** hesaplanır: konunun hatırlanması gereken gün. Dönem yaklaşık 14 hafta sürer, arada bir vize, sonda bir final olur. Sınav günü şöyle bulunur:

1. Konunun haftasını kapsayan, henüz gelmemiş ilk sınav (`assessments` içindeki tarihli sınavlar). Vizeden önce vize, vizeden sonra final.
2. Böyle bir sınav yoksa dönemin sonu: son haftanın sonu ya da son sınavın tarihi, hangisi sonraysa.
3. Syllabus'ta hiç tarih yoksa dersin eklendiği günden 14 hafta sonrası.

Sınav günü bugünden önce olamaz. Dönem bittiyse bugün sayılır.

Karttan sınav gününde hatırlama ihtimali de çıkar (**retrievability_at_exam**).

### 4. Konu durumu

Kurallar yukarıdan aşağıya denenir, ilk uyan geçerli olur:

1. **New:** Konuya ait sayılan hiç satır yok (ön test dahil).
2. **Solid:** Üç koşul birden:
   - Tam doğru (`correct`, ipucusuz, cevap gösterilmeden) yapılmış en az üç ayrı gün var: d1 < d2 < d3.
   - Aralar açılıyor: d2 − d1 ≥ 1 gün ve d3 − d2 > d2 − d1.
   - d3'ten sonra `wrong` ya da `partly` yok ve sınav gününde hatırlama ihtimali en az 0,80.
3. **Shaky:** Konu daha önce en az bir kez tam doğru yapıldı, ama son sayılan satır `wrong` ya da `partly`, ya da konunun tekrar günü (`due`) geçti.
4. **Learning:** Geri kalan her şey.

**Neden sınav günü:** Öğrenci için önemli olan konuyu vizede ve finalde hatırlamak, bir yıl sonra değil. FSRS'in güncel sürümünde unutma eğrisi yavaş iniyor: üç ayrı günde doğru yapılan bir konunun bugünkü hatırlama ihtimali aylarca 0,70'in üstünde kalıyor. Bu yüzden ölçüyü bugüne değil sınav gününe bağladık. Aynı konu vizeye beş hafta kala Solid olabilir, finale üç buçuk ay kala ise "biraz daha tekrar lazım" diye Learning'de kalır.

Solid bir konuda yanlış yapılırsa konu Shaky'ye düşer. Solid'e dönmek için yeniden üç ayrı gün şartı aranır, ama eski günler de sayılır: düşüşten sonraki yeni bir tam doğru d3 olabilir.

### 5. Eminlik ne zaman sorulur

`ask_question` adımında `ask_confidence` sadece konu daha önce en az bir kez tam doğru yapıldıysa true olur. Yeni ve henüz oturmamış konularda sorulmaz.

**Emin olup yanılma:** `confidence: sure` ve `result: wrong` olan satırlar ilerleme sayfasında ayrıca listelenir. Bu konular bir sonraki oturumda öne alınır.

### 6. Öğrenci geliştikçe

Konunun durumuna göre:

| Durum | Zorluk | İpucu hakkı | Açıklama uzunluğu |
| --- | --- | --- | --- |
| New, Learning | 1–2 | 2 | Profile'daki uzunluk |
| Shaky | 2 | 1 | Bir kademe kısa |
| Solid | 3 | 0 | Tek cümle |

`push: gentle` zorluğu bir kademe düşürür, `push: hard` bir kademe artırır. İpucu hakkı ve puanlama aynı kalır.

Tablodaki zorluk sadece başlangıç. Konu daha önce sorulduysa zorluk son cevaba göre ayarlanır:

| Konudaki son cevap | Sıradaki sorunun zorluğu |
| --- | --- |
| İpucusuz doğru | Bir kademe zor |
| Kısmen doğru ya da ipucuyla doğru | Aynı |
| Yanlış ya da cevap gösterildi | Bir kademe kolay |

Ayrıca oturumda hemen önceki soru başka bir konuda yanlış yapıldıysa sıradaki soru bir kademe daha kolaylaşır. Zorluk her zaman 1 ile 3 arasında kalır.

### 7. `study` oturumunda soru seçimi

Varsayılan 10 soru. Sıra:

1. Vadesi geçmiş ya da bugün olan konular (`due` ≤ bugün). Emin olup yanılınan konular önce.
2. Bu haftanın henüz sorulmamış konuları. Hocanın `stressed` dediği konular önce.
3. Eski haftalardan rastgele konular, karıştırma için.

Kurallar:

- Aynı konu arka arkaya iki kez gelmez.
- Bir konuda kitabın henüz sorulmamış bir alıştırması varsa önce o kullanılır. Bitince model yeni soru yazar.
- Yaklaşan bir sınav varsa (`assessments`), kapsadığı haftalar öne alınır. Üç gün ya da daha az kaldıysa sadece o haftalar sorulur, akış değişir ([tool-contract.md](tool-contract.md), "Sınav öncesi `study`").
- Öğrenci hafta ya da konu söylediyse kapsamdaki bütün yeni konular girer, önce erken haftalar. Soru sayısı konu sayısına göre 15'e kadar çıkar.

Bu sıranın ağırlıkları test düzeneğinde ve ilk kullanıcı verisiyle ayarlanacak.

## Depolama

### Yerel paket

Öğrencinin seçtiği bir klasörde:

```text
kavra-study/
  map.json        Map
  profile.json    Profile
  log.jsonl       Log, her satır bir JSON nesnesi, sadece sonuna eklenir
```

`log.jsonl` biçimi bilerek seçildi: satır eklemek tek bir yazma işlemi, dosya bozulsa bile önceki satırlar okunabilir kalır.

### Barındırılan sunucu

Aynı kayıtlar veritabanında tablolar halinde durur. Her tabloda kullanıcı kimliği bulunur.

| Tablo | İçerik |
| --- | --- |
| `users` | İç kimlik, Google hesabının kimliği, oluşturma tarihi |
| `courses` | Her ders bir satır, dersin Map içeriği JSON olarak |
| `log_entries` | Her Log satırı. Sık sorgulanan alanlar (kullanıcı, konu, gün, sonuç) ayrı sütunlarda, geri kalanı JSON |
| `profiles` | Profile |
| `sessions` | Açık oturumlar, 24 saat sonra silinir |
| `events` | Olay kaydı |

Hesap silindiğinde kullanıcının bütün satırları silinir. Olay kaydı ölçüm için kalır, ama `users` satırı silindiği için takma kimlik artık hiç kimseyle eşleşmez.

Tabloların kesin yapısı altyapı seçildikten sonra yazılacak ([hosting-decision.md](hosting-decision.md)).

## Yerel paketin yazma kuralları

- Aynı anda tek yazma: süreç içinde sıra, iki süreç arasında `.lock` dosyası.
- JSON dosyaları önce geçici bir dosyaya yazılır, sonra adı değiştirilir. Bir önceki hali `.bak` olarak durur.
- Klasör ve dosyaları sadece sahibi okuyabilir. `delete` yedekleri de siler.
