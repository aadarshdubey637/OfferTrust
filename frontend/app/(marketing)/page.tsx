import { Hero } from "@/components/marketing/hero";
import {
  CtaSection,
  FaqSection,
  Footer,
  HowSection,
  Navbar,
  PrincipleStrip,
  PrivacySection,
  ProblemSection,
  RolesSection,
  TransparencySection,
} from "@/components/marketing/sections";

export default function Landing() {
  return (
    <div className="bg-white">
      <Navbar />
      <main>
        <Hero />
        <PrincipleStrip />
        <ProblemSection />
        <HowSection />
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
