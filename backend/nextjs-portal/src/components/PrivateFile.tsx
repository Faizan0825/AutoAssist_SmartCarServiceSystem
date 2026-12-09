'use client';

import React, { useEffect, useState } from 'react';
import { FileText, ImageOff } from 'lucide-react';
import { downloadFile } from '@/lib/api';

/** Shows a private photo, video or document. A click opens it in full size. */
export function PrivateFile({ id, label, className = 'w-24 h-24' }: { id: string; label: string; className?: string }) {
  const [file, setFile] = useState<{ url: string; type: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url = '';
    let active = true;
    downloadFile(`/files/${id}`)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setFile({ url, type: blob.type });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  const box = `${className} rounded-xl border border-slate-200 shrink-0`;
  if (failed) {
    return (
      <span className={`${box} bg-slate-50 flex items-center justify-center text-slate-400`} title={`${label} could not be loaded`}>
        <ImageOff className="w-5 h-5" />
      </span>
    );
  }
  if (!file) return <span className={`${box} bg-slate-100 animate-pulse block`} />;
  if (file.type.startsWith('video/')) return <video src={file.url} controls aria-label={label} className={`${box} object-cover`} />;
  return (
    <a href={file.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
      {file.type.startsWith('image/') ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={file.url} alt={label} className={`${box} object-cover`} />
      ) : (
        <span className={`${box} bg-slate-50 flex flex-col items-center justify-center gap-1 text-[11px] text-slate-600`}>
          <FileText className="w-5 h-5" /> {label}
        </span>
      )}
    </a>
  );
}
