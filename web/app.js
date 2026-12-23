import { BrowserProvider, Contract, JsonRpcProvider, formatEther } from "./ethers.js";

const $ = (id) => document.getElementById(id);
const STATUS = ["Pending", "Submitted", "Approved", "Paid"];
const LABEL = { Pending: "Not submitted", Submitted: "Waiting for the auditor", Approved: "Approved, payment due", Paid: "Paid" };
const ERRORS = { NotAllowed: "This account is not allowed to do that.", WrongStatus: "This milestone is not at that step.", InvalidInput: "Check the text and try again.", AlreadyCancelled: "This project was cancelled." };
const LOCAL = 31337;

// Everything read from the chain was typed by someone, so escape it before it joins the page
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const eth = (v) => `${Number(formatEther(v)).toLocaleString("en", { maximumFractionDigits: 3 })} ETH`;
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const day = (t) => new Date(Number(t) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

let provider, contract, me = "", authority = "", projects = [], open = null;

async function start() {
  const info = await fetch("contract.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error("No contract found. Run: npm run seed"))));
  if (info.chainId === LOCAL) {
    // A local Hardhat chain has unlocked test accounts, so each role can be tried without a wallet
    provider = new JsonRpcProvider("http://127.0.0.1:8545", LOCAL, { staticNetwork: true, cacheTimeout: -1 });
    const accounts = (await provider.listAccounts()).slice(0, 5).map((a) => a.address);
    const names = ["Planning authority", "Contractor A", "Contractor B", "Auditor", "Citizen"];
    $("account").innerHTML = accounts.map((a, i) => `<option value="${a}">${names[i]}</option>`).join("");
    $("account").value = accounts[4];
  } else {
    if (!window.ethereum) throw new Error("Install MetaMask to use this page.");
    provider = new BrowserProvider(window.ethereum);
    const wallet = await provider.getSigner();
    if (Number((await provider.getNetwork()).chainId) !== info.chainId) throw new Error(`Switch MetaMask to ${info.network}.`);
    $("account").innerHTML = `<option value="${wallet.address}">${short(wallet.address)}</option>`;
  }
  contract = new Contract(info.address, info.abi, provider);
  authority = await contract.authority();
  $("account").onchange = () => { me = $("account").value; render(); };
  me = $("account").value;
  await load();
}

async function load() {
  const count = Number(await contract.projectCount());
  projects = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const [p, milestones, concerns] = await contract.getProject(i + 1);
    return { id: i + 1, p, milestones, concerns };
  }));
  render();
}

const track = (ms) => `<div class="track" aria-hidden="true">${ms.map((m) => `<i class="${STATUS[m.status]}" style="--w:${Number(formatEther(m.amount))}"></i>`).join("")}</div>`;

function render() {
  const sum = (k) => projects.reduce((t, x) => t + x.p[k], 0n);
  $("totals").innerHTML = [["Budget committed", eth(sum("budget"))], ["Paid for approved work", eth(sum("paid"))], ["Projects", projects.length], ["Concerns filed", projects.reduce((t, x) => t + x.concerns.length, 0)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  const x = projects.find((q) => q.id === open);
  $("view").innerHTML = x ? detail(x) : list();
}

function list() {
  if (!projects.length) return "<h2>No projects yet</h2><p>Projects appear here once the authority registers them.</p>";
  return `<h2>Projects</h2><div class="key">${["Paid", "Approved", "Submitted", "Pending"].map((s) => `<span><span class="track"><i class="${s}" style="--w:1"></i></span>${LABEL[s]}</span>`).join("")}</div>`
    + projects.map(({ id, p, milestones }) => `<button class="row" data-open="${id}"><span><strong>${esc(p.title)}</strong>${esc(p.district)}${p.cancelled ? ", cancelled" : ""}</span>${track(milestones)}<span class="money"><b>${eth(p.budget)}</b>${eth(p.paid)} paid</span></button>`).join("");
}

function detail({ id, p, milestones, concerns }) {
  const actions = (m, i) => {
    const s = STATUS[m.status];
    if (p.cancelled) return "";
    if (s === "Pending" && me === p.contractor) return `<input id="t${i}" aria-label="Evidence link" placeholder="ipfs:// link to photos and bills"><button class="go" data-do="submitWork" data-i="${i}">Submit work</button>`;
    if (s === "Submitted" && me === p.auditor) return `<input id="t${i}" aria-label="Remarks" placeholder="Remarks from the site visit"><button class="go" data-do="approve" data-i="${i}">Approve</button><button class="go no" data-do="reject" data-i="${i}">Send back</button>`;
    if (s === "Approved" && me === authority) return `<button class="go" data-do="releasePayment" data-i="${i}">Release ${eth(m.amount)}</button>`;
    return "";
  };
  return `<button class="back" data-open="">All projects</button><h2>${esc(p.title)}</h2>
    <dl class="facts"><div><dt>District</dt><dd>${esc(p.district)}</dd></div><div><dt>Budget</dt><dd>${eth(p.budget)}, ${eth(p.paid)} paid</dd></div><div><dt>Contractor</dt><dd title="${p.contractor}">${short(p.contractor)}</dd></div><div><dt>Auditor</dt><dd title="${p.auditor}">${short(p.auditor)}</dd></div></dl>
    ${milestones.map((m, i) => `<div class="step ${STATUS[m.status]}"><span class="n">${i + 1}</span><h3>${esc(m.title)}</h3><b>${eth(m.amount)}</b><p><span class="state">${LABEL[STATUS[m.status]]}</span>, due ${day(m.deadline)}</p><p style="grid-column:2/-1">${m.evidence ? `Evidence: ${esc(m.evidence)}` : ""}${m.remarks ? `<br>Auditor: ${esc(m.remarks)}` : ""}</p><div class="act">${actions(m, i)}</div></div>`).join("")}
    <section class="concerns"><h2>Concerns from citizens</h2><ul>${concerns.map((c) => `<li>${esc(c.details)}<small>${short(c.citizen)}, ${day(c.filedAt)}</small></li>`).join("") || "<li>None filed.</li>"}</ul>
    <form id="concern"><input id="text" maxlength="500" required aria-label="Your concern" placeholder="Describe what you saw on site"><button class="go">File concern</button></form></section>`;
}

function say(text) { $("toast").textContent = text; clearTimeout(say.t); say.t = setTimeout(() => ($("toast").textContent = ""), 5000); }

async function send(method, ...args) {
  try {
    const tx = await contract.connect(await provider.getSigner(me))[method](open, ...args);
    say("Recording on the blockchain");
    await tx.wait();
    await load();
    say("Recorded");
  } catch (e) {
    const name = e.revert?.name ?? contract.interface.parseError(e.data ?? e.info?.error?.data?.data ?? "0x")?.name;
    say(ERRORS[name] ?? e.shortMessage ?? e.message);
  }
}

$("view").addEventListener("click", (e) => {
  const b = e.target.closest("[data-open],[data-do]");
  if (!b) return;
  if ("open" in b.dataset) { open = Number(b.dataset.open) || null; render(); return scrollTo(0, open ? $("view").offsetTop - 20 : 0); }
  const i = Number(b.dataset.i), text = $(`t${i}`)?.value.trim() ?? "";
  if (b.dataset.do === "submitWork") send("submitWork", i, text);
  if (b.dataset.do === "approve") send("reviewWork", i, true, text);
  if (b.dataset.do === "reject") send("reviewWork", i, false, text);
  if (b.dataset.do === "releasePayment") send("releasePayment", i);
});
$("view").addEventListener("submit", (e) => { e.preventDefault(); send("fileConcern", $("text").value.trim()); });

start().catch((e) => { $("view").innerHTML = `<h2>Nothing to show yet</h2><p>${esc(e.message)}</p>`; });
