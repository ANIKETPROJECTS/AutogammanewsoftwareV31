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
    return new Response(JSON.stringify({
      output_text: JSON.stringify(nextOutput),
      usage: {
        input_tokens: 2023,
        input_tokens_details: { cached_tokens: 0 },
        output_tokens: 1152,
        total_tokens: 3175,
      },
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    nextOutput = {
      rd: null,
      g: null,
      r: null,
      tb: null,
      tx: null,
      tt: null,
      i: [{
        n: "Example PPF",
        rl: null,
        rc: 2,
        h: null,
        q: 500,
        w: 10.4,
        c: 50000,
        ref: null,
      }, {
        n: "Unclear roll count",
        rl: null,
        rc: null,
        h: null,
        q: 700,
        w: null,
        c: 7000,
        ref: null,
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
    assert.equal(ppfResult.items[0].netWeightKg, 5.2);
    assert.equal(ppfResult.items[0].unitCost, 25000);
    assert.equal(ppfResult.items[0].purchaseCostReference, null);
    assert.equal("c" in ppfResult.items[0], false);
    assert.equal("w" in ppfResult.items[0], false);
    assert.equal(ppfResult.items[1].quantity, 250);
    assert.equal(ppfResult.items[2].quantity, null);
    assert.equal(ppfResult.items[2].netWeightKg, null);
    assert.equal(ppfResult.items[2].unitCost, null);
    assert.deepEqual(ppfResult.usage, {
      inputTokens: 2023,
      outputTokens: 1152,
      totalTokens: 3175,
      estimatedCostInr: 1.44,
    });
    assert.equal(lastRequest.model, "gpt-6.1-sol");
    assert.equal(lastRequest.input.length, 1);
    assert.equal(lastRequest.input[0].content.length, 2);
    assert.equal(lastRequest.input[0].content[1].type, "input_image");
    assert.equal(lastRequest.text.format.strict, true);
    assert.match(lastRequest.input[0].content[0].text, /roll\/batch ID/);
    assert.match(lastRequest.input[0].content[0].text, /QTY SQ\.FTS/);
    assert.match(lastRequest.input[0].content[0].text, /PRODUCT WISE SUMMARY/);
    assert.match(lastRequest.input[0].content[0].text, /Net Wt \(KG\)/);
    assert.match(lastRequest.input[0].content[0].text, /external if item subtotal/);
    assert.match(lastRequest.input[0].content[0].text, /c→Unit Cost/);
    assert.match(lastRequest.input[0].content[0].text, /reference-only Purchase Cost/);
    assert.match(lastRequest.input[0].content[0].text, /null if no price/);
    assert.ok(lastRequest.input[0].content[0].text.length < 1200);
    assert.deepEqual(
      Object.keys(lastRequest.text.format.schema.properties),
      ["rd", "g", "r", "tb", "tx", "tt", "i"],
    );
    assert.deepEqual(
      Object.keys(lastRequest.text.format.schema.properties.i.items.properties),
      ["n", "rl", "rc", "h", "q", "w", "c", "ref"],
    );

    requestCount = 0;
    nextOutput = {
      rd: null,
      g: null,
      r: null,
      tb: null,
      tx: null,
      tt: null,
      i: [{
        n: "Example Accessory",
        cat: null,
        h: null,
        q: 2,
        u: "pcs",
        c: 1500,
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
    assert.equal(accessoryResult.items[0].purchaseUnitCost, 1500);
    assert.equal(accessoryResult.items[0].unit, "pcs");
    assert.equal("c" in accessoryResult.items[0], false);
    assert.equal(lastRequest.input[0].content[1].type, "input_file");
    assert.match(lastRequest.input[0].content[0].text, /HSN\/SAC/);
    assert.match(lastRequest.input[0].content[0].text, /Purchase Cost per unit from Rate/);
    assert.match(lastRequest.input[0].content[0].text, /none only if explicitly GST-free/);
    assert.match(lastRequest.input[0].content[0].text, /null if no price/);
    assert.ok(lastRequest.input[0].content[0].text.length < 1200);
    assert.deepEqual(
      Object.keys(lastRequest.text.format.schema.properties.i.items.properties),
      ["n", "cat", "h", "q", "u", "c"],
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
});

test("uses purchase-form totals to reconcile document GST treatment", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  let requestCount = 0;
  process.env.OPENAI_API_KEY = "test-only-not-a-real-key";
  globalThis.fetch = (async (_input, init) => {
    requestCount += 1;
    const isInternal = requestCount === 1;
    const isExternal = requestCount === 2;
    const output = {
      rd: null,
      g: isInternal ? "external" : isExternal ? "internal" : "external",
      r: isInternal ? null : isExternal ? 18 : 1,
      tb: isInternal ? 54952.36 : isExternal ? 2542.37 : 100,
      tx: isInternal ? 9891.44 : isExternal ? 457.63 : 1,
      tt: isInternal ? 64844 : isExternal ? 3000 : 101,
      i: isInternal
        ? [
            [6, 1872],
            [2, 1513.66],
            [7, 1776.1],
            [4, 748.65],
            [4, 793.17],
            [8, 508.73],
            [18, 406.1],
            [18, 349.79],
            [6, 509.69],
            [6, 309.75],
            [8, 1174],
          ].map(([quantity, purchaseUnitCost]) => ({
            n: "Example Accessory",
            cat: null,
            h: null,
            q: quantity,
            u: "pcs",
            c: purchaseUnitCost,
          }))
        : isExternal
        ? [{
            n: "Example Accessory",
            cat: null,
            h: null,
            q: 1,
            u: "pcs",
            c: 2542.37,
          }]
        : [{
            n: "Ambiguous Accessory",
            cat: null,
            h: null,
            q: 1,
            u: "pcs",
            c: 100.5,
          }],
    };
    return new Response(JSON.stringify({ output_text: JSON.stringify(output) }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const internalResult = await extractVendorPurchaseDocument(
      Buffer.from("internal-case"),
      "image/jpeg",
      "internal.jpg",
      "Accessory",
    );
    assert.equal(internalResult.gstType, "internal");
    assert.equal(internalResult.gstRate, 18);
    assert.equal(requestCount, 1);

    const externalResult = await extractVendorPurchaseDocument(
      Buffer.from("external-case"),
      "image/jpeg",
      "external.jpg",
      "Accessory",
    );
    assert.equal(externalResult.gstType, "external");
    assert.equal(requestCount, 2);

    const ambiguousResult = await extractVendorPurchaseDocument(
      Buffer.from("ambiguous-case"),
      "image/jpeg",
      "ambiguous.jpg",
      "Accessory",
    );
    assert.equal(ambiguousResult.gstType, null);
    assert.equal(requestCount, 3);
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
