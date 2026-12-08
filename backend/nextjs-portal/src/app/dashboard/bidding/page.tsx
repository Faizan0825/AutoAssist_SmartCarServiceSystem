import { redirect } from 'next/navigation';

// Bidding is now the customer's home page
export default function BiddingPage() {
  redirect('/dashboard/user');
}
