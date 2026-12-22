import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useState } from 'react';

type Option = { value: string; label: string };

export default function GlassSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const attachTrigger = useCallback((element: HTMLButtonElement | null) => {
    if (element) setPortal(element.closest<HTMLElement>('.workspace-ui'));
  }, []);

  return (
    <div className="workspace-glass-select">
      <Select.Root items={options} value={value} onValueChange={next => { if (next !== null) onChange(next); }}>
        <Select.Label>{label}</Select.Label>
        <Select.Trigger className="workspace-glass-select-trigger" ref={attachTrigger}>
          <Select.Value />
          <Select.Icon><ChevronDown size={16} aria-hidden="true" /></Select.Icon>
        </Select.Trigger>
        <Select.Portal container={portal}>
          <Select.Positioner className="workspace-glass-select-positioner" alignItemWithTrigger={false}
            align="start" sideOffset={8} collisionPadding={12}>
            <Select.Popup className="workspace-glass-select-menu">
              <Select.List>
                {options.map(option => (
                  <Select.Item className="workspace-glass-select-option" key={option.value} value={option.value}>
                    <Select.ItemText>{option.label}</Select.ItemText>
                    <Select.ItemIndicator><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
