'use client';

import React, { useState } from 'react';
import { Alert, DateRange, Filters, input, NO_FILTERS, Notice, Page, secondary, Table } from '@/components/admin/ui';
import { dateTime, ROLE_NAMES, toQuery, useData, words } from '@/lib/admin';
import { fetchFromApi } from '@/lib/api';

export default function LogsPage() {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [text, setText] = useState('');
  const list = useData(`/admin/logs?${toQuery(filters)}`);
  const [result, setResult] = useState<{ intact?: boolean; checked?: number; error?: string } | null>(null);
  const check = () => fetchFromApi<any>('/admin/logs/verify').then(setResult).catch((err) => setResult({ error: err.message }));
  return (
    <Page title="Audit log" text="Nobody can change or delete these entries here. The check finds out if somebody changed them in the database." actions={<button type="button" onClick={check} className={secondary}>Check the log</button>}>
      {result && (result.intact ? <Notice>All {result.checked} entries are unchanged.</Notice> : <Alert>{result.error || `The log was changed from outside after entry ${result.checked}.`}</Alert>)}
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setFilters({ ...filters, q: text, page: 1 }); }}>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search" aria-label="Search" className={`${input} max-w-xs`} />
        <button className={secondary}>Search</button>
        <DateRange from={filters.from} to={filters.to} onChange={(range) => setFilters({ ...filters, ...range, page: 1 })} />
      </form>
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        columns={[
          { label: 'Time', cell: (l) => <span className="whitespace-nowrap">{dateTime(l.createdAt)}</span> },
          { label: 'Person', cell: (l) => <>{l.actorId?.name || 'Deleted'}<br /><span className="text-slate-600">{ROLE_NAMES[l.actorRole] || words(l.actorRole)}</span></> },
          { label: 'Action', cell: (l) => <strong>{words(l.action)}</strong> },
          { label: 'Details', cell: (l) => <span className="break-words">{l.details}</span> },
        ]}
      />
    </Page>
  );
}
