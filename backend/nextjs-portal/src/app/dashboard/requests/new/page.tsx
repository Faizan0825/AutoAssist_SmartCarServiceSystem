import { redirect } from 'next/navigation';

export default function NewRequestPage() {
  redirect('/dashboard/user?request=new');
}
