import { useState, type ReactNode } from 'react';
import { useShareAction } from '../lib/useShareAction';
import { Icon } from './Icon';

function CopySummary({ text, onFailure }: { text: string; onFailure: () => void }): ReactNode {
  const [copyError, setCopyError] = useState<string | null>(null);
  const { status, share } = useShareAction((message) => {
    setCopyError(message);
    onFailure();
  });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setCopyError(null);
          void share({
            title: 'owewell split',
            text,
            failureMessage: 'Couldn’t copy the split. Select the preview text to copy it manually.',
            copyOnly: true,
          });
        }}
        disabled={status !== null}
        aria-live="polite"
        className="split-copy disabled:cursor-default disabled:opacity-70"
      >
        <Icon name={status === 'copied' ? 'check' : 'copy'} size={17} />
        {status === 'sharing' ? 'Copying…' : status === 'copied' ? 'Split copied' : 'Copy summary'}
      </button>
      {copyError && (
        <p role="alert" className="split-warning">
          {copyError}
        </p>
      )}
    </>
  );
}

interface Props {
  text: string;
  saving: boolean;
  useSenderName: boolean;
  onName: () => void;
  onNew: () => void;
}

export function QuickSplitActions({ text, saving, useSenderName, onName, onNew }: Props): ReactNode {
  const [previewOpen, setPreviewOpen] = useState(false);
  return (
    <>
      <CopySummary key={text} text={text} onFailure={() => setPreviewOpen(true)} />
      <div className="split-share-tools">
        <button
          type="button"
          aria-expanded={previewOpen}
          aria-controls="message-preview"
          onClick={() => setPreviewOpen(!previewOpen)}
        >
          {previewOpen ? 'Hide preview' : 'Preview message'}
          <Icon name="chevron-down" size={15} />
        </button>
        <button type="button" onClick={onNew} disabled={saving}>
          Start another bill
        </button>
      </div>
      <div id="message-preview" hidden={!previewOpen} className="split-preview">
        <div role="region" aria-label="Message to copy" className="split-message">
          {text}
        </div>
        {useSenderName && (
          <p>
            “I” and “me” mean you.{' '}
            <button type="button" className="split-rename" disabled={saving} onClick={onName}>
              Use my name
            </button>
          </p>
        )}
      </div>
    </>
  );
}
