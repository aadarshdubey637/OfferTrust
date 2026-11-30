/**
 * English copy for the PUBLIC pages (landing, sign-in, register, public verify).
 * Source of truth for the dictionary shape: `hi.ts` must provide every key.
 * The signed-in app uses `app-en.ts` / `app-hi.ts` (see `useAppT`).
 */
export const en = {
  lang: {
    label: "Language",
  },
  nav: {
    links: ["How it works", "Who it's for", "Privacy", "FAQ"],
    aria: "Marketing",
    home: "OfferTrust home",
    signIn: "Sign in",
    getStarted: "Get started",
    menu: "Menu",
  },
  hero: {
    eyebrow: "Verified recruitment offers",
    title: "Trust every offer. Verify every opportunity.",
    intro:
      "One platform to verify recruitment offers, keep compensation private, and build confidence between candidates and recruiters.",
    getStarted: "Get started",
    verify: "Verify a credential",
    caption: "Product preview — illustrative, not real data",
  },
  strip: {
    aria: "Trust highlights",
    items: [
      "13 explainable checks",
      "Ed25519-signed passports",
      "Consent you control",
      "Tamper-evident ledger",
      "OCR salary and company extraction",
      "Duplicate offer detection",
      "Human decisions with appeals",
      "Anonymous pay benchmarks",
      "AI advises, never decides",
    ],
  },
  problem: {
    eyebrow: "The problem",
    title: "Offers are easy to fake and hard to check.",
    items: [
      [
        "Fake & edited letters",
        "A PDF can look perfect and still be forged — or look unusual and be genuine. Appearance is not proof.",
      ],
      [
        "Unverifiable pay claims",
        "Recruiters can't confirm what a competing offer really pays, so decisions rest on trust alone.",
      ],
      [
        "Impersonation & reuse",
        "Fraudsters copy company templates and recycle the same document across many candidates.",
      ],
    ],
  },
  how: {
    eyebrow: "How it works",
    title: "From a PDF to a verifiable credential.",
    steps: [
      [
        "Upload or issue",
        "Candidates upload an offer PDF. Verified companies issue offers directly through OfferTrust.",
      ],
      [
        "Extract & check",
        "Fields are extracted with page-level evidence, then checked for integrity, duplicates and inconsistencies.",
      ],
      [
        "Issuer confirms",
        "An authorized member of a verified organization confirms the offer. Appearance alone never verifies it.",
      ],
      ["Get a credential", "A signed Verification Passport is created with a public-safe check page and QR code."],
    ],
    note: "AI assists with extraction and explanations only. It never decides verification, consent, or fraud outcomes — those require evidence and human review.",
  },
  roles: {
    eyebrow: "Who it's for",
    title: "One network, clear workspaces.",
    items: [
      {
        label: "Candidate",
        title: "Your offers. Your control.",
        points: [
          "Upload offers and track every status",
          "Approve or revoke who sees your pay",
          "Compare offers side by side",
        ],
      },
      {
        label: "HR",
        title: "Verify in seconds, not days.",
        points: [
          "Check a credential's issuer, status and integrity",
          "Ask for consent for exactly what you need",
          "See only what the candidate allows",
        ],
      },
      {
        label: "Company",
        title: "Authentic offers, on record.",
        points: [
          "Issue signed, verifiable offers",
          "Confirm candidate-submitted letters",
          "Amend or withdraw with a full history",
        ],
      },
      {
        label: "Admin",
        title: "Oversight backed by evidence.",
        points: ["Verify organizations", "Review fraud reports and appeals", "Inspect the audit trail"],
      },
    ],
  },
  privacy: {
    eyebrow: "Privacy & consent",
    title: "Your data. Your permission.",
    intro:
      "A recruiter sees compensation only after you approve a specific, time-limited request — and you can revoke it at any time.",
    items: [
      ["Private by default", "Salary is released only with explicit, purpose-bound, revocable consent."],
      ["Minimal public checks", "The public page shows issuer, status and integrity — never salary or personal data."],
      [
        "Cryptographic integrity",
        "Documents are hashed and credentials are Ed25519-signed, so tampering is detectable.",
      ],
      ["Tamper-evident trail", "Every verification, access and decision is recorded in a hash-chained log."],
    ],
  },
  transparency: {
    eyebrow: "Transparency & analytics",
    title: "Accountability backed by evidence.",
    intro:
      "Anyone can report a suspicious offer. Human reviewers examine evidence, record a reasoned decision and allow appeals. Nobody is flagged by an automated score, and restricted records are never public.",
    items: [
      "Report fake offers, impersonation and misleading pay",
      "Reviewers investigate with cited evidence",
      "Affected parties appeal to a different reviewer",
      "Aggregate-only analytics, small groups suppressed",
    ],
  },
  faq: {
    eyebrow: "FAQ",
    title: "Questions, answered honestly.",
    items: [
      [
        "Does OfferTrust prove an offer is real?",
        "It records what evidence is available. An offer is VERIFIED only when a verified organization has confirmed it (or issued it through OfferTrust) and its integrity checks pass. Anything less is shown as pending, unconfirmed or needing review — never as 'fake'.",
      ],
      [
        "Who can see my salary?",
        "You, and the issuing organization for offers it issued. A recruiter sees compensation only if you approve a specific, time-limited request — and you can revoke it instantly.",
      ],
      [
        "Does AI decide anything?",
        "No. AI only helps extract fields and explain signals. Verification, consent and fraud outcomes are decided by deterministic rules and human reviewers.",
      ],
      [
        "Is the credential a legal certificate?",
        "No. It is an informational record within the OfferTrust network and reflects the information available at the time of checking.",
      ],
    ],
  },
  cta: {
    eyebrow: "Get started",
    title: "Ready to trust every offer?",
    body: "Verification reflects the evidence available at the time of checking. OfferTrust credentials are informational and not legal certifications.",
    getStarted: "Get started",
    verify: "Verify a credential",
  },
  footer: {
    note: "© OfferTrust · Informational verification, not a legal certification.",
    aria: "Footer",
    signIn: "Sign in",
    verify: "Verify",
  },
  auth: {
    eyebrow: "Verified recruitment offers",
    title: "Trust every offer. Verify every opportunity.",
    intro: "Recruitment verification built on evidence, privacy, and transparency.",
    points: [
      ["Issuer-first verification", "A confirmation from the issuing organization outranks how a PDF looks."],
      ["Compensation stays private", "Shared only with a verifier you approve — and revocable any time."],
      ["Every decision is traceable", "A tamper-evident history for each verification and access."],
    ],
  },
  login: {
    title: "Welcome back",
    subtitle: "Sign in to your OfferTrust workspace.",
    newHere: "New to OfferTrust?",
    createAccount: "Create an account",
    expired: "Your session expired. Please sign in again.",
    email: "Email",
    password: "Password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    submit: "Sign in",
    forgot: "Forgot your password? Password reset isn't available yet — contact your administrator.",
    badCredentials: "Incorrect email or password.",
    tooMany: "Too many attempts. Please wait a few minutes.",
    failed: "Sign-in failed.",
    invalidEmail: "Enter a valid email address",
    enterPassword: "Enter your password",
    demoTitle: "Development demo accounts",
    demoBefore: "Seeded by the backend (password",
    demoAfter: "). Click a role to sign in.",
    demoRoles: ["Candidate", "HR (verifier)", "Company admin", "Company HR", "Reviewer", "Reviewer 2", "Super admin"],
  },
  register: {
    title: "Create your account",
    subtitle: "Start verifying offers in minutes.",
    haveAccount: "Already have an account?",
    signIn: "Sign in",
    iAm: "I am a…",
    candidate: ["Candidate", "Upload and verify my offers"],
    hr: ["HR / Company", "Verify offers & issue my own"],
    rolesNote: "Administrator and reviewer roles are granted by OfferTrust and can't be self-selected.",
    fullName: "Full name",
    email: "Email",
    password: "Password",
    passwordHint: "At least 10 characters.",
    submit: "Create account",
    emailExists: "An account with this email already exists.",
    enterName: "Enter your full name",
    invalidEmail: "Enter a valid email address",
    minPassword: "Use at least 10 characters",
  },
  verify: {
    eyebrow: "Public verification",
    title: "Verify an offer credential",
    intro:
      "Enter the credential ID printed on a candidate's Verification Passport, or scan its QR code. You'll see only public-safe information.",
    idLabel: "Credential ID",
    submit: "Verify",
  },
  tryDemo: {
    title: "Try it live — no signup",
    aria: "Sign in to a demo account",
    roles: ["Candidate", "HR", "Company", "Admin"],
    hint: "Opens a seeded demo workspace with sample data.",
  },
  employer: {
    loading: "Loading employer profile…",
    eyebrow: "VERIFIED EMPLOYER",
    domain: "Verified domain",
    since: "Verified since",
    validUntil: "Verification valid until",
    noExpiry: "No expiry set",
    offersIssued: "Offers issued on OfferTrust",
    verifiedOffers: "Verified offers",
    none: "None yet",
    fewerThan5: "Fewer than 5",
    statsNote: "Counts are shown in ranges so no individual candidate can be singled out.",
    meaningTitle: "What this means",
    meaning: [
      "OfferTrust confirmed this organization controls the domain above, and the verification is currently active.",
      "Offers it issues are confirmed by the issuer and carry a signed, tamper-evident credential candidates can check.",
      "This is not an endorsement of the employer, its pay or its workplace.",
    ],
    badgeTitle: "Badge for your careers page",
    badgeIntro:
      "Paste this HTML on your site. It links back to this live profile, so it stops working if verification lapses.",
    snippetLabel: "Embed code",
    copy: "Copy",
    notFoundTitle: "No verified employer found",
    notFoundBody:
      "We could not find a currently verified employer for this domain. It may not be on OfferTrust, or its verification may have lapsed. This does not by itself indicate fraud.",
    checkCredential: "Verify a credential",
    home: "OfferTrust home",
  },
  ledger: {
    eyebrow: "Audit integrity",
    title: "Tamper-evident ledger",
    intro:
      "Every action on OfferTrust is written to a hash-chained audit log. Save a signed checkpoint anywhere (email, a public post or a blockchain transaction) and check it later: if any earlier record was edited or deleted, the check fails. Checkpoints contain only a counter, a hash and a time, never personal data.",
    get: "Get signed checkpoint",
    check: "Verify checkpoint",
    jsonLabel: "Checkpoint (JSON)",
    badJson: "Paste a checkpoint in the JSON format shown above.",
    sequence: "sequence",
    verdict: {
      INTACT: "Intact: no audit record up to this checkpoint has been changed or removed.",
      TAMPERED: "Tampered: the ledger no longer matches this checkpoint.",
      UNKNOWN_SEQUENCE: "Not found: the ledger has no entry with this sequence number.",
      INVALID_SIGNATURE: "Invalid: this checkpoint was not signed by OfferTrust, or it was edited.",
    },
  },
} as const;

/** Recursively widens literal strings to `string` while keeping object keys and tuple lengths. */
export type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };

/** Shape every language dictionary must satisfy (derived from `en`). */
export type Dict = Widen<typeof en>;
