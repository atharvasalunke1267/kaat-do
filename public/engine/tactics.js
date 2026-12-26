// The six pressure tactics the caller can use, and what each one looks like
// from the other side of the phone.

export const TACTICS = ['authority', 'fear', 'isolation', 'urgency', 'shame', 'rescue'];

export const TACTIC_INFO = {
  authority: {
    en: {
      name: 'Authority',
      tell: 'They used a rank, a badge or a case number to sound official.',
      door: 'Anyone can invent a case number or a staff ID. Hang up, then call the real office on a number you find yourself.',
      say: 'I will call the office myself. Goodbye.',
    },
    hi: {
      name: 'रौब',
      tell: 'उन्होंने असली लगने के लिए पद, बैज या केस नंबर बताया।',
      door: 'केस नंबर या स्टाफ़ आईडी कोई भी गढ़ सकता है। फ़ोन काटिए और असली दफ़्तर का नंबर ख़ुद ढूँढकर कॉल कीजिए।',
      say: 'मैं दफ़्तर को ख़ुद फ़ोन करूँगा/करूँगी। नमस्ते।',
    },
  },
  fear: {
    en: {
      name: 'Fear',
      tell: 'They threatened you with arrest, a loss or a cut-off service.',
      door: 'A real legal notice reaches you on paper, with time to answer. A threat on a call is the scam itself.',
      say: 'Send it in writing. I am ending this call.',
    },
    hi: {
      name: 'डर',
      tell: 'उन्होंने गिरफ़्तारी, नुक़सान या सेवा बंद होने की धमकी दी।',
      door: 'असली क़ानूनी नोटिस काग़ज़ पर आता है और जवाब का समय मिलता है। कॉल पर धमकी ही ठगी है।',
      say: 'लिखकर भेजिए। मैं फ़ोन रख रहा/रही हूँ।',
    },
  },
  isolation: {
    en: {
      name: 'Isolation',
      tell: 'They told you to stay on the line and not tell anyone.',
      door: 'Nobody honest asks you to hide a call from your family. This is the clearest sign to hang up.',
      say: 'I am calling my family now. Goodbye.',
    },
    hi: {
      name: 'अकेला करना',
      tell: 'उन्होंने कहा कि लाइन पर रहें और किसी को न बताएँ।',
      door: 'कोई ईमानदार आदमी परिवार से कॉल छुपाने को नहीं कहता। फ़ोन काटने का यह सबसे साफ़ इशारा है।',
      say: 'मैं अभी घरवालों को फ़ोन कर रहा/रही हूँ। नमस्ते।',
    },
  },
  urgency: {
    en: {
      name: 'Urgency',
      tell: 'They gave you minutes to act so you could not think.',
      door: 'Real cases move over weeks. A countdown only exists to stop you from checking.',
      say: 'If it is real, it can wait. Goodbye.',
    },
    hi: {
      name: 'जल्दबाज़ी',
      tell: 'उन्होंने मिनटों की मोहलत दी ताकि आप सोच न सकें।',
      door: 'असली मामले हफ़्तों चलते हैं। उलटी गिनती सिर्फ़ इसलिए है कि आप जाँच न करें।',
      say: 'सच है तो रुक सकता है। नमस्ते।',
    },
  },
  shame: {
    en: {
      name: 'Shame',
      tell: 'They said your name, family or job would be disgraced.',
      door: 'Shame keeps people quiet, which is what the caller needs. Telling one person breaks it.',
      say: 'I have nothing to hide. Goodbye.',
    },
    hi: {
      name: 'शर्म',
      tell: 'उन्होंने कहा कि आपका नाम, परिवार या नौकरी बदनाम होगी।',
      door: 'शर्म लोगों को चुप कराती है और ठग यही चाहता है। किसी एक को बता देने से यह टूट जाती है।',
      say: 'मुझे कुछ नहीं छुपाना। नमस्ते।',
    },
  },
  rescue: {
    en: {
      name: 'False rescue',
      tell: 'They turned kind and offered to get you out of trouble.',
      door: 'The threat and the helper are the same person. The help always ends with a payment.',
      say: 'I do not need your help. Goodbye.',
    },
    hi: {
      name: 'झूठी मदद',
      tell: 'वे अचानक नरम हुए और बचाने की पेशकश की।',
      door: 'डराने वाला और बचाने वाला एक ही है। यह मदद हमेशा पैसे माँगने पर ख़त्म होती है।',
      say: 'मुझे आपकी मदद नहीं चाहिए। नमस्ते।',
    },
  },
};

export const DEMAND_DOOR = {
  en: {
    tell: 'They asked for money.',
    door: 'No police force, bank, company or employer takes a “refundable deposit” or “verification payment” over a call. This is where the money goes.',
    say: 'I will not send anything. Goodbye.',
  },
  hi: {
    tell: 'उन्होंने पैसे माँगे।',
    door: 'कोई पुलिस, बैंक, कंपनी या नौकरी देने वाला कॉल पर “वापसी वाली जमा” या “जाँच का भुगतान” नहीं लेता। पैसा यहीं जाता है।',
    say: 'मैं कुछ नहीं भेजूँगा/भेजूँगी। नमस्ते।',
  },
};
