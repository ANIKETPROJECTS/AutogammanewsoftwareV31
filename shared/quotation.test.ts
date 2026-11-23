import test from "node:test";
import assert from "node:assert/strict";
import { buildQuotationDocuments } from "./quotation";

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
