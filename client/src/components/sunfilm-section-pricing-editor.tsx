import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import type { SunfilmCoverage, SunfilmSection } from "@shared/schema";
import { SUNFILM_COVERAGE_OPTIONS } from "@shared/sunfilm-pricing";

export type SunfilmSectionDraft = {
  id: string;
  name: string;
  coverage: SunfilmCoverage;
  price: string;
};

function newSectionId() {
  return `sunfilm-section-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function toSunfilmSectionDrafts(sections: SunfilmSection[] = []): SunfilmSectionDraft[] {
  return sections.map((section, index) => ({
    id: section.id || `sunfilm-section-${index}-${newSectionId()}`,
    name: section.coverage === "custom" && /^custom area(?: \d+)?$/i.test(section.name)
      ? ""
      : section.name,
    coverage: section.coverage || "custom",
    price: String(section.price),
  }));
}

export function parseSunfilmSectionDrafts(
  drafts: SunfilmSectionDraft[],
): { sections: SunfilmSection[]; error?: string } {
  if (!drafts.length) {
    return { sections: [], error: "Add at least one named area and its price." };
  }

  const sections: SunfilmSection[] = [];
  const names = new Set<string>();
  for (const draft of drafts) {
    const name = draft.name.trim();
    const price = Number(draft.price);
    if (!name || !draft.price.trim() || !Number.isFinite(price) || price < 0) {
      return { sections: [], error: "Enter an area name and a valid price for every row." };
    }
    const nameKey = name.toLocaleLowerCase();
    if (names.has(nameKey)) {
      return { sections: [], error: `Rename the duplicate area "${name}".` };
    }
    names.add(nameKey);
    sections.push({
      id: draft.id || newSectionId(),
      name,
      coverage: draft.coverage,
      price,
    });
  }
  return { sections };
}

export function SunfilmSectionPricingEditor({
  sections,
  onChange,
}: {
  sections: SunfilmSectionDraft[];
  onChange: (sections: SunfilmSectionDraft[]) => void;
}) {
  const addSection = () => {
    const nextCoverage = SUNFILM_COVERAGE_OPTIONS.find(({ value }) =>
      !sections.some((section) => section.coverage === value),
    );
    const coverage: SunfilmCoverage = nextCoverage?.value || "custom";
    onChange([
      ...sections,
      {
        id: newSectionId(),
        name: coverage === "custom" ? "" : nextCoverage?.label || "",
        coverage,
        price: "",
      },
    ]);
  };

  return (
    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Sunfilm section prices</p>
          <p className="mt-1 text-xs text-slate-600">
            Set a price for each area. Staff can choose multiple non-overlapping areas on a job card.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addSection} className="shrink-0">
          <Plus className="mr-1 h-4 w-4" /> Add section
        </Button>
      </div>
      <div className="space-y-2">
        {sections.map((section, index) => (
          <div
            key={section.id}
            className="grid grid-cols-1 gap-2 rounded-md border bg-white p-2 sm:grid-cols-[1fr_1.2fr_0.8fr_auto] sm:items-end"
          >
            <div className="space-y-1">
              <Label className="text-[11px]">Area covered</Label>
              <Select
                value={section.coverage}
                onValueChange={(value: SunfilmCoverage) => {
                  const defaultName = value === "custom"
                    ? ""
                    : SUNFILM_COVERAGE_OPTIONS.find((option) => option.value === value)?.label || "";
                  onChange(sections.map((item, itemIndex) =>
                    itemIndex === index
                      ? {
                          ...item,
                          coverage: value,
                          name: value === "custom"
                            ? (item.coverage === "custom" ? item.name : "")
                            : (!item.name || SUNFILM_COVERAGE_OPTIONS.some((option) => option.label === item.name)
                              ? defaultName
                              : item.name),
                        }
                      : item,
                  ));
                }}
              >
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SUNFILM_COVERAGE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Area name</Label>
              <Input
                value={section.name}
                onChange={(event) => onChange(sections.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, name: event.target.value } : item,
                ))}
                placeholder={section.coverage === "custom" ? "Enter area name" : "e.g. Front Left"}
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Price (₹)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={section.price}
                onChange={(event) => onChange(sections.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, price: event.target.value } : item,
                ))}
                placeholder="Enter price"
                className="h-9"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove ${section.name || "Sunfilm"} area`}
              onClick={() => onChange(sections.filter((_, itemIndex) => itemIndex !== index))}
              className="h-9 w-full text-red-600 sm:w-9"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
