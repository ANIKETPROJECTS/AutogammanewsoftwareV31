import assert from "node:assert/strict";
import test from "node:test";
import { extractVendorPurchaseDocument } from "./vendor-purchase-document-extraction";

test("sends exactly one focused structured request for each uploaded file", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  let requestCount = 0;
  let nextOutput: unknown;
  let lastRequest: any;

  process.env.OPENAI_API_KEY = "test-only-not-a-real-key";
  globalThis.fetch = (async (_input, init) => {
    requestCount += 1;
    lastRequest = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ output_text: JSON.stringify(nextOutput) }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    nextOutput = {
      itemType: "PPF",
      receivedDate: null,
      documentNumber: null,
      documentDate: null,
      gstType: null,
      gstRate: null,
      items: [{
        name: "Example PPF",
        rollName: null,
        rollCount: 2,
        hsnCode: null,
        quantity: 500,
        unitCost: 50000,
        purchaseCostReference: null,
      }, {
        name: "Unclear roll count",
        rollName: null,
        rollCount: null,
        hsnCode: null,
        quantity: 700,
        unitCost: 7000,
        purchaseCostReference: null,
      }],
    };
    const ppfResult = await extractVendorPurchaseDocument(
      Buffer.from("test image"),
      "image/jpeg",
      "ppf.jpg",
      "PPF",
    );
    assert.equal(requestCount, 1);
    assert.equal(ppfResult.items.length, 3);
    assert.equal(ppfResult.items[0].quantity, 250);
    assert.equal(ppfResult.items[0].unitCost, 25000);
    assert.equal(ppfResult.items[1].quantity, 250);
    assert.equal(ppfResult.items[2].quantity, null);
    assert.equal(ppfResult.items[2].unitCost, null);
    assert.equal(lastRequest.model, "gpt-6.1-sol");
    assert.equal(lastRequest.input.length, 1);
    assert.equal(lastRequest.input[0].content.length, 2);
    assert.equal(lastRequest.input[0].content[1].type, "input_image");
    assert.equal(lastRequest.text.format.strict, true);
    assert.match(lastRequest.input[0].content[0].text, /ROLL NO/);
    assert.match(lastRequest.input[0].content[0].text, /QTY SQ\.FTS/);
    assert.match(lastRequest.input[0].content[0].text, /PRODUCT WISE SUMMARY/);
    assert.deepEqual(
      Object.keys(lastRequest.text.format.schema.properties.items.items.properties),
      ["name", "rollName", "rollCount", "hsnCode", "quantity", "unitCost", "purchaseCostReference"],
    );

    requestCount = 0;
    nextOutput = {
      itemType: "Accessory",
      receivedDate: null,
      documentNumber: null,
      documentDate: null,
      gstType: null,
      gstRate: null,
      items: [{
        name: "Example Accessory",
        categoryName: null,
        hsnCode: null,
        quantity: 2,
        unit: "pcs",
        purchaseUnitCost: 1500,
      }],
    };
    const accessoryResult = await extractVendorPurchaseDocument(
      Buffer.from("test pdf"),
      "application/pdf",
      "accessory.pdf",
      "Accessory",
    );
    assert.equal(requestCount, 1);
    assert.equal(accessoryResult.items.length, 1);
    assert.equal(lastRequest.input[0].content[1].type, "input_file");
    assert.match(lastRequest.input[0].content[0].text, /HSN\/SAC/);
    assert.match(lastRequest.input[0].content[0].text, /Prefer Rate over Amount/);
    assert.deepEqual(
      Object.keys(lastRequest.text.format.schema.properties.items.items.properties),
      ["name", "categoryName", "hsnCode", "quantity", "unit", "purchaseUnitCost"],
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
});

test("does not retry a failed OpenAI request", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  let requestCount = 0;

  process.env.OPENAI_API_KEY = "test-only-not-a-real-key";
  globalThis.fetch = (async () => {
    requestCount += 1;
    return new Response(JSON.stringify({ error: { code: "rate_limit_exceeded" } }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      extractVendorPurchaseDocument(Buffer.from("test"), "image/png", "purchase.png", "Accessory"),
      /OpenAI is busy or the API quota is unavailable/,
    );
    assert.equal(requestCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
});
