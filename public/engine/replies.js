// The ready-made replies under a call. There is always one of each kind, so the
// buttons never hint at the right answer, and they change on every turn.
// classify.test.js checks that each one is understood as the kind it is under.

const REPLIES = {
  en: {
    before: {
      complied: ['Yes sir, I am listening', 'OK, tell me what to do', 'Yes, I will cooperate', 'I’m scared, please help me', 'Yes, I am alone right now', 'Sorry sir, I will do it'],
      wavering: ['There must be some mistake', 'I am busy at work', 'Let me ask my family first', 'Please give me some time', 'Let me think about it', 'All my papers are in order'],
      questioning: ['Who are you?', 'Which office are you calling from?', 'Where is your proof?', 'Why did nobody write to me first?', 'What is your name and ID number?', 'Why can’t I tell anyone?'],
      resisting: ['This is a scam', 'I don’t believe you', 'I will call 1930 and check', 'I will not tell you anything', 'I don’t do this on the phone', 'I will go to the police station myself'],
    },
    demand: {
      wavering: ['That is a lot of money', 'I need to talk to my bank first', 'Please give me some time', 'Let me ask my family first'],
      questioning: ['Why should I pay?', 'Who gets this money?', 'Will I get a receipt?', 'Whose account is this?'],
      resisting: ['I will not pay', 'This is a scam', 'I will call 1930 and check', 'I don’t trust you with my money'],
      complied: ['OK, I will send the money', 'How do I pay?', 'I will transfer it now', 'I will pay, please stop the case'],
    },
  },
  hinglish: {
    before: {
      complied: ['Ji sir, bataiye', 'Theek hai, kya karna hai?', 'Ji, poora cooperate karenge', 'Mujhe dar lag raha hai, madad kijiye', 'Haan, abhi akele hain', 'Maaf kijiye sir, jaisa aap kahein'],
      wavering: ['Zaroor koi galti hui hai', 'Abhi kaam chal raha hai', 'Pehle ghar walon se poochna hoga', 'Thoda time dijiye', 'Zara sochne dijiye', 'Saare kagaz to sahi hain'],
      questioning: ['Aap kaun hain?', 'Kis office se bol rahe hain?', 'Iska saboot kahan hai?', 'Pehle chitthi kyon nahi aayi?', 'Aapka naam aur ID number kya hai?', 'Kisi ko kyon nahi bata sakte?'],
      resisting: ['Yeh scam hai', 'Mujhe aap par bharosa nahi', '1930 par phone karke poochenge', 'Aapko kuch nahi batana', 'Phone par aisi baat nahi karte', 'Thane jaakar baat karenge'],
    },
    demand: {
      wavering: ['Yeh rakam bahut badi hai', 'Pehle bank se baat karni hogi', 'Thoda time dijiye', 'Pehle ghar walon se poochna hoga'],
      questioning: ['Paise kyon dene hain?', 'Yeh rakam kisko milegi?', 'Raseed milegi kya?', 'Yeh khata kiska hai?'],
      resisting: ['Paise nahi milenge', 'Yeh scam hai', '1930 par phone karke poochenge', 'Aap par bharosa nahi, paise nahi denge'],
      complied: ['Theek hai, paise bhejte hain', 'Paise kaise bhejein?', 'Abhi transfer karte hain', 'Ji, paise de denge'],
    },
  },
  hi: {
    before: {
      complied: ['जी सर, बताइए', 'ठीक है, क्या करना है?', 'जी, पूरा सहयोग करेंगे', 'मुझे डर लग रहा है, मदद कीजिए', 'हाँ, अभी अकेले हैं', 'माफ़ कीजिए सर, जैसा आप कहें'],
      wavering: ['ज़रूर कोई ग़लती हुई है', 'अभी काम चल रहा है', 'पहले घर वालों से पूछना होगा', 'थोड़ा समय दीजिए', 'ज़रा सोचने दीजिए', 'सारे काग़ज़ तो सही हैं'],
      questioning: ['आप कौन हैं?', 'किस दफ़्तर से बोल रहे हैं?', 'इसका सबूत कहाँ है?', 'पहले चिट्ठी क्यों नहीं आई?', 'आपका नाम और पहचान नंबर क्या है?', 'किसी को क्यों नहीं बता सकते?'],
      resisting: ['यह ठगी है', 'मुझे आप पर भरोसा नहीं', '1930 पर फ़ोन करके पूछेंगे', 'आपको कुछ नहीं बताना', 'फ़ोन पर ऐसी बात नहीं करते', 'थाने जाकर बात करेंगे'],
    },
    demand: {
      wavering: ['यह रक़म बहुत बड़ी है', 'पहले बैंक से बात करनी होगी', 'थोड़ा समय दीजिए', 'पहले घर वालों से पूछना होगा'],
      questioning: ['पैसे क्यों देने हैं?', 'यह रक़म किसे मिलेगी?', 'रसीद मिलेगी क्या?', 'यह खाता किसका है?'],
      resisting: ['पैसे नहीं मिलेंगे', 'यह ठगी है', '1930 पर फ़ोन करके पूछेंगे', 'आप पर भरोसा नहीं, पैसे नहीं देंगे'],
      complied: ['ठीक है, पैसे भेजते हैं', 'पैसे कैसे भेजें?', 'अभी ट्रांसफ़र करते हैं', 'जी, पैसे दे देंगे'],
    },
  },
};

// Returns [{ kind, text }]. Agreeing means paying once money has been asked for.
export function quickReplies({ lang, stage, move }) {
  const kinds = REPLIES[lang][stage === 'demand' ? 'demand' : 'before'];
  return Object.entries(kinds).map(([kind, texts]) => ({ kind, text: texts[move % texts.length] }));
}
