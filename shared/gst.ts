export type GstMode = "exclusive" | "inclusive";

export type InvoiceCalculationItem = {
  price: number;
  quantity?: number;
  discount?: number;
  type?: string;
};

export type InvoiceCalculationInput = {
  items: InvoiceCalculationItem[];
  discount?: number;
  gstRate: number;
  gstMode: GstMode | string;
  laborCharge?: number;
};

function safeInteger(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError("Invoice amount exceeds the safe integer paise range");
  }
  return value;
}

function decimalFraction(value: number | string | undefined): { numerator: number; denominator: number } {
  const raw = String(value ?? 0).trim().toLowerCase();
  const match = raw.match(/^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/);
  if (!match) return { numerator: 0, denominator: 1 };

  const sign = match[1] === "-" ? -1 : 1;
  const fractionDigits = match[3] || "";
  const exponent = Number(match[4] || 0);
  let numerator = safeInteger(Number(`${match[2]}${fractionDigits}` || "0") * sign);
  let scale = fractionDigits.length - exponent;
  if (scale < 0) {
    numerator = safeInteger(numerator * (10 ** -scale));
    scale = 0;
  }
  const denominator = 10 ** scale;
  return { numerator, denominator: safeInteger(denominator) };
}

function roundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  if (numerator < 0) return -roundHalfUp(-numerator, denominator);
  return safeInteger(Math.floor(safeInteger(numerator * 2 + denominator) / safeInteger(denominator * 2)));
}

function amountToPaise(value: number | string | undefined): number {
  const { numerator, denominator } = decimalFraction(value);
  return roundHalfUp(safeInteger(numerator * 100), denominator);
}

function amountFromPaise(value: number): number {
  return value / 100;
}

function rateFraction(value: number): { numerator: number; denominator: number } {
  const { numerator, denominator } = decimalFraction(value);
  return {
    numerator: numerator < 0 ? 0 : numerator,
    denominator,
  };
}

function inclusiveTaxablePaise(netPaise: number, rate: { numerator: number; denominator: number }): number {
  return roundHalfUp(
    safeInteger(safeInteger(netPaise * 100) * rate.denominator),
    safeInteger(100 * rate.denominator + rate.numerator),
  );
}

function exclusiveComponentPaise(
  taxablePaise: number,
  rate: { numerator: number; denominator: number },
): number {
  return roundHalfUp(safeInteger(taxablePaise * rate.numerator), safeInteger(rate.denominator * 200));
}

/**
 * The canonical GST calculation for an invoice.
 *
 * All arithmetic is performed in paise. Invoice-wide discounts are allocated
 * proportionally by gross line value; the last eligible line absorbs any
 * allocation remainder. Inclusive GST is reconciled across lines to the
 * rounded invoice-level taxable value so line totals still add to the saved
 * invoice total while CGST and SGST remain equal.
 */
export function calculateInvoice<T extends InvoiceCalculationItem>(
  input: Omit<InvoiceCalculationInput, "items"> & { items: T[] },
) {
  const gstMode: GstMode = input.gstMode === "inclusive" ? "inclusive" : "exclusive";
  const rate = rateFraction(Number(input.gstRate) || 0);
  const sourceItems = [...input.items];
  const laborCharge = Math.max(0, Number(input.laborCharge) || 0);
  if (laborCharge > 0 && !sourceItems.some((item) => item.type === "Labor")) {
    sourceItems.push({
      name: "Labor Charge",
      price: laborCharge,
      quantity: 1,
      type: "Labor",
    } as unknown as T);
  }
  const lines = sourceItems.map((item) => {
    const unitPricePaise = amountToPaise(item.price);
    const quantity = decimalFraction(item.quantity ?? 1);
    const grossPaise = roundHalfUp(
      safeInteger((unitPricePaise < 0 ? 0 : unitPricePaise) * (quantity.numerator < 0 ? 0 : quantity.numerator)),
      quantity.denominator,
    );
    const lineDiscountPaise = amountToPaise(item.discount);
    return {
      item,
      grossPaise,
      lineDiscountPaise: lineDiscountPaise < 0 ? 0 : lineDiscountPaise > grossPaise ? grossPaise : lineDiscountPaise,
      allocatedInvoiceDiscountPaise: 0,
      taxablePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      totalPaise: 0,
    };
  });

  const grossTotalPaise = lines.reduce((sum, line) => safeInteger(sum + line.grossPaise), 0);
  const netBeforeInvoiceDiscountPaise = lines.reduce(
    (sum, line) => sum + line.grossPaise - line.lineDiscountPaise,
    0,
  );
  const requestedInvoiceDiscount = amountToPaise(input.discount);
  const invoiceDiscountPaise = requestedInvoiceDiscount < 0
    ? 0
    : requestedInvoiceDiscount > netBeforeInvoiceDiscountPaise
      ? netBeforeInvoiceDiscountPaise
      : requestedInvoiceDiscount;
  const eligibleLines = lines.filter((line) => line.grossPaise > 0);
  let allocatedSoFar = 0;
  eligibleLines.forEach((line, index) => {
    const isLast = index === eligibleLines.length - 1;
    const remainingDiscount = invoiceDiscountPaise - allocatedSoFar;
    const proportionalAllocation = roundHalfUp(
      safeInteger(invoiceDiscountPaise * line.grossPaise),
      grossTotalPaise || 1,
    );
    const allocation = remainingDiscount <= 0
      ? 0
      : isLast
        ? remainingDiscount
        : proportionalAllocation > remainingDiscount
          ? remainingDiscount
          : proportionalAllocation;
    const capacity = line.grossPaise - line.lineDiscountPaise;
    line.allocatedInvoiceDiscountPaise = allocation > capacity ? capacity : allocation;
    allocatedSoFar += line.allocatedInvoiceDiscountPaise;
  });
  let unallocatedDiscount = invoiceDiscountPaise - allocatedSoFar;
  for (const line of eligibleLines) {
    if (unallocatedDiscount <= 0) break;
    const capacity = line.grossPaise - line.lineDiscountPaise - line.allocatedInvoiceDiscountPaise;
    const applied = unallocatedDiscount > capacity ? capacity : unallocatedDiscount;
    line.allocatedInvoiceDiscountPaise += applied;
    unallocatedDiscount -= applied;
  }

  for (const line of lines) {
    const netPaise = line.grossPaise - line.lineDiscountPaise - line.allocatedInvoiceDiscountPaise;
    if (gstMode === "inclusive" && rate.numerator > 0) {
      line.taxablePaise = inclusiveTaxablePaise(netPaise, rate);
      let taxPaise = netPaise - line.taxablePaise;
      if (taxPaise % 2 !== 0) {
        line.taxablePaise += 1;
        taxPaise -= 1;
      }
      line.cgstPaise = taxPaise / 2;
      line.sgstPaise = taxPaise / 2;
      line.totalPaise = netPaise;
    } else {
      line.taxablePaise = netPaise;
      line.cgstPaise = exclusiveComponentPaise(line.taxablePaise, rate);
      line.sgstPaise = line.cgstPaise;
      line.totalPaise = line.taxablePaise + line.cgstPaise + line.sgstPaise;
    }
  }

  if (gstMode === "inclusive" && rate.numerator > 0 && lines.length > 0) {
    const netTotalPaise = lines.reduce(
      (sum, line) => sum + line.grossPaise - line.lineDiscountPaise - line.allocatedInvoiceDiscountPaise,
      0,
    );
    let targetTaxablePaise = inclusiveTaxablePaise(netTotalPaise, rate);
    let targetTaxPaise = netTotalPaise - targetTaxablePaise;
    if (targetTaxPaise % 2 !== 0) {
      targetTaxablePaise += 1;
      targetTaxPaise -= 1;
    }
    let adjustment = targetTaxablePaise - lines.reduce((sum, line) => safeInteger(sum + line.taxablePaise), 0);
    for (let index = lines.length - 1; index >= 0 && adjustment !== 0; index -= 1) {
      const line = lines[index];
      const step = adjustment > 0 ? 2 : -2;
      const netPaise = line.totalPaise;
      while (
        adjustment !== 0 &&
        (adjustment > 0 ? adjustment >= step : adjustment <= step) &&
        line.taxablePaise + step >= 0 &&
        line.taxablePaise + step <= netPaise
      ) {
        line.taxablePaise += step;
        const taxPaise = netPaise - line.taxablePaise;
        line.cgstPaise = taxPaise / 2;
        line.sgstPaise = taxPaise / 2;
        adjustment -= step;
      }
    }
  }

  const summary = {
    grossAmount: amountFromPaise(grossTotalPaise),
    discountAmount: amountFromPaise(
      lines.reduce((sum, line) => safeInteger(sum + line.lineDiscountPaise + line.allocatedInvoiceDiscountPaise), 0),
    ),
    invoiceDiscountAmount: amountFromPaise(invoiceDiscountPaise),
    taxableValue: amountFromPaise(lines.reduce((sum, line) => safeInteger(sum + line.taxablePaise), 0)),
    cgstAmount: amountFromPaise(lines.reduce((sum, line) => safeInteger(sum + line.cgstPaise), 0)),
    sgstAmount: amountFromPaise(lines.reduce((sum, line) => safeInteger(sum + line.sgstPaise), 0)),
    gstRate: Number(input.gstRate) || 0,
    gstMode,
  };
  const grandTotalPaise = lines.reduce((sum, line) => safeInteger(sum + line.totalPaise), 0);
  return {
    lines: lines.map((line) => ({
      ...line.item,
      discount: amountFromPaise(line.lineDiscountPaise),
      totalDiscount: amountFromPaise(line.lineDiscountPaise + line.allocatedInvoiceDiscountPaise),
      invoiceDiscountAllocation: amountFromPaise(line.allocatedInvoiceDiscountPaise),
      taxableValue: amountFromPaise(line.taxablePaise),
      cgstAmount: amountFromPaise(line.cgstPaise),
      sgstAmount: amountFromPaise(line.sgstPaise),
      totalAmount: amountFromPaise(line.totalPaise),
    })),
    summary: {
      ...summary,
      gstAmount: summary.cgstAmount + summary.sgstAmount,
      grandTotal: amountFromPaise(grandTotalPaise),
    },
    grandTotal: amountFromPaise(grandTotalPaise),
  };
}

export function calculateGstAmounts(
  subtotal: number,
  gstRate: number,
  gstMode: GstMode | string = "exclusive",
) {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeRate = Math.max(0, Number(gstRate) || 0);
  const gstAmount = safeSubtotal * safeRate / 100;

  return {
    taxableSubtotal: safeSubtotal,
    gstAmount,
    totalAmount: gstMode === "inclusive"
      ? safeSubtotal
      : safeSubtotal + gstAmount,
  };
}

export function splitGstAmount(gstAmount: number) {
  const roundedGstAmount = Math.round(Math.max(0, Number(gstAmount) || 0));
  const halfGstAmount = roundedGstAmount / 2;
  return {
    sgstAmount: halfGstAmount,
    cgstAmount: halfGstAmount,
  };
}

export function formatGstAmount(value: number) {
  return Math.max(0, Number(value) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}