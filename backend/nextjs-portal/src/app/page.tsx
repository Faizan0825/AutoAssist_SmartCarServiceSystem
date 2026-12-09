'use client';

import React from 'react';
import Link from 'next/link';
import {
  BadgeCheck, Banknote, Car, ClipboardList, Eye, EyeOff, FileText, KeyRound, MapPinned, MessageSquare, Scale, ShieldCheck, Siren,
  Star, Tags, Truck, UserCheck, Wrench,
} from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useConfig } from '@/lib/config';

const STEPS = [
  ['Describe the problem', 'Choose your car, pick what is wrong, add photos and write a few words. It takes about two minutes.', ClipboardList],
  ['Name your price', 'Say what you want to pay. You see the usual price for the repair when enough jobs have been paid.', Tags],
  ['Compare the offers', 'Verified mechanics near you accept your price or send their own. You see their rating, experience, distance and arrival time.', Scale],
  ['Choose and book', 'Nobody is chosen for you. Pick the mechanic you trust, or suggest a different price first.', UserCheck],
  ['Follow the repair', 'See when the mechanic is on the way, share the start code when you meet, and approve any extra cost.', MapPinned],
  ['Pay and review', 'Pay the mechanic in cash after the repair. You get an invoice in the app, and you can rate the mechanic.', Banknote],
] as const;

const PROMISES = [
  [EyeOff, 'Your number stays private', 'Mechanics see your first name, your area and the problem. Only the mechanic you book sees your phone number and exact address.'],
  [Scale, 'The price cannot creep up', 'A mechanic cannot raise the agreed price quietly. An extra cost needs a reason, and it counts only when you approve it in the app.'],
  [KeyRound, 'The start code', 'Work begins only after you give the mechanic a four-digit code in person. Nobody can start a job without you.'],
  [BadgeCheck, 'Checked mechanics', 'Every mechanic sends a CNIC and other documents. Our team approves them before they can send a single offer.'],
  [MapPinned, 'Live position, only on the way', 'You see the mechanic on the map while they drive to you. Sharing stops the moment they arrive.'],
  [FileText, 'A record of every job', 'Invoices, photos from before and after the repair, and the whole history stay in your account.'],
] as const;

const COMPARE = [
  ['Finding a mechanic', 'Ask around, phone several workshops', 'One request reaches the mechanics near you'],
  ['The price', 'You hear it after the car is opened', 'You name it first and compare offers'],
  ['Extra costs', 'Often a surprise at the end', 'Written down and only with your approval'],
  ['Who is the mechanic?', 'A stranger', 'Verified, with ratings from real customers'],
  ['Your phone number', 'Given to everyone you call', 'Shared only with the mechanic you book'],
  ['Proof of the work', 'Nothing in writing', 'Photos, invoice and history in the app'],
] as const;

const MECHANIC_POINTS = [
  'Jobs come to you: see requests near you, filtered by the kind of work you do.',
  'You set your own price. Accept the customer’s price in one tap, or send your own offer.',
  'Go online when you are free and offline when you are not. Nobody can force a job on you.',
  'Customers can suggest another price. You decide whether to agree.',
  'Your ratings and finished jobs build your profile, so good work brings more customers.',
  'Earnings, commission and every invoice in one place.',
];

const QUESTIONS = [
  ['Who sees my phone number?', 'Only the mechanic you book. Before that, mechanics see your first name, your area and the problem. If a mechanic writes a phone number into a chat before booking, it is hidden.'],
  ['Can the price go up?', 'Only if you approve it. The mechanic has to explain the extra cost and can add photos. You can decline, and the agreed price stays the same.'],
  ['What if nobody sends an offer?', 'You can give your request more time, raise your price, or send it again. The request also stays open while mechanics come online.'],
  ['Who are the mechanics?', 'Independent mechanics and workshops. Our team checks their identity documents before they can send offers. You can read their profile and reviews before you decide.'],
  ['How do I pay?', 'In cash, directly to the mechanic after the repair. You tell the app that you paid, the mechanic confirms it, and you get an invoice. Card and mobile wallet payments are not available yet.'],
  ['Can I cancel?', 'Yes, with a reason, until the mechanic reaches the step set in the app rules. After that, use “Report a problem” and our support team looks at the booking.'],
  ['What if the repair goes wrong?', 'Open the booking and choose “Report a problem” for up to seven days after the repair. The booking pauses and our support team reads both sides.'],
  ['Is there roadside help?', 'Yes: breakdown, flat tyre, dead battery and towing, in the areas where it is switched on. It is not the police or an ambulance. If somebody is in danger, call 1122 or 15 first.'],
  ['What does it cost to use AutoAssist?', 'Customers pay the repair price and a small service fee when one is set. Mechanics pay AutoAssist a commission on each paid job. Both amounts are shown in the app before you agree.'],
  ['Which languages?', 'English and Urdu in the mobile app.'],
];

export default function HomePage() {
  const config = useConfig();
  const cities = config ? Array.from(new Set(config.areas.map((area) => area.city))) : [];
  const repairs = config?.categories.filter((c) => !c.isEmergency) || [];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Navbar />
      <main className="flex-1">
        {/* Hero */}
        <section className="bg-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 py-20 md:py-28 grid md:grid-cols-2 gap-10 items-center">
            <div className="space-y-6">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400"><ShieldCheck className="w-4 h-4" /> Verified mechanics across Pakistan</p>
              <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight">Get your car fixed at a price you agree to</h1>
              <p className="text-lg text-slate-300 max-w-xl">Send one request. Several mechanics near you make an offer. You compare them and choose, and nothing changes the price without your approval.</p>
              <div className="flex flex-wrap gap-3">
                <Link href="/dashboard/user?request=new" className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold">Find a mechanic</Link>
                <Link href="/signup" className="px-6 py-3.5 rounded-xl border border-slate-600 hover:bg-slate-800 font-bold">Work as a mechanic</Link>
              </div>
              {cities.length > 0 && <p className="text-sm text-slate-400">Available in {cities.slice(0, 6).join(', ')}{cities.length > 6 ? ` and ${cities.length - 6} more cities` : ''}.</p>}
            </div>
            <div className="bg-slate-800 rounded-2xl p-6 space-y-4 border border-slate-700" aria-label="Example of an offer">
              <p className="text-xs uppercase tracking-wider text-slate-400">An example</p>
              <div className="bg-white text-slate-900 rounded-xl p-4 space-y-1">
                <p className="text-sm text-slate-500">Toyota Corolla 2019 · Brakes squeak</p>
                <p className="font-bold">Your price: Rs. 5,000</p>
              </div>
              {[['Workshop A', '4.8', 'Arrives in 20 min', 'Rs. 4,800'], ['Workshop B', '4.6', 'Arrives in 35 min', 'Rs. 5,000'], ['Workshop C', 'New', 'Arrives in 15 min', 'Rs. 4,500']].map(([name, rating, time, price]) => (
                <div key={name} className="bg-slate-900 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold flex items-center gap-1.5">{name} <span className="text-amber-400 flex items-center gap-0.5 text-sm"><Star className="w-3.5 h-3.5 fill-amber-400" />{rating}</span></p>
                    <p className="text-sm text-slate-400">{time}</p>
                  </div>
                  <p className="font-extrabold text-emerald-400">{price}</p>
                </div>
              ))}
              <p className="text-xs text-slate-500">Illustration only. Names and prices are made up.</p>
            </div>
          </div>
        </section>

        {/* What it is, in short */}
        <section className="max-w-6xl mx-auto px-4 py-16 grid md:grid-cols-3 gap-8 text-center">
          {[[Wrench, 'Real mechanics', 'Independent mechanics and workshops, each checked by our team.'], [Tags, 'Your price first', 'You say what you want to pay, mechanics answer.'], [ShieldCheck, 'Protected from start to end', 'Private details, written prices, a start code and an invoice.']].map(([Icon, title, text]: any) => (
            <div key={title} className="space-y-2">
              <Icon className="w-9 h-9 text-emerald-600 mx-auto" />
              <h2 className="font-bold text-slate-900 text-lg">{title}</h2>
              <p className="text-slate-600">{text}</p>
            </div>
          ))}
        </section>

        {/* How it works */}
        <section id="how" className="bg-slate-50">
          <div className="max-w-6xl mx-auto px-4 py-16">
            <h2 className="text-3xl font-extrabold text-slate-900">How it works for car owners</h2>
            <p className="text-slate-600 mt-2 max-w-2xl">From the first photo to the invoice, in six steps.</p>
            <ol className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
              {STEPS.map(([title, text, Icon], i) => (
                <li key={title} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-emerald-600 text-white font-extrabold flex items-center justify-center">{i + 1}</span>
                    <Icon className="w-6 h-6 text-slate-400" />
                  </div>
                  <h3 className="font-bold text-slate-900">{title}</h3>
                  <p className="text-slate-600 text-sm">{text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10"><Link href="/dashboard/user?request=new" className="inline-block px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Send your first request</Link></div>
          </div>
        </section>

        {/* Repairs */}
        <section className="max-w-6xl mx-auto px-4 py-16">
          <h2 className="text-3xl font-extrabold text-slate-900">What can we repair?</h2>
          <p className="text-slate-600 mt-2 max-w-2xl">Choose the kind of problem when you send your request. The list is the one our team keeps up to date.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
            {!config && [1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="h-28 rounded-2xl bg-slate-100 animate-pulse" />)}
            {repairs.map((c) => (
              <Link key={c.key} href="/dashboard/user?request=new" className="rounded-2xl border border-slate-200 p-5 hover:border-emerald-500 transition">
                <h3 className="font-bold text-slate-900">{c.name}</h3>
                <p className="text-sm text-slate-600 mt-1">{c.symptoms.slice(0, 4).map((s) => s.en).join(', ') || 'Tell us what is wrong'}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Promises */}
        <section className="bg-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 py-16">
            <h2 className="text-3xl font-extrabold">Built so that you stay in control</h2>
            <p className="text-slate-300 mt-2 max-w-2xl">These rules are part of the app. They are not promises on a poster.</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
              {PROMISES.map(([Icon, title, text]) => (
                <div key={title} className="bg-slate-800 rounded-2xl p-6 space-y-2 border border-slate-700">
                  <Icon className="w-7 h-7 text-emerald-400" />
                  <h3 className="font-bold">{title}</h3>
                  <p className="text-sm text-slate-300">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Comparison */}
        <section className="max-w-6xl mx-auto px-4 py-16">
          <h2 className="text-3xl font-extrabold text-slate-900">The usual way and the AutoAssist way</h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr><th className="px-5 py-3"><span className="sr-only">Topic</span></th><th className="px-5 py-3">Usual way</th><th className="px-5 py-3 text-emerald-700">With AutoAssist</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARE.map(([what, usual, ours]) => (
                  <tr key={what}><th scope="row" className="px-5 py-4 font-semibold text-slate-900">{what}</th><td className="px-5 py-4 text-slate-600">{usual}</td><td className="px-5 py-4 text-slate-900">{ours}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Emergency */}
        <section className="bg-rose-50 border-y border-rose-100">
          <div className="max-w-6xl mx-auto px-4 py-14 grid md:grid-cols-3 gap-8 items-center">
            <div className="md:col-span-2 space-y-3">
              <p className="inline-flex items-center gap-2 text-rose-700 font-bold"><Siren className="w-5 h-5" /> Roadside help</p>
              <h2 className="text-3xl font-extrabold text-slate-900">Stuck on the road?</h2>
              <p className="text-slate-700">Breakdown, flat tyre, dead battery, out of fuel or towing: share your position and mechanics nearby are told straight away. Emergency requests are shown first.</p>
              <p className="text-sm text-slate-600"><strong>This is not the police or an ambulance.</strong> If somebody is in danger, call Rescue 1122, Police 15 or the motorway police 130.</p>
            </div>
            <div className="flex flex-col gap-3">
              <Link href="/dashboard/emergency" className="px-6 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-center flex items-center justify-center gap-2"><Truck className="w-5 h-5" /> Ask for roadside help</Link>
              <a href="tel:1122" className="px-6 py-3.5 rounded-xl border border-rose-300 text-rose-700 font-bold text-center">Call 1122</a>
            </div>
          </div>
        </section>

        {/* Mechanics */}
        <section id="mechanics" className="max-w-6xl mx-auto px-4 py-16 grid md:grid-cols-2 gap-12 items-start">
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 text-emerald-700 font-bold"><Wrench className="w-5 h-5" /> For mechanics</p>
            <h2 className="text-3xl font-extrabold text-slate-900">More customers, on your terms</h2>
            <p className="text-slate-600">Whether you work in your own workshop or go to the customer, you choose which jobs to answer and what to charge.</p>
            <ul className="space-y-3 pt-2">
              {MECHANIC_POINTS.map((point) => (
                <li key={point} className="flex gap-3 text-slate-700"><BadgeCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />{point}</li>
              ))}
            </ul>
            <Link href="/signup" className="inline-block mt-4 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">Apply as a mechanic</Link>
          </div>
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-bold text-slate-900">How you become a verified mechanic</h3>
            {[['Create an account', 'Choose “I am a mechanic”.'], ['Send your details', 'CNIC, a photo of your face, where you work, what you repair. A certificate if you have one.'], ['We check them', 'Only our verification team sees your documents.'], ['Go online', 'After approval you see jobs and send offers.']].map(([title, text], i) => (
              <div key={title} className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-slate-900 text-white text-sm font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                <div><p className="font-semibold text-slate-900">{title}</p><p className="text-sm text-slate-600">{text}</p></div>
              </div>
            ))}
          </div>
        </section>

        {/* Messages */}
        <section className="bg-slate-50">
          <div className="max-w-6xl mx-auto px-4 py-16 grid md:grid-cols-2 gap-10 items-center">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-2 text-emerald-700 font-bold"><MessageSquare className="w-5 h-5" /> Talk first</p>
              <h2 className="text-3xl font-extrabold text-slate-900">Ask before you decide</h2>
              <p className="text-slate-600">Every mechanic who sends an offer can chat with you. Ask what the price includes, or when they can come. Phone numbers and email addresses stay hidden in the chat until you book.</p>
              <p className="text-slate-600">After the booking you can share photos, and call the mechanic directly.</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3" aria-label="Example of a chat">
              <div className="bg-slate-100 rounded-2xl px-4 py-2 w-fit max-w-[85%] text-sm">Does the price include the brake pads?</div>
              <div className="bg-emerald-600 text-white rounded-2xl px-4 py-2 w-fit max-w-[85%] text-sm ml-auto">Yes, genuine pads are included. I can come at 4 pm.</div>
              <div className="bg-slate-100 rounded-2xl px-4 py-2 w-fit max-w-[85%] text-sm">Good. I will book you.</div>
              <p className="text-xs text-slate-500">Illustration only.</p>
            </div>
          </div>
        </section>

        {/* Where */}
        {cities.length > 0 && (
          <section className="max-w-6xl mx-auto px-4 py-16">
            <h2 className="text-3xl font-extrabold text-slate-900">Where we work</h2>
            <p className="text-slate-600 mt-2">Requests are possible in these cities. We add more as mechanics join.</p>
            <ul className="flex flex-wrap gap-3 mt-6">
              {cities.map((city) => <li key={city} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-slate-800 font-semibold flex items-center gap-2"><Car className="w-4 h-4 text-emerald-600" />{city}</li>)}
            </ul>
          </section>
        )}

        {/* Privacy */}
        <section className="bg-emerald-50 border-y border-emerald-100">
          <div className="max-w-6xl mx-auto px-4 py-14 grid md:grid-cols-3 gap-8">
            {[[Eye, 'What mechanics see before booking', 'Your first name, your area, the car and the problem, and any photos you add.'], [EyeOff, 'What they do not see', 'Your phone number, your email address and your exact address, until you book them.'], [ShieldCheck, 'Your photos', 'We remove the place stored inside a photo before anyone sees it.']].map(([Icon, title, text]: any) => (
              <div key={title} className="space-y-2">
                <Icon className="w-7 h-7 text-emerald-700" />
                <h3 className="font-bold text-slate-900">{title}</h3>
                <p className="text-slate-700 text-sm">{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-3xl mx-auto px-4 py-16">
          <h2 className="text-3xl font-extrabold text-slate-900">Questions people ask</h2>
          <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
            {QUESTIONS.map(([question, answer]) => (
              <details key={question} className="group py-4">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold text-slate-900">
                  {question}
                  <span className="text-emerald-700 text-xl group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
                </summary>
                <p className="text-slate-600 mt-3">{answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-slate-600">
            More questions? {config?.supportEmail ? <>Write to <a className="text-emerald-700 font-semibold underline" href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>.</> : <>Open “Help and support” after you sign in.</>}
          </p>
        </section>

        {/* Last call */}
        <section className="bg-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 py-16 text-center space-y-5">
            <h2 className="text-3xl sm:text-4xl font-extrabold">Ready to get your car fixed?</h2>
            <p className="text-slate-300 max-w-xl mx-auto">Send your first request in about two minutes. It costs nothing to look at the offers.</p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link href="/dashboard/user?request=new" className="px-7 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold">Find a mechanic</Link>
              <Link href="/signup" className="px-7 py-4 rounded-xl border border-slate-600 hover:bg-slate-800 font-bold">Create an account</Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
