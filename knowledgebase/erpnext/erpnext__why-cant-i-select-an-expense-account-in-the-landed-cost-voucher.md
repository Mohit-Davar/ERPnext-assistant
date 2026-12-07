---
title: "Why can't I select an Expense Account in the Landed Cost Voucher?"
space: "ERPNext"
url: "https://docs.frappe.io/erpnext/why-cant-i-select-an-expense-account-in-the-landed-cost-voucher"
updated: "2026-11-17"
---

The **Expense Account** column in a Landed Cost Voucher's **Landed Cost** table only becomes an editable field when the voucher's company has **Enable Perpetual Inventory** turned on. If the company uses periodic inventory accounting, the column still shows in the grid, but it holds plain text and nothing happens when you click it.

## **Example**

XYZ Enterprises raises a Landed Cost Voucher against a Purchase Receipt from Furniture Kraft LTD, to allocate ₹500 of freight to the items received. With **Enable Perpetual Inventory** off for the company, the Expense Account column has nothing to click into:



<picture>
  <img src="/files/pasted-image-5a0ihrj9.webp" alt="" width="1498">
</picture>

With **Enable Perpetual Inventory** on, the same column becomes a Link field. Click it and it opens a search filtered to the accounts you are allowed to post a landed cost against:



![](/files/pasted-image-anqdok0p.webp)

## **How it works**

When you submit a Landed Cost Voucher, ERPNext always recalculates the valuation rate of the received items to include the extra cost — that happens no matter what. What depends on the company setting is whether ERPNext also books a General Ledger entry for the cost: debiting the warehouse (stock) account and crediting the Expense Account you choose.

- If **Enable Perpetual Inventory** is on, ERPNext keeps a running account balance for every stock movement, so a Landed Cost Voucher needs an account to credit. The Expense Account field becomes editable and mandatory, filtered to accounts whose Account Type is one of Tax, Chargeable, Income Account, Expenses Included in Valuation, or Expenses Included in Asset Valuation, belonging to the same company.
- If **Enable Perpetual Inventory** is off, the company accounts for stock periodically instead of posting a General Ledger entry on every stock transaction. The Landed Cost Voucher has no GL entry to make, so it has nothing to ask the Expense Account about. The column stays in the grid for a consistent layout, but it is locked.

This comes from how the field itself is defined, not from a permission or a missing setup step on your accounts.

## **What you can do**

1. Check the setting: go to **Setup → Company**, open your company, and open the **Stock and Manufacturing** tab. Look for **Enable Perpetual Inventory** under **Stock Settings**.
  ![](/files/pasted-image-d4miurpo.webp)
2. If you want landed costs to post accounting entries, turn **Enable Perpetual Inventory** on. This is a company-wide accounting method, not a Landed Cost Voucher option: it changes how every Purchase Receipt, Delivery Note and Stock Entry posts to the General Ledger from then on. Check with your accountant or implementation partner before switching an existing company.
3. If you deliberately use periodic inventory, no action is needed. The Landed Cost Voucher still updates the valuation rate of your items; you account for the cost separately, through your usual period-end stock valuation entries.

## **Related**

- [Landed Cost Voucher](https://docs.frappe.io/erpnext/stock-transactions-landed-cost-voucher)
- [Landed cost Voucher](https://docs.frappe.io/erpnext/landed-cost-voucher)