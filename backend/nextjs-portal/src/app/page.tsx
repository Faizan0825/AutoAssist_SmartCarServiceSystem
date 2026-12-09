import Link from 'next/link';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';

const STEPS = [
  ['Describe the problem', 'Choose your car, tell us what is wrong and name your price.'],
  ['Compare offers', 'Verified mechanics nearby accept your price or send their own.'],
  ['Choose and follow', 'Book one mechanic, see when they arrive, and pay after the repair.'],
];
const QUESTIONS = [
  ['Who sees my phone number?', 'Only the mechanic you book. Before that, mechanics see your first name, your area and the problem.'],
  ['Can the price go up?', 'Only if you approve it in the app. The mechanic has to explain the extra cost first.'],
  ['Who are the mechanics?', 'Independent mechanics. Our team checks their CNIC and documents before they can send offers.'],
  ['How do I pay?', 'In cash, directly to the mechanic, after the repair. You get an invoice in the app.'],
];

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Navbar />
      <main className="flex-1">
        <section className="bg-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 py-20 space-y-6">
            <h1 className="text-4xl sm:text-5xl font-extrabold max-w-2xl leading-tight">Get your car fixed at a price you agree to</h1>
            <p className="text-lg text-slate-300 max-w-xl">Send one request. Several mechanics make an offer. You choose.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/dashboard/user?request=new" className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold">Find a mechanic</Link>
              <Link href="/signup" className="px-6 py-3.5 rounded-xl border border-slate-600 hover:bg-slate-800 font-bold">Work as a mechanic</Link>
            </div>
          </div>
        </section>
        <section className="max-w-6xl mx-auto px-4 py-16">
          <h2 className="text-2xl font-extrabold text-slate-900 mb-8">How it works</h2>
          <ol className="grid md:grid-cols-3 gap-8">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className="text-emerald-700 font-extrabold">{i + 1}</span>
                <h3 className="font-bold text-slate-900">{title}</h3>
                <p className="text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="bg-slate-50">
          <div className="max-w-6xl mx-auto px-4 py-16">
            <h2 className="text-2xl font-extrabold text-slate-900 mb-8">Questions</h2>
            <dl className="grid md:grid-cols-2 gap-8">
              {QUESTIONS.map(([question, answer]) => (
                <div key={question}>
                  <dt className="font-bold text-slate-900">{question}</dt>
                  <dd className="text-slate-600">{answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
