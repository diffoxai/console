/** A setting that is on or off. It shows what is stored: it turns when the save's answer arrives, not when it is pressed. */
export function Switch({ on, label, disabled = false, note, flip }: {
  on: boolean; label: string; disabled?: boolean; note?: string; flip: () => void;
}) {
  return <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} title={note}
                 disabled={disabled} onClick={flip} />;
}
