---
title: "Quality Goal\n"
space: "ERPNext"
url: "https://docs.frappe.io/erpnext/quality_goal"
updated: "2026-10-31"
---

A Quality Goal is a collection of individual metrics that helps to define your quality goals. It is a basic quality management process to establish a set of quality objectives.

You can create a Quality Goal for your business having multiple Quality Objectives. Different Quality Objectives for a Goal can have a definite numeric target or a target measured in terms of completion status (yes or no). It is monitored based on the Monitoring Frequency which is set for that Goal.

If you set the frequency, a [Quality Review](https://docs.frappe.io/erpnext/user/manual/en/quality_review) document will be created automatically periodically, where you can record the actual performance against each objective.

To access the Quality Goal list, go to:

> Quality &gt; Quality Goal

![Quality Goal](/files/quality-goal-objectives-2026.webp)

## 1. How to Create a Quality Goal

1. Go to the Quality Goal list, click on **Add Quality Goal**.
2. Enter a name for the **Goal**.
3. Select a [Quality Procedure](https://docs.frappe.io/erpnext/user/manual/en/quality_procedure) to be followed to achieve the Goal.
4. Select a **Monitoring Frequency** from 'Daily', 'Weekly', 'Monthly', or 'Quarterly'. Select 'None' if no monitoring is needed.
  - For a 'Weekly' frequency, select the **Weekday** on which the review should be created.
  - For a 'Monthly' or 'Quarterly' frequency, select the **Date** of the month on which the review should be created.
5. In the Objectives table, enter:
  1. The **Objective** that needs to be completed to meet the Quality Goal.
  2. The **Target**, which is the target value of the Objective that is to be met.
  3. The **UOM** (Unit of Measurement) to measure the Target. Eg: Percent, Hour, Nos, etc.
6. Save.

![Creating a Quality Goal](/files/quality-goal-new-2026.webp)

Once saved, the Quality Reviews created for the Goal can be accessed from the **Review** section at the top of the Quality Goal.

## 2. Related Topics

1. [Quality Procedure](/erpnext/quality_procedure)
2. [Quality Review](/erpnext/quality_review)