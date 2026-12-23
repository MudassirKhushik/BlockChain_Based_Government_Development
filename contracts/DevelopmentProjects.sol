// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title Government development projects with milestone payments
/// @notice The full budget is locked when a project is registered. Money reaches the
///         contractor one milestone at a time, and only after an independent auditor approves the work.
contract DevelopmentProjects {
    enum Status { Pending, Submitted, Approved, Paid }

    struct Project {
        string title;
        string district;
        address contractor;
        address auditor;
        uint256 budget;
        uint256 paid;
        uint64 createdAt;
        bool cancelled;
    }

    struct Milestone {
        string title;
        uint256 amount;
        uint64 deadline;
        Status status;
        string evidence; // IPFS address of photos, bills and reports
        string remarks;  // The auditor's last remarks
    }

    struct Concern {
        address citizen;
        uint64 filedAt;
        string details;
    }

    address public immutable authority;
    uint256 public projectCount;

    mapping(uint256 => Project) private projects;
    mapping(uint256 => Milestone[]) private milestones;
    mapping(uint256 => Concern[]) private concerns;

    event ProjectRegistered(uint256 indexed projectId, string title, address contractor, address auditor, uint256 budget);
    event WorkSubmitted(uint256 indexed projectId, uint256 indexed milestone, string evidence);
    event WorkReviewed(uint256 indexed projectId, uint256 indexed milestone, bool approved, string remarks);
    event PaymentReleased(uint256 indexed projectId, uint256 indexed milestone, address contractor, uint256 amount);
    event ProjectCancelled(uint256 indexed projectId, string reason, uint256 refunded);
    event ConcernFiled(uint256 indexed projectId, address indexed citizen, string details);

    error NotAllowed();
    error InvalidInput();
    error WrongStatus();
    error UnknownProject();
    error AlreadyCancelled();
    error TransferFailed();

    modifier onlyAuthority() {
        if (msg.sender != authority) revert NotAllowed();
        _;
    }

    constructor() {
        authority = msg.sender;
    }

    /// @notice Registers a project and locks its budget. The value sent must equal the sum of all milestones.
    function registerProject(
        string calldata title,
        string calldata district,
        address contractor,
        address auditor,
        string[] calldata names,
        uint256[] calldata amounts,
        uint64[] calldata deadlines
    ) external payable onlyAuthority returns (uint256 id) {
        if (bytes(title).length == 0 || contractor == address(0) || auditor == address(0)) revert InvalidInput();
        // Nobody may approve their own work
        if (contractor == auditor || contractor == authority || auditor == authority) revert InvalidInput();
        if (names.length == 0 || names.length > 20 || names.length != amounts.length || names.length != deadlines.length) revert InvalidInput();

        id = ++projectCount;
        uint256 total;
        for (uint256 i; i < names.length; ++i) {
            if (amounts[i] == 0 || deadlines[i] <= block.timestamp) revert InvalidInput();
            total += amounts[i];
            milestones[id].push(Milestone(names[i], amounts[i], deadlines[i], Status.Pending, "", ""));
        }
        if (msg.value != total) revert InvalidInput();

        projects[id] = Project(title, district, contractor, auditor, total, 0, uint64(block.timestamp), false);
        emit ProjectRegistered(id, title, contractor, auditor, total);
    }

    /// @notice The contractor submits proof of finished work.
    function submitWork(uint256 id, uint256 index, string calldata evidence) external {
        Project storage p = _active(id);
        if (msg.sender != p.contractor) revert NotAllowed();
        if (bytes(evidence).length == 0) revert InvalidInput();
        Milestone storage m = milestones[id][index];
        if (m.status != Status.Pending) revert WrongStatus();
        m.status = Status.Submitted;
        m.evidence = evidence;
        emit WorkSubmitted(id, index, evidence);
    }

    /// @notice The auditor approves the work, or sends it back with remarks.
    function reviewWork(uint256 id, uint256 index, bool approved, string calldata remarks) external {
        Project storage p = _active(id);
        if (msg.sender != p.auditor) revert NotAllowed();
        Milestone storage m = milestones[id][index];
        if (m.status != Status.Submitted) revert WrongStatus();
        if (!approved && bytes(remarks).length == 0) revert InvalidInput();
        m.status = approved ? Status.Approved : Status.Pending;
        m.remarks = remarks;
        emit WorkReviewed(id, index, approved, remarks);
    }

    /// @notice Pays the contractor for one approved milestone.
    function releasePayment(uint256 id, uint256 index) external onlyAuthority {
        Project storage p = _active(id);
        Milestone storage m = milestones[id][index];
        if (m.status != Status.Approved) revert WrongStatus();
        // State changes before the transfer, so a second call cannot be paid again
        m.status = Status.Paid;
        p.paid += m.amount;
        emit PaymentReleased(id, index, p.contractor, m.amount);
        _send(p.contractor, m.amount);
    }

    /// @notice Stops a project. Approved work is still paid, and the rest returns to the authority.
    function cancelProject(uint256 id, string calldata reason) external onlyAuthority {
        Project storage p = _active(id);
        if (bytes(reason).length == 0) revert InvalidInput();
        p.cancelled = true;
        uint256 due;
        Milestone[] storage list = milestones[id];
        for (uint256 i; i < list.length; ++i) {
            if (list[i].status != Status.Approved) continue;
            list[i].status = Status.Paid;
            due += list[i].amount;
            emit PaymentReleased(id, i, p.contractor, list[i].amount);
        }
        p.paid += due;
        uint256 refund = p.budget - p.paid;
        emit ProjectCancelled(id, reason, refund);
        if (due > 0) _send(p.contractor, due);
        if (refund > 0) _send(authority, refund);
    }

    /// @notice Any citizen can put a concern about a project on the public record.
    function fileConcern(uint256 id, string calldata details) external {
        if (id == 0 || id > projectCount) revert UnknownProject();
        if (bytes(details).length == 0 || bytes(details).length > 500) revert InvalidInput();
        concerns[id].push(Concern(msg.sender, uint64(block.timestamp), details));
        emit ConcernFiled(id, msg.sender, details);
    }

    function getProject(uint256 id) external view returns (Project memory, Milestone[] memory, Concern[] memory) {
        if (id == 0 || id > projectCount) revert UnknownProject();
        return (projects[id], milestones[id], concerns[id]);
    }

    function _active(uint256 id) private view returns (Project storage p) {
        if (id == 0 || id > projectCount) revert UnknownProject();
        p = projects[id];
        if (p.cancelled) revert AlreadyCancelled();
    }

    function _send(address to, uint256 amount) private {
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
