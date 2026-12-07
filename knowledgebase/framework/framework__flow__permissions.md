---
title: "Access and Permissions"
space: "Framework"
url: "https://docs.frappe.io/framework/flow/permissions"
updated: "2026-11-18"
---

Flow follows the roles and permissions your site already has.

- Flow works with the permissions of the person asking. It can't read or change anything the user can't.
- You decide how often Flow asks for approval before it changes data. See [Approvals](/framework/flow/chat#approvals).
- Chats are private. Others can read a chat only if its owner shares it.

## Roles

| Role           | What it allows                                                             |
| -------------- | -------------------------------------------------------------------------- |
| Flow User      | Chat with agents, and create triggers that run with their own permissions. |
| System Manager | Set up models, agents, tools, skills and knowledge bases.                  |


## Limit an agent or a model to certain roles

Open the agent or the model in **Settings** and add the roles under **Roles**. Only users with one of those roles can use it. Leave **Roles** empty to allow every Flow user.

## Exceptions

:::caution
Knowledge bases don't check each user's permissions. Anyone who can use an agent can read its knowledge bases.

Triggers don't ask for approval. Set **Run As** to a user with only the roles the job needs.
:::