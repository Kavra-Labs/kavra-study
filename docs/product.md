# Ürün kararları

Bu belge Kavra Study'nin tek kaynağıdır. Bir karar değişirse önce burası güncellenir. Her kararın yanında neden öyle karar verdiğimiz yazıyor; nedeni ortadan kalkarsa karar da yeniden konuşulur.

Son güncelleme: 20 Aralık 2026.

"Kavra Study" bir çalışma adı. Ürünün kesin adı ve markası henüz belli değil.

## 1. Ne yapıyoruz

Üniversite öğrencisinin kendi yapay zekâsına bağlanan bir çalışma hafızası. Öğrenci dersin syllabus'ını bir kez tanıtır. Sonra dönem boyunca yapay zekâsıyla çalışırken bizim sunucumuz neyi bildiğini, neyi yanlış yaptığını ve neyi ne zaman tekrar etmesi gerektiğini hatırlar.

Yapay zekâ tek başına bunu yapamıyor, çünkü her sohbet sıfırdan başlıyor ve haftalar önce neyi yanlış yaptığını bilmiyor. Bizim işimiz o hafızayı tutmak ve çalışmayı öğrenme biliminin işe yarayan yöntemlerine göre düzenlemek.

**Kimin için:** Bir syllabus'ı ve ders kitabını takip eden, Claude, Gemini ya da Grok kullanan üniversite öğrencisi. Elinde kitabın PDF'i, hocanın slaytları ve kendi notları var.

**Kimin için değil:** Ödevini yapay zekâya çözdürüp geçmek isteyen, hiçbir malzemesi olmadan sıfırdan ders anlatımı bekleyen öğrenci. Lise ve merkezi sınav hazırlığı ilk sürümde yok.

**Ürün dili ve pazar:** Ürünün kendisi İngilizce, pazar global. Öğrencinin gördüğü her metin, komut ve terim İngilizce ve basit olur. İç belgeler Türkçe olabilir.

## 2. Biçim: MCP sunucusu, kendi uygulamamız yok

Ürün bir MCP sunucusu. Öğrenci onu kullandığı yapay zekâya bağlar ve oradan konuşur. Ayrı bir uygulama ya da sohbet ekranı yapmıyoruz.

**Neden:**

- Öğrenci zaten bir yapay zekâ kullanıyor ve malzemesi orada. Onu başka bir uygulamaya taşımaya çalışmak yerine onun olduğu yere gidiyoruz.
- Soruyu yazan, cevabı değerlendiren ve açıklayan model öğrencinin kendi modeli. Yapay zekâ masrafı bize binmez. Ücretsiz bir ürün ancak böyle ayakta durur.
- MCP açık bir standart. Aynı sunucu birden çok yapay zekâ uygulamasında çalışır.

**Bu kararın sınırı:** Ürün, öğrencinin yapay zekâsının uzak MCP sunucusu eklemesine izin verdiği yerde çalışır. 10 Aralık 2026'da kontrol ettiğimiz durum:

| Uygulama | Ücretsiz planda uzak sunucu |
| --- | --- |
| Claude | Ekleyebiliyor |
| ChatGPT | Ekleyemiyor |
| Grok | Büyük ihtimalle sadece paralı planda |
| Gemini | Sadece web'de, sadece ABD'de, 18 yaş üstü ve İngilizce |

Bu yüzden ilk sürümde asıl hedefimiz ücretsiz Claude kullanan öğrenci. Bu tablo hızlı değişiyor, her ay yeniden kontrol edilmeli.

## 3. Ana ürün barındırılan sunucu, kod açık kaynak

Ana ürün bizim barındırdığımız uzak sunucu. Öğrenci adresi yapay zekâsına ekler, Google ile giriş yapar ve başlar.

Kod açık kaynak (MIT). Aynı kod öğrencinin bilgisayarında yerel paket olarak da çalışır. İkisinin çekirdeği aynıdır, sadece kabukları farklıdır: barındırılan sürüm veritabanına, yerel paket bilgisayardaki dosyalara yazar.

**Neden barındırılan sürüm ana ürün:** Öğrenci bir gün bilgisayarından, ertesi gün telefonundan çalışır. Kaldığı yerden devam edebilmesi için hafızanın tek bir yerde durması gerekir. Yerel paket bunu sağlamaz. Ayrıca çoğu öğrenci bilgisayarına paket kurmaz, bir adres eklemek çok daha kolay.

**Neden açık kaynak:** Öğrencinin verisini tutan bir üründe güven önemli. Kodu herkes görebilir, isteyen kendi bilgisayarında çalıştırabilir. Kavra Labs'i "soru üretip ön yüz yazan" ürünlerden ayıran da bu olur.

**Repo şimdilik gizli.** İlk sürümün yayın günü açık kaynak yapılacak. Lisans dosyası şimdiden MIT.

> Eski tanıtım sayfasında (`Kavra Master Plan/urun-tanitimi-calisma-paketi.html`) yerel paket ana ürün, barındırılan sürüm sonraki adım olarak yazıyordu. Bu karar değişti: artık ana ürün barındırılan sunucu.

## 4. Malzeme öğrencide kalır

Kitap PDF'i, slaytlar ve notlar öğrencinin yapay zekâ projesinde kalır. Bize hiçbir dosya gelmez. Biz sadece üç küçük kayıt tutarız: Map, Log ve Profile (bölüm 6).

Kitaptaki soruları kopyalamayız, sadece yerini tutarız: "Chapter 5, Exercise 12". Model soruyu öğrencinin kitabından okur.

**Neden:**

- Ders kitapları telif altında. Onları sunucumuzda tutmak hukuki risk olur.
- Öğrencinin notları kişisel. Tutmadığımız veriyi kaybetmeyiz, sızdırmayız da.
- Dosya saklamamak altyapıyı küçük ve ücretsiz tutar.

## 5. Giriş

Giriş OAuth ile olur ve öğrenci "Sign in with Google" ile tek tıkla girer. Şifre tutmayız. Öğrenci hesabını silebilir ve bütün verisini dışa aktarabilir.

**Neden:** Uzak MCP sunucuları için standart giriş yolu OAuth. Google ile giriş öğrencinin zaten sahip olduğu bir hesap. Şifre tutmamak hem güvenlik yükünü kaldırır hem de kayıt adımını kısaltır.

**Teknik not:** MCP istemcileri sunucuya bağlanırken kendilerini ya otomatik kaydettiriyor (dinamik istemci kaydı) ya da kendi sitelerinde yayımladıkları bir kimlik belgesiyle tanıtıyor. Google ikisini de desteklemiyor. Bu yüzden arada kendi OAuth katmanımız olacak: yapay zekâ bize bağlanır, biz öğrenciyi Google'a yönlendiririz. Ayrıntısı [hosting-decision.md](hosting-decision.md) belgesinde.

## 6. Üç kayıt

Ayrıntılı şema [data-schema.md](data-schema.md) belgesinde. Kısaca:

**Map (ders haritası).** Her ders için haftalar ve konular. Her konunun kaynaktaki yeri (kitap bölümü, sayfa, slayt), kitaptaki ilgili alıştırmaların yeri ve hocanın vurgusu. Syllabus'tan çıkar, öğrenci isterse düzeltir.

**Log (cevap kaydı).** Her soru için bir satır: hangi konu, hangi soru (yeri ya da kısa tarifi), sonuç (Correct, Partly, Wrong), ipucu kullanıldı mı, öğrencinin eminliği (Sure, Not sure, No idea), yanlışsa nedeni ve hangi modda soruldu.

**Profile (tercihler).** Öğrencinin nasıl anlatılmasını istediği:

- style: formulas, plain words, examples ya da visuals
- length: short, normal ya da detailed
- push: gentle, normal ya da hard
- language: açıklamaların dili

**Dil.** Hedef bütün dünya, ürünün varsayılan dili İngilizce. Öğrenci başka bir dilde yazarsa ya da ders malzemesi başka bir dildeyse ve hiç İngilizce kullanmadıysa model o dilde cevap verir. Öğrenci bir dil isterse o kaydedilir. Terimler, sorular ve sınavda yazılacak örnek cümleler malzemenin dilinde kalır, çünkü sınav o dilde. Öğrencinin dili farklıysa açıklaması o dilde yapılır.

**İlerleme ve zamanlama ayrıca saklanmaz, her seferinde Log'dan hesaplanır.** Neden: Tek doğru kaynak Log olunca iki kayıt birbirini tutmaz diye bir sorun çıkmaz. Hesaplama yöntemini değiştirdiğimizde eski veriyi taşımamız gerekmez, aynı Log'dan yeniden hesaplarız.

Her kaydın bir sürüm alanı var. Yerel paket ve barındırılan sunucu aynı şemayı kullanır, böylece öğrenci verisini birinden ötekine taşıyabilir.

## 7. Komutlar

Öğrencinin gördüğü altı komut var. Düz cümle de çalışır: "let's do micro" demek `study` ile aynı işi görür.

| Komut | Ne yapar |
| --- | --- |
| `add` | Syllabus'tan yeni ders ekler ya da haritayı düzeltir |
| `study` | Bugün en çok ihtiyaç duyulan konulardan kısa bir pratik |
| `learn` | Yeni bir konuyu öğretir |
| `challenge` | Öğrencinin seçtiği kapsamda kendini sınama |
| `solve` | Ödev sorusunda yardım |
| `progress` | Haftalara ve konulara göre durum |

Altısı da ilk sürümde var. İlk tasarımda `learn` ve `challenge` sonraya kalmıştı. İlk denemeden sonra ikisini de aldık: `learn` yeni haftadaki "önce sayfa, sonra pratik" akışıyla aynı, `challenge` de `study`'nin ipucusuz hali. İkisi de aynı döngünün ayarı olduğu için ek yükleri küçük.

Modele sunulan araçlar bu altı komuttan daha az. Hangi komutun hangi araca gittiği [tool-contract.md](tool-contract.md) belgesinde.

## 8. Modlar

Dört çalışma modu aslında aynı döngünün farklı ayarları. Döngü şu: sunucu bir soru seçer, model sorar, öğrenci cevap verir, model değerlendirir, sonuç kaydedilir, sunucu bir sonraki adımı söyler.

**study.** Sistem neyin sorulacağını seçer. Varsayılan oturum yaklaşık 10 soru. Vadesi gelen tekrarlar, bu haftanın yeni konuları ve eski haftalardan konular karışık gelir.

Öğrenci bir haftayı ilk kez çalışıyorsa oturum soruyla başlamaz. Önce bir çalışma sayfası gelir. Sayfa konuların mantığıyla açılır. Sonra her konuda sırasıyla şunlar vardır: ana fikir, nasıl düşünüleceği, varsa formüller, adım adım çözülmüş bir örnek, sınavda yazılabilecek bir iki cümle, en çok puan götüren hata ve cevabı gizli kısa bir soru. Sayfanın sonunda "hangi soruda hangi yöntem" tablosu ve kaynaklar yer alır. Sayfa öğrencinin kendi kaynağından yazılır, öğrenci onu açıp saklayabilir. Aynı konular için sayfa ikinci kez yapılmaz.

Üçten fazla yeni konu varsa sayfa parça parça gelir: üç konu, onların soruları, sonra aynı sayfaya sıradaki üç konu. Öğrenci uzun bir sayfanın hazırlanmasını beklemez ve okuduğunu hemen dener.

Öğrenci hafta ya da konu söylerse ("weeks 6 and 7") söylediği her konu oturuma girer. Sığmayan konu olursa plan bunu açıkça söyler.

**Sınava üç gün ya da daha az kaldıysa `study` değişir.** Oturum sadece sınavın kapsadığı konulara bakar ve üç adımda ilerler:

1. **Kısa kontrol.** Her konudan bir iki dakikalık bir soru. Amaç eksikleri bulmak. Öğrenci konulara hiç çalışmadıysa bunu söyler, kontrol atlanır ve çalışma sayfasıyla başlanır.
2. **Zayıf konular.** Çalışma sayfası ve pratik sadece kontrolde takılınan konular için gelir. Öğrenci hiç çalışmamışsa sınavın bütün konuları işlenir. Bir oturumda en fazla 15 konu, fazlası varsa plan bunu baştan söyler.
3. **Deneme quiz'i.** Dört soru, ipucu yok. Sorunun hangi konudan geldiği söylenmez, çünkü yöntemi bulmak da sınavın parçası.

Öğrenci yarıda bırakırsa sonraki oturum kaldığı yerden devam eder, aynı konuları yeniden kontrol etmez. Ödev teslim tarihleri sınav sayılmaz.

**Deneme quiz'indeki soruların tarzı.** Öğrenciden eski sınav istenmez, çünkü çoğunda yoktur. Dosyalarında varsa model ona bakar. Yoksa önce ödevlere ve ders notundaki örneklere, sonra kitabın alıştırmalarına bakar. Hiçbiri yoksa genel bir kalıp kullanır: çöz, gerekçesini yaz, ne anlama geldiğini söyle. Model tarzın neye dayandığını söyler ve sınavı tahmin ettiğini iddia etmez.

**learn.** Öğrenci bir konuyu ya da haftayı öğrenmek ister ("teach me omitted variable bias"). Önce öğrencinin kendi kaynaklarından, `study`'deki gibi bir çalışma sayfası gelir. Sonra kolaydan zora pratik yapılır: tek konuda üç soru, her doğru cevapta bir kademe zorlaşır, yanlışta aynı kademede kalır. Bir oturumda en fazla üç konu öğretilir.

**Neden ön test yok:** İlk tasarımda learn üç ön test sorusuyla başlıyordu. İlk denemede hiç görülmemiş bir konuda doğrudan soru gelmesi öğrenciyi tahmine itti ve kötü hissettirdi. Önce sayfa, sonra pratik sırası hem öğrencinin gerçekte çalışma biçimine hem de bu bulguya uyuyor. Yeni haftada `study` de aynı sırayı izliyor.

**challenge.** Öğrenci kapsamı söyler ("weeks 3 to 5", "midterm"). İpucu verilmez. Doğru cevap yine her sorudan hemen sonra gösterilir. Burada verilen cevaplar ilerlemeye daha yüksek ağırlıkla girer, çünkü ipucusuz ve sınav koşuluna yakın.

**Doğru cevap her modda hemen gelir.** İlk denemede cevapların sona bırakılması öğrenciyi rahatsız etti. Öğrenme açısından da yanlışın hemen düzeltilmesi daha iyi: yanlış bir fikir oturum boyunca akılda kalmaz.

**solve.** Öğrenci bir ödev sorusu getirir ve iki yoldan birini seçer:

- **Answer:** Çözüm doğrudan anlatılır.
- **Guide me:** Model çözümü söylemeden sorularla yönlendirir. Öğrenci istediği an "Show me" diyerek çözümü görebilir.

Sonunda aynı konudan benzer bir soru önerilir. Cevabı doğrudan almak ilerlemeyi artırmaz. İpucuyla çözmek kısmen doğru sayılır.

**Neden solve var:** Öğrenci ödevini zaten yapay zekâya soruyor. Bunu yasaklamak yerine kayda alıyoruz. Böylece hangi konuda zorlandığını öğreniyor ve o konuyu sonra pratiğe getiriyoruz. Cevabı almak ilerleme saymaz, ama "bu konu zor geliyor" bilgisi olarak işe yarar.

## 9. Konu durumları

Her konu dört durumdan birindedir:

- **New:** Hiç sorulmadı.
- **Learning:** Soruldu ama henüz oturmadı.
- **Shaky:** Daha önce doğru yapıldı, sonra yanlış yapıldı ya da unutulmak üzere.
- **Solid:** Araları giderek açılan üç ayrı günde doğru yapıldı ve büyük ihtimalle sınav gününe kadar hatırlanacak. Sınav günü, konuyu kapsayan sıradaki sınav: önce vize, sonra final.

**Neden Solid bu kadar sıkı:** Aynı gün üç kez doğru yapmak öğrenildiğini göstermez, sadece kısa süreli hafızayı gösterir. Kalıcı öğrenmeyi gösteren şey, ara verildikten sonra yeniden hatırlamak. Kesin hesap [data-schema.md](data-schema.md) belgesinde.

## 10. Öğrenciden az girdi

Öğrenci çalışmaya gelir, form doldurmaya değil. Kurallar:

- Öğrenci sadece cevabını verir. Kendini puanlamaz, puanı model verir.
- "Ne kadar eminsin" sadece öğrencinin daha önce doğru yaptığı bir konu yeniden sorulunca sorulur. "Emindim ama yanıldım" bilgisi en çok orada işe yarar. Yeni konularda sorulmaz, çünkü dönemin başında her soruda gelir ve öğrenciyi yorar. Tek dokunuşla cevaplanır.
- Oturumu sistem kurar ve bir hoca gibi yürütür. Başlamadan önce planı iki üç cümleyle söyler ve "hazır mısın" diye sorar: "6. hafta senin için yeni. Önce bir çalışma sayfası hazırlıyorum, sonra 8 soruyla pratik yapıyoruz." Öğrenci isterse kapsamı değiştirir ya da sayfayı atlar. "Bugün ne çalışmak istersin" diye boş bir soru sormaz.
- Her adımda öğrenciye ne olduğu ve sırada ne olduğu birkaç kelimeyle söylenir. Öğrenci ne yapacağını düşünmek zorunda kalmaz.
- Hafıza öğrenciye görünür. Plan geçen oturumda zorlandığı konuları söyler. Daha önce yanlış yaptığı bir konu yeniden sorulduğunda model cevaptan sonra o hatayı bu sefer düzeltip düzeltmediğini söyler.
- Oturum bitince model somut bir sonraki adım önerir. Sınava üç gün ya da daha az kaldıysa sadece sınavın konularına bakar: zayıf kalan varsa onları, yoksa kendini bir kez daha sınamayı önerir. Diğer zamanlarda sıra şöyle: geride kalmış, hiç çalışılmamış bir hafta varsa oradan devam etmek; iki hafta içinde sınav varsa o haftalarda kendini sınamak; bu haftada yeni konu kaldıysa yarın devam etmek; hiçbiri yoksa tekrar gününde geri gelmek.
- İlerleme sohbette kısa bir tablo olarak gelir. Öğrenci isterse tek ekranlık görsel bir sayfa olarak da alır: her hafta için renkli bir çubuk, dikkat isteyen birkaç konu ve sıradaki adım. Sayfa kısa tutulur, on saniyede okunur.
- İlerleme dönemin neresinde olduğumuza göre okunur. Henüz işlenmemiş haftalar eksik sayılmaz, sadece "henüz başlamadı" diye görünür. Geçmiş haftalar ise bilinmesi beklenen haftalardır: orada hiç çalışılmamış konu varsa ilerleme bunu açıkça söyler ve oradan başlamayı önerir.
- Ders haritası syllabus'tan kendiliğinden çıkar, isteyen sonra düzeltir. Kurulumda tek bir şey sorulabilir: dosyalarda yazmayan tarihler. Dönemin başladığı gün ve vize ile final tarihleri syllabus'ta yoksa model bunları tek mesajda sorar. Öğrenci bilmiyorsa geçilir ve bir daha sorulmaz. Bu tarihler olmadan sistem öğrencinin hangi haftada olduğunu ve sınava ne kadar kaldığını sadece tahmin edebilir.

**Neden:** Her ek soru öğrencinin bir sonraki gün geri gelme ihtimalini azaltır. Başarı ölçümüz de geri gelme (bölüm 15). Ama ilk denemede öğrencinin hiç sorulmadan bir oturuma sokulması da kötü hissettirdi. Planı söyleyip tek bir onay istemek ikisinin ortası.

**Neden yeni haftada önce sayfa:** Üniversite öğrencisi gerçekte böyle çalışıyor: önce konuyu anlamaya çalışıyor, sonra soru çözüyor. Öğrenme bilimi de bunu destekliyor. Kendini sınama, konuyla en az bir kez karşılaşmış birinde en iyi işler. Hiç görmediği yoğun bir konuda (örneğin ekonometri) doğrudan soru çoğu zaman tahmin ettirir. Uzun bir metin yeniden okumaya dönüşmesin diye en fazla üç konuda bir soruya geçilir.

**Neden özet değil çalışma sayfası:** İlk sürümde sayfa tek sayfalık bir özetti. 20 Aralık'taki ikinci denemede (Game Theory, quiz'den bir gün önce) çıkan sayfa, konuyu bilen birinin bakacağı bir formül kâğıdı oldu. Konuyu yeni öğrenen öğrenci onunla soru çözemez. Şimdi sayfa konuyu öğretiyor ve her konuda öğrencinin kendini deneyeceği bir soru bırakıyor.

**Neden hoca gibi yürütmek ve hafızayı göstermek:** İlk denemede en önemli bulgu şuydu: hafıza sadece arkada çalışınca öğrencinin deneyimi normal sohbetten farklı olmuyor. Farkı öğrencinin görmesi gerekiyor: açıp saklayabildiği bir sayfa, kendisini yöneten bir plan ve "geçen sefer şurada yanılmıştın" diyebilen bir hoca.

## 11. Tercihler anlatımı değiştirir, puanı değiştirmez

Profile'daki tercihler sadece anlatımı değiştirir: açıklamanın biçimi, uzunluğu ve ne kadar zorlanacağı. Puanlamayı ve Solid ölçütünü değiştirmez.

Öğrenci geliştikçe anlatım da kendiliğinden değişir: sorular zorlaşır, açıklamalar kısalır, ipucu azalır.

**Sorular uyarlanır.** Uyarlanan sınavlar gibi: bir konuda yanlış yapan öğrenciye o konudan bir kademe kolay soru gelir, ipucusuz doğru yapana bir kademe zor. Hemen önceki soruda yanlış yapıldıysa sıradaki soru da bir kademe kolaylaşır. Neden: öğrenme, soruların çoğunu (yaklaşık yüzde 80–85'ini) doğru yapabildiğin zorlukta en hızlı ilerler. Hep bilemediği sorular öğrenciyi yıldırır, hep bildikleri bir şey öğretmez. Zorluk sadece sorulan soruyu değiştirir, puanlamayı değiştirmez.

**Neden:** "gentle" seçen öğrencinin Solid'i daha kolay olsaydı ilerleme ekranı bir anlam taşımazdı. Tercih öğrencinin rahat çalışması içindir, ölçü herkes için aynı kalır.

## 12. Öğrenme bilimi

Zamanlama ve soru seçimi araştırmalarda en iyi kanıtlanmış yöntemlere dayanır:

- **Kendini sınama.** Tekrar okumak yerine hatırlamaya çalışmak. Ürünün temel davranışı bu: önce sorar.
- **Aralıklı tekrar.** Konu unutulmak üzereyken yeniden sorulur. Hesap için FSRS algoritmasının açık kaynak TypeScript sürümünü (`ts-fsrs`, MIT lisanslı) kullanıyoruz ve kart düzeyi yerine konu düzeyine uyarlıyoruz.
- **Karıştırma.** Eski haftaların konuları yeni haftanın arasına girer. Tek konuyu arka arkaya çalışmak kolay gelir ama daha az öğretir.
- **Ön test.** `learn` modunda konu anlatılmadan önce sorulur. Bilinmeyen soruyla karşılaşmak sonraki anlatımı daha akılda kalıcı yapar.
- **Farklı günlerde yeniden öğrenme.** Solid ölçütü buna dayanır (bölüm 9).

**Neden konu düzeyi:** Aynı konu her seferinde farklı bir soruyla sorulur. Böylece ezber değil, bilginin yeni soruya taşınması ölçülür.

## 13. Her soru kaynağını gösterir

Her sorunun altında nereden geldiği yazar: "Textbook, Chapter 5, Exercise 12" ya da "Week 4 slides, slide 12". Önce kitabın kendi soruları kullanılır. Yetmezse model kaynaktan yeni soru yazar ve hangi sayfaya dayandığını belirtir.

**Neden:** Öğrenciler yapay zekânın yazdığı soruya güvenmiyor. Kitabın sorusu güvenilirdir ve çoğunun cevap anahtarı vardır. Cevap anahtarı olunca puanlama da daha güvenilir olur.

**Kitap yoksa:** Öğrencinin klasöründe kitap olmayabilir. İlk denemede de yoktu. O zaman dersin problem setlerindeki sorular alıştırma olarak kullanılır. Bunlar haritada "homework" diye ayrıca işaretlenir ve yerleri tutulur: "Problem Set 3, Question 2". Model kitabın alıştırma numaralarını hafızadan yazmaz, çünkü baskıdan baskıya değişir ve yanlış çıkabilir.

## 14. Sayfalar

Bazı şeyler sohbette düz yazıyla iyi görünmez: konu sayfası, ilerleme tablosu, oturum özeti. Bunlar için sayfa gösteririz.

- Claude ve ChatGPT'de sayfalar MCP Apps ile sohbetin içinde açılır.
- Bunu desteklemeyen uygulamalarda şimdilik sayfayı model kendisi yazar. Kendi sitemizde açılan sayfa barındırılan sürümle gelir.

İlerleme sayfasının şablonu sunucuda, model sadece veriyi verir. Çalışma sayfasını ise model yazar, çünkü içeriği öğrencinin kendi kaynağından geliyor ve o içerik sunucuya gelmiyor (bölüm 4). Bölümleri ve sırası talimatta sabit.

**Neden sabit şablon:** Model her seferinde sayfayı baştan tasarlarsa görünüm tutarsız olur ve hata çıkar. Şablon bizde olunca sayfa her yerde aynı görünür, model de sadece iyi olduğu işi yapar.

## 15. Başarı ölçüsü ve olay kaydı

Tek bir soruya bakıyoruz: **kurulumu tamamlayan öğrenci ikinci hafta geri geliyor mu?** Gelmiyorsa geri kalan hiçbir şeyin önemi yok.

Bunu ölçmek için ilk günden basit bir olay kaydı tutulur: kim, ne zaman, hangi adımı yaptı (kurulum tamamlandı, oturum başladı, soru kaydedildi gibi). Olay kaydında içerik olmaz: soru, cevap ya da konu adı yazılmaz.

## 16. Para

İlk sürüm tamamen ücretsiz. Para kararı üç aylık kullanım verisine bakılarak verilecek.

**Neden:** Ücretsiz NotebookLM ve Gemini ile yarışıyoruz. Önce öğrencinin geri gelip gelmediğini görmemiz gerekiyor. Bu yüzden altyapıyı da mümkün olduğunca ücretsiz kuruyoruz (bkz. [hosting-decision.md](hosting-decision.md)).

## 17. Teknik temel

- Dil: TypeScript.
- MCP için resmî TypeScript SDK (v2.5.0).
- Aralıklı tekrar için `ts-fsrs`.
- Tek çekirdek, iki kabuk: çekirdek bütün kuralları bilir ve depolamayı bir arayüz üzerinden kullanır. Barındırılan kabuk veritabanına, yerel kabuk dosyalara yazar.

## 18. Öncelik sırası

1. Araç sözleşmesi ve şema (bu repodaki belgeler).
2. Prototip ve test düzeneği. İki şeyi ölçeriz: model araçların söylediği adımları izliyor mu, verdiği puan doğru mu? Bunun için cevap anahtarı olan açık ders kitaplarını kullanırız (örneğin OpenStax).
3. Çekirdek ve yerel kabuk.
4. Sayfalar.
5. Giriş, barındırma ve ölçüm.

Sayfalar barındırmadan önceye alındı. İlk denemede ürünü normal sohbetten ayıran şeyin öğrencinin gördüğü sayfalar olduğunu gördük. Ayrıntısı [roadmap.md](roadmap.md) belgesinde.

**Neden test düzeneği bu kadar önde:** Ürünün en büyük riski modelin soruyu sorup sonucu kaydetmeyi atlaması ya da yanlış puanlaması. Bunu kod yazmadan önce görmek istiyoruz.

## 19. Bilinen riskler

- **Model kaydı atlayabilir.** Araç sözleşmesinde her yanıt modele bir sonraki adımı açıkça söylüyor. Yine de bunu test düzeneğiyle ölçmemiz gerekiyor.
- **Modelin puanı gürültülü.** Cevap anahtarı olan kitap soruları ve sabit ölçüt bunu azaltır, sıfırlamaz.
- **Kitapların çoğunda cevap anahtarı eksik.** O sorularda puanlama yine modele kalır.
- **Öğrenci her hafta gelmez.** Çoğu sınavdan iki hafta önce başlar. Ürün haftalık düzeni ödüllendirmeli ama şart koşmamalı.
- **Ücretsiz planlarda MCP desteği değişken.** Bölüm 2'deki tablo değişirse hedef kitlemiz de değişir.
- **Hesap ağırlıklı dersler.** Model dersin kendi çözüm yönteminden sapabilir.
- **Model kendi başına anlatabilir ya da mod değiştirebilir.** İlk denemede model, öğrencinin istediği şey bir moda uymayınca kendi başına `challenge`'a geçti ve bir konuyu oturumun dışında anlattı. O anlatım kayda girmedi. Sunucu talimatı artık ikisini de yasaklıyor, ama ne kadar tuttuğunu test düzeneğinde ölçmemiz gerekiyor.

## 20. Açık kararlar

Bunlar proje sahibinin vereceği kararlar:

- Ürünün adı ve markası.
- Prototipte hangi ders ve hangi öğrencilerle deneneceği.
- İşi kimin yapacağı ve bütçe.
- Barındırma için hangi altyapının seçileceği ([hosting-decision.md](hosting-decision.md) bir öneri sunuyor).
