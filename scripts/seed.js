const { ethers } = require("hardhat");
const { deploy } = require("./deploy");

// Invented projects for a local demo. Amounts are test ETH.
const PROJECTS = [
  { title: "Qasimabad link road repair", district: "Hyderabad", names: ["Survey and design", "Drainage works", "Road base", "Paving and markings"], amounts: [2, 5, 8, 6], done: ["paid", "paid", "submitted"], concern: "Drain cover is missing near the main crossing." },
  { title: "Girls' primary school, two classrooms", district: "Jamshoro", names: ["Foundation", "Structure and roof", "Finishing and furniture"], amounts: [3, 6, 4], done: ["paid", "approved"] },
  { title: "Rural water filtration plant", district: "Thatta", names: ["Borehole and testing", "Plant installation", "Pipeline to village"], amounts: [2, 7, 4], done: ["rejected"], concern: "The borehole site has had no workers for two weeks." },
  { title: "Basic health unit solar system", district: "Tharparkar", names: ["Procurement", "Installation and handover"], amounts: [4, 2], done: ["paid", "paid"] },
];

async function main() {
  const contract = await deploy();
  const [, contractorA, contractorB, auditor, citizen] = await ethers.getSigners();
  const now = (await ethers.provider.getBlock("latest")).timestamp;
  let id = 0;
  for (const p of PROJECTS) {
    id++;
    const contractor = id % 2 ? contractorA : contractorB;
    const amounts = p.amounts.map((a) => ethers.parseEther(String(a)));
    await (await contract.registerProject(p.title, p.district, contractor, auditor, p.names, amounts, p.names.map((_, i) => now + (i + 1) * 45 * 86400), { value: amounts.reduce((a, b) => a + b) })).wait();
    for (const [i, state] of p.done.entries()) {
      await (await contract.connect(contractor).submitWork(id, i, `ipfs://sample-report-${id}-${i + 1}`)).wait();
      if (state === "submitted") continue;
      const ok = state !== "rejected";
      await (await contract.connect(auditor).reviewWork(id, i, ok, ok ? "Verified on site" : "Water test report is missing")).wait();
      if (state === "paid") await (await contract.releasePayment(id, i)).wait();
    }
    if (p.concern) await (await contract.connect(citizen).fileConcern(id, p.concern)).wait();
  }
  console.log(`${id} sample projects added`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
