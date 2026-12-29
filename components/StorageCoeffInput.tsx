import React, { useState } from 'react';

const MIN = 0.00001; // a confined aquifer's storage coefficient can be this small
const MAX = 1;

// The storage chart's Storage Coeff. box. It keeps what is being typed ("0.", "0.00") until that is a value from MIN to MAX,
// and shows the value in use again on leaving the box.
const StorageCoeffInput: React.FC<{ value: number; onChange: (value: number) => void }> = ({ value, onChange }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label="Storage coefficient"
      value={draft ?? String(value)}
      onChange={e => {
        setDraft(e.target.value);
        const text = e.target.value.trim().replace(',', '.');
        const v = Number(text);
        if (text !== '' && v >= MIN && v <= MAX) onChange(v);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className="rfs-field w-16 px-1 py-0.5 text-xs text-center"
    />
  );
};

export default StorageCoeffInput;
