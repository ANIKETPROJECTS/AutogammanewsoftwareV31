import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { searchVehicleOptions, VEHICLE_SUGGESTION_LIMIT } from "@/lib/vehicle-catalog";

interface VehicleNamePickerProps {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  onSelect?: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  invalid?: boolean;
  "data-testid"?: string;
}

export function VehicleNamePicker({
  value,
  options,
  onChange,
  onSelect,
  placeholder,
  ariaLabel,
  invalid = false,
  "data-testid": testId,
}: VehicleNamePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = `${ariaLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-suggestions`;
  const matches = useMemo(
    () => searchVehicleOptions(options, value),
    [options, value],
  );

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          data-testid={testId}
          className={cn("h-11 pl-9", invalid && "border-red-500 ring-1 ring-red-500 bg-red-50")}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          onBlur={(event) => {
            if (!rootRef.current?.contains(event.relatedTarget as Node | null)) {
              window.setTimeout(() => setOpen(false), 100);
            }
          }}
        />
      </div>
      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-white p-1 shadow-lg"
        >
          {matches.length > 0 ? matches.map((option) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={option.toLocaleLowerCase() === value.trim().toLocaleLowerCase()}
              className="w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(option);
                onSelect?.(option);
                setOpen(false);
              }}
            >
              {option}
            </button>
          )) : (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              No listed match. Your custom value will be saved.
            </p>
          )}
          {matches.length === VEHICLE_SUGGESTION_LIMIT && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              Showing 8 matches. Type to narrow the list.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
