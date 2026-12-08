import type { Metadata } from "next";
import Link from "next/link";
import BossShowcase from "../src/components/ui/BossShowcase";
import "./boss-monochrome.css";

export const metadata: Metadata = { title: "BOSS — Business, made simpler", description: "A clearer way to manage your small business. Explore BOSS and request a demo.", alternates: { canonical: "/" } };
function Brand() { return <span className="bw-brand"><svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><path fill="currentColor" d="M3 3h15v15H3zM22 3h15v15H22zM3 22h15v15H3zM22 22h15L22 37z"/></svg><span>BOSS<span className="bw-ai"> AI</span></span></span>; }
const features = [
  ["01", "Clarity for every decision.", "Understand your business health and focus on the priorities that matter."],
  ["02", "Less administrative work.", "Explore AI-assisted support for daily tasks, customer follow-ups and operations."],
  ["03", "Better business connections.", "Preview a simpler way to manage supplier relationships and collaborate with vendors. Availability is subject to pilot readiness."],
];
const faq = [
  ["What is BOSS?", "BOSS is a business operating system designed to help small businesses understand their operations and manage daily priorities with AI-assisted tools."],
  ["Who is BOSS designed for?", "Small business owners and teams across service, retail and professional industries."],
  ["Can I connect my vendors?", "Vendor collaboration is in development. Ask about availability when requesting a demo."],
  ["Does BOSS replace my team?", "BOSS is designed to support your team. You remain responsible for business decisions."],
  ["Can I connect existing software?", "Integration availability depends on your tools and configuration. We can discuss your needs during a demo."],
  ["How do I get started?", "Request a demo or create an account to explore the currently available experience."],
];
export default function LandingPage() {
  return <div className="bw-landing">
    <header className="bw-nav"><Link href="/" aria-label="BOSS home"><Brand/></Link><nav aria-label="Main navigation"><a href="#features">Features</a><a href="#experience">Experience</a><a href="#faq">FAQ</a></nav><div className="bw-actions"><Link href="/auth/sign-in">Sign in</Link><Link className="bw-button" href="/waitlist">Request a demo ↗</Link></div></header>
    <main>
      <section className="bw-hero"><div><p className="bw-kicker">Business Operating System Suite</p><h1>Run your business.<br/><span>Not your to-do list.</span></h1><p className="bw-lead">A clearer view of your business. AI-assisted everyday work. More time for what matters.</p><div className="bw-actions"><Link className="bw-button" href="/waitlist">Request a demo ↗</Link><a className="bw-outline" href="#experience">Explore BOSS</a></div></div><BossShowcase/></section>
      <div className="bw-strip">Built for small businesses <span>•</span> Service teams <span>•</span> Retail <span>•</span> Professional practices</div>
      <section id="features" className="bw-section"><p className="bw-kicker">01 / Capabilities</p><h2>Less complexity.<br/>More possibility.</h2><div className="bw-cascade">{features.map(([n,title,copy])=><article key={n}><span className="bw-kicker">{n}</span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
      <section id="experience" className="bw-dark bw-section"><p className="bw-kicker">02 / The experience</p><h2>Know what matters.<br/>Move with confidence.</h2><div className="bw-grid">{["Understand your business","Review your priorities","Stay in control"].map((t,i)=><article key={t}><span className="bw-kicker">0{i+1}</span><h3>{t}</h3></article>)}</div></section>
      <section id="faq" className="bw-section bw-faq"><p className="bw-kicker">03 / Questions</p><h2>Good to know.</h2>{faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      <section className="bw-dark bw-section bw-cta"><h2>Make room for<br/>better business.</h2><Link className="bw-button" href="/waitlist">Request a demo ↗</Link></section>
    </main>
    <footer className="bw-footer"><div><Brand/><p>Business, made simpler.</p></div><nav aria-label="Footer navigation"><a href="#features">Features</a><a href="#faq">FAQ</a><Link href="/waitlist">Contact / demo</Link><Link href="/auth/sign-in">Sign in</Link><Link href="/legal/privacy">Privacy</Link><Link href="/legal/terms">Terms</Link></nav><p>© 2026 BOSS. All rights reserved.</p></footer>
  </div>;
}
