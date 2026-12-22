/** Up to five names in a sentence, then how many more. */
const namesOf = (names: readonly string[]): string => {
  const shown = names.slice(0, 5).join(", ");
  const rest = names.length - 5;
  return rest > 0 ? `${shown} ve ${String(rest)} dosya daha` : shown;
};

/** The words of a restore and of data that does not open, in every program (7.6). */
const BACKUP_TEXTS = Object.freeze({
  chooseBackup: "Dosyadan geri yükle",
  chooseTitle: "Seçeceğiniz yedek geri yüklensin mi?",
  chooseBody:
    "Yedek dosyasını seçince şimdiki veriler yedeğin tarihindeki hâline döner. Önce şimdiki verilerin bir yedeği alınır.",
  chooseConfirm: "Yedeği seç",
  restoreBackup: "Yedeği geri yükle",
  restoreFailed:
    "Yedek geri yüklenemedi. Diskte yer olduğunu denetleyip yeniden deneyin.",
  restored: "Yedek geri yüklendi.",
  restoredMissing: (names: readonly string[]) =>
    `Yedek geri yüklendi, ama yedekte şu dosyalar yoktu: ${namesOf(names)}. Dosyalar elinizdeyse kayıtlarına yeniden ekleyin.`,
  backupMissing: (names: readonly string[]) =>
    `Son yedekte şu dosyalar eksik: ${namesOf(names)}. Program bu dosyaları bilgisayarda bulamadı ya da okuyamadı. Dosyalar elinizdeyse kayıtlarına yeniden ekleyip yeni bir yedek alın.`,
  cancel: "Vazgeç",
  retry: "Yeniden dene",
  unreachable: "Program yanıt vermedi. Yeniden deneyin.",
  failedTitle: "Kayıtlarınız açılamadı",
  soundTitle: "Son sağlam yedekler",
  soundChecking: "Yedekler denetleniyor…",
  soundRestore: "Geri yükle",
  soundNone:
    "Bu bilgisayarda sağlam yedek bulunamadı. USB bellekte ya da başka bir klasörde yedeğiniz varsa dosyadan seçin.",
  keylessTitle: "Bu bilgisayardaki yedekler",
  keylessNote:
    "Bu bilgisayarda kayıtlarınızın anahtarı yok. Geri yüklerken, yedeğin alındığı bilgisayarda yazdırdığınız kurtarma kodu istenir.",
  soundFailed: "Yedekler okunamadı. Yedek dosyanızı kendiniz seçebilirsiniz.",
  damagedNote:
    "Geri yüklediğiniz yedekten sonra girilen kayıtlar geri gelmez. Bozuk dosya silinmez, veri klasöründe saklanır.",
  startOver: "Boş başla",
  startOverTitle: "Kayıtsız, boş başlansın mı?",
  startOverBody:
    "Program hiçbir kaydınız olmadan açılır. Bozuk dosya ve yedekleriniz silinmez; bir yedeği sonra Ayarlar > Yedekleme'den geri yükleyebilirsiniz.",
  startOverConfirm: "Boş başla",
});

export { BACKUP_TEXTS };
