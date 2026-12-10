import test from "node:test";
import assert from "node:assert/strict";
import { parsePurchaseDocumentText } from "./vendor-purchase-document";

const catalog = {
  ppfNames: ["Garware Glaze PPF"],
  accessories: [{ name: "Scorpio N Foot Step", category: "Foot Steps", sellCost: 15000 }],
  categories: ["Foot Steps"],
};

test("packing-list OCR suggests one PPF roll with sqft and roll reference", () => {
  const draft = parsePurchaseDocumentText(
    [
      "GARWARE PACKING LIST",
      "Packing List No. & Date: 80329152/30.09.2026",
      "PALLET NO ROLL NO PRODUCT WIDTH LENGTH SQMTR SQFTS NET WT (KG)",
      "7000043410 26HPQT22256 GARWARE GLAZE PPF 1.524 15.240 23.226 250.000 9.000",
    ].join("\n"),
    catalog,
    "PPF",
  );

  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].itemType, "PPF");
  assert.equal(draft.items[0].name, "Garware Glaze PPF");
  assert.equal(draft.items[0].quantity, 250);
  assert.equal(draft.items[0].rollName, "26HPQT22256");
  assert.equal(draft.items[0].unitPrice, 0);
  assert.equal(draft.items[0].purchaseCost, 0);
  assert.equal(draft.receivedDate, "2026-09-30");
});

test("PPF invoice OCR converts square metres and keeps supplier unit cost separate", () => {
  const draft = parsePurchaseDocumentText(
    [
      "GARWARE TAX INVOICE",
      "GST Invoice No: 391126A23351",
      "GST Invoice Dt: 30.09.2026",
      "CGST 9.00%",
      "SGST 9.00%",
      "PPF CLEAR 10M BA HSN 39199090 M2 46.451 1350.88 62749.73 9.00%",
    ].join("\n"),
    catalog,
    "PPF",
  );

  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].itemType, "PPF");
  assert.equal(draft.items[0].quantity, 500);
  assert.equal(draft.items[0].unitPrice, 62749.73);
  assert.equal(draft.items[0].purchaseCost, 62749.73);
  assert.equal(draft.items[0].supplierCostBasis, "unitPrice");
  assert.equal(draft.gstType, "external");
  assert.equal(draft.gstPercent, "18");
});

test("accessory invoice OCR matches the Master and estimates per-unit purchase cost", () => {
  const draft = parsePurchaseDocumentText(
    [
      "TAX INVOICE",
      "HSN CODE 87089900",
      "Scorpio N Foot Step 3 pcs 12500.00 37500.00",
    ].join("\n"),
    catalog,
    "Accessory",
  );

  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].itemType, "Accessory");
  assert.equal(draft.items[0].categoryName, "Foot Steps");
  assert.equal(draft.items[0].quantity, 3);
  assert.equal(draft.items[0].purchaseCost, 12500);
  assert.equal(draft.items[0].sellCost, 15000);
});

test("unmatched accessory descriptions are marked for manual category and price entry", () => {
  const draft = parsePurchaseDocumentText(
    "LED Fog Lamp HSN 85122020 2 pcs 1000.00 2000.00",
    { ppfNames: [], accessories: [], categories: [] },
    "Accessory",
  );

  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].itemType, "Accessory");
  assert.equal(draft.items[0].name, "");
  assert.equal(draft.items[0].categoryName, "");
  assert.equal(draft.items[0].hsnCode, "85122020");
  assert.equal(draft.items[0].quantity, 2);
  assert.equal(draft.items[0].purchaseCost, 1000);
  assert.equal(draft.items[0].ocrConfidence, "manual");
});

test("packing-list headers and addresses do not become purchase item rows", () => {
  const draft = parsePurchaseDocumentText(
    [
      "GARWARE PACKING LIST",
      "GARWARE HI-TECH FILMS LIMITED",
      "AUTO GAMMA FLAT NO 002, BUILDING NO 03, BADLAPUR",
      "Phone 9076145744 GST No 27AAACGST0101Z2",
      "Paint Protection Film Plant",
      "Goods covered under Marine Inland Policy No 9100002126000000008",
    ].join("\n"),
    catalog,
    "PPF",
  );

  assert.deepEqual(draft.items, []);
});

test("selected type controls extraction instead of guessing from the document", () => {
  const document = "Scorpio N Foot Step HSN 87089900 3 pcs 12500.00 37500.00";
  const ppfDraft = parsePurchaseDocumentText(document, catalog, "PPF");
  const accessoryDraft = parsePurchaseDocumentText(document, catalog, "Accessory");

  assert.equal(ppfDraft.items.length, 0);
  assert.equal(accessoryDraft.items.length, 1);
  assert.equal(accessoryDraft.items[0].itemType, "Accessory");
});
