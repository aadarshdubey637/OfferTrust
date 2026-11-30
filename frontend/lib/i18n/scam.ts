import type { ScamCheckResult } from "@/lib/api/types";

/** Texts of the landing-page scam check in both languages (flag messages come from the API in English). */
export const SCAM_TEXT = {
  en: {
    eyebrow: "Free scam check",
    title: "Got an offer letter? Check it for scam signs",
    intro:
      "Upload the PDF. We look for fee demands, messaging-app hiring, urgency pressure, free-mail contacts and editing traces. No signup, and your file is never stored.",
    drop: "Choose a PDF (max 5 MB)",
    sender: "Sender's email (optional)",
    run: "Check this letter",
    checking: "Checking…",
    privacy: "Processed in memory and discarded. Nothing is saved.",
    levels: {
      HIGH_CONCERN: "High concern: strong scam signs found",
      REVIEW: "Review carefully: some warning signs found",
      NO_RED_FLAGS_FOUND: "No red flags found by these checks",
    },
    none: "No warning signs were found. This does not prove the offer is genuine.",
    verify: "Next: confirm with the company's official site or",
    profile: "look up a verified employer",
    flagsTitle: "What we found",
    severity: { HIGH: "High", MEDIUM: "Medium", LOW: "Low" },
  },
  hi: {
    eyebrow: "मुफ़्त स्कैम चेक",
    title: "ऑफ़र लेटर मिला है? स्कैम के संकेत जाँचें",
    intro:
      "PDF अपलोड करें। हम पैसे की माँग, WhatsApp पर हायरिंग, जल्दबाज़ी का दबाव, फ्री-मेल संपर्क और एडिटिंग के निशान देखते हैं। साइन-अप नहीं, और आपकी फ़ाइल कभी सेव नहीं होती।",
    drop: "PDF चुनें (अधिकतम 5 MB)",
    sender: "भेजने वाले का ईमेल (वैकल्पिक)",
    run: "इस लेटर को जाँचें",
    checking: "जाँच हो रही है…",
    privacy: "फ़ाइल मेमोरी में जाँची जाती है और हटा दी जाती है। कुछ सेव नहीं होता।",
    levels: {
      HIGH_CONCERN: "ज़्यादा ख़तरा: स्कैम के मज़बूत संकेत मिले",
      REVIEW: "ध्यान से देखें: कुछ चेतावनी संकेत मिले",
      NO_RED_FLAGS_FOUND: "इन जाँचों में कोई रेड फ़्लैग नहीं मिला",
    },
    none: "कोई चेतावनी संकेत नहीं मिला। इसका मतलब यह नहीं कि ऑफ़र असली है।",
    verify: "आगे: कंपनी की आधिकारिक साइट से पुष्टि करें, या",
    profile: "वेरिफ़ाइड एम्प्लॉयर खोजें",
    flagsTitle: "हमें क्या मिला",
    severity: { HIGH: "ज़्यादा", MEDIUM: "मध्यम", LOW: "कम" },
  },
} as const;

export const LEVEL_TONE: Record<ScamCheckResult["level"], string> = {
  HIGH_CONCERN: "border-bad bg-bad-soft text-bad",
  REVIEW: "border-warn bg-warn-soft text-warn-ink",
  NO_RED_FLAGS_FOUND: "border-ok bg-ok-soft text-ok",
};
