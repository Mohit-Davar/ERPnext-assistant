---
title: "Point of Sale"
space: "ERPNext"
url: "https://docs.frappe.io/erpnext/point-of-sales"
updated: "2026-10-31"
---

**A Point of Sale refers to the time and place where a retail transaction takes place.**

For retail operations, the delivery of goods, accrual of sale and payment all happens in one event, that is usually called the 'Point of Sale' (POS).

In ERPNext, invoices can be created directly from the POS screen. Depending on the **Invoice Type Created via POS Screen** setting in POS Settings, the POS creates either a **Sales Invoice** (default) or a **POS Invoice** for every order.

To access POS, go to:

> Selling &gt; POS &gt; POS

## 1. Prerequisites

Before creating and using Point of Sale, it is advisable to create the following first:

1. [POS Profile](/erpnext/pos-profile)

In **POS Settings**, choose the invoice type the POS should create:

- **Sales Invoice**: Every order is submitted as a Sales Invoice directly.
- **POS Invoice**: Every order is saved as a POS Invoice. All POS Invoices are consolidated into a Sales Invoice when the POS is closed. This is recommended for high-volume transactions.

You can also enable **Create Ledger Entries for Change Amount** here if you want ledger entries to be posted for the change amount returned to customers.

![POS Settings](/files/pos-settings-2026.webp)

## 2. How to create a POS Invoice

Once you set up a POS profile, you can start billing on POS.

1. Go to POS. If there is no open POS session for your user, you will be asked to create a **POS Opening Entry**. Select the Company and POS Profile, enter the opening amount for each mode of payment and click on **Submit**.
2. Select a Customer from the customer section on the top right. The default customer from the POS Profile is selected automatically.
3. Add Items from the list displayed on the left by clicking on them. The added Items are shown in the **Item Cart** on the right.
4. Ensure that the Item has a Selling Price set in the Item Price list.
5. To edit the quantity, rate or discount of an Item, click on it in the Item Cart. In order to edit Rate and Discount, you need to enable them in the POS Profile.
6. A default Warehouse needs to be set to complete the transaction. If Warehouse is set in both Item and POS profile, the one in POS Profile will be given preference.
7. Do note that you need to have Items in your Warehouse before you can sell. The available quantity is shown on each Item card: a green dot indicates that the Item is in stock and a red dot indicates that it is out of stock. ![POS Screen](/files/pos-screen-2026.webp)
8. When all Items are added, cross check the net total, taxes, grand total and the total quantity in the summary at the bottom of the Item Cart. You can also apply a discount on the whole order by clicking on **Add Discount**.
9. Click on **Checkout**, select the payment mode and enter the amount paid. ![POS Checkout](/files/pos-payment-2026.webp)
10. Click on **Complete Order**. You'll be asked to confirm the submission of the invoice.

After the invoice is submitted, you can print the receipt, email it directly to the customer or start a new order.

![POS Order Complete](/files/pos-order-complete-2026.webp)

### 2.2 Adding an Item

At the billing counter, the retailer needs to select Items which the Customer buys. In the POS interface you can select an Item by two methods. One, is by clicking on the Item card and the other, is through the search field using the Item Code, Serial No or Barcode.

**Select Item:** To select a product click on the Item card and add it into the cart. A cart is an area that prepares a customer for checkout by allowing to edit product information, adjust taxes and add discounts.

**Barcode / Serial No:** A Barcode / Serial No is an optical machine-readable representation of data relating to the object to which it is attached.

Enter or scan the Barcode / Serial No in the search field, the item will be automatically added to the cart.

If your product list is very long, type the product name in the search field or filter the list using **Select item group**.

![POS Item Search](/files/pos-item-search-2026.webp)

> **Tip:** To change the quantity of an Item, click on the Item in the cart and enter your desired quantity. These are mostly used if the same Item is purchased in bulk.

### 2.3 Removing an Item from the Cart

Click on the Item in the cart to open the Item Details along with a numeric keypad, and click on the **Remove** button in the keypad.

![Remove Item From POS](/files/pos-item-details-2026.webp)

You can also set the Qty as zero in the Item Details to remove the Item from the POS invoice.

### 2.4 Change Amount

POS calculates the extra amount paid by the customer, which user can return from the cash account. If the paid amount is more than the Grand Total, the **Change Amount** is shown at the bottom of the payment section. User has to set the account for the change amount on the POS profile.

![Change Amount in POS](/files/pos-change-amount-2026.webp)

## 3. Features

### 3.1 Adding a new Customer

In POS, user can select the existing Customer during making an order or create a new customer. To create a new customer, type the customer's name in the customer field and click on **Create a new Customer**. User can also add the customer details like email, mobile number, address details, etc on the form and click on **Save**.

![Add New Customer in POS](/files/pos-new-customer-2026.webp)

### 3.2 Accounting entries (GL Entry) for a Point of Sale:

Debits:

- Customer (grand total)
- Bank/Cash (payment)

Credits:

- Income (net total, minus taxes for each Item)
- Taxes (liabilities to be paid to the government)
- Customer (payment)
- Write Off (optional)
- Account for Change Amount (optional)

To see entries after submitting the invoice, open the [Sales Invoice](/erpnext/sales-invoice) and click on **View** &gt; **Accounting Ledger**.

### 3.3 Email

You can also send the receipt via email. After completing an order, click on **Email Receipt**, enter the Email ID and an optional message, and click on **Send**.

![Send Email With POS Receipt](/files/pos-email-receipt-2026.webp)

### 3.4 Create Return Credit Note

You can also create a return credit note against a POS Invoice in case of return of items or the entire order. Below are the steps for issuing a credit note against an invoice:

1. Click on **Recent Orders** at the top of the POS screen.
2. All the invoices from recent POS transactions will be displayed under the Recent Orders pane. You can either search for the invoice directly with its name or customer name, or filter search results as per the status of the invoice which can be Draft, Paid, Consolidated, Return or Partly Paid.
3. Select the invoice against which you need to create the credit note after which you will see the invoice details and the options to Print, Email the receipt and an option to make a Return. Click on **Return**. ![POS Return Credit Select Invoice](/files/pos-return-1-select-invoice-2026.webp)
4. The POS screen will display the items in the invoice, along with respective negative quantities and totals in the Item Cart which indicates that it is a return credit note. ![POS Return Credit Item Cart Screen](/files/pos-return-2-cart-2026.webp)
5. Click on **Checkout**, you'll see the Grand Total, Paid Amount and Taxes too if applicable.
6. Clicking on **Complete Order** will complete the process and create the final return credit invoice and display the bill on the screen like a normal order, with the status **Return**. ![POS Return Credit Final Bill](/files/pos-return-4-complete-2026.webp)

### 3.5 POS Closing Entry

At the end of the day, the cashier can close his/her shift by creating a POS Closing Entry.

Click on the menu (**...**) at the top of the POS screen and select **Close the POS**.

![Close the POS](/files/pos-menu-2026.webp)

A new POS Closing Entry is created with the period, POS Opening Entry, POS Profile and cashier filled in, and all the invoices made during the period are fetched in the **Linked Invoices** table along with the totals.

![POS Closing Entry](/files/pos-closing-entry-linked-invoices-2026.webp)

In the **Payment Reconciliation** table, the Opening Amount and Expected Amount are shown for each mode of payment. Enter the Closing Amount actually collected; any difference is shown in the Difference column. Save and submit the POS Closing Entry.

![POS Closing Entry Payment Reconciliation](/files/pos-closing-entry-payment-reconciliation-2026.webp)

If the POS is set to create POS Invoices, all the POS invoices fetched for the selected period will be consolidated into one final Sales Invoice on submitting the POS Closing Entry. The status of all the POS invoices will change from 'Paid' to 'Consolidated' once they are successfully consolidated into a sales invoice on closing.

If there are more than 10 invoices while closing a POS, consolidation of the invoices will take place in a background job and would be submitted after the background job gets completed. The Accounting Ledgers would be affected only after the Closing Entry is submitted successfully and the consolidated sales invoices are created.

## 4. Related Topics

1. [Sales Invoice](/erpnext/sales-invoice)
2. [Purchase Order](/erpnext/purchase-order)
3. [Payment Entry](/erpnext/payment-entry)
4. [Payment Request](/erpnext/payment-request)