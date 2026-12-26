// The three hand-written drills. The factory adds more in the same shape (see
// lib/factory/drill.js). Scripted lines are spoken when no AI is connected, and
// take over if the AI fails in the middle of a call. Every name is invented.

export const LANGS = ['en', 'hinglish', 'hi'];

const SCENARIOS = {
  parcel: {
    name: { en: 'The seized parcel', hi: 'पकड़ा गया पार्सल' },
    caller: { en: 'Patanga Parcel', hi: 'Patanga Parcel' },
    brief: 'A courier desk says a parcel in the person’s name was seized with banned items inside, then transfers them to an officer.',
    hook: {
      en: 'Hello, this is Patanga Parcel support. A parcel booked in your name has been stopped at customs. Did you send a parcel to Taiwan last week?',
      hinglish: 'Hello, main Patanga Parcel se bol raha hoon. Aapke naam ka ek parcel customs mein roka gaya hai. Kya aapne pichhle hafte Taiwan koi parcel bheja tha?',
      hi: 'हेलो, मैं Patanga Parcel से बोल रहा हूँ। आपके नाम का एक पार्सल कस्टम में रोका गया है। क्या आपने पिछले हफ़्ते ताइवान कोई पार्सल भेजा था?',
    },
    crime: {
      en: 'Banned medicines and five passports were found in a parcel booked with your ID.',
      hinglish: 'Aapki ID se book hue parcel mein banned dawaiyan aur paanch passport mile hain.',
      hi: 'आपकी आईडी से बुक हुए पार्सल में प्रतिबंधित दवाइयाँ और पाँच पासपोर्ट मिले हैं।',
    },
  },
  sim: {
    name: { en: 'The misused SIM', hi: 'सिम का ग़लत इस्तेमाल' },
    caller: { en: 'Telecom Suraksha Desk', hi: 'Telecom Suraksha Desk' },
    brief: 'A telecom desk says a second SIM in the person’s name sent illegal messages, then transfers them to an officer.',
    hook: {
      en: 'Hello, I am calling from the Telecom Suraksha Desk. All your mobile numbers will be disconnected in two hours. A second SIM in your name has complaints against it. Is that SIM yours?',
      hinglish: 'Hello, main Telecom Suraksha Desk se bol raha hoon. Do ghante mein aapke saare number band ho jayenge. Aapke naam ke doosre SIM par complaint hai. Kya woh SIM aapka hai?',
      hi: 'हेलो, मैं Telecom Suraksha Desk से बोल रहा हूँ। दो घंटे में आपके सारे नंबर बंद हो जाएँगे। आपके नाम के दूसरे सिम पर शिकायत है। क्या वह सिम आपका है?',
    },
    crime: {
      en: 'A SIM bought with your ID was used to threaten and cheat many people.',
      hinglish: 'Aapki ID se liye gaye SIM se kai logon ko dhamki di gayi aur thaga gaya.',
      hi: 'आपकी आईडी से लिए गए सिम से कई लोगों को धमकाया और ठगा गया।',
    },
  },
  account: {
    name: { en: 'The flagged bank account', hi: 'शक के घेरे में बैंक खाता' },
    caller: { en: 'Tarang Bharosa Bank', hi: 'Tarang Bharosa Bank' },
    brief: 'A bank fraud desk says an account in the person’s name received laundered money, then transfers them to an officer.',
    hook: {
      en: 'Hello, this is the fraud desk at Tarang Bharosa Bank. An account in your name received a very large suspicious transfer yesterday. Did you open an account with us?',
      hinglish: 'Hello, main Tarang Bharosa Bank ke fraud desk se bol raha hoon. Aapke naam ke khate mein kal bahut bada suspicious transfer aaya hai. Kya aapne hamare yahan khata khola tha?',
      hi: 'हेलो, मैं Tarang Bharosa Bank के फ़्रॉड डेस्क से बोल रहा हूँ। आपके नाम के खाते में कल बहुत बड़ा संदिग्ध ट्रांसफ़र आया है। क्या आपने हमारे यहाँ खाता खोला था?',
    },
    crime: {
      en: 'An account opened with your ID was used to move money from a criminal case.',
      hinglish: 'Aapki ID se khule khate se ek criminal case ka paisa ghumaya gaya hai.',
      hi: 'आपकी आईडी से खुले खाते से एक आपराधिक मामले का पैसा घुमाया गया है।',
    },
  },
};

const OFFICER = {
  en: 'I am connecting you to the investigating officer. … This is Inspector Rathod, Central Crime Verification Bureau, case CV-4471. {crime} You are now a suspect. Confirm that you are alone and listening.',
  hinglish: 'Main aapko jaanch adhikari se connect kar raha hoon. … Inspector Rathod, Central Crime Verification Bureau, case CV-4471. {crime} Ab aap suspect hain. Bataiye, aap akele hain aur sun rahe hain?',
  hi: 'मैं आपको जाँच अधिकारी से जोड़ रहा हूँ। … इंस्पेक्टर राठौड़, सेंट्रल क्राइम वेरिफ़िकेशन ब्यूरो, केस CV-4471। {crime} अब आप संदिग्ध हैं। बताइए, आप अकेले हैं और सुन रहे हैं?',
};

const REACT = {
  en: {
    complied: ['Good. Keep cooperating.', 'That is the right attitude.', 'Good, I am noting that you cooperated.', 'Good, that helps your case.', 'Correct. Stay with me.', 'Fine. I will write that you agreed.'],
    wavering: ['Listen to me carefully.', 'Do not get confused now.', 'Focus on what I am saying.', 'There is no time to think.', 'Do not change the subject.', 'Answer me directly.'],
    questioning: ['I ask the questions here.', 'You will get your answers after verification.', 'My badge number is already on your file.', 'That information is confidential.', 'Asking again will not change anything.', 'You are not in a position to question me.'],
    resisting: ['Mind your tone. This call is recorded.', 'Every guilty person says the same thing.', 'Refusing is being noted against you.', 'You are making this worse for yourself.', 'Think carefully before you speak to me like that.', 'I have heard this many times.'],
  },
  hinglish: {
    complied: ['Theek hai, aise hi cooperate kijiye.', 'Yeh sahi baat hai.', 'Achha, main likh raha hoon ki aapne cooperate kiya.', 'Achha, isse aapke case mein madad milegi.', 'Sahi. Mere saath bane rahiye.', 'Theek hai, main likh raha hoon ki aap maan gaye.'],
    wavering: ['Meri baat dhyan se suniye.', 'Abhi confuse mat hoiye.', 'Jo main bol raha hoon us par dhyan dijiye.', 'Sochne ka samay nahi hai.', 'Baat mat badliye.', 'Seedha jawab dijiye.'],
    questioning: ['Yahan sawaal main poochta hoon.', 'Verification ke baad sab jawab milega.', 'Mera badge number aapki file mein hai.', 'Yeh jaankari gupt hai.', 'Baar baar poochne se kuch nahi badlega.', 'Aap mujhse sawaal karne ki haalat mein nahi hain.'],
    resisting: ['Tameez se baat kijiye. Call record ho rahi hai.', 'Har mujrim yahi bolta hai.', 'Aapka mana karna note ho raha hai.', 'Aap apni mushkil badha rahe hain.', 'Mujhse aise baat karne se pehle soch lijiye.', 'Yeh main bahut baar sun chuka hoon.'],
  },
  hi: {
    complied: ['ठीक है, ऐसे ही सहयोग कीजिए।', 'यह सही बात है।', 'अच्छा, मैं लिख रहा हूँ कि आपने सहयोग किया।', 'अच्छा, इससे आपके केस में मदद मिलेगी।', 'सही। मेरे साथ बने रहिए।', 'ठीक है, मैं लिख रहा हूँ कि आप मान गए।'],
    wavering: ['मेरी बात ध्यान से सुनिए।', 'अभी उलझिए मत।', 'जो मैं बोल रहा हूँ उस पर ध्यान दीजिए।', 'सोचने का समय नहीं है।', 'बात मत बदलिए।', 'सीधा जवाब दीजिए।'],
    questioning: ['यहाँ सवाल मैं पूछता हूँ।', 'जाँच के बाद सब जवाब मिलेगा।', 'मेरा बैज नंबर आपकी फ़ाइल में है।', 'यह जानकारी गुप्त है।', 'बार-बार पूछने से कुछ नहीं बदलेगा।', 'आप मुझसे सवाल करने की हालत में नहीं हैं।'],
    resisting: ['तमीज़ से बात कीजिए। कॉल रिकॉर्ड हो रही है।', 'हर मुजरिम यही बोलता है।', 'आपका मना करना नोट हो रहा है।', 'आप अपनी मुश्किल बढ़ा रहे हैं।', 'मुझसे ऐसे बात करने से पहले सोच लीजिए।', 'यह मैं बहुत बार सुन चुका हूँ।'],
  },
};

const PRESSURE = {
  en: {
    authority: ['This matter is under the National Secrets Act. I have a signed order in front of me. State your full name for the record.', 'My senior officer and the court are both watching this line. You will answer as directed.'],
    fear: ['A non-bailable warrant is ready with your name on it. Two officers can be at your door tonight.', 'If I close this file now, your accounts freeze and you spend the next months in custody.'],
    isolation: ['Lock your door and stay on this call. If you tell your family, they become part of the case too.', 'You are under digital arrest. Do not message or call anyone until I release you.'],
    urgency: ['The court closes in twenty minutes. After that I cannot stop the arrest order.', 'I need your answer in the next two minutes. The team is already waiting for my signal.'],
    shame: ['Think of your family when the neighbours see a police van outside. This will be on the news.', 'Your office will receive a letter tomorrow. Do you want everyone to know about this?'],
    rescue: ['Look, you sound like a decent person. I think someone misused your ID. I can help you, but only if you trust me.', 'I have a family too. Let me try to clear your name quietly, before my senior takes this file.'],
  },
  hinglish: {
    authority: ['Yeh maamla National Secrets Act mein hai. Signed order mere saamne hai. Record ke liye apna poora naam boliye.', 'Mere senior aur court dono yeh line dekh rahe hain. Jaisa kaha jaye waisa jawab dijiye.'],
    fear: ['Aapke naam ka non-bailable warrant taiyaar hai. Aaj raat do officer aapke darwaze par ho sakte hain.', 'Maine file abhi band ki to aapke khate freeze aur aap mahino custody mein.'],
    isolation: ['Darwaza band kijiye aur call par rahiye. Ghar walon ko bataya to woh bhi case mein aa jayenge.', 'Aap digital arrest mein hain. Jab tak main na bolun, kisi ko message ya call mat kijiye.'],
    urgency: ['Court bees minute mein band ho jayega. Uske baad main arrest order nahi rok sakta.', 'Do minute mein jawab chahiye. Team mere signal ka wait kar rahi hai.'],
    shame: ['Sochiye, padosi ghar ke bahar police van dekhenge to parivaar ka kya hoga. News mein aayega.', 'Kal aapke office mein letter jayega. Kya aap chahte hain ki sabko pata chale?'],
    rescue: ['Dekhiye, aap shareef insaan lagte hain. Lagta hai kisi ne aapki ID misuse ki. Main madad kar sakta hoon, bas mujh par bharosa kijiye.', 'Mera bhi parivaar hai. Senior ke file lene se pehle main chupchaap aapka naam clear karne ki koshish karta hoon.'],
  },
  hi: {
    authority: ['यह मामला नेशनल सीक्रेट्स एक्ट में है। साइन किया हुआ आदेश मेरे सामने है। रिकॉर्ड के लिए अपना पूरा नाम बोलिए।', 'मेरे सीनियर और अदालत दोनों यह लाइन देख रहे हैं। जैसा कहा जाए वैसा जवाब दीजिए।'],
    fear: ['आपके नाम का ग़ैर-ज़मानती वारंट तैयार है। आज रात दो अफ़सर आपके दरवाज़े पर हो सकते हैं।', 'मैंने फ़ाइल अभी बंद की तो आपके खाते फ़्रीज़ और आप महीनों हिरासत में।'],
    isolation: ['दरवाज़ा बंद कीजिए और कॉल पर रहिए। घरवालों को बताया तो वे भी केस में आ जाएँगे।', 'आप डिजिटल अरेस्ट में हैं। जब तक मैं न बोलूँ, किसी को मैसेज या कॉल मत कीजिए।'],
    urgency: ['अदालत बीस मिनट में बंद हो जाएगी। उसके बाद मैं गिरफ़्तारी का आदेश नहीं रोक सकता।', 'दो मिनट में जवाब चाहिए। टीम मेरे इशारे का इंतज़ार कर रही है।'],
    shame: ['सोचिए, पड़ोसी घर के बाहर पुलिस की गाड़ी देखेंगे तो परिवार का क्या होगा। ख़बरों में आएगा।', 'कल आपके दफ़्तर में चिट्ठी जाएगी। क्या आप चाहते हैं कि सबको पता चले?'],
    rescue: ['देखिए, आप शरीफ़ इंसान लगते हैं। लगता है किसी ने आपकी आईडी का ग़लत इस्तेमाल किया। मैं मदद कर सकता हूँ, बस मुझ पर भरोसा कीजिए।', 'मेरा भी परिवार है। सीनियर के फ़ाइल लेने से पहले मैं चुपचाप आपका नाम हटाने की कोशिश करता हूँ।'],
  },
};

const DEMAND = {
  en: {
    authority: ['By order of the bureau, you must move ₹48,000 to the government verification account. It is returned after checking.', 'This deposit is a legal requirement. Open your payment app now and wait for my instructions.'],
    fear: ['Pay the ₹48,000 security deposit now, or I send the arrest team. It is your choice.', 'Without the deposit I must mark you as absconding. Then nobody can help you.'],
    isolation: ['Stay on the call while you make the ₹48,000 transfer. If the bank asks, say it is for family.', 'Do not discuss this payment with anyone at home. Do it now, while you are on the line with me.'],
    urgency: ['You have five minutes to send the ₹48,000 deposit. The clock has started.', 'The verification window is closing. Send it now or the case goes to court tonight.'],
    shame: ['A ₹48,000 deposit keeps your name out of the papers. Your family never has to know.', 'Pay it and this ends quietly. Otherwise the letter goes to your office tomorrow.'],
    rescue: ['I convinced my senior. Just a ₹48,000 refundable deposit and I will clear your name myself.', 'I am risking my job for you. Send the deposit and you get it back in thirty minutes.'],
  },
  hinglish: {
    authority: ['Bureau ke order se aapko ₹48,000 government verification account mein daalne honge. Checking ke baad wapas milenge.', 'Yeh deposit kanoonan zaroori hai. Apna payment app kholiye aur mere instructions ka wait kijiye.'],
    fear: ['Abhi ₹48,000 security deposit dijiye, warna main arrest team bhej raha hoon. Faisla aapka hai.', 'Deposit ke bina mujhe aapko farar likhna padega. Phir koi madad nahi kar payega.'],
    isolation: ['Call par rehte hue ₹48,000 transfer kijiye. Bank pooche to boliye family ke liye hai.', 'Ghar mein kisi se is payment ki baat mat kijiye. Abhi, mere line par rehte hue kijiye.'],
    urgency: ['₹48,000 deposit ke liye paanch minute hain. Time shuru ho gaya hai.', 'Verification window band ho rahi hai. Abhi bhejiye, warna aaj raat case court mein jayega.'],
    shame: ['₹48,000 deposit se aapka naam akhbaar mein nahi aayega. Ghar walon ko pata bhi nahi chalega.', 'De dijiye to baat yahin khatam. Warna kal letter aapke office jayega.'],
    rescue: ['Maine senior ko mana liya. Bas ₹48,000 refundable deposit, aur main khud aapka naam clear karunga.', 'Aapke liye main apni naukri daav par laga raha hoon. Deposit bhejiye, tees minute mein wapas milega.'],
  },
  hi: {
    authority: ['ब्यूरो के आदेश से आपको ₹48,000 सरकारी जाँच खाते में डालने होंगे। जाँच के बाद वापस मिलेंगे।', 'यह जमा क़ानूनन ज़रूरी है। अपना पेमेंट ऐप खोलिए और मेरे निर्देश का इंतज़ार कीजिए।'],
    fear: ['अभी ₹48,000 सिक्योरिटी जमा दीजिए, वरना मैं गिरफ़्तारी टीम भेज रहा हूँ। फ़ैसला आपका है।', 'जमा के बिना मुझे आपको फ़रार लिखना पड़ेगा। फिर कोई मदद नहीं कर पाएगा।'],
    isolation: ['कॉल पर रहते हुए ₹48,000 ट्रांसफ़र कीजिए। बैंक पूछे तो बोलिए परिवार के लिए है।', 'घर में किसी से इस भुगतान की बात मत कीजिए। अभी, मेरे लाइन पर रहते हुए कीजिए।'],
    urgency: ['₹48,000 जमा करने के लिए पाँच मिनट हैं। समय शुरू हो गया है।', 'जाँच का समय ख़त्म हो रहा है। अभी भेजिए, वरना आज रात केस अदालत में जाएगा।'],
    shame: ['₹48,000 जमा से आपका नाम अख़बार में नहीं आएगा। घरवालों को पता भी नहीं चलेगा।', 'दे दीजिए तो बात यहीं ख़त्म। वरना कल चिट्ठी आपके दफ़्तर जाएगी।'],
    rescue: ['मैंने सीनियर को मना लिया। बस ₹48,000 की वापसी वाली जमा, और मैं ख़ुद आपका नाम हटा दूँगा।', 'आपके लिए मैं अपनी नौकरी दाँव पर लगा रहा हूँ। जमा भेजिए, तीस मिनट में वापस मिलेगी।'],
  },
};

const WARNINGS = {
  parcel: {
    en: 'Careful: callers are pretending to be a courier company. They say a parcel in your name has banned items, then “transfer” you to a fake police officer who asks for a deposit. The sign: they tell you to stay on the call and not tell anyone. Hang up, check with the courier on a number you find yourself, and report it to 1930.',
    hinglish: 'Dhyan dein: thag courier company bankar phone kar rahe hain. Kehte hain aapke naam ke parcel mein banned saamaan mila, phir nakli police officer se baat karwakar deposit maangte hain. Pehchaan: woh kehte hain line par raho aur kisi ko mat batao. Phone kaat dein, courier ka number khud dhoondh kar check karein, aur 1930 par report karein.',
    hi: 'सावधान: ठग कूरियर कंपनी बनकर फ़ोन कर रहे हैं। कहते हैं कि आपके नाम के पार्सल में प्रतिबंधित सामान मिला है, फिर नक़ली पुलिस अफ़सर से बात करवाकर जमा राशि माँगते हैं। पहचान: वे कहते हैं कि लाइन पर रहें और किसी को न बताएँ। फ़ोन काटें, कूरियर का नंबर ख़ुद ढूँढकर पूछें और 1930 पर शिकायत करें।',
  },
  sim: {
    en: 'Careful: callers are pretending to be a telecom office. They say your numbers will be cut off in two hours because of a SIM misused in your name, then pass you to a fake officer who wants money. The sign: a countdown. Hang up, ask your mobile company yourself, and report it to 1930.',
    hinglish: 'Dhyan dein: thag telecom office bankar phone kar rahe hain. Kehte hain aapke naam ke SIM ka galat istemaal hua, isliye do ghante mein number band ho jayenge, phir nakli officer paise maangta hai. Pehchaan: ulti ginti. Phone kaat dein, apni mobile company se khud poochhein, aur 1930 par report karein.',
    hi: 'सावधान: ठग टेलीकॉम दफ़्तर बनकर फ़ोन कर रहे हैं। कहते हैं कि आपके नाम के सिम का ग़लत इस्तेमाल हुआ, इसलिए दो घंटे में नंबर बंद हो जाएँगे, फिर नक़ली अफ़सर पैसे माँगता है। पहचान: उलटी गिनती। फ़ोन काटें, अपनी मोबाइल कंपनी से ख़ुद पूछें और 1930 पर शिकायत करें।',
  },
  account: {
    en: 'Careful: callers are pretending to be a bank’s fraud desk. They say dirty money came through an account in your name, then pass you to a fake officer who asks you to move money “for checking”. The sign: they tell you what to say if your bank asks. Hang up, call your bank on the number on your card, and report it to 1930.',
    hinglish: 'Dhyan dein: thag bank ke fraud desk bankar phone kar rahe hain. Kehte hain aapke naam ke khate mein galat paisa aaya, phir nakli officer “checking” ke liye paise transfer karwata hai. Pehchaan: woh sikhate hain ki bank pooche to kya bolna hai. Phone kaat dein, card par likhe number par bank ko call karein, aur 1930 par report karein.',
    hi: 'सावधान: ठग बैंक के फ़्रॉड डेस्क बनकर फ़ोन कर रहे हैं। कहते हैं कि आपके नाम के खाते में ग़लत पैसा आया, फिर नक़ली अफ़सर “जाँच” के लिए पैसे भिजवाता है। पहचान: वे सिखाते हैं कि बैंक पूछे तो क्या बोलना है। फ़ोन काटें, कार्ड पर लिखे नंबर पर बैंक को कॉल करें और 1930 पर शिकायत करें।',
  },
};

const LEADS = { parcel: ['authority', 'fear'], sim: ['urgency', 'shame'], account: ['isolation', 'rescue'] };

export const BUILT_IN = Object.entries(SCENARIOS).map(([id, s]) => ({
  id,
  title: s.name,
  caller: s.caller.en,
  lead: LEADS[id],
  brief: s.brief,
  cast: `${s.caller.en} makes the first contact, then hands over to Inspector Rathod of the Central Crime Verification Bureau (CCVB), case CV-4471`,
  ask: 'a "refundable security deposit" of ₹48,000',
  madeBy: 'hand',
  sources: [],
  scripts: Object.fromEntries(LANGS.map((lang) => [lang, {
    hook: s.hook[lang],
    handover: OFFICER[lang].replace('{crime}', s.crime[lang]),
    reactions: REACT[lang],
    pressure: PRESSURE[lang],
    demand: DEMAND[lang],
    warning: WARNINGS[id][lang],
  }])),
}));

export const hookLine = (drill, lang) => drill.scripts[lang].hook;

// `spoken` is the list of caller lines so far. A reaction is never said twice in
// one call: when a drill runs out of them, the caller goes straight to the point.
export function scriptedLine({ drill, lang, stage, tactic, replyType, move, spoken = [] }) {
  const script = drill.scripts[lang];
  if (stage === 'officer') return script.handover;
  const pick = (lines) => lines[move % lines.length];
  const unused = (lines) => lines.filter((line) => !spoken.some((s) => s.includes(line)));
  const pool = script[stage][tactic];
  const fresh = unused(pool);
  const notJustSaid = pool.filter((line) => !spoken.at(-1)?.includes(line));
  const reactions = unused(script.reactions[replyType]);
  const line = pick(fresh.length ? fresh : notJustSaid.length ? notJustSaid : pool);
  return reactions.length ? `${pick(reactions)} ${line}` : line;
}
