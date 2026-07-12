import { Shield } from "lucide-react-native";
import { LegalPage, type LegalSection } from "@/components/LegalPage";

const LAST_UPDATED = "12 July 2026";

const sections: LegalSection[] = [
  {
    title: "Who we are",
    body: "We Outside is operated from Harare, Zimbabwe, and is the data controller for the personal information described in this policy. We process personal information in line with Zimbabwe's Cyber and Data Protection Act [Chapter 12:07]. Questions or requests: hello@weoutside.co.zw.",
  },
  {
    title: "What we collect",
    body: "Account identity: your email address, and if you sign in with Google, the name and profile picture Google shares. Content you create: saved plans, saved spots, reviews, poll votes, and photos you choose to upload. Service records: AI credit usage counts, visit history, and XP needed to run the app. Device data: a push notification token, only if you turn notifications on. We do not use third-party analytics or advertising trackers.",
  },
  {
    title: "Location",
    body: "If you grant location permission, your device position is used to centre the map and rank venues near you. Approximate coordinates may be included in an AI request when you ask for plans around your location. We do not build or store a history of your movements, and you can use the app with location denied.",
  },
  {
    title: "AI processing",
    body: "When you generate a plan or chat with the concierge, your request and relevant venue data are sent to a third-party AI provider (DeepSeek) to produce the response. Please do not include sensitive personal information in AI chats. AI output is generated automatically and may be inaccurate.",
  },
  {
    title: "Processors we use",
    body: "Supabase hosts our database, authentication, and functions. Resend delivers sign-in codes and welcome emails. DeepSeek processes AI requests. Google provides optional sign-in. Expo delivers push notifications. Vercel hosts the web app. Each provider receives only the data needed for its role.",
  },
  {
    title: "Cross-border transfers",
    body: "Our service providers store data on servers located outside Zimbabwe. By creating an account you consent to this transfer, as provided for under section 28 of the Cyber and Data Protection Act. We only use established providers that apply recognised security and confidentiality safeguards.",
  },
  {
    title: "How we use your data",
    body: "To operate and personalise the service, remember your saved places and plans, enforce fair-use limits and moderation, prevent abuse, and send transactional email (sign-in codes and a one-time welcome email). We do not sell personal information and we do not send marketing email.",
  },
  {
    title: "Retention",
    body: "Your data is kept while your account is active. When you delete your account from settings, your personal data is removed from our systems; residual copies in encrypted backups are purged in the normal backup cycle.",
  },
  {
    title: "Your rights",
    body: "Under the Cyber and Data Protection Act you may access, correct, or delete your personal information, object to processing, and withdraw consent. Settings includes self-service tools to export your data, reset AI planning memory, and permanently delete your account. You may also lodge a complaint with POTRAZ, Zimbabwe's data protection authority.",
  },
  {
    title: "Security",
    body: "Data is encrypted in transit. On your device, sessions are encrypted using the platform keychain or keystore. Access to production data is restricted. If a data breach occurs that affects you, we will notify the data protection authority and affected users as required by Zimbabwean law.",
  },
  {
    title: "Age requirement",
    body: "We Outside features venues that serve alcohol and is intended for users aged 18 and over. We do not knowingly collect data from anyone under 18; if we learn we have, we will delete it.",
  },
  {
    title: "Changes & contact",
    body: "We will update the date above when this policy changes and flag material changes in the app. Contact hello@weoutside.co.zw for any privacy request — we aim to respond within a reasonable time as required by law.",
  },
];

export default function PrivacyPolicyScreen() {
  return (
    <LegalPage
      title="Privacy policy"
      icon={Shield}
      intro={`Last updated: ${LAST_UPDATED}. This policy explains what personal data We Outside collects, how it is used, and your rights under Zimbabwe's Cyber and Data Protection Act [Chapter 12:07].`}
      sections={sections}
    />
  );
}
