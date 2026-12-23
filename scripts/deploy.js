const fs = require("node:fs");
const path = require("node:path");
const { ethers, artifacts, network } = require("hardhat");

// Deploys the contract and tells the web page where to find it
async function deploy() {
  const contract = await ethers.deployContract("DevelopmentProjects");
  await contract.waitForDeployment();
  const { abi } = await artifacts.readArtifact("DevelopmentProjects");
  const { chainId } = await ethers.provider.getNetwork();
  const info = { address: contract.target, chainId: Number(chainId), network: network.name, abi };
  fs.writeFileSync(path.join(__dirname, "../web/contract.json"), JSON.stringify(info));
  console.log(`DevelopmentProjects deployed to ${contract.target} on ${network.name}`);
  return contract;
}

module.exports = { deploy };

// "hardhat run" loads this file as the main script; seed.js only imports it
if (require.main === module) deploy().catch((e) => { console.error(e); process.exitCode = 1; });
