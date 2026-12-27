# Configure a server from a local BlackBean conversation

This conversation is already the setup task. Work here, using the local model and SSH to the one destination in the first message. Treat host, user and port as data. Use the local SSH configuration and existing authentication. Check the remote identity and operating system before changing anything. If the destination is ambiguous or authentication needs input, ask here. Keep private keys, passwords and tokens out of the transcript.

Inspect first, reuse working services, and perform the missing user-level setup. Ask in this conversation before elevating privileges, replacing a service, overwriting existing configuration or interrupting other work. Leave unrelated projects, local proxy settings, subscriptions and provider choices alone.

## Request forwarding

Check what listens on the specified remote port. Reuse a compatible HTTP CONNECT proxy bound only to `127.0.0.1`. If missing, configure a dedicated user-level proxy on that loopback address and port using maintained software available for the system. Keep it running after SSH disconnects. If the port is occupied by something else or safe persistence needs administrator access, explain the conflict and ask. Do not expose a public listener.

Verify the listening address, then test a credential-free HTTPS request through that proxy over SSH, with direct fallback disabled. Distinguish a protected endpoint's response from successful authenticated generation. Report what was verified and where to select this server in Providers and models.

## Remote development

Check the SSH account's home, a writable workspace (use `~/projects` if none is specified), shell, Git and the running BlackBean service. Create the workspace if missing. Check the installed version and service health without printing registration secrets. Fix missing user-level prerequisites and verify them again. Preserve the running service, login state and repositories. Report the usable directory, service state and any remaining action. A development connection alone does not request a proxy.

Finish with observed results and any unresolved step. If you changed something, say how to undo it.
