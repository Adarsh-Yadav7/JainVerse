export const LEGAL_DOCUMENT_KEYS = [
  "terms_conditions",
  "privacy_policy",
  "community_guidelines",
  "cancellation_refund_policy",
  "traveller_agreement",
  "organiser_agreement",
  "food_dietary_policy",
  "photo_content_policy",
] as const;

export type LegalDocumentKey = (typeof LEGAL_DOCUMENT_KEYS)[number];

export type LegalApplicableRole = "traveller" | "organiser";

export type AcceptanceContext =
  | "traveller_registration"
  | "organiser_onboarding"
  | "traveller_booking"
  | "organiser_yatra_creation"
  | "organiser_photo_upload";

export type FoodOptionKey =
  | "jain_meals"
  | "no_onion_garlic"
  | "standard_veg"
  | "other";

export const YATRA_FOOD_OPTIONS: ReadonlyArray<{
  key: FoodOptionKey;
  label: string;
  helper: string;
}> = [
  {
    key: "jain_meals",
    label: "Jain meals available",
    helper: "Genuinely prepared according to stated Jain dietary practices.",
  },
  {
    key: "no_onion_garlic",
    label: "No onion/garlic meals available",
    helper: "Pure vegetarian meals prepared without onion or garlic.",
  },
  {
    key: "standard_veg",
    label: "Standard vegetarian meals",
    helper: "100% vegetarian food (may include root vegetables, onion, or garlic).",
  },
  {
    key: "other",
    label: "Other dietary arrangements",
    helper: "Describe exact meal arrangements (must still be exclusively vegetarian).",
  },
] as const;

export function formatFoodArrangementsSummary(
  foodOptions?: readonly string[] | null,
  foodOtherDetails?: string | null,
  legacyFood?: string | null,
): string {
  const keys = Array.isArray(foodOptions) ? foodOptions : [];
  const labels = keys
    .map((k) => {
      if (k === "other") {
        const detail = foodOtherDetails?.trim();
        return detail ? `Other dietary arrangements: ${detail}` : "Other dietary arrangements";
      }
      return YATRA_FOOD_OPTIONS.find((opt) => opt.key === k)?.label ?? k;
    })
    .filter(Boolean);

  if (labels.length > 0) {
    return labels.join(" · ");
  }
  return legacyFood?.trim() || "Not specified";
}

export const TRAVELLER_ONBOARDING_DOC_KEYS: readonly LegalDocumentKey[] = [
  "terms_conditions",
  "privacy_policy",
  "community_guidelines",
  "traveller_agreement",
] as const;

export const ORGANISER_ONBOARDING_DOC_KEYS: readonly LegalDocumentKey[] = [
  "terms_conditions",
  "privacy_policy",
  "community_guidelines",
  "organiser_agreement",
  "photo_content_policy",
] as const;

export const TRAVELLER_POLICY_LIST_KEYS: readonly LegalDocumentKey[] = [
  "terms_conditions",
  "privacy_policy",
  "traveller_agreement",
  "community_guidelines",
  "cancellation_refund_policy",
  "food_dietary_policy",
] as const;

export const ORGANISER_POLICY_LIST_KEYS: readonly LegalDocumentKey[] = [
  "terms_conditions",
  "privacy_policy",
  "organiser_agreement",
  "community_guidelines",
  "cancellation_refund_policy",
  "food_dietary_policy",
  "photo_content_policy",
] as const;

export type LegalDocumentRecord = {
  id: string;
  document_key: LegalDocumentKey;
  title: string;
  description: string;
  content: string;
  version: string;
  applicable_roles: LegalApplicableRole[];
  is_active: boolean;
  requires_reacceptance: boolean;
  published_at: string;
  updated_at?: string;
  accepted_version?: string | null;
  accepted_at?: string | null;
  needs_acceptance?: boolean;
};

export type LegalConsentStatusResponse = {
  role: "traveller" | "organiser" | "admin";
  onboarding_required: boolean;
  accuracy_confirmed: boolean;
  missing_document_keys: LegalDocumentKey[];
  documents: LegalDocumentRecord[];
  marketing_consent: {
    consent_status: boolean;
    consent_source: string | null;
    accepted_at: string | null;
    withdrawn_at: string | null;
  } | null;
};

export const INITIAL_LEGAL_VERSION = "1.0.0";
export const INITIAL_LEGAL_UPDATED_DATE = "2026-12-17";

export type SeedLegalDocument = {
  document_key: LegalDocumentKey;
  title: string;
  description: string;
  version: string;
  applicable_roles: LegalApplicableRole[];
  is_active: boolean;
  requires_reacceptance: boolean;
  content: string;
};

export const SEED_LEGAL_DOCUMENTS: readonly SeedLegalDocument[] = [
  {
    document_key: "terms_conditions",
    title: "Terms & Conditions",
    description:
      "Platform rules explaining how JainVerse connects travellers with independent Yatra organisers.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller", "organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Acceptance of Terms
By creating an account, signing in, or using the JainVerse mobile application, you agree to these Terms & Conditions and the policies applicable to your role. You must read and accept the required agreements before accessing protected features such as expressing interest in a Yatra, paying for a booking, publishing listings, or uploading Yatra media.

2. About JainVerse
JainVerse is a technology platform that helps travellers discover pilgrimages and group journeys (Yatras) and connect with independent Yatra organisers. Each Yatra is planned, arranged, priced, and conducted by its listed independent organiser — not by JainVerse. Unless explicitly stated otherwise, JainVerse provides the discovery, request, communication, and tracking tools, while the independent organiser is responsible for delivering the Yatra experience.

3. User Accounts
You must provide genuine, complete, and accurate account information. Keep your login credentials and device secure, because you are responsible for activity under your account. If any of your profile, identity, or contact information changes or becomes inaccurate, you must promptly update it.

4. Organiser Listings
Organisers must publish truthful and complete listings, including accurate destinations, starting cities, travel dates, day-by-day itineraries, package prices, meal arrangements, accommodation, transport details, inclusions, exclusions, and cancellation terms. Misleading, fraudulent, duplicate, or materially incomplete listings are strictly prohibited.

5. Bookings and Payments
- Expressing interest in a Yatra does not reserve or confirm a seat.
- The organiser must review and approve your interest request before you can proceed to payment.
- Before paying, travellers must review the Yatra details and complete the required pre-payment policy confirmations.
- Booking confirmation depends on successful payment verification and available seat capacity at the time of confirmation.
- Group chat membership is managed separately and manually by the organiser — completing payment does not automatically add you to a Yatra group.

6. User Conduct
Everyone on JainVerse must interact respectfully and honestly. Fraud, harassment, discrimination, threats, impersonation, unauthorised sharing of another person's details, and misuse of personal information are prohibited.

7. Platform Rights
JainVerse may investigate complaints and reports, moderate or hide listings, remove policy-violating content, restrict features, or suspend/terminate accounts in accordance with JainVerse policies and applicable law.

8. Changes and Termination
JainVerse may update these Terms from time to time. When material changes are made, we will notify users appropriately and may require renewed acceptance before protected features can be used. You may stop using JainVerse at any time and request account deletion through Support, subject to legal, financial, safety, and record-retention requirements.

9. Applicable Law
These Terms & Conditions are governed by the applicable laws of India, subject to mandatory consumer protection and other statutory rights that cannot be excluded by law.

10. Contact and Grievances
For support questions, privacy requests, or grievances, use the in-app Contact Support screen or the official support details configured inside the JainVerse application.`,
  },
  {
    document_key: "privacy_policy",
    title: "Privacy Policy",
    description:
      "How JainVerse collects, uses, shares, secures, and retains personal information.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller", "organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Information Collected
Depending on your role and how you use JainVerse, we may collect:
- Full name
- Mobile phone number
- Email address (if provided)
- Date of birth
- Home city
- Profile photograph
- Occupation category and occupation details
- Yatra interest requests, booking records, receipts, and payment-related records (such as payment screenshots and transaction references)
- Emergency contact details, if collected or provided
- Organiser identity, business, public city, social/website links, and verification records
- Device information, technical diagnostics, audit records, and push notification tokens where applicable.

2. How Information Is Used
We use your information to:
- Create and authenticate accounts
- Maintain and display permitted profile information
- Enable Yatra discovery, interest requests, approvals, and bookings
- Support traveller–organiser communication and group chat coordination
- Assist with payment verification, receipts, refunds, and customer support
- Investigate safety incidents, reports, and complaints, and prevent fraud or misuse
- Comply with legal obligations and improve platform reliability.

3. Public and Private Information
- Public or semi-public traveller profiles (such as to organisers reviewing requests or fellow group context) may display your profile photograph, full name, home city, and occupation details. Your date of birth is used to display calculated age only where needed.
- Your mobile phone number, email address, full date of birth, emergency contact information, and private account records are never publicly exposed on public profiles.
- Public organiser profiles display the organiser's name, business name, logo, description, public city, verification status, published Yatras, ratings/reviews, and public links or contact fields designated for public display.

4. Information Sharing
- When you express interest in or book a Yatra, relevant information needed to evaluate your request and coordinate your journey is shared with that Yatra's organiser.
- We share necessary operational data with trusted payment, storage, notification, and infrastructure service providers strictly to operate JainVerse.
- We may disclose information where required by applicable law or lawful authority.
- JainVerse does not sell your personal information.

5. Data Security
We apply reasonable administrative, technical, and access-control safeguards (including role-based permissions and database row-level security) to help protect personal information. However, no digital platform or transmission method can promise absolute security.

6. Retention and Deletion
You may request account correction or deletion through Support. Certain temporary Yatra materials (such as payment proof files and completed-Yatra chat data) follow scheduled post-Yatra retention and deletion rules, while financial, booking, grievance, audit, and legal consent acceptance records may be retained as required for legal compliance, dispute resolution, and accounting integrity.

7. User Rights
Subject to applicable law, you may request access to, correction of, or deletion of your personal information, and you may withdraw optional consents (such as marketing notifications) at any time without affecting mandatory legal obligations or prior lawful processing.

8. Children and Minors
Eligibility to participate in any specific Yatra follows the age limits and requirements set by the Yatra organiser and applicable law. Where a minor uses JainVerse or participates in a Yatra, appropriate parent or legal guardian consent and supervision are required. If a parent or guardian believes personal information of a minor has been provided inappropriately, please contact Support for review and removal.

9. Policy Changes
If we make material updates to this Privacy Policy, we will update the version and date, notify users in-app, and prompt for renewed acceptance before restricted actions where required.

10. Contact
For privacy inquiries, data rights requests, or grievances, use the in-app Contact Support screen or the official support details configured inside the JainVerse application.`,
  },
  {
    document_key: "community_guidelines",
    title: "Community Guidelines",
    description:
      "Expected standards of respect, honesty, safety, and appropriate communication on JainVerse.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller", "organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Mutual Respect
Treat every traveller, organiser, support staff member, and community participant with courtesy and respect.

2. Respect Jain Values and Practices
Respect Jain principles, tirth sanctity, dietary standards, and religious customs throughout listings, communications, and journeys.

3. Zero Tolerance for Abuse
Harassment, bullying, discrimination, hate speech, intimidation, threats, or abusive language of any kind is strictly prohibited.

4. Honesty and Authenticity
Do not create fake profiles, impersonate another person or sangh, misrepresent identity, or publish deceptive or fraudulent Yatra information.

5. No Spam or Scams
Do not send spam, unsolicited promotions, phishing links, unauthorised payment requests, or misleading financial offers.

6. Respect Privacy and Consent
Never share, screenshot-share, or publish another user's phone number, personal details, payment screenshots, or photographs without their permission.

7. Appropriate Group Chat Use
Yatra group chats exist solely to coordinate the Yatra respectfully. Do not flood group chats with unrelated content, arguments, or inappropriate media.

8. Safety Cooperation
Travellers must follow reasonable safety instructions, timings, and group coordination guidance communicated by organisers during a Yatra.

9. Reporting Issues
If you experience or witness inappropriate behaviour, unsafe conduct, or misleading listings, report it immediately using the in-app reporting or Contact Support feature.

10. Enforcement
JainVerse may investigate reports and take proportionate action, including issuing warnings, hiding or removing content, restricting features, suspending accounts, or permanently terminating access.`,
  },
  {
    document_key: "cancellation_refund_policy",
    title: "Cancellation & Refund Policy",
    description:
      "Rules governing organiser cancellation disclosures, traveller review, and refund handling.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller", "organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Yatra-Specific Cancellation Terms
Every Yatra listed on JainVerse must clearly display the organiser's specific cancellation and refund policy before any payment takes place. Fixed platform-wide refund percentages are not assumed; the applicable terms are the organiser's published terms for that specific Yatra.

2. Traveller Review Before Payment
Travellers must carefully read and confirm the organiser's cancellation and refund policy on the pre-payment review screen before initiating payment.

3. Clear Organiser Disclosures
Organisers must clearly specify:
- Cancellation deadlines and cut-off dates
- Applicable deductions or non-refundable components (if any)
- Refund eligibility criteria
- Expected refund processing timelines and method.
Organisers must not publish vague, misleading, or contradictory refund terms.

4. Organiser Cancellations and Material Changes
If an organiser cancels a Yatra or makes material changes to dates, route, or core arrangements, the organiser must promptly inform confirmed participants and clearly communicate the applicable refund or alternative arrangement in accordance with their published policy and applicable law.

5. Payment Failures, Duplicates, and Disputes
If you experience a failed debit, duplicate payment, or payment verification dispute, contact the organiser and report the transaction through JainVerse Contact Support with your receipt or transaction reference so the issue can be reviewed.

6. Refund Processing
Refund initiation and settlement timelines depend on the actual payment method or payment provider used and verification by the responsible party. Never rely on unverified claims outside the recorded booking details.

7. Statutory Rights Protected
Nothing in this policy or in an organiser's listing waives or reduces mandatory consumer protection rights available under applicable Indian law.`,
  },
  {
    document_key: "traveller_agreement",
    title: "Traveller Agreement",
    description:
      "Terms governing how travellers express interest, confirm seats, participate, and review Yatras.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Accurate Information
You must provide truthful, accurate profile, age, and booking details. Providing false identity or eligibility details may lead to declined requests or booking cancellation.

2. Reviewing Yatra Details Before Paying
Before making any payment, you are responsible for reviewing the Yatra itinerary, destination, travel dates, duration, package price, meal arrangements, accommodation, transport, inclusions, exclusions, and cancellation policy.

3. Interest, Approval, and Confirmation
- Submitting "I'm interested" sends a request to the organiser and does not reserve a seat.
- You can proceed to payment only after the organiser approves your request.
- Your booking is confirmed only after your payment succeeds/is verified and a seat is available at confirmation time.

4. Respectful Participation & Safety
During a Yatra, you agree to cooperate with reasonable safety guidance, respect group schedules and shared spaces, and behave courteously toward organisers, hosts, and fellow travellers.

5. Personal Responsibility
You should carefully evaluate your own health, fitness, dietary needs, and suitability for the Yatra route and schedule, and communicate any relevant needs or allergies to the organiser prior to booking. Nothing in this Agreement waives any legal rights or responsibilities that cannot lawfully be waived.

6. Group Chat Access
Completing payment does not automatically add you to the Yatra group chat. The organiser manually manages group membership, and only authorised group members may view or participate in the Yatra group chat.

7. Genuine Reviews
You may submit a rating and review only when eligible under JainVerse's completed-Yatra review rules. All reviews must reflect genuine, first-hand experience and remain respectful.

8. Reporting & Complaints
If you encounter inaccurate listings, food-policy concerns, misconduct, or safety issues, you may raise a complaint or contact JainVerse Support through the app.`,
  },
  {
    document_key: "organiser_agreement",
    title: "Organiser Agreement",
    description:
      "Responsibilities of independent Yatra organisers regarding listings, food, safety, payments, and traveller data.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Genuine Identity and Verification
You must provide accurate personal, sangh/business, payment, and contact details and cooperate promptly with reasonable verification or compliance requests from JainVerse.

2. Accurate Yatra Information
Every Yatra you publish must accurately state its destination, starting city, departure and return dates, duration, day-by-day itinerary, price, inclusions, exclusions, accommodation, transport, meal arrangements, and cancellation policy. Misleading, deceptive, or incomplete listings are prohibited.

3. Planning and Conducting Yatras
You are solely responsible for planning, arranging, and conducting the Yatras you publish — including transport, lodging, meals, local permits, guides, safety coordination, and timely updates to travellers. You must comply with all applicable laws and obtain required permissions.

4. Traveller Approval, Seats & Group Management
- Review traveller interest requests fairly and promptly.
- Never misrepresent available seat counts.
- Always follow JainVerse's approval, payment verification, and seat-management workflow.
- Payment alone does not automatically add a traveller to the Yatra group; you must manually manage and verify group membership according to JainVerse rules.

5. Strictly Vegetarian Food Requirement
- Every meal arranged, supplied, or included in a JainVerse Yatra must be exclusively vegetarian (no meat, poultry, fish, seafood, or eggs).
- You must source Yatra meals only from exclusively vegetarian kitchens or establishments.
- Clearly disclose whether meals are Jain meals, no onion/garlic meals, standard vegetarian meals, or other vegetarian arrangements.
- Never label standard vegetarian food as Jain food.
- Food & Dietary Policy compliance is confirmed separately when creating or materially editing each Yatra (not at first login).

6. Transparent Pricing & Refunds
Disclose the full package price and any exclusions upfront, publish clear cancellation and refund terms before accepting payment, and honour your published terms and applicable consumer law.

7. Traveller Safety & Incidents
Clearly communicate safety instructions, travel updates, and emergency arrangements, take reasonable steps to coordinate assistance during the Yatra, and promptly notify travellers of any material schedule changes or incidents.

8. Respecting Traveller Data
Use traveller data strictly to evaluate requests and coordinate the specific Yatra. You must protect emergency and contact information and must never sell, misuse, or share traveller data outside legitimate Yatra coordination.

9. Photos and Content
You must hold permission to upload every photograph or document you share, obtain appropriate consent from identifiable individuals (and parent/guardian consent for minors), and comply with the JainVerse Photo & Content Policy.

10. Complaints and Reviews
Cooperate honestly with complaint investigations and never threaten, pressure, or retaliate against any traveller who leaves an honest review or files a report.

11. Platform Enforcement
JainVerse may investigate issues, hide or unpublish listings, restrict features, or suspend/terminate organiser accounts under its policies and law. Verification or listing visibility on JainVerse does not constitute an endorsement or guarantee by JainVerse of trip quality, safety, or organiser performance.

12. Independent Provider Relationship
You operate as an independent Yatra organiser responsible for your own services and legal compliance. Nothing in this clause limits or removes any responsibility JainVerse may bear under applicable law.`,
  },
  {
    document_key: "food_dietary_policy",
    title: "Food & Dietary Policy",
    description:
      "Mandatory exclusively vegetarian standard and honest Jain / no onion-garlic meal disclosures for every Yatra.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["traveller", "organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Exclusively Vegetarian Food Requirement
All meals arranged, supplied, served, or included as part of any Yatra listed on JainVerse must be 100% vegetarian. This strictly excludes all meat, poultry, fish, seafood, and eggs. Organisers must use exclusively vegetarian establishments and kitchens for all meals represented as JainVerse Yatra meals.

2. Honest Jain Food Disclosure
Standard vegetarian food is not automatically Jain food. Organisers must clearly and accurately disclose the exact meal arrangement provided on each Yatra:
- Jain meals available
- No onion and no garlic meals available
- Standard vegetarian meals
- Other dietary arrangements (with an accurate written description).

3. Accuracy Before Booking
Organisers must never claim or imply that meals are Jain-compliant unless the ingredients, kitchen sourcing, and preparation genuinely satisfy those requirements. Any limitations, transit meal constraints, or days where meals are excluded must be disclosed clearly before a traveller pays.

4. Traveller Responsibility
Travellers should review the Yatra's published meal arrangements carefully before confirming payment and should proactively inform the organiser about food allergies, medical dietary restrictions, or strict dietary expectations prior to booking.

5. Reporting Violations
Any misrepresentation of Jain meals or violation of the exclusively vegetarian standard may be reported through JainVerse Support or complaint tools for investigation and enforcement.`,
  },
  {
    document_key: "photo_content_policy",
    title: "Photo & Content Policy",
    description:
      "Permissions, individual consent, safety, and moderation rules for organiser Yatra covers and galleries.",
    version: INITIAL_LEGAL_VERSION,
    applicable_roles: ["organiser"],
    is_active: true,
    requires_reacceptance: true,
    content: `Last updated: ${INITIAL_LEGAL_UPDATED_DATE}
Version: ${INITIAL_LEGAL_VERSION}

1. Ownership & Upload Permission
You must own the copyright or hold valid permission for every cover image, itinerary file, and post-Yatra gallery photograph you upload to JainVerse.

2. Consent of Identifiable People
Before uploading photographs that show identifiable travellers, guides, or bystanders, you must obtain their appropriate consent for sharing the image in the Yatra gallery and organiser profile.

3. Minors
Do not upload photographs showing minors without clear permission from their parent or legal guardian.

4. Prohibited Content
Do not upload private, sensitive, defamatory, misleading, unlawful, unsafe, or culturally disrespectful content, or images containing private documents or personal contact data.

5. Display & Promotional Use
Approved photos may be displayed within the relevant Yatra gallery, your public organiser profile, and JainVerse discovery surfaces in line with app privacy settings. Uploading a photo does not grant JainVerse unlimited rights to use your photographs for external advertising without separate, explicit permission.

6. Organiser Responsibility & Moderation
You remain responsible for all content you upload. JainVerse may hide or remove photographs or galleries that are reported or found to violate this Policy or applicable law.`,
  },
] as const;

export function getSeedLegalDocument(key: LegalDocumentKey): SeedLegalDocument {
  const doc = SEED_LEGAL_DOCUMENTS.find((item) => item.document_key === key);
  if (!doc) {
    throw new Error(`Unknown legal document key: ${key}`);
  }
  return doc;
}
