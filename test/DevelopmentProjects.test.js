const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const eth = ethers.parseEther;
const Status = { Pending: 0n, Submitted: 1n, Approved: 2n, Paid: 3n };

describe("DevelopmentProjects", () => {
  async function deploy() {
    const [authority, contractor, auditor, citizen] = await ethers.getSigners();
    const c = await ethers.deployContract("DevelopmentProjects");
    const deadline = (await time.latest()) + 90 * 86400;
    const args = (over = {}) => {
      const a = { title: "Road", contractor, auditor, names: ["Survey", "Paving"], amounts: [eth("1"), eth("3")], deadlines: [deadline, deadline], value: eth("4"), ...over };
      return [a.title, "Hyderabad", a.contractor, a.auditor, a.names, a.amounts, a.deadlines, { value: a.value }];
    };
    return { c, authority, contractor, auditor, citizen, args, deadline };
  }
  async function registered() {
    const f = await deploy();
    await f.c.registerProject(...f.args());
    return f;
  }
  async function approved() {
    const f = await registered();
    await f.c.connect(f.contractor).submitWork(1, 0, "ipfs://report");
    await f.c.connect(f.auditor).reviewWork(1, 0, true, "Verified on site");
    return f;
  }
  const status = async (c, i) => (await c.getProject(1))[1][i].status;

  describe("Registering a project", () => {
    it("locks the full budget in the contract", async () => {
      const { c, args } = await loadFixture(deploy);
      await expect(c.registerProject(...args())).to.changeEtherBalance(c, eth("4"));
      const [p, m] = await c.getProject(1);
      expect(p.budget).to.equal(eth("4"));
      expect(m.length).to.equal(2);
    });
    it("is only open to the authority", async () => {
      const { c, args, citizen } = await loadFixture(deploy);
      await expect(c.connect(citizen).registerProject(...args())).to.be.revertedWithCustomError(c, "NotAllowed");
    });
    it("rejects a value that differs from the milestone total", async () => {
      const { c, args } = await loadFixture(deploy);
      await expect(c.registerProject(...args({ value: eth("3") }))).to.be.revertedWithCustomError(c, "InvalidInput");
    });
    it("rejects a contractor who is also the auditor", async () => {
      const { c, args, contractor } = await loadFixture(deploy);
      await expect(c.registerProject(...args({ auditor: contractor }))).to.be.revertedWithCustomError(c, "InvalidInput");
    });
    it("rejects an authority that audits its own project", async () => {
      const { c, args, authority } = await loadFixture(deploy);
      await expect(c.registerProject(...args({ auditor: authority }))).to.be.revertedWithCustomError(c, "InvalidInput");
    });
    it("rejects past deadlines and empty milestones", async () => {
      const { c, args, deadline } = await loadFixture(deploy);
      await expect(c.registerProject(...args({ deadlines: [1, deadline] }))).to.be.revertedWithCustomError(c, "InvalidInput");
      await expect(c.registerProject(...args({ names: [], amounts: [], deadlines: [], value: 0 }))).to.be.revertedWithCustomError(c, "InvalidInput");
    });
  });

  describe("Milestones", () => {
    it("moves from submitted work to approval to payment", async () => {
      const { c, contractor } = await loadFixture(approved);
      expect(await status(c, 0)).to.equal(Status.Approved);
      await expect(c.releasePayment(1, 0)).to.changeEtherBalances([c, contractor], [-eth("1"), eth("1")]);
      expect(await status(c, 0)).to.equal(Status.Paid);
      expect((await c.getProject(1))[0].paid).to.equal(eth("1"));
    });
    it("only lets the contractor submit work", async () => {
      const { c, auditor } = await loadFixture(registered);
      await expect(c.connect(auditor).submitWork(1, 0, "ipfs://x")).to.be.revertedWithCustomError(c, "NotAllowed");
    });
    it("only lets the auditor review work", async () => {
      const { c, contractor } = await loadFixture(registered);
      await c.connect(contractor).submitWork(1, 0, "ipfs://x");
      await expect(c.reviewWork(1, 0, true, "")).to.be.revertedWithCustomError(c, "NotAllowed");
      await expect(c.connect(contractor).reviewWork(1, 0, true, "")).to.be.revertedWithCustomError(c, "NotAllowed");
    });
    it("sends rejected work back with remarks, so it can be submitted again", async () => {
      const { c, contractor, auditor } = await loadFixture(registered);
      await c.connect(contractor).submitWork(1, 0, "ipfs://x");
      await expect(c.connect(auditor).reviewWork(1, 0, false, "")).to.be.revertedWithCustomError(c, "InvalidInput");
      await c.connect(auditor).reviewWork(1, 0, false, "Photos missing");
      expect(await status(c, 0)).to.equal(Status.Pending);
      await expect(c.connect(contractor).submitWork(1, 0, "ipfs://y")).to.emit(c, "WorkSubmitted");
    });
    it("never pays before approval", async () => {
      const { c, contractor } = await loadFixture(registered);
      await expect(c.releasePayment(1, 0)).to.be.revertedWithCustomError(c, "WrongStatus");
      await c.connect(contractor).submitWork(1, 0, "ipfs://x");
      await expect(c.releasePayment(1, 0)).to.be.revertedWithCustomError(c, "WrongStatus");
    });
    it("never pays the same milestone twice", async () => {
      const { c } = await loadFixture(approved);
      await c.releasePayment(1, 0);
      await expect(c.releasePayment(1, 0)).to.be.revertedWithCustomError(c, "WrongStatus");
    });
  });

  describe("Cancelling a project", () => {
    it("pays approved work and refunds the rest", async () => {
      const { c, authority, contractor } = await loadFixture(approved);
      await expect(c.cancelProject(1, "Site flooded")).to.changeEtherBalances([c, contractor, authority], [-eth("4"), eth("1"), eth("3")]);
    });
    it("blocks every later step", async () => {
      const { c, contractor } = await loadFixture(registered);
      await c.cancelProject(1, "Site flooded");
      await expect(c.connect(contractor).submitWork(1, 0, "ipfs://x")).to.be.revertedWithCustomError(c, "AlreadyCancelled");
      await expect(c.cancelProject(1, "Again")).to.be.revertedWithCustomError(c, "AlreadyCancelled");
    });
  });

  describe("Public record", () => {
    it("lets any citizen file a concern", async () => {
      const { c, citizen } = await loadFixture(registered);
      await expect(c.connect(citizen).fileConcern(1, "Work has stopped")).to.emit(c, "ConcernFiled").withArgs(1, citizen.address, "Work has stopped");
      expect((await c.getProject(1))[2][0].details).to.equal("Work has stopped");
    });
    it("rejects unknown projects and empty concerns", async () => {
      const { c } = await loadFixture(registered);
      await expect(c.fileConcern(9, "x")).to.be.revertedWithCustomError(c, "UnknownProject");
      await expect(c.fileConcern(1, "")).to.be.revertedWithCustomError(c, "InvalidInput");
      await expect(c.getProject(0)).to.be.revertedWithCustomError(c, "UnknownProject");
    });
  });
});
