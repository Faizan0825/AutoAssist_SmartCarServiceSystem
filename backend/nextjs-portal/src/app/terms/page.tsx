import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';

// Draft text. A lawyer should check it before the service opens to the public.
const SECTIONS: [string, string][] = [
  [
    "What AutoAssist does",
    "AutoAssist connects car owners with independent mechanics. The repair is an agreement between the customer and the mechanic."
  ],
  [
    "Offers and prices",
    "Mechanics send offers and the customer chooses. The agreed price changes only when the customer approves an extra cost in the app."
  ],
  [
    "Booking and cancellation",
    "Either side can cancel with a reason before the repair starts. Repeated late cancellations can lead to a suspended account."
  ],
  [
    "Payment",
    "The customer pays the mechanic after the repair. Mechanics pay a commission to AutoAssist for each paid job. The percentage is shown in the app."
  ],
  [
    "Safe behaviour",
    "False identities, abuse and attempts to mislead other people are not allowed. We can suspend accounts that break these rules."
  ],
  [
    "Emergencies",
    "Roadside help from AutoAssist is not the police, an ambulance or the fire brigade. Call 1122 or 15 when somebody is in danger."
  ]
];

export default function Page() {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-1 max-w-3xl mx-auto px-4 py-12 space-y-6">
        <h1 className="text-3xl font-extrabold text-slate-900">Terms</h1>
        {SECTIONS.map(([heading, text]) => (
          <section key={heading}>
            <h2 className="font-bold text-slate-900">{heading}</h2>
            <p className="text-slate-700 mt-1">{text}</p>
          </section>
        ))}
      </main>
      <Footer />
    </div>
  );
}
