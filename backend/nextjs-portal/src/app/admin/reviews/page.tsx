'use client';

import React, { useState } from 'react';
import { Ask, Badge, input, Page, Question, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';

export default function ReviewsPage() {
  const [filters, setFilters] = useState({ status: 'REPORTED', page: 1 });
  const list = useData(`/admin/reviews?${toQuery(filters)}`);
  const [question, setQuestion] = useState<Question | null>(null);
  const decide = (review: any, isHidden: boolean) =>
    setQuestion({
      title: isHidden ? 'Hide this review?' : 'Show this review?',
      text: isHidden ? 'It no longer counts for the rating.' : 'It is public and counts for the rating.',
      button: isHidden ? 'Hide' : 'Show',
      isDanger: isHidden,
      run: (reason) => postToApi(`/admin/reviews/${review._id}`, { isHidden, reason }, 'PATCH'),
    });
  return (
    <Page
      title="Reviews"
      text="Hide a review only when it breaks the rules, not because it is bad."
      actions={<select aria-label="Show" value={filters.status} onChange={(e) => setFilters({ status: e.target.value, page: 1 })} className={input}><option value="REPORTED">Reported</option><option value="HIDDEN">Hidden</option><option value="">All</option></select>}
    >
      <Ask question={question} onClose={() => setQuestion(null)} onDone={list.reload} />
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        empty="No reviews here"
        columns={[
          { label: 'Stars', cell: (r) => `${r.rating} of 5` },
          { label: 'Comment', cell: (r) => <>{r.comment || '–'}{r.reportReason && <p className="text-rose-700">Reported: {r.reportReason}</p>}</> },
          { label: 'Customer', cell: (r) => r.customerId?.name || 'Deleted' },
          { label: 'Mechanic', cell: (r) => r.mechanicId?.name || 'Deleted' },
          { label: 'Booking', cell: (r) => r.requestId?.requestNumber },
          { label: 'Written', cell: (r) => dateTime(r.createdAt) },
          { label: 'Visible', cell: (r) => <Badge tone={r.isHidden ? 'red' : 'green'}>{r.isHidden ? 'Hidden' : 'Public'}</Badge> },
          { label: 'Change', cell: (r) => <span className="flex gap-3 font-semibold text-emerald-700">{(r.isHidden || r.reportReason) && <button type="button" className="hover:underline" onClick={() => decide(r, false)}>{r.isHidden ? 'Show' : 'Keep'}</button>}{!r.isHidden && <button type="button" className="hover:underline text-rose-700" onClick={() => decide(r, true)}>Hide</button>}</span> },
        ]}
      />
    </Page>
  );
}
