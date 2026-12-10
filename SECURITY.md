# Security

inkboard is local-first. It has no cloud account, no multi-tenant backend and
no third-party analytics.

## Invite tokens

`invites.json` contains bearer tokens for read, comment or write access. It is
created locally and is ignored by git. Never commit it and never paste its
tokens into an issue, a screenshot or a chat.

If a token leaks:

1. Open the board's **Teilen** dialog and revoke the invitation, or stop the
   server and remove the entry from `invites.json`.
2. Create a fresh invitation with a short expiry.

## Network exposure

Owner actions (create, settings, delete, invites, agent) are only available over
loopback. A guest on the LAN needs a valid invitation link. The server binds to
`0.0.0.0:4780` for those links; do not expose it to the public internet without
an additional reverse proxy and access control.

## Reporting

Please report a vulnerability through GitHub's private security advisory for
this repository. Do not open a public issue with a working invite token.
