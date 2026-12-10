import type { Metadata } from "next";
import Link from "next/link";
import BossShowcase from "../src/components/ui/BossShowcase";
import "./boss-monochrome.css";

export const metadata: Metadata = { title: "Boss AI — Business, reimagined.", description: "A clearer way to manage your small business. Explore Boss AI and request a demo.", alternates: { canonical: "/" } };
function Brand() { return <span className="bw-brand"><svg viewBox="0 0 72 72" width="38" height="38" aria-hidden="true"><path fill="currentColor" d="M0 0H34A34 34 0 0 1 0 34ZM0 38A34 34 0 0 1 34 72H0ZM36 0Q36 36 72 36Q36 36 36 72Q36 36 0 36Q36 36 36 0Z"/></svg><span>Boss AI</span></span>; }
const features = [
  ["01", "Clarity for every decision.", "Understand your business health and focus on the priorities that matter."],
  ["02", "Less administrative work.", "Explore AI-assisted support for daily tasks, customer follow-ups and operations."],
  ["03", "Better business connections.", "Preview a simpler way to manage supplier relationships and collaborate with vendors. Availability is subject to pilot readiness."],
];
const faq = [
  ["What is Boss AI?", "Boss AI is a business operating system designed to help small businesses understand their operations and manage daily priorities with AI-assisted tools."],
  ["Who is Boss AI designed for?", "Small business owners and teams across service, retail and professional industries."],
  ["Can I connect my vendors?", "Vendor collaboration is in development. Ask about availability when requesting a demo."],
  ["Does Boss AI replace my team?", "Boss AI is designed to support your team. You remain responsible for business decisions."],
  ["Can I connect existing software?", "Integration availability depends on your tools and configuration. We can discuss your needs during a demo."],
  ["How do I get started?", "Request a demo or create an account to explore the currently available experience."],
];
export default function LandingPage() {
  return <div className="bw-landing">
    <header className="bw-nav"><Link href="/" aria-label="Boss AI home"><Brand/></Link><nav aria-label="Main navigation"><a href="#platform">Platform</a><a href="#features">Solutions</a><a href="#experience">Experience</a><a href="#faq">FAQ</a></nav><div className="bw-actions"><Link href="/auth/sign-in">Sign in</Link><Link className="bw-button" href="/waitlist">Request a demo ↗</Link></div></header>
    <main>
      <section className="bw-hero bw-dark"><div><p className="bw-kicker">A new era of business intelligence</p><h1>Built for <em>business.</em><br/>Designed for you.</h1><p className="bw-lead">Meet a more intelligent way to manage your business, simplify your operations and connect with the people who make it possible.</p><div className="bw-actions"><Link className="bw-button" href="/waitlist">Request a demo ↗</Link><a className="bw-outline" href="#experience">Explore Boss AI</a></div></div><svg className="bw-orbit" viewBox="0 0 340 240" aria-hidden="true">{Array.from({length:24},(_,i)=><ellipse key={i} cx="170" cy="120" rx={35+i*4.7} ry={12+i*3.4} transform={`rotate(${i*8} 170 120)`} fill="none" stroke="currentColor" strokeOpacity={.18+i*.025} strokeWidth=".7"/>)}<circle cx="170" cy="120" r="4" fill="currentColor"/></svg></section>
      <div className="bw-strip">Built for small businesses <span>•</span> Service teams <span>•</span> Retail <span>•</span> Professional practices</div>
      <section id="platform" className="bw-section"><p className="bw-kicker">01 / A different perspective</p><h2>Running a business shouldn&apos;t mean <em>running everything.</em></h2><p className="bw-lead">Your business deserves more than disconnected tools, repetitive tasks and endless administrative work. Boss AI is designed around a simpler, more connected experience.</p></section><section id="features" className="bw-section"><p className="bw-kicker">01 / Capabilities</p><h2>Small business.<br/><em>Big possibilities.</em></h2><div className="bw-cascade">{features.map(([n,title,copy])=><article key={n}><span className="bw-kicker">{n}</span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
      <section id="experience" className="bw-section bw-paper"><p className="bw-kicker">02 / The experience</p><h2>Everything that matters.<br/><em>Together.</em></h2><BossShowcase/><div className="bw-grid">{["Understand your business","Review your priorities","Stay in control"].map((t,i)=><article key={t}><span className="bw-kicker">0{i+1}</span><h3>{t}</h3></article>)}</div></section>
      <section id="faq" className="bw-section bw-faq"><p className="bw-kicker">03 / Questions</p><h2>Good questions.<br/><em>Clear answers.</em></h2>{faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      <section className="bw-dark bw-section bw-cta"><h2>Your business. Your future.<br/><em>Reimagined.</em></h2><Link className="bw-button" href="/waitlist">Request a demo ↗</Link></section>
    </main>
    <footer className="bw-footer"><div><Brand/><p>Business, reimagined.</p></div><nav aria-label="Footer navigation"><a href="#features">Features</a><a href="#faq">FAQ</a><Link href="/waitlist">Contact / demo</Link><Link href="/auth/sign-in">Sign in</Link><Link href="/legal/privacy">Privacy</Link><Link href="/legal/terms">Terms</Link></nav><p>© 2026 Boss AI. All rights reserved.</p></footer>
  </div>;
}
