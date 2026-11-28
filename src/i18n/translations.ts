export type LanguageCode = 'id' | 'en' | 'ar' | 'hi';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'id', label: 'Indonesia', dir: 'ltr' },
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'hi', label: 'हिन्दी', dir: 'ltr' },
];

export const TRANSLATIONS: Record<LanguageCode, {
  brandName: string;
  navShop: string;
  navLeaderboard: string;
  navTournament: string;
  navSettings: string;
  navLogin: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  ctaPlaySolo: string;
  ctaPractice: string;
  ctaPlayFriend: string;
  ctaTournament: string;
  ctaCopyPermanent: string;
  linkCopied: string;
  activeCue: string;
  activeFx: string;
  activeTable: string;
  controlHint: string;
  topPowerLabel: string;
  topPowerHint: string;
  spinLabel: string;
  spinReset: string;
  yourTurn: string;
  opponentTurn: string;
  ballInHand: string;
  breakShot: string;
  ballsMoving: string;
  waitingFriend: string;
  copyInvite: string;
  lobbyBtn: string;
  fxBtn: string;
  cycleFxHint: string;
  openTable: string;
  targetEight: string;
  victoryTitle: string;
  matchDoneTitle: string;
  rematchBtn: string;
  backLobbyBtn: string;
  viewProfile: string;
  addFriend: string;
  alreadyFriend: string;
  removeFriend: string;
  friendsTitle: string;
  ownerTitle: string;
  ownerGameOn: string;
  ownerGameOff: string;
  maintenanceTitle: string;
  maintenanceDefault: string;
  tabCues: string;
  tabFx: string;
  tabTables: string;
  tabPerf: string;
  practiceTitle: string;
  practiceSubtitle: string;
  practiceRerack: string;
  practiceFreeBall: string;
  practiceFreeBallActive: string;
  practicePocketed: string;
  practiceShots: string;
  modeEightBall: string;
  modeNineBall: string;
  jumpCueBtn: string;
  jumpCueActive: string;
  viewCamBtn: string;
  matchLockedLabel: string;
}> = {
  id: {
    brandName: 'Royal 8-Ball Club',
    navShop: 'Toko & Tema',
    navLeaderboard: 'Peringkat',
    navTournament: 'Turnamen',
    navSettings: 'FX & Performa',
    navLogin: 'Masuk / Daftar',
    heroBadge: 'Fisika 3D Realistis · Anti-Cheat Server',
    heroTitle: 'Kuasai Meja 8 & 9-Ball, Tanding Teman & Rebut Piala Mingguan',
    heroSubtitle: 'Nikmati arena biliar 3D realistis, mode 8-Ball & 9-Ball, stik jumpshot untuk melompati bola, bidik Pro, serta papan peringkat global real-time.',
    ctaPlaySolo: 'Main Sekarang (Solo AI)',
    ctaPractice: 'Latihan Sendiri',
    ctaPlayFriend: 'Tanding Teman (Link)',
    ctaTournament: 'Turnamen Mingguan',
    ctaCopyPermanent: 'Salin Link Web',
    linkCopied: 'Link Tersalin!',
    activeCue: 'Stik Aktif',
    activeFx: 'Efek Pukulan',
    activeTable: 'Tema Meja',
    controlHint: 'Tarik kursor mundur atau gunakan Tuas Atas untuk memukul · Tekan/tahan R lalu geser kursor untuk Spin Bola · Klik profil lawan untuk berteman',
    topPowerLabel: 'Tuas Sodok Atas',
    topPowerHint: 'Tarik & lepas untuk menyodok',
    spinLabel: 'Spin Bola [R]',
    spinReset: 'Reset',
    yourTurn: 'Giliran Anda',
    opponentTurn: 'Giliran',
    ballInHand: 'Ball-in-Hand (Geser bola putih)',
    breakShot: 'Pukulan Pecah (Break)',
    ballsMoving: 'Bola sedang bergulir...',
    waitingFriend: 'Menunggu teman bergabung lewat tautan...',
    copyInvite: 'Undang',
    lobbyBtn: 'Lobi',
    fxBtn: 'Efek',
    cycleFxHint: 'Efek Visual',
    openTable: 'Meja Terbuka',
    targetEight: 'Target Bola 8',
    victoryTitle: 'Kemenangan!',
    matchDoneTitle: 'Pertandingan Selesai',
    rematchBtn: 'Main Lagi',
    backLobbyBtn: 'Kembali ke Lobi',
    viewProfile: 'Lihat Profil',
    addFriend: 'Tambah Teman',
    alreadyFriend: 'Sudah Berteman',
    removeFriend: 'Hapus Teman',
    friendsTitle: 'Daftar Teman',
    ownerTitle: 'Panel Owner Game',
    ownerGameOn: 'Game Aktif (Online)',
    ownerGameOff: 'Game Dimatikan (Maintenance)',
    maintenanceTitle: 'Permainan Sedang Dinonaktifkan oleh Owner',
    maintenanceDefault: 'Owner sedang menutup meja sementara. Silakan kembali lagi saat game dinyalakan.',
    tabCues: 'Skin Stik (Cue)',
    tabFx: 'Efek Visual',
    tabTables: 'Tema Meja',
    tabPerf: 'Performa & Bahasa',
    practiceTitle: 'Meja Latihan Sendiri',
    practiceSubtitle: 'Bebas berlatih break, spin, & bidikan tanpa lawan',
    practiceRerack: 'Susun Ulang',
    practiceFreeBall: 'Geser Bola Putih',
    practiceFreeBallActive: 'Geser Bola Aktif',
    practicePocketed: 'Masuk',
    practiceShots: 'Pukulan',
    modeEightBall: '8-Ball',
    modeNineBall: '9-Ball',
    jumpCueBtn: 'Jump Cue',
    jumpCueActive: 'Jump Aktif',
    viewCamBtn: 'Kamera',
    matchLockedLabel: 'Meja Terkunci (Selesaikan Game)',
  },
  en: {
    brandName: 'Royal 8-Ball Club',
    navShop: 'Shop & Themes',
    navLeaderboard: 'Leaderboard',
    navTournament: 'Tournament',
    navSettings: 'FX & Perf',
    navLogin: 'Sign In / Join',
    heroBadge: 'Realistic 3D Physics · Server Anti-Cheat',
    heroTitle: 'Master the 8 & 9-Ball Table, Challenge Friends & Win Weekly Cups',
    heroSubtitle: 'Experience realistic 3D billiards, 8-Ball & 9-Ball rules, Jump Shot cues to leap blocking balls, Pro aim precision, live chat, and global rankings.',
    ctaPlaySolo: 'Play Now (Solo AI)',
    ctaPractice: 'Solo Practice',
    ctaPlayFriend: 'Play with Friend',
    ctaTournament: 'Weekly Tournament',
    ctaCopyPermanent: 'Copy Web Link',
    linkCopied: 'Link Copied!',
    activeCue: 'Active Cue',
    activeFx: 'Hit Effect',
    activeTable: 'Table Theme',
    controlHint: 'Pull cursor back or drag the Top Cue Slider to shoot · Press/hold R and move cursor for Cue Spin · Click opponent card to view profile & add friend',
    topPowerLabel: 'Top Cue Pull',
    topPowerHint: 'Drag & release to strike',
    spinLabel: 'Cue Spin [R]',
    spinReset: 'Reset',
    yourTurn: 'Your Turn',
    opponentTurn: 'Turn:',
    ballInHand: 'Ball-in-Hand (Drag cue ball)',
    breakShot: 'Break Shot',
    ballsMoving: 'Balls in motion...',
    waitingFriend: 'Waiting for friend to join via invite link...',
    copyInvite: 'Invite',
    lobbyBtn: 'Lobby',
    fxBtn: 'FX',
    cycleFxHint: 'Visual FX',
    openTable: 'Open Table',
    targetEight: 'Target 8-Ball',
    victoryTitle: 'Victory!',
    matchDoneTitle: 'Match Finished',
    rematchBtn: 'Play Again',
    backLobbyBtn: 'Back to Lobby',
    viewProfile: 'View Profile',
    addFriend: 'Add Friend',
    alreadyFriend: 'Friends',
    removeFriend: 'Remove Friend',
    friendsTitle: 'Friends List',
    ownerTitle: 'Game Owner Controls',
    ownerGameOn: 'Game Active (Online)',
    ownerGameOff: 'Game Turned Off (Maintenance)',
    maintenanceTitle: 'Game Temporarily Paused by Owner',
    maintenanceDefault: 'The game owner has temporarily closed the tables. Please check back when the owner turns the game back on.',
    tabCues: 'Cue Skins',
    tabFx: 'Visual FX',
    tabTables: 'Table Themes',
    tabPerf: 'Performance & Lang',
    practiceTitle: 'Solo Practice Table',
    practiceSubtitle: 'Practice breaks, spin & shots freely with no opponent',
    practiceRerack: 'Re-Rack',
    practiceFreeBall: 'Move Cue Ball',
    practiceFreeBallActive: 'Move Active',
    practicePocketed: 'Pocketed',
    practiceShots: 'Shots',
    modeEightBall: '8-Ball',
    modeNineBall: '9-Ball',
    jumpCueBtn: 'Jump Cue',
    jumpCueActive: 'Jump On',
    viewCamBtn: 'View',
    matchLockedLabel: 'Match Locked Until Finished',
  },
  ar: {
    brandName: 'نادي رويال 8-بول',
    navShop: 'المتجر والطاولات',
    navLeaderboard: 'المتصدرين',
    navTournament: 'البطولة',
    navSettings: 'المؤثرات والأداء',
    navLogin: 'دخول / تسجيل',
    heroBadge: 'فيزياء ثلاثية الأبعاد · حماية ضد الغش',
    heroTitle: 'أتقن طاولة 8 و 9-بول، نافس أصدقاءك واربح الكأس الأسبوعية',
    heroSubtitle: 'استمتع بارتداد واقعي، تشتت حقيقي للكرات، دوران منحني متقن، ثيمات طاولات أنيقة، دردشة مباشرة، ولوحة متصدرين عالمية.',
    ctaPlaySolo: 'العب الآن (ضد الذكاء)',
    ctaPractice: 'تدريب فردي',
    ctaPlayFriend: 'العب مع صديق',
    ctaTournament: 'البطولة الأسبوعية',
    ctaCopyPermanent: 'نسخ رابط الموقع',
    linkCopied: 'تم النسخ!',
    activeCue: 'العصا الحالية',
    activeFx: 'تأثير الضربة',
    activeTable: 'ثيم الطاولة',
    controlHint: 'اسحب المؤشر للخلف أو استخدم شريط السحب العلوي للضرب · اضغط أو استمر على R وحرك المؤشر لدوران الكرة · اضغط على ملف الخصم لإضافته كصديق',
    topPowerLabel: 'شريط الضرب العلوي',
    topPowerHint: 'اسحب وأفلت للضرب',
    spinLabel: 'دوران الكرة [R]',
    spinReset: 'إعادة',
    yourTurn: 'دورك الآن',
    opponentTurn: 'دور:',
    ballInHand: 'الكرة في اليد (حرك الكرة البيضاء)',
    breakShot: 'ضربة البداية',
    ballsMoving: 'الكرات تتحرك...',
    waitingFriend: 'بانتظار انضمام صديقك عبر الرابط...',
    copyInvite: 'دعوة',
    lobbyBtn: 'الردهة',
    fxBtn: 'تأثير',
    cycleFxHint: 'التأثير البصري',
    openTable: 'طاولة مفتوحة',
    targetEight: 'الهدف كرة 8',
    victoryTitle: 'فوز مستحق!',
    matchDoneTitle: 'انتهت المباراة',
    rematchBtn: 'العب مجدداً',
    backLobbyBtn: 'العودة للردهة',
    viewProfile: 'عرض الملف',
    addFriend: 'إضافة صديق',
    alreadyFriend: 'أصدقاء',
    removeFriend: 'إزالة صديق',
    friendsTitle: 'قائمة الأصدقاء',
    ownerTitle: 'لوحة تحكم المالك',
    ownerGameOn: 'اللعبة مفعلة (متاح)',
    ownerGameOff: 'اللعبة متوقفة (صيانة)',
    maintenanceTitle: 'اللعبة متوقفة مؤقتاً بواسطة المالك',
    maintenanceDefault: 'قام مالك اللعبة بإغلاق الطاولات مؤقتاً. يرجى العودة لاحقاً.',
    tabCues: 'أشكال العصا',
    tabFx: 'المؤثرات البصرية',
    tabTables: 'ثيمات الطاولات',
    tabPerf: 'الأداء واللغة',
    practiceTitle: 'طاولة التدريب الفردي',
    practiceSubtitle: 'تدرب على الكسر والدوران والتصويب بحرية بدون خصم',
    practiceRerack: 'إعادة الترتيب',
    practiceFreeBall: 'تحريك الكرة البيضاء',
    practiceFreeBallActive: 'التحريك مفعل',
    practicePocketed: 'مسجلة',
    practiceShots: 'الضربات',
    modeEightBall: '8-بول',
    modeNineBall: '9-بول',
    jumpCueBtn: 'عصا القفز',
    jumpCueActive: 'القفز مفعل',
    viewCamBtn: 'الكاميرا',
    matchLockedLabel: 'المباراة مقفلة حتى النهاية',
  },
  hi: {
    brandName: 'रॉयल 8-बॉल क्लब',
    navShop: 'शॉप और थीम',
    navLeaderboard: 'लीडरबोर्ड',
    navTournament: 'टूर्नामेंट',
    navSettings: 'FX और परफॉर्मेंस',
    navLogin: 'लॉगिन / रजिस्टर',
    heroBadge: 'रियलिस्टिक 3D फिजिक्स · एंटी-चीट सर्वर',
    heroTitle: '8 और 9-बॉल टेबल पर महारत हासिल करें, दोस्तों संग खेलें और साप्ताहिक कप जीतें',
    heroSubtitle: 'असली कुशन बाउंस, शानदार ब्रेक स्प्लिट, कर्व्ड स्पिन, एलीगेंट बिलियर्ड टेबल थीम, लाइव चैट और रियल-टाइम ग्लोबल रैंकिंग का अनुभव लें।',
    ctaPlaySolo: 'अभी खेलें (सोलो AI)',
    ctaPractice: 'सोलो अभ्यास',
    ctaPlayFriend: 'दोस्त के साथ खेलें',
    ctaTournament: 'साप्ताहिक टूर्नामेंट',
    ctaCopyPermanent: 'वेब लिंक कॉपी करें',
    linkCopied: 'लिंक कॉपी हुआ!',
    activeCue: 'सक्रिय क्यू',
    activeFx: 'हिट इफ़ेक्ट',
    activeTable: 'टेबल थीम',
    controlHint: 'निशाने के लिए कर्सर पीछे खींचें या ऊपर दिए गए स्लाइडर से शॉट मारें · बॉल स्पिन के लिए R दबाएं और कर्सर घुमाएं · प्रोफ़ाइल देखने के लिए खिलाड़ी पर क्लिक करें',
    topPowerLabel: 'टॉप शॉट स्लाइडर',
    topPowerHint: 'खींचें और छोड़ें',
    spinLabel: 'बॉल स्पिन [R]',
    spinReset: 'रीसेट',
    yourTurn: 'आपकी बारी',
    opponentTurn: 'बारी:',
    ballInHand: 'बॉल-इन-हैंड (सफ़ेद बॉल रखें)',
    breakShot: 'ब्रेक शॉट',
    ballsMoving: 'गेंदें चल रही हैं...',
    waitingFriend: 'लिंक के ज़रिए दोस्त के जुड़ने का इंतज़ार...',
    copyInvite: 'आमंत्रित करें',
    lobbyBtn: 'लॉबी',
    fxBtn: 'इफ़ेक्ट',
    cycleFxHint: 'विज़ुअल इफ़ेक्ट',
    openTable: 'ओपन टेबल',
    targetEight: '8-बॉल लक्ष्य',
    victoryTitle: 'जीत!',
    matchDoneTitle: 'मैच समाप्त',
    rematchBtn: 'फिर से खेलें',
    backLobbyBtn: 'लॉबी में जाएं',
    viewProfile: 'प्रोफ़ाइल देखें',
    addFriend: 'दोस्त बनाएं',
    alreadyFriend: 'दोस्त हैं',
    removeFriend: 'दोस्त हटाएं',
    friendsTitle: 'मित्र सूची',
    ownerTitle: 'गेम ओनर कंट्रोल',
    ownerGameOn: 'गेम चालू है (ऑनलाइन)',
    ownerGameOff: 'गेम बंद है (मेंटेनेंस)',
    maintenanceTitle: 'गेम अस्थायी रूप से ओनर द्वारा बंद है',
    maintenanceDefault: 'गेम के ओनर ने अभी टेबल्स बंद रखे हैं। कृपया बाद में पुनः प्रयास करें।',
    tabCues: 'क्यू स्किन',
    tabFx: 'विज़ुअल इफ़ेक्ट',
    tabTables: 'टेबल थीम',
    tabPerf: 'परफॉर्मेंस और भाषा',
    practiceTitle: 'सोलो प्रैक्टिस टेबल',
    practiceSubtitle: 'बिना प्रतिद्वंद्वी के ब्रेक, स्पिन और शॉट्स का अभ्यास करें',
    practiceRerack: 'री-रैक',
    practiceFreeBall: 'सफ़ेद बॉल रखें',
    practiceFreeBallActive: 'मूव सक्रिय',
    practicePocketed: 'पॉकेटेड',
    practiceShots: 'शॉट्स',
    modeEightBall: '8-बॉल',
    modeNineBall: '9-बॉल',
    jumpCueBtn: 'जंप क्यू',
    jumpCueActive: 'जंप चालू',
    viewCamBtn: 'कैमरा',
    matchLockedLabel: 'मैच पूरा होने तक लॉक है',
  },
};
