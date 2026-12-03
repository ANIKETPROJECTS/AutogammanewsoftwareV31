export type InvoiceBusinessPrefix = "AG" | "AGNX";

export type InvoiceNumberRecord = {
  id: string;
  invoiceNo: string;
};

export type InvoiceNumberChange = {
  id: string;
  previousInvoiceNo: string;
  invoiceNo: string;
};

type ParsedInvoiceNumber = {
  prefix: InvoiceBusinessPrefix;
  fiscalYearStart: number;
  month: number;
  sequence: number;
  kind: "financial-year" | "monthly" | "daily";
};

function parseCalendarPeriod(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("Invoice date is invalid");
  }
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  return {
    year,
    month,
    fiscalYearStart: month >= 4 ? year : year - 1,
  };
}

function financialYearLabel(fiscalYearStart: number) {
  return `${fiscalYearStart}-${String((fiscalYearStart + 1) % 100).padStart(2, "0")}`;
}

export function getInvoiceNumberBase(prefix: InvoiceBusinessPrefix, date: string | Date) {
  const period = parseCalendarPeriod(date);
  const month = String(period.month).padStart(2, "0");
  return `${prefix}-${financialYearLabel(period.fiscalYearStart)}-${month}`;
}

export function formatInvoiceNumber(
  prefix: InvoiceBusinessPrefix,
  date: string | Date,
  sequence: number,
) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError("Invoice sequence must be a positive safe integer");
  }
  return `${getInvoiceNumberBase(prefix, date)}-${String(sequence).padStart(3, "0")}`;
}

export function getNextInvoiceSequence(invoiceNumbers: readonly string[], base: string) {
  const prefix = `${base}-`;
  let highest = 0;
  for (const invoiceNo of invoiceNumbers) {
    if (!invoiceNo.startsWith(prefix)) continue;
    const suffix = invoiceNo.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    highest = Math.max(highest, Number(suffix));
  }
  return highest + 1;
}

function parseInvoiceNumber(invoiceNo: string): ParsedInvoiceNumber | null {
  const parts = invoiceNo.split("-");
  const prefix = parts[0];
  if ((prefix !== "AG" && prefix !== "AGNX") || !/^\d{4}$/.test(parts[1] || "")) {
    return null;
  }

  const year = Number(parts[1]);
  if (parts.length === 5 && /^\d+$/.test(parts[4] || "")) {
    const monthOrFiscalEnd = Number(parts[2]);
    const dayOrMonth = Number(parts[3]);

    if (
      monthOrFiscalEnd === (year + 1) % 100 &&
      dayOrMonth >= 1 &&
      dayOrMonth <= 12
    ) {
      return {
        prefix,
        fiscalYearStart: year,
        month: dayOrMonth,
        sequence: Number(parts[4]),
        kind: "financial-year",
      };
    }

    if (
      monthOrFiscalEnd >= 1 &&
      monthOrFiscalEnd <= 12 &&
      dayOrMonth >= 1 &&
      dayOrMonth <= 31
    ) {
      return {
        prefix,
        fiscalYearStart: monthOrFiscalEnd >= 4 ? year : year - 1,
        month: monthOrFiscalEnd,
        sequence: Number(parts[4]),
        kind: "daily",
      };
    }
  }

  if (parts.length === 4 && /^\d+$/.test(parts[3] || "")) {
    const month = Number(parts[2]);
    if (month >= 1 && month <= 12) {
      return {
        prefix,
        fiscalYearStart: month >= 4 ? year : year - 1,
        month,
        sequence: Number(parts[3]),
        kind: "monthly",
      };
    }
  }

  return null;
}

export function planInvoiceFinancialYearMigration(records: readonly InvoiceNumberRecord[]) {
  const groups = new Map<string, {
    prefix: InvoiceBusinessPrefix;
    fiscalYearStart: number;
    month: number;
    usedSequences: Set<number>;
    monthly: Array<InvoiceNumberRecord & { sequence: number }>;
    daily: Array<InvoiceNumberRecord & { sequence: number }>;
  }>();

  const getGroup = (prefix: InvoiceBusinessPrefix, fiscalYearStart: number, month: number) => {
    const key = `${prefix}:${fiscalYearStart}:${month}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        prefix,
        fiscalYearStart,
        month,
        usedSequences: new Set<number>(),
        monthly: [],
        daily: [],
      };
      groups.set(key, group);
    }
    return group;
  };

  for (const record of records) {
    const parsed = parseInvoiceNumber(record.invoiceNo);
    if (!parsed) continue;
    const group = getGroup(parsed.prefix, parsed.fiscalYearStart, parsed.month);
    if (parsed.kind === "financial-year") {
      group.usedSequences.add(parsed.sequence);
    } else if (parsed.kind === "monthly") {
      group.monthly.push({ ...record, sequence: parsed.sequence });
    } else {
      group.daily.push({ ...record, sequence: parsed.sequence });
    }
  }

  const changes: InvoiceNumberChange[] = [];
  Array.from(groups.values()).forEach((group) => {
    const nextUnusedSequence = () => {
      let sequence = 1;
      group.usedSequences.forEach((usedSequence) => {
        sequence = Math.max(sequence, usedSequence + 1);
      });
      while (group.usedSequences.has(sequence)) sequence++;
      return sequence;
    };
    const calendarYear = group.month >= 4 ? group.fiscalYearStart : group.fiscalYearStart + 1;
    const date = new Date(Date.UTC(calendarYear, group.month - 1, 1));

    group.monthly.sort((a, b) => a.sequence - b.sequence || a.invoiceNo.localeCompare(b.invoiceNo));
    for (const record of group.monthly) {
      const sequence = group.usedSequences.has(record.sequence)
        ? nextUnusedSequence()
        : record.sequence;
      group.usedSequences.add(sequence);
      changes.push({
        id: record.id,
        previousInvoiceNo: record.invoiceNo,
        invoiceNo: formatInvoiceNumber(group.prefix, date, sequence),
      });
    }

    group.daily.sort((a, b) => a.invoiceNo.localeCompare(b.invoiceNo));
    for (const record of group.daily) {
      const sequence = nextUnusedSequence();
      group.usedSequences.add(sequence);
      changes.push({
        id: record.id,
        previousInvoiceNo: record.invoiceNo,
        invoiceNo: formatInvoiceNumber(group.prefix, date, sequence),
      });
    }
  });

  return changes;
}
