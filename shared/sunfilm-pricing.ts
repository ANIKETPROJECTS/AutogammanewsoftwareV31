import type { SunfilmCoverage, SunfilmSection } from "./schema";

export const SUNFILM_COVERAGE_OPTIONS: Array<{
  value: SunfilmCoverage;
  label: string;
}> = [
  { value: "front-left", label: "Front Left" },
  { value: "front-right", label: "Front Right" },
  { value: "back-left", label: "Back Left" },
  { value: "back-right", label: "Back Right" },
  { value: "front", label: "Front" },
  { value: "back", label: "Back" },
  { value: "all", label: "All" },
  { value: "custom", label: "Add another area name" },
];

const COVERED_AREAS: Record<Exclude<SunfilmCoverage, "custom">, string[]> = {
  "front-left": ["front-left"],
  "front-right": ["front-right"],
  "back-left": ["back-left"],
  "back-right": ["back-right"],
  front: ["front-left", "front-right"],
  back: ["back-left", "back-right"],
  all: ["front-left", "front-right", "back-left", "back-right"],
};

function areasFor(section: Pick<SunfilmSection, "id" | "coverage">): string[] {
  if (section.coverage === "custom") return [`custom:${section.id}`];
  return COVERED_AREAS[section.coverage];
}

export function sunfilmSectionsConflict(
  selected: Array<Pick<SunfilmSection, "id" | "coverage">>,
  candidate: Pick<SunfilmSection, "id" | "coverage">,
): boolean {
  const candidateAreas = new Set(areasFor(candidate));
  return selected.some((section) => {
    if (section.id === candidate.id) return false;
    return areasFor(section).some((area) => candidateAreas.has(area));
  });
}

export function sunfilmSectionsTotal(
  sections: Array<Pick<SunfilmSection, "price">>,
): number {
  return sections.reduce((total, section) => total + (Number(section.price) || 0), 0);
}
