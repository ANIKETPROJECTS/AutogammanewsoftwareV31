import test from "node:test";
import assert from "node:assert/strict";
import { insertQuotationSchema } from "./schema";
import { buildQuotationDocuments, reconstructLegacyQuotationSourceData } from "./quotation";

test("builds one draft quotation document for each assigned business", () => {
  const documents = buildQuotationDocuments({
    services: [
      { name: "Detailing", price: 1000 },
      { name: "Paint correction", price: 500 },
    ],
    gst: 18,
    gstMode: "inclusive",
    discount: 100,
    autoGammaDiscount: 100,
    agnxDiscount: 0,
    vehicleType: "SUV",
  }, {
    "service-0": "Auto Gamma",
    "service-1": "AGNX",
  });

  assert.equal(documents.length, 2);
  const autoGamma = documents.find((document) => document.business === "Auto Gamma");
  const agnx = documents.find((document) => document.business === "AGNX");
  assert.ok(autoGamma);
  assert.ok(agnx);
  assert.equal(autoGamma.subtotal, 1000);
  assert.equal(autoGamma.discount, 100);
  assert.equal(autoGamma.gstPercentage, 18);
  assert.equal(autoGamma.totalAmount, 900);
  assert.equal(autoGamma.gstAmount, 162);
  assert.equal(agnx.gstPercentage, 0);
  assert.equal(agnx.gstAmount, 0);
  assert.equal(agnx.totalAmount, 500);
});

test("keeps complimentary wear-and-tear PPF visible without adding a charge", () => {
  const [document] = buildQuotationDocuments({
    vehicleType: "Small Cars",
    ppfs: [{
      id: "ppf-id",
      name: "Example Film\nQuantity: 10sqft (from Roll A)",
      price: 0,
      wearAndTearFree: true,
      rollUsed: 10,
      warranty: "5 Years",
    }],
    gst: 18,
  });

  assert.equal(document.business, "Auto Gamma");
  assert.equal(document.items[0].wearAndTearFree, true);
  assert.equal(document.totalAmount, 0);
  assert.equal(document.gstAmount, 0);
});

test("quotation records retain editable form data and can be marked converted", () => {
  const update = insertQuotationSchema.partial().parse({
    sourceData: {
      services: [{ name: "Detailing", price: 1200, business: "AGNX" }],
      ppfs: [{ ppfId: "film-id", rollId: "roll-id", rollUsed: 25 }],
      discountBusiness: "AGNX",
      businessAssignments: { "service-0": "AGNX" },
    },
    status: "converted",
    convertedJobCardId: "job-card-id",
  });

  assert.equal(update.status, "converted");
  assert.equal(update.convertedJobCardId, "job-card-id");
  assert.equal((update.sourceData as any).ppfs[0].rollId, "roll-id");
});

test("older quotations rebuild editable details and flag unmatched PPF rolls", () => {
  const sourceData = reconstructLegacyQuotationSourceData({
    customerName: "Asha Nair",
    phoneNumber: "9876543210",
    vehicleMake: "Toyota",
    vehicleModel: "Nexon",
    vehicleType: "SUV",
    date: "2026-11-23",
    documents: [{
      business: "Auto Gamma",
      items: [
        { type: "Service", name: "Ceramic Coating", price: 2000, warranty: "3 Years" },
        {
          type: "PPF",
          name: "Matte Film (SUV - 5 Years)\nQuantity: 20sqft (from Roll A)",
          price: 500,
          category: "ppf-id",
          rollUsed: 20,
          warranty: "5 Years",
        },
      ],
      discount: 100,
      gstPercentage: 18,
      gstMode: "exclusive",
      laborCharge: 0,
    }],
  });

  assert.equal(sourceData.customerName, "Asha Nair");
  assert.equal(sourceData.services[0].name, "Ceramic Coating");
  assert.equal(sourceData.businessAssignments["service-0"], "Auto Gamma");
  assert.equal(sourceData.ppfs[0].ppfId, "ppf-id");
  assert.equal(sourceData.ppfs[0].rollsUsed[0].rollName, "Roll A");
  assert.equal(sourceData.ppfs[0].legacyRollSelectionRequired, true);
  assert.equal(sourceData.autoGammaDiscount, 100);
});
