/**
 * Whether a sound is among the starred ones.
 *
 * @param {{ label: string, starred: boolean, onToggle: () => void }} props
 */
export function StarButton({ label, starred, onToggle }) {
  return (
    <button
      type="button"
      aria-pressed={starred}
      aria-label={`Star ${label}`}
      onClick={onToggle}
      className="star"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.400c.9 4.900 3.200 7.300 8.100 8.600-4.900 1.300-7.200 3.700-8.100 8.600-.9-4.900-3.200-7.300-8.100-8.600 4.900-1.300 7.200-3.700 8.100-8.600z" />
      </svg>
      {starred ? "Starred" : "Star"}
    </button>
  );
}
