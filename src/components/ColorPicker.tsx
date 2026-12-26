const PRESET_COLORS = [
  { name: 'Emerald', value: '#10b981' },
  { name: 'Teal', value: '#14b8a6' },
  { name: 'Sky', value: '#38bdf8' },
  { name: 'Ocean', value: '#3b82f6' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Coral', value: '#ef6c4a' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Lime', value: '#84cc16' },
  { name: 'Pink', value: '#ec4899' },
  { name: 'Slate', value: '#64748b' },
];

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

export function ColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {PRESET_COLORS.map((color) => (
        <button
          key={color.value}
          type="button"
          onClick={() => onChange(color.value)}
          className={`h-8 w-8 rounded-full transition-all active:scale-90 ${
            value === color.value
              ? 'ring-2 ring-offset-2 ring-offset-surface-card'
              : 'hover:scale-110'
          }`}
          style={{
            backgroundColor: color.value,
            boxShadow: value === color.value ? `0 0 0 2px ${color.value}` : undefined,
          }}
          title={color.name}
          aria-label={`Select ${color.name}`}
        />
      ))}
    </div>
  );
}