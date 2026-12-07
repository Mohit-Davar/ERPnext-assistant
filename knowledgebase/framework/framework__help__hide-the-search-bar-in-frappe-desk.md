---
title: "Hide the search bar in Frappe Desk"
space: "Framework"
url: "https://docs.frappe.io/framework/help/hide-the-search-bar-in-frappe-desk"
updated: "2026-11-20"
---

Every Frappe Desk user sees a search icon in the navigation Dock, which opens a box to search and jump to anything on the site. If you want a user with a narrow, restricted role to see only their own workspace, you can turn this off, for yourself or for another user.

## **Before you start**

- To hide it for your own account, you do not need any special role.
- To hide it for someone else's account, you need the **System Manager** role.
- This is a setting on each **User** record. It is not a setting on a **Role**, so it cannot be turned off "for everyone with role X" in one step. See [Change it for several users at once](https://claude.ai/epitaxy/local_74b583d4-9f38-4603-b06b-3d4977f7ae37#change-it-for-several-users-at-once) below if you need that.

## **Hide it for your own account**

1. Select your profile picture at the bottom of the sidebar, then click **My Settings**.
2. Open the **Preferences** tab.
3. Turn off **Show search bar**.
  ![search-bar-preferences-switch.png](/files/pasted-image-ud6r44t9.webp)

The change saves as soon as you turn off the switch. Refresh the page, and the search icon no longer shows in the Dock.

## **Hide it for another user**

1. Go to the **User** list and open the user's record, for example **Priya Nair**.
2. Click the **Settings** tab, then open the **Navigation Settings** section.
3. Clear **Search Bar**.
  ![search-bar-user-settings.png](/files/pasted-image-4nkz06uj.webp)
4. Click **Save**.

## **Change it for several users at once**

Because **Search Bar** is a field on the User record, turning it off for one user's role does not turn it off for every user with that role. To turn it off for a group of users in one action:

1. Go to the **User** list.
2. Select the users, open the **···** menu above the list, and click **Edit**.
3. Choose the **Search Bar** field, clear it, and apply.

## **What happens next**

The search icon no longer appears in that user's Dock, for every app and module. Nothing else on their account changes: they can still open any document they have permission for by its menu path or a direct link, or you can turn **Search Bar** back on the same way at any time.

Before:



![search-bar-dock-before.png](/files/pasted-image-jybrdnqw.webp)

After:



![search-bar-dock-after.png](/files/pasted-image-k0ckck29.webp)

## **Related**

- [The desktop and apps screen in Frappe Framework](https://docs.frappe.io/framework/user/en/desk/navigation/desktop)
- [Workspaces in Frappe Framework](https://docs.frappe.io/framework/user/en/desk/navigation/workspace)