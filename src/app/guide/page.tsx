import { MapGuide } from "@/components/MapGuide";

export default function GuidePage() {
  return (
    <main className="shell home">
      <header className="hero">
        <p className="eyebrow">Hideout</p>
        <h1>Map guide</h1>
        <p className="lede">A picture key for the hex map. Share this page with anyone joining a search.</p>
      </header>
      <section className="card">
        <MapGuide />
        <a className="guide-home" href="/">
          Back to Hideout
        </a>
      </section>
    </main>
  );
}
