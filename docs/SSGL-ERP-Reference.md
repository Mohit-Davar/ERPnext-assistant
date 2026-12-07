# SS Gas Lab Asia: ERP Reference

SS Gas Lab Asia (SSGL) builds ASME pressure equipment at its factory at EPIP, Greater Noida, and runs ERPNext v16.

Part A lists what SSGL needs. Part B lists what is built. Part C lists open issues.

## Main flows

```
Buying    Material Request -> Purchase Order -> Gate Entry -> Purchase Receipt -> Putaway -> Quality Inspection -> Store bin, or Rejected -> Return
Issue     Material Request (with project) -> Approval -> Issue -> Return if unused
Making    Sales Order -> Project -> BOM -> Work Order -> Finished goods -> Delivery
Job work  Subcontracting Order -> Jhilmil -> Subcontracting Receipt -> Inspection -> Store
```

## Terms

| Factory term                               | ERPNext term                      |
| ------------------------------------------ | --------------------------------- |
| GRN                                        | Purchase Receipt                  |
| Purchase Requisition                       | Material Request (Purchase)       |
| Material Requisition                       | Material Request (Material Issue) |
| Issue slip, return note, putaway, transfer | Stock Entry                       |
| Heat number                                | Batch                             |
| Store, rack, bin                           | Warehouse                         |
| Job work                                   | Subcontracting                    |

## Roles

| Person                           | ERPNext role            | Work                                                     |
| -------------------------------- | ----------------------- | -------------------------------------------------------- |
| CEO / Admin                      | System Manager          | Everything                                               |
| Stores In-charge                 | Stock Manager           | Receipts, issues, counts, approves exceptions            |
| Store Keeper                     | Stock User              | Receive, put away, issue, count. No approvals |
| Quality Inspector                | Quality Manager         | Inspections                                              |
| Gate Keeper                      | Gate Keeper             | Gate Entry and Gate Pass only                            |
| Purchase team                    | Purchase User / Manager | Purchase Orders                                          |
| Department user, Project Manager | —                       | Raise requests for own department or project             |
| Asset Manager                    | Asset roles             | Assets                                                   |
| Accounts                         | Accounts roles          | Invoices, payments, valuation                            |

---

# Part A: Requirements

## Items and stores
- **Item basics:** code, description, unit, alternate unit, category and HSN.
- **Rules per item, not per item group:**
  - inspection on receipt;
  - test certificate (MTC);
  - grade and standard;
  - country of origin;
  - batch (heat) tracking;
  - serial tracking.
- **Stock levels:** reorder level, minimum and maximum. Issuing below the minimum needs the Stores In-charge's approval with a reason.
- **Long-lead flag** for imported items and any item with a lead time over 30 days.
- **Suppliers:**
  - up to three preferred suppliers per item;
  - marked Domestic, Import or Job Work;
  - rated on the quality of what they deliver.
- **Stores:** Receiving, Quarantine, Rejected, Main, Finished Goods, Tools and Scrap, with racks and bins inside them.
- **Projects:** one Project per Sales Order.

## Buying
- **Automatic requests:**
  - a Purchase Request is raised when stock falls below the reorder level;
  - another is raised for any shortfall when a store request can't be fully met.
- **Approval:** Purchase Requests are approved, and their status is visible: Draft, Approved, Ordered, Partly Received, Closed.
- **Purchase Orders** are made in ERPNext from approved requests.
- **Imports** are priced in foreign currency, and freight and duty are added to the item's cost.

## Receiving
- **At the gate:** the Gate Keeper records the vehicle with a photo only.
- **Receiving against the PO:** Stores receives the goods against the Purchase Order. Vehicle, driver and delivery note details are typed once, on the Purchase Receipt.
- **Exceptions:** receiving without a PO, without a Gate Entry, or without certificates needs the Stores In-charge's approval and a reason.
- **Heat details:**
  - metal items need a heat number;
  - grade, standard, manufacturer and origin are stored on the heat and follow the item's rules;
  - certificates are attached to the heat and can be found by heat number.
- **Where stock goes:**
  - everything lands in Receiving first;
  - inspection items then move to Quarantine, and other items go to their bin;
  - Quarantine and Rejected stock can never be issued.
- **Labels:** QR labels are printed for material without a supplier label.

## Quality
- **Where:** inspection happens in Quarantine only.
- **Report contents:**
  - receipt, item, heat, grade and standard;
  - dimensional, visual and document checks;
  - certificate numbers;
  - inspector and date.
- **Test parameters** come from a template per item, with required and actual values.
- **Results:**
  - part of a delivery can be accepted and the rest rejected;
  - possible results are Accepted, Rejected, On Hold, and Accepted with Deviation (issuable with a note).
- **Rejected material** is returned to the supplier, scrapped, or used under a deviation.
- **Printed report:** usable in the client dossier and for ASME audits.
- **In-process inspection:** non-conformances are recorded against the Work Order and Project.

## Issue
- **Approved request required:** nothing leaves the store without an approved Material Request.
- **What a request records:** department, purpose and project, or "General / Overhead".
- **Approvals:** Production requests need the department head's approval. Maintenance is part of Production.
- **Work Order requests** are filled in from the BOM.
- **Issuing:**
  - stores issues by scanning, and the system checks each scan against the request;
  - partial issue is allowed.
- **Project reservation:** stock reserved for one project can't go to another. The Stores In-charge can allow it with a reason, and the CEO is informed.
- **Returns:** unused material comes back, the project's cost goes down, and the material is checked before it is shelved again.

## Stock control
- **Live stock** by item, bin, project and heat, valued on FIFO.
- **Transfers** between stores and bins, with a printed note.
- **Counts:** cycle and full counts. A difference is adjusted only after approval, with a reason.
- **Reservation:** stock bought for a project is reserved for that project.
- **Alerts** for:
  - reorder level;
  - zero stock on a critical item;
  - expiry within 30 days;
  - long-lead items running low.

## Job work (Jhilmil)
- **The order** records the operation, the return date and the project.
- **Material at Jhilmil** sits in its own store and can't be issued.
- **Returns** are compared with what was sent and inspected before use.
- **Overdue alert** the day after the return date.
- **Cost:** the job work cost goes to the project.

## Production and dispatch
- **BOMs:** multi-level, with revision number, date and approver. Alternate materials are allowed.
- **Work Orders** come from the Sales Order.
- **Output:** finished goods go to the Finished Goods store with a serial or equipment tag. Scrap goes to Scrap.
- **Dispatch documents:** packing list, delivery challan and dispatch note. Exports are invoiced in foreign currency.

## Gate Pass
- **Every vehicle or item leaving needs a Gate Pass.** The types are:
  - customer dispatch;
  - job work;
  - supplier return;
  - asset repair;
  - visitor.
- **How it works:** it is made from the source document and checked at the gate by scanning its QR code.

## Projects
- **Fixed stages:** Sales Order, Engineering, Procurement, Material Receipt, Production, Assembly, Testing, Dispatch, Closure.
- **Each stage** has an owner, planned and actual dates, and a completion percentage.
- **Delays** raise alerts and escalate.
- **Management dashboard** shows on-time and delayed projects, and what is pending at each stage.

## Assets
- **Creation:** buying an asset item creates one asset per unit, each with a QR tag.
- **What is recorded:**
  - who has it;
  - where it is;
  - repairs;
  - warranty and AMC.
- **Audit:** scanning a location shows each asset as present, missing or misplaced.
- **Depreciation** posts automatically.

## Accounts
- **Postings:** every stock movement posts to the books, and issues post to the project's cost.
- **Purchase invoices** are checked against the PO and the receipt.
- **GST:** e-invoice and e-way bill.
- **Month end:** stock value matches the books.

## Alerts and reports
- **Alerts** for:
  - low stock;
  - requests waiting too long;
  - inspection pending over 48 hours;
  - job work overdue;
  - expiry;
  - missing assets;
  - cross-project issue.
- **Reports:**
  - stock ledger;
  - receipt and issue registers;
  - project consumption;
  - pending requests;
  - imports;
  - slow and dead stock;
  - quality, job work, gate pass and asset reports.
- **Dashboards:** one per role, and one for management.

## Not in this phase
- Tally link.
- 1D barcodes.
- WhatsApp alerts.
- Handheld scanners.

---

# Part B: Built so far (7 December 2026)

## Item and store setup
- **Item rule boxes:** Inspection on Receipt, MTC Required, Grade / Standard Mandatory, Country of Origin Mandatory. 64 items need inspection.
- **Special warehouses:** Receiving, Quarantine and Rejected, each marked by its Receiving Role field.
- **Bins:** R01 to R03, each with B01 to B05.
- **Valuation:** FIFO.
- **Minimum and maximum stock:** Safety Stock is the minimum, plus a Maximum Stock Level. A Material Issue that takes total store stock below the minimum is blocked. Only store bins count. Receiving, Quarantine, Rejected, Scrap, Work In Progress, Finished Goods and the job-work stores are marked *Exclude from Minimum Stock Check*. The Stores In-charge can allow it by ticking *Issue Below Minimum Stock* with a reason.
- **Critical Item:** a tick box. It requires Has Serial No.
- **Long Lead Item:** ticked automatically when Lead Time is over 30 days.
- **Inspection templates:** 5 templates exist for pipes and tubes, plates, bars, flanges and fittings. 12 of the 64 inspection items use one.

## Receiving
1. **Gate Entry:**
   - the Gate Keeper adds a photo only, and cannot see the Purchase Order field;
   - the Project is mandatory on every receipt (not on returns). "General / Overhead" is a Project (PROJ-0001) for stock that isn't for a customer job;
   - Stores picks the Purchase Order;
   - Stores is notified, and reminded after 24 hours if there is no receipt.
2. **Purchase Receipt** (Create → Purchase Receipt on the Gate Entry):
   - Stores types the vehicle number, driver and supplier delivery note (with its date) here, once;
   - all stock goes to Receiving;
   - a known heat fills in its own details, and the first values recorded on a heat stay;
   - Rejected Qty can only be entered by the Stores In-charge, for transit damage or a wrong item.
3. **Putaway** (Create → Putaway):
   - inspection items go to Quarantine;
   - other items go to their bin.
4. **Quality Inspection:**
   - the whole line must be in Quarantine first;
   - the inspector enters accepted and rejected quantities;
   - Status can be Accepted, Accepted with Deviation (a deviation note is mandatory), On Hold or Rejected;
   - On Hold can be saved but not submitted, so the stock stays in Quarantine until a final result is chosen;
   - on submit, rejected stock goes to Rejected and accepted stock goes to its bin;
   - if the item has no bin, the accepted stock waits for Create → Inspection Release.
   - Create → Quality Inspection on the receipt opens a pre-filled inspection for a line, and asks which line if there are several.
5. **Return:** Create → Return Rejected to Supplier.

**Receiving Status:** the receipt shows To Put Away, then To Inspect, then To Release, then Completed.

**Exceptions** (Stores In-charge only, with a reason, and the name and time are recorded):
- Without Gate Entry.
- Without PO.
- Without Grade / Origin / MTC.

## Issue
- **Material Request:** Department is mandatory, and anyone with a department can raise one. Project is mandatory when the purpose is Material Issue, and is copied to every line.
- **Material Issue** must link to a submitted Material Request that isn't stopped, for the same project. Use Create → Issue on the request.
- **Emergency:** the Stores In-charge can tick *Issue Without Material Request* with a reason. A card counts these.
- **Approvals:** other departments go straight to Stores. The Production approval isn't built yet.

## Access
- The Gate Keeper can open Gate Entry only. Purchase Orders and Suppliers are hidden.
- Store Keeper, Quality Inspector and Purchase User can read and pick a Project, since it is mandatory on receipts, requests and issues.
- Store Keepers can see prices. This is a decision, not a gap.

## Alerts (in-app and email)
Each alert goes to the users in its role, in the app and by email.
- Gate Entry saved.
- No receipt after 24 hours.
- Receipt submitted.
- Putaway to Quarantine.
- Receipt stuck for 48 hours.
- Inspection rejected.
- Inspection accepted.

## Reports
- **Reports:** Overridden Receipts, Heat Number Register, Receipt Lines Missing Item Details, Supplier Quality Score.
- **Supplier rating:** the Supplier Quality Score report shows, per supplier, the percentage of inspected quantity that was accepted. It is built as a report because ERPNext's own Supplier Scorecard can't see rejections made at Quality Inspection.
- **Cards and charts** for overridden receipts and Gate Entries.
- These aren't on a workspace yet.

## Tested
Run on 7 December at data level, as Administrator:
- Receipt without Gate Entry is refused.
- Receipt from a Gate Entry, then Putaway: non-inspection item to its bin, inspection item to Quarantine. A plain transfer out of Receiving is refused.
- Inspection Accepted with Deviation, 6 accepted and 4 rejected: rejected stock moved to Rejected on its own, accepted stock released to a bin, and the receipt showed Completed.
- Issue without a Material Request is refused. Issue against a Material Request of the same project works, and the project is copied to the request lines.
- Issue below the minimum stock is refused.
- Bug found and fixed: Accepted with Deviation could be submitted without a Deviation Note. It is now refused.

Not tested yet: Create buttons and screens, role limits (Gate Keeper, Store Keeper, Quality Inspector), and the return to supplier. These need a browser and the test users' logins.

---

# Part C: Open issues

| #   | Issue                                                                                                                       | Proposal                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | Alerts are sent from a Vizibble Gmail account (about 500 a day).                                                          | Move to an SSGL sender address at go-live.                             |
| 2   | Material Request rule covers Material Issue only. Work Order transfers and the Production approval aren't covered. | Build the approval flow and decide Work Order control. |
| 3   | 52 of the 64 inspection items have no Quality Inspection Template, so inspectors type tests by hand.                       | SSGL to supply the test parameters, then I add templates.              |
| 4   | erp.vizibble.in is currently the test site, so changes and test records are fine. Before go-live, a clean live site is needed. | Move the setup to a fresh site at go-live (export the customisations).  |
| 5   | Job work returns, customer returns and shop-floor returns skip Receiving and Quarantine.                                    | Decided: design the routing together with those modules.               |
| 6   | Returning rejected stock may be refused, because ERPNext limits a return to the original receipt.                           | Test it. If it fails, return from the Rejected warehouse.              |
| 7   | A Purchase Invoice made from a receipt bills the full received quantity, including rejected goods.                          | Invoice after the return, or raise a debit note.                       |
| 8   | Project is now mandatory on receipts, but project stock isn't reserved yet.                                                 | Turn on auto-reservation with the Material Request and issue work.     |
| 9   | A site-wide setting allows inspection after any purchase or delivery.                                                       | Accept it for now.                                                     |
