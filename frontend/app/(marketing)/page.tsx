import { Hero } from "@/components/marketing/hero";
import { CtaSection } from "@/components/marketing/cta-section";
import { DemoVideoSection } from "@/components/marketing/demo-video-section";
import { FaqSection } from "@/components/marketing/faq-section";
import { Footer } from "@/components/marketing/footer";
import { HowSection } from "@/components/marketing/how-section";
import { Navbar } from "@/components/marketing/navbar";
import { PrincipleStrip } from "@/components/marketing/principle-strip";
import { PrivacySection } from "@/components/marketing/privacy-section";
import { ProblemSection } from "@/components/marketing/problem-section";
import { EmployerCheckSection } from "@/components/marketing/employer-check";
import { ScamCheckSection } from "@/components/marketing/scam-check";
import { RolesSection } from "@/components/marketing/roles-section";
import { TransparencySection } from "@/components/marketing/transparency-section";
import { TryDemo } from "@/components/marketing/try-demo";

export default function Landing() {
  return (
    <div className="bg-canvas">
      <Navbar />
      <main>
        <Hero />
        <TryDemo />
        <PrincipleStrip />
        <ScamCheckSection />
        <EmployerCheckSection />
        <ProblemSection />
        <HowSection />
        <DemoVideoSection />
        <RolesSection />
        <PrivacySection />
        <TransparencySection />
        <FaqSection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
