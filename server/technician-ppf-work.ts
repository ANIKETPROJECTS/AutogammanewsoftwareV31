export type PpfWorkJobCard = {
  _id?: unknown;
  id?: string;
  jobNo?: string;
  status?: string;
  completedDate?: string;
  customerName?: string;
  make?: string;
  model?: string;
  year?: string;
  licensePlate?: string;
  vehicleType?: string;
  ppfs?: Array<{
    technicianId?: unknown;
    technician?: string;
    name?: string;
  }>;
};

export type TechnicianPpfWorkEntryData = {
  jobCardId: string;
  jobNo: string;
  completedDate: string;
  customerName: string;
  make: string;
  model: string;
  year: string;
  licensePlate: string;
  vehicleType: string;
  ppfNames: string[];
};

function normalizeName(value: unknown): string {
  return String(value ?? "").trim().toLocaleLowerCase();
}

export function buildMonthlyTechnicianPpfWork(input: {
  jobCards: PpfWorkJobCard[];
  technicianId: string;
  technicianName: string;
  allTechnicianNames: string[];
  month: number;
  year: number;
}): TechnicianPpfWorkEntryData[] {
  const targetName = normalizeName(input.technicianName);
  const legacyNameIsUnique = input.allTechnicianNames
    .filter((name) => normalizeName(name) === targetName)
    .length === 1;
  const monthPrefix = `${input.year}-${String(input.month).padStart(2, "0")}-`;

  return input.jobCards
    .flatMap((jobCard) => {
      const completedDate = String(jobCard.completedDate ?? "").slice(0, 10);
      if (jobCard.status !== "Completed" || !completedDate.startsWith(monthPrefix)) return [];

      const matchingPpfs = (jobCard.ppfs ?? []).filter((ppf) => {
        const assignedId = String(ppf.technicianId ?? "").trim();
        if (assignedId) return assignedId === input.technicianId;
        return legacyNameIsUnique && normalizeName(ppf.technician) === targetName;
      });
      if (!matchingPpfs.length) return [];

      const jobCardId = String(jobCard._id ?? jobCard.id ?? "").trim();
      if (!jobCardId) return [];

      const ppfNames = Array.from(new Set(
        matchingPpfs
          .map((ppf) => String(ppf.name ?? "").split(/\r?\n/, 1)[0].trim())
          .filter(Boolean),
      ));

      return [{
        jobCardId,
        jobNo: String(jobCard.jobNo ?? ""),
        completedDate,
        customerName: String(jobCard.customerName ?? ""),
        make: String(jobCard.make ?? ""),
        model: String(jobCard.model ?? ""),
        year: String(jobCard.year ?? ""),
        licensePlate: String(jobCard.licensePlate ?? ""),
        vehicleType: String(jobCard.vehicleType ?? ""),
        ppfNames,
      }];
    })
    .sort((a, b) =>
      b.completedDate.localeCompare(a.completedDate) ||
      a.jobNo.localeCompare(b.jobNo),
    );
}
