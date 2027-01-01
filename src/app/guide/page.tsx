import { MapGuide } from "@/components/MapGuide";

export default function GuidePage() {
  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Hideout</p>
        <h1>Map guide</h1>
        <p className="muted">A picture key for the Singapore island map. Share this page with anyone joining a search.</p>
      </header>
      <section className="card">
        <MapGuide />
        <a className="btn" href="/">
          Back to Hideout
        </a>
      </section>
    </main>
  );
}
