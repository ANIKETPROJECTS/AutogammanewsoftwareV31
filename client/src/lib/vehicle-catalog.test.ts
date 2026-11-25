import assert from "node:assert/strict";
import test from "node:test";
import {
  getVehicleMakeOptions,
  getVehicleModelOptions,
  getVehicleModels,
  searchVehicleOptions,
  VEHICLE_MAKES,
} from "./vehicle-catalog";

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

test("saved vehicle records add custom makes and models to future suggestions", () => {
  const saved = [
    { make: "Example Motors", model: "Roadster X" },
    { make: "Toyota", model: "Custom Edition" },
  ];
  assert.ok(getVehicleMakeOptions(saved).includes("Example Motors"));
  assert.deepEqual(getVehicleModelOptions("example motors", saved), ["Roadster X"]);
  assert.ok(getVehicleModelOptions("Toyota", saved).includes("Custom Edition"));
  assert.ok(getVehicleModelOptions("Toyota", saved).includes("Camry"));
});

test("case-only variations collapse to one suggestion and keep catalog spelling", () => {
  const makes = getVehicleMakeOptions([
    { make: "TATA", model: "PUNCH" },
    { make: "tata", model: "punch" },
  ]);
  const tataMakes = makes.filter((make) => make.toLowerCase() === "tata");
  assert.deepEqual(tataMakes, ["Tata"]);

  const punchModels = getVehicleModelOptions("TATA", [
    { make: "TATA", model: "PUNCH" },
    { make: "tata", model: "punch" },
  ]).filter((model) => model.toLowerCase() === "punch");
  assert.deepEqual(punchModels, ["Punch"]);

  assert.deepEqual(searchVehicleOptions(["Tata", "TATA", "tata"], "tat"), ["Tata"]);
});
