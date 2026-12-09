import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';

// Draft text. A lawyer should check it before the service opens to the public.
const SECTIONS: [string, string][] = [
  [
    "What we store",
    "Your name, email address, mobile number, cars, requests, messages, photos, payments and reviews. From mechanics we also store the CNIC number and identity documents."
  ],
  [
    "Who can see it",
    "Mechanics see your first name, area and problem. Only the mechanic you book sees your number and exact address, and only until the job is settled. Identity documents are visible only to our verification team."
  ],
  [
    "Your position",
    "We use your position for a request when you give it. A mechanic shares their position with the customer only while on the way."
  ],
  [
    "Photos",
    "We remove the place from the photos you upload."
  ],
  [
    "Deleting your account",
    "You can ask for deletion in the account settings. We then remove your personal details. Invoices stay without your contact details, because the law requires records."
  ]
];

export default function Page() {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-1 max-w-3xl mx-auto px-4 py-12 space-y-6">
        <h1 className="text-3xl font-extrabold text-slate-900">Privacy policy</h1>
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
