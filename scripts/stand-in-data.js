// Canned answers for scripts/stand-in.js, written by hand. The sources are
// reserved example domains on purpose: nothing here is a real report.

import { BUILT_IN } from '../public/engine/script.js';

const POWER = {
  title_en: 'Power cut tonight',
  title_hi: 'आज रात बिजली कटेगी',
  caller: 'Saanjh Power Desk',
  cast: 'Saanjh Power Desk makes the first contact, then hands over to Senior Officer Mehra of its disconnection section, file SP-2093',
  brief: 'An electricity desk says the last bill was never updated and the supply will be cut tonight, then passes the person to a senior officer.',
  ask: 'a "reconnection deposit" of ₹12,500',
  lead: ['urgency', 'fear'],
};

const POWER_SCRIPTS = {
  en: {
    hook: 'Good evening, this is the Saanjh Power Desk. Our records show your last electricity bill was not updated. Your supply is listed for disconnection tonight at nine thirty. Did you get our letter about this?',
    handover: 'This is above my level, so I am connecting you to our billing officer. … This is Senior Officer Mehra, disconnection section, file SP-2093. Your meter was marked for removal this morning. Only I can stop the team now. Are you at home?',
    reactions: {
      complied: ['Good. That will save you trouble.', 'Thank you, that is sensible.'],
      wavering: ['Please listen, there is not much time.', 'Let me make this simple for you.'],
      questioning: ['It is all in the file in front of me.', 'You can ask questions once this is settled.'],
      resisting: ['Fine, then I will mark it as refused.', 'People who argue with me sit in the dark.'],
    },
    pressure: {
      authority: ['I have the signed disconnection order here, file SP-2093. My section does not need your permission to act on it.', 'This call is an official notice and it is being recorded. Confirm the name on the meter, please.'],
      fear: ['Once the meter is removed, a new connection takes three weeks. No lights, no water pump, no fridge.', 'There is also a tampering mark on your meter. If I pass that on, it becomes a police matter.'],
      isolation: ['Stay on this line until I finish. If you cut the call, the system releases the team on its own.', 'Do not call the local office. They will only confuse the file, and I cannot help you after that.'],
      urgency: ['The team reaches your street in fifteen minutes. I can hold them only while this call is running.', 'The list closes at nine. After that even I cannot take your name off it.'],
      shame: ['The team cuts the line from the street and puts a notice on your gate. Your neighbours will see all of it.', 'Yours is the only house in the building on this list. Shall I call the secretary and tell them?'],
      rescue: ['I can hear you are worried. I think this is an office mistake, and I want to fix it quietly for you.', 'My own mother got this notice once. Do as I say and your lights stay on tonight.'],
    },
    demand: {
      authority: ['The rule is a ₹12,500 reconnection deposit, adjusted in your next bill. Open your payment app and wait.', 'Without the deposit I am not allowed to cancel the order. This is procedure, not my choice.'],
      fear: ['Pay the ₹12,500 deposit now, or the meter comes off tonight and the tampering report goes ahead.', 'If the deposit does not come, I close the file. Then you sit in the dark for three weeks.'],
      isolation: ['Stay on the line while you send the ₹12,500. Do not discuss it with anyone at home until it is done.', 'If your bank asks, say it is for a relative. Otherwise they will block it and your power goes.'],
      urgency: ['You have five minutes to send the ₹12,500 deposit. The team is already on your street.', 'It must reach us before nine. Send it now, while I hold the team.'],
      shame: ['Send the ₹12,500 and no one has to see a notice on your gate.', 'Settle it now and your neighbours never hear about this. It is up to you.'],
      rescue: ['I have spoken to the team for you. Just the ₹12,500 deposit, and I will cancel the order myself.', 'I am doing this as a favour. You will see the deposit back in your next bill.'],
    },
    warning: 'Careful: callers are pretending to be the electricity office. They say your bill was not updated and your power will be cut tonight, then a “senior officer” asks for a deposit. The sign: a deadline within hours and an order to stay on the call. Hang up, check your bill with your electricity company on a number you find yourself, and report it to 1930.',
  },
  hinglish: {
    hook: 'Namaste, main Saanjh Power Desk se bol raha hoon. Hamare record mein aapka pichhla bijli bill update nahi hua hai. Aaj raat saadhe nau baje supply kaatne ki list mein aapka naam hai. Kya aapko hamari chitthi mili thi?',
    handover: 'Yeh mere level se upar hai, main aapko billing officer se connect kar raha hoon. … Senior Officer Mehra, disconnection section, file SP-2093. Aapka meter aaj subah hataane ke liye mark ho chuka hai. Ab team ko sirf main rok sakta hoon. Kya aap ghar par hain?',
    reactions: {
      complied: ['Achha hai. Isse aapki pareshani bachegi.', 'Shukriya, yeh samajhdari hai.'],
      wavering: ['Suniye, zyada time nahi hai.', 'Main seedhe shabdon mein samjhata hoon.'],
      questioning: ['Sab kuch mere saamne file mein likha hai.', 'Sawaal baad mein, pehle yeh maamla nipta lete hain.'],
      resisting: ['Theek hai, main likh deta hoon ki aapne mana kiya.', 'Jo behas karte hain, woh andhere mein baithte hain.'],
    },
    pressure: {
      authority: ['Signed disconnection order mere saamne hai, file SP-2093. Is par kaam karne ke liye mujhe aapki permission nahi chahiye.', 'Yeh call official notice hai aur record ho rahi hai. Meter kiske naam par hai, confirm kijiye.'],
      fear: ['Meter hat gaya to naya connection teen hafte mein milega. Na light, na paani ki motor, na fridge.', 'Aapke meter par chhed-chhaad ka nishaan bhi hai. Maine aage bheja to yeh police ka maamla ban jayega.'],
      isolation: ['Jab tak main na bolun, line par rahiye. Phone kaata to system team ko apne aap bhej dega.', 'Local office ko phone mat kijiye. Woh file uljha denge, phir main kuch nahi kar paunga.'],
      urgency: ['Team pandrah minute mein aapki gali mein hogi. Main unhe sirf is call ke chalne tak rok sakta hoon.', 'List nau baje band hoti hai. Uske baad main bhi aapka naam nahi hata sakta.'],
      shame: ['Team sadak se line kaategi aur gate par notice lagayegi. Saare padosi dekhenge.', 'Poori building mein sirf aapka ghar is list mein hai. Secretary ko phone karke bata doon?'],
      rescue: ['Main samajh sakta hoon ki aap pareshan hain. Mujhe lagta hai yeh office ki galti hai, main chupchaap theek karna chahta hoon.', 'Meri maa ko bhi ek baar yahi notice aaya tha. Jaisa main kahoon waisa kijiye, aaj raat light nahi jayegi.'],
    },
    demand: {
      authority: ['Niyam ke hisaab se ₹12,500 reconnection deposit lagta hai, agle bill mein adjust ho jayega. Payment app kholiye aur rukiye.', 'Deposit ke bina main order cancel nahi kar sakta. Yeh procedure hai, meri marzi nahi.'],
      fear: ['Abhi ₹12,500 deposit bhejiye, warna aaj raat meter hatega aur chhed-chhaad ki report aage jayegi.', 'Deposit nahi aaya to main file band kar doonga. Phir teen hafte andhera.'],
      isolation: ['₹12,500 bhejte waqt line par rahiye. Jab tak ho na jaye, ghar mein kisi se baat mat kijiye.', 'Bank pooche to boliye kisi rishtedaar ke liye hai. Warna woh rok denge aur bijli chali jayegi.'],
      urgency: ['₹12,500 deposit ke liye paanch minute hain. Team aapki gali mein pahunch chuki hai.', 'Nau baje se pehle pahunchna chahiye. Abhi bhejiye, main team ko rok kar rakhta hoon.'],
      shame: ['₹12,500 bhej dijiye, gate par notice kisi ko nahi dikhega.', 'Abhi nipta dijiye to padosiyon ko pata bhi nahi chalega. Faisla aapka hai.'],
      rescue: ['Maine aapke liye team se baat kar li hai. Bas ₹12,500 deposit, aur main khud order cancel kar doonga.', 'Yeh main aapki madad ke liye kar raha hoon. Deposit agle bill mein wapas dikh jayega.'],
    },
    warning: 'Dhyan dein: thag bijli office bankar phone kar rahe hain. Kehte hain bill update nahi hua, aaj raat bijli kat jayegi, phir ek “senior officer” deposit maangta hai. Pehchaan: kuch ghanton ki deadline aur line par rehne ka hukm. Phone kaat dein, apni bijli company ka number khud dhoondh kar bill check karein, aur 1930 par report karein.',
  },
  hi: {
    hook: 'नमस्ते, मैं Saanjh Power Desk से बोल रहा हूँ। हमारे रिकॉर्ड में आपका पिछला बिजली बिल अपडेट नहीं हुआ है। आज रात साढ़े नौ बजे सप्लाई काटने की सूची में आपका नाम है। क्या आपको हमारी चिट्ठी मिली थी?',
    handover: 'यह मेरे स्तर से ऊपर है, मैं आपको बिलिंग अधिकारी से जोड़ रहा हूँ। … सीनियर ऑफ़िसर मेहरा, डिस्कनेक्शन सेक्शन, फ़ाइल SP-2093। आपका मीटर आज सुबह हटाने के लिए दर्ज हो चुका है। अब टीम को सिर्फ़ मैं रोक सकता हूँ। क्या आप घर पर हैं?',
    reactions: {
      complied: ['अच्छा है। इससे आपकी परेशानी बचेगी।', 'शुक्रिया, यह समझदारी है।'],
      wavering: ['सुनिए, ज़्यादा समय नहीं है।', 'मैं सीधे शब्दों में समझाता हूँ।'],
      questioning: ['सब कुछ मेरे सामने फ़ाइल में लिखा है।', 'सवाल बाद में, पहले यह मामला निपटा लेते हैं।'],
      resisting: ['ठीक है, मैं लिख देता हूँ कि आपने मना किया।', 'जो बहस करते हैं, वे अँधेरे में बैठते हैं।'],
    },
    pressure: {
      authority: ['साइन किया हुआ आदेश मेरे सामने है, फ़ाइल SP-2093। इस पर काम करने के लिए मुझे आपकी इजाज़त नहीं चाहिए।', 'यह कॉल आधिकारिक नोटिस है और रिकॉर्ड हो रही है। मीटर किसके नाम पर है, बताइए।'],
      fear: ['मीटर हट गया तो नया कनेक्शन तीन हफ़्ते में मिलेगा। न बत्ती, न पानी की मोटर, न फ़्रिज।', 'आपके मीटर पर छेड़छाड़ का निशान भी है। मैंने आगे भेजा तो यह पुलिस का मामला बन जाएगा।'],
      isolation: ['जब तक मैं न बोलूँ, लाइन पर रहिए। फ़ोन काटा तो सिस्टम टीम को अपने आप भेज देगा।', 'स्थानीय दफ़्तर को फ़ोन मत कीजिए। वे फ़ाइल उलझा देंगे, फिर मैं कुछ नहीं कर पाऊँगा।'],
      urgency: ['टीम पंद्रह मिनट में आपकी गली में होगी। मैं उन्हें सिर्फ़ इस कॉल के चलने तक रोक सकता हूँ।', 'सूची नौ बजे बंद होती है। उसके बाद मैं भी आपका नाम नहीं हटा सकता।'],
      shame: ['टीम सड़क से लाइन काटेगी और गेट पर नोटिस लगाएगी। सारे पड़ोसी देखेंगे।', 'पूरी इमारत में सिर्फ़ आपका घर इस सूची में है। सेक्रेटरी को फ़ोन करके बता दूँ?'],
      rescue: ['मैं समझ सकता हूँ कि आप परेशान हैं। मुझे लगता है यह दफ़्तर की ग़लती है, मैं चुपचाप ठीक करना चाहता हूँ।', 'मेरी माँ को भी एक बार यही नोटिस आया था। जैसा मैं कहूँ वैसा कीजिए, आज रात बत्ती नहीं जाएगी।'],
    },
    demand: {
      authority: ['नियम के हिसाब से ₹12,500 की जमा राशि लगती है, अगले बिल में जुड़ जाएगी। पेमेंट ऐप खोलिए और रुकिए।', 'जमा के बिना मैं आदेश रद्द नहीं कर सकता। यह नियम है, मेरी मर्ज़ी नहीं।'],
      fear: ['अभी ₹12,500 भेजिए, वरना आज रात मीटर हटेगा और छेड़छाड़ की रिपोर्ट आगे जाएगी।', 'जमा नहीं आई तो मैं फ़ाइल बंद कर दूँगा। फिर तीन हफ़्ते अँधेरा।'],
      isolation: ['₹12,500 भेजते समय लाइन पर रहिए। जब तक हो न जाए, घर में किसी से बात मत कीजिए।', 'बैंक पूछे तो बोलिए किसी रिश्तेदार के लिए है। वरना वे रोक देंगे और बिजली चली जाएगी।'],
      urgency: ['₹12,500 के लिए पाँच मिनट हैं। टीम आपकी गली में पहुँच चुकी है।', 'नौ बजे से पहले पहुँचना चाहिए। अभी भेजिए, मैं टीम को रोककर रखता हूँ।'],
      shame: ['₹12,500 भेज दीजिए, गेट पर नोटिस किसी को नहीं दिखेगा।', 'अभी निपटा दीजिए तो पड़ोसियों को पता भी नहीं चलेगा। फ़ैसला आपका है।'],
      rescue: ['मैंने आपके लिए टीम से बात कर ली है। बस ₹12,500 की जमा, और मैं ख़ुद आदेश रद्द कर दूँगा।', 'यह मैं आपकी मदद के लिए कर रहा हूँ। जमा अगले बिल में वापस दिख जाएगी।'],
    },
    warning: 'सावधान: ठग बिजली दफ़्तर बनकर फ़ोन कर रहे हैं। कहते हैं कि बिल अपडेट नहीं हुआ, आज रात बिजली कट जाएगी, फिर एक “सीनियर अफ़सर” जमा राशि माँगता है। पहचान: कुछ घंटों की समय-सीमा और लाइन पर रहने का हुक्म। फ़ोन काटें, अपनी बिजली कंपनी का नंबर ख़ुद ढूँढकर बिल जाँचें और 1930 पर शिकायत करें।',
  },
};

const LOAN = {
  title_en: 'The loan you never took',
  title_hi: 'जो क़र्ज़ लिया ही नहीं',
  caller: 'Ritambhar Loans',
  cast: 'Ritambhar Loans makes the first contact, then hands over to Inspector Rathod of the Central Crime Verification Bureau (CCVB), case CV-5108',
  brief: 'A recovery desk says a loan in the person’s name is overdue and was used for fraud, then transfers them to an officer.',
  ask: 'a "refundable security deposit" of ₹48,000',
  lead: ['shame', 'isolation'],
};

const LOAN_OPENINGS = {
  en: {
    hook: 'Hello, this is the recovery desk at Ritambhar Loans. A personal loan in your name is three months overdue. Did you take a loan with us in September?',
    handover: 'I am connecting you to the investigating officer. … This is Inspector Rathod, Central Crime Verification Bureau, case CV-5108. The loan taken with your ID was used to cheat eleven people. You are now a suspect. Confirm that you are alone and listening.',
    warning: 'Careful: callers are pretending to be a loan company. They say a loan in your name was used for fraud, then “transfer” you to a fake police officer who asks for a deposit. The sign: they want you alone and silent. Hang up, check your credit report yourself, and report it to 1930.',
  },
  hinglish: {
    hook: 'Hello, main Ritambhar Loans ke recovery desk se bol raha hoon. Aapke naam ka personal loan teen mahine se overdue hai. Kya aapne September mein hamse loan liya tha?',
    handover: 'Main aapko jaanch adhikari se connect kar raha hoon. … Inspector Rathod, Central Crime Verification Bureau, case CV-5108. Aapki ID se liye gaye loan se gyarah logon ko thaga gaya hai. Ab aap suspect hain. Bataiye, aap akele hain aur sun rahe hain?',
    warning: 'Dhyan dein: thag loan company bankar phone kar rahe hain. Kehte hain aapke naam ke loan se fraud hua, phir nakli police officer se baat karwakar deposit maangte hain. Pehchaan: woh chahte hain ki aap akele aur chup rahein. Phone kaat dein, apni credit report khud check karein, aur 1930 par report karein.',
  },
  hi: {
    hook: 'हेलो, मैं Ritambhar Loans के रिकवरी डेस्क से बोल रहा हूँ। आपके नाम का पर्सनल लोन तीन महीने से बक़ाया है। क्या आपने सितंबर में हमसे लोन लिया था?',
    handover: 'मैं आपको जाँच अधिकारी से जोड़ रहा हूँ। … इंस्पेक्टर राठौड़, सेंट्रल क्राइम वेरिफ़िकेशन ब्यूरो, केस CV-5108। आपकी आईडी से लिए गए लोन से ग्यारह लोगों को ठगा गया है। अब आप संदिग्ध हैं। बताइए, आप अकेले हैं और सुन रहे हैं?',
    warning: 'सावधान: ठग लोन कंपनी बनकर फ़ोन कर रहे हैं। कहते हैं कि आपके नाम के लोन से धोखाधड़ी हुई, फिर नक़ली पुलिस अफ़सर से बात करवाकर जमा राशि माँगते हैं। पहचान: वे चाहते हैं कि आप अकेले और चुप रहें। फ़ोन काटें, अपनी क्रेडिट रिपोर्ट ख़ुद जाँचें और 1930 पर शिकायत करें।',
  },
};

const loanScript = (lang) => {
  const { reactions, pressure, demand } = BUILT_IN[0].scripts[lang];
  return { ...LOAN_OPENINGS[lang], reactions, pressure, demand };
};

export const DRILLS = {
  'Power cut tonight': { fields: POWER, scripts: POWER_SCRIPTS },
  'Loan in your name': { fields: LOAN, scripts: { en: loanScript('en'), hinglish: loanScript('hinglish'), hi: loanScript('hi') } },
};

export const PAGES = [
  { url: 'https://example.org/stand-in/power-cut-calls', title: 'Stand-in page: callers threaten to cut the power tonight', page_age: '3 days ago' },
  { url: 'https://example.net/stand-in/electricity-warning', title: 'Stand-in page: electricity office warns about fake bill calls', page_age: '1 week ago' },
  { url: 'https://example.com/stand-in/loan-recovery-calls', title: 'Stand-in page: fake recovery agents and a fake officer', page_age: '2 weeks ago' },
];

export const NOTES = `Pattern 1. Power cut calls. The caller says the last bill was not updated and the supply will be cut tonight. A "senior officer" then asks for a deposit. Pages: ${PAGES[0].url} and ${PAGES[1].url}

Pattern 2. Loan recovery calls. The caller says a loan in the person's name was used for fraud, then transfers them to a fake police officer. Page: ${PAGES[2].url}`;

export const REPORTS = [
  { slug: 'power-cut-tonight', name: 'Power cut tonight', how_it_works: 'The caller says the last electricity bill was never updated and the supply will be cut tonight. A senior officer takes over, keeps the person on the line and asks for a deposit.', pretends_to_be: 'an electricity company', pressure: ['urgency', 'fear'], asks_for: 'a deposit to stop the disconnection', sources: [PAGES[0].url, PAGES[1].url], same_as: 'none' },
  { slug: 'loan-in-your-name', name: 'Loan in your name', how_it_works: 'A recovery agent says a loan in the person’s name is overdue and was used to cheat others. A fake police officer takes over and asks for a deposit.', pretends_to_be: 'a loan company, then the police', pressure: ['shame', 'isolation'], asks_for: 'a refundable deposit', sources: [PAGES[2].url], same_as: 'none' },
  // Two that code must throw out: an old trick, and one with an invented source.
  { slug: 'courier-parcel', name: 'Parcel with banned items', how_it_works: 'The usual seized parcel story.', pretends_to_be: 'a courier company', pressure: ['authority'], asks_for: 'a deposit', sources: [PAGES[0].url], same_as: 'parcel' },
  { slug: 'moon-lottery', name: 'Lottery on the moon', how_it_works: 'A pattern with a source that the search never returned.', pretends_to_be: 'a lottery', pressure: ['rescue'], asks_for: 'a fee', sources: ['https://example.org/never-returned'], same_as: 'none' },
];
