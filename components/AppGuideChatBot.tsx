import React, { useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { AnimatedPressable } from './AnimatedFeedback'
import { colors, insetSurface, raisedShadow } from './SoftTheme'

type Language = 'en' | 'kn' | 'hi'
type GuideId =
  | 'login'
  | 'lineRequest'
  | 'reviewProof'
  | 'completionProof'
  | 'virtualLoto'
  | 'emergencySafety'
  | 'reports'
  | 'sync'

type LocalizedText = Record<Language, string>

type Guide = {
  title: LocalizedText
  chip: LocalizedText
  steps: Record<Language, readonly string[]>
  keywords: readonly string[]
}

type ChatMessage =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'welcome' | 'greeting' | 'unknown' }
  | { id: number; kind: 'guide'; guideId: GuideId }

const languageOptions: readonly { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिंदी' },
]

const copy: Record<
  Language,
  { welcome: string; greeting: string; placeholder: string; unknown: string }
> = {
  en: {
    welcome:
      'Hello! I’m Xyraa, your Jeeva Raksha Guide. How can I help you today?',
    greeting:
      'Hi! Welcome to Jeeva Raksha. How can I help you today?',
    placeholder: 'Ask a question about using the app…',
    unknown:
      'I couldn’t match that to a guide. Try one of the help topics above, or ask about login, requests, proof photos, reports, or sync.',
  },
  kn: {
    welcome:
      'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ Jeeva Raksha ಮಾರ್ಗದರ್ಶಿ Xyraa. ಇಂದು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    greeting:
      'ನಮಸ್ಕಾರ! Jeeva Raksha ಗೆ ಸ್ವಾಗತ. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    placeholder: 'ಅಪ್ಲಿಕೇಶನ್ ಬಳಕೆಯ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ…',
    unknown:
      'ಈ ಪ್ರಶ್ನೆಗೆ ಮಾರ್ಗದರ್ಶಿಯಲ್ಲಿ ಉತ್ತರ ಸಿಗಲಿಲ್ಲ. ಮೇಲಿನ ಸಹಾಯ ವಿಷಯಗಳಲ್ಲಿ ಒಂದನ್ನು ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಲಾಗಿನ್, ವಿನಂತಿ, ಫೋಟೋ ಪುರಾವೆ, ವರದಿ ಅಥವಾ ಸಿಂಕ್ ಕುರಿತು ಕೇಳಿ.',
  },
  hi: {
    welcome:
      'नमस्ते! मैं आपकी Jeeva Raksha गाइड Xyraa हूँ। आज मैं आपकी कैसे मदद करूँ?',
    greeting:
      'नमस्ते! Jeeva Raksha में आपका स्वागत है। मैं आपकी कैसे मदद करूँ?',
    placeholder: 'ऐप इस्तेमाल करने के बारे में पूछें…',
    unknown:
      'इस सवाल के लिए गाइड नहीं मिली। ऊपर दिए मदद के विषयों में से चुनें या लॉगिन, अनुरोध, फोटो प्रमाण, रिपोर्ट या सिंक के बारे में पूछें।',
  },
}

const greetingPhrases = [
  'hi',
  'hello',
  'hey',
  'good morning',
  'good evening',
  'namaste',
  'namaskara',
  'ನಮಸ್ಕಾರ',
  'ಹಾಯ್',
  'ಹಲೋ',
  'नमस्ते',
  'हाय',
  'हेलो',
]

const guideOrder: readonly GuideId[] = [
  'login',
  'lineRequest',
  'reviewProof',
  'completionProof',
  'virtualLoto',
  'emergencySafety',
  'reports',
  'sync',
]

const guides: Record<GuideId, Guide> = {
  login: {
    title: {
      en: 'Station login and role selection',
      kn: 'ಸ್ಟೇಷನ್ ಲಾಗಿನ್ ಮತ್ತು ಪಾತ್ರ ಆಯ್ಕೆ',
      hi: 'स्टेशन लॉगिन और भूमिका चयन',
    },
    chip: {
      en: 'Station code & role',
      kn: 'ಸ್ಟೇಷನ್ ಕೋಡ್ ಮತ್ತು ಪಾತ್ರ',
      hi: 'स्टेशन कोड और भूमिका',
    },
    keywords: [
      'login',
      'log in',
      'station code',
      'local code',
      'choose role',
      'select role',
      'role selection',
      'ಲಾಗಿನ್',
      'ಸ್ಥಳೀಯ ಕೋಡ್',
      'ಸ್ಟೇಷನ್ ಕೋಡ್',
      'ಪಾತ್ರ ಆಯ್ಕೆ',
      'लॉगिन',
      'लॉग इन',
      'स्थानीय कोड',
      'स्टेशन कोड',
      'भूमिका चुनें',
    ],
    steps: {
      en: [
        'Open Jeeva Raksha and tap LOGIN.',
        'Enter your full name and the station’s numeric Local Code.',
        'Choose Line Man or Power House Holder.',
        'Tap Continue to open the dashboard for your role.',
        'If the code is rejected, confirm it with your station and try again.',
      ],
      kn: [
        'Jeeva Raksha ತೆರೆಯಿರಿ ಮತ್ತು LOGIN ಒತ್ತಿ.',
        'ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು ಮತ್ತು ಸ್ಟೇಷನ್‌ನ ಅಂಕಿಗಳ Local Code ನಮೂದಿಸಿ.',
        'Line Man ಅಥವಾ Power House Holder ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
        'ನಿಮ್ಮ ಪಾತ್ರದ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಲು Continue ಒತ್ತಿ.',
        'ಕೋಡ್ ಸ್ವೀಕರಿಸದಿದ್ದರೆ, ಸ್ಟೇಷನ್‌ನೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      ],
      hi: [
        'Jeeva Raksha खोलें और LOGIN दबाएँ।',
        'अपना पूरा नाम और स्टेशन का अंकों वाला Local Code दर्ज करें।',
        'Line Man या Power House Holder की भूमिका चुनें।',
        'अपनी भूमिका का डैशबोर्ड खोलने के लिए Continue दबाएँ।',
        'कोड स्वीकार न हो तो स्टेशन से पुष्टि करके फिर कोशिश करें।',
      ],
    },
  },
  lineRequest: {
    title: {
      en: 'Send a line-cut request and disconnected-line photo',
      kn: 'ಲೈನ್ ಕಟ್ ವಿನಂತಿ ಮತ್ತು ಸಂಪರ್ಕ ಕಡಿತದ ಫೋಟೋ',
      hi: 'लाइन कट अनुरोध और डिस्कनेक्ट फोटो भेजें',
    },
    chip: {
      en: 'Line-cut request',
      kn: 'ಲೈನ್ ಕಟ್ ವಿನಂತಿ',
      hi: 'लाइन कट अनुरोध',
    },
    keywords: [
      'line cut',
      'line-cut request',
      'line request',
      'fault request',
      'send request',
      'disconnected line photo',
      'breaker off',
      'disconnect proof',
      'ಲೈನ್ ಕಟ್',
      'ಲೈನ್ ಕಡಿತ',
      'ಲೈನ್ ವಿನಂತಿ',
      'ದೋಷ ವರದಿ',
      'ವಿನಂತಿ ಕಳುಹಿಸಿ',
      'ಬ್ರೇಕರ್ ಆಫ್',
      'ಸಂಪರ್ಕ ಕಡಿತದ ಫೋಟೋ',
      'लाइन कट',
      'लाइन काटने का अनुरोध',
      'लाइन अनुरोध',
      'दोष रिपोर्ट',
      'अनुरोध भेजें',
      'ब्रेकर ऑफ',
      'डिस्कनेक्ट फोटो',
    ],
    steps: {
      en: [
        'On the Line Man dashboard, enter the feeder line and describe the fault, then tap Send request.',
        'The Power House Holder opens the request and follows the station’s safety procedure to isolate the line.',
        'They capture the breaker-OFF proof photo, add a clear confirmation message, and send it.',
        'Wait for the proof to appear under Station requests. Check that it shows the correct feeder and line.',
        'Approve the proof only when it is correct. Otherwise reject it and choose a reason; wait for a verified replacement before work.',
      ],
      kn: [
        'Line Man ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ feeder line ಮತ್ತು ದೋಷದ ವಿವರ ನಮೂದಿಸಿ Send request ಒತ್ತಿ.',
        'Power House Holder ವಿನಂತಿಯನ್ನು ತೆರೆಯುತ್ತಾರೆ ಮತ್ತು ಸ್ಟೇಷನ್‌ನ ಸುರಕ್ಷತಾ ಕ್ರಮದಂತೆ ಲೈನ್ ಪ್ರತ್ಯೇಕಿಸುತ್ತಾರೆ.',
        'ಅವರು breaker-OFF ಪುರಾವೆ ಫೋಟೋ ತೆಗೆದು, ಸ್ಪಷ್ಟ ದೃಢೀಕರಣ ಸಂದೇಶ ಸೇರಿಸಿ ಕಳುಹಿಸುತ್ತಾರೆ.',
        'Station requests ನಲ್ಲಿ ಪುರಾವೆ ಕಾಣುವವರೆಗೆ ಕಾಯಿರಿ. ಸರಿಯಾದ feeder ಮತ್ತು ಲೈನ್ ಇದೆಯೇ ಪರಿಶೀಲಿಸಿ.',
        'ಫೋಟೋ ಸರಿಯಾಗಿದ್ದಾಗ ಮಾತ್ರ ಅನುಮೋದಿಸಿ. ಇಲ್ಲದಿದ್ದರೆ ತಿರಸ್ಕರಿಸಿ ಕಾರಣ ಆಯ್ಕೆಮಾಡಿ; ಪರಿಶೀಲಿಸಿದ ಹೊಸ ಫೋಟೋ ಬರುವವರೆಗೆ ಕೆಲಸ ಆರಂಭಿಸಬೇಡಿ.',
      ],
      hi: [
        'Line Man डैशबोर्ड में feeder line और खराबी का विवरण भरकर Send request दबाएँ।',
        'Power House Holder अनुरोध खोलकर स्टेशन की सुरक्षा प्रक्रिया के अनुसार लाइन अलग करते हैं।',
        'वे breaker-OFF प्रमाण फोटो लेते हैं, स्पष्ट पुष्टि संदेश जोड़ते हैं और भेजते हैं।',
        'Station requests में प्रमाण आने तक प्रतीक्षा करें। सही feeder और लाइन की जाँच करें।',
        'फोटो सही हो तभी उसे मंज़ूर करें। नहीं तो अस्वीकार करके कारण चुनें; सही नई फोटो मिलने तक काम शुरू न करें।',
      ],
    },
  },
  reviewProof: {
    title: {
      en: 'Review requests as a Power House Holder',
      kn: 'Power House Holder ಆಗಿ ವಿನಂತಿ ಪರಿಶೀಲನೆ',
      hi: 'Power House Holder के रूप में अनुरोध जाँचें',
    },
    chip: {
      en: 'Review photo',
      kn: 'ಫೋಟೋ ಪರಿಶೀಲನೆ',
      hi: 'फोटो जाँचें',
    },
    keywords: [
      'power house',
      'power house holder',
      'review request',
      'approve photo',
      'reject photo',
      'approve request',
      'reject request',
      'photo approval',
      'ವಿದ್ಯುತ್ ಗೃಹ',
      'ಪವರ್ ಹೌಸ್',
      'ವಿನಂತಿ ಪರಿಶೀಲನೆ',
      'ಫೋಟೋ ಅನುಮೋದನೆ',
      'ಅನುಮೋದಿಸಿ',
      'ತಿರಸ್ಕರಿಸಿ',
      'पावर हाउस',
      'अनुरोध की समीक्षा',
      'फोटो मंज़ूर',
      'फोटो अस्वीकार',
      'अनुमोदन',
      'अस्वीकार',
    ],
    steps: {
      en: [
        'Open Station requests on the Power House dashboard and check the feeder, fault details, and requester.',
        'For a new request, tap Capture breaker OFF proof only after the line is isolated according to station safety procedures.',
        'Take the proof photo, add a confirmation message, and tap Confirm & Send.',
        'The Line Man reviews the photo and approves or rejects it in the Line Man dashboard; Power House cannot approve its own proof.',
        'If rejected, read the reason, capture a corrected proof photo, and resend it. Wait for approval before work proceeds.',
      ],
      kn: [
        'Power House ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನ Station requests ತೆರೆಯಿರಿ. feeder, ದೋಷದ ವಿವರ ಮತ್ತು ವಿನಂತಿದಾರರನ್ನು ಪರಿಶೀಲಿಸಿ.',
        'ಹೊಸ ವಿನಂತಿಗೆ, ಸ್ಟೇಷನ್ ಸುರಕ್ಷತಾ ಕ್ರಮದಂತೆ ಲೈನ್ ಪ್ರತ್ಯೇಕಿಸಿದ ನಂತರ ಮಾತ್ರ Capture breaker OFF proof ಒತ್ತಿ.',
        'ಪುರಾವೆ ಫೋಟೋ ತೆಗೆದು ದೃಢೀಕರಣ ಸಂದೇಶ ಸೇರಿಸಿ Confirm & Send ಒತ್ತಿ.',
        'Line Man ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಫೋಟೋ ಪರಿಶೀಲಿಸಿ ಅನುಮೋದಿಸುತ್ತಾರೆ ಅಥವಾ ತಿರಸ್ಕರಿಸುತ್ತಾರೆ; Power House ತನ್ನದೇ ಪುರಾವೆಯನ್ನು ಅನುಮೋದಿಸುವುದಿಲ್ಲ.',
        'ತಿರಸ್ಕೃತವಾದರೆ ಕಾರಣ ಓದಿ, ಸರಿಪಡಿಸಿದ ಪುರಾವೆ ಫೋಟೋ ತೆಗೆದು ಮತ್ತೆ ಕಳುಹಿಸಿ. ಕೆಲಸ ಮುಂದುವರಿಯುವ ಮೊದಲು ಅನುಮೋದನೆಗಾಗಿ ಕಾಯಿರಿ.',
      ],
      hi: [
        'Power House डैशबोर्ड में Station requests खोलें। feeder, खराबी और अनुरोध करने वाले व्यक्ति की जाँच करें।',
        'नए अनुरोध पर Capture breaker OFF proof तभी दबाएँ जब स्टेशन की सुरक्षा प्रक्रिया के अनुसार लाइन अलग हो।',
        'प्रमाण फोटो लें, पुष्टि संदेश जोड़ें और Confirm & Send दबाएँ।',
        'Line Man डैशबोर्ड में फोटो की जाँच करके मंज़ूर या अस्वीकार करता है; Power House अपनी फोटो को मंज़ूर नहीं कर सकता।',
        'अस्वीकृति का कारण पढ़ें, सही प्रमाण फोटो लेकर दोबारा भेजें। काम आगे बढ़ाने से पहले मंज़ूरी की प्रतीक्षा करें।',
      ],
    },
  },
  completionProof: {
    title: {
      en: 'Send work-done proof and confirm re-energization',
      kn: 'ಕೆಲಸ ಪೂರ್ಣಗೊಂಡ ಪುರಾವೆ ಮತ್ತು ಮರು ವಿದ್ಯುತ್ ದೃಢೀಕರಣ',
      hi: 'काम पूरा होने का प्रमाण और पुनः चालू करने की पुष्टि',
    },
    chip: {
      en: 'Work-done proof',
      kn: 'ಕೆಲಸ ಪೂರ್ಣ ಪುರಾವೆ',
      hi: 'काम का प्रमाण',
    },
    keywords: [
      'work done',
      'work-done photo',
      'completion proof',
      'capture completion',
      'repair complete',
      'reenergize',
      're-energize',
      'line reenergized',
      'ಕೆಲಸ ಮುಗಿದ',
      'ಕೆಲಸ ಪೂರ್ಣ',
      'ದುರಸ್ತಿ ಪೂರ್ಣ',
      'ಪೂರ್ಣಗೊಳಿಸುವ ಫೋಟೋ',
      'ಮರು ವಿದ್ಯುತ್',
      'ಮರು ಚಾಲನೆ',
      'काम पूरा',
      'मरम्मत पूरी',
      'समापन फोटो',
      'काम का प्रमाण',
      'फिर से चालू',
      'रीएनर्जाइज़',
    ],
    steps: {
      en: [
        'After the disconnect proof is approved, open that request on the Line Man dashboard and tap Capture completion proof.',
        'Take a clear photo of the completed work. Add a quick tag and a short confirmation message.',
        'Tap CONFIRM & SEND. The proof is attached to the same station request.',
        'The Power House Holder reviews the completion proof and uses Mark line re-energized only when authorized by station procedure.',
        'Check the request status in Station requests or Records.',
      ],
      kn: [
        'Disconnect ಪುರಾವೆ ಅನುಮೋದನೆಯಾದ ನಂತರ Line Man ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಆ ವಿನಂತಿ ತೆರೆಯಿರಿ ಮತ್ತು Capture completion proof ಒತ್ತಿ.',
        'ಪೂರ್ಣಗೊಂಡ ಕೆಲಸದ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆದು quick tag ಮತ್ತು ಚಿಕ್ಕ ದೃಢೀಕರಣ ಸಂದೇಶ ಸೇರಿಸಿ.',
        'CONFIRM & SEND ಒತ್ತಿ. ಪುರಾವೆ ಅದೇ ಸ್ಟೇಷನ್ ವಿನಂತಿಗೆ ಸೇರುತ್ತದೆ.',
        'Power House Holder ಪೂರ್ಣಗೊಳಿಸುವ ಪುರಾವೆ ಪರಿಶೀಲಿಸಿ, ಸ್ಟೇಷನ್ ಕ್ರಮ ಅನುಮತಿಸಿದಾಗ ಮಾತ್ರ Mark line re-energized ಬಳಸುತ್ತಾರೆ.',
        'Station requests ಅಥವಾ Records ನಲ್ಲಿ ವಿನಂತಿಯ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.',
      ],
      hi: [
        'Disconnect प्रमाण मंज़ूर होने के बाद Line Man डैशबोर्ड में वही अनुरोध खोलें और Capture completion proof दबाएँ।',
        'पूरा हुए काम की साफ़ फोटो लें। Quick tag और छोटा पुष्टि संदेश जोड़ें।',
        'CONFIRM & SEND दबाएँ। प्रमाण उसी स्टेशन अनुरोध से जुड़ जाएगा।',
        'Power House Holder पूरा होने का प्रमाण देखता है और स्टेशन प्रक्रिया की अनुमति होने पर ही Mark line re-energized दबाता है।',
        'Station requests या Records में अनुरोध की स्थिति देखें।',
      ],
    },
  },
  virtualLoto: {
    title: {
      en: 'Multi-lineman Virtual LOTO',
      kn: 'ಬಹು ಲೈನ್ ಮ್ಯಾನ್ ವರ್ಚುವಲ್ LOTO',
      hi: 'मल्टी-लाइनमैन वर्चुअल LOTO',
    },
    chip: {
      en: 'Virtual LOTO locks',
      kn: 'ವರ್ಚುವಲ್ LOTO ಲಾಕ್‌ಗಳು',
      hi: 'वर्चुअल LOTO लॉक',
    },
    keywords: [
      'virtual loto',
      'loto',
      'active lock',
      'feeder lock',
      'multiple linemen',
      'all linemen',
      'feeder locked',
      'ವರ್ಚುವಲ್ ಲೋಟೋ',
      'ಲಾಕ್ ಸ್ಥಿತಿ',
      'ಫೀಡರ್ ಲಾಕ್',
      'ಹಲವು ಲೈನ್ ಮ್ಯಾನ್',
      'ಎಲ್ಲಾ ಲೈನ್ ಮ್ಯಾನ್',
      'वर्चुअल लॉकआउट',
      'वर्चुअल LOTO',
      'फीडर लॉक',
      'सक्रिय लॉक',
      'सभी लाइनमैन',
      'कई लाइनमैन',
    ],
    steps: {
      en: [
        'For each request, enter your lineman name and select the correct station and Feeder ID.',
        'After your breaker-OFF proof is approved, that request holds an active lock on the feeder.',
        'Every lineman working on the same feeder must submit their own Work Done photo. Each photo releases only that lineman’s lock.',
        'The Power House can re-energize only after every active lock on that feeder has cleared.',
      ],
      kn: [
        'ಪ್ರತಿ ವಿನಂತಿಗೆ ನಿಮ್ಮ ಲೈನ್ ಮ್ಯಾನ್ ಹೆಸರನ್ನು ನಮೂದಿಸಿ, ಸರಿಯಾದ ಸ್ಟೇಷನ್ ಮತ್ತು Feeder ID ಆಯ್ಕೆಮಾಡಿ.',
        'ನಿಮ್ಮ breaker-OFF ಪುರಾವೆ ಅನುಮೋದನೆಯಾದ ನಂತರ, ಆ ವಿನಂತಿ ಫೀಡರ್‌ನಲ್ಲಿ ಸಕ್ರಿಯ ಲಾಕ್ ಹೊಂದಿರುತ್ತದೆ.',
        'ಅದೇ ಫೀಡರ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುವ ಪ್ರತಿಯೊಬ್ಬ ಲೈನ್ ಮ್ಯಾನ್ ತಮ್ಮದೇ Work Done ಫೋಟೋ ಸಲ್ಲಿಸಬೇಕು. ಪ್ರತಿ ಫೋಟೋ ಆ ಲೈನ್ ಮ್ಯಾನ್‌ನ ಲಾಕ್ ಅನ್ನು ಮಾತ್ರ ಬಿಡುಗಡೆ ಮಾಡುತ್ತದೆ.',
        'ಫೀಡರ್‌ನ ಎಲ್ಲಾ ಸಕ್ರಿಯ ಲಾಕ್‌ಗಳು ತೆರವಾದ ನಂತರ ಮಾತ್ರ Power House ಮರು ವಿದ್ಯುತ್ ನೀಡಬಹುದು.',
      ],
      hi: [
        'हर अनुरोध में अपना लाइनमैन नाम दर्ज करें और सही स्टेशन तथा Feeder ID चुनें।',
        'आपका breaker-OFF प्रमाण मंज़ूर होने पर वह अनुरोध feeder पर एक सक्रिय लॉक रखता है।',
        'उसी feeder पर काम करने वाले हर लाइनमैन को अपनी Work Done फोटो भेजनी होगी। हर फोटो केवल उसी लाइनमैन का लॉक हटाती है।',
        'feeder के सभी सक्रिय लॉक हटने के बाद ही Power House फिर से बिजली चालू कर सकता है।',
      ],
    },
  },
  emergencySafety: {
    title: {
      en: 'Lineman SOS and Power House emergency alerts',
      kn: 'ಲೈನ್ ಮ್ಯಾನ್ SOS ಮತ್ತು ಪವರ್ ಹೌಸ್ ತುರ್ತು ಎಚ್ಚರಿಕೆಗಳು',
      hi: 'लाइनमैन SOS और पावर हाउस आपातकालीन अलर्ट',
    },
    chip: {
      en: 'SOS & emergency alerts',
      kn: 'SOS ಮತ್ತು ತುರ್ತು ಎಚ್ಚರಿಕೆ',
      hi: 'SOS और आपातकालीन अलर्ट',
    },
    keywords: [
      'sos',
      'emergency',
      'emergency alert',
      'safety timer',
      'fall detector',
      'spotter',
      '108',
      '112',
      'ground helper',
      'ತುರ್ತು',
      'ಎಚ್ಚರಿಕೆ',
      'ಸುರಕ್ಷತಾ ಟೈಮರ್',
      'ಬೀಳುವಿಕೆ ಪತ್ತೆ',
      'ಸ್ಪಾಟರ್',
      'आपातकाल',
      'अलर्ट',
      'सुरक्षा टाइमर',
      'गिरने का पता लगाना',
      'स्पॉटर',
    ],
    steps: {
      en: [
        'On the Line Man dashboard, open SOS options with ⋮. Spot Holder / Ground Helper stays locked ON; add the spotter name if available. Enable the fall detector or choose a 30-minute safety timer.',
        'Hold the red SOS button for 2 seconds to send an immediate SOS. A fall or expired timer starts a 5-minute alarm and a 1-minute safety countdown.',
        'Tap STOP ALERT (I’M SAFE) within 1 minute to stop that escalation. Otherwise the SOS alert and available GPS are sent to the station.',
        'After SOS escalation, use Call 108 or Call 112 if emergency help is needed. These open the phone dialer; confirm the call there.',
        'On the Power House dashboard, tap Alert to view active and past alerts. Closing the pop-up does not acknowledge it; use Acknowledge Rescue to clear the active badge.',
      ],
      kn: [
        'Line Man ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ⋮ ಮೂಲಕ SOS ಆಯ್ಕೆಗಳನ್ನು ತೆರೆಯಿರಿ. Spot Holder / Ground Helper ಯಾವಾಗಲೂ ON ಆಗಿರುತ್ತದೆ; ಸಾಧ್ಯವಾದರೆ ಸ್ಪಾಟರ್ ಹೆಸರನ್ನು ಸೇರಿಸಿ. Fall Detector ಸಕ್ರಿಯಗೊಳಿಸಿ ಅಥವಾ 30 ನಿಮಿಷದ ಸುರಕ್ಷತಾ ಟೈಮರ್ ಆಯ್ಕೆಮಾಡಿ.',
        'ತಕ್ಷಣ SOS ಕಳುಹಿಸಲು ಕೆಂಪು SOS ಬಟನ್ ಅನ್ನು 2 ಸೆಕೆಂಡ್ ಹಿಡಿದುಕೊಳ್ಳಿ. ಬೀಳುವಿಕೆ ಅಥವಾ ಟೈಮರ್ ಮುಗಿದಾಗ 5 ನಿಮಿಷದ ಅಲಾರಂ ಮತ್ತು 1 ನಿಮಿಷದ ಸುರಕ್ಷತಾ ಕೌಂಟ್‌ಡೌನ್ ಆರಂಭವಾಗುತ್ತದೆ.',
        'ಆ ಎಸ್ಕಲೇಶನ್ ನಿಲ್ಲಿಸಲು 1 ನಿಮಿಷದೊಳಗೆ STOP ALERT (I’M SAFE) ಒತ್ತಿ. ಇಲ್ಲದಿದ್ದರೆ SOS ಮತ್ತು ಲಭ್ಯವಿರುವ GPS ಸ್ಟೇಷನ್‌ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.',
        'SOS ನಂತರ ತುರ್ತು ಸಹಾಯ ಬೇಕಿದ್ದರೆ Call 108 ಅಥವಾ Call 112 ಒತ್ತಿ. ಫೋನ್ ಡಯಲರ್ ತೆರೆಯುತ್ತದೆ; ಅಲ್ಲಿ ಕರೆ ದೃಢೀಕರಿಸಿ.',
        'Power House ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನ Alert ನಲ್ಲಿ ಸಕ್ರಿಯ ಮತ್ತು ಹಿಂದಿನ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ. ಪಾಪ್-ಅಪ್ ಮುಚ್ಚಿದರೂ ದೃಢೀಕರಣವಾಗುವುದಿಲ್ಲ; ಸಕ್ರಿಯ ಬ್ಯಾಡ್ಜ್ ತೆರವುಗೊಳಿಸಲು Acknowledge Rescue ಒತ್ತಿ.',
      ],
      hi: [
        'Line Man डैशबोर्ड पर ⋮ से SOS विकल्प खोलें। Spot Holder / Ground Helper हमेशा लॉक ON रहता है; उपलब्ध हो तो स्पॉटर का नाम जोड़ें। Fall Detector चालू करें या 30 मिनट का सुरक्षा टाइमर चुनें।',
        'तुरंत SOS भेजने के लिए लाल SOS बटन 2 सेकंड दबाए रखें। गिरने या टाइमर पूरा होने पर 5 मिनट का अलार्म और 1 मिनट की सुरक्षा उलटी गिनती शुरू होती है।',
        'उस एस्केलेशन को रोकने के लिए 1 मिनट में STOP ALERT (I’M SAFE) दबाएँ। अन्यथा SOS और उपलब्ध GPS स्टेशन पर भेजे जाते हैं।',
        'SOS के बाद आपातकालीन सहायता चाहिए तो Call 108 या Call 112 दबाएँ। फोन डायलर खुलेगा; वहाँ कॉल की पुष्टि करें।',
        'Power House डैशबोर्ड में सक्रिय और पुराने अलर्ट देखने के लिए Alert दबाएँ। पॉप-अप बंद करने से पुष्टि नहीं होती; सक्रिय बैज हटाने के लिए Acknowledge Rescue दबाएँ।',
      ],
    },
  },
  reports: {
    title: {
      en: 'View and download safety reports (PDF)',
      kn: 'ಸುರಕ್ಷತಾ ವರದಿ (PDF) ವೀಕ್ಷಿಸಿ ಮತ್ತು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
      hi: 'सुरक्षा रिपोर्ट (PDF) देखें और डाउनलोड करें',
    },
    chip: {
      en: 'PDF reports',
      kn: 'PDF ವರದಿಗಳು',
      hi: 'PDF रिपोर्ट',
    },
    keywords: [
      'pdf',
      'report',
      'safety report',
      'safety records',
      'download report',
      'view records',
      'export report',
      'ವರದಿ',
      'ಸುರಕ್ಷತಾ ವರದಿ',
      'ದಾಖಲೆಗಳು',
      'ಡೌನ್‌ಲೋಡ್',
      'ರಫ್ತು',
      'ಪಿಡಿಎಫ್',
      'रिपोर्ट',
      'सुरक्षा रिपोर्ट',
      'रिकॉर्ड',
      'डाउनलोड',
      'निर्यात',
      'पीडीएफ',
    ],
    steps: {
      en: [
        'From either dashboard, tap RECORDS.',
        'Review the station code, request status, dates, proof photos, and any rejection history.',
        'Tap Export PDF report at the bottom of the Records screen.',
        'When the system share or save options appear, choose where to save or share the PDF.',
      ],
      kn: [
        'ಯಾವುದೇ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಿಂದ RECORDS ಒತ್ತಿ.',
        'ಸ್ಟೇಷನ್ ಕೋಡ್, ವಿನಂತಿಯ ಸ್ಥಿತಿ, ದಿನಾಂಕಗಳು, ಪುರಾವೆ ಫೋಟೋಗಳು ಮತ್ತು ತಿರಸ್ಕಾರ ಇತಿಹಾಸ ಪರಿಶೀಲಿಸಿ.',
        'Records ಪರದೆಯ ಕೆಳಭಾಗದಲ್ಲಿರುವ Export PDF report ಒತ್ತಿ.',
        'ಸಿಸ್ಟಮ್‌ನ ಹಂಚಿಕೆ ಅಥವಾ ಉಳಿಸುವ ಆಯ್ಕೆಗಳು ಬಂದಾಗ PDF ಉಳಿಸುವ ಅಥವಾ ಹಂಚುವ ಸ್ಥಳವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
      ],
      hi: [
        'किसी भी डैशबोर्ड से RECORDS दबाएँ।',
        'स्टेशन कोड, अनुरोध की स्थिति, तारीखें, प्रमाण फोटो और अस्वीकृति का इतिहास देखें।',
        'Records स्क्रीन के नीचे Export PDF report दबाएँ।',
        'सिस्टम के शेयर या सेव विकल्प आने पर PDF सेव या शेयर करने की जगह चुनें।',
      ],
    },
  },
  sync: {
    title: {
      en: 'Sync status and offline caching',
      kn: 'ಸಿಂಕ್ ಸ್ಥಿತಿ ಮತ್ತು ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹಣೆ',
      hi: 'सिंक स्थिति और ऑफ़लाइन संग्रह',
    },
    chip: {
      en: 'Offline sync',
      kn: 'ಆಫ್‌ಲೈನ್ ಸಿಂಕ್',
      hi: 'ऑफ़लाइन सिंक',
    },
    keywords: [
      'sync',
      'offline',
      'online',
      'no internet',
      'connection',
      'server',
      'cached',
      'offline sync',
      'ಸಿಂಕ್',
      'ಆಫ್‌ಲೈನ್',
      'ಆನ್‌ಲೈನ್',
      'ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ',
      'ಸಂಪರ್ಕ',
      'ಸರ್ವರ್',
      'ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಿ',
      'ऑफ़लाइन',
      'ऑनलाइन',
      'सिंक',
      'इंटरनेट नहीं',
      'कनेक्शन',
      'सर्वर',
      'कैश',
    ],
    steps: {
      en: [
        'Check the connection message near the top of the dashboard for online, connecting, or offline status.',
        'Requests and proof updates are saved locally first. If offline, the app keeps supported updates on the device and queues them for sync.',
        'When the station connection returns, the app retries syncing queued updates with the server.',
        'Keep the same Local Code and allow the app to reconnect. Check the dashboard status and Records for the latest updates.',
        'If an update stays offline, keep the app data intact and contact your station support before repeating the request.',
      ],
      kn: [
        'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಮೇಲಿನ ಸಂಪರ್ಕ ಸಂದೇಶದಲ್ಲಿ online, connecting ಅಥವಾ offline ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ.',
        'ವಿನಂತಿಗಳು ಮತ್ತು ಪುರಾವೆ ಬದಲಾವಣೆಗಳು ಮೊದಲು ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಯುತ್ತವೆ. offline ಆಗಿದ್ದರೆ, ಬೆಂಬಲಿತ ಬದಲಾವಣೆಗಳು ಸಾಧನದಲ್ಲಿ ಉಳಿದು ಸಿಂಕ್‌ಗೆ ಕಾಯುತ್ತವೆ.',
        'ಸ್ಟೇಷನ್ ಸಂಪರ್ಕ ಮರಳಿದಾಗ, ಅಪ್ಲಿಕೇಶನ್ ಕಾಯುತ್ತಿರುವ ಬದಲಾವಣೆಗಳನ್ನು ಸರ್ವರ್‌ಗೆ ಮತ್ತೆ ಸಿಂಕ್ ಮಾಡಲು ಪ್ರಯತ್ನಿಸುತ್ತದೆ.',
        'ಅದೇ Local Code ಬಳಸಿ ಅಪ್ಲಿಕೇಶನ್ ಮರುಸಂಪರ್ಕಿಸಲು ಬಿಡಿ. ಇತ್ತೀಚಿನ ಬದಲಾವಣೆಗಳಿಗಾಗಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಸ್ಥಿತಿ ಮತ್ತು Records ಪರಿಶೀಲಿಸಿ.',
        'ಬದಲಾವಣೆ ಇನ್ನೂ offline ಆಗಿದ್ದರೆ, ಅಪ್ಲಿಕೇಶನ್ ಡೇಟಾವನ್ನು ಅಳಿಸದೆ ವಿನಂತಿಯನ್ನು ಮತ್ತೆ ಕಳುಹಿಸುವ ಮೊದಲು ಸ್ಟೇಷನ್ ಸಹಾಯವನ್ನು ಸಂಪರ್ಕಿಸಿ.',
      ],
      hi: [
        'डैशबोर्ड के ऊपर ऑनलाइन, कनेक्ट हो रहा है या ऑफ़लाइन स्थिति का संदेश देखें।',
        'अनुरोध और प्रमाण अपडेट पहले डिवाइस पर सेव होते हैं। ऑफ़लाइन होने पर समर्थित अपडेट डिवाइस में रहते हैं और सिंक की प्रतीक्षा करते हैं।',
        'स्टेशन का कनेक्शन लौटने पर ऐप कतार में रखे अपडेट सर्वर से सिंक करने की फिर कोशिश करता है।',
        'वही Local Code रखें और ऐप को फिर से कनेक्ट होने दें। नए अपडेट के लिए डैशबोर्ड स्थिति और Records देखें।',
        'अपडेट ऑफ़लाइन ही रहे तो ऐप का डेटा न मिटाएँ; अनुरोध दोहराने से पहले स्टेशन सहायता से संपर्क करें।',
      ],
    },
  },
}

function normalizeQuery(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[-–—_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function findGuide(query: string): GuideId | null {
  const normalizedQuery = normalizeQuery(query)
  let bestMatch: GuideId | null = null
  let bestLength = 0

  for (const guideId of guideOrder) {
    for (const keyword of guides[guideId].keywords) {
      const normalizedKeyword = normalizeQuery(keyword)
      if (
        normalizedKeyword.length > bestLength &&
        normalizedQuery.includes(normalizedKeyword)
      ) {
        bestMatch = guideId
        bestLength = normalizedKeyword.length
      }
    }
  }

  return bestMatch
}

function isGreeting(query: string): boolean {
  const normalizedQuery = normalizeQuery(query)
    .replace(/[.,!?;:।॥]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const surroundedQuery = ` ${normalizedQuery} `

  return greetingPhrases.some((phrase) =>
    surroundedQuery.includes(` ${phrase} `)
  )
}

export default function AppGuideChatBot() {
  const [visible, setVisible] = useState(false)
  const [language, setLanguage] = useState<Language>('en')
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, kind: 'welcome' },
  ])
  const nextMessageId = useRef(1)
  const scrollRef = useRef<ScrollViewInstance | null>(null)

  const submitQuestion = (value: string, suggestedGuide?: GuideId) => {
    const question = value.trim()
    if (!question) return

    const guideId = suggestedGuide || findGuide(question)
    const userMessage: ChatMessage = {
      id: nextMessageId.current++,
      kind: 'user',
      text: question,
    }
    const assistantMessages: ChatMessage[] = []
    if (isGreeting(question)) {
      assistantMessages.push({
        id: nextMessageId.current++,
        kind: 'greeting',
      })
    }
    if (guideId) {
      assistantMessages.push({
        id: nextMessageId.current++,
        kind: 'guide',
        guideId,
      })
    } else if (assistantMessages.length === 0) {
      assistantMessages.push({
        id: nextMessageId.current++,
        kind: 'unknown',
      })
    }

    setMessages((current) => [...current, userMessage, ...assistantMessages])
    setDraft('')
  }

  const clearConversation = () => {
    setMessages([{ id: nextMessageId.current++, kind: 'welcome' }])
    setDraft('')
  }

  return (
    <>
      <View
        pointerEvents="box-none"
        style={styles.floatingLayer}
      >
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="Ask Xyraa"
          containerStyle={styles.triggerPosition}
          style={styles.trigger}
          onPress={() => setVisible(true)}
          hoverColor={colors.amber}
        >
          <Text style={styles.triggerText}>Ask Xyraa</Text>
        </AnimatedPressable>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
        statusBarTranslucent
      >
        <View style={styles.backdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close Xyraa"
            style={StyleSheet.absoluteFill}
            onPress={() => setVisible(false)}
          />
          <KeyboardAvoidingView
            pointerEvents="box-none"
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardAvoider}
          >
            <View style={styles.panel}>
              <View style={styles.header}>
                <Text style={styles.headerTitle}>
                  Xyraa • Jeeva Raksha Guide
                </Text>
                <AnimatedPressable
                  accessibilityRole="button"
                  accessibilityLabel="Close Xyraa"
                  onPress={() => setVisible(false)}
                  style={styles.closeButton}
                  hoverColor={colors.amber}
                >
                  <Text style={styles.closeText}>×</Text>
                </AnimatedPressable>
              </View>

              <View style={styles.languageRow}>
                {languageOptions.map((option) => (
                  <AnimatedPressable
                    key={option.code}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: language === option.code }}
                    style={[
                      styles.languageButton,
                      language === option.code && styles.languageButtonSelected,
                    ]}
                    onPress={() => setLanguage(option.code)}
                    hoverColor={colors.amber}
                  >
                    <Text
                      style={[
                        styles.languageText,
                        language === option.code && styles.languageTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </AnimatedPressable>
                ))}
                <AnimatedPressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear chat history"
                  onPress={clearConversation}
                  style={styles.clearButton}
                  hoverColor={colors.amber}
                >
                  <Text style={styles.clearIcon}>↻</Text>
                  <Text style={styles.clearText}>Clear</Text>
                </AnimatedPressable>
              </View>

              <ScrollView
                ref={scrollRef}
                style={styles.messageList}
                contentContainerStyle={styles.messageContent}
                keyboardShouldPersistTaps="handled"
                onContentSizeChange={() =>
                  scrollRef.current?.scrollToEnd({ animated: true })
                }
              >
                {messages.map((message) => {
                  const isUser = message.kind === 'user'
                  return (
                    <View
                      key={message.id}
                      style={[
                        styles.messageBubble,
                        isUser ? styles.userBubble : styles.assistantBubble,
                      ]}
                    >
                      {message.kind === 'user' ? (
                        <Text style={styles.userMessage}>{message.text}</Text>
                      ) : message.kind === 'guide' ? (
                        <>
                          <Text style={styles.answerTitle}>
                            {guides[message.guideId].title[language]}
                          </Text>
                          {guides[message.guideId].steps[language].map(
                            (step, index) => (
                              <View
                                key={`${message.id}-${index}`}
                                style={styles.stepRow}
                              >
                                <Text style={styles.stepNumber}>{index + 1}.</Text>
                                <Text style={styles.stepText}>{step}</Text>
                              </View>
                            )
                          )}
                        </>
                      ) : (
                        <>
                          <Text style={styles.assistantMessage}>
                            {message.kind === 'welcome'
                              ? copy[language].welcome
                              : message.kind === 'greeting'
                                ? copy[language].greeting
                                : copy[language].unknown}
                          </Text>
                          {(message.kind === 'welcome' ||
                            message.kind === 'greeting') && (
                            <View style={styles.greetingChips}>
                              {guideOrder.map((guideId) => (
                                <AnimatedPressable
                                  key={guideId}
                                  containerStyle={styles.quickQuestionContainer}
                                  style={styles.quickQuestion}
                                  onPress={() =>
                                    submitQuestion(
                                      guides[guideId].chip[language],
                                      guideId
                                    )
                                  }
                                  hoverColor={colors.amber}
                                >
                                  <Text style={styles.quickQuestionText}>
                                    {guides[guideId].chip[language]}
                                  </Text>
                                </AnimatedPressable>
                              ))}
                            </View>
                          )}
                        </>
                      )}
                    </View>
                  )
                })}
              </ScrollView>

              <View style={styles.composer}>
                <TextInput
                  accessibilityLabel={copy[language].placeholder}
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={() => submitQuestion(draft)}
                  placeholder={copy[language].placeholder}
                  placeholderTextColor={colors.muted}
                  returnKeyType="send"
                  style={styles.input}
                  autoCapitalize="sentences"
                />
                <AnimatedPressable
                  accessibilityRole="button"
                  style={styles.sendButton}
                  onPress={() => submitQuestion(draft)}
                  hoverColor={colors.amber}
                >
                  <Text style={styles.sendText}>Send</Text>
                </AnimatedPressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  floatingLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 20,
    overflow: 'visible',
  },
  trigger: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: colors.gold,
    ...raisedShadow,
    shadowColor: colors.amber,
  },
  triggerPosition: {
    position: 'absolute',
    right: 20,
    bottom: 24,
  },
  triggerText: {
    color: colors.heading,
    fontSize: 14,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 24,
    paddingBottom: Platform.OS === 'web' ? 18 : 28,
    backgroundColor: 'rgba(30, 41, 59, 0.42)',
  },
  keyboardAvoider: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  panel: {
    width: '100%',
    maxWidth: 480,
    height: '82%',
    maxHeight: 640,
    minHeight: 320,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: colors.surface,
    overflow: 'visible',
    ...raisedShadow,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitle: {
    color: colors.heading,
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  closeText: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 28,
  },
  languageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  languageButton: {
    flex: 1,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  languageButtonSelected: {
    backgroundColor: colors.gold,
    borderColor: colors.amber,
  },
  languageText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  languageTextSelected: {
    color: colors.heading,
    fontWeight: '700',
  },
  clearButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  clearIcon: { color: colors.muted, fontSize: 17 },
  clearText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  greetingChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  quickQuestionContainer: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  quickQuestion: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  quickQuestionText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  messageList: {
    flex: 1,
    minHeight: 80,
  },
  messageContent: {
    gap: 10,
    paddingVertical: 8,
  },
  messageBubble: {
    maxWidth: '94%',
    padding: 12,
    borderRadius: 16,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#FDE7B0',
    borderWidth: 1,
    borderColor: '#F5C75E',
  },
  userMessage: {
    color: colors.heading,
    fontSize: 14,
    lineHeight: 20,
  },
  assistantMessage: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  answerTitle: {
    color: colors.heading,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 4,
  },
  stepNumber: {
    color: colors.amber,
    fontSize: 13,
    fontWeight: '700',
  },
  stepText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 96,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    color: colors.heading,
    fontSize: 14,
    ...insetSurface,
  },
  sendButton: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.gold,
    ...raisedShadow,
  },
  sendText: {
    color: colors.heading,
    fontSize: 14,
    fontWeight: '700',
  },
})
