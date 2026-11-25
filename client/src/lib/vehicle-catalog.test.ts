import assert from "node:assert/strict";
import test from "node:test";
import { getVehicleModels, searchVehicleOptions, VEHICLE_MAKES } from "./vehicle-catalog";

test("vehicle catalog provides broad makes and filters models by make", () => {
  assert.ok(VEHICLE_MAKES.length >= 40);
  assert.ok(VEHICLE_MAKES.includes("Tata"));
  assert.ok(getVehicleModels("toyota").includes("Camry"));
  assert.ok(getVehicleModels("Custom Brand").length === 0);
});

test("vehicle search returns at most eight matches and prioritizes prefix matches", () => {
  const results = searchVehicleOptions(
    ["Camry", "Corolla", "Corolla Altis", "Celerio", "Ciaz", "Civic", "City", "Corsa", "Carnival"],
    "c",
  );
  assert.equal(results.length, 8);
  assert.equal(results[0], "Camry");
  assert.ok(results.every((name) => name.toLowerCase().includes("c")));
});
