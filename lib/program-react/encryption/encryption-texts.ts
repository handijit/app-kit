import { BACKUP_TEXTS } from "../backup/backup-texts";

/** "yaklaşık 14 ay", "yaklaşık 3 yıl"; whole months, years once there are two of them. */
const about = (months: number): string =>
  months < 1
    ? "bir aydan kısa süre"
    : `yaklaşık ${months < 24 ? `${String(months)} ay` : `${String(Math.floor(months / 12))} yıl`}`;

/**
 * The words of an encrypted program's screens: the recovery code, another computer, and
 * `BACKUP_TEXTS`, which every program has.
 */
const ENCRYPTION_TEXTS = Object.freeze({
  ...BACKUP_TEXTS,
  opening: "Kayıtlarınız açılıyor…",
  openingLong:
    "Kayıtlarınız çoğaldıkça açılış birkaç saniye sürer. Program birazdan hazır olur, kapatmayın.",
  codeTitle: "Kurtarma kodunuz",
  codeLead:
    "Kayıtlarınız bu bilgisayarda şifreli saklanır. Bilgisayar bozulur ya da değişirse kayıtlarınız ve yedekleriniz yalnız bu kodla açılır.",
  codeOnce:
    "Kod yalnız şimdi gösterilir ve hiçbir yerde saklanmaz; Han Dijit de bilmez. Yazdırın ve kâğıdı bilgisayardan ayrı, kilitli bir yerde saklayın.",
  codeLabel: "Kurtarma kodu",
  print: "Yazdır",
  taken: "Kod kâğıtta, devam et",
  checkTitle: "Kâğıttaki kodu doğrulayın",
  checkLead:
    "Kodun elinizde olduğundan emin olmak için kâğıttaki kodun son iki grubunu yazın.",
  checkLabel: "Kodun son 8 karakteri",
  checkConfirm: "Doğrula",
  showAgain: "Kodu yeniden göster",
  unlockTitle: "Kurtarma kodunu girin",
  unlockLead:
    "Bu bilgisayarda kayıtlarınızı açan anahtar yok. Kayıtların geldiği bilgisayarda yazdırılan kurtarma kodunu girin.",
  unlockHint: "28 karakter. Büyük ya da küçük harf ve tireler fark etmez.",
  unlockNote:
    "Kod olmadan kayıtlar açılamaz. Bilgisayar anahtar için izin istediyse izin verip yeniden deneyin.",
  unlock: "Kayıtları aç",
  lowMemory:
    "Kayıtlarınız bu bilgisayarın belleğine göre büyüdü; program yavaşlayabilir ya da kapanabilir. Bilgisayarın belleğini artırın: en az 8 GB gerekir, 16 GB önerilir.",
  nearlyFull: (percent: number, monthsLeft: number | null) =>
    `Programın kayıt alanının dolmasına az kaldı (%${String(percent)} dolu).${monthsLeft === null ? "" : ` Kalan yer bu hızla ${about(monthsLeft)} yeter.`} Çalışmaya devam edebilirsiniz. Yer açmak için saklama süresi biten dosyaları imha edin ya da Han Dijit'i arayın. Bu kadar kayıtla en az 8 GB bellek gerekir, 16 GB önerilir.`,
  almostFull: (percent: number, monthsLeft: number | null) =>
    `Programın kayıt alanı dolmak üzere (%${String(percent)} dolu).${monthsLeft === null ? "" : ` Kalan yer bu hızla ${about(monthsLeft)} yeter.`} Dolunca yeni kayıt yazılamaz. Bugün Han Dijit'i arayın ya da saklama süresi biten dosyaları imha edin.`,
  full: "Programın kayıt alanı doldu; yeni kayıt yazılamıyor. Önceki kayıtlarınız duruyor ve açılıyor. Han Dijit'i arayın ya da saklama süresi biten dosyaları imha ederek yer açın.",
  backupNote:
    "Yedekler şifrelidir. Başka bir bilgisayarda açmak için bu bilgisayarda yazdırdığınız kurtarma kodu gerekir.",
  backupCodeTitle: "Bu yedeğin kurtarma kodu",
  backupCodeLead:
    "Bu yedeği açan anahtar bu bilgisayarda yok. Yedeğin alındığı bilgisayarda yazdırılan kurtarma kodunu girin.",
  restoredElsewhere:
    "Yedek geri yüklendi. Kayıtlar bundan sonra bu bilgisayarın kendi kurtarma koduyla açılır.",
  disposalsUnknown:
    "Bu yedekten sonra imha edilen kişiler varsa kayıtları geri gelmiş olabilir. İmha tutanaklarınıza bakın, geri gelenleri yeniden imha edin.",
  renewTitle: "Yeni kurtarma kodu",
  renewLead:
    "Kâğıdı kaybettiyseniz yeni bir kod oluşturun. Eski kod bugüne kadar alınmış yedekleri açmaya devam eder.",
  renew: "Yeni kod oluştur",
  renewed:
    "Yeni kurtarma kodu geçerli. Şimdi bir yedek alın; önceki yedekler eski kodla açılır.",
  renewFailed: "Yeni kod oluşturulamadı. Yeniden deneyin.",
  paperTitle: "Kurtarma kodu",
  paperLead: (program: string) =>
    `${program} programındaki kayıtlarınız ve yedekleriniz başka bir bilgisayarda yalnız bu kodla açılır.`,
  paperKeep:
    "Bu kâğıdı bilgisayardan ayrı, kilitli bir yerde saklayın. Kod hiçbir yerde kayıtlı değildir; kaybolursa Ayarlar > Yedekleme bölümünden yenisini oluşturun.",
  paperDate: "Yazdırıldığı gün",
});

export { ENCRYPTION_TEXTS };
