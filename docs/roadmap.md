# Yol haritası

Son güncelleme: 20 Aralık 2026.

Bu belge ilk sürümün yayınına kadar yapılacak işleri sırasıyla anlatır. Ürün kararları [product.md](product.md) belgesinde, burada sadece ne zaman ve hangi sırayla yapılacakları var. Bir aşama bitince burada işaretlenir.

İş iki kolda ilerliyor ve ikisi aynı anda yürüyebilir:

- **Sunucu kolu:** MCP sunucusunun kendisi. Asıl iş ve asıl risk burada.
- **Site kolu:** `kavralabs.app` tanıtım sayfası, gizlilik politikası ve kullanım koşulları.

İki kol iki yerde birbirine bağlanıyor. Bunlar aşağıda "Kollar nerede birleşiyor" başlığında.

Tarih yazmadık, çünkü işi kimin yapacağı ve bütçe henüz belli değil ([product.md](product.md), bölüm 20). Her aşamanın sonunda "Ne zaman bitmiş sayılır" diye bir ölçüt var. Bir aşama bu ölçüte ulaşmadan sonrakine geçmiyoruz.

## Şu an neredeyiz

Bitenler:

- Ürün kararları, araç sözleşmesi ve veri şeması yazıldı. Şemalar JSON Schema olarak var ve örneklerle kontrol ediliyor.
- Altyapı için bir öneri hazır: her şey tek bir Cloudflare Worker'da, veri D1'de, Avrupa'da. Onay bekliyor.
- Alan adı belli: `kavralabs.app`. Sunucunun adresi `https://mcp.kavralabs.app/mcp` olacak, bu adres henüz açık değil.
- Tanıtım sayfası, gizlilik politikası ve kullanım koşulları yayında.
- Prototip sunucu ana sürüme girdi (20 Aralık) ve Claude Desktop'a yerel olarak bağlı. Beş araç, dört mod ve dosyalara yazan yerel depolama çalışıyor.
- Prototip iki kez gerçek derslerle denendi: ekonometri ve Game Theory. Bulgular aşağıda, ürün iki kez bunlara göre değişti.

## İlk denemeden öğrendiklerimiz

İlk deneme 10 Aralık'ta, gerçek bir yüksek lisans dersiyle (ekonometri, Stock & Watson) yapıldı. Model her soruyu kaydetti, yani sözleşmenin teknik tarafı tuttu. Sorun öğrencinin deneyimindeydi.

En önemli bulgu şu: **hafıza sadece arkada çalışınca öğrencinin deneyimi normal sohbetten farklı olmuyor.** Ölçüyoruz, kaydediyoruz, ama öğrenci bunu görmüyor. Ürünü sohbetten ayıran şeyin öğrencinin gözünün önünde olması gerekiyor.

Bu bulgudan çıkan değişiklikler:

| Gördüğümüz | Değişen |
| --- | --- |
| Model öğrenciye sormadan oturuma soktu, ne olacağını söylemedi | Oturum planla başlıyor. Model bir hoca gibi planı söylüyor, onay bekliyor, her adımda sırada ne olduğunu söylüyor. |
| Hiç görülmemiş bir haftada doğrudan soru gelmesi tahmine itti | Yeni bir hafta önce tek sayfalık bir özetle başlıyor (ana fikirler, formüller, terimler, çözümlü örnek), sonra pratik geliyor. Öğrenci gerçekte de böyle çalışıyor. |
| "Ne kadar eminsin" her soruda geldi ve yordu | Sadece daha önce doğru yapılan bir konu yeniden sorulunca soruluyor. |
| Sınama modunda doğru cevabı sona kadar görmemek rahatsız etti | Doğru cevap her modda, her sorudan hemen sonra geliyor. |
| Zorluk öğrenciye göre değişmiyordu | Sorular uyarlanıyor: yanlışta bir kademe kolay, ipucusuz doğruda bir kademe zor. |
| Hafıza görünmüyordu | Plan geçen seferki hataları anıyor. Eski bir hatanın yapıldığı konu yeniden sorulunca model o hatanın düzelip düzelmediğini söylüyor. |
| İlerleme 3. haftadaki öğrenciyi 8. haftanın konusundan sorumlu tutuyordu | İlerleme dönemin haftasına göre okunuyor. Gelmemiş haftalar eksik sayılmıyor, geride kalan ve hiç çalışılmamış haftalar öne çıkıyor. |
| Syllabus'ta tarih yoktu, sistem haftayı tahmin etti | Dönemin başladığı gün ve sınav tarihleri dosyalarda yoksa model bir kez soruyor. |
| Solid, dört ay boyunca hiç tekrar edilmeyen konuyu da Solid sayıyordu | Solid artık sınav gününe göre hesaplanıyor: konu sıradaki sınavda büyük ihtimalle hatırlanacak mı. |
| Ders eklenirken kitaptaki alıştırmalar kaydedilmedi, bütün soruları model yazdı | Ders ekleme talimatı alıştırmaları açıkça istiyor. Hâlâ gerçek bir kitapla doğrulanması gerekiyor. |

Bu değişikliklerin hepsi prototipte var.

## İkinci denemeden öğrendiklerimiz

İkinci deneme Game Theory dersiyle, bir quiz'e hazırlanırken yapıldı. Özet sayfası yetersiz kaldı: öğrenci onunla çalışamıyordu ve "bunu neden kullanayım" diyebilirdi.

| Gördüğümüz | Değişen |
| --- | --- |
| İki hafta istendi, biri oturumdan düştü | Adı geçen haftaların bütün konuları oturuma giriyor. Sığmayan olursa plan bunu söylüyor. |
| Tek sayfalık özet çalışmaya yetmiyordu | Yerine çalışma sayfası geldi: konuların mantığı, her konuda nasıl düşünüleceği, çözülmüş örnek, sınavda yazılacak cümle, sık hata, cevabı gizli soru ve sonda "hangi soruda hangi yöntem" tablosu. |
| Sınav yarınken her konu aynı ağırlıkla işleniyordu | Sınava üç gün ya da daha az kala önce kısa bir kontrol, sonra sadece zayıf konular, sonda dört soruluk deneme quiz'i var. |
| Eski sınavlar çoğu zaman elde yok | İstenmiyor. Varsa kullanılıyor, yoksa sorular ödevlere, notlara ve kitaba dayanıyor. |

Düzeltmelerden sonra akış, dersin bir kopyasında gerçek modelle iki öğrenci için baştan sona denendi. Öğrencilerin cevaplarının çoğunu da model yazdı. Yeni akışı gerçek bir sınava hazırlanırken henüz kullanan olmadı.

## İlk sürümde neler var

İlk tasarımda ilk sürüm sadece `study` ve `solve`'dan oluşuyordu, sayfalar da en sona kalmıştı. Denemeden sonra bu değişti, çünkü ürünü sohbetten ayıran şey tam olarak bunlar:

- **Dört mod:** `study`, `learn`, `challenge`, `solve`. `learn` ve `challenge` ilk sürüme alındı. İkisi de aynı döngünün ayarları olduğu için ek yük küçük.
- **Hoca gibi yürüyen oturum:** plan ve onay, her adımda sıradakini söyleme, oturum sonunda tek bir somut öneri.
- **Çalışma sayfası:** yeni haftada ve `learn`'de, öğrencinin kendi kaynağından.
- **Sınav öncesi akış:** kısa kontrol, zayıf konular, deneme quiz'i.
- **İlerleme sayfası:** dönemin haftasına göre, tek ekranda, görsel.
- **Görünür hafıza:** geçen seferki hatalar, uyarlanan zorluk, sınav gününe göre Solid.
- **Dönem takvimi:** hafta ve sınav tarihleri, dosyada yoksa öğrenciye sorularak.
- **Yerel paket ve barındırılan sürüm:** ikisi de aynı çekirdekle.

## Sunucu kolu

### Aşama 1: Prototip ve test düzeneği

**Amaç:** Asıl kodu yazmadan önce en büyük riski görmek. Model araçların söylediği adımları izliyor mu, sonucu kaydediyor mu, doğru puan veriyor mu?

Yapılacaklar:

1. ~~**Repoyu koda hazırlamak.**~~ Bitti. TypeScript, Vitest, CI. Klasör düzeni `packages/core` ve `packages/local`. `packages/hosted` Aşama 4'te eklenecek.
2. ~~**Prototip sunucu.**~~ Bitti ve beklenenden ileri gitti. Prototip bütün ürün kurallarıyla yazıldı, Aşama 2'nin büyük kısmı da onunla birlikte bitti.
3. **Ders malzemesi.** Elle denemeler gerçek derslerle yapılıyor. Malzeme repoya girmiyor, sadece öğrencinin Claude projesinde duruyor. Otomatik test düzeneği için yine cevap anahtarı olan açık bir kitap gerekiyor (OpenStax gibi), çünkü puan doğruluğunu ölçmenin başka yolu yok.
4. **Elle deneme.** İki deneme yapıldı (yukarıda). Sıradaki deneme yeni sınav akışı ve ilerleme sayfası için, Claude Desktop'ta gerçek bir sınava hazırlanırken.
5. **Otomatik test düzeneği.** Bir program modeli API üzerinden çalıştırır, öğrenciyi de ikinci bir model oynar. Öğrenci modeline bazen doğru, bazen yanlış, bazen "bilmiyorum" diye cevap vermesi, bazen konuyu değiştirmesi söylenir. Her konuşmanın sonunda dört sayı çıkar:
   - **Kayıt oranı:** Sorulan soruların yüzde kaçı `next_step` ile bildirildi.
   - **Kural uyumu:** fazla ipucu vermek, gereksiz yere eminlik sormak, planı atlayıp doğrudan soruya geçmek gibi ihlaller.
   - **Puan doğruluğu:** Modelin verdiği sonucun cevap anahtarıyla uyuşma oranı.
   - **Kaynak doğruluğu:** Sorunun altında yazan sayfa gerçekten doğru mu.
6. **Talimatları iyileştirmek.** Sayılar kötüyse sözleşmenin yapısını değil, talimat metinlerini değiştirip testi yeniden çalıştırmak.

Bu aşamada cevabını aradığımız başka sorular da var:

- Model kitaptan ders haritasını ne kadar doğru çıkarıyor? Konu sayısı, sayfa aralıkları ve özellikle alıştırma yerleri doğru mu? İlk denemede alıştırmalar hiç kaydedilmedi.
- Model çalışma sayfasını gerçekten öğrencinin kaynağından mı yazıyor, yoksa genel bilgisinden mi?
- Bir oturum kaç araç çağrısı ve ne kadar bağlam harcıyor? Ücretsiz Claude kullanıcısının mesaj sınırına takılır mı?

**Ne zaman bitmiş sayılır:** Test düzeneği en az 30 konuşmayı otomatik çalıştırıp dört sayıyı raporluyor. Kayıt oranı yüzde 95'in, puan doğruluğu yüzde 90'ın üstünde. Bu iki eşik bir öneri, onaylanırsa kesinleşir. Eşiklere ulaşılamıyorsa bu aşamada durup sözleşmeyi yeniden konuşuyoruz.

**Maliyet:** Test düzeneği modeli API üzerinden çalıştırdığı için para harcar. Başlamadan önce tahmini tutar için onay alınacak.

### Aşama 2: Çekirdek ve yerel paket

**Amaç:** Prototipte işe yaradığını gördüğümüz sözleşmeyi, ürünün bütün kurallarıyla gerçek koda dökmek.

Prototip bu aşamanın çoğunu zaten yapıyor:

- ~~Depolama arayüzü~~, ~~ders haritasının doğrulanması ve güncellenmesi~~, ~~sadece eklenen Log~~.
- ~~Hesaplamalar~~: aralıklı tekrar, dört konu durumu, sınav gününe göre Solid, eminlik kuralı, uyarlanan zorluk.
- ~~Oturum motoru~~: dört mod, plan adımı, çalışma sayfası adımı, sınav öncesi akış, tek açık adım, 6 saatte zaman aşımı, oturum sonu önerisi.
- ~~Soru seçimi~~: vadesi gelen tekrarlar, içinde olunan hafta, geride kalan haftalar.
- ~~Dönem takvimi~~: haftanın ve sınavların bulunması, eksik tarihlerin sorulması.
- ~~Verileri dosyalara yazan yerel depolama~~.

Sonradan eklenenler, bunlar da bitti:

- ~~Şema sürümleri ve ileri yönlü geçiş düzeni.~~
- ~~Dışa ve içe aktarma~~, `export.schema.json` biçiminde.
- ~~Her araç için çıktı şeması.~~
- ~~Yerel paket için komut satırı~~: dışa aktarma, içe aktarma, bütün veriyi silme.
- ~~Yerel paket bilgisayarın saat dilimini kullanıyor.~~ Türkiye'de gece yarısından sonra çözülen soru artık doğru güne yazılıyor.

Kalan:

- **npm'e yayın.** Paket `npx` ile çalışacak şekilde hazır, ama yayın Aşama 6'da.
- **Bir hafta boyunca gerçek kullanım.** Bitiş ölçütündeki deneme.

**Ne zaman bitmiş sayılır:** Hesaplamaların hepsi birim testlerle kapsanmış. Test düzeneği bu çekirdekle çalışıyor ve sayılar Aşama 1'deki eşiklerin altına düşmüyor. Yerel paket temiz bir bilgisayara kurulup Claude Desktop'ta bir hafta boyunca kullanılabiliyor.

### Aşama 3: Sayfalar

Bu aşama eskiden barındırmadan sonraydı. Öne aldık, çünkü denemede ürünü sohbetten ayıran şeyin sayfalar olduğunu gördük.

**Amaç:** İlerleme sayfasının ve oturum özetinin her seferinde aynı, düzgün görünmesi.

Şu an bu sayfaları model kendisi HTML olarak yazıyor. Bölümleri ve renkleri talimatta sabitledik, ama tasarım her seferinde biraz değişebiliyor. Bu aşamada sayfayı sunucu çizer:

- **MCP Apps ile sohbetin içinde sayfa.** Sunucu sayfanın şablonunu kendisi verir, model sadece veriyi doldurur. Claude bunu destekliyor. Desteklemeyen istemcide bugünkü yol devam eder: model sayfayı kendisi yazar.
- **İlerleme sayfası:** her hafta için renkli bir çubuk, gelmemiş haftalar soluk, dikkat isteyen en fazla beş konu, sınava kalan gün.
- **Oturum özeti:** doğru, kısmen ve yanlış sayıları, tekrar gelecek konular, sıradaki adım.
- **Çalışma sayfası** model tarafından yazılmaya devam eder, çünkü içeriği öğrencinin kendi kaynağından geliyor ve sunucu o içeriği görmüyor.

Durum: ilerleme sayfası yazıldı ve oturum özeti de aynı sayfaya bağlandı ("Today" kartı). Sayfa tarayıcıda açık ve koyu temada, dar ekranda denendi. Claude Desktop'ta henüz görülmedi.

**Ne zaman bitmiş sayılır:** Claude Desktop'ta `progress` yazınca sohbetin içinde hep aynı görünen ilerleme sayfası açılıyor.

### Aşama 4: Giriş, barındırma ve ölçüm

**Amaç:** Öğrencinin hiçbir şey kurmadan, bir adres ekleyip Google ile giriş yaparak başlayabilmesi. Başarı ölçüsünü ilk günden toplamak.

Bu aşama [hosting-decision.md](hosting-decision.md) belgesindeki önerinin onaylanmasına bağlı.

Yapılacaklar:

- **Worker.** `createMcpHandler` ile MCP sunucusu ve `workers-oauth-provider` ile giriş katmanı aynı Worker'da. CIMD ve DCR ikisi de açık.
- **Google ile giriş.** Cloudflare'in Google örneğinden başlayıp üretime uygun hale getirmek. Google Cloud projesi Kavra Labs adına açılır. Şifre, doğrulama kodu ve koşulları kabul etme adımlarını hesabın sahibi yapar.
- **D1 depolaması.** Çekirdeğin depolama arayüzünü D1 ile uygulamak. Veritabanı `jurisdiction: "eu"` ile kurulur. Tablolar için geçiş dosyaları.
- **Hesap sayfası.** Verileri dışa aktarma ve hesabı silme.
- **Test ortamı.** Canlıdan ayrı bir Worker ve veritabanı. Bu kurulunca repoya `dev` dalı eklenir.
- **Bakım.** İçerik yazmayan hata kaydı, kötüye kullanıma karşı istek sınırı, D1 yedeklerinin nasıl geri yükleneceğinin bir kez denenmesi.
- **Olay kaydı ve geri dönme ölçümü.** Kurulum tamamlandı, oturum başladı, soru kaydedildi gibi olaylar, içerik olmadan. "Kurulumu tamamlayan öğrenci ikinci hafta geri geliyor mu" sorusunu cevaplayan tek bir sorgu.
- **İstemcilerde deneme.** Claude web, masaüstü ve telefon. Erişebildiğimiz ölçüde ChatGPT ve Gemini.

Ayrı ayrı onay isteyenler: DNS'e kayıt eklemek, Worker'ı alan adına bağlamak, Cloudflare hesabında herhangi bir ayar değiştirmek.

**Ne zaman bitmiş sayılır:** Google'da test modundaki bir kullanıcı `https://mcp.kavralabs.app/mcp` adresini ücretsiz Claude'a ekleyip giriş yapıyor, bir ders kuruyor ve ertesi gün telefondan kaldığı yerden devam ediyor. Hesabını silince bütün verisi gidiyor. Geri dönme oranı tek bir sorguyla görülebiliyor.

### Aşama 5: Kapalı deneme

**Amaç:** Gerçek öğrencilerle, gerçek bir dönemde ürünün işe yarayıp yaramadığını görmek.

- Google test modunda en fazla 100 kullanıcı olabiliyor. Deneme için yeter.
- Hangi ders ve hangi öğrencilerle deneneceğine proje sahibi karar verecek.
- Öğrencilerle haftalık kısa görüşmeler. Olay kaydından geri dönme oranı.
- Test düzeneğindeki sayıları gerçek konuşmalarla karşılaştırmak. Gerçek konuşmayı okuyamayız, ama Log'daki `expired` oranı kayıt oranı hakkında fikir verir.

**Ne zaman bitmiş sayılır:** En az iki haftalık kullanım verisi var ve yayına çıkma kararı veriliyor.

### Aşama 6: Yayın

- Google uygulamasını test modundan çıkarıp yayına almak. Bunun için marka doğrulaması gerekiyor (aşağıda).
- Gizlilik politikası ve kullanım koşullarının son hali, hukuki kontrolden geçmiş olarak.
- Reponun açık kaynak yapılması. Öncesinde bütün geçmişte gizli bilgi ya da iç not kalmadığı kontrol edilir.
- README'nin dışarıdan gelen geliştiriciye göre yeniden yazılması.
- Yerel paketin npm'e yayınlanması.
- Tanıtım sayfasındaki "Coming soon" yerine gerçek kurulum adımları.

### İlk sürümden sonra

- Sınavdan sonra "neler çıktı" notunu saklamak. Şema değişikliği gerektiriyor.
- Çalışma sayfasının da sunucunun şablonuyla gösterilmesi. Bunun için modelin içeriği sunucuya göndermesi gerekir, bu da "öğrencinin malzemesi sunucuya gelmez" kuralıyla çelişiyor. Önce bu kuralın nasıl korunacağını konuşmak lazım.
- Para kararı, üç aylık kullanım verisine bakılarak.
- Ücretsiz planlarda MCP desteği genişlerse yeni istemciler.

## Site kolu

Tanıtım sayfası, gizlilik politikası ve koşullar `kavralabs.app` adresinde yayında. İletişim adresi `destek@kavralabs.com`, yaş sınırı ve geçerli hukuk da metinlerde yazıyor. Kalanlar:

1. **Sayfanın metnini güncellemek.** Çalışma sayfasını ve sınav öncesi akışı anlatmalı.
2. **Search Console'da alan adını doğrulamak.** Google marka doğrulaması bunu istiyor. Alan adında henüz bir doğrulama kaydı görünmüyor.
3. **Google Tag Manager ve küçük çerez kutusu.** PR açık, birleştirilmeyi bekliyor.
4. **İsteğe bağlı:** bekleme listesi. E-posta toplamak demek, yani gizlilik politikası da değişmeli. Onay gerektiriyor.

Tanıtım sayfası denemeden çıkan farkı anlatmalı: plan yapan, çalışma sayfası çıkaran, sınava hazırlayan, hatanı hatırlayan bir çalışma arkadaşı. Sayfanın metni ilk sürümün özelliklerine göre güncellenmeli.

Gizlilik politikası sunucu kolundaki kararlara göre güncellenir. Altyapı onaylandığında verinin nerede durduğu, Aşama 4'te de olay kaydında neyin tutulduğu kesinleşir.

## Kollar nerede birleşiyor

- **Google marka doğrulaması.** Giriş ekranında adımızın ve logomuzun görünmesi için yayında bir ana sayfa, gizlilik politikası ve doğrulanmış bir alan adı gerekiyor. İlk ikisi hazır, alan adı doğrulaması sunucu kolunun Aşama 6'sından önce bitmeli. İnceleme 2–3 iş günü sürebiliyor, bu yüzden erken başlamak iyi olur.
- **Kurulum bölümü.** Tanıtım sayfasındaki kurulum anlatımı Aşama 4 bitince gerçek adımlarla değişir.

## Bekleyen kararlar

Hangi aşamayı beklettiklerine göre sırayla:

| Karar | Neyi bekletiyor |
| --- | --- |
| Test düzeneğinin API bütçesi | Aşama 1, otomatik testler |
| Kayıt oranı ve puan doğruluğu eşikleri | Aşama 1'in bitişi |
| Altyapı önerisinin onayı | Aşama 4 |
| Prototipin hangi ders ve öğrencilerle deneneceği | Aşama 5 |
| İşi kimin yapacağı ve bütçe | Tarih verebilmemiz |
| Ürünün adı ve markası | Aşama 6. Sunucunun adresi ad değişse de aynı kalır. |

## Sıradaki işler

1. Ürünü gerçek bir quiz'e hazırlanırken kullanmak. Özellikle bakılacaklar: kontrol soruları yerinde mi, deneme quiz'i sınava benziyor mu, çalışma sayfasındaki şekiller düzgün mü, ilerleme sayfası Claude Desktop'ta görünüyor mu.
2. Denemede çıkanlara göre talimat metinlerini düzeltmek.
3. Altyapı önerisi onaylanınca barındırılan sürüme başlamak. Başka öğrencilerin kullanabilmesi buna bağlı.

Otomatik test düzeneği API bütçesi onaylanınca başlar.
