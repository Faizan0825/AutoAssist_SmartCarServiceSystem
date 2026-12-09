import { STATUS } from '@/lib/bidding';

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`inline-block text-xs px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${STATUS[status]?.style || ''}`}>
    {STATUS[status]?.label || status}
  </span>
);
