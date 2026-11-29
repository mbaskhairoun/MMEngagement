import { Countdown } from "@/components/site/Countdown";
import { DressCode } from "@/components/site/DressCode";
import { Footer } from "@/components/site/Footer";
import { Gallery } from "@/components/site/Gallery";
import { Hero } from "@/components/site/Hero";
import { RsvpSection } from "@/components/site/rsvp/RsvpSection";
import { SiteShell } from "@/components/site/SiteShell";
import { TheDay } from "@/components/site/TheDay";
import { TravelStay } from "@/components/site/TravelStay";
import { Wave } from "@/components/site/Wave";
import { Welcome } from "@/components/site/Welcome";

export default function HomePage() {
  return (
    <SiteShell footer={<Footer />}>
      {/* One filmed shore from the first screen to the fireworks: the opening
          sections sit on it under a cream haze, which lifts for the timeline */}
      <TheDay
        prelude={
          <>
            <Hero />
            <Welcome />
            <Countdown />
          </>
        }
      />
      {/* After the fireworks the page stays in the night */}
      <div className="night">
        <Wave top="#2a3449" bottom="var(--sea-50)" crest={false} />
        <TravelStay />
        <DressCode />
        <Gallery />
        <Wave top="var(--cream-100)" bottom="var(--sea-100)" crest={false} />
        <RsvpSection />
      </div>
    </SiteShell>
  );
}
