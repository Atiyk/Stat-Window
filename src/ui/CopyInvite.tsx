import { useEffect, useRef, useState } from 'react';
import { copyText } from './clipboard';

export function CopyInvite({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<{ copied: boolean } | null>(null);
  const busy = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!status || status.copied) return;
    field.current?.focus();
    field.current?.select();
  }, [status]);

  const copy = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      setStatus({ copied: await copyText(text) });
    } finally {
      busy.current = false;
    }
  };

  return (
    <>
      <div className="competition-invite__actions">
        <button type="button" className="btn btn-quiet" onClick={() => void copy()}>{label}</button>
        <span className="competition-invite__status" role="status">
          {status ? status.copied ? 'Invite copied' : 'Copy the selected invite' : ''}
        </span>
      </div>
      {status?.copied === false && (
        <textarea ref={field} className="share-fallback competition-invite__fallback" readOnly rows={5} value={text} aria-label="Invite to copy" />
      )}
    </>
  );
}
