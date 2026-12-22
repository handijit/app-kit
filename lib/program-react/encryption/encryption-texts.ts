/** The words of an encrypted program's screens: the recovery code, another computer, a backup. */
const ENCRYPTION_TEXTS = Object.freeze({
  opening: "Kayıtlarınız açılıyor…",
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
  retry: "Yeniden dene",
  failedTitle: "Kayıtlarınız açılamadı",
  restoreBackup: "Yedeği geri yükle",
  restoreFailed:
    "Yedek geri yüklenemedi. Diskte yer olduğunu denetleyip yeniden deneyin.",
  cancel: "Vazgeç",
  unreachable: "Program yanıt vermedi. Yeniden deneyin.",
  lowMemory:
    "Kayıtlarınız bu bilgisayarın belleğine göre büyüdü; program yavaşlayabilir ya da kapanabilir. Bilgisayarın belleğini artırın (16 GB önerilir).",
  backupNote:
    "Yedekler şifrelidir. Başka bir bilgisayarda açmak için bu bilgisayarda yazdırdığınız kurtarma kodu gerekir.",
  chooseBackup: "Dosyadan geri yükle",
  chooseTitle: "Seçeceğiniz yedek geri yüklensin mi?",
  chooseBody:
    "Yedek dosyasını seçince şimdiki veriler yedeğin tarihindeki hâline döner. Önce şimdiki verilerin bir yedeği alınır.",
  chooseConfirm: "Yedeği seç",
  backupCodeTitle: "Bu yedeğin kurtarma kodu",
  backupCodeLead:
    "Bu yedek başka bir bilgisayarda ya da başka bir kurulumda alınmış. O bilgisayarda yazdırılan kurtarma kodunu girin.",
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
