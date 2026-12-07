---
title: "Set Up Flow"
space: "Framework"
url: "https://docs.frappe.io/framework/flow/setup"
updated: "2026-11-18"
---

Flow ships with Frappe. A System Manager only needs to connect a model provider, such as Anthropic or OpenAI, before people can start chatting.

## Connect a provider

### On a new site

1. Open `/flow` on your site as a System Manager. Flow shows the list of providers.
2. Choose a provider and paste its API key.
3. Click **Connect**, then pick the model that new chats start with.

![](/files/flow-setup-new.mp4)

### On a site that already has a provider

1. Open `/flow` and go to **Settings** &gt; **Models**.
2. Click **Connect provider**, choose a provider and paste its API key.
3. Click **Connect**, then add the models people can chat with.

![](/files/flow-setup-existing.mp4)

To run a model on your own server, choose **Custom provider** and enter the server's URL. Any server that speaks the OpenAI API works, including Ollama and LM Studio.

## Give users access

Add the **Flow User** role to everyone who should use Flow. See [Access and Permissions](/framework/flow/permissions).

## Optional settings

Under **Settings** &gt; **General**, a System Manager can also set:

| Setting         | What it does                                                               |
| --------------- | -------------------------------------------------------------------------- |
| Helper Model    | Handles small jobs such as naming chats. A cheaper model keeps costs down. |
| Search Provider | The service that agents use to search the web.                             |