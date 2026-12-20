import assert from "node:assert/strict";
import test from "node:test";
import { buildMonthlyTechnicianPpfWork } from "./technician-ppf-work";

test("lists completed vehicles once per job card for the selected technician and month", () => {
  const entries = buildMonthlyTechnicianPpfWork({
    technicianId: "tech-1",
    technicianName: "Asha",
    allTechnicianNames: ["Asha", "Ravi"],
    month: 12,
    year: 2026,
    jobCards: [
      {
        _id: "job-1",
        jobNo: "JC-2026-001",
        status: "Completed",
        completedDate: "2026-12-21",
        customerName: "Customer One",
        make: "Honda",
        model: "City",
        year: "2024",
        licensePlate: "MH 01 AB 1234",
        vehicleType: "Sedan",
        ppfs: [
          { technicianId: "tech-1", technician: "Asha", name: "Full Body PPF\nQuantity: 250sqft" },
          { technicianId: "tech-1", technician: "Asha", name: "Bonnet PPF" },
          { technicianId: "tech-2", technician: "Ravi", name: "Door PPF" },
        ],
      },
      {
        _id: "job-2",
        jobNo: "JC-2026-002",
        status: "Completed",
        completedDate: "2026-11-30",
        ppfs: [{ technicianId: "tech-1", technician: "Asha", name: "Full Body PPF" }],
      },
      {
        _id: "job-3",
        jobNo: "JC-2026-003",
        status: "In Progress",
        completedDate: "2026-12-20",
        ppfs: [{ technicianId: "tech-1", technician: "Asha", name: "Full Body PPF" }],
      },
    ],
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].jobCardId, "job-1");
  assert.equal(entries[0].licensePlate, "MH 01 AB 1234");
  assert.deepEqual(entries[0].ppfNames, ["Full Body PPF", "Bonnet PPF"]);
});

test("uses legacy technician names only when the name uniquely identifies one technician", () => {
  const jobCards = [{
    _id: "legacy-job",
    jobNo: "JC-2026-004",
    status: "Completed",
    completedDate: "2026-12-10",
    ppfs: [{ technician: "Asha", name: "Legacy PPF" }],
  }];
  const baseInput = {
    jobCards,
    technicianId: "tech-1",
    technicianName: "Asha",
    month: 12,
    year: 2026,
  };

  assert.equal(
    buildMonthlyTechnicianPpfWork({ ...baseInput, allTechnicianNames: ["Asha", "Ravi"] }).length,
    1,
  );
  assert.equal(
    buildMonthlyTechnicianPpfWork({ ...baseInput, allTechnicianNames: ["Asha", "Asha"] }).length,
    0,
  );
});
