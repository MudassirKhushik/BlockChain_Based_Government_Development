# Blockchain-Based Government Development Project Management System

![Solidity](https://img.shields.io/badge/Solidity-0.8.28-363636?logo=solidity)
![Hardhat](https://img.shields.io/badge/Hardhat-FFF100?logo=hardhat&logoColor=black)
![ethers.js](https://img.shields.io/badge/ethers.js-6-2535A0)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Status](https://img.shields.io/badge/Status-In%20progress-orange)

Capstone project, BE Software Engineering, Mehran University of Engineering and Technology, Jamshoro.

A public ledger for government development work such as roads, schools and water plants. Each project's budget is locked in a smart contract and released to the contractor one milestone at a time, only after an independent auditor approves the work. Anyone can see where the money went.

![Dashboard listing projects with their budgets and milestone progress](docs/images/dashboard.png)

## The problem

Development projects involve planning departments, contractors, auditors and the public, and each keeps separate records. That makes it hard to answer simple questions: how much has been paid, for which work, and who approved it. Records can also be changed later without anyone noticing.

## The solution

| Problem | What the system does |
|---|---|
| Payments made before the work is checked | The contract holds the money and pays only for approved milestones |
| Records changed after the fact | Every step is a blockchain transaction that stays on the record |
| Contractors approving their own work | One address cannot hold two roles on the same project |
| Citizens left out | Anyone can read every project and file a concern on the public record |

## How a milestone is paid

```mermaid
sequenceDiagram
    participant A as Planning authority
    participant S as Smart contract
    participant C as Contractor
    participant U as Auditor
    A->>S: Register project and lock the full budget
    C->>S: Submit evidence for a milestone
    U->>S: Review the evidence
    alt Approved
        A->>S: Release payment
        S->>C: Pay this milestone
    else Sent back
        S-->>C: Remarks, submit again
    end
```

![An auditor reviewing the third milestone of a road project](docs/images/auditor-review.png)

## Architecture

```mermaid
flowchart LR
    B[Web dashboard<br>HTML, CSS, JavaScript] -->|ethers.js| W[MetaMask or local test accounts]
    W --> K[DevelopmentProjects.sol]
    K --> E[(Ethereum<br>local chain or Sepolia)]
    F[(IPFS<br>photos, bills, reports)] -. address stored in .-> K
```

## Run it

You need [Node.js 20+](https://nodejs.org). No wallet or test ETH is required for the local version.

```bash
npm install
npm test
```

Then use three terminals:

```bash
npm run chain   # a local blockchain
npm run seed    # deploys the contract and adds sample projects
npm run web     # http://localhost:5173
```

Use **Acting as** at the top of the page to switch between the authority, contractors, auditor and citizen.

To deploy on the Sepolia test network, set `SEPOLIA_RPC_URL` and `SEPOLIA_PRIVATE_KEY` in your terminal and run `npm run deploy:sepolia`. Use a wallet that holds only test ETH, and never commit its key.

## Contract

[`DevelopmentProjects.sol`](contracts/DevelopmentProjects.sol) is covered by 16 tests in [`test`](test/DevelopmentProjects.test.js).

| Function | Who | What it does |
|---|---|---|
| `registerProject` | Authority | Creates a project and locks its full budget |
| `submitWork` | Contractor | Submits evidence for a milestone |
| `reviewWork` | Auditor | Approves the work, or sends it back with remarks |
| `releasePayment` | Authority | Pays one approved milestone |
| `cancelProject` | Authority | Pays approved work and refunds the rest |
| `fileConcern` | Anyone | Adds a concern to the public record |
| `getProject` | Anyone | Reads a project with its milestones and concerns |

## Roadmap

- [x] Smart contract with milestone payments
- [x] Automated tests
- [x] Dashboard for all four roles
- [ ] Upload evidence to IPFS from the dashboard
- [ ] Register projects from the dashboard
- [ ] Several auditors voting on one milestone
- [ ] Deployment on Sepolia with a public demo

## Limits

This is a student prototype. The projects shown are invented, amounts are test ETH, and the contract has not had a security audit. The blockchain proves who recorded something and when, but it cannot prove that a photo or bill is genuine, so the auditor's site visit still matters.

## Author

**Mudassir Khushik**: [GitHub](https://github.com/MudassirKhushik), [LinkedIn](https://www.linkedin.com/in/mudassir-khushik-453239308/)
