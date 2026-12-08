import { redirect } from 'next/navigation';

// The job board is now the mechanic's home page
export default function MechanicBiddingRedirect() {
  redirect('/dashboard/mechanic');
}
