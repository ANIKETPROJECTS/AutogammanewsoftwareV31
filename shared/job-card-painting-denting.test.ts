import assert from "node:assert/strict";
import test from "node:test";
import {
  isAccessoryOnlyJobCard,
  jobCardSchema,
  paintingDentingJobItemSchema,
} from "./schema";

const panel = {
  id: "painting-denting-front-bumper",
  panel: "Front Bumper",
  workType: "Painting & Denting",
  price: 3500,
};

test("standard painting and denting panels are fixed at ₹3,500", () => {
  assert.equal(paintingDentingJobItemSchema.parse(panel).price, 3500);
  assert.equal(paintingDentingJobItemSchema.safeParse({ ...panel, price: 3000 }).success, false);
});

test("touch-up allows an entered custom price", () => {
  assert.equal(
    paintingDentingJobItemSchema.parse({ ...panel, workType: "Touch-up", price: 1200 }).price,
    1200,
  );
});

test("whole-car touch-up is accepted as a custom-priced job item", () => {
  const result = paintingDentingJobItemSchema.parse({
    ...panel,
    id: "painting-denting-whole-car-touchup",
    panel: "Whole Car",
    workType: "Touch-up",
    price: 8500,
  });
  assert.equal(result.panel, "Whole Car");
  assert.equal(result.price, 8500);
});

test("Painting & Denting items preserve AGNX invoice assignment", () => {
  assert.equal(
    paintingDentingJobItemSchema.parse({ ...panel, business: "AGNX" }).business,
    "AGNX",
  );
});

test("custom panel names are accepted", () => {
  assert.equal(
    paintingDentingJobItemSchema.parse({ ...panel, panel: "Door pillar" }).panel,
    "Door pillar",
  );
});

test("a job card cannot save the same panel twice", () => {
  const result = jobCardSchema.safeParse({
    jobNo: "JC-TEST-001",
    customerName: "Test Customer",
    phoneNumber: "9876543210",
    make: "Toyota",
    model: "Corolla",
    licensePlate: "MH 12 AB 1234",
    services: [],
    ppfs: [],
    accessories: [],
    paintingDenting: [panel, { ...panel, id: "duplicate", panel: "front bumper" }],
    estimatedCost: 7000,
  });
  assert.equal(result.success, false);
});

test("only accessory-only sales can omit vehicle details", () => {
  assert.equal(isAccessoryOnlyJobCard({ accessories: [{ id: "accessory-1" }] }), true);
  assert.equal(
    isAccessoryOnlyJobCard({
      accessories: [{ id: "accessory-1" }],
      services: [{ id: "service-1" }],
    }),
    false,
  );
  assert.equal(
    isAccessoryOnlyJobCard({
      accessories: [{ id: "accessory-1" }],
      laborCharge: 500,
    }),
    false,
  );
  assert.equal(isAccessoryOnlyJobCard({ accessories: [] }), false);
});

test("shared job-card schema accepts blank vehicle details for accessory-only sales", () => {
  const result = jobCardSchema.safeParse({
    jobNo: "JC-ACCESSORY-001",
    customerName: "Test Customer",
    phoneNumber: "9876543210",
    make: "",
    model: "",
    year: "",
    licensePlate: "",
    services: [],
    ppfs: [],
    accessories: [{ id: "accessory-1", name: "Accessory", price: 12000 }],
    paintingDenting: [],
    estimatedCost: 12000,
  });

  assert.equal(result.success, true);
});

test("new job cards default Auto Gamma GST to 18% exclusive while preserving an explicit rate", () => {
  const baseJobCard = {
    jobNo: "JC-GST-DEFAULT-001",
    customerName: "Test Customer",
    phoneNumber: "9876543210",
    make: "Toyota",
    model: "Corolla",
    licensePlate: "MH 12 AB 1234",
    services: [],
    ppfs: [],
    accessories: [],
    paintingDenting: [],
    estimatedCost: 1000,
  };

  const defaulted = jobCardSchema.parse(baseJobCard);
  assert.equal(defaulted.gst, 18);
  assert.equal(defaulted.gstMode, "exclusive");

  const explicit = jobCardSchema.parse({ ...baseJobCard, gst: 0 });
  assert.equal(explicit.gst, 0);
});
