"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";

const SRC = "/videos/offertrust-demo.mp4";
const POSTER = "/videos/offertrust-demo-poster.jpg";
const CAPTIONS = "/videos/offertrust-demo.en.vtt";

const STEPS: [string, string][] = [
  ["Upload", "Upload a PDF; OCR pulls salary and company details."],
  ["Verify", "Thirteen explainable checks and issuer confirmation."],
  ["Share with consent", "HR sees only what you approve, for as long as you allow."],
];

/**
 * "See it in action" landing section: a narrated product walkthrough.
 * The video autoplays muted only while it is on screen (never with reduced motion);
 * "Play with sound" unmutes and restarts it, since browsers block autoplay with sound.
 */
export function DemoVideoSection() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [withSound, setWithSound] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {
            /* Autoplay can be refused; native controls remain available. */
          });
        } else {
          video.pause();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  /** Unmute and replay from the start (a user gesture, so sound is allowed). */
  function playWithSound() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    video.currentTime = 0;
    setWithSound(true);
    video.play().catch(() => setWithSound(false));
  }

  return (
    <section id="demo" aria-labelledby="demo-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading
        id="demo-title"
        eyebrow="See it in action"
        title="How OfferTrust verifies an offer"
        intro="A 90-second narrated walkthrough: a candidate verifies an offer, then HR checks it with consent."
      />
      <figure className="mx-auto mt-10 max-w-4xl">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-forest shadow-pop">
          <video
            ref={videoRef}
            className="block aspect-video w-full"
            src={SRC}
            poster={POSTER}
            aria-label="OfferTrust product demo: verifying a job offer and sharing it with consent"
            playsInline
            muted
            loop
            controls
            preload="none"
            onVolumeChange={(e) => setWithSound(!e.currentTarget.muted)}
          >
            <track kind="captions" srcLang="en" label="English" default src={CAPTIONS} />
          </video>
          {!withSound && (
            <button
              type="button"
              onClick={playWithSound}
              aria-label="Play the demo video from the start with sound"
              className="absolute top-4 right-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink shadow-pop transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Volume2 className="h-4 w-4 text-brand" aria-hidden="true" /> Play with sound
            </button>
          )}
        </div>
        <figcaption className="mt-3 text-center text-sm text-slate">
          Recorded on the live app with demo data. Captions are available in the player.
        </figcaption>
      </figure>
      <ol className="mx-auto mt-8 grid max-w-4xl gap-5 sm:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <li key={title} className={cardClass}>
            <span className="font-mono text-sm font-semibold text-brand">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="mt-2 text-lg font-semibold text-ink">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
